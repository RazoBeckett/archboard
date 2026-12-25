// Application and local tooling diagnostics share this explicit console boundary.
// oxlint-disable no-console -- Diagnostic logging is the purpose of this module.
export const logger = {
  debug: console.debug.bind(console),
  error: console.error.bind(console),
  info: console.info.bind(console),
  log: console.log.bind(console),
  warn: console.warn.bind(console),
};
