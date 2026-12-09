import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';

export default function AdminLoginScreen() {
  const { session, isAdmin, loading, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!loading && session && isAdmin) {
    const from = location.state?.from?.pathname || '/overview';
    return <Navigate to={from} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const res = await signIn(email.trim(), password);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Unable to sign in.');
      return;
    }
    const from = location.state?.from?.pathname || '/overview';
    navigate(from, { replace: true });
  };

  return (
    <div className="min-h-screen bg-light-surface flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-light-surface-container-lowest rounded-lg border border-light-outline-variant/40 shadow-[0_8px_32px_rgba(25,28,28,0.06)] p-7 flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              spa
            </span>
          </div>
          <div>
            <h1 className="font-headline text-[24px] leading-none text-light-on-surface">Unstuck</h1>
            <p className="font-mono text-[11px] uppercase tracking-wider text-light-primary font-semibold mt-1">
              Admin Console
            </p>
          </div>
        </div>

        <div>
          <h2 className="font-headline text-[20px] text-light-on-surface">Sign in to Operations</h2>
          <p className="font-body text-[13px] text-light-on-surface-variant mt-1">
            Restricted to authorized Unstuck administrators.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded-md bg-light-error-container text-light-on-error-container font-body text-[13px] font-medium"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="admin-email" className="font-body text-[13px] font-bold text-light-on-surface">
              Email address
            </label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@unstuck.care"
              className="w-full px-3.5 py-2.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-[14px] text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="admin-password" className="font-body text-[13px] font-bold text-light-on-surface">
              Password
            </label>
            <div className="relative">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full pl-3.5 pr-11 py-2.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-[14px] text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md inline-flex items-center justify-center text-light-outline hover:text-light-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 w-full py-2.5 px-4 rounded-md bg-light-primary text-light-on-primary font-body text-[14px] font-bold hover:bg-light-primary-container transition-colors disabled:opacity-60"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="font-body text-[12px] text-light-on-surface-variant text-center border-t border-light-outline-variant/30 pt-4">
          Need access or password reset? Contact the platform owner.
        </p>
      </div>
    </div>
  );
}
