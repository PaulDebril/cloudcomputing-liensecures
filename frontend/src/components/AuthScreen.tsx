import { useState, type FormEvent } from 'react'
import { FirebaseError } from 'firebase/app'

import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

type Mode = 'login' | 'register'

// Correspondance code Firebase Auth -> message FR
const ERROR_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Identifiants invalides.',
  'auth/invalid-email': 'Adresse e-mail invalide.',
  'auth/user-not-found': 'Aucun compte avec cette adresse.',
  'auth/wrong-password': 'Mot de passe incorrect.',
  'auth/email-already-in-use': 'Cette adresse e-mail est déjà utilisée.',
  'auth/weak-password': 'Mot de passe trop faible (min. 6 caractères).',
  'auth/network-request-failed': 'Problème réseau, réessaie.',
  'auth/too-many-requests': 'Trop de tentatives, réessaie plus tard.',
}

export function AuthScreen() {
  const { login, register } = useAuth()
  const { push } = useToast()
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      if (mode === 'login') {
        await login(email, password)
        push('success', 'Bienvenue dans le coffre.')
      } else {
        await register(email, password, displayName || undefined)
        push('success', 'Compte créé. Le coffre est à toi.')
      }
    } catch (err) {
      const code = err instanceof FirebaseError ? err.code : 'unknown'
      push('error', ERROR_MESSAGES[code] ?? 'Une erreur est survenue.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth">
      <div className="auth__panel">
        <div className="auth__brand">
          <div className="logo">
            <span className="logo__mark" aria-hidden>
              <svg viewBox="0 0 32 32" width="28" height="28">
                <defs>
                  <linearGradient id="lg" x1="0" x2="1" y1="0" y2="1">
                    <stop offset="0%" stopColor="#a855f7" />
                    <stop offset="100%" stopColor="#22d3ee" />
                  </linearGradient>
                </defs>
                <rect x="6" y="12" width="20" height="16" rx="3" fill="url(#lg)" />
                <path d="M11 12V8a5 5 0 0 1 10 0v4" fill="none" stroke="url(#lg)" strokeWidth="2.5" strokeLinecap="round" />
                <circle cx="16" cy="20" r="2" fill="#0b0a18" />
                <rect x="15" y="20" width="2" height="4" fill="#0b0a18" />
              </svg>
            </span>
            <span className="logo__text">
              vault<span className="logo__dot">·</span>share
            </span>
          </div>
          <p className="auth__tagline">
            Partage de fichiers chiffré, éphémère, audité — 100% serverless.
          </p>

          <ul className="auth__bullets">
            <li><span className="bullet-dot" /> Liens à durée de vie limitée</li>
            <li><span className="bullet-dot" /> Confinement strict par utilisateur</li>
            <li><span className="bullet-dot" /> Audit temps réel pour chaque accès</li>
          </ul>
        </div>

        <form className="auth__form" onSubmit={handleSubmit}>
          <div className="tabs tabs--pill">
            <button
              type="button"
              className={`tabs__btn ${mode === 'login' ? 'is-active' : ''}`}
              onClick={() => setMode('login')}
            >
              Connexion
            </button>
            <button
              type="button"
              className={`tabs__btn ${mode === 'register' ? 'is-active' : ''}`}
              onClick={() => setMode('register')}
            >
              Inscription
            </button>
          </div>

          <label className="field">
            <span className="field__label">Adresse e-mail</span>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alice@example.com"
            />
          </label>

          {mode === 'register' && (
            <label className="field">
              <span className="field__label">Nom affiché (optionnel)</span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Alice"
              />
            </label>
          )}

          <label className="field">
            <span className="field__label">Mot de passe</span>
            <input
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </label>

          <button type="submit" className="btn btn--primary btn--lg" disabled={busy}>
            {busy ? (
              <span className="spinner" aria-hidden />
            ) : mode === 'login' ? (
              'Entrer dans le coffre'
            ) : (
              'Créer mon coffre'
            )}
          </button>

          <p className="auth__hint">
            {mode === 'login' ? (
              <>
                Pas encore de compte ?{' '}
                <button type="button" className="link" onClick={() => setMode('register')}>
                  Crée-le en 10 secondes.
                </button>
              </>
            ) : (
              <>
                Déjà inscrit ?{' '}
                <button type="button" className="link" onClick={() => setMode('login')}>
                  Connecte-toi.
                </button>
              </>
            )}
          </p>
        </form>
      </div>

      <footer className="auth__footer">
        <span className="badge">JWT</span>
        <span className="badge">Liens signés</span>
        <span className="badge">Audit Big Data</span>
        <span className="badge">Serverless</span>
      </footer>
    </div>
  )
}
