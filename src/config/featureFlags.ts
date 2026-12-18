import { Platform } from 'react-native';

/**
 * Admin surfaces are omitted on iOS builds for App Store review (Guideline 1.1.4 / policy alignment).
 * Flip to true for internal or TestFlight builds that need admin, or after approval with reviewer notes.
 */
// App Store review build: admin is off on iOS. (For an internal TestFlight build that needs admin on iOS, temporarily set this to true.)
export const ENABLE_ADMIN_FLOW = Platform.OS !== 'ios';

/**
 * Shows a small 🔍 button that opens the cold-start / notification-tap log on the phone. Off for normal builds; set true only to diagnose.
 * Set to false (and rebuild) BEFORE any App Store submission.
 */
export const ENABLE_DEBUG_LOG = false;
