/**
 * Hook React pour supprimer un fichier :
 *  1) suppression du binaire dans Storage (uploads/{uid}/{fileId})
 *  2) suppression du document Firestore (files/{fileId})
 *
 * Côté règles : Storage `allow write` couvre delete pour le owner,
 * Firestore `allow delete` est limité au owner — donc seul le propriétaire
 * peut effectivement supprimer.
 */
import { useCallback, useState } from 'react'
import { doc, deleteDoc } from 'firebase/firestore'
import { ref, deleteObject } from 'firebase/storage'

import { db, storage } from '../lib/firebase'

export function useDeleteFile() {
  const [loading, setLoading] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)

  const remove = useCallback(async (fileId: string, storagePath: string): Promise<boolean> => {
    setLoading(true)
    setError(null)
    try {
      // 1) Storage en premier (si ça échoue, on garde le doc Firestore intact)
      try {
        await deleteObject(ref(storage, storagePath))
      } catch (storageErr) {
        // Si le binaire est déjà absent (storage/object-not-found), on continue
        // sinon on remonte l'erreur
        const code = (storageErr as { code?: string })?.code
        if (code !== 'storage/object-not-found') throw storageErr
      }
      // 2) Firestore
      await deleteDoc(doc(db, 'files', fileId))
      return true
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Suppression impossible.'
      setError(message)
      return false
    } finally {
      setLoading(false)
    }
  }, [])

  return { remove, loading, error }
}
