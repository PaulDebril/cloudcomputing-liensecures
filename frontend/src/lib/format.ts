export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let value = bytes / 1024
  let i = 0
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024
    i += 1
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[i]}`
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function formatRelativeTime(iso: string): string {
  const now = Date.now()
  const target = new Date(iso).getTime()
  const diff = target - now
  const absMs = Math.abs(diff)
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour

  if (absMs < minute) {
    const s = Math.round(absMs / 1000)
    return diff < 0 ? `il y a ${s}s` : `dans ${s}s`
  }
  if (absMs < hour) {
    const m = Math.round(absMs / minute)
    return diff < 0 ? `il y a ${m}min` : `dans ${m}min`
  }
  if (absMs < day) {
    const h = Math.round(absMs / hour)
    return diff < 0 ? `il y a ${h}h` : `dans ${h}h`
  }
  const d = Math.round(absMs / day)
  return diff < 0 ? `il y a ${d}j` : `dans ${d}j`
}

export function fileIcon(mimeType: string): string {
  if (mimeType.startsWith('image/')) return 'IMG'
  if (mimeType.startsWith('video/')) return 'VID'
  if (mimeType.startsWith('audio/')) return 'AUD'
  if (mimeType === 'application/pdf') return 'PDF'
  if (mimeType.includes('zip') || mimeType.includes('compressed')) return 'ZIP'
  if (mimeType.includes('json') || mimeType.includes('xml')) return '{ }'
  if (mimeType.startsWith('text/')) return 'TXT'
  return 'DOC'
}
