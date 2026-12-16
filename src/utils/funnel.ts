import apiInstance from '../api/apiInstance';

export type FunnelEvent = 'home_view' | 'reward_tap' | 'ad_complete' | 'matching_start' | 'connected';

/** Fire-and-forget free-session funnel event (never blocks or throws). */
export function trackFunnel(event: FunnelEvent, extra?: { rewardType?: string | null; mode?: string | null }) {
  try {
    (apiInstance as any)
      .post('ads/funnel', { event, rewardType: extra?.rewardType ?? undefined, mode: extra?.mode ?? undefined })
      .catch(() => {});
  } catch (_e) {
    // tracking must never affect the app
  }
}
