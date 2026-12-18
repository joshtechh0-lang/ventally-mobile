import { Platform } from 'react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';

/**
 * One place for the Google sign-in setup. It is called when the screen opens and again right before
 * signIn, so the native library is never asked to sign in before it has a client ID (that crashes iOS).
 */
export const configureGoogleSignIn = () => {
  GoogleSignin.configure({
    webClientId: Platform.OS === 'ios'
      ? '477948157179-so7nla6jlavntiooev5baa3a1kuae489.apps.googleusercontent.com'
      : '881570925381-hd7mu5p1oh85l63u26htofmkiejt4ipa.apps.googleusercontent.com',
    iosClientId: '477948157179-mj2c6p8jj8071hv3oc856nt4bprraqdk.apps.googleusercontent.com',
    offlineAccess: true,
    forceCodeForRefreshToken: true,
    scopes: ['profile', 'email'],
  });
};
