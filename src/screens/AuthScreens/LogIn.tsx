import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Platform } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import AuthWrapper from '../../wrapper/AuthWrapper';
import { hp, wp } from '../../utils/size';
import { fontFamilies } from '../../utils/fontFamilies';
import { useTheme } from '../../theme';
import { useTranslationWithUpdate } from '../../hooks/useTranslationWithUpdate';
import { useNavigation } from '@react-navigation/native';
import { useDispatch } from 'react-redux';
import { logout, setIsVenter, setUser } from '../../store/slices/userSlice';
import { ENABLE_ADMIN_FLOW } from '../../config/featureFlags';
import { AppDispatch } from '../../store/store';
import Input from '../../components/Input';
import PasswordInput from '../../components/PasswordInput';
import Button from '../../components/Button';
import { chatIcon, fingerprintIcon } from '../../assets/icons';
import googleIcon from '../../assets/icons/google.png';
import appleLoginIcon from '../../assets/icons/appleLogin.png';
import apiInstance, { ApiResponse, setTokens } from '../../api/apiInstance';
import { getKeyboardAwareScrollViewProps } from '../../utils/keyboard';
import { toastError, toastSuccess } from '../../utils/toast';
import { routes } from '../../navigation/routes';
import { Loader } from '../../components/Loader';
// Apple auth is iOS-only — conditional require prevents the native module
// from loading on Android where it doesn't exist (would crash on import).
const appleAuth = Platform.OS === 'ios'
  ? require('@invertase/react-native-apple-authentication').default
  : null;
import { jwtDecode } from 'jwt-decode';
import {
  GoogleSignin,
  statusCodes,
} from "@react-native-google-signin/google-signin";
import BiometricAuth from '../../hooks/Biometrics';
import biometricApi from '../../api/biometricApi';
import { getBiometricEmail, getDeviceId, isBiometricLoginSetup } from '../../utils/deviceInfo';
import { useListenerNavigation } from '../../hooks/useListenerNavigation';
import { useVenterNavigation } from '../../hooks/useVenterNavigation';

