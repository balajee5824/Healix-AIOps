import React, { useState } from 'react';
import {
  ArrowRight,
  Mail,
  Key,
  User,
  ShieldCheck,
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  CheckCircle2,
  Lock,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';
import { auth, sendPasswordResetEmail } from '../lib/firebase';
import { PersonaAvatar } from './ui/PersonaAvatar';
import healixSpaceHorizonImg from '../assets/images/healix_space_horizon_bg_1798554729214.jpg';

interface LoginPageProps {
  onBackToLanding: () => void;
  initialMode?: 'login' | 'register';
  sessionMessage?: string | null;
}

const COSMOQ_GLOW_BUTTON_STYLE: React.CSSProperties = {
  border: '1px solid rgba(147, 197, 253, 0.52)',
  boxShadow:
    '-8px 0 22px -4px rgba(245, 158, 11, 0.48), 8px 0 26px -4px rgba(37, 99, 235, 0.68), 0 0 0 1px rgba(255, 255, 255, 0.08) inset',
};

const QUICK_ROLES: {
  id: string;
  role: UserRole;
  name: string;
  scope: string;
  accent: string;
}[] = [
  {
    id: 'quick-role-super-admin',
    role: 'super_admin',
    name: 'Super Admin',
    scope: 'All tenants & global KMS',
    accent: 'text-amber-300',
  },
  {
    id: 'quick-role-tenant-admin',
    role: 'tenant_admin',
    name: 'Tenant Admin',
    scope: 'Single tenant & RBAC',
    accent: 'text-sky-300',
  },
  {
    id: 'quick-role-ops-engineer',
    role: 'ops_engineer',
    name: 'Ops Engineer',
    scope: 'Triage, SOPs & playbooks',
    accent: 'text-cyan-300',
  },
  {
    id: 'quick-role-approver',
    role: 'approver',
    name: 'Approver',
    scope: 'High-risk remediation gate',
    accent: 'text-emerald-300',
  },
  {
    id: 'quick-role-auditor',
    role: 'auditor',
    name: 'Auditor',
    scope: 'Immutable compliance logs',
    accent: 'text-violet-300',
  },
  {
    id: 'quick-role-viewer',
    role: 'viewer',
    name: 'Viewer',
    scope: 'Read-only status & metrics',
    accent: 'text-zinc-300',
  },
];

export const LoginPage: React.FC<LoginPageProps> = ({
  onBackToLanding,
  initialMode = 'login',
  sessionMessage,
}) => {
  const {
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    simulateRole,
    error,
    clearError,
    clearSessionExpiredMessage,
    loading,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [selectedRole, setSelectedRole] = useState<UserRole>('tenant_admin');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    clearError();
    setIsSubmitting(true);

    try {
      if (mode === 'login') {
        if (!email || !password) {
          setAuthError('Please enter both email and password.');
          setIsSubmitting(false);
          return;
        }
        await loginWithEmail(email, password);
      } else {
        if (!email || !password) {
          setAuthError('Please fill out all required fields.');
          setIsSubmitting(false);
          return;
        }
        await registerWithEmail(email, password, displayName, selectedRole);
      }
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed. Please check credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    clearError();
    setIsSubmitting(true);
    try {
      await loginWithGoogle();
    } catch (err: any) {
      setAuthError(err.message || 'Google sign-in was cancelled or encountered an error.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickRoleAccess = async (role: UserRole) => {
    setIsSubmitting(true);
    setAuthError(null);
    clearError();
    try {
      simulateRole(role);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setAuthError(null);
    setResetMessage(null);
    clearError();
    const trimmed = email.trim();
    if (!trimmed) {
      setAuthError('Enter your work email above first, then click Forgot password.');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, trimmed);
      setResetMessage(`Password reset instructions sent to ${trimmed}.`);
    } catch (err: any) {
      if (err?.code === 'auth/user-not-found') {
        setResetMessage('If an account exists for that email, password reset instructions have been sent.');
      } else {
        setAuthError(err?.message || 'Unable to send reset email right now.');
      }
    }
  };

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#000000] text-white flex flex-col relative overflow-x-clip selection:bg-[#006CFF]/35 selection:text-white">
      {/* Ultra-subtle anti-banding film grain matching Landing Page */}
      <div
        aria-hidden="true"
        className="healix-film-grain pointer-events-none fixed inset-0 z-[2] opacity-[0.028]"
      />

      {/* Landing-Matched Cosmic Horizon & Solar-Amber / Electric-Cobalt Backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#000000]">
        <img
          src={healixSpaceHorizonImg}
          alt=""
          loading="eager"
          decoding="async"
          className="w-full h-full object-cover object-[50%_68%] opacity-[0.36] scale-105 select-none"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 68% 48% at 22% 10%, rgba(245, 158, 11, 0.10) 0%, transparent 58%), radial-gradient(ellipse 65% 50% at 82% 12%, rgba(0, 108, 255, 0.16) 0%, transparent 60%), radial-gradient(ellipse 80% 70% at 50% 45%, rgba(0, 0, 0, 0.45) 0%, rgba(0, 0, 0, 0.88) 72%, #000000 100%)',
          }}
        />
      </div>

      {/* Top Navigation Bar (Matches Landing Navbar) */}
      <header className="relative z-20 w-full border-b border-white/[0.08] bg-black/55 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-16 sm:h-18 px-5 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex items-center gap-2.5 text-left hover:opacity-90 transition-opacity cursor-pointer"
            >
              <svg className="w-6 h-6 shrink-0" viewBox="0 0 32 32" aria-hidden="true">
                <rect width="32" height="32" rx="8" fill="#07080D" stroke="rgba(255,255,255,0.14)" />
                <circle cx="16" cy="16" r="8.5" fill="none" stroke="#38BDF8" strokeWidth="2.2" />
                <circle cx="16" cy="16" r="3.2" fill="#F59E0B" />
              </svg>
              <span className="text-base sm:text-lg font-semibold tracking-[0.14em] uppercase text-white">
                HEALIX
              </span>
            </button>
            <span className="hidden sm:inline-block h-4 w-px bg-white/[0.14]" aria-hidden="true" />
            <span className="hidden sm:inline-block text-xs font-mono text-zinc-400 tracking-wide">
              Autonomous AIOps Console
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              id="back-to-home-button"
              type="button"
              onClick={onBackToLanding}
              className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.12] text-xs sm:text-sm font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">Back to Healix</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="relative z-10 flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-10 flex items-center justify-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-9 items-start">
          {/* Left Column: Primary Sign-In / Register Card */}
          <div
            id="healix-login-card"
            className="lg:col-span-6 w-full rounded-2xl bg-[#07080D]/95 border border-white/[0.12] p-6 sm:p-8 shadow-2xl relative overflow-hidden"
          >
            {/* Landing-Matched Dual-Spectrum Top Hairline */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 inset-x-0 h-[1.5px] healix-brand-rule"
            />

            {/* Session Expired Alert Banner */}
            {sessionMessage && (
              <div
                id="login-session-expired-banner"
                role="alert"
                className="mb-5 p-3.5 rounded-xl bg-amber-500/12 border border-amber-400/45 text-xs text-amber-200 flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex-1 space-y-1">
                  <div className="font-semibold text-amber-100">Session Expired</div>
                  <p className="leading-relaxed">{sessionMessage}</p>
                </div>
                <button
                  type="button"
                  onClick={() => clearSessionExpiredMessage()}
                  className="text-amber-300 hover:text-white text-[11px] underline shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Header & Mode Switch */}
            <div className="space-y-4 mb-6">
              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/[0.12] bg-white/[0.04] text-[11px] font-medium text-zinc-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                  <span>Enterprise SSO &amp; RBAC</span>
                </div>

                <div className="inline-flex items-center p-0.5 rounded-lg bg-[#0D101B] border border-white/[0.09] text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setAuthError(null);
                    }}
                    className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                      mode === 'login'
                        ? 'bg-white/[0.10] text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setAuthError(null);
                    }}
                    className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                      mode === 'register'
                        ? 'bg-white/[0.10] text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Register
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <h1 className="text-2xl sm:text-[26px] font-semibold tracking-[-0.025em] text-white">
                  {mode === 'login' ? 'Sign in to Healix' : 'Create Healix Account'}
                </h1>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  {mode === 'login'
                    ? 'Access your autonomous self-healing infrastructure console.'
                    : 'Deploy self-healing AIOps across hybrid cloud and on-prem fleets.'}
                </p>
              </div>
            </div>

            {/* Error Notification */}
            {(authError || error) && (
              <div className="mb-5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="flex-1 leading-relaxed">{authError || error}</div>
              </div>
            )}

            {/* Forgot password notification */}
            {resetMessage && (
              <div className="mb-5 p-3.5 rounded-xl bg-sky-500/10 border border-sky-400/30 text-xs text-sky-200 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <div className="leading-relaxed">{resetMessage}</div>
              </div>
            )}

            {/* Google SSO Button */}
            <button
              id="google-signin-button"
              type="button"
              disabled={isSubmitting || loading}
              onClick={handleGoogleSignIn}
              className="w-full h-11 px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.12] hover:border-white/[0.22] text-sm font-medium text-zinc-100 hover:text-white transition-colors flex items-center justify-center gap-2.5 mb-5 disabled:opacity-50 cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.36 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.36 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                />
              </svg>
              <span className="truncate">Continue with Google SSO</span>
            </button>

            {/* Hairline Divider */}
            <div className="relative flex items-center justify-center mb-5">
              <div className="border-t border-white/[0.08] w-full" />
              <span className="bg-[#07080D] px-3 text-xs text-zinc-500 whitespace-nowrap">
                or continue with email
              </span>
              <div className="border-t border-white/[0.08] w-full" />
            </div>

            {/* Credentials Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label htmlFor="register-name-input" className="block text-xs font-medium text-zinc-300">
                    Full Name
                  </label>
                  <div className="relative">
                    <User
                      className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="register-name-input"
                      type="text"
                      placeholder="Alex Mercer"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="healix-input h-11 pl-10 pr-4 bg-[#0B0E17] border-white/[0.11] text-white placeholder:text-zinc-500 rounded-xl"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="login-email-input" className="block text-xs font-medium text-zinc-300">
                  Work Email
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="login-email-input"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="name@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="healix-input h-11 pl-10 pr-4 bg-[#0B0E17] border-white/[0.11] text-white placeholder:text-zinc-500 rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="login-password-input" className="block text-xs font-medium text-zinc-300">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      className="text-xs text-sky-400 hover:text-sky-300 hover:underline transition-colors cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Key
                    className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="login-password-input"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="healix-input h-11 pl-10 pr-10 bg-[#0B0E17] border-white/[0.11] text-white placeholder:text-zinc-500 rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label htmlFor="register-role-select" className="block text-xs font-medium text-zinc-300">
                    Assigned Platform Role
                  </label>
                  <select
                    id="register-role-select"
                    value={selectedRole}
                    onChange={(e) => setSelectedRole(e.target.value as UserRole)}
                    className="healix-input h-11 px-3.5 bg-[#0B0E17] border-white/[0.11] text-white rounded-xl cursor-pointer"
                  >
                    <option value="tenant_admin">Tenant Admin (Manage Team &amp; Policies)</option>
                    <option value="ops_engineer">Ops Engineer (Observability &amp; Remediation)</option>
                    <option value="approver">Approver (High-Risk Remediation Gatekeeper)</option>
                    <option value="auditor">Auditor (Compliance &amp; Audit Trail Access)</option>
                    <option value="viewer">Viewer (Read-Only Dashboards)</option>
                  </select>
                </div>
              )}

              {/* Landing-Matched Dual-Spectrum Glowing Primary CTA */}
              <button
                id="login-submit-button"
                type="submit"
                disabled={isSubmitting || loading}
                style={COSMOQ_GLOW_BUTTON_STYLE}
                className="w-full h-11 mt-2 px-6 rounded-xl bg-[#07080D] hover:bg-[#0E111E] text-white text-sm font-medium transition-all hover:scale-[1.01] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
              >
                <span className="truncate">
                  {mode === 'login' ? 'Sign In to Console' : 'Create Account'}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0 text-sky-400" />
              </button>
            </form>

            {/* Footer Mode Prompt */}
            <div className="text-center mt-5 pt-4 border-t border-white/[0.07] text-xs text-zinc-400">
              {mode === 'login' ? (
                <span>
                  Don&apos;t have an enterprise account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setAuthError(null);
                    }}
                    className="text-sky-400 hover:text-sky-300 hover:underline font-medium transition-colors cursor-pointer"
                  >
                    Sign up free
                  </button>
                </span>
              ) : (
                <span>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setAuthError(null);
                    }}
                    className="text-sky-400 hover:text-sky-300 hover:underline font-medium transition-colors cursor-pointer"
                  >
                    Sign in
                  </button>
                </span>
              )}
            </div>
          </div>

          {/* Right Column: Instant RBAC Role Preview & Enterprise Posture */}
          <div className="lg:col-span-6 w-full space-y-5">
            <div className="rounded-2xl bg-[#07080D]/90 border border-white/[0.10] p-6 sm:p-7 space-y-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0" />
                    <span>Quick RBAC Role Preview</span>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Launch an instant role-scoped preview across the multi-tenant console.
                  </p>
                </div>
                <span className="text-[11px] font-mono text-zinc-400 px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] shrink-0">
                  1-click access
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {QUICK_ROLES.map((item) => (
                  <button
                    key={item.role}
                    id={item.id}
                    type="button"
                    onClick={() => handleQuickRoleAccess(item.role)}
                    className="group px-3.5 py-3 rounded-xl bg-[#0B0E17] hover:bg-[#111728] border border-white/[0.08] hover:border-sky-400/45 text-left transition-all flex items-center justify-between gap-2.5 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PersonaAvatar role={item.role} size="sm" />
                      <div className="min-w-0 space-y-0.5">
                        <div className={`text-xs font-semibold truncate ${item.accent}`}>
                          {item.name}
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate">{item.scope}</div>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-sky-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                ))}
              </div>
            </div>

            {/* Quiet Enterprise Readiness Strip (Landing-Matched) */}
            <div className="rounded-2xl bg-[#07080D]/80 border border-white/[0.08] px-6 py-5 space-y-3">
              <div className="flex items-center justify-between text-xs font-mono uppercase tracking-[0.12em] text-zinc-500">
                <span>Production Controls</span>
                <span className="text-emerald-400 flex items-center gap-1.5 normal-case tracking-normal font-sans font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  All clusters guarded
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="flex items-center gap-2 text-zinc-300">
                  <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>SAML 2.0 &amp; WebAuthn</span>
                </div>
                <div className="flex items-center gap-2 text-zinc-300">
                  <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Shadow Dry-Run First</span>
                </div>
                <div className="flex items-center gap-2 text-zinc-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>SOC 2 &amp; ISO 27001</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
