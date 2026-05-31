import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react'

import { useFileUpload } from '../hooks/useFileUpload'

function formatBytes(n: number): string {
  if (n < 1024) return `${n} o`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} Ko`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} Mo`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} Go`
}

export function UploadForm() {
  const [file, setFile] = useState<File | null>(null)
  const [password, setPassword] = useState('')
  const [ttlDays, setTtlDays] = useState<number>(7)
  const [maxDownloads, setMaxDownloads] = useState<number>(10)
  const [dragOver, setDragOver] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const { upload, progress, status, error } = useFileUpload()

  const isUploading = status === 'uploading'

  const onSelect = (e: ChangeEvent<HTMLInputElement>) => {
    setFile(e.target.files?.[0] ?? null)
  }

  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault()
    setDragOver(false)
    const dropped = e.dataTransfer.files?.[0]
    if (dropped) setFile(dropped)
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!file) return
    await upload(file, {
      password: password || undefined,
      ttlDays,
      maxDownloads,
    })
    setFile(null)
    setPassword('')
    if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <div className="page upload">
      <h1 className="page__title">Uploader un fichier</h1>
      <p className="muted">
        Glisse un fichier dans la zone ou clique pour le sélectionner.
      </p>

      <form onSubmit={onSubmit} className="upload__form">
        {/* Zone drag & drop */}
        <label
          className={`dropzone-box ${dragOver ? 'is-over' : ''} ${file ? 'has-file' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          <input
            ref={inputRef}
            type="file"
            onChange={onSelect}
            disabled={isUploading}
            hidden
          />
          {file ? (
            <div className="dropzone-box__file">
              <div className="dropzone-box__icon">📄</div>
              <div className="dropzone-box__info">
                <strong>{file.name}</strong>
                <span>{formatBytes(file.size)} · {file.type || 'type inconnu'}</span>
              </div>
              <button
                type="button"
                className="dropzone-box__clear"
                onClick={(e) => {
                  e.preventDefault()
                  setFile(null)
                  if (inputRef.current) inputRef.current.value = ''
                }}
                disabled={isUploading}
                aria-label="Retirer le fichier"
              >
                ×
              </button>
            </div>
          ) : (
            <div className="dropzone-box__empty">
              <div className="dropzone-box__cta">Glisse un fichier ici</div>
              <div className="dropzone-box__sub">ou clique pour parcourir</div>
            </div>
          )}
        </label>

        {/* Options */}
        <div className="upload__options">
          <label className="row">
            <span>Mot de passe <em>(optionnel)</em></span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Laisser vide pour fichier non protégé"
              disabled={isUploading}
              autoComplete="new-password"
            />
          </label>

          <div className="row-group">
            <label className="row">
              <span>Expire dans (jours)</span>
              <input
                type="number"
                min={1}
                max={30}
                value={ttlDays}
                onChange={(e) => setTtlDays(Number(e.target.value))}
                disabled={isUploading}
              />
            </label>
            <label className="row">
              <span>Téléchargements max</span>
              <input
                type="number"
                min={1}
                max={1000}
                value={maxDownloads}
                onChange={(e) => setMaxDownloads(Number(e.target.value))}
                disabled={isUploading}
              />
            </label>
          </div>
        </div>

        {/* Progression */}
        {isUploading && (
          <div className="upload__progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div className="upload__progress-bar" style={{ width: `${progress}%` }} />
            <span>{progress}%</span>
          </div>
        )}

        {/* Soumission */}
        <button type="submit" disabled={!file || isUploading} className="upload__submit">
          {isUploading ? 'Envoi en cours…' : 'Uploader'}
        </button>

        {status === 'success' && <p className="msg msg--ok">Upload terminé.</p>}
        {error && <p className="msg msg--err">{error}</p>}
      </form>
    </div>
  )
}

export default UploadForm
