import { Component, type ErrorInfo, type ReactNode } from "react";
import { SITE } from "@/config";

interface Props {
  children: ReactNode;
  /** Changing this value (the pathname) clears a previous error so navigation recovers without a reload. */
  resetKey: string;
}

interface State {
  error: Error | null;
}

const RELOAD_FLAG = "tophcomm.chunk-reload";

/** A lazy route chunk that no longer exists (typically right after a new deploy). */
function isChunkLoadError(error: Error): boolean {
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError/i.test(
    `${error.name} ${error.message}`,
  );
}

/**
 * Catches render and chunk-load failures so a visitor never sees a blank page.
 * A stale-chunk failure triggers exactly one automatic reload (guarded) to pick up the new deployment.
 */
export class RouteErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (isChunkLoadError(error)) {
      try {
        const last = Number(sessionStorage.getItem(RELOAD_FLAG) ?? "0");
        if (Date.now() - last > 60_000) {
          sessionStorage.setItem(RELOAD_FLAG, String(Date.now()));
          window.location.reload();
          return;
        }
      } catch {
        /* storage unavailable: fall through to the manual fallback */
      }
    }
    // Log the component stack only; never include user input or personal data.
    if (import.meta.env.DEV) console.error(error, info.componentStack);
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="container-x flex min-h-[70vh] flex-col items-start justify-center gap-5 pb-24 pt-40" role="alert">
        <p className="eyebrow">Something went wrong</p>
        <h1 className="max-w-2xl text-4xl font-semibold leading-tight tracking-tight text-foreground md:text-5xl">
          This page did not load as expected.
        </h1>
        <p className="max-w-xl font-light text-muted-foreground">
          {isChunkLoadError(error)
            ? "The site was just updated. Reload to get the latest version."
            : `Please try again. If it keeps happening, write to ${SITE.emails.hello} and tell us which page you were on.`}
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-sm bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-all hover:brightness-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Reload page
          </button>
          <a
            href="/"
            className="rounded-sm border border-border px-6 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Back to home
          </a>
        </div>
      </div>
    );
  }
}
