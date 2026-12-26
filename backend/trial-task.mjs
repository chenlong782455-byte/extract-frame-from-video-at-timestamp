export const TRIAL_TASK_NAME = 'trial_task';
const projectId = 'prj_d3e1427c-127';
const count = n => Number.isSafeInteger(n) && n >= 0 ? n : null;

// Internal only. Never pass request data or device completion events here.
// There is currently no authoritative device settlement or coverage start.
export async function settleTrialTask(env, job) {
  if (env.SHIPSITE_PROJECT_ID !== projectId || env.SHIPSITE_ENVIRONMENT !== 'production' ||
      job?.source !== 'visitor' || job.analyticsAllowed !== true || job.optedOut ||
      job.owner || job.sample || job.probe || job.test || job.final !== true ||
      typeof job.stableJobId !== 'string' || !job.stableJobId.trim() ||
      typeof job.usable !== 'boolean' || !Number.isFinite(job.settledAtMs)) return false;

  const reservation = job.reservation;
  if (!reservation) return false;
  const access = reservation.kind === 'pack' || reservation.kind === 'paid' ? 'paid'
    : reservation.kind === 'free' ? 'free' : null;
  // Only the existing entitlement ledger can identify an account's first
  // crossing atomically. Never retain an account key in aggregate analytics.
  const allowance = count(reservation.freeLimit30Days);
  const hit = access === 'paid' ? 0 : access === 'free' && allowance !== null &&
    typeof reservation.firstAccountLimitCrossing === 'boolean'
    ? Number(reservation.firstAccountLimitCrossing) : null;
  const props = {
    access, outcome: job.usable ? 'ok' : 'error',
    cost_micros: count(job.totalCostMicrosIncludingRetries),
    allowance, hit, covered_from: null,
  };
  const key = JSON.stringify([TRIAL_TASK_NAME, projectId, job.stableJobId]);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  const id = 'evs_' + Array.from(new Uint8Array(hash, 0, 8), b => b.toString(16).padStart(2, '0')).join('');
  const result = await env.DB.prepare(
    'INSERT OR IGNORE INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(id, TRIAL_TASK_NAME, '/', JSON.stringify(props), new Date(job.settledAtMs).toISOString(), '').run();
  return result.meta.changes === 1;
}
