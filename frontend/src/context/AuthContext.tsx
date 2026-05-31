/**
 * Contexte d'authentification — version Firebase Auth.
 * Conserve la même surface publique que la version legacy (Express)
 * pour éviter de casser les composants existants (AuthScreen, Dashboard…).
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth'

import { auth } from '../lib/firebase'

// Forme de l'utilisateur exposée à l'UI (compat avec l'ancien ApiUser)
export interface AuthUser {
  id: string
  email: string
  displayName: string
  createdAt: string
}

interface AuthContextValue {
  user: AuthUser | null
  status: 'loading' | 'authenticated' | 'anonymous'
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string, displayName?: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function toAuthUser(fbUser: FirebaseUser): AuthUser {
  return {
    id: fbUser.uid,
    email: fbUser.email ?? '',
    displayName: fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'Utilisateur'),
    createdAt: fbUser.metadata.creationTime ?? new Date().toISOString(),
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [status, setStatus] = useState<AuthContextValue['status']>('loading')

  // Synchronisation de l'état Firebase Auth -> contexte React
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        setUser(toAuthUser(fbUser))
        setStatus('authenticated')
      } else {
        setUser(null)
        setStatus('anonymous')
      }
    })
    return unsubscribe
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    // signIn déclenche onAuthStateChanged qui met à jour l'état
    await signInWithEmailAndPassword(auth, email, password)
  }, [])

  const register = useCallback(async (email: string, password: string, displayName?: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password)
    if (displayName) {
      await updateProfile(cred.user, { displayName })
      // Re-pousse l'utilisateur mis à jour pour rafraîchir le displayName
      setUser(toAuthUser(cred.user))
    }
  }, [])

  const logout = useCallback(async () => {
    await signOut(auth)
  }, [])

  const value = useMemo(
    () => ({ user, status, login, register, logout }),
    [user, status, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
