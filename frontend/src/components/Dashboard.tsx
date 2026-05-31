import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { UploadForm } from './UploadForm'
import { FileList } from './FileList'

type Page = 'upload' | 'files'

export function Dashboard() {
  const { user, logout } = useAuth()
  const [page, setPage] = useState<Page>('upload')

  return (
    <div className="dash">
      <header className="dash__header">
        <span className="dash__brand">vault·share</span>

        <nav className="dash__nav">
          <button
            className={page === 'upload' ? 'is-active' : ''}
            onClick={() => setPage('upload')}
          >
            Upload
          </button>
          <button
            className={page === 'files' ? 'is-active' : ''}
            onClick={() => setPage('files')}
          >
            Mes fichiers
          </button>
        </nav>

        <div className="dash__user">
          <span>{user?.email}</span>
          <button onClick={() => void logout()}>Déconnexion</button>
        </div>
      </header>

      <main className="dash__main">
        {page === 'upload' && <UploadForm />}
        {page === 'files' && <FileList />}
      </main>
    </div>
  )
}
