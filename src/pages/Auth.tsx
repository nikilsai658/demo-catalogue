import { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router'
import type { AuthMode } from '../components/AuthPanel'
import { useAuth, useAuthDialog } from '../context/contexts'

/**
 * Sends the visitor to the home page and opens the sign-in dialog there.
 * Used for /login, /register and for protected pages visited while signed out
 * (including right after logging out). After signing in, the dialog takes the
 * user to `redirectTo` (admins always go to /admin).
 */
export function OpenAuthDialog({ mode = 'login', redirectTo }: { mode?: AuthMode; redirectTo?: string }) {
  const { openAuth } = useAuthDialog()
  useEffect(() => {
    openAuth(mode, redirectTo)
  }, [openAuth, mode, redirectTo])
  return <Navigate to="/" replace />
}

function AuthRoute({ mode }: { mode: AuthMode }) {
  const { user } = useAuth()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from

  if (user) return <Navigate to={user.role === 'admin' ? '/admin' : (from ?? '/')} replace />
  return <OpenAuthDialog mode={mode} redirectTo={from} />
}

export const Login = () => <AuthRoute mode="login" />
export const Register = () => <AuthRoute mode="register" />
