export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startHealthMonitorScheduler } = await import("@/lib/health-monitor");
    const { startAutoBackupScheduler } = await import("@/lib/auto-backup");
    startHealthMonitorScheduler();
    startAutoBackupScheduler();
  }
}
