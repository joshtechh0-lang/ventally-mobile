import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, Image, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Svg, { Circle, Path } from 'react-native-svg';
import HomeWrapper from '../../wrapper/HomeWrapper';
import HomeHeader from '../../components/shared/HomeHeader';
import GlassWrapper from '../../components/GlassWrapper';
import { useTheme } from '../../theme';
import { hp, wp } from '../../utils/size';
import { fontFamilies } from '../../utils/fontFamilies';
import { routes } from '../../navigation/routes';
import { usePayAsYouGo } from '../../components/shared/PayAsYouGoSheet';
import { logoWithText, notification, backIcon, happyIcon, reflections, recoveryIcon } from '../../assets/icons';

type Props = {
  adClaimedToday: boolean;
  sessionParams: { data?: any; type?: string } | null;
};

// "Want to keep talking?" — shown after a session ends for venters without a membership.
const VenterPostSession = ({ adClaimedToday, sessionParams }: Props) => {
  const navigation = useNavigation();
  const { theme } = useTheme();
  const payg = usePayAsYouGo();
  const go = (name: string, params?: any) => (navigation as any).navigate(name, params);

  const s = StyleSheet.create({
    content: { flex: 1 },
    scrollContent: { paddingHorizontal: wp(5), paddingBottom: hp(14) },
    pill: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
      borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', borderRadius: hp(5),
      paddingVertical: hp(1.4), marginTop: hp(0.5), marginBottom: hp(2.5),
    },
    pillText: { color: 'rgba(255,255,255,0.85)', fontSize: hp(2), fontFamily: fontFamilies.normal },
    heading: { color: theme.white, fontSize: hp(3.4), fontFamily: fontFamilies.bold, marginBottom: hp(1.6) },
    card: { paddingHorizontal: wp(5), paddingTop: hp(2), paddingBottom: hp(1.8), marginBottom: hp(1.4) },
    price: { color: theme.white, fontSize: hp(4.6), fontFamily: fontFamilies.bold },
    perks: { color: 'rgba(255,255,255,0.85)', fontSize: hp(2), fontFamily: fontFamilies.normal, marginTop: hp(0.2) },
    rollover: { color: 'rgba(190,170,255,0.95)', fontSize: hp(1.8), fontFamily: fontFamilies.normal, marginTop: hp(0.4) },
    subscribeBtn: {
      backgroundColor: '#F4B8E4', borderRadius: hp(5), alignItems: 'center',
      justifyContent: 'center', height: hp(6.2), marginTop: hp(1.8),
    },
    subscribeText: { color: '#1E1B6E', fontSize: hp(2.4), fontFamily: fontFamilies.bold },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: wp(5), paddingVertical: hp(1.6) },
    rowTitle: { color: theme.white, fontSize: hp(2.3), fontFamily: fontFamilies.bold },
    rowSub: { color: 'rgba(255,255,255,0.8)', fontSize: hp(1.9), fontFamily: fontFamilies.normal, marginTop: hp(0.3) },
    chevron: { width: hp(1.8), height: hp(1.8), tintColor: 'rgba(255,255,255,0.9)', resizeMode: 'contain', transform: [{ rotate: '180deg' }] },
    sectionTitle: { color: theme.white, fontSize: hp(3), fontFamily: fontFamilies.bold, marginTop: hp(1.2), marginBottom: hp(1.2) },
    listRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: wp(4), paddingVertical: hp(1.5) },
    listIcon: { width: hp(3.4), height: hp(3.4), tintColor: theme.white, resizeMode: 'contain', marginRight: wp(5) },
    listText: { flex: 1, color: theme.white, fontSize: hp(2.4), fontFamily: fontFamilies.bold },
    divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.12)', marginHorizontal: wp(4) },
    rate: { alignSelf: 'center', marginTop: hp(2.5) },
    rateText: { color: 'rgba(255,255,255,0.9)', fontSize: hp(2.2), fontFamily: fontFamilies.normal, textDecorationLine: 'underline' },
  });

  const Row = ({ icon, label, onPress, last }: { icon: any; label: string; onPress: () => void; last?: boolean }) => (
    <>
      <TouchableOpacity style={s.listRow} onPress={onPress} activeOpacity={0.8}>
        <Image source={icon} style={s.listIcon} />
        <Text style={s.listText}>{label}</Text>
        <Image source={backIcon} style={s.chevron} />
      </TouchableOpacity>
      {!last && <View style={s.divider} />}
    </>
  );

  return (
    <HomeWrapper>
      {payg.sheet}
      <HomeHeader
        hideGreetingSubtitle
        leftIcon={logoWithText}
        rightIcon={notification}
        onRightPress={() => go(routes.notifications)}
      />
      <ScrollView style={s.content} contentContainerStyle={s.scrollContent} showsVerticalScrollIndicator={false}>
        {adClaimedToday && (
          <View style={s.pill}>
            <Svg width={hp(3)} height={hp(3)} viewBox="0 0 24 24" style={{ marginRight: wp(3) }}>
              <Circle cx="12" cy="12" r="9" stroke="rgba(255,255,255,0.9)" strokeWidth="1.8" fill="none" />
              <Path d="M12 7v5l3 2" stroke="rgba(255,255,255,0.9)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </Svg>
            <Text style={s.pillText}>Next free session in 24 hours</Text>
          </View>
        )}

        <Text style={s.heading}>Want to keep talking?</Text>

        <GlassWrapper bordered opacity={0.06} radius={hp(2.4)} style={{ marginBottom: hp(1.4) }} glassStyles={s.card}>
          <Text style={s.price}>$25/month</Text>
          <Text style={s.perks}>60 voice minutes or 240 outgoing texts</Text>
          <Text style={s.rollover}>Unused minutes roll over</Text>
          <TouchableOpacity style={s.subscribeBtn} onPress={() => go(routes.choosePlan)} activeOpacity={0.85}>
            <Text style={s.subscribeText}>Subscribe & Continue</Text>
          </TouchableOpacity>
        </GlassWrapper>

        <TouchableOpacity activeOpacity={0.85} onPress={payg.open}>
          <GlassWrapper bordered opacity={0.06} radius={hp(2.4)} style={{ marginBottom: hp(1.4) }} glassStyles={s.row}>
            <View>
              <Text style={s.rowTitle}>Pay as you go</Text>
              <Text style={s.rowSub}>$0.69/min voice · $0.39/outgoing text</Text>
            </View>
            <Image source={backIcon} style={s.chevron} />
          </GlassWrapper>
        </TouchableOpacity>

        <TouchableOpacity activeOpacity={0.85} onPress={() => go(routes.referral)}>
          <GlassWrapper bordered opacity={0.06} radius={hp(2.4)} style={{ marginBottom: hp(1.2) }} glassStyles={[s.row, { borderColor: 'rgba(190,170,255,0.5)' }]}>
            <View style={{ flex: 1 }}>
              <Text style={[s.rowTitle, { fontSize: hp(2.1) }]}>Refer a friend · Earn 5 free minutes</Text>
              <Text style={s.rowSub}>When your friend starts a session</Text>
            </View>
            <Image source={backIcon} style={s.chevron} />
          </GlassWrapper>
        </TouchableOpacity>

        <Text style={s.sectionTitle}>Keep checking in</Text>
        <GlassWrapper bordered opacity={0.06} radius={hp(2.4)} glassStyles={{ paddingVertical: hp(0.4) }}>
          <Row icon={happyIcon} label="Mood Log" onPress={() => go(routes.venterInternal, { screen: routes.venterMoodLog })} />
          <Row icon={reflections} label="Reflection Journal" onPress={() => go(routes.venterInternal, { screen: routes.venterReflections })} />
          <Row icon={recoveryIcon} label="Recovery Tracker" last onPress={() => go(routes.venterInternal, { screen: routes.venterRecoveryDashboard })} />
        </GlassWrapper>

        <TouchableOpacity
          style={s.rate}
          onPress={() =>
            go(routes.chatStack, {
              screen: routes.chatSessionFeedback,
              params: { data: sessionParams?.data ?? null, type: sessionParams?.type ?? 'call', forceRate: true },
            })
          }
        >
          <Text style={s.rateText}>Rate your session</Text>
        </TouchableOpacity>
      </ScrollView>
    </HomeWrapper>
  );
};

export default VenterPostSession;
