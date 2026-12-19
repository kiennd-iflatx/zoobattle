/**
 * console.log for development only. Vite turns `import.meta.env.DEV` into `false` in the production
 * bundle, so there these calls print nothing (players' consoles stay quiet); console.warn and
 * console.error are not touched and still report real problems everywhere.
 */
export const devLog = import.meta.env.DEV ? (...args) => console.log(...args) : () => {};
