import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, type Share, type VaultFile } from '../lib/api'
import { useToast } from '../context/ToastContext'
import { formatDateTime, formatRelativeTime } from '../lib/format'

export function SharesTab() {
  const { push } = useToast()
  const [shares, setShares] = useState<Share[] | null>(null)
  const [files, setFiles] = useState<Record<string, VaultFile>>({})
  const [now, setNow] = useState(Date.now())

  const refresh = useCallback(async () => {
    try {
      const [{ shares }, { files }] = await Promise.all([api.listShares(), api.listFiles()])
      setShares(shares.sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
      const map: Record<string, VaultFile> = {}
      for (const f of files) map[f.id] = f
      setFiles(map)
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Erreur de chargement')
    }
  }, [push])

  useEffect(() => {
    refresh()
  }, [refresh])

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const stats = useMemo(() => {
    if (!shares) return { active: 0, expired: 0, revoked: 0, downloads: 0 }
    let active = 0
    let expired = 0
    let revoked = 0
    let downloads = 0
    for (const s of shares) {
      downloads += s.downloadCount
      if (s.revoked) revoked += 1
      else if (new Date(s.expiresAt).getTime() < now) expired += 1
      else active += 1
    }
    return { active, expired, revoked, downloads }
  }, [shares, now])

  async function onRevoke(share: Share) {
    if (!confirm('Révoquer ce lien ? Il deviendra immédiatement inutilisable.')) return
    try {
      await api.revokeShare(share.id)
      push('info', 'Lien révoqué.')
      refresh()
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Échec')
    }
  }

  return (
    <section className="panel">
      <div className="panel__header">
        <div>
          <h2 className="panel__title">Partages</h2>
          <p className="panel__subtitle">
            Tous les liens éphémères que tu as générés. Tu peux les révoquer à tout moment.
          </p>
        </div>
      </div>

      <div className="stats-row">
        <div className="stat stat--accent">
          <span className="stat__value">{stats.active}</span>
          <span className="stat__label">Actifs</span>
        </div>
        <div className="stat">
          <span className="stat__value">{stats.expired}</span>
          <span className="stat__label">Expirés</span>
        </div>
        <div className="stat">
          <span className="stat__value">{stats.revoked}</span>
          <span className="stat__label">Révoqués</span>
        </div>
        <div className="stat stat--cyan">
          <span className="stat__value">{stats.downloads}</span>
          <span className="stat__label">Téléchargements</span>
        </div>
      </div>

      {shares === null ? (
        <div className="empty">Chargement…</div>
      ) : shares.length === 0 ? (
        <div className="empty">
          <h3>Aucun partage pour le moment</h3>
          <p>Génère un lien depuis le coffre-fort.</p>
        </div>
      ) : (
        <ul className="share-list">
          {shares.map((s) => {
            const expired = new Date(s.expiresAt).getTime() < now
            const status: 'active' | 'expired' | 'revoked' = s.revoked ? 'revoked' : expired ? 'expired' : 'active'
            const file = files[s.fileId]
            return (
              <li key={s.id} className={`share-row share-row--${status}`}>
                <div className="share-row__file">
                  <span className={`pill pill--${status}`}>
                    {status === 'active' ? 'Actif' : status === 'expired' ? 'Expiré' : 'Révoqué'}
                  </span>
                  <strong>{file?.originalName ?? 'Fichier introuvable'}</strong>
                </div>
                <div className="share-row__meta">
                  <div>
                    <span className="share-row__k">Expire</span>
                    <span className="share-row__v">
                      {formatRelativeTime(s.expiresAt)} · {formatDateTime(s.expiresAt)}
                    </span>
                  </div>
                  <div>
                    <span className="share-row__k">Téléchargements</span>
                    <span className="share-row__v">
                      {s.downloadCount}{s.maxDownloads ? ` / ${s.maxDownloads}` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="share-row__k">Restriction</span>
                    <span className="share-row__v">
                      {s.allowedEmails.length > 0
                        ? `${s.allowedEmails.length} e-mail(s)`
                        : 'Lien seul'}
                    </span>
                  </div>
                </div>
                <div className="share-row__actions">
                  {status === 'active' && (
                    <button className="btn btn--ghost btn--sm btn--danger" onClick={() => onRevoke(s)}>
                      Révoquer
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
