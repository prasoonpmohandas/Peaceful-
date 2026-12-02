import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application error caught by ErrorBoundary:', error, info);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen ios-ambient-bg flex items-center justify-center p-6 text-[#1D1D1F]">
          <div className="ios-glass rounded-[28px] p-8 max-w-md w-full text-center space-y-4">
            <h1 className="font-display text-2xl font-bold tracking-[-0.02em]">
              Something went wrong
            </h1>
            <p className="text-sm text-[#6E6E73] leading-relaxed">
              We hit a brief snag loading your session. Tap below to refresh Peaceful Cafe &amp;
              Stay.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#0D7C66] text-white text-sm font-semibold hover:bg-[#0A6352] transition-colors cursor-pointer"
            >
              Refresh App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
