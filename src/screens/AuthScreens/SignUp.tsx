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
import { logout, setUser, setUserRole, setIsVenter } from '../../store/slices/userSlice';
import { ENABLE_ADMIN_FLOW } from '../../config/featureFlags';
import { AppDispatch } from '../../store/store';
import Input from '../../components/Input';
import PasswordInput from '../../components/PasswordInput';
import Button from '../../components/Button';
import SocialButton from '../../components/SocialButton';
import { chatIcon, appleIcon } from '../../assets/icons';
import googleIcon from '../../assets/icons/google.png';
import apiInstance, { ApiResponse, setTokens } from '../../api/apiInstance';
import { toastError, toastSuccess } from '../../utils/toast';
import { routes } from '../../navigation/routes';
import { getKeyboardAwareScrollViewProps } from '../../utils/keyboard';
import { Loader } from '../../components/Loader';
import { jwtDecode } from 'jwt-decode';
import {
  GoogleSignin,
  statusCodes,
} from "@react-native-google-signin/google-signin";
import { useListenerNavigation } from '../../hooks/useListenerNavigation';
import { useVenterNavigation } from '../../hooks/useVenterNavigation';
import { useAbandonedSignup } from '../../hooks/useAbandonedSignup';

// Apple auth is iOS-only — conditional require prevents the native module
// from loading on Android where it doesn't exist (would crash on import).
const appleAuth = Platform.OS === 'ios'
  ? require('@invertase/react-native-apple-authentication').default
  : null;

