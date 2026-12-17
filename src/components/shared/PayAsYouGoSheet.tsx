import React, { useCallback, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import apiInstance from '../../api/apiInstance';
import { routes } from '../../navigation/routes';
import { hp } from '../../utils/size';
import { fontFamilies } from '../../utils/fontFamilies';
import { toastSuccess } from '../../utils/toast';

/**
 * "Pay as you go": opens only the Add a payment method sheet over the current screen
 * (no other screen is shown). If a card is already saved it just confirms.
 */
export const usePayAsYouGo = () => {
  const navigation = useNavigation();
  const [visible, setVisible] = useState(false);

  // open(onReady): with a saved card, onReady() runs (e.g. the call/text choice); without one, the Add card sheet opens.
  const open = useCallback(async (onReady?: () => void) => {
    try {
      const res: any = await apiInstance.get('payments/saved-methods');
      const hasSavedCard = res?.methods?.length > 0 || res?.hasCard === true;
      if (hasSavedCard) {
        if (onReady) onReady();
        else toastSuccess({ text: 'Pay as you go is ready. Go to Home and tap Pay as you go to start a voice or chat session.' });
      } else {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }
  }, []);

  const addCard = () => {
    setVisible(false);
    (navigation as any).navigate(routes.addPaymentMethod, { from: 'PayAsYouGo' });
  };

  const sheet = (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => setVisible(false)}>
      <View style={s.overlay}>
        <LinearGradient colors={['rgba(78,88,96,0.98)', 'rgba(30,44,54,0.98)']} style={s.sheet}>
          <Text style={s.title}>Add a payment method</Text>
          <Text style={s.subtitle}>
            Save a card to start pay-as-you-go sessions.{'\n'}
            You'll only be charged for the time you use.
          </Text>
          <TouchableOpacity style={s.btn} onPress={addCard} activeOpacity={0.85}>
            <Text style={s.btnText}>Add card</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setVisible(false)}>
            <Text style={s.cancel}>Not now</Text>
          </TouchableOpacity>
        </LinearGradient>
      </View>
    </Modal>
  );

  return { open, sheet };
};

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: {
    overflow: 'hidden', borderWidth: 1, borderBottomWidth: 0, borderColor: 'rgba(255,255,255,0.15)',
    borderTopLeftRadius: hp(3), borderTopRightRadius: hp(3), padding: hp(3), paddingBottom: hp(5),
  },
  title: { fontFamily: fontFamilies.bold, fontSize: hp(2.2), color: '#fff', marginBottom: hp(1), textAlign: 'center' },
  subtitle: { fontFamily: fontFamilies.normal, fontSize: hp(1.65), color: 'rgba(255,255,255,0.65)', textAlign: 'center', marginBottom: hp(3) },
  btn: { backgroundColor: '#4ade80', borderRadius: hp(999), paddingVertical: hp(1.9), alignItems: 'center', marginBottom: hp(1.5) },
  btnText: { fontFamily: fontFamilies.bold, fontSize: hp(1.85), color: '#0a0a0a' },
  cancel: { fontFamily: fontFamilies.normal, fontSize: hp(1.65), color: 'rgba(255,255,255,0.6)', textAlign: 'center' },
});
