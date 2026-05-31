import { useEffect, useState } from 'react'

import { AuthProvider, useAuth } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import { AuthScreen } from './components/AuthScreen'
import { Dashboard } from './components/Dashboard'
import { DownloadPage } from './components/DownloadPage'

/**
 * Mini-routing par hash :
 *  - #/d/{fileId}  → page publique de téléchargement
 *  - sinon         → App authentifiée (Auth + Dashboard)
 */
function useHashRoute() {
  const [hash, setHash] = useState<string>(window.location.hash)
  useEffect(() => {
    const onChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  const match = hash.match(/^#\/d\/([^/?#]+)/)
  return match ? { kind: 'download' as const, fileId: decodeURIComponent(match[1]) } : { kind: 'app' as const }
}

function Gate() {
  const { status } = useAuth()
  if (status === 'loading') {
    return (
      <div className="app-loading">
        <span className="spinner spinner--lg" />
      </div>
    )
  }
  return status === 'authenticated' ? <Dashboard /> : <AuthScreen />
}

export default function App() {
  const route = useHashRoute()

  return (
    <ToastProvider>
      <AuthProvider>
        <div className="app">
          {route.kind === 'download' ? (
            <DownloadPage fileId={route.fileId} />
          ) : (
            <Gate />
          )}
        </div>
      </AuthProvider>
    </ToastProvider>
  )
}
