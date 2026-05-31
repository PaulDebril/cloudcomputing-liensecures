import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react'
import { api, ApiError, type VaultFile } from '../lib/api'
import { fileIcon, formatBytes, formatRelativeTime } from '../lib/format'
import { useToast } from '../context/ToastContext'
import { ShareModal } from './ShareModal'

interface UploadJob {
  id: string
  name: string
  size: number
  progress: number
  error?: string
}

export function Vault() {
  const { push } = useToast()
  const [files, setFiles] = useState<VaultFile[] | null>(null)
  const [uploads, setUploads] = useState<UploadJob[]>([])
  const [dragOver, setDragOver] = useState(false)
  const [shareFor, setShareFor] = useState<VaultFile | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const refresh = useCallback(async () => {
    try {
      const { files } = await api.listFiles()
      setFiles(files.sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Erreur de chargement')
    }
  }, [push])

  useEffect(() => {
    refresh()
  }, [refresh])

  const handleFiles = useCallback(
    async (selected: FileList | File[]) => {
      const list = Array.from(selected)
      for (const file of list) {
        const jobId = `${file.name}-${file.size}-${Date.now()}-${Math.random()}`
        setUploads((u) => [...u, { id: jobId, name: file.name, size: file.size, progress: 0 }])
        try {
          await api.uploadFile(file, (pct) => {
            setUploads((u) => u.map((j) => (j.id === jobId ? { ...j, progress: pct } : j)))
          })
          setUploads((u) => u.filter((j) => j.id !== jobId))
          push('success', `${file.name} chiffré et stocké.`)
          refresh()
        } catch (err) {
          const message =
            err instanceof ApiError && err.message === 'FILE_TOO_LARGE'
              ? 'Fichier trop volumineux.'
              : err instanceof Error
                ? err.message
                : 'Échec de l\'upload.'
          setUploads((u) => u.map((j) => (j.id === jobId ? { ...j, error: message } : j)))
          push('error', `${file.name} — ${message}`)
        }
      }
    },
    [push, refresh],
  )

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragOver(false)
    if (e.dataTransfer.files?.length) {
      void handleFiles(e.dataTransfer.files)
    }
  }

  async function onDelete(file: VaultFile) {
    if (!confirm(`Supprimer définitivement "${file.originalName}" ?`)) return
    try {
      await api.deleteFile(file.id)
      push('info', 'Fichier supprimé.')
      refresh()
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Erreur de suppression')
    }
  }

  function downloadOwnerFile(file: VaultFile) {
    const a = document.createElement('a')
    a.href = api.downloadFileUrl(file.id)
    a.download = file.originalName
    // requireAuth → on doit passer le token : on le fait via fetch+blob
    fetch(a.href, { headers: { Authorization: `Bearer ${localStorage.getItem('vault.session.token') ?? ''}` } })
      .then((r) => r.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob)
        a.href = url
        a.click()
        URL.revokeObjectURL(url)
      })
      .catch(() => push('error', 'Échec du téléchargement.'))
  }

  return (
    <section className="panel">
      <div className="panel__header">
        <div>
          <h2 className="panel__title">Coffre-fort</h2>
          <p className="panel__subtitle">
            Tes fichiers privés. Confinement strict : aucune URL publique, jamais.
          </p>
        </div>
        <button className="btn btn--primary" onClick={() => inputRef.current?.click()}>
          + Téléverser
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) void handleFiles(e.target.files)
            e.target.value = ''
          }}
        />
      </div>

      <div
        className={`dropzone ${dragOver ? 'is-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
      >
        <div className="dropzone__beam" aria-hidden />
        <div className="dropzone__content">
          <svg viewBox="0 0 64 64" width="48" height="48" aria-hidden>
            <defs>
              <linearGradient id="dz" x1="0" x2="1" y1="0" y2="1">
                <stop offset="0%" stopColor="#a855f7" />
                <stop offset="100%" stopColor="#22d3ee" />
              </linearGradient>
            </defs>
            <path
              d="M32 8v32m0 0l-12-12m12 12l12-12M12 48v6a4 4 0 0 0 4 4h32a4 4 0 0 0 4-4v-6"
              fill="none"
              stroke="url(#dz)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <p className="dropzone__hint">
            <strong>Glisse-dépose</strong> tes fichiers ou clique pour parcourir.
          </p>
          <span className="dropzone__sub">Max 50 Mo · tous formats</span>
        </div>
      </div>

      {uploads.length > 0 && (
        <ul className="uploads">
          {uploads.map((u) => (
            <li key={u.id} className={`upload-row ${u.error ? 'upload-row--error' : ''}`}>
              <span className="upload-row__name">{u.name}</span>
              <span className="upload-row__size">{formatBytes(u.size)}</span>
              <div className="upload-row__bar">
                <div className="upload-row__fill" style={{ width: `${u.progress}%` }} />
              </div>
              <span className="upload-row__pct">{u.error ? '!' : `${u.progress}%`}</span>
            </li>
          ))}
        </ul>
      )}

      {files === null ? (
        <div className="empty">Chargement…</div>
      ) : files.length === 0 ? (
        <div className="empty">
          <h3>Le coffre est vide</h3>
          <p>Dépose ton premier fichier pour démarrer.</p>
        </div>
      ) : (
        <ul className="file-grid">
          {files.map((f) => (
            <li key={f.id} className="file-card">
              <div className="file-card__icon">{fileIcon(f.mimeType)}</div>
              <div className="file-card__body">
                <div className="file-card__name" title={f.originalName}>{f.originalName}</div>
                <div className="file-card__meta">
                  <span>{formatBytes(f.size)}</span>
                  <span className="dot" />
                  <span>{formatRelativeTime(f.createdAt)}</span>
                </div>
              </div>
              <div className="file-card__actions">
                <button className="btn btn--ghost btn--sm" onClick={() => setShareFor(f)}>
                  Partager
                </button>
                <button className="btn btn--ghost btn--sm" onClick={() => downloadOwnerFile(f)}>
                  Télécharger
                </button>
                <button
                  className="btn btn--ghost btn--sm btn--danger"
                  onClick={() => onDelete(f)}
                  title="Supprimer"
                >
                  ×
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {shareFor && <ShareModal file={shareFor} onClose={() => setShareFor(null)} />}
    </section>
  )
}
