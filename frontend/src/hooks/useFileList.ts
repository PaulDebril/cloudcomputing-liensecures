/**
 * Hook React qui écoute en temps réel la collection Firestore `files`
 * filtrée sur l'utilisateur courant (owner == currentUser.uid).
 *
 * Expose :
 *  - files   : liste typée des fichiers de l'utilisateur
 *  - loading : indicateur de chargement initial
 *  - error   : message d'erreur éventuel
 */
import { useEffect, useState } from 'react';
import {
  collection,
  onSnapshot,
  orderBy,
  query,
  where,
  Timestamp,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';

import { auth, db } from '../lib/firebase';

export interface FileEntry {
  id: string;
  owner: string;
  fileName: string;
  storagePath: string;
  contentType?: string;
  size?: number;
  createdAt: Timestamp | null;
  expiresAt: Timestamp | null;
  allowedUsers: string[];
  maxDownloads: number;
  downloadCount: number;
  status: 'active' | 'expired' | 'revoked' | string;
  passwordProtected: boolean;
}

export function useFileList() {
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let unsubscribeSnapshot: (() => void) | null = null;

    // Réécoute si l'utilisateur change (login / logout)
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      // Nettoyage de l'éventuel listener précédent
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }

      if (!user) {
        setFiles([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      const q = query(
        collection(db, 'files'),
        where('owner', '==', user.uid),
        orderBy('createdAt', 'desc'),
      );

      unsubscribeSnapshot = onSnapshot(
        q,
        (snapshot) => {
          const next: FileEntry[] = snapshot.docs.map((doc) => {
            const data = doc.data();
            return {
              id: doc.id,
              owner: data.owner,
              fileName: data.fileName ?? doc.id,
              storagePath: data.storagePath,
              contentType: data.contentType,
              size: data.size,
              createdAt: (data.createdAt as Timestamp) ?? null,
              expiresAt: (data.expiresAt as Timestamp) ?? null,
              allowedUsers: data.allowedUsers ?? [],
              maxDownloads: data.maxDownloads ?? 0,
              downloadCount: data.downloadCount ?? 0,
              status: data.status ?? 'active',
              passwordProtected: !!data.passwordProtected,
            };
          });
          setFiles(next);
          setLoading(false);
        },
        (err) => {
          setError(err.message);
          setLoading(false);
        },
      );
    });

    return () => {
      if (unsubscribeSnapshot) unsubscribeSnapshot();
      unsubscribeAuth();
    };
  }, []);

  return { files, loading, error };
}
