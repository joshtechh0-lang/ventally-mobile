import { Platform } from 'react-native';

/**
 * Admin surfaces are omitted on iOS builds for App Store review (Guideline 1.1.4 / policy alignment).
 * Flip to true for internal or TestFlight builds that need admin, or after approval with reviewer notes.
 */
// TESTFLIGHT: admin enabled on iOS. REVIEW/DISABLE (back to Platform.OS !== 'ios') BEFORE any App Store submission.
export const ENABLE_ADMIN_FLOW = true;

/**
 * Shows a small 🔍 button that opens the cold-start / notification-tap log on the phone. Off for normal builds; set true only to diagnose.
 * Set to false (and rebuild) BEFORE any App Store submission.
 */
export const ENABLE_DEBUG_LOG = false;
