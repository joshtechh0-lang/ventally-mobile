import React, { useEffect, useState } from 'react';
import apiInstance from '../../api/apiInstance';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { View, Text, StyleSheet, TouchableOpacity, Image, TextInput, ScrollView, FlatList, ActivityIndicator, BackHandler , Linking, Alert } from 'react-native';
import { useAvailability } from '../../api/apiHooks/useAvailability';
import socketService from '../../sockets';
import { useTranslationWithUpdate } from '../../hooks/useTranslationWithUpdate';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import VenterPostSession from './VenterPostSession';
import { usePayAsYouGo } from '../../components/shared/PayAsYouGoSheet';
import { hp, WINDOW_WIDTH, wp } from '../../utils/size';
import { fontFamilies } from '../../utils/fontFamilies';
import { useTheme } from '../../theme';
import GlassWrapper from '../../components/GlassWrapper';
import Button from '../../components/Button';
import { reflections as reflectionsIcon, recoveryIcon, chatIcon, microphoneIcon, happyIcon, neutralIcon, sadIcon, axiousIcon, logoWithText, settingIcon, notification, backIcon, callIcon, chatMessages, chevronIcon, madIcon, timeIcon } from '../../assets/icons';
import Svg, { Path } from 'react-native-svg';
import HomeWrapper from '../../wrapper/HomeWrapper';
import GlassView from '../../components/GlassWrapper';
import GlassModal from '../../components/shared/GlassModal';
import WalkthroughModal, { WalkthroughStep } from '../../components/shared/WalkthroughModal';
import { routes } from '../../navigation/routes';
import MoodChart from '../../components/shared/MoodChart';
import HomeHeader from '../../components/shared/HomeHeader';
import { useMood } from '../../api/apiHooks/useMood';
import { useReflections } from '../../api/apiHooks/useReflections';
import EmptyState from '../../components/shared/EmptyState';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '../../store';
import { setReturnToSession, setSessionType } from '../../store/slices/callSlice';
import { SESSION_COST } from '../../constants/payment';
import { useWallet } from '../../api/apiHooks/useWallet';
import { trackFunnel } from '../../utils/funnel';
import { toastError } from '../../utils/toast';

// Brittania's mockups show only the session card + Mood Check In. Set true to bring back the welcome card, reflections and trends sections.
const SHOW_HOME_EXTRAS = false;

