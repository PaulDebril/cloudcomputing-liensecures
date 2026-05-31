export interface ApiUser {
  id: string
  email: string
  displayName: string
  createdAt: string
}

export interface VaultFile {
  id: string
  originalName: string
  mimeType: string
  size: number
  createdAt: string
}

export interface Share {
  id: string
  fileId: string
  ownerId: string
  createdAt: string
  expiresAt: string
  ttlMinutes: number
  allowedUserIds: string[]
  allowedEmails: string[]
  maxDownloads: number | null
  downloadCount: number
  revoked: boolean
}

export interface AuditEvent {
  id: string
  timestamp: string
  action: string
  userId: string | null
  targetId: string | null
  status: 'success' | 'denied' | 'failed'
  metadata: Record<string, unknown>
  ip: string | null
}

export interface AuditAlert {
  userId: string
  type: string
  count: number
}

const TOKEN_KEY = 'vault.session.token'

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (!headers.has('Content-Type') && init.body && typeof init.body === 'string') {
    headers.set('Content-Type', 'application/json')
  }
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const res = await fetch(`/api${path}`, { ...init, headers })
  if (res.status === 204) return undefined as T
  const contentType = res.headers.get('content-type') || ''
  const isJson = contentType.includes('application/json')
  const payload = isJson ? await res.json() : await res.text()
  if (!res.ok) {
    const message = (isJson && (payload as { error?: string }).error) || res.statusText || 'REQUEST_FAILED'
    throw new ApiError(message, res.status)
  }
  return payload as T
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export const api = {
  // auth
  register: (email: string, password: string, displayName?: string) =>
    request<{ user: ApiUser; token: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, displayName }),
    }),
  login: (email: string, password: string) =>
    request<{ user: ApiUser; token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  me: () => request<{ user: ApiUser }>('/auth/me'),
  listUsers: () => request<{ users: ApiUser[] }>('/auth/users'),

  // files
  uploadFile: (file: File, onProgress?: (pct: number) => void) =>
    new Promise<{ file: VaultFile }>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      const form = new FormData()
      form.append('file', file)
      xhr.open('POST', '/api/files')
      const token = getToken()
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) {
          onProgress(Math.round((e.loaded / e.total) * 100))
        }
      }
      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText)
          if (xhr.status >= 200 && xhr.status < 300) resolve(data)
          else reject(new ApiError(data.error || 'UPLOAD_FAILED', xhr.status))
        } catch {
          reject(new ApiError('UPLOAD_FAILED', xhr.status))
        }
      }
      xhr.onerror = () => reject(new ApiError('NETWORK_ERROR', 0))
      xhr.send(form)
    }),
  listFiles: () => request<{ files: VaultFile[] }>('/files'),
  deleteFile: (id: string) => request<void>(`/files/${id}`, { method: 'DELETE' }),
  downloadFileUrl: (id: string) => `/api/files/${id}/download`,

  // shares
  createShare: (payload: {
    fileId: string
    ttlMinutes?: number
    allowedEmails?: string[]
    allowedUserIds?: string[]
    maxDownloads?: number | null
  }) =>
    request<{ share: Share; token: string; downloadUrl: string }>('/shares', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listShares: () => request<{ shares: Share[] }>('/shares'),
  revokeShare: (id: string) => request<{ share: Share }>(`/shares/${id}`, { method: 'DELETE' }),

  // audit
  listAudit: (scope: 'mine' | 'all' = 'mine', limit = 100) =>
    request<{ logs: AuditEvent[]; scope: string }>(`/audit?scope=${scope}&limit=${limit}`),
  listAlerts: () => request<{ alerts: AuditAlert[] }>('/audit/alerts'),
}
