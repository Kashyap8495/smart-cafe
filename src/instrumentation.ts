/** Fail at startup, not on the first request, when configuration is missing. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') (await import('./config/env')).env();
}