const VenterHome = () => {
  // Add hardware back press listener to exit app
  // useFocusEffect(
  //   React.useCallback(() => {
  //     const onBackPress = () => {
  //       if (navigation.isFocused()) {
  //         BackHandler.exitApp();
  //         return true;
  //       }
  //       return false;
  //     };

  //     const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);

  //     return () => subscription.remove();
  //   }, [])
  // );

  const { theme } = useTheme();
  const { t, i18n } = useTranslationWithUpdate();
  const { getAvailableListeners } = useAvailability();
  const [listenerCount, setListenerCount] = React.useState<number>(0);

  const fetchListenerCount = React.useCallback(() => {
    getAvailableListeners().then(res => {
      setListenerCount(res?.count ?? res?.listeners?.length ?? 0);
    }).catch(() => setListenerCount(0));
  }, [getAvailableListeners]);

  React.useEffect(() => {
    fetchListenerCount();
    // Refresh every 30 seconds
    const interval = setInterval(fetchListenerCount, 30000);
    // Also refresh when socket emits listener availability change
    socketService.on('listener:online', fetchListenerCount);
    socketService.on('listener:offline', fetchListenerCount);
    socketService.on('availability:changed', fetchListenerCount);
    return () => {
      clearInterval(interval);
      socketService.off('listener:online', fetchListenerCount);
      socketService.off('listener:offline', fetchListenerCount);
      socketService.off('availability:changed', fetchListenerCount);
    };
  }, [fetchListenerCount]);
  const [langKey, setLangKey] = React.useState(i18n.language);
  React.useEffect(() => {
    const handler = () => setLangKey(i18n.language);
    i18n.on('languageChanged', handler);
    return () => i18n.off('languageChanged', handler);
  }, [i18n]);
  const navigation = useNavigation();
  const payg = usePayAsYouGo();
  const _homeRoute: any = useRoute();
  const postSession = _homeRoute?.params?.postSession ?? null;
  // Show the post-session screen once; clear the flag when leaving so Home looks normal next time.
  useFocusEffect(
    React.useCallback(() => {
      return () => {
        if (postSession) (navigation as any).setParams({ postSession: undefined });
      };
    }, [postSession, navigation]),
  );
  const { user } = useSelector((state: RootState) => state.user)
  const { getTodayMood, getMoodStats } = useMood();
  const { getTodayReflection, getReflectionHistory } = useReflections();

  const [reflection, setReflection] = useState<any>(null);
  const [reflections, setReflections] = useState<any[]>([]);
  const [selectedMood, setSelectedMood] = useState<string | null>(null);
  const [loadingMood, setLoadingMood] = useState(false);
  const [todayMood, setTodayMood] = useState<any>(null);
  const [chartData, setChartData] = useState<any[]>([]);
  const [streaks, setStreaks] = useState({ current: 0, longest: 0 });
  const [happyDays, setHappyDays] = useState(0);
  const [showLowBalanceModal, setShowLowBalanceModal] = useState(false);
  const [showNoPaymentMethodModal, setShowNoPaymentMethodModal] = useState(false);
  const [showVenterWalkthrough, setShowVenterWalkthrough] = useState(false);
  const [walletMinutes, setWalletMinutes] = useState<number | null>(null);
  const [walletBalance, setWalletBalance] = useState<any>(null);
  const [availableMins, setAvailableMins] = useState<number>(0);
  const [activeSubscription, setActiveSubscription] = useState<any>(null);
  const [subLoaded, setSubLoaded] = useState(false);
  const [adClaimedToday, setAdClaimedToday] = useState(false);
  const dispatch = useDispatch()
  const { getSubscription, getBalance } = useWallet();

  // Check balance + subscription on mount
  useEffect(() => {
    getBalance().then((res: any) => {
      const balanceData = res?.data?.balance ?? res?.balance ?? {};
      const minutes = balanceData?.minutes ?? 0;
      setWalletMinutes(minutes);
      setWalletBalance(balanceData);
      setAvailableMins(Number(res?.availableMinutes ?? res?.data?.availableMinutes ?? 0) || 0);
      if (minutes < 5 && (balanceData?.currency ?? 0) <= 0 && !balanceData?.hasPaymentMethod) {
        // only show low balance modal if no other funding path exists
      }
    }).catch(() => {});
    getSubscription().then((res: any) => {
      const sub = res?.data?.subscription ?? res?.subscription ?? null;
      setActiveSubscription(sub);
      setSubLoaded(true);
    }).catch(() => { setSubLoaded(true); });
  }, []);
  const [loadingStartCall, setLoadingStartCall] = useState(false);
  const [loadingStartChat, setLoadingStartChat] = useState(false);

  // Show first-use walkthrough once
  useEffect(() => {
    // Intro walkthrough is hidden for now. Set to true to turn it back on.
    const WALKTHROUGH_ENABLED = false;
    if (!WALKTHROUGH_ENABLED) return;
    AsyncStorage.getItem('venter_walkthrough_seen').then(val => {
      if (!val) setShowVenterWalkthrough(true);
    }).catch(() => {});
  }, []);

  const handleVenterWalkthroughDone = async () => {
    setShowVenterWalkthrough(false);
    try { await AsyncStorage.setItem('venter_walkthrough_seen', '1'); } catch {}
  };

  const VENTER_WALKTHROUGH_STEPS: WalkthroughStep[] = [
    {
      emoji: '👋',
      title: 'Welcome to Ventally',
      body: 'This is your safe space. Talk or chat with a real, trained Support Guide whenever you need it — anonymously and privately.',
    },
    {
      emoji: '🎙️',
      title: 'Start a session',
      body: 'Tap "Start Voice" for a live call or "Start Chat" for a text session. You\'ll be matched with an available Support Guide in seconds.',
    },
    {
      emoji: '💳',
      title: 'Pay as you go — or subscribe',
      body: 'You\'re only billed for the time you use. Upgrade to a Member plan for unlimited monthly minutes with rollover.',
    },
    {
      emoji: '👛',
      title: 'Your Wallet',
      body: 'Top up your balance anytime. Referral credits and ad rewards show up here too.',
    },
    {
      emoji: '🌱',
      title: 'Track your journey',
      body: 'Log your mood, add reflections, and watch your wellness trends over time — all in one place.',
    },
  ];

  const moodOptions = [
    { id: 'happy', icon: happyIcon, label: t('VenterHome.moods.happy') },
    { id: 'neutral', icon: neutralIcon, label: t('VenterHome.moods.neutral') },
    { id: 'sad', icon: sadIcon, label: t('VenterHome.moods.sad') },
    { id: 'anxious', icon: axiousIcon, label: t('VenterHome.moods.anxious') },
    { id: 'mad', icon: madIcon, label: t('VenterHome.moods.mad') },
  ];

  // Has the user already claimed today's ad reward? (hide free-ad boxes if so)
  useFocusEffect(
    React.useCallback(() => {
      let live = true;
      (async () => {
        let claimed = false;
        try {
          claimed = (await AsyncStorage.getItem('ventally_ad_claimed_day')) === new Date().toISOString().slice(0, 10);
        } catch {}
        if (live && claimed) setAdClaimedToday(true);
        try {
          const r: any = await apiInstance.get('ads/status');
          if (live) setAdClaimedToday(claimed || !!r?.data?.claimedToday);
        } catch {}
      })();
      return () => { live = false; };
    }, []),
  );

  // Fetch today's mood and stats on focus
  useFocusEffect(
    React.useCallback(() => {
      const fetchData = async () => {
        setLoadingMood(true);
        try {
          // Parallel fetch for today's mood and stats
          const daysInMonth = new Date().getDate();
          const [moodRes, statsRes] = await Promise.all([
            getTodayMood().catch(err => {
              console.log('Error fetching today mood:', err);
              return null;
            }),
            getMoodStats(daysInMonth).catch(err => {
              console.log('Error fetching mood stats:', err);
              return null;
            })
          ]);

          if (moodRes?.mood) {
            setTodayMood(moodRes.mood);
          } else {
            setTodayMood(null);
          }

          if (statsRes?.mood_distribution) {
            console.log("statsRes", statsRes);
            // Define all mood types in order
            const allMoods = ['happy', 'neutral', 'sad', 'anxious', 'mad'];

            // key map for chart
            const moodMap: Record<string, number> = {};
            statsRes.mood_distribution.forEach((d: any) => {
              if (d.mood_type) {
                moodMap[d.mood_type.toLowerCase()] = parseInt(d.count, 10);
              }
            });

            // Map mood distribution to chart data ensuring all moods exist
            const mappedChartData = allMoods.map(mood => ({
              value: moodMap[mood] || 0,
              label: t(`VenterHome.moods.${mood}`, mood)
            }));

            setChartData(mappedChartData);
            setHappyDays(moodMap['happy'] || 0);
          }

          if (statsRes?.streaks) {
            setStreaks(statsRes.streaks);
          }

          // Fetch today's reflection
          const [reflectionRes, historyRes] = await Promise.all([
            getTodayReflection().catch(err => {
              console.log('Error fetching today reflection:', err);
              return null;
            }),
            getReflectionHistory(3, 0).catch(err => {
              console.log('Error fetching reflection history:', err);
              return null;
            })
          ]);

          if (reflectionRes?.saved && reflectionRes.reflection) {
            console.log("reflectionRes", reflectionRes);
            const todayCheck = new Date(reflectionRes?.reflection?.updated_at)?.toLocaleDateString()
            console.log("todayCheck", todayCheck);
            if (todayCheck === new Date().toLocaleDateString()) {
              setReflection(reflectionRes.reflection);
            } else {
              setReflection(null);
            }
          } else {
            setReflection(null);
          }

          if (historyRes?.reflections) {
            setReflections(historyRes.reflections);
          } else {
            setReflections([]);
          }

        } catch (error: any) {
          console.log('Error fetching home data:', error);
          setTodayMood(null);
        } finally {
          setLoadingMood(false);
        }
      };

      fetchData();
    }, [])
  );
  console.log("user", user);

  useEffect(() => {
    if (todayMood) {
      const todayCheck = new Date(todayMood?.updated_at)?.toLocaleDateString()
      if (todayCheck === new Date().toLocaleDateString()) {
        const moodType = todayMood.mood_type?.toLowerCase();
        setSelectedMood(moodType || null);
      } else {
        setSelectedMood(null);
      }
    } else {
      setSelectedMood(null);
    }
  }, [todayMood]);
const getPaymentMode = (sub: any, wallet: any): 'member' | 'ad' | 'payg' => {
  if (sub?.status === 'active') return 'member';
  if ((wallet?.ad_minutes ?? 0) > 0) return 'ad';
  return 'payg';
};

const handleCall = async () => {
    try {
        const walletRes = await getBalance();
        const freshWallet = walletRes?.data?.balance ?? walletRes?.balance ?? {};
        const walletMinutes = freshWallet?.minutes ?? 0;
        const availableMinutes = (walletRes as any)?.availableMinutes ?? (walletRes as any)?.data?.availableMinutes ?? 0;
        // Voice: need minutes (wallet or plan). Dollar credit / saved card alone do not qualify.
        if (Math.max(walletMinutes, availableMinutes) > 0) {
            const mode = getPaymentMode(activeSubscription, freshWallet);
            const go = () => {
              dispatch(setSessionType('call'));
              (navigation as any).navigate(routes.chatStack, {
                screen: routes.findingListener,
                params: { paymentMode: mode, walletBalance: freshWallet, subscription: activeSubscription },
              });
            };
            // Paid (pay as you go) sessions: show the rate and ask before charging
            // Free ad-reward minutes sitting in the wallet are not a charge, so no confirmation then
            const usingFreeReward = adClaimedToday && Math.max(walletMinutes, availableMinutes) > 0;
            if (mode === 'payg' && !usingFreeReward) {
              Alert.alert('Confirm paid voice session', 'Voice is $0.69 per minute, charged from your balance as you talk. Continue?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Confirm', onPress: go },
              ]);
            } else { go(); }
        } else { setShowLowBalanceModal(true); }
    } catch { setShowLowBalanceModal(true); }
};

