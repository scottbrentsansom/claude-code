// Build number shown in a corner of the page: "<commit count>_<short hash>", set by CI through
// the VITE_BUILD_ID environment variable. Local dev and ad-hoc builds show "dev".
export const BUILD_ID: string = import.meta.env.VITE_BUILD_ID || 'dev'
