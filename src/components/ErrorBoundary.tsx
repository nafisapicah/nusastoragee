import {signOut} from 'firebase/auth';
import {AlertTriangle, LogOut, RefreshCw} from 'lucide-react';
import React from 'react';
import {auth} from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || 'An unexpected application error occurred.';
    try {
      const parsed = JSON.parse(error.message) as {error?: string; operationType?: string; path?: string};
      if (parsed && parsed.error) {
        readable = `${parsed.error} (${parsed.operationType || 'operation'} on ${parsed.path || 'workspace'})`;
      }
    } catch {
      // Keep original error message
    }
    return {hasError: true, message: readable};
  }

  private handleSwitchAccount = async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignore signOut failures during recovery
    }
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-[#E2E8F0] rounded-xl p-8">
          <div className="w-11 h-11 rounded-lg bg-red-50 border border-red-200 text-red-700 flex items-center justify-center mb-5">
            <AlertTriangle size={22} />
          </div>
          <h1 className="font-display text-xl font-semibold text-[#172554] mb-2">
            Workspace Recovery Required
          </h1>
          <p className="text-sm text-[#64748B] leading-relaxed mb-5">
            NusaStorage encountered an unexpected error while syncing with cloud services.
          </p>
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3.5 text-xs font-mono text-[#172554] break-words mb-6">
            {this.state.message}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#172554] text-white text-sm font-medium rounded-lg hover:bg-[#1E3A8A] transition-colors cursor-pointer"
            >
              <RefreshCw size={15} />
              Reload Application
            </button>
            <button
              type="button"
              onClick={() => void this.handleSwitchAccount()}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-[#E2E8F0] text-[#172554] text-sm font-medium rounded-lg hover:bg-[#F8FAFC] transition-colors cursor-pointer"
            >
              <LogOut size={15} />
              Sign Out / Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }
}