const LogIn = () => {
  const navigation = useNavigation();
  const dispatch = useDispatch<AppDispatch>();
  const { theme } = useTheme();
  const { t, i18n } = useTranslationWithUpdate();
  const [langKey, setLangKey] = React.useState(i18n.language);
  React.useEffect(() => {
    const handler = () => setLangKey(i18n.language);
    i18n.on('languageChanged', handler);
    return () => i18n.off('languageChanged', handler);
  }, [i18n]);
  const { navigateListener } = useListenerNavigation();
  const { navigateVenter } = useVenterNavigation();

  const [emailOrPhone, setEmailOrPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [isBiometricRegistered, setIsBiometricRegistered] = useState(false);

  useEffect(() => {
    GoogleSignin.configure({
      webClientId: '881570925381-hd7mu5p1oh85l63u26htofmkiejt4ipa.apps.googleusercontent.com',
      offlineAccess: true,
      forceCodeForRefreshToken: true,
      scopes: ['profile', 'email'],
    });
  }, []);

  useEffect(() => {
    if (__DEV__) {
      setEmailOrPhone("mahmoodraj75@gmail.com");
      setPassword("Hello@123");
    }
    checkBiometricStatus();
  }, []);

  const checkBiometricStatus = async () => {
    try {
      const isSetup = await isBiometricLoginSetup();
      setIsBiometricRegistered(isSetup);
    } catch {}
  };

  const navigateByRole = (user: any) => {
    if (user?.userType === 'venter') { dispatch(setIsVenter(true)); navigateVenter(user); }
    else if (user?.userType === 'listener') { dispatch(setIsVenter(false)); navigateListener(user); }
    else if (user?.userType === 'admin') {
      if (!ENABLE_ADMIN_FLOW) { dispatch(logout()); toastError({ text: t('Errors.adminUnavailableOnMobile') }); return; }
      (navigation as any).navigate(routes.adminHomeTab);
    }
  };

  const handleLogIn = async () => {
    if (!emailOrPhone || !password) { toastError({ text: 'Please enter your email and password' }); return; }
    setLoading(true);
    try {
      const payload: any = { password };
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (emailRegex.test(emailOrPhone.trim())) { payload.email = emailOrPhone.trim(); }
      else { payload.phoneNumber = emailOrPhone.trim(); }
      const response: ApiResponse = await apiInstance.post('auth/login', payload);
      if (response.success) {
        if (response.data?.access_token && response.data?.refresh_token) { await setTokens(response.data.access_token, response.data.refresh_token); }
        else if (response.data?.tokens?.accessToken && response.data?.tokens?.refreshToken) { await setTokens(response.data.tokens.accessToken, response.data.tokens.refreshToken); }
        dispatch(setUser(response?.data?.user));
        toastSuccess({ text: 'Logged in successfully' });
        navigateByRole(response?.data?.user);
      } else { toastError({ text: response.error || 'Login failed' }); }
    } catch (error: any) { toastError({ text: error?.error || 'Something went wrong' }); }
    finally { setLoading(false); }
  };

  const handleForgotPassword = () => { (navigation as any).navigate(routes.forgotPassword); };
  const handleSignUp = () => { navigation.navigate(routes.signUp as never); };

  const handleBiometricLogin = async () => {
    setLoading(true);
    try {
      const result = await BiometricAuth.authenticate('Log in with biometrics');
      if (result.success) {
        const deviceId = await getDeviceId();
        const email = await getBiometricEmail();
        const response = await biometricApi.login({ deviceId, email });
        if (response.success) {
          if (response.data?.tokens?.accessToken) await setTokens(response.data.tokens.accessToken, response.data.tokens.refreshToken);
          dispatch(setUser(response?.data?.user));
          navigateByRole(response?.data?.user);
        } else { toastError({ text: response.error || 'Biometric login failed' }); }
      }
    } catch (error: any) { toastError({ text: error?.error || 'Biometric login failed' }); }
    finally { setLoading(false); }
  };

  const callSocialLoginAPI = async (email: string, provider: string, name: string, token: string) => {
    try {
      setLoading(true);
      const payload = { identityToken: token, userType: 'venter', user: { name, email } };
      const response: ApiResponse = await apiInstance.post('auth/apple-login', payload);
      if (response.success) {
        if (response.data?.access_token && response.data?.refresh_token) { await setTokens(response.data.access_token, response.data.refresh_token); }
        else if (response.data?.tokens?.accessToken && response.data?.tokens?.refreshToken) { await setTokens(response.data.tokens.accessToken, response.data.tokens.refreshToken); }
        dispatch(setUser(response?.data?.user));
        navigateByRole(response?.data?.user);
      } else { toastError({ text: response.error || 'Social login failed' }); }
    } catch (error: any) { toastError({ text: error?.error || 'Social login failed' }); }
    finally { setLoading(false); }
  };
<<<<<<< HEAD
=======
  const handleAppleLogin = async () => {
    if (!appleAuth) return; // Not available on Android
    const appleAuthRequestResponse = await appleAuth.performRequest({
      requestedOperation: appleAuth.Operation.LOGIN,
      requestedScopes: [
        appleAuth.Scope.FULL_NAME,
        appleAuth.Scope.EMAIL,
        appleAuth.Scope.FULL_NAME,
      ],
    });
    const credentialState = await appleAuth.getCredentialStateForUser(
      appleAuthRequestResponse.user
    );
>>>>>>> 1b00177 (Fix Android crash: replace iOS-only imports with conditional requires)

  const handleAppleLogin = async () => {
  if (!appleAuth) return; // Not available on Android
  const appleAuthRequestResponse = await appleAuth.performRequest({
      requestedOperation: appleAuth.Operation.LOGIN,
      requestedScopes: [appleAuth.Scope.FULL_NAME, appleAuth.Scope.EMAIL],
    });
    const credentialState = await appleAuth.getCredentialStateForUser(appleAuthRequestResponse.user);
    if (credentialState === appleAuth.State.AUTHORIZED) {
      //@ts-ignore
      const decodedToken = jwtDecode(appleAuthRequestResponse?.identityToken);
      //@ts-ignore
      callSocialLoginAPI(decodedToken.email || '', 'apple', decodedToken.name || '', appleAuthRequestResponse?.identityToken as string);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      await GoogleSignin.hasPlayServices();
      const currentUser = GoogleSignin.getCurrentUser();
      if (currentUser) await GoogleSignin.signOut();
      const userInfo = await GoogleSignin.signIn();
      const idToken = userInfo.data?.idToken;
      if (!idToken) { toastError({ text: 'Failed to get Google ID Token' }); return; }
      setLoading(true);
      const response: ApiResponse = await apiInstance.post('auth/google-login', { idToken, userType: 'venter' });
      if (response.data) {
        if (response.data?.tokens) await setTokens(response.data.tokens.accessToken, response.data.tokens.refreshToken);
        dispatch(setUser(response?.data?.user));
        dispatch(setIsVenter(response?.data?.user?.activeRole === 'venter'));
        toastSuccess({ text: 'Logged in successfully with Google' });
        navigateByRole(response?.data?.user);
      } else { toastError({ text: response.error || 'Google login failed' }); }
    } catch (error: any) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) {}
      else if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) { toastError({ text: 'Play services not available' }); }
      else { toastError({ text: error?.response?.data?.message || 'Google login failed' }); }
    } finally { setLoading(false); }
  };

  const s = StyleSheet.create({
    scrollContent: { flexGrow: 1, paddingVertical: hp(6) },
    center: { width: '100%', alignItems: 'center', paddingHorizontal: wp(0) },
    iconContainer: { padding: hp(.8), borderRadius: hp(2), overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', marginBottom: hp(1), marginTop: hp(2) },
    appIcon: { height: hp(5), width: hp(5), borderRadius: hp(1.25), resizeMode: 'contain' },
    title: { fontFamily: fontFamilies.bold, fontSize: hp(2.6), color: theme.white, marginBottom: hp(2.5) },
    input: { width: '100%', marginBottom: hp(1.5) },
    forgotText: { fontFamily: fontFamilies.normal, fontSize: hp(1.5), color: theme.white, textDecorationLine: 'underline', alignSelf: 'flex-end', marginBottom: hp(2), marginTop: hp(0.5) },
    dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: hp(2), width: '100%' },
    dividerLine: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.15)' },
    dividerText: { fontFamily: fontFamilies.normal, fontSize: hp(1.4), color: 'rgba(255,255,255,0.4)', marginHorizontal: wp(3) },
    socialBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.25)', borderRadius: hp(999), paddingVertical: hp(1.7), marginBottom: hp(1.2), width: '100%' },
    socialBtnText: { fontFamily: fontFamilies.semiBold, fontSize: hp(1.75), color: theme.white },
    bottomLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: hp(2) },
    bottomText: { fontFamily: fontFamilies.normal, fontSize: hp(1.5), color: 'rgba(255,255,255,0.6)' },
    bottomLinkText: { fontFamily: fontFamilies.semiBold, fontSize: hp(1.5), color: theme.white, textDecorationLine: 'underline' },
  });

  return (
    <AuthWrapper key={langKey}>
      <KeyboardAwareScrollView {...getKeyboardAwareScrollViewProps()} contentContainerStyle={s.scrollContent}>
        <View style={s.center}>
          <TouchableOpacity
            style={s.iconContainer}
            onLongPress={() => { if (__DEV__ && ENABLE_ADMIN_FLOW) (navigation as any).navigate(routes.adminLogin); }}
          >
            <Image source={chatIcon} style={s.appIcon} />
          </TouchableOpacity>

          <Text style={s.title}>Log In</Text>

          <View style={{ width: '100%', backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: hp(2.5), padding: hp(3), marginTop: hp(1) }}>
          {/* Email */}
          <Input
            containerStyle={s.input}
            title="Email"
            titleStyle={{ fontSize: hp(1.7) }}
            value={emailOrPhone}
            onChangeText={setEmailOrPhone}
            keyboardType="email-address"
            autoCapitalize="none"
            editable={!loading}
          />

          {/* Password */}
          <PasswordInput
            title="Password"
            titleStyle={{ fontSize: hp(1.7) }}
            value={password}
            onChangeText={setPassword}
            placeholder="Password"
            showHint={false}
            inputContainerStyle={{ width: '100%' }}
          />

          {/* Forgot password */}
          <TouchableOpacity onPress={handleForgotPassword} style={{ alignSelf: 'flex-end', marginBottom: hp(2), marginTop: hp(0.8) }}>
            <Text style={s.forgotText}>Forgot password?</Text>
          </TouchableOpacity>

          {/* Log In button */}
          <TouchableOpacity
            onPress={handleLogIn}
            disabled={loading}
            activeOpacity={0.85}
            style={{ width: '100%', backgroundColor: '#7B2FBE', borderRadius: hp(999), paddingVertical: hp(1.9), alignItems: 'center', marginBottom: hp(1.5), opacity: loading ? 0.6 : 1 }}
          >
            <Text style={{ fontFamily: fontFamilies.bold, fontSize: hp(1.9), color: '#fff' }}>Log In</Text>
          </TouchableOpacity>

          {/* Divider */}
          <View style={s.dividerRow}>
            <View style={s.dividerLine} />
            <Text style={s.dividerText}>or</Text>
            <View style={s.dividerLine} />
          </View>

          {/* Social buttons */}
          <TouchableOpacity style={s.socialBtn} onPress={handleGoogleLogin} activeOpacity={0.8}>
            <Image source={googleIcon} style={{ width: hp(2.4), height: hp(2.4), resizeMode: 'contain', marginRight: wp(2) }} /><Text style={s.socialBtnText}>Continue with Google</Text>
          </TouchableOpacity>
          {Platform.OS === 'ios' && (
            <TouchableOpacity style={s.socialBtn} onPress={handleAppleLogin} activeOpacity={0.8}>
              <Image source={appleLoginIcon} style={{ width: hp(2.4), height: hp(2.4), resizeMode: 'contain', marginRight: wp(2), tintColor: '#fff' }} /><Text style={s.socialBtnText}>Continue with Apple</Text>
            </TouchableOpacity>
          )}

          {/* Biometric */}
          {isBiometricRegistered && (
            <TouchableOpacity
              style={[s.iconContainer, { borderRadius: 999, marginTop: hp(2), width: hp(8), height: hp(8), justifyContent: 'center', alignItems: 'center' }]}
              onPress={handleBiometricLogin}
            >
              <Image source={fingerprintIcon} style={{ width: hp(4.5), height: hp(4.5), tintColor: theme.white }} resizeMode="contain" />
            </TouchableOpacity>
          )}

          {/* Sign up link */}
          <View style={s.bottomLink}>
            <Text style={s.bottomText}>New to Ventally? </Text>
            <TouchableOpacity onPress={handleSignUp}>
              <Text style={s.bottomLinkText}>Sign Up</Text>
            </TouchableOpacity>
          </View>
          </View>
        </View>
      </KeyboardAwareScrollView>
      <Loader isVisible={loading} />
    </AuthWrapper>
  );
};

export default LogIn;
