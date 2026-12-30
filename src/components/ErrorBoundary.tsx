import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { clearChunkReloadGuard, isChunkLoadError } from '../lib/lazyWithRetry';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  isChunkError: boolean;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  declare props: ErrorBoundaryProps;
  state: ErrorBoundaryState = { hasError: false, errorMessage: '', isChunkError: false };
  declare setState: (nextState: Partial<ErrorBoundaryState>) => void;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '', isChunkError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const chunkError = isChunkLoadError(error);
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
      isChunkError: chunkError,
    };
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    console.error('Healix ErrorBoundary caught an error:', error, info?.componentStack);
  }

  handleReload = () => {
    clearChunkReloadGuard();
    this.setState({ hasError: false, errorMessage: '', isChunkError: false });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback !== undefined) {
        return this.props.fallback;
      }

      const isChunk = this.state.isChunkError;

      return (
        <div className="min-h-screen bg-[#000000] text-zinc-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#07080D] border border-white/[0.11] p-6 sm:p-8 shadow-2xl space-y-5 text-center relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 inset-x-0 h-[1.5px]"
              style={{
                background:
                  'linear-gradient(90deg, rgba(245,158,11,0) 0%, rgba(245,158,11,0.85) 32%, rgba(56,189,248,0.85) 68%, rgba(56,189,248,0) 100%)',
              }}
            />
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center mx-auto border ${
                isChunk
                  ? 'bg-sky-500/12 border-sky-500/28 text-sky-400'
                  : 'bg-rose-500/12 border-rose-500/28 text-rose-400'
              }`}
            >
              {isChunk ? <RefreshCw className="w-6 h-6" /> : <AlertTriangle className="w-6 h-6" />}
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold text-white">
                {isChunk ? 'New version available' : 'Something went wrong'}
              </h1>
              <p className="text-sm text-zinc-400 leading-relaxed">
                {isChunk
                  ? 'Healix was updated in the background. Reload to load the latest modules and continue seamlessly.'
                  : 'Healix encountered an unexpected error while rendering this view. Your workspace data is safe.'}
              </p>
            </div>
            {!isChunk && this.state.errorMessage && (
              <div className="p-3 rounded-lg bg-[#0D0E14] border border-white/[0.08] text-xs font-mono text-zinc-400 text-left break-words">
                {this.state.errorMessage}
              </div>
            )}
            <button
              type="button"
              onClick={this.handleReload}
              className="healix-btn-primary w-full h-10"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{isChunk ? 'Reload App' : 'Reload Workspace'}</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
