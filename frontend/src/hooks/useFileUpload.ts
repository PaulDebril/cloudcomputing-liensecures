/**
 * Hook React pour l'upload résumable d'un fichier dans Firebase Storage.
 * Chemin de destination : uploads/{uid}/{fileId}
 *
 * Expose :
 *  - upload(file, password?) : déclenche l'upload (password optionnel)
 *  - progress                : pourcentage (0-100) de l'upload en cours
 *  - error                   : message d'erreur éventuel
 *  - status                  : 'idle' | 'uploading' | 'success' | 'error'
 *  - fileId                  : identifiant généré pour le fichier uploadé
 */
import { useState, useCallback } from 'react';
import { ref, uploadBytesResumable } from 'firebase/storage';

import { auth, storage } from '../lib/firebase';

export type UploadStatus = 'idle' | 'uploading' | 'success' | 'error';

export interface UploadOptions {
  password?: string;
  ttlDays?: number;
  maxDownloads?: number;
}

export function useFileUpload() {
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<UploadStatus>('idle');
  const [fileId, setFileId] = useState<string | null>(null);

  const upload = useCallback(
    async (file: File, options: UploadOptions = {}): Promise<string | null> => {
      const { password, ttlDays, maxDownloads } = options;
      setError(null);
      setProgress(0);
      setFileId(null);

      const user = auth.currentUser;
      if (!user) {
        setStatus('error');
        setError('Utilisateur non authentifié.');
        return null;
      }

      if (!file) {
        setStatus('error');
        setError('Aucun fichier sélectionné.');
        return null;
      }

      // Identifiant unique pour le fichier
      const generatedFileId =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

      const storagePath = `uploads/${user.uid}/${generatedFileId}`;
      const storageRef = ref(storage, storagePath);

      setStatus('uploading');

      // Les options sont transmises via customMetadata (string only).
      // La Cloud Function les parse et applique des bornes.
      const customMetadata: Record<string, string> = {
        originalName: file.name,
      };
      if (password && password.trim().length > 0) {
        customMetadata.password = password.trim();
      }
      if (typeof ttlDays === 'number' && ttlDays > 0) {
        customMetadata.ttlDays = String(Math.floor(ttlDays));
      }
      if (typeof maxDownloads === 'number' && maxDownloads > 0) {
        customMetadata.maxDownloads = String(Math.floor(maxDownloads));
      }

      return new Promise<string | null>((resolve) => {
        const task = uploadBytesResumable(storageRef, file, {
          contentType: file.type || 'application/octet-stream',
          customMetadata,
        });

        task.on(
          'state_changed',
          (snapshot) => {
            const pct = snapshot.totalBytes
              ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
              : 0;
            setProgress(pct);
          },
          (err) => {
            setStatus('error');
            setError(err.message || 'Échec de l’upload.');
            resolve(null);
          },
          () => {
            // Succès — la Cloud Function onFileUploaded prend le relais
            setStatus('success');
            setFileId(generatedFileId);
            resolve(generatedFileId);
          },
        );
      });
    },
    [],
  );

  return { upload, progress, error, status, fileId };
}
