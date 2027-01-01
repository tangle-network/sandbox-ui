/**
 * Sandbox-level telemetry collected by the sidecar from cgroup v2
 * (Docker) or /proc (Firecracker guest). `cpuPercent` is computed
 * server-side from consecutive samples; sections are null when the
 * source cannot provide them.
 */
export interface SystemMetricsSnapshot {
  cpuPercent: number | null;
  cpuCores: number;
  memory: { usedBytes: number; totalBytes: number } | null;
  disk: { usedBytes: number; totalBytes: number; path: string } | null;
  source: "cgroup-v2" | "proc";
}

export interface LatencyPercentiles {
  p50: number | null;
  p95: number | null;
  sampleCount: number;
}

export interface SandboxLatencyMetrics {
  ttftMs: LatencyPercentiles;
  firstResponseMs: LatencyPercentiles;
  runDurationMs: LatencyPercentiles;
}

/**
 * One time-series point of a sandbox's readings. Null values mean the
 * sidecar could not provide that reading: a chart must render a gap,
 * not a zero.
 */
export interface SandboxMetricsSample {
  /** Wall-clock ms when the sample was taken client-side. */
  at: number;
  cpuPercent: number | null;
  memoryUsedBytes: number | null;
  memoryTotalBytes: number | null;
  diskUsedBytes: number | null;
  diskTotalBytes: number | null;
}