const SignUp = ({ route }: any) => {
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
  const [selectedUsage, setSelectedUsage] = useState('');
  const [showReferral, setShowReferral] = useState(false);
  const [referralCode, setReferralCode] = useState<string>(() => {
    const param = route?.params?.ref ?? route?.params?.referralCode ?? '';
    return String(param).toUpperCase().slice(0, 8);
  });
  const [loading, setLoading] = useState(false);
  const [emailOrPhoneError, setEmailOrPhoneError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [usageError, setUsageError] = useState('');
  const [signupSubmitted, setSignupSubmitted] = useState(false);

  useAbandonedSignup({
    email: emailOrPhone,
    userType: selectedUsage,
    isSubmitted: signupSubmitted,
  });

  useEffect(() => {
    try {
      GoogleSignin.configure({
        webClientId: Platform.OS === 'ios'
          ? '477948157179-so7nla6jlavntiooev5baa3a1kuae489.apps.googleusercontent.com'
          : '881570925381-hd7mu5p1oh85l63u26htofmkiejt4ipa.apps.googleusercontent.com',
        iosClientId: '477948157179-mj2c6p8jj8071hv3oc856nt4bprraqdk.apps.googleusercontent.com',
        offlineAccess: true,
        forceCodeForRefreshToken: true,
        scopes: ['profile', 'email'],
      });
    } catch (e) {
      // Google sign-in setup must never take the Sign Up screen down
      console.warn('GoogleSignin.configure failed:', e);
    }
  }, []);

  useEffect(() => {
    if (__DEV__) {
      setEmailOrPhone("m5@yopmail.com");
      setPassword("Hello123@");
    }
  }, []);

  const isEmail = (input: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.trim());

  const isValidPhoneNumber = (phone: string): boolean => {
    const cleaned = phone.replace(/[\s\-\(\)]/g, '');
    return /^(\+?\d{10,15})$/.test(cleaned);
  };

  const validatePassword = (pwd: string): { isValid: boolean; error: string } => {
    if (!pwd || pwd.trim().length === 0 || pwd.length < 8 || !/[A-Z]/.test(pwd) || !/[a-z]/.test(pwd) || !/\d/.test(pwd) || !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pwd)) {
      return { isValid: false, error: t("Common.passwordValidationError") };
    }
    return { isValid: true, error: '' };
  };

  const validateEmailOrPhone = (input: string): { isValid: boolean; error: string } => {
    if (!input || input.trim().length === 0) return { isValid: false, error: 'Email or phone number is required' };
    const trimmedInput = input.trim();
    if (isEmail(trimmedInput)) return { isValid: true, error: '' };
    if (!isValidPhoneNumber(trimmedInput)) return { isValid: false, error: 'Please enter a valid email or phone number' };
    return { isValid: true, error: '' };
  };

  const handleEmailOrPhoneChange = (text: string) => { setEmailOrPhone(text); if (emailOrPhoneError) setEmailOrPhoneError(''); };
  const handlePasswordChange = (text: string) => { setPassword(text); if (passwordError) setPasswordError(''); };

  const handleCreateAccount = async () => {
    setEmailOrPhoneError(''); setPasswordError(''); setUsageError('');
    const emailOrPhoneValidation = validateEmailOrPhone(emailOrPhone);
    const passwordValidation = validatePassword(password);
    let hasErrors = false;
    if (!emailOrPhoneValidation.isValid) { setEmailOrPhoneError(emailOrPhoneValidation.error); hasErrors = true; }
    if (!passwordValidation.isValid) { setPasswordError(passwordValidation.error); hasErrors = true; }
    if (!selectedUsage || selectedUsage.trim().length === 0) { setUsageError(t('SignUp.selectUsage') || 'Please select how you will use the app'); hasErrors = true; }
    if (hasErrors) return;

    setLoading(true);
    try {
      const isEmailInput = isEmail(emailOrPhone);
      const requestPayload: any = {
        password,
        userType: selectedUsage,
        referralCode: referralCode.trim() || undefined,
      };
      if (isEmailInput) { requestPayload.email = emailOrPhone.trim(); } else { requestPayload.phoneNumber = emailOrPhone.trim(); }

      const response: ApiResponse = await apiInstance.post('auth/register', requestPayload);
      if (response.success) {
        setSignupSubmitted(true);
        if (response.data?.access_token && response.data?.refresh_token) {
          await setTokens(response.data.access_token, response.data.refresh_token);
        } else if (response.data?.tokens?.accessToken && response.data?.tokens?.refreshToken) {
          await setTokens(response.data.tokens.accessToken, response.data.tokens.refreshToken);
        } else { toastError({ text: 'Something went wrong', theme }); }
        dispatch(setUser(response?.data?.user));
        dispatch(setIsVenter(response?.data?.user?.userType === 'venter'));
        toastSuccess({ text: 'Account created successfully' });
        if (selectedUsage === 'venter') { try { await apiInstance.post('payments/activate-free-tier'); } catch {} }
        if (referralCode.trim()) { try { await apiInstance.post('referrals/apply', { referralCode: referralCode.trim() }); } catch {} }
        try {
          const userId = response?.data?.user?.id ?? response?.data?.user?._id ?? '';
          await apiInstance.post('referrals/refersion-conversion', { customer_id: userId, email: emailOrPhone, referral_code: referralCode.trim() || undefined });
        } catch {}
        // @ts-ignore
        navigation.navigate(routes.signUpOTP as never, { email: emailOrPhone });
      } else { toastError({ text: response.error || 'Something went wrong', theme }); }
    } catch (error: any) {
      toastError({ text: error?.error || 'Something went wrong', theme });
    } finally { setLoading(false); }
  };

  const callSocialLoginAPI = async (email: string, provider: string, name: string, token: string) => {
    try {
      setLoading(true);
      const payload = { identityToken: token, userType: selectedUsage || 'venter', user: { name, email } };
      const response: ApiResponse = await apiInstance.post('auth/apple-login', payload);
      if (response.success) {
        if (response.data?.access_token && response.data?.refresh_token) { await setTokens(response.data.access_token, response.data.refresh_token); }
        else if (response.data?.tokens?.accessToken && response.data?.tokens?.refreshToken) { await setTokens(response.data.tokens.accessToken, response.data.tokens.refreshToken); }
        dispatch(setUser(response?.data?.user));
        if (response?.data?.user?.userType === 'venter') { dispatch(setIsVenter(true)); navigateVenter(response?.data?.user); }
        else { dispatch(setIsVenter(false)); (navigation as any).navigate(routes.listenerHomeTab); }
      } else { toastError({ text: response.error || 'Social login failed', theme }); }
    } catch (error: any) { toastError({ text: error?.error || 'Social login failed' }); }
    finally { setLoading(false); }
  };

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
    if (!selectedUsage) {
      setUsageError(t('SignUp.selectUsage') || 'Please select how you will use the app');
      toastError({ text: 'Please select your role first' });
      return;
    }
    setUsageError('');
    try {
      await GoogleSignin.hasPlayServices();
      const currentUser = GoogleSignin.getCurrentUser();
      if (currentUser) await GoogleSignin.signOut();
      const userInfo = await GoogleSignin.signIn();
      const idToken = userInfo.data?.idToken;
      if (!idToken) { toastError({ text: 'Failed to get Google ID Token' }); return; }
      setLoading(true);
      const response: ApiResponse = await apiInstance.post('auth/google-login', { idToken, userType: selectedUsage });
      if (response.data) {
        if (response.data?.tokens) await setTokens(response.data.tokens.accessToken, response.data.tokens.refreshToken);
        dispatch(setUser(response?.data?.user));
        dispatch(setIsVenter(response?.data?.user?.activeRole === 'venter'));
        toastSuccess({ text: 'Logged in successfully with Google' });
        if (response?.data?.user?.userType === 'venter') { navigateVenter(response?.data?.user); }
        else if (response?.data?.user?.userType === 'listener') { navigateListener(response?.data?.user); }
        else if (response?.data?.user?.userType === 'admin') {
          if (!ENABLE_ADMIN_FLOW) { await dispatch(logout()); toastError({ text: t('Errors.adminUnavailableOnMobile') }); return; }
          (navigation as any).navigate(routes.adminHomeTab);
        }
      } else { toastError({ text: response.error || 'Google login failed', theme }); }
    } catch (error: any) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) {}
      else if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) { toastError({ text: 'Play services not available' }); }
      else { toastError({ text: error?.response?.data?.message || 'Google login failed' }); }
    } finally { setLoading(false); }
  };

  const s = StyleSheet.create({
    scrollContent: { flexGrow: 1, paddingVertical: hp(6) },
    center: { width: '100%', alignItems: 'center' },
    iconContainer: { padding: hp(.8), borderRadius: hp(2), overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', marginBottom: hp(1), marginTop: hp(2) },
    appIcon: { height: hp(5), width: hp(5), borderRadius: hp(1.25), resizeMode: 'contain' },
    title: { fontFamily: fontFamilies.bold, fontSize: hp(2.6), color: theme.white, marginBottom: hp(0.6) },
    subtitle: { fontFamily: fontFamilies.normal, fontSize: hp(1.55), color: 'rgba(255,255,255,0.55)', textAlign: 'center', marginBottom: hp(2.5), paddingHorizontal: wp(6) },
    roleBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.25)', borderRadius: hp(999), paddingHorizontal: wp(5), paddingVertical: hp(1.7), marginBottom: hp(1.2), width: '100%' },
    roleBtnSelected: { borderColor: theme.white },
    roleRadio: { width: hp(2.2), height: hp(2.2), borderRadius: hp(1.1), borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.4)', marginRight: wp(3) },
    roleRadioSelected: { borderColor: theme.white, backgroundColor: theme.white },
    roleLeft: { flexDirection: 'row', alignItems: 'center' },
    roleLabel: { fontFamily: fontFamilies.semiBold, fontSize: hp(1.75), color: theme.white },
    roleTag: { fontFamily: fontFamilies.normal, fontSize: hp(1.5), color: 'rgba(255,255,255,0.5)' },
    dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: hp(2), width: '100%' },
    dividerLine: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.15)' },
    dividerText: { fontFamily: fontFamilies.normal, fontSize: hp(1.4), color: 'rgba(255,255,255,0.4)', marginHorizontal: wp(3) },
    socialRow: { flexDirection: 'row', gap: wp(4), justifyContent: 'center', marginBottom: hp(2) },
    errorText: { fontSize: hp(1.4), fontFamily: fontFamilies.normal, marginTop: hp(0.5), color: theme.error },
    referralLink: { fontFamily: fontFamilies.normal, fontSize: hp(1.5), color: 'rgba(255,255,255,0.45)', textDecorationLine: 'underline', marginBottom: hp(1.5), alignSelf: 'flex-start' },
    bottomLink: { flexDirection: 'row', alignItems: 'center', marginTop: hp(1.5) },
    bottomText: { fontFamily: fontFamilies.normal, fontSize: hp(1.5), color: 'rgba(255,255,255,0.6)' },
    bottomLinkText: { fontFamily: fontFamilies.semiBold, fontSize: hp(1.5), color: theme.white, textDecorationLine: 'underline' },
  });

  return (
    <AuthWrapper key={langKey}>
      <KeyboardAwareScrollView {...getKeyboardAwareScrollViewProps()} contentContainerStyle={s.scrollContent}>
        <View style={s.center}>
          <View style={s.iconContainer}>
            <Image source={chatIcon} style={s.appIcon} />
          </View>

          <Text style={s.title}>Sign Up</Text>
          <Text style={s.subtitle}>Get or give one-on-one peer support by chat or voice.</Text>

          {/* Role selection */}
          <View style={{ width: '100%', backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: hp(2.5), padding: hp(2), marginBottom: hp(1) }}>
            <Text style={{ fontFamily: fontFamilies.semiBold, fontSize: hp(1.7), color: theme.white, marginBottom: hp(1.2) }}>Choose your role</Text>
            <TouchableOpacity style={[s.roleBtn, selectedUsage === 'venter' && s.roleBtnSelected]} onPress={() => { setSelectedUsage('venter'); setUsageError(''); }} activeOpacity={0.8}>
              <View style={s.roleLeft}>
                <View style={[s.roleRadio, selectedUsage === 'venter' && s.roleRadioSelected]} />
                <Text style={s.roleLabel}>I want support</Text>
              </View>
              <Text style={s.roleTag}>Venter</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.roleBtn, selectedUsage === 'listener' && s.roleBtnSelected]} onPress={() => { setSelectedUsage('listener'); setUsageError(''); }} activeOpacity={0.8}>
              <View style={s.roleLeft}>
                <View style={[s.roleRadio, selectedUsage === 'listener' && s.roleRadioSelected]} />
                <Text style={s.roleLabel}>I want to give support</Text>
              </View>
              <Text style={s.roleTag}>Listener</Text>
            </TouchableOpacity>
            {usageError ? <Text style={s.errorText}>{usageError}</Text> : null}
            {selectedUsage === 'listener' && (
              <View style={{ marginTop: hp(0.5), marginBottom: hp(1) }}>
                <View style={{ flexDirection: 'row', gap: wp(3), flexWrap: 'wrap', marginBottom: hp(0.8) }}>
                  <Text style={{ color: 'rgba(255,255,255,0.4)', fontSize: hp(1.3), fontFamily: fontFamilies.normal }}>⏱️ ~10 min setup</Text>
                  <Text style={{ color: 'rgba(255,255,255,0.4)', fontSize: hp(1.3), fontFamily: fontFamilies.normal }}>📋 2hr training</Text>
                  <Text style={{ color: 'rgba(255,255,255,0.4)', fontSize: hp(1.3), fontFamily: fontFamilies.normal }}>✅ 24-48h approval</Text>
                </View>
                <TouchableOpacity onPress={() => (navigation as any).navigate(routes.listenerWhatToExpect)}>
                  <Text style={{ color: 'rgba(167,139,250,0.8)', fontSize: hp(1.4), fontFamily: fontFamilies.normal, textDecorationLine: 'underline' }}>Learn what to expect</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Social buttons */}
          <View style={{ width: '100%', marginTop: hp(1.5) }}>
            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.25)', borderRadius: hp(999), paddingVertical: hp(1.7), marginBottom: hp(1.2) }}
              onPress={handleGoogleLogin} activeOpacity={0.8}
            >
              <Image source={googleIcon} style={{ width: hp(2.4), height: hp(2.4), resizeMode: 'contain', marginRight: wp(2) }} />
              <Text style={{ fontFamily: fontFamilies.semiBold, fontSize: hp(1.75), color: theme.white }}>Continue with Google</Text>
            </TouchableOpacity>
            {Platform.OS === 'ios' && (
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.25)', borderRadius: hp(999), paddingVertical: hp(1.7), marginBottom: hp(1.2) }}
                onPress={handleAppleLogin} activeOpacity={0.8}
              >
                <Image source={appleIcon} style={{ width: hp(2.4), height: hp(2.4), resizeMode: 'contain', marginRight: wp(2), tintColor: '#fff' }} />
                <Text style={{ fontFamily: fontFamilies.semiBold, fontSize: hp(1.75), color: theme.white }}>Continue with Apple</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Divider */}
          <View style={[s.dividerRow]}>
            <View style={s.dividerLine} />
            <Text style={s.dividerText}>or sign up with email</Text>
            <View style={s.dividerLine} />
          </View>

          {/* Email/Password fields */}
          <View style={{ width: '100%', paddingHorizontal: wp(5) }}>
            <Input
              containerStyle={{ width: '100%', marginBottom: hp(1.5) }}
              title="Email"
              titleStyle={{ fontSize: hp(1.7) }}
              placeholder="Email"
              value={emailOrPhone}
              onChangeText={handleEmailOrPhoneChange}
              keyboardType="email-address"
              autoCapitalize="none"
              editable={!loading}
              error={emailOrPhoneError}
            />
            <PasswordInput
              title="Password"
              titleStyle={{ fontSize: hp(1.7) }}
              placeholder="Password"
              value={password}
              onChangeText={handlePasswordChange}
              showHint={!passwordError}
              hintText={t('SignUp.passwordHint')}
              inputContainerStyle={{ marginBottom: hp(0.5) }}
              error={passwordError}
            />

            {/* Referral code toggle */}

            <TouchableOpacity
              onPress={handleCreateAccount}
              disabled={loading}
              activeOpacity={0.85}
              style={{ width: '100%', backgroundColor: '#7B2FBE', borderRadius: hp(999), paddingVertical: hp(1.9), alignItems: 'center', marginTop: hp(1.5), marginBottom: hp(1.5), opacity: loading ? 0.6 : 1 }}
            >
              <Text style={{ fontFamily: fontFamilies.bold, fontSize: hp(1.9), color: '#fff' }}>Create Account</Text>
            </TouchableOpacity>

            {!showReferral && !referralCode ? (
              <TouchableOpacity onPress={() => setShowReferral(true)}>
                <Text style={s.referralLink}>Have a referral code? Add it</Text>
              </TouchableOpacity>
            ) : (
              <Input
                containerStyle={{ width: '100%', marginBottom: hp(1.5), marginTop: hp(1) }}
                title="Referral Code (optional)"
                titleStyle={{ fontSize: hp(1.7) }}
                placeholder="Enter referral code"
                value={referralCode}
                onChangeText={(text: string) => setReferralCode(text.toUpperCase().slice(0, 8))}
                autoCapitalize="characters"
                editable={!loading}
              />
            )}

            <View style={s.bottomLink}>
              <Text style={s.bottomText}>Already have an account? </Text>
              <TouchableOpacity onPress={() => navigation.navigate(routes.logIn as never)}>
                <Text style={s.bottomLinkText}>Log In</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAwareScrollView>
      <Loader isVisible={loading} />
    </AuthWrapper>
  );
};

export default SignUp;
