import { useEffect, useId, useRef, useState, type FormEvent, type InputHTMLAttributes } from 'react'
import { useAuth, useToast } from '../context/contexts'
import type { SessionUser } from '../types'
import { Icon, type IconName } from './Icon'

export type AuthMode = 'login' | 'register'

function Field({
  icon,
  label,
  error,
  toggleable,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { icon: IconName; label: string; error?: string; toggleable?: boolean }) {
  const id = useId()
  const [show, setShow] = useState(false)
  const type = toggleable ? (show ? 'text' : 'password') : input.type
  return (
    <div className={`auth-field ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className="auth-input">
        <Icon name={icon} size={18} />
        <input id={id} {...input} type={type} aria-invalid={!!error} />
        {toggleable && (
          <button
            type="button"
            className="auth-eye"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? 'Hide password' : 'Show password'}
          >
            <Icon name={show ? 'eyeOff' : 'eye'} size={18} />
          </button>
        )}
      </div>
      {error && <span className="auth-field-error">{error}</span>}
    </div>
  )
}

function strength(pw: string) {
  let score = 0
  if (pw.length >= 6) score++
  if (pw.length >= 10) score++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++
  return score
}
const STRENGTH_LABEL = ['Too short', 'Weak', 'Fair', 'Good', 'Strong']

/**
 * Split-panel sign-in / registration UI. Used inside the login dialog and on
 * the /login and /register pages.
 */
export function AuthPanel({
  mode,
  onModeChange,
  onSuccess,
  onClose,
}: {
  mode: AuthMode
  onModeChange: (m: AuthMode) => void
  onSuccess: (user: SessionUser) => void
  onClose?: () => void
}) {
  const { login, register } = useAuth()
  const { notify } = useToast()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [agree, setAgree] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const firstInput = useRef<HTMLDivElement>(null)

  // Move focus to the first field whenever the tab changes
  useEffect(() => {
    firstInput.current?.querySelector('input')?.focus()
  }, [mode])

  const switchTo = (m: AuthMode) => {
    setError(null)
    setFieldErrors({})
    onModeChange(m)
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const errs: Record<string, string> = {}
    if (mode === 'register') {
      if (name.trim().length < 2) errs.name = 'Please enter your full name'
      if (password.length < 6) errs.password = 'Use at least 6 characters'
      if (confirm !== password) errs.confirm = 'Passwords do not match'
      if (!agree) errs.agree = 'Please accept the terms to continue'
    }
    setFieldErrors(errs)
    if (Object.keys(errs).length) return

    setBusy(true)
    try {
      const u = mode === 'login' ? await login(email, password) : await register(name, email, password)
      notify(mode === 'login' ? `Welcome back, ${u.name.split(' ')[0]}!` : `Welcome to Aaditya Pharmex, ${u.name.split(' ')[0]}!`)
      onSuccess(u)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setBusy(false)
    }
  }

  const pwScore = strength(password)

  return (
    <div className="auth-panel">
      <aside className="auth-aside" aria-hidden="true">
        <div className="auth-aside-brand">
          <span className="brand-mark">
            <svg viewBox="0 0 24 24" width="20" height="20">
              <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z" fill="currentColor" />
            </svg>
          </span>
          <span>
            AADITYA<span className="auth-aside-sub">PHARMEX</span>
          </span>
        </div>
        <div>
          <h2>{mode === 'login' ? 'Welcome back' : 'Join Aaditya Pharmex'}</h2>
          <p>
            {mode === 'login'
              ? 'Sign in to access your cart, saved details and order history.'
              : 'Create a free account to order medicines and track every delivery.'}
          </p>
          <ul className="auth-perks">
            {['Genuine medicines from licensed distributors', 'Your cart saved across devices', 'Fast checkout with saved address', 'Track orders in real time'].map((t) => (
              <li key={t}>
                <span>
                  <Icon name="check" size={14} />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="auth-aside-foot">
          <Icon name="shield" size={16} /> Your data is kept private and secure
        </div>
        <div className="auth-aside-orb o1" />
        <div className="auth-aside-orb o2" />
      </aside>

      <div className="auth-main">
        {onClose && (
          <button className="icon-btn auth-close" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        )}

        <div className="auth-tabs" role="tablist" aria-label="Account">
          <button role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => switchTo('login')}>
            Sign in
          </button>
          <button role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'active' : ''} onClick={() => switchTo('register')}>
            Create account
          </button>
          <span className={`auth-tab-ink ${mode}`} />
        </div>

        <div className="auth-heading">
          <h3>{mode === 'login' ? 'Sign in to your account' : 'Create your account'}</h3>
          <p className="muted small">
            {mode === 'login' ? 'Enter your email and password to continue.' : 'It only takes a minute.'}
          </p>
        </div>

        <form className="auth-form" onSubmit={onSubmit} noValidate={mode === 'register'}>
          <div ref={firstInput} className="auth-fields" key={mode}>
            {mode === 'register' && (
              <Field icon="user" label="Full name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya Sharma" error={fieldErrors.name} />
            )}
            <Field icon="mail" label="Email address" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            <div className={mode === 'register' ? 'auth-pw-row' : undefined}>
              <Field
                icon="lock"
                label="Password"
                toggleable
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'login' ? 'Your password' : 'Min. 6 characters'}
                error={fieldErrors.password}
              />
              {mode === 'register' && (
                <Field icon="lock" label="Confirm password" toggleable autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Re-enter password" error={fieldErrors.confirm} />
              )}
            </div>
            {mode === 'register' && password && (
              <div className="pw-meter" aria-live="polite">
                <div className="pw-bars">
                  {[1, 2, 3, 4].map((i) => (
                    <span key={i} className={i <= pwScore ? `on s${pwScore}` : ''} />
                  ))}
                </div>
                <span className="small muted">{STRENGTH_LABEL[pwScore]}</span>
              </div>
            )}
            {mode === 'register' && (
              <>
                <label className={`checkbox small auth-agree ${fieldErrors.agree ? 'has-error' : ''}`}>
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                  <span>
                    I agree to the <a href="#" onClick={(e) => e.preventDefault()}>Terms of Service</a> and{' '}
                    <a href="#" onClick={(e) => e.preventDefault()}>Privacy Policy</a>
                  </span>
                </label>
                {fieldErrors.agree && <span className="auth-field-error">{fieldErrors.agree}</span>}
              </>
            )}
          </div>

          {error && (
            <div className="alert alert-error auth-alert" role="alert">
              <Icon name="alert" size={16} /> {error}
            </div>
          )}

          <button className="btn btn-primary btn-lg full auth-submit" disabled={busy}>
            {busy ? <span className="btn-spinner" aria-hidden="true" /> : null}
            {busy ? (mode === 'login' ? 'Signing in…' : 'Creating account…') : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p className="auth-switch small">
          {mode === 'login' ? (
            <>
              New to Aaditya Pharmex? <button className="link" onClick={() => switchTo('register')}>Create an account</button>
            </>
          ) : (
            <>
              Already have an account? <button className="link" onClick={() => switchTo('login')}>Sign in</button>
            </>
          )}
        </p>
      </div>
    </div>
  )
}

/** The panel inside a modal backdrop (Esc / click outside to close, body scroll locked). */
export function AuthDialog(props: {
  mode: AuthMode
  onModeChange: (m: AuthMode) => void
  onSuccess: (user: SessionUser) => void
  onClose: () => void
}) {
  const { onClose } = props
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  return (
    <div className="modal-backdrop auth-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="auth-dialog" role="dialog" aria-modal="true" aria-label={props.mode === 'login' ? 'Sign in' : 'Create account'}>
        <AuthPanel {...props} />
      </div>
    </div>
  )
}
