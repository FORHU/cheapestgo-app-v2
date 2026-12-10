export async function register() {
    if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.TELEMETRY_ENDPOINT) {
        const { startServerMonitoring } = await import('./shared/lib/server-monitoring');
        startServerMonitoring();
    }
}
