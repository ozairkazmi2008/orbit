import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
        if (parsed.error) {
          friendly = `${parsed.error}${parsed.path ? ` (${parsed.operationType || 'op'} on ${parsed.path})` : ''}`;
        }
      } catch {
        // Keep raw message
      }

      return (
        <div className="min-h-screen bg-[#FFFDFB] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#EDE1E3] rounded-2xl p-6 text-center shadow-[0_2px_14px_-4px_rgba(38,22,26,0.05)]">
            <div className="w-11 h-11 rounded-full bg-[#FCEAEA] text-[#D85465] flex items-center justify-center mx-auto mb-4">
              <AlertCircle className="w-5 h-5" />
            </div>
            <h2 className="font-display text-lg font-semibold text-[#1B1718]">Something went wrong</h2>
            <p className="mt-2 text-sm text-[#6E6265] break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D85465] text-white text-sm font-medium hover:bg-[#C24253] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Reload ORBIT
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
