import { Component } from "react";
import type { ReactNode } from "react";

export class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  override state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main
        className="app-error grid min-h-dvh content-center justify-items-center gap-4 p-6 text-center"
        aria-labelledby="app-error-title"
        aria-describedby="app-error-description"
        tabIndex={-1}
        ref={(main) => main?.focus()}
      >
        <h1 id="app-error-title" className="m-0">
          Archboard couldn’t load
        </h1>
        <p id="app-error-description" className="m-0">
          Reload the page to try again. Unsaved changes may be lost.
        </p>
        <button
          type="button"
          className="min-h-[44px] rounded-control bg-ink px-4 py-2 text-[12px] font-semibold text-white transition-[background,border-color,color,box-shadow] duration-150 hover:border-[#b9dce1] hover:bg-[#edf7f8] hover:text-[#176b7d] focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-ink motion-reduce:transition-none"
          onClick={() => window.location.reload()}
        >
          Reload page
        </button>
      </main>
    );
  }
}
