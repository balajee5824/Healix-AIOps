import React, { Suspense, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LandingPage } from './components/LandingPage';
import { LoginPage } from './components/LoginPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { lazyNamed } from './lib/lazyWithRetry';
import { Sparkles, RefreshCw } from 'lucide-react';

const AppShell = lazyNamed(() => import('./components/AppShell'), 'AppShell');

function FullScreenLoader({ label = 'Loading Healix workspace…' }: { label?: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[#000000] text-zinc-300">
      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400/80 via-white/25 to-sky-400/80 p-[1px]">
        <div className="w-full h-full rounded-[11px] flex items-center justify-center bg-[#07080D]">
          <Sparkles className="w-5 h-5 text-sky-400" />
        </div>
      </div>
      <div className="flex items-center gap-2.5 text-sm text-zinc-400">
        <RefreshCw className="w-4 h-4 animate-spin text-sky-400" />
        <span>{label}</span>
      </div>
    </div>
  );
}

function AppContent() {
  const { user, userProfile, loading, sessionExpiredMessage } = useAuth();
  const [view, setView] = useState<'landing' | 'login' | 'register'>('landing');

  React.useEffect(() => {
    if (!user && !userProfile && sessionExpiredMessage) {
      setView('login');
    }
  }, [user, userProfile, sessionExpiredMessage]);

  if (loading) {
    return <FullScreenLoader label="Connecting to Healix workspace…" />;
  }

  // If user is authenticated, render the RBAC-Gated App Shell
  if (user || userProfile) {
    return (
      <Suspense fallback={<FullScreenLoader label="Loading Healix console…" />}>
        <AppShell />
      </Suspense>
    );
  }

  // Unauthenticated states: Landing Page or Login/Register Page
  if (view === 'login' || view === 'register') {
    return (
      <Suspense fallback={<FullScreenLoader label="Opening sign-in…" />}>
        <LoginPage
          onBackToLanding={() => setView('landing')}
          initialMode={view}
          sessionMessage={sessionExpiredMessage}
        />
      </Suspense>
    );
  }

  return (
    <LandingPage
      onOpenLogin={() => setView('login')}
      onOpenRegister={() => setView('register')}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
