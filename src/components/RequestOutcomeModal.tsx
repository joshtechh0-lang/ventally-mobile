import React, { useEffect, useRef, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSelector } from 'react-redux';
import { RootState } from '../store';
import { fontFamilies } from '../utils/fontFamilies';
import { hp, wp } from '../utils/size';
import { OUTCOME_TEXT, RequestOutcome, subscribeRequestOutcome } from '../utils/requestOutcome';

/** Small pop-up for listeners: Accepted by another listener / Venter cancelled / Session declined / Session missed. */
export const RequestOutcomeModal = () => {
  const isVenter = useSelector((state: RootState) => state.user.isVenter);
  const [outcome, setOutcome] = useState<RequestOutcome | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isVenter) return;
    const unsub = subscribeRequestOutcome(o => {
      setOutcome(o);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setOutcome(null), 6000);
    });
    return () => { unsub(); if (timer.current) clearTimeout(timer.current); };
  }, [isVenter]);

  if (!outcome) return null;
  const text = OUTCOME_TEXT[outcome];
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => setOutcome(null)}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{text.title}</Text>
          <Text style={styles.message}>{text.message}</Text>
          <TouchableOpacity style={styles.btn} activeOpacity={0.85} onPress={() => setOutcome(null)}>
            <Text style={styles.btnText}>OK</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: wp(8) },
  card: { width: '100%', borderRadius: hp(2.2), backgroundColor: '#1a1f2e', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', padding: wp(6) },
  title: { fontFamily: fontFamilies.bold, fontSize: hp(2.4), color: '#fff', textAlign: 'center', marginBottom: hp(1) },
  message: { fontFamily: fontFamilies.normal, fontSize: hp(1.8), color: 'rgba(255,255,255,0.75)', textAlign: 'center', lineHeight: hp(2.6) },
  btn: { marginTop: hp(2.2), height: hp(5.6), borderRadius: hp(1.6), backgroundColor: '#755DA7', alignItems: 'center', justifyContent: 'center' },
  btnText: { fontFamily: fontFamilies.bold, fontSize: hp(2), color: '#fff' },
});
