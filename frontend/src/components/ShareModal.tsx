import { useEffect, useMemo, useState } from 'react'
import { api, type VaultFile } from '../lib/api'
import { useToast } from '../context/ToastContext'

interface Props {
  file: VaultFile
  onClose: () => void
}

const TTL_OPTIONS = [
  { label: '5 min', value: 5 },
  { label: '10 min', value: 10 },
  { label: '30 min', value: 30 },
  { label: '1 h', value: 60 },
  { label: '24 h', value: 1440 },
]

export function ShareModal({ file, onClose }: Props) {
  const { push } = useToast()
  const [ttl, setTtl] = useState(10)
  const [emailsInput, setEmailsInput] = useState('')
  const [maxDl, setMaxDl] = useState<number | ''>('')
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState<string | null>(null)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const emails = useMemo(
    () =>
      emailsInput
        .split(/[\s,;]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    [emailsInput],
  )

  async function onCreate() {
    setBusy(true)
    try {
      const { downloadUrl } = await api.createShare({
        fileId: file.id,
        ttlMinutes: ttl,
        allowedEmails: emails,
        maxDownloads: maxDl === '' ? null : Number(maxDl),
      })
      const fullUrl = `${window.location.origin}${downloadUrl}`
      setLink(fullUrl)
      push('success', 'Lien éphémère généré.')
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Échec de la création du lien')
    } finally {
      setBusy(false)
    }
  }

  async function onCopy() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      push('info', 'Lien copié dans le presse-papier.')
    } catch {
      push('error', 'Impossible de copier.')
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <header className="modal__header">
          <div>
            <h3>Partager un fichier</h3>
            <p className="modal__sub">{file.originalName}</p>
          </div>
          <button className="btn btn--icon" onClick={onClose} aria-label="Fermer">×</button>
        </header>

        {!link ? (
          <>
            <div className="modal__body">
              <div className="field">
                <span className="field__label">Durée de validité</span>
                <div className="chips">
                  {TTL_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`chip ${ttl === opt.value ? 'is-active' : ''}`}
                      onClick={() => setTtl(opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="field">
                <span className="field__label">
                  Restreindre aux e-mails <span className="field__optional">(optionnel)</span>
                </span>
                <input
                  type="text"
                  placeholder="alice@ex.com, bob@ex.com"
                  value={emailsInput}
                  onChange={(e) => setEmailsInput(e.target.value)}
                />
                {emails.length > 0 && (
                  <div className="chips chips--tight">
                    {emails.map((e) => (
                      <span key={e} className="chip chip--readonly">{e}</span>
                    ))}
                  </div>
                )}
              </label>

              <label className="field">
                <span className="field__label">
                  Nombre max de téléchargements <span className="field__optional">(optionnel)</span>
                </span>
                <input
                  type="number"
                  min={1}
                  value={maxDl}
                  onChange={(e) => setMaxDl(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="Illimité"
                />
              </label>
            </div>
            <footer className="modal__footer">
              <button className="btn btn--ghost" onClick={onClose}>Annuler</button>
              <button className="btn btn--primary" onClick={onCreate} disabled={busy}>
                {busy ? <span className="spinner" /> : 'Générer le lien'}
              </button>
            </footer>
          </>
        ) : (
          <>
            <div className="modal__body">
              <div className="link-card">
                <span className="link-card__label">Lien éphémère</span>
                <div className="link-card__row">
                  <input readOnly value={link} className="link-card__input" />
                  <button className="btn btn--primary btn--sm" onClick={onCopy}>Copier</button>
                </div>
                <p className="link-card__hint">
                  Expire dans {ttl} min · {emails.length > 0 ? `réservé à ${emails.length} adresse(s)` : 'accessible avec ce seul lien'}
                  {maxDl !== '' && ` · max ${maxDl} téléchargement(s)`}
                </p>
              </div>
            </div>
            <footer className="modal__footer">
              <button className="btn btn--ghost" onClick={() => { setLink(null) }}>Nouveau lien</button>
              <button className="btn btn--primary" onClick={onClose}>Terminé</button>
            </footer>
          </>
        )}
      </div>
    </div>
  )
}
