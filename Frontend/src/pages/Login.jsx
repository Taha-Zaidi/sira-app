import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { HiOutlineEye, HiOutlineEyeSlash, HiOutlineLockClosed, HiOutlineEnvelope } from 'react-icons/hi2'
import { useAuth } from '../context/AuthContext'
import { defaultRouteFor, hasRole, SOC_STAFF_ROLES } from '../constant/roles'
import { Button, Field, Input, Logo } from '../components/ui'

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validate({ email, password }) {
  const errors = {}
  if (!email.trim()) errors.email = 'Enter your work email.'
  else if (!EMAIL_RX.test(email.trim())) errors.email = 'This does not look like an email address.'
  if (!password) errors.password = 'Enter your password.'
  return errors
}

// Pichhe ghoomta hua radar: is page ki ek hi animation
function RadarBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            'linear-gradient(var(--color-line) 1px, transparent 1px), linear-gradient(90deg, var(--color-line) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage: 'radial-gradient(ellipse at center, black 20%, transparent 70%)',
          WebkitMaskImage: 'radial-gradient(ellipse at center, black 20%, transparent 70%)',
        }}
      />
      <div className="absolute left-1/2 top-1/2 h-[900px] w-[900px] -translate-x-1/2 -translate-y-1/2">
        {[1, 0.72, 0.44].map((s) => (
          <div key={s} className="absolute inset-0 m-auto rounded-full border border-brand/15" style={{ width: `${s * 100}%`, height: `${s * 100}%` }} />
        ))}
        <div
          className="absolute inset-0 rounded-full animate-sweep"
          style={{ background: 'conic-gradient(from 0deg, transparent 0deg, transparent 300deg, rgb(59 142 240 / 0.22) 360deg)' }}
        />
      </div>
    </div>
  )
}

export default function Login() {
  const { login, isAuthenticated, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ email: '', password: '' })
  const [touched, setTouched] = useState({})
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [serverError, setServerError] = useState('')

  if (isAuthenticated) return <Navigate to={defaultRouteFor(user.role)} replace />

  const errors = validate(form)
  const show = (k) => (touched[k] ? errors[k] : undefined)
  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    setServerError('')
  }

  const submit = async (e) => {
    e.preventDefault()
    setTouched({ email: true, password: true })
    if (Object.keys(errors).length) return
    setSubmitting(true)
    setServerError('')
    try {
      const { user: u, redirectTo } = await login(form.email, form.password)
      // Jahan se aaye the wahin wapas (agar us page ki ijazat ho)
      const from = location.state?.from?.pathname
      const canGoBack = from && from.startsWith('/dashboard') && (from.startsWith('/dashboard/cases') || hasRole(u, SOC_STAFF_ROLES))
      navigate(canGoBack ? from : redirectTo, { replace: true })
    } catch (err) {
      setServerError(
        err.statusCode === 401
          ? 'Email or password is incorrect, or the account is turned off.'
          : err.message
      )
      setSubmitting(false)
    }
  }

  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-base px-4 py-10">
      <RadarBackdrop />

      <main className="relative w-full max-w-[380px]">
        <div className="rounded-2xl border border-line bg-panel/90 p-7 shadow-pop backdrop-blur sm:p-8">
          <div className="mb-7 flex flex-col items-center text-center">
            <Link to="/" aria-label="SIRA home">
              <Logo className="text-[22px]" />
            </Link>
            <h1 className="mt-5 text-[19px] font-semibold">Sign in to the SOC console</h1>
            <p className="mt-1 text-[13px] text-ink-muted">Use the account your SOC lead created for you.</p>
          </div>

          <form onSubmit={submit} noValidate className="space-y-4">
            <Field label="Email" error={show('email')}>
              {(p) => (
                <Input
                  {...p}
                  icon={HiOutlineEnvelope}
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  placeholder="you@company.com"
                  value={form.email}
                  onChange={set('email')}
                  onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                  data-autofocus
                  autoFocus
                />
              )}
            </Field>

            <Field label="Password" error={show('password')}>
              {(p) => (
                <div className="relative">
                  <HiOutlineLockClosed aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" />
                  <input
                    {...p}
                    className="control px-8"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Password"
                    value={form.password}
                    onChange={set('password')}
                    onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded text-ink-faint hover:text-ink"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <HiOutlineEyeSlash aria-hidden /> : <HiOutlineEye aria-hidden />}
                  </button>
                </div>
              )}
            </Field>

            {serverError && (
              <p role="alert" className="rounded-md border border-sev-critical/30 bg-sev-critical/10 px-3 py-2 text-[13px] text-danger-text">
                {serverError}
              </p>
            )}

            <Button type="submit" variant="primary" className="h-10 w-full" loading={submitting}>
              Sign in
            </Button>
          </form>

          <p className="mt-5 text-center text-[12.5px] text-ink-faint">Forgot your password? Ask your SOC lead to reset it.</p>
        </div>
        <p className="mt-5 text-center text-[12px] text-ink-faint">SIRA Security Operations, version 3.0</p>
      </main>
    </div>
  )
}
