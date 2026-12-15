import { useId, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { LeafMarkIcon } from '../components/Icons';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { env } from '../config/env';
import { ROUTES } from '../router';

interface LoginPageProps {
  onNavigate: (path: string) => void;
}

export function LoginPage({ onNavigate }: LoginPageProps) {
  const {
    login,
    logout,
    recoverDailySession,
    sessionNotice,
    canRecoverDaily,
    recoveringSession,
    returnPath,
    setReturnPath,
  } = useAuth();
  const emailId = useId();
  const passwordId = useId();
  const emailErrorId = useId();
  const passwordErrorId = useId();

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [revokingDaily, setRevokingDaily] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function handleRecoverDaily() {
    setError(null);
    const ok = await recoverDailySession();
    if (ok) {
      const target = returnPath || ROUTES.dashboard;
      setReturnPath(null);
      onNavigate(target);
    }
  }

  async function handleEndDailySession() {
    setRevokingDaily(true);
    setError(null);
    try {
      await logout();
    } finally {
      setRevokingDaily(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const nextFieldErrors: Record<string, string[]> = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      nextFieldErrors.email = ['Masukkan alamat email yang valid.'];
    }
    if (!password) {
      nextFieldErrors.password = ['Masukkan kata sandi akun Anda.'];
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError('Periksa kembali isian yang ditandai di bawah ini sebelum masuk.');
      if (nextFieldErrors.email) {
        emailRef.current?.focus();
      } else if (nextFieldErrors.password) {
        passwordRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      await login(trimmedEmail, password);
      const target = returnPath || ROUTES.dashboard;
      setReturnPath(null);
      onNavigate(target);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.validationErrors) {
          setFieldErrors(err.validationErrors);
          if (err.validationErrors.email) {
            emailRef.current?.focus();
          } else if (err.validationErrors.password) {
            passwordRef.current?.focus();
          }
        }
        if (err.status === 429) {
          setError('Terlalu banyak percobaan masuk. Tunggu sekitar 1 menit lalu coba lagi.');
        } else if (err.status === 0) {
          setError(
            'Tidak dapat terhubung ke server. Periksa koneksi jaringan Anda lalu coba lagi tanpa mengisi ulang.',
          );
        } else {
          setError(err.message);
        }
      } else {
        setError('Terjadi kendala saat memproses masuk. Silakan coba lagi.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <a href="#login-form-card" className="skip-link">
        Langsung ke formulir masuk
      </a>

      <header className="auth-topbar">
        <div className="container auth-topbar-inner">
          <a
            href={ROUTES.landing}
            className="lp-wordmark"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(ROUTES.landing);
            }}
          >
            <span className="brand-mark">
              <LeafMarkIcon size={17} />
            </span>
            <span>{env.appName}</span>
          </a>

          <div className="header-actions">
            <ThemeSwitcher />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onNavigate(ROUTES.register)}
            >
              Daftar akun
            </button>
          </div>
        </div>
      </header>

      <main className="auth-main">
        <section id="login-form-card" className="card auth-card" aria-labelledby="login-title">
          <div className="auth-heading">
            <p className="section-kicker">Portal Perkebunan</p>
            <h1 id="login-title">Masuk ke {env.appName}</h1>
            <p className="text-sm text-secondary">
              Masukkan email dan kata sandi yang terdaftar untuk membuka ruang kerja Anda.
            </p>
          </div>

          {sessionNotice && !error && (
            <div
              className={
                sessionNotice.reason === 'daily_expired' ||
                sessionNotice.reason === 'account_inactive' ||
                sessionNotice.reason === 'recovery_failed'
                  ? 'alert-box alert-box--error'
                  : 'alert-box alert-box--info'
              }
              role={
                sessionNotice.reason === 'daily_expired' ||
                sessionNotice.reason === 'account_inactive' ||
                sessionNotice.reason === 'recovery_failed'
                  ? 'alert'
                  : 'status'
              }
            >
              <span>{sessionNotice.message}</span>
            </div>
          )}

          {canRecoverDaily && (
            <div className="session-recovery-box" role="region" aria-label="Pemulihan sesi harian">
              <p className="text-sm text-secondary" style={{ margin: 0 }}>
                Status login harian Anda masih berlaku hingga pukul <strong>23.59 WIB</strong> hari
                ini. Pulihkan sesi aktif tanpa mengetik ulang email dan kata sandi, atau masuk dengan
                akun lain di bawah.
              </p>
              <div className="row-actions" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={recoveringSession || revokingDaily}
                  onClick={() => void handleRecoverDaily()}
                >
                  {recoveringSession ? 'Memulihkan sesi…' : 'Pulihkan sesi tanpa kata sandi'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={recoveringSession || revokingDaily}
                  onClick={() => void handleEndDailySession()}
                >
                  {revokingDaily ? 'Mengakhiri…' : 'Akhiri sesi harian'}
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="alert-box alert-box--error" role="alert">
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="auth-form" noValidate>
            <div className="field">
              <div className="field-label-row">
                <label htmlFor={emailId} className="field-label">
                  Alamat email
                </label>
                <span className="field-required">Wajib</span>
              </div>
              <input
                ref={emailRef}
                id={emailId}
                type="email"
                name="email"
                className="field-input"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: [] }));
                  }
                }}
                placeholder="nama@contoh.id"
                aria-invalid={Boolean(fieldErrors.email?.length)}
                aria-describedby={fieldErrors.email?.length ? emailErrorId : undefined}
              />
              {fieldErrors.email?.[0] && (
                <p id={emailErrorId} className="field-error">
                  {fieldErrors.email[0]}
                </p>
              )}
            </div>

            <div className="field">
              <div className="field-label-row">
                <label htmlFor={passwordId} className="field-label">
                  Kata sandi
                </label>
                <span className="field-required">Wajib</span>
              </div>
              <div className="password-row">
                <input
                  ref={passwordRef}
                  id={passwordId}
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  className="field-input"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: [] }));
                    }
                  }}
                  placeholder="Masukkan kata sandi"
                  aria-invalid={Boolean(fieldErrors.password?.length)}
                  aria-describedby={fieldErrors.password?.length ? passwordErrorId : undefined}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Tutup kata sandi' : 'Lihat kata sandi'}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? 'Tutup' : 'Lihat'}
                </button>
              </div>
              {fieldErrors.password?.[0] && (
                <p id={passwordErrorId} className="field-error">
                  {fieldErrors.password[0]}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary btn-full"
            >
              {submitting ? 'Memproses masuk…' : 'Masuk'}
            </button>
          </form>

          <div className="auth-divider-links">
            <p className="text-sm text-secondary">
              Belum memiliki akun?{' '}
              <a
                href={ROUTES.register}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(ROUTES.register);
                }}
              >
                Daftar akun baru
              </a>
            </p>
            <p className="text-sm text-secondary">
              Hanya ingin memeriksa pohon?{' '}
              <a
                href={`${ROUTES.landing}#cek-qr`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(ROUTES.landing);
                }}
              >
                Buka cek QR publik
              </a>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
