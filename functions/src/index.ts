import { createHash, randomUUID } from 'crypto';

import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { onObjectFinalized } from 'firebase-functions/v2/storage';
import { onCall, HttpsError, CallableRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions/v2';

// Initialisation du SDK Admin (une seule fois par instance de fonction)
initializeApp();

const db = getFirestore();

// Durée de vie par défaut d'un fichier après upload : 7 jours
const FILE_TTL_DAYS = 7;
// Nombre maximum de téléchargements autorisés (défaut)
const MAX_DOWNLOADS = 10;
// Durée de validité d'une URL de téléchargement (en secondes)
const SIGNED_URL_TTL_SECONDS = 600;
// Bornes de configuration acceptées
const MIN_TTL_DAYS = 1;
const MAX_TTL_DAYS = 30;
const MIN_DOWNLOADS = 1;
const MAX_MAX_DOWNLOADS = 1000;

// Détection émulateur (utilisée pour adapter la génération d'URL)
function isEmulator(): boolean {
  return (
    process.env.FUNCTIONS_EMULATOR === 'true' ||
    !!process.env.STORAGE_EMULATOR_HOST
  );
}

// Hash SHA-256 hex d'un secret + salt
function hashPassword(plain: string, salt: string): string {
  return createHash('sha256').update(`${salt}::${plain}`).digest('hex');
}

/**
 * onFileUploaded — déclenché à chaque finalisation d'objet dans Storage.
 * Convention de chemin attendue : uploads/{uid}/{fileId}
 *
 * Si le client a fourni un mot de passe via customMetadata.password, on le
 * hash (avec un salt aléatoire) avant de le persister, puis on l'efface
 * des métadonnées Storage pour ne pas le laisser en clair.
 */
export const onFileUploaded = onObjectFinalized(
  {
    region: 'europe-west1',
    memory: '256MiB',
  },
  async (event) => {
    const filePath = event.data.name;
    const contentType = event.data.contentType ?? 'application/octet-stream';
    const size = Number(event.data.size ?? 0);
    const customMeta = (event.data.metadata ?? {}) as Record<string, string>;

    if (!filePath) {
      logger.warn('Objet sans chemin, ignoré.');
      return;
    }

    const match = filePath.match(/^uploads\/([^/]+)\/([^/]+)$/);
    if (!match) {
      logger.info(`Chemin "${filePath}" hors du dossier uploads/{uid}/{fileId}, ignoré.`);
      return;
    }

    const [, ownerUid, fileId] = match;
    const originalName = customMeta.originalName ?? filePath.split('/').pop() ?? fileId;

    // Lecture de la configuration utilisateur (avec bornes)
    const ttlDaysRaw = Number(customMeta.ttlDays);
    const ttlDays = Number.isFinite(ttlDaysRaw) && ttlDaysRaw > 0
      ? Math.min(MAX_TTL_DAYS, Math.max(MIN_TTL_DAYS, Math.floor(ttlDaysRaw)))
      : FILE_TTL_DAYS;

    const maxDlRaw = Number(customMeta.maxDownloads);
    const maxDownloads = Number.isFinite(maxDlRaw) && maxDlRaw > 0
      ? Math.min(MAX_MAX_DOWNLOADS, Math.max(MIN_DOWNLOADS, Math.floor(maxDlRaw)))
      : MAX_DOWNLOADS;

    // Construction des dates : maintenant + TTL
    const now = Timestamp.now();
    const expiresAtMs = now.toMillis() + ttlDays * 24 * 60 * 60 * 1000;
    const expiresAt = Timestamp.fromMillis(expiresAtMs);

    // Gestion du mot de passe optionnel
    const plainPassword = customMeta.password?.trim();
    let passwordHash: string | null = null;
    let passwordSalt: string | null = null;
    if (plainPassword) {
      passwordSalt = randomUUID();
      passwordHash = hashPassword(plainPassword, passwordSalt);
    }

    try {
      await db.collection('files').doc(fileId).set(
        {
          owner: ownerUid,
          fileName: originalName,
          storagePath: filePath,
          contentType,
          size,
          createdAt: now,
          expiresAt,
          allowedUsers: [],
          maxDownloads,
          downloadCount: 0,
          status: 'active',
          passwordProtected: !!passwordHash,
          passwordHash,
          passwordSalt,
        },
        { merge: true },
      );

      // Efface le mot de passe des métadonnées Storage si présent
      if (plainPassword) {
        try {
          const bucket = getStorage().bucket();
          await bucket.file(filePath).setMetadata({
            metadata: { password: null, originalName },
          });
        } catch (err) {
          logger.warn('Impossible d’effacer le mot de passe en metadata Storage :', err);
        }
      }

      logger.info(`Fichier enregistré : ${fileId} (owner=${ownerUid}, protégé=${!!passwordHash})`);
    } catch (err) {
      logger.error('Échec de l’enregistrement Firestore :', err);
      throw err;
    }
  },
);

/**
 * getFileInfo — fonction callable HTTPS publique (pas d'auth requise).
 * Retourne les métadonnées non sensibles nécessaires à la page de download
 * partageable : nom du fichier, statut, expiration, si protégé par mdp.
 */
interface GetFileInfoData {
  fileId: string;
}

export const getFileInfo = onCall<GetFileInfoData>(
  {
    region: 'europe-west1',
    memory: '256MiB',
  },
  async (request: CallableRequest<GetFileInfoData>) => {
    const fileId = request.data?.fileId;
    if (!fileId || typeof fileId !== 'string') {
      throw new HttpsError('invalid-argument', 'fileId manquant.');
    }

    const snapshot = await db.collection('files').doc(fileId).get();
    if (!snapshot.exists) {
      throw new HttpsError('not-found', 'Fichier introuvable.');
    }

    const data = snapshot.data() as {
      fileName: string;
      status: string;
      expiresAt: Timestamp;
      maxDownloads: number;
      downloadCount: number;
      passwordProtected?: boolean;
      contentType?: string;
      size?: number;
    };

    return {
      fileName: data.fileName,
      status: data.status,
      expiresAt: data.expiresAt.toMillis(),
      maxDownloads: data.maxDownloads,
      downloadCount: data.downloadCount,
      downloadsRemaining: Math.max(0, data.maxDownloads - data.downloadCount),
      passwordProtected: !!data.passwordProtected,
      contentType: data.contentType ?? 'application/octet-stream',
      size: data.size ?? 0,
    };
  },
);

/**
 * Payload attendu pour la fonction callable getSecureLink.
 */
interface GetSecureLinkData {
  fileId: string;
  password?: string;
}

/**
 * getSecureLink — fonction callable HTTPS.
 * Erreurs possibles :
 *  - unauthenticated     : appel sans contexte d'authentification
 *  - invalid-argument    : fileId manquant
 *  - not-found           : document inexistant
 *  - permission-denied   : appelant non autorisé OU mot de passe invalide
 *  - failed-precondition : mot de passe requis mais non fourni
 *  - deadline-exceeded   : fichier expiré ou quota atteint
 */
export const getSecureLink = onCall<GetSecureLinkData>(
  {
    region: 'europe-west1',
    memory: '256MiB',
  },
  async (request: CallableRequest<GetSecureLinkData>) => {
    const callerUid = request.auth?.uid ?? null;
    const fileId = request.data?.fileId;
    const providedPassword = request.data?.password;

    if (!fileId || typeof fileId !== 'string') {
      throw new HttpsError('invalid-argument', 'fileId manquant ou invalide.');
    }

    const docRef = db.collection('files').doc(fileId);
    const snapshot = await docRef.get();

    if (!snapshot.exists) {
      throw new HttpsError('not-found', 'Fichier introuvable.');
    }

    const data = snapshot.data() as {
      owner: string;
      storagePath: string;
      status: string;
      expiresAt: Timestamp;
      allowedUsers: string[];
      maxDownloads: number;
      downloadCount: number;
      passwordProtected?: boolean;
      passwordHash?: string | null;
      passwordSalt?: string | null;
    };

    // Vérifications métier
    if (data.status !== 'active') {
      throw new HttpsError('deadline-exceeded', 'Fichier désactivé.');
    }

    const nowMs = Date.now();
    if (data.expiresAt.toMillis() <= nowMs) {
      await docRef.update({ status: 'expired' }).catch(() => undefined);
      throw new HttpsError('deadline-exceeded', 'Fichier expiré.');
    }

    if (data.downloadCount >= data.maxDownloads) {
      throw new HttpsError('deadline-exceeded', 'Quota de téléchargements atteint.');
    }

    // Politique d'accès :
    //  - Appelant authentifié owner/allowedUsers : accès direct (mais doit
    //    quand même fournir le mot de passe si le fichier est protégé)
    //  - Appelant anonyme : autorisé uniquement si fichier protégé par mdp
    //    ET mdp correct
    const isOwner = callerUid !== null && data.owner === callerUid;
    const isAllowed =
      callerUid !== null &&
      Array.isArray(data.allowedUsers) &&
      data.allowedUsers.includes(callerUid);
    const isPrivileged = isOwner || isAllowed;

    if (!isPrivileged && !data.passwordProtected) {
      // Fichier non protégé : seuls owner / allowedUsers peuvent récupérer le lien
      throw new HttpsError('permission-denied', 'Accès non autorisé à ce fichier.');
    }

    // Vérification du mot de passe si le fichier est protégé
    if (data.passwordProtected && data.passwordHash && data.passwordSalt) {
      if (!providedPassword) {
        throw new HttpsError('failed-precondition', 'Mot de passe requis.');
      }
      const candidateHash = hashPassword(providedPassword, data.passwordSalt);
      if (candidateHash !== data.passwordHash) {
        throw new HttpsError('permission-denied', 'Mot de passe invalide.');
      }
    }

    // Génération de l'URL téléchargement
    //  - prod      : Signed URL V4 (signée par credentials Google)
    //  - émulateur : URL REST de l'émulateur + token de téléchargement
    //                (le token bypasse les Storage Rules)
    let downloadUrl: string;
    try {
      const bucket = getStorage().bucket();
      const file = bucket.file(data.storagePath);

      if (isEmulator()) {
        // Récupère ou crée un token de téléchargement Firebase Storage
        const [metadata] = await file.getMetadata();
        const meta = (metadata.metadata ?? {}) as Record<string, string>;
        let token = meta.firebaseStorageDownloadTokens;
        if (!token) {
          token = randomUUID();
          await file.setMetadata({
            metadata: { ...meta, firebaseStorageDownloadTokens: token },
          });
        }
        const host =
          process.env.STORAGE_EMULATOR_HOST?.replace(/^https?:\/\//, '') ??
          '127.0.0.1:9199';
        const encodedPath = encodeURIComponent(data.storagePath);
        downloadUrl = `http://${host}/v0/b/${bucket.name}/o/${encodedPath}?alt=media&token=${token}`;
        logger.info(`[Emulator] URL générée pour ${fileId}.`);
      } else {
        const expiresAtSignedUrl = nowMs + SIGNED_URL_TTL_SECONDS * 1000;
        const [url] = await file.getSignedUrl({
          version: 'v4',
          action: 'read',
          expires: expiresAtSignedUrl,
        });
        downloadUrl = url;
      }
    } catch (err) {
      logger.error('Échec génération URL téléchargement :', err);
      throw new HttpsError('internal', 'Impossible de générer le lien sécurisé.');
    }

    // Incrément du compteur
    try {
      await docRef.update({
        downloadCount: FieldValue.increment(1),
        lastAccessAt: FieldValue.serverTimestamp(),
      });
    } catch (err) {
      logger.warn('Compteur non incrémenté (lien quand même retourné) :', err);
    }

    return {
      url: downloadUrl,
      expiresIn: SIGNED_URL_TTL_SECONDS,
    };
  },
);
