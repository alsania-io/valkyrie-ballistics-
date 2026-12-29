import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  public state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected application error' };
  }

  public componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught:', error);
  }

  public render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-[#07101c] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#0d1c30] border border-slate-700/80 rounded-xl p-6 text-center space-y-4">
            <h1 className="font-[var(--font-display)] text-2xl font-bold text-white">
              Something went wrong
            </h1>
            <p className="text-sm text-slate-300 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#07101c] font-semibold text-sm transition-colors cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
