import { Component } from 'react';
import type { ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="recovery-page" id="main-content">
          <p className="eyebrow">A moment to regroup</p>
          <h1>Something didn’t load.</h1>
          <p>Please reload the page to try again.</p>
          <div className="flex flex-wrap items-center gap-4">
            <button className="button button-primary" onClick={() => window.location.reload()}>
              Reload page
            </button>
            <a className="text-link" href={import.meta.env.BASE_URL}>
              Return to the portfolio
            </a>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
