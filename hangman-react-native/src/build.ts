// Build number shown at the bottom of the screen: "<commit count>_<short hash>", set by CI through
// EXPO_PUBLIC_BUILD_ID (Expo inlines EXPO_PUBLIC_* variables into the bundle). Local runs show "dev".
export const BUILD_ID: string = process.env.EXPO_PUBLIC_BUILD_ID || 'dev'
