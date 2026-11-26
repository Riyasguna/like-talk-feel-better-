import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected application error.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('LIKE App ErrorBoundary caught:', error, info);
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let parsedFriendly = 'Something went wrong while syncing data. Please reload.';
    try {
      const parsed = JSON.parse(this.state.message) as {
        error?: string;
        operationType?: string;
      };
      if (parsed?.error) {
        parsedFriendly = `Action blocked (${parsed.operationType || 'sync'}): ${parsed.error}`;
      }
    } catch {
      if (this.state.message) {
        parsedFriendly = this.state.message;
      }
    }

    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 shadow-lg p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0082FB] to-[#A033FF] text-white font-black text-xl flex items-center justify-center mx-auto">
            ♥
          </div>
          <h1 className="text-lg font-extrabold text-slate-900">
            LIKE encountered an error
          </h1>
          <p className="text-xs text-slate-600 break-words leading-relaxed">
            {parsedFriendly}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-[#0082FB] to-[#A033FF] text-white text-sm font-bold shadow-sm hover:opacity-95"
          >
            Reload App
          </button>
        </div>
      </div>
    );
  }
}