const handleChat = async () => {
    try {
        const walletRes = await getBalance();
        const freshWallet = walletRes?.data?.balance ?? walletRes?.balance ?? {};
        const walletMinutes = freshWallet?.minutes ?? 0;
        const availableMinutes = (walletRes as any)?.availableMinutes ?? (walletRes as any)?.data?.availableMinutes ?? 0;
        // Chat: need minutes (wallet or plan)
        if (Math.max(walletMinutes, availableMinutes) > 0) {
            const mode = getPaymentMode(activeSubscription, freshWallet);
            const go = () => {
              dispatch(setSessionType('chat'));
              (navigation as any).navigate(routes.chatStack, {
                screen: routes.findingListener,
                params: { paymentMode: mode, walletBalance: freshWallet, subscription: activeSubscription },
              });
            };
            const usingFreeReward = adClaimedToday && Math.max(walletMinutes, availableMinutes) > 0;
            if (mode === 'payg' && !usingFreeReward) {
              Alert.alert('Confirm paid chat session', 'Chat is $0.39 per outgoing text, charged from your balance. Continue?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Confirm', onPress: go },
              ]);
            } else { go(); }
        } else { setShowLowBalanceModal(true); }
    } catch { setShowLowBalanceModal(true); }
};

  const handleMoodSelect = (moodId: string) => {
    setSelectedMood(moodId);
    // Navigate to mood log screen with edit mode if mood already exists
    if (todayMood) {
      // @ts-ignore
      navigation.navigate(routes.venterInternal, {
        screen: routes.venterMoodLog,
        params: {
          editMode: true,
          selectedMood: moodId,
          item: {
            mood: todayMood.mood_type,
            note: todayMood.notes,
            categories: todayMood.category ? [todayMood.category.toLowerCase()] : [],
          },
        }
      });

    } else {
      // @ts-ignore
      navigation.navigate(routes.venterInternal, {
        screen: routes.venterMoodLog,
        params: {
          selectedMood: moodId,
        }
      });
    }
  };

  const styles = StyleSheet.create({
    content: {
      width: "100%"
    },
    scrollContent: {
      paddingHorizontal: wp(5),
      paddingBottom: hp(5), // Extra padding for bottom tab navigation
    },
    greeting: {
      fontFamily: fontFamilies.bold,
      fontSize: hp(2.2),
      color: theme.white,
      marginBottom: hp(.5),
    },
    subtitle: {
      fontFamily: fontFamilies.medium,
      fontSize: hp(1.8),
      color: theme.white + "90",
      marginBottom: hp(2),
    },
    reflectionContainer: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      width: "100%",
      height: hp(4.5),
      paddingLeft: wp(5),
      paddingRight: wp(2)
    },
    reflectionText: {

      fontSize: hp(1.8),
      fontFamily: fontFamilies.normal,
      color: theme.white,
    },
    reflectionPlaceholder: {
      color: theme.white60,
    },
    sendButton: {

      width: hp(3),
      height: hp(3),
      borderRadius: hp(2),
      backgroundColor: theme.black + "10",
      justifyContent: 'center',
      alignItems: 'center',
    },
    sendIcon: {
      width: hp(2),
      height: hp(2),
      tintColor: theme.white,
      resizeMode: "contain"
    },
    ventSection: {
      marginBottom: hp(3),

    },
    sectionTitle: {
      fontFamily: fontFamilies.semiBold,
      fontSize: hp(1.8),
      color: theme.white,
      marginBottom: hp(1.5),

    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    seeAllText: {
      fontFamily: fontFamilies.medium,
      fontSize: hp(1.6),
      color: theme.white60,
    },
    ventButtons: {
      flex: 1,

      flexDirection: 'row',
      gap: wp(4),
    },
    ventButton: {
      flex: 1,
      borderRadius: hp(1.5),
      backgroundColor: theme.black + "20",
    },
    moodSection: {
      marginBottom: hp(3),
    },
    moodGrid: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: wp(1.5),
    },
    moodItem: {

      flex: 1,
      // height: hp(7),
      paddingVertical: hp(2.5),
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: hp(.1),
      borderColor: theme.white60,
      borderRadius: hp(1.8),
    },
    moodItemSelected: {
      backgroundColor: '#D1F2E2',
      borderColor: '#D1F2E2',
    },
    moodEmoji: {
      width: hp(3),
      height: hp(3),
      marginBottom: hp(0.5),
    },
    moodLabel: {
      fontFamily: fontFamilies.normal,
      fontSize: hp(1.4),
      color: theme.white,
      textAlign: 'center',
    },
    moodIcon: {
      width: hp(2),
      height: hp(2),
      resizeMode: "contain",
      tintColor: theme.white,
      transform: [{ rotate: '180deg' }]
    },
    // Reflections Section Styles
    reflectionsSection: {
      marginBottom: hp(3),
    },
    reflectionCard: {
      marginBottom: hp(2),

    },
    reflectionListItem: {
      width: wp(80),
      marginRight: wp(4),
    },
    reflectionCardContent: {
      padding: wp(4),
      borderRadius: hp(1.8),
      backgroundColor: theme.black + "30",

    },
    reflectionCardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    reflectionTextContainer: {
      flex: 1,
      paddingRight: wp(3),
    },
    reflectionCardText: {
      fontFamily: fontFamilies.medium,
      fontSize: hp(1.7),
      color: theme.white,
      lineHeight: hp(2.2),
      marginBottom: hp(0.5),
    },
    reflectionDate: {
      fontFamily: fontFamilies.normal,
      fontSize: hp(1.5),
      color: theme.white + "cc",
    },
    reflectionArrow: {
      width: hp(3),
      height: hp(3),
      tintColor: theme.white,
      resizeMode: "contain",
      transform: [{ rotate: '-90deg' }],
    },
    streakCard: {
      marginBottom: hp(2),
    },
    streakCardContent: {
      padding: wp(4),
      borderRadius: hp(1.8),
      backgroundColor: theme.black + "30",
    },
    streakCardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    streakTextContainer: {
      // flex: 1,
    },
    streakMoodLabel: {
      fontFamily: fontFamilies.medium,
      fontSize: hp(1.6),
      color: theme.white + "cc",
      marginBottom: hp(0.5),
    },
    streakText: {
      fontFamily: fontFamilies.medium,
      fontSize: hp(1.7),
      color: theme.white,
    },
    streakMoodIcon: {
      width: hp(2),
      height: hp(2),
      tintColor: theme.white,
      resizeMode: "contain"
    },
    // Chart Section Styles
    chartSection: {
      marginBottom: hp(2),
    },
    chartContainer: {
      width: '100%',
    },
  });

  // Free user with nothing to spend yet: show the simple "Get 5 free minutes" card
  const _isMember = activeSubscription?.status === 'active';
  const _hasPayg = (walletBalance?.currency ?? 0) > 0 || !!walletBalance?.hasPaymentMethod;
  const _mins = Math.floor(Math.max(walletMinutes ?? 0, availableMins));
  const isFreeEmpty = subLoaded && walletBalance !== null && !_isMember && !_hasPayg && _mins <= 0;

  // Funnel: a free user saw the free Home (once per app session)
  const homeViewSent = React.useRef(false);
  useEffect(() => {
    if (subLoaded && !_isMember && !adClaimedToday && !homeViewSent.current) {
      homeViewSent.current = true;
      trackFunnel('home_view');
    }
  }, [subLoaded, _isMember, adClaimedToday]);

  if (postSession) {
    return <VenterPostSession adClaimedToday={adClaimedToday} sessionParams={postSession} />;
  }

  return (
    <HomeWrapper>
      {payg.sheet}
      {/* Header */}
      <HomeHeader
        hideGreetingSubtitle
        leftIcon={logoWithText}
        rightIcon={notification}
        onRightPress={() => {
          (navigation as any).navigate(routes.notifications);
        }}
      />
      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >


        {/* Greeting */}

        {/* Reflection Input */}
        {/* <GlassWrapper opacity={0.04} style={{ marginBottom: hp(3) }} >
          <TouchableOpacity onPress={() => {
            if (reflection) {
              // @ts-ignore - nested navigation params
              navigation.navigate(routes.venterInternal, {
                screen: routes.venterReflectionDetail,
                params: { reflection: reflection }
              });
            } else {
              // @ts-ignore - nested navigation params
              navigation.navigate(routes.venterInternal, {
                screen: routes.venterAddReflection,
              });
            }
          }} style={styles.reflectionContainer}>
            <Text style={[styles.reflectionText, !reflection && styles.reflectionPlaceholder]} numberOfLines={1}>
              {reflection ? reflection.reflection_text : t("VenterHome.reflectionPlaceholder")}
            </Text>
            <View style={styles.sendButton}>
              <Image source={backIcon} style={styles.moodIcon} />
            </View>
          </TouchableOpacity>
        </GlassWrapper> */}
        {/* Page heading */}
        <View style={{ marginTop: 0, marginBottom: hp(2.5) }}>
          <Text style={{ fontFamily: fontFamilies.bold, fontSize: hp(2.8), lineHeight: hp(3.8), color: theme.white, marginBottom: hp(0.5) }}>
            {_isMember ? 'Start a session' : adClaimedToday ? 'Start a session' : 'Start a free session'}
          </Text>
          {!_isMember && !adClaimedToday && <Text style={{ fontFamily: fontFamilies.normal, fontSize: hp(1.9), lineHeight: hp(2.6), color: 'rgba(255,255,255,0.6)' }}>
            Connect with a listener by voice or chat.
          </Text>}
        </View>
        {/* Start a Session — member / free + ad-free */}
        <View style={[styles.ventSection, _isMember && { marginBottom: hp(5.5) }]}>
          {/* SUBSCRIBER state */}
          {activeSubscription?.status === 'active' ? (() => {
            const _mm = Math.floor(availableMins > 0 ? availableMins : (walletBalance?.member_minutes ?? activeSubscription?.remainingMinutes ?? walletMinutes ?? 0));
            const _mt = _mm * 4;
            const _busy = loadingStartCall || loadingStartChat;
            return (
              <View>
                <GlassWrapper bordered opacity={0.06} radius={hp(2.4)} style={{ marginBottom: hp(3.4) }} glassStyles={{ paddingHorizontal: wp(5), paddingTop: hp(2), paddingBottom: hp(2.2), borderColor: 'rgba(255,255,255,0.35)' }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: hp(1.9), fontFamily: fontFamilies.normal }}>Member balance</Text>
                    <TouchableOpacity onPress={() => (navigation as any).navigate(routes.venterAddFunds)}>
                      <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: hp(1.9), fontFamily: fontFamilies.normal, textDecorationLine: 'underline' }}>Top up</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: hp(1.2) }}>
                    <View style={{ flex: 1, alignItems: 'center' }}>
                      <Text style={{ color: theme.white, fontSize: hp(5.3), fontFamily: fontFamilies.bold }}>{_mm}</Text>
                      <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: hp(1.9), fontFamily: fontFamilies.normal }}>Voice minutes</Text>
                    </View>
                    <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: hp(1.9), fontFamily: fontFamilies.normal }}>or</Text>
                    <View style={{ flex: 1, alignItems: 'center' }}>
                      <Text style={{ color: theme.white, fontSize: hp(5.3), fontFamily: fontFamilies.bold }}>{_mt}</Text>
                      <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: hp(1.9), fontFamily: fontFamilies.normal }}>Outgoing texts</Text>
                    </View>
                  </View>
                </GlassWrapper>
                <View style={{ flexDirection: 'row', gap: wp(4) }}>
                  <TouchableOpacity onPress={handleCall} disabled={_busy} activeOpacity={0.85} style={{ flex: 1, height: hp(6), borderRadius: hp(1.6), backgroundColor: '#F4B8E4', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: wp(2.5), opacity: _busy ? 0.6 : 1 }}>
                    <Image source={callIcon} style={{ width: hp(3), height: hp(3), tintColor: '#1E1B6E', resizeMode: 'contain' }} />
                    <Text style={{ color: '#1E1B6E', fontSize: hp(2.3), fontFamily: fontFamilies.bold }}>Start voice</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={handleChat} disabled={_busy} activeOpacity={0.85} style={{ flex: 1, height: hp(6), borderRadius: hp(1.6), borderWidth: 1, borderColor: 'rgba(255,255,255,0.7)', backgroundColor: 'rgba(0,0,0,0.25)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: wp(2.5), opacity: _busy ? 0.6 : 1 }}>
                    <Image source={chatMessages} style={{ width: hp(3), height: hp(3), tintColor: '#fff', resizeMode: 'contain' }} />
                    <Text style={{ color: theme.white, fontSize: hp(2.3), fontFamily: fontFamilies.bold }}>Start chat</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })() : (
            /* FREE USER + AD-FREE OPTIONS (checklist Home) */
            (() => {
              const _busy2 = loadingStartCall || loadingStartChat;
              const _have = Math.floor(Math.max(walletMinutes ?? 0, availableMins));
              const _canStart = _have > 0 || _hasPayg;
              const _outBtn = { flex: 1, height: hp(8), borderRadius: hp(2.2), borderWidth: 1, borderColor: 'rgba(255,255,255,0.7)', backgroundColor: 'rgba(0,0,0,0.25)', flexDirection: 'row' as const, alignItems: 'center' as const, paddingHorizontal: wp(3.5), gap: wp(3), opacity: _busy2 ? 0.6 : 1 };
              const freeCard = (kind: 'voice' | 'chat', icon: any, title: string) => (
                <TouchableOpacity
                  key={kind}
                  onPress={() => { trackFunnel('reward_tap', { rewardType: kind }); (navigation as any).navigate(routes.venterAddFunds, { openAds: true, rewardType: kind }); }}
                  activeOpacity={0.85}
                  style={{ flex: 1, borderRadius: hp(1.8), borderWidth: 1, borderColor: 'rgba(255,255,255,0.55)', backgroundColor: 'rgba(0,0,0,0.2)', paddingVertical: hp(2), alignItems: 'center' }}
                >
                  <Image source={icon} style={{ width: hp(3.4), height: hp(3.4), tintColor: '#fff', resizeMode: 'contain', marginBottom: hp(0.8) }} />
                  <Text style={{ color: theme.white, fontSize: hp(2), fontFamily: fontFamilies.bold, textAlign: 'center' }}>{title}</Text>
                  <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: hp(1.6), fontFamily: fontFamilies.normal, marginTop: hp(0.3) }}>Watch 3 ads</Text>
                </TouchableOpacity>
              );
              return (
                <View>
                  {!adClaimedToday && (
                    <View style={{ flexDirection: 'row', gap: wp(3.5), marginBottom: hp(3.2) }}>
                      {freeCard('voice', callIcon, '10-minute call')}
                      {freeCard('chat', chatMessages, '20 outgoing texts')}
                    </View>
                  )}
                  <Text style={{ fontFamily: fontFamilies.bold, fontSize: hp(2.4), color: theme.white, marginBottom: hp(1.4) }}>Start an ad-free session</Text>
                  <View style={{ borderRadius: hp(1.8), borderWidth: 1.2, borderColor: '#A6F7CB', backgroundColor: 'rgba(166,247,203,0.06)', padding: wp(4), marginBottom: hp(1.4) }}>
                    <Text style={{ color: theme.white, fontSize: hp(2.2), fontFamily: fontFamilies.bold }}>Subscribe · $25/month</Text>
                    <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: hp(1.8), fontFamily: fontFamilies.normal, marginTop: hp(0.4) }}>60 voice minutes or 240 outgoing texts</Text>
                    <TouchableOpacity
                      onPress={() => (navigation as any).navigate(routes.choosePlan)}
                      activeOpacity={0.85}
                      style={{ marginTop: hp(1.6), height: hp(5.4), borderRadius: hp(1.4), backgroundColor: '#A6F7CB', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Text style={{ color: '#06210F', fontSize: hp(2.1), fontFamily: fontFamilies.bold }}>Subscribe</Text>
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity
                    onPress={payg.open}
                    activeOpacity={0.85}
                    style={{ borderRadius: hp(1.8), borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)', paddingHorizontal: wp(4), paddingVertical: hp(1.6), flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                  >
                    <View>
                      <Text style={{ color: theme.white, fontSize: hp(2.1), fontFamily: fontFamilies.bold }}>Pay as you go</Text>
                      <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: hp(1.7), fontFamily: fontFamilies.normal, marginTop: hp(0.3) }}>$0.69/min voice · $0.39/outgoing text</Text>
                    </View>
                    <Text style={{ color: theme.white, fontSize: hp(2.6) }}>›</Text>
                  </TouchableOpacity>
                  {_canStart && (
                    <View style={{ flexDirection: 'row', gap: wp(4), marginTop: hp(1.8) }}>
                      <TouchableOpacity onPress={handleCall} disabled={_busy2} activeOpacity={0.85} style={_outBtn}>
                        <Image source={callIcon} style={{ width: hp(3), height: hp(3), tintColor: '#fff', resizeMode: 'contain' }} />
                        <View style={{ width: 1, height: hp(4.5), backgroundColor: 'rgba(255,255,255,0.35)' }} />
                        <View style={{ flexShrink: 1 }}>
                          <Text style={{ color: theme.white, fontSize: hp(2.1), fontFamily: fontFamilies.medium }}>Start voice</Text>
                          <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: hp(1.7), fontFamily: fontFamilies.normal }}>{_have > 0 && adClaimedToday ? `${_have} min free` : '$0.69/min'}</Text>
                        </View>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={handleChat} disabled={_busy2} activeOpacity={0.85} style={_outBtn}>
                        <Image source={chatMessages} style={{ width: hp(3), height: hp(3), tintColor: '#fff', resizeMode: 'contain' }} />
                        <View style={{ width: 1, height: hp(4.5), backgroundColor: 'rgba(255,255,255,0.35)' }} />
                        <View style={{ flexShrink: 1 }}>
                          <Text style={{ color: theme.white, fontSize: hp(2.1), fontFamily: fontFamilies.medium }}>Start chat</Text>
                          <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: hp(1.7), fontFamily: fontFamilies.normal }}>$0.39/text</Text>
                        </View>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })()
          )}
        </View>

        {/* Guided first action for new users — shown above Mood Check In */}
        {SHOW_HOME_EXTRAS && !selectedMood && reflections.length === 0 && (
          <View style={{ backgroundColor: 'rgba(167,139,250,0.1)', borderRadius: hp(2), padding: hp(2), marginBottom: hp(2), borderWidth: 0.5, borderColor: 'rgba(167,139,250,0.3)' }}>
            <Text style={{ color: theme.white, fontSize: hp(1.8), fontFamily: fontFamilies.semiBold, marginBottom: hp(0.5) }}>
              {t('VenterHome.guidedFirstAction')}
            </Text>
            <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: hp(1.5), fontFamily: fontFamilies.normal, marginBottom: hp(1) }}>
              {t('VenterHome.startTracking')}
            </Text>
            <Text style={{ color: 'rgba(255,255,255,0.4)', fontSize: hp(1.4), fontFamily: fontFamilies.normal }}>
              {t('VenterHome.reflectionPromptDesc')}
            </Text>
          </View>
        )}

        {/* Mood Check In */}
        <View style={styles.moodSection}>
          <Text style={styles.sectionTitle}>{t('VenterHome.moodCheckIn')}</Text>
          <View style={styles.moodGrid}>
            {moodOptions.map((mood) => {
              const getMoodStyles = (moodId: string) => {
                if (selectedMood !== moodId) return {};
                switch (moodId) {
                  case 'happy': return { bg: theme.moodHappyBG, text: theme.moodHappyText };
                  case 'neutral': return { bg: theme.moodNeutralBG, text: theme.moodNeutralText };
                  case 'sad': return { bg: theme.moodSadBG, text: theme.moodSadText };
                  case 'anxious': return { bg: theme.moodAnxiousBG, text: theme.moodAnxiousText };
                  case 'mad': return { bg: theme.moodMadBG, text: theme.moodMadText };
                  default: return { bg: '#D1F2E2', text: theme.green };
                }
              };

              const moodStyles = getMoodStyles(mood.id);
              const isSelected = selectedMood === mood.id;

              return (
                <TouchableOpacity
                  key={mood.id}
                  style={[
                    styles.moodItem,
                    isSelected && {
                      backgroundColor: moodStyles.bg,
                      borderColor: moodStyles.bg,
                    },
                  ]}
                  onPress={() => handleMoodSelect(mood.id)}
                >
                  <View style={{ padding: hp(0.3), alignItems: 'center' }}>
                    <Image
                      source={mood.icon}
                      style={[
                        styles.moodEmoji,
                        isSelected && { tintColor: moodStyles.text },
                      ]}
                    />
                    <Text
                      style={[
                        styles.moodLabel,
                        isSelected && { color: moodStyles.text },
                      ]}
                    >
                      {mood.label}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Member shortcuts: Mood Log, Reflection Journal, Recovery Tracker, Refer a friend */}
        {_isMember && (
          <View style={{ marginTop: hp(1.5), marginBottom: hp(2) }}>
            {[
              [
                { key: 'mood', label: 'Mood Log', icon: happyIcon, onPress: () => (navigation as any).navigate(routes.venterInternal, { screen: routes.venterMoodLog }) },
                { key: 'refl', label: 'Reflection Journal', icon: reflectionsIcon, onPress: () => (navigation as any).navigate(routes.venterInternal, { screen: routes.venterReflections }) },
              ],
              [
                { key: 'rec', label: 'Recovery Tracker', icon: recoveryIcon, onPress: () => (navigation as any).navigate(routes.venterInternal, { screen: routes.venterRecoveryDashboard }) },
                { key: 'ref', label: 'Refer a friend', sub: 'Earn 5 free minutes', icon: null, onPress: () => (navigation as any).navigate(routes.referral) },
              ],
            ].map((row, ri) => (
              <View key={ri} style={{ flexDirection: 'row', gap: wp(3), marginBottom: hp(1.4) }}>
                {row.map((tile: any) => (
                  <TouchableOpacity
                    key={tile.key}
                    onPress={tile.onPress}
                    activeOpacity={0.85}
                    style={{
                      flex: 1, minHeight: hp(9.5), borderRadius: hp(2), borderWidth: 1,
                      borderColor: tile.key === 'ref' ? 'rgba(190,170,255,0.6)' : 'rgba(255,255,255,0.3)',
                      backgroundColor: tile.key === 'ref' ? 'rgba(120,90,200,0.18)' : 'rgba(0,0,0,0.25)',
                      flexDirection: 'row', alignItems: 'center', paddingHorizontal: wp(3.5), gap: wp(3),
                    }}
                  >
                    {tile.icon ? (
                      <Image source={tile.icon} style={{ width: hp(3.4), height: hp(3.4), tintColor: theme.white, resizeMode: 'contain' }} />
                    ) : (
                      <Text style={{ fontSize: hp(3.2) }}>🎁</Text>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.white, fontSize: hp(2.2), lineHeight: hp(2.8), fontFamily: fontFamilies.bold }}>{tile.label}</Text>
                      {tile.sub ? <Text style={{ color: 'rgba(190,170,255,0.95)', fontSize: hp(1.7), fontFamily: fontFamilies.normal }}>{tile.sub}</Text> : null}
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            ))}
          </View>
        )}

        {/* Reflections Section */}
        {SHOW_HOME_EXTRAS && (
        <View style={styles.reflectionsSection}>
          {reflections.length > 0 && (
            <>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { marginBottom: hp(.5) }]}>{t('VenterHome.reflections')}</Text>
              </View>
              <FlatList
                horizontal
                data={reflections}
                keyExtractor={(item) => item.id.toString()}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingVertical: hp(1) }}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={[styles.reflectionCard, styles.reflectionListItem]}
                    onPress={() =>
                      // @ts-ignore - navigating to nested stack screen
                      navigation.navigate(routes.venterInternal, {
                        screen: routes.venterReflectionDetail,
                        params: { reflection: item }
                      })
                    }>
                    <GlassWrapper bordered glassStyles={styles.reflectionCardContent}>
                      <View style={styles.reflectionCardHeader}>
                        <View style={styles.reflectionTextContainer}>
                          <Text numberOfLines={2} style={styles.reflectionCardText}>{item.reflection_text}</Text>
                          <Text style={styles.reflectionDate}>{new Date(item.reflection_date).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}</Text>
                        </View>
                        <Image source={chevronIcon} style={styles.reflectionArrow} />
                      </View>
                    </GlassWrapper>
                  </TouchableOpacity>
                )}
              />
            </>
          )}

          {/* Your reflection */}
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => {
              if (reflection) {
                // @ts-ignore - nested navigation params
                navigation.navigate(routes.venterInternal, {
                  screen: routes.venterReflectionDetail,
                  params: { reflection: reflection }
                });
              } else {
                // @ts-ignore - nested navigation params
                navigation.navigate(routes.venterInternal, {
                  screen: routes.venterAddReflection,
                });
              }
            }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: wp(3.5), borderRadius: hp(2), paddingVertical: hp(2), paddingHorizontal: wp(4), borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', backgroundColor: 'rgba(255,255,255,0.02)' }}
          >
            <Svg width={hp(3.4)} height={hp(3.4)} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M12 21v-8" />
              <Path d="M12 13C12 9 9.5 6.5 4 6.5 4 11 6.5 13 12 13z" />
              <Path d="M12 11c0-3.5 2.2-6 8-6 0 4.2-2.6 6-8 6z" />
            </Svg>
            <View style={{ width: 1, height: hp(3.4), backgroundColor: 'rgba(255,255,255,0.25)' }} />
            <Text style={{ flex: 1, color: theme.white, fontSize: hp(2.2), fontFamily: fontFamilies.medium }}>Your reflection</Text>
            <Image source={chevronIcon} style={{ width: hp(2.4), height: hp(2.4), resizeMode: 'contain', transform: [{ rotate: '-90deg' }] }} />
          </TouchableOpacity>
        </View>
        )}

        {/* Mood Chart Section */}
        {SHOW_HOME_EXTRAS && (
        <View style={styles.chartSection}>
          <MoodChart
            title={t('VenterHome.moodOverTime')}
            data={chartData}
            maxValue={chartData.length > 0 ? Math.max(...chartData.map((d: any) => d.value), 5) : 5}
            containerStyle={styles.chartContainer}
          />
        </View>
        )}
      </ScrollView>
      <WalkthroughModal
        visible={showVenterWalkthrough}
        steps={VENTER_WALKTHROUGH_STEPS}
        onDone={handleVenterWalkthroughDone}
      />
      <GlassModal
        visible={showNoPaymentMethodModal}
        onClose={() => setShowNoPaymentMethodModal(false)}
        showIcon={false}
        title="Payment Method Required"
        message="You need a saved payment method to start a voice session. Add a card to continue."
        showButtons
        primaryButtonText="Add Card"
        secondaryButtonText="Later"
        onPrimaryPress={() => {
            setShowNoPaymentMethodModal(false);
            (navigation as any).navigate(routes.venterInternal, { screen: routes.addPaymentMethod });
        }}
        dismissOnOverlayPress
        dismissOnBackPress
      />
      <GlassModal
        visible={showLowBalanceModal}
        onClose={() => setShowLowBalanceModal(false)}
        showIcon={false}
        title="Low Wallet"
        message="Your wallet is running low. Add funds to keep going."
        showButtons
        primaryButtonText="Top Up"
        secondaryButtonText="Later"
        onPrimaryPress={() => {
            setShowLowBalanceModal(false);
            (navigation as any).navigate(routes.venterInternal, { screen: routes.venterUpgradePlan });
        }}
        dismissOnOverlayPress
        dismissOnBackPress
      />
    </HomeWrapper>
  );
};

export default VenterHome;