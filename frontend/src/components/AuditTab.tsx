import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, type AuditAlert, type AuditEvent } from '../lib/api'
import { useToast } from '../context/ToastContext'
import { formatDateTime } from '../lib/format'

const ACTION_LABEL: Record<string, string> = {
  AUTH_REGISTER: 'Inscription',
  AUTH_LOGIN: 'Connexion',
  FILE_UPLOAD: 'Upload',
  FILE_DOWNLOAD: 'Téléchargement',
  FILE_DELETE: 'Suppression',
  SHARE_CREATE: 'Création de lien',
  SHARE_REVOKE: 'Révocation',
  SHARE_INSPECT: 'Consultation lien',
}

export function AuditTab() {
  const { push } = useToast()
  const [scope, setScope] = useState<'mine' | 'all'>('mine')
  const [logs, setLogs] = useState<AuditEvent[] | null>(null)
  const [alerts, setAlerts] = useState<AuditAlert[]>([])
  const [autoRefresh, setAutoRefresh] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const [{ logs }, { alerts }] = await Promise.all([api.listAudit(scope, 200), api.listAlerts()])
      setLogs(logs)
      setAlerts(alerts)
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Erreur de chargement')
    }
  }, [push, scope])

  useEffect(() => {
    refresh()
  }, [refresh])

  useEffect(() => {
    if (!autoRefresh) return
    const id = setInterval(refresh, 4000)
    return () => clearInterval(id)
  }, [autoRefresh, refresh])

  const counts = useMemo(() => {
    const c = { success: 0, denied: 0, failed: 0 }
    for (const l of logs ?? []) c[l.status] += 1
    return c
  }, [logs])

  return (
    <section className="panel">
      <div className="panel__header">
        <div>
          <h2 className="panel__title">Audit temps réel</h2>
          <p className="panel__subtitle">
            Chaque action critique est ingérée — prête pour un pipeline Big Data (BigQuery).
          </p>
        </div>
        <div className="audit-controls">
          <div className="seg">
            <button
              className={`seg__btn ${scope === 'mine' ? 'is-active' : ''}`}
              onClick={() => setScope('mine')}
            >
              Mes events
            </button>
            <button
              className={`seg__btn ${scope === 'all' ? 'is-active' : ''}`}
              onClick={() => setScope('all')}
            >
              Tous
            </button>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
            />
            <span className="switch__track"><span className="switch__thumb" /></span>
            <span className="switch__label">Live</span>
          </label>
        </div>
      </div>

      <div className="stats-row">
        <div className="stat stat--accent">
          <span className="stat__value">{logs?.length ?? 0}</span>
          <span className="stat__label">Events</span>
        </div>
        <div className="stat stat--success">
          <span className="stat__value">{counts.success}</span>
          <span className="stat__label">Succès</span>
        </div>
        <div className="stat stat--warning">
          <span className="stat__value">{counts.denied}</span>
          <span className="stat__label">Refusés</span>
        </div>
        <div className="stat stat--danger">
          <span className="stat__value">{counts.failed}</span>
          <span className="stat__label">Échecs</span>
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="alerts">
          <div className="alerts__header">
            <span className="alerts__icon">⚠</span>
            <strong>Comportements suspects détectés</strong>
          </div>
          <ul>
            {alerts.map((a, i) => (
              <li key={`${a.userId}-${i}`}>
                <code>{a.userId}</code> · {a.type} · <strong>{a.count}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}

      {logs === null ? (
        <div className="empty">Chargement…</div>
      ) : logs.length === 0 ? (
        <div className="empty">
          <h3>Aucun événement</h3>
          <p>Les actions à venir s'afficheront ici en temps réel.</p>
        </div>
      ) : (
        <ol className="timeline">
          {logs.map((e) => (
            <li key={e.id} className={`timeline__item timeline__item--${e.status}`}>
              <div className="timeline__bullet" aria-hidden />
              <div className="timeline__body">
                <div className="timeline__line">
                  <span className={`pill pill--${e.status}`}>{e.status}</span>
                  <strong>{ACTION_LABEL[e.action] ?? e.action}</strong>
                  <span className="timeline__time">{formatDateTime(e.timestamp)}</span>
                </div>
                <div className="timeline__details">
                  {e.targetId && <span>cible: <code>{e.targetId}</code></span>}
                  {e.ip && <span>ip: <code>{e.ip}</code></span>}
                  {e.metadata && Object.keys(e.metadata).length > 0 && (
                    <span className="timeline__meta">
                      {Object.entries(e.metadata).map(([k, v]) => (
                        <span key={k} className="meta-tag">
                          {k}=<code>{String(v)}</code>
                        </span>
                      ))}
                    </span>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
