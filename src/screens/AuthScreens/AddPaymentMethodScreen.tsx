import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useStripe } from '@stripe/stripe-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import AuthWrapper from '../../wrapper/AuthWrapper';
import { hp, wp } from '../../utils/size';
import { fontFamilies } from '../../utils/fontFamilies';
import { useTheme } from '../../theme';
import { routes } from '../../navigation/routes';
import { toastSuccess, toastError } from '../../utils/toast';
import apiInstance from '../../api/apiInstance';

/**
 * "Add card" opens Stripe's secure payment sheet (a pop-up) straight away.
 * Card details are typed into Stripe's sheet only; nothing is stored in the app.
 * Closing the sheet returns the user to where they came from.
 */
const AddPaymentMethodScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const fromScreen = (route.params as any)?.from;
  const { theme } = useTheme();
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);
  const started = useRef(false);

  const finish = useCallback(() => {
    if (fromScreen) {
      navigation.goBack();
    } else {
      navigation.navigate(routes.paymentMethodSaved as never);
    }
  }, [fromScreen, navigation]);

  const openSheet = useCallback(async () => {
    setBusy(true);
    setFailed(null);
    try {
      const response: any = await apiInstance.post('payments/payg-setup-intent', {});
      const clientSecret = response?.clientSecret || response?.data?.clientSecret;
      if (!clientSecret) throw new Error('Could not start card setup. Please try again.');

      const { error: initError } = await initPaymentSheet({
        setupIntentClientSecret: clientSecret,
        merchantDisplayName: 'Ventally',
        allowsDelayedPaymentMethods: true,
      });
      if (initError) throw new Error(initError.message);

      const { error: presentError } = await presentPaymentSheet();
      if (presentError) {
        if (presentError.code === 'Canceled') {
          navigation.goBack();
          return;
        }
        throw new Error(presentError.message);
      }
      toastSuccess({ text: 'Card saved successfully!', theme });
      if (fromScreen === 'PayAsYouGo') {
        try { await AsyncStorage.setItem('payg_card_just_added', '1'); } catch {}
      }
      finish();
    } catch (err: any) {
      setFailed(err?.message || 'Could not save your card. Please try again.');
      toastError({ text: err?.message || 'Could not save your card', theme });
    } finally {
      setBusy(false);
    }
  }, [finish, initPaymentSheet, navigation, presentPaymentSheet, theme]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // remove any card details the old form stored on this phone
    AsyncStorage.removeItem('savedPaymentMethods').catch(() => {});
    openSheet();
  }, [openSheet]);

  const s = StyleSheet.create({
    wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: wp(8) },
    text: { fontFamily: fontFamilies.normal, fontSize: hp(1.8), color: 'rgba(255,255,255,0.75)', textAlign: 'center', marginTop: hp(2) },
    btn: { backgroundColor: '#B8F5D0', borderRadius: hp(999), paddingVertical: hp(1.9), paddingHorizontal: wp(10), marginTop: hp(3) },
    btnText: { fontFamily: fontFamilies.bold, fontSize: hp(1.85), color: '#000' },
    back: { marginTop: hp(2) },
    backText: { fontFamily: fontFamilies.normal, fontSize: hp(1.65), color: 'rgba(255,255,255,0.6)' },
  });

  return (
    <AuthWrapper>
      <View style={s.wrap}>
        {busy ? (
          <>
            <ActivityIndicator color={theme.white} />
            <Text style={s.text}>Opening secure card form…</Text>
          </>
        ) : failed ? (
          <>
            <Text style={s.text}>{failed}</Text>
            <TouchableOpacity style={s.btn} onPress={openSheet} activeOpacity={0.85}>
              <Text style={s.btnText}>Try again</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.back} onPress={() => navigation.goBack()}>
              <Text style={s.backText}>Go back</Text>
            </TouchableOpacity>
          </>
        ) : null}
      </View>
    </AuthWrapper>
  );
};

export default AddPaymentMethodScreen;
