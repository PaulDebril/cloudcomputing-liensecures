import { useState } from 'react'

import { useFileList, type FileEntry } from '../hooks/useFileList'
import { useDeleteFile } from '../hooks/useDeleteFile'

function formatDate(ts: FileEntry['expiresAt']): string {
  if (!ts) return '—'
  try {
    return ts.toDate().toLocaleString()
  } catch {
    return '—'
  }
}

function buildShareLink(fileId: string): string {
  const { origin, pathname } = window.location
  return `${origin}${pathname}#/d/${encodeURIComponent(fileId)}`
}

/**
 * Page Mes fichiers — liste temps réel, copie de lien et suppression.
 */
export function FileList() {
  const { files, loading, error } = useFileList()
  const { remove, loading: deleting, error: deleteError } = useDeleteFile()
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const onCopy = async (fileId: string) => {
    const url = buildShareLink(fileId)
    try {
      await navigator.clipboard.writeText(url)
      setCopiedId(fileId)
      setTimeout(() => setCopiedId((prev) => (prev === fileId ? null : prev)), 2000)
    } catch {
      window.prompt('Copie ce lien :', url)
    }
  }

  const onDelete = async (file: FileEntry) => {
    const ok = window.confirm(`Supprimer définitivement « ${file.fileName} » ?`)
    if (!ok) return
    setDeletingId(file.id)
    await remove(file.id, file.storagePath)
    setDeletingId(null)
  }

  return (
    <div className="page">
      <h1 className="page__title">Mes fichiers</h1>

      {loading && <p className="muted">Chargement…</p>}
      {error && <p className="msg msg--err">{error}</p>}
      {deleteError && <p className="msg msg--err">{deleteError}</p>}
      {!loading && files.length === 0 && (
        <p className="muted">Aucun fichier pour le moment.</p>
      )}

      <ul className="list">
        {files.map((file) => {
          const remaining = Math.max(0, file.maxDownloads - file.downloadCount)
          const shareUrl = buildShareLink(file.id)
          const isCopied = copiedId === file.id
          const isDeleting = deleting && deletingId === file.id

          return (
            <li key={file.id} className="card">
              <div className="file-head">
                <strong>{file.fileName}</strong>
                {file.passwordProtected && <span className="tag">Protégé</span>}
              </div>

              <div className="file-meta">
                <span>Expire le {formatDate(file.expiresAt)}</span>
                <span>
                  {remaining} / {file.maxDownloads} téléchargements
                </span>
                <span>Statut : {file.status}</span>
              </div>

              <div className="link-box">
                <a href={shareUrl} target="_blank" rel="noopener noreferrer">
                  {shareUrl}
                </a>
              </div>

              <div className="actions">
                <button type="button" onClick={() => onCopy(file.id)} disabled={isDeleting}>
                  {isCopied ? 'Copié !' : 'Copier le lien'}
                </button>
                <button
                  type="button"
                  className="btn--danger-action"
                  onClick={() => onDelete(file)}
                  disabled={isDeleting}
                >
                  {isDeleting ? 'Suppression…' : 'Supprimer'}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export default FileList
