/**
 * Hook qui appelle la Cloud Function `getFileInfo`.
 * Aucune authentification nécessaire — utilisé par la page publique de download.
 */
import { useEffect, useState } from 'react'
import { httpsCallable, FunctionsError } from 'firebase/functions'

import { functions } from '../lib/firebase'

export interface FileInfo {
  fileName: string
  status: 'active' | 'expired' | 'revoked' | string
  expiresAt: number
  maxDownloads: number
  downloadCount: number
  downloadsRemaining: number
  passwordProtected: boolean
  contentType: string
  size: number
}

export function useFileInfo(fileId: string | null) {
  const [info, setInfo] = useState<FileInfo | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!fileId) {
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)

    const callable = httpsCallable<{ fileId: string }, FileInfo>(functions, 'getFileInfo')
    callable({ fileId })
      .then((res) => {
        if (cancelled) return
        setInfo(res.data)
      })
      .catch((err: FunctionsError) => {
        if (cancelled) return
        const code = err?.code ?? 'unknown'
        const messages: Record<string, string> = {
          'functions/not-found': 'Fichier introuvable.',
          'functions/invalid-argument': 'Lien invalide.',
        }
        setError(messages[code] ?? err?.message ?? 'Erreur inconnue.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [fileId])

  return { info, loading, error }
}
