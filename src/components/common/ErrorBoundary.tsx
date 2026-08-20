import React, { Component, ErrorInfo, ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { useI18nStore } from "@/stores/i18nStore";
import { translate } from "@/i18n/translations";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  requestId: string | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
    requestId: null,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      error,
      requestId: `req_${Math.random().toString(36).substring(2, 9)}_${Date.now()}`,
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({ errorInfo });
    console.error("[React_Error_Boundary]", {
      timestamp: new Date().toISOString(),
      error: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
      requestId: this.state.requestId,
    });
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null, requestId: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      const lang = useI18nStore.getState().lang;
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 p-6 text-center text-zinc-100">
          <div className="w-full max-w-lg rounded-2xl border border-rose-900/50 bg-rose-950/20 p-6 shadow-2xl backdrop-blur-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-900/30 text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-xl font-semibold text-rose-200">{translate(lang, "common.errorBoundaryTitle")}</h2>
            <p className="mt-2 text-sm text-zinc-400">
              {this.state.error?.message || translate(lang, "common.errorBoundaryDesc")}
            </p>
            {this.state.requestId ? (
              <div className="mt-2 text-xs font-mono text-zinc-500">
                Request ID: {this.state.requestId}
              </div>
            ) : null}
            {this.state.errorInfo?.componentStack ? (
              <details className="mt-4 text-left">
                <summary className="cursor-pointer text-xs text-zinc-500 hover:text-zinc-400">
                  {translate(lang, "common.viewStackTrace")}
                </summary>
                <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-zinc-900/80 p-3 text-[10px] font-mono text-zinc-400">
                  {this.state.errorInfo.componentStack}
                </pre>
              </details>
            ) : null}
            <div className="mt-6 flex justify-center gap-3">
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-rose-500"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{translate(lang, "common.reloadPage")}</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
