export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    try {
      const { db } = await import('@/lib/db');
      await db.ensureReady();
    } catch (err) {
      console.error('[INSTRUMENTATION] Initial database readiness check failed:', err);
    }
  }
}
