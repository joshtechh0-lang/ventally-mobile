// Tells the listener WHY an incoming request disappeared (checklist: specific call outcome).
export type RequestOutcome = 'accepted_by_other' | 'venter_cancelled' | 'declined' | 'missed';

type Listener = (o: RequestOutcome) => void;
const listeners = new Set<Listener>();

export function subscribeRequestOutcome(fn: Listener) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function showRequestOutcome(outcome: RequestOutcome) {
  listeners.forEach(fn => { try { fn(outcome); } catch (_e) { /* ignore */ } });
}

export const OUTCOME_TEXT: Record<RequestOutcome, { title: string; message: string }> = {
  accepted_by_other: {
    title: 'Accepted by another listener',
    message: 'Another listener took this request. We will let you know when the next one arrives.',
  },
  venter_cancelled: {
    title: 'Venter cancelled',
    message: 'The venter cancelled the request before you responded.',
  },
  declined: {
    title: 'Session declined',
    message: 'You declined this request.',
  },
  missed: {
    title: 'Session missed',
    message: 'This request expired before you responded.',
  },
};
