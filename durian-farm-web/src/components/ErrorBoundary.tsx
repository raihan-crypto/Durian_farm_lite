import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Catch unexpected client render exceptions so the workspace never collapses to an unexplained blank page.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Terjadi kesalahan tampilan aplikasi:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="page-shell" role="alert" style={{ padding: '40px 20px', maxWidth: 560, marginInline: 'auto' }}>
          <section className="card" style={{ display: 'grid', gap: 12 }}>
            <h1 className="page-title" style={{ margin: 0 }}>Halaman gagal ditampilkan</h1>
            <p className="text-body text-secondary" style={{ margin: 0 }}>
              Terjadi gangguan saat memuat komponen halaman ini. Muat ulang halaman untuk melanjutkan.
            </p>
            <div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.location.reload()}
              >
                Muat ulang halaman
              </button>
            </div>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
