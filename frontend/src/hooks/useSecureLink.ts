/**
 * Hook React qui appelle la Cloud Function callable `getSecureLink`.
 * Retourne une URL signée temporaire pour télécharger un fichier.
 *
 * Expose :
 *  - getLink(fileId) : déclenche l'appel à la Cloud Function
 *  - url             : URL signée renvoyée
 *  - expiresIn       : durée de validité de l'URL (secondes)
 *  - loading         : état de chargement
 *  - error           : message d'erreur éventuel
 */
import { useState, useCallback } from 'react';
import { httpsCallable, FunctionsError } from 'firebase/functions';

import { functions } from '../lib/firebase';

interface GetSecureLinkResult {
  url: string;
  expiresIn: number;
}

export function useSecureLink() {
  const [url, setUrl] = useState<string | null>(null);
  const [expiresIn, setExpiresIn] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Code d'erreur Firebase remonté en clair (utile pour l'UI : décider si
  // on doit demander un mot de passe ou afficher un message simple)
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const getLink = useCallback(
    async (fileId: string, password?: string): Promise<string | null> => {
      setLoading(true);
      setError(null);
      setErrorCode(null);
      setUrl(null);
      setExpiresIn(null);

      try {
        const callable = httpsCallable<
          { fileId: string; password?: string },
          GetSecureLinkResult
        >(functions, 'getSecureLink');

        const payload: { fileId: string; password?: string } = { fileId };
        if (password) payload.password = password;

        const response = await callable(payload);
        const { url: signedUrl, expiresIn: ttl } = response.data;

        setUrl(signedUrl);
        setExpiresIn(ttl);
        return signedUrl;
      } catch (err) {
        const fnError = err as FunctionsError;
        const code = fnError?.code ?? 'unknown';
        const messages: Record<string, string> = {
          'functions/unauthenticated': 'Vous devez être connecté.',
          'functions/permission-denied': 'Accès refusé ou mot de passe invalide.',
          'functions/not-found': 'Fichier introuvable.',
          'functions/deadline-exceeded': 'Fichier expiré ou quota atteint.',
          'functions/invalid-argument': 'Requête invalide.',
          'functions/failed-precondition': 'Mot de passe requis.',
        };
        setError(messages[code] ?? fnError?.message ?? 'Erreur inconnue.');
        setErrorCode(code);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  return { getLink, url, expiresIn, loading, error, errorCode };
}
