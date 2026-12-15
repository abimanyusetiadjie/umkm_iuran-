import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Penangkap error React tingkat atas agar browser HP tidak menampilkan layar putih kosong
 * bila terjadi kesalahan runtime tak terduga.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = {
    hasError: false,
  };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error ditangani secara elegan melalui layar pemulihan ramah warga.
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    window.location.href = '/';
  };

  public override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-10">
          <section
            role="alert"
            className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface p-6 text-center shadow-sm"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <AlertTriangle className="h-7 w-7" aria-hidden="true" />
            </div>

            <h1 className="mt-4 text-xl font-extrabold tracking-tight text-ink-primary">
              Terjadi Gangguan Sementara
            </h1>
            <p className="mt-2 text-base leading-relaxed text-ink-secondary">
              Maaf, halaman mengalami kendala tampilan. Silakan muat ulang atau kembali ke Menu Utama.
            </p>

            <div className="mt-6 space-y-3">
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-base font-bold text-white transition-colors hover:bg-brand-700 cursor-pointer"
              >
                <RefreshCw className="h-5 w-5" aria-hidden="true" />
                <span>Muat Ulang Halaman</span>
              </button>

              <button
                type="button"
                onClick={this.handleGoHome}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-surface px-4 py-2.5 text-base font-bold text-ink-primary transition-colors hover:bg-slate-50 cursor-pointer"
              >
                <Home className="h-5 w-5 text-brand-600" aria-hidden="true" />
                <span>Kembali ke Menu Utama</span>
              </button>
            </div>
          </section>
        </div>
      );
    }

    return this.props.children;
  }
}
