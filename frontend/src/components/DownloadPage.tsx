import { useState, type FormEvent } from 'react'

import { useFileInfo } from '../hooks/useFileInfo'
import { useSecureLink } from '../hooks/useSecureLink'

function formatBytes(n: number): string {
  if (n < 1024) return `${n} o`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} Ko`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} Mo`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} Go`
}

/**
 * Page publique de téléchargement.
 * Accessible via #/d/{fileId} — affichée sans authentification.
 * - Récupère les infos du fichier via getFileInfo
 * - Demande le mot de passe si protégé
 * - Au submit : appelle getSecureLink et redirige le navigateur vers l'URL signée
 */
export function DownloadPage({ fileId }: { fileId: string }) {
  const { info, loading: infoLoading, error: infoError } = useFileInfo(fileId)
  const { getLink, loading: linkLoading, error: linkError } = useSecureLink()
  const [password, setPassword] = useState('')

  const onDownload = async (e: FormEvent) => {
    e.preventDefault()
    const url = await getLink(fileId, info?.passwordProtected ? password : undefined)
    if (url) {
      // Redirection vers l'URL signée — déclenche le téléchargement
      window.location.href = url
    }
  }

  if (infoLoading) {
    return (
      <div className="download">
        <div className="download__panel">
          <p className="muted">Chargement…</p>
        </div>
      </div>
    )
  }

  if (infoError || !info) {
    return (
      <div className="download">
        <div className="download__panel">
          <h1 className="page__title">Lien invalide</h1>
          <p className="msg msg--err">{infoError ?? 'Fichier introuvable.'}</p>
        </div>
      </div>
    )
  }

  const expired = info.status !== 'active' || info.downloadsRemaining === 0 || info.expiresAt <= Date.now()

  return (
    <div className="download">
      <div className="download__panel">
        <header className="download__head">
          <span className="dash__brand">vault·share</span>
          <span className="muted">Téléchargement sécurisé</span>
        </header>

        <h1 className="page__title">{info.fileName}</h1>

        <ul className="download__meta">
          <li>
            <span className="muted">Taille</span>
            <strong>{formatBytes(info.size)}</strong>
          </li>
          <li>
            <span className="muted">Type</span>
            <strong>{info.contentType}</strong>
          </li>
          <li>
            <span className="muted">Expire le</span>
            <strong>{new Date(info.expiresAt).toLocaleString()}</strong>
          </li>
          <li>
            <span className="muted">Téléchargements restants</span>
            <strong>{info.downloadsRemaining} / {info.maxDownloads}</strong>
          </li>
        </ul>

        {expired ? (
          <p className="msg msg--err">
            Ce lien n'est plus utilisable (expiré, révoqué ou quota atteint).
          </p>
        ) : (
          <form onSubmit={onDownload} className="download__form">
            {info.passwordProtected && (
              <label className="row">
                <span>Mot de passe</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Saisis le mot de passe"
                  required
                  autoFocus
                />
              </label>
            )}

            <button type="submit" disabled={linkLoading}>
              {linkLoading ? 'Préparation…' : 'Télécharger'}
            </button>

            {linkError && <p className="msg msg--err">{linkError}</p>}
          </form>
        )}
      </div>
    </div>
  )
}

export default DownloadPage
