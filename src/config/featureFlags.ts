import { Platform } from 'react-native';

/**
 * Admin surfaces are omitted on iOS builds for App Store review (Guideline 1.1.4 / policy alignment).
 * Flip to true for internal or TestFlight builds that need admin, or after approval with reviewer notes.
 */
// TESTFLIGHT: admin enabled on iOS. REVIEW/DISABLE (back to Platform.OS !== 'ios') BEFORE any App Store submission.
export const ENABLE_ADMIN_FLOW = true;
