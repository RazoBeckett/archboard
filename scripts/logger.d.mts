/** Shared diagnostics for the application and local tooling. */
export const logger: {
  debug(...values: Array<unknown>): void;
  error(...values: Array<unknown>): void;
  info(...values: Array<unknown>): void;
  log(...values: Array<unknown>): void;
  warn(...values: Array<unknown>): void;
};
