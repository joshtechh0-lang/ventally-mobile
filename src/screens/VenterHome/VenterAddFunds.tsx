import LinearGradient from 'react-native-linear-gradient';
import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ActivityIndicator,
    TouchableOpacity,
    ScrollView,
    Modal,
    Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { trackFunnel } from '../../utils/funnel';
import { useNavigation, useRoute } from '@react-navigation/native';
import {
    RewardedInterstitialAd,
    RewardedAdEventType,
    AdEventType,
    TestIds,
} from 'react-native-google-mobile-ads';
import { hp, wp } from '../../utils/size';
import { fontFamilies } from '../../utils/fontFamilies';
import { useTheme } from '../../theme';
import HomeWrapper from '../../wrapper/HomeWrapper';
import { routes } from '../../navigation/routes';
import apiInstance from '../../api/apiInstance';
import { useDispatch } from 'react-redux';
import { setSessionType } from '../../store/slices/callSlice';
import { useWallet } from '../../api/apiHooks/useWallet';
import { ScreenHeader } from '../../components';
import { WebView } from 'react-native-webview';
import { toastSuccess, toastError } from '../../utils/toast';

// ---------------------------------------------------------------------------
// Ad config
// ---------------------------------------------------------------------------
const IS_PROD = !__DEV__;
const ANDROID_AD_UNIT_ID = IS_PROD
    ? 'ca-app-pub-2329497752967659/6864291129'
    : TestIds.REWARDED_INTERSTITIAL;
const IOS_AD_UNIT_ID = IS_PROD
    ? 'ca-app-pub-2329497752967659/7985801108'
    : TestIds.REWARDED_INTERSTITIAL;
const AD_UNIT_ID = Platform.OS === 'ios' ? IOS_AD_UNIT_ID : ANDROID_AD_UNIT_ID;
const AD_COUNT = 3;
const STORAGE_KEY = 'ventally_ad_progress';

const CLAIMED_KEY = 'ventally_ad_claimed_day';
const utcDay = () => new Date().toISOString().slice(0, 10);
async function isClaimedToday(): Promise<boolean> {
    try { return (await AsyncStorage.getItem(CLAIMED_KEY)) === utcDay(); } catch { return false; }
}
async function markClaimedToday() {
    try { await AsyncStorage.setItem(CLAIMED_KEY, utcDay()); } catch {}
}

type RewardType = 'voice' | 'chat';

async function getStoredProgress(): Promise<{ watched: number; reward: RewardType | null }> {
    try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (!raw) return { watched: 0, reward: null };
        const parsed = JSON.parse(raw);
        if (parsed.date !== new Date().toDateString()) return { watched: 0, reward: null };
        return {
            watched: Math.min(parsed.watched ?? 0, AD_COUNT),
            reward: parsed.reward === 'voice' || parsed.reward === 'chat' ? parsed.reward : null,
        };
    } catch { return { watched: 0, reward: null }; }
}

async function saveProgress(watched: number, reward?: RewardType | null) {
    try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({
            watched, reward: reward ?? null, date: new Date().toDateString(),
        }));
    } catch {}
}

function useRewardedAd() {
    const [ad, setAd] = useState<RewardedInterstitialAd | null>(null);
    const [adLoaded, setAdLoaded] = useState(false);
    const [adError, setAdError] = useState(false);

    const load = useCallback(() => {
        setAdLoaded(false);
        setAdError(false);
        const instance = RewardedInterstitialAd.createForAdRequest(AD_UNIT_ID, {
            requestNonPersonalizedAdsOnly: false,
        });
        const unsubLoaded = instance.addAdEventListener(RewardedAdEventType.LOADED, () => {
            setAdLoaded(true); setAdError(false);
        });
        const unsubEarned = instance.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {});
        const unsubError = instance.addAdEventListener(AdEventType.ERROR, () => {
            setAdError(true); setAdLoaded(false);
        });
        instance.load();
        setAd(instance);
        return () => { unsubLoaded(); unsubEarned(); unsubError(); };
    }, []);

    useEffect(() => { const cleanup = load(); return cleanup; }, [load]);
    return { ad, adLoaded, adError, reload: load };
}

// ---------------------------------------------------------------------------
// Main screen
// ---------------------------------------------------------------------------
const VenterAddFunds = () => {
    const { theme } = useTheme();
    const navigation = useNavigation();
    const _route: any = useRoute();

    // Cards view state
    const [loading, setLoading] = useState(false);
    const [url, setUrl] = useState('');
    const [showCardModal, setShowCardModal] = useState(false);

    // Ads view state
    const [showAdsView, setShowAdsView] = useState(!!_route?.params?.openAds);
    const [adsLoaded, setAdsLoaded] = useState(false);
    const [adsWatched, setAdsWatched] = useState(0);
    const [watching, setWatching] = useState(false);
    const dispatch = useDispatch();
    const { getBalance } = useWallet();
    const [showRewardChoice, setShowRewardChoice] = useState(false);
    const [rewardClaimed, setRewardClaimed] = useState(false);
    const [claiming, setClaiming] = useState(false);
    const [claimedToday, setClaimedToday] = useState(false);
    // Reward chosen on Home (voice call or outgoing texts); kept with the saved ad progress
    const [selectedReward, setSelectedReward] = useState<RewardType | null>(
        _route?.params?.rewardType === 'voice' || _route?.params?.rewardType === 'chat' ? _route.params.rewardType : null,
    );
    const autoClaimStarted = React.useRef(false);

    const { ad, adLoaded, adError, reload } = useRewardedAd();
    const allDone = adsWatched >= AD_COUNT || claimedToday;

    useEffect(() => {
        const serverClaimed = apiInstance.get('ads/status')
            .then((r: any) => !!r?.data?.claimedToday)
            .catch(() => false);
        Promise.all([getStoredProgress(), isClaimedToday(), serverClaimed]).then(async ([stored, localClaimed, srvClaimed]) => {
            const n = stored.watched;
            const claimed = localClaimed || srvClaimed;
            if (srvClaimed && !localClaimed) await markClaimedToday();
            // Card tapped on Home wins; otherwise keep the reward saved with earlier progress
            const reward: RewardType | null = (_route?.params?.rewardType === 'voice' || _route?.params?.rewardType === 'chat')
                ? _route.params.rewardType : stored.reward;
            if (reward) setSelectedReward(reward);
            if (!claimed && reward && n < AD_COUNT) saveProgress(n, reward);
            setClaimedToday(claimed);
            setAdsWatched(claimed ? AD_COUNT : n);
            setAdsLoaded(true);
            if (!claimed && n >= AD_COUNT) {
                if (reward) {
                    // All ads already watched earlier: apply the chosen reward and start matching (once)
                    if (!autoClaimStarted.current) { autoClaimStarted.current = true; setTimeout(() => claimRewardRef.current?.(reward), 300); }
                } else {
                    setShowRewardChoice(true);
                }
            }
        });
    }, []);

    const handleStartSession = async () => {
        setLoading(true);
        try {
            const res: any = await apiInstance.get('payments/saved-methods');
            const hasSavedCard = res?.methods?.length > 0 || res?.hasCard === true;
            if (hasSavedCard) {
                (navigation as any).navigate(routes.venterHome);
            } else {
                setShowCardModal(true);
            }
        } catch {
            setShowCardModal(true);
        } finally {
            setLoading(false);
        }
    };

    // The old "Start a session" menu (Watch ads / Pay as you go / Monthly membership) is removed.
    // Opened with no params (Top up, See membership options, low balance...) -> go straight to membership plans.
    // Ads (openAds) and the add-card modal (payAsYouGo) are unchanged.
    const isRemovedMenu = !_route?.params?.openAds && !_route?.params?.payAsYouGo;
    useEffect(() => {
        if (isRemovedMenu) {
            (navigation as any).replace(routes.choosePlan);
        }
    }, []);

    // Opened from the home screen's "Pay as you go" link: show the add-card modal if no card is saved.
    useEffect(() => {
        if (!_route?.params?.payAsYouGo) return;
        (async () => {
            try {
                const res: any = await apiInstance.get('payments/saved-methods');
                const hasSavedCard = res?.methods?.length > 0 || res?.hasCard === true;
                if (hasSavedCard) {
                    (navigation as any).goBack();
                } else {
                    setShowCardModal(true);
                }
            } catch {
                setShowCardModal(true);
            }
        })();
    }, []);

    const closeCardModal = () => {
        setShowCardModal(false);
        if (_route?.params?.payAsYouGo) (navigation as any).goBack();
    };

    const handleAddCard = () => {
        setShowCardModal(false);
        (navigation as any).navigate(routes.addPaymentMethod, { from: 'VenterAddFunds' });
    };

    const handleWebViewNavigationStateChange = async (urlData: any) => {
        const { url: navUrl } = urlData;
        if (navUrl === 'https://api.ventally.co/api/v1/billing/success') {
            setUrl('');
            toastSuccess({ text: 'Payment under review — will appear in your wallet when approved', theme });
            navigation?.goBack();
        }
    };

    const watchAd = useCallback(async () => {
        if (!ad || !adLoaded || watching || allDone) return;
        setWatching(true);
        return new Promise<void>(resolve => {
            let earned = false;
            const unsubEarned = ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => { earned = true; });
            const unsubClosed = ad.addAdEventListener(AdEventType.CLOSED, () => {
                unsubEarned(); unsubClosed();
                setWatching(false);
                if (earned) {
                    const next = adsWatched + 1;
                    setAdsWatched(next);
                    saveProgress(next, selectedReward);
                    trackFunnel('ad_complete', { rewardType: selectedReward });
                    if (next >= AD_COUNT) {
                        if (selectedReward) {
                            // Reward was chosen on Home: apply it and open matching straight away (exactly once)
                            if (!autoClaimStarted.current) { autoClaimStarted.current = true; setTimeout(() => claimRewardRef.current?.(selectedReward), 500); }
                        } else {
                            setShowRewardChoice(true);
                        }
                    }
                } else {
                    toastError({ text: 'Please watch the full ad to earn credit.' });
                }
                reload();
                resolve();
            });
            ad.show();
        });
    }, [ad, adLoaded, watching, allDone, adsWatched, reload, selectedReward]);

    const claimRewardRef = React.useRef<((t: RewardType) => Promise<void>) | null>(null);
    const claimReward = async (type: RewardType) => {
        setClaiming(true);
        try {
            await apiInstance.post('ads/claim-reward', { rewardType: type });
            trackFunnel('matching_start', { rewardType: type });
            await markClaimedToday();
            await saveProgress(AD_COUNT);
            setClaimedToday(true);
            setRewardClaimed(true);
            setShowRewardChoice(false);
            toastSuccess({
                text: type === 'voice'
                    ? '10 free voice minutes added to your Wallet!'
                    : '20 free outgoing texts added to your Wallet!',
            });
            // Send the call/chat request straight away with the reward just earned
            setTimeout(async () => {
                try {
                    const walletRes: any = await getBalance();
                    const fresh = walletRes?.data?.balance ?? walletRes?.balance ?? {};
                    dispatch(setSessionType(type === 'voice' ? 'call' : 'chat'));
                    (navigation as any).replace(routes.chatStack, {
                        screen: routes.findingListener,
                        params: {
                            paymentMode: (fresh?.ad_minutes ?? 0) > 0 ? 'ad' : 'payg',
                            walletBalance: fresh,
                            subscription: null,
                        },
                    });
                } catch (_e) {
                    try {
                        (navigation as any).navigate(routes.venterHomeTab, { screen: routes.venterHome });
                    } catch (_e2) {
                        (navigation as any).goBack();
                    }
                }
            }, 1000);
        } catch (e: any) {
            const msg = String(e?.response?.data?.message || e?.response?.data?.error || e?.message || '');
            if (e?.response?.status === 409 || /already|once|daily|limit|tomorrow/i.test(msg)) {
                await markClaimedToday();
                await saveProgress(AD_COUNT);
                setClaimedToday(true);
                setShowRewardChoice(false);
                toastError({ text: 'You have already claimed today\'s reward. Come back tomorrow!' });
            } else {
                // Keep the saved ad progress and let the user try again (ads are not lost)
                autoClaimStarted.current = false;
                setShowRewardChoice(true);
                toastError({ text: 'Could not add your reward. Please try again.' });
            }
        } finally {
            setClaiming(false);
        }
    };
    claimRewardRef.current = claimReward;

    const s = StyleSheet.create({
        card: {
            backgroundColor: 'rgba(255,255,255,0.05)',
            borderRadius: hp(2),
            padding: hp(2.5),
            marginBottom: hp(2.5),
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.1)',
        },
        cardTitle: {
            fontFamily: fontFamilies.bold,
            fontSize: hp(2),
            color: theme.white,
            marginBottom: hp(0.6),
        },
        cardSubtitle: {
            fontFamily: fontFamilies.normal,
            fontSize: hp(1.65),
            color: 'rgba(255,255,255,0.6)',
            marginBottom: hp(2),
        },
        greenBtn: {
            backgroundColor: '#4ade80',
            borderRadius: hp(999),
            paddingVertical: hp(1.9),
            alignItems: 'center',
        },
        greenBtnText: {
            fontFamily: fontFamilies.bold,
            fontSize: hp(1.85),
            color: '#0a0a0a',
        },
        outlineBtn: {
            borderWidth: 1.5,
            borderColor: 'rgba(255,255,255,0.35)',
            borderRadius: hp(999),
            paddingVertical: hp(1.9),
            alignItems: 'center',
        },
        outlineBtnText: {
            fontFamily: fontFamilies.semiBold,
            fontSize: hp(1.85),
            color: theme.white,
        },
        rateRow: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            paddingVertical: hp(1.4),
            borderBottomWidth: 1,
            borderBottomColor: 'rgba(255,255,255,0.08)',
        },
        rateLastRow: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            paddingVertical: hp(1.4),
        },
        rateLabel: { fontFamily: fontFamilies.normal, fontSize: hp(1.7), color: theme.white },
        rateValue: { fontFamily: fontFamilies.semiBold, fontSize: hp(1.7), color: theme.white },
        membershipPrice: {
            fontFamily: fontFamilies.bold,
            fontSize: hp(4),
            color: theme.white,
            marginBottom: hp(0.3),
        },
        membershipIntro: {
            fontFamily: fontFamilies.normal,
            fontSize: hp(1.5),
            color: 'rgba(255,255,255,0.5)',
            marginBottom: hp(1.5),
        },
        membershipPerk: {
            fontFamily: fontFamilies.normal,
            fontSize: hp(1.65),
            color: 'rgba(255,255,255,0.75)',
            marginBottom: hp(0.6),
        },
        modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
        modalSheet: {
            overflow: 'hidden',
            borderWidth: 1,
            borderBottomWidth: 0,
            borderColor: 'rgba(255,255,255,0.15)',
            borderTopLeftRadius: hp(3),
            borderTopRightRadius: hp(3),
            padding: hp(3),
            paddingBottom: hp(5),
        },
        modalTitle: {
            fontFamily: fontFamilies.bold,
            fontSize: hp(2.2),
            color: theme.white,
            marginBottom: hp(1),
            textAlign: 'center',
        },
        modalSubtitle: {
            fontFamily: fontFamilies.normal,
            fontSize: hp(1.65),
            color: 'rgba(255,255,255,0.65)',
            textAlign: 'center',
            marginBottom: hp(3),
        },
        modalBtn: {
            backgroundColor: '#4ade80',
            borderRadius: hp(999),
            paddingVertical: hp(1.9),
            alignItems: 'center',
            marginBottom: hp(1.5),
        },
        modalBtnText: { fontFamily: fontFamilies.bold, fontSize: hp(1.85), color: '#0a0a0a' },
        modalCancelText: {
            fontFamily: fontFamilies.normal,
            fontSize: hp(1.65),
            color: 'rgba(255,255,255,0.6)',
            textAlign: 'center',
        },
        // Ads view styles
        adsCard: {
            backgroundColor: 'rgba(255,255,255,0.05)',
            borderRadius: hp(2),
            padding: hp(2.2),
            borderWidth: 0.5,
            borderColor: 'rgba(255,255,255,0.1)',
            marginBottom: hp(2.5),
        },
        adsSectionTitle: {
            fontFamily: fontFamilies.semiBold,
            fontSize: hp(1.7),
            color: theme.white,
            marginBottom: hp(1.5),
        },
        adsLabel: { fontFamily: fontFamilies.normal, fontSize: hp(1.6), color: 'rgba(255,255,255,0.65)' },
        progressRow: { flexDirection: 'row', gap: wp(2), marginBottom: hp(1.5) },
        progressBar: {
            flex: 1, height: hp(1.2),
            backgroundColor: 'rgba(255,255,255,0.08)',
            borderRadius: hp(1), overflow: 'hidden',
        },
        progressFill: { height: '100%', borderRadius: hp(1), backgroundColor: '#a855f7' },
        adsBtn: { paddingVertical: hp(1.8), borderRadius: hp(1.8), alignItems: 'center', justifyContent: 'center' },
        adsBtnPrimary: { backgroundColor: 'rgba(124,58,237,0.8)' },
        adsBtnDisabled: { backgroundColor: 'rgba(255,255,255,0.08)' },
        adsBtnText: { fontFamily: fontFamilies.semiBold, fontSize: hp(1.8), color: theme.white },
        rewardRow: { flexDirection: 'row', gap: wp(3), marginTop: hp(2) },
        rewardBtn: { flex: 1, paddingVertical: hp(2.5), borderRadius: hp(2), alignItems: 'center', borderWidth: 1.5 },
        rewardEmoji: { fontSize: hp(3.5), marginBottom: hp(1) },
        rewardLabel: { fontFamily: fontFamilies.bold, fontSize: hp(1.8), color: theme.white, textAlign: 'center' },
        rewardSub: { fontFamily: fontFamilies.normal, fontSize: hp(1.4), color: 'rgba(255,255,255,0.5)', marginTop: hp(0.3) },
        howStep: { flexDirection: 'row', alignItems: 'flex-start', gap: wp(3), marginBottom: hp(1.5) },
        howDot: {
            width: hp(2.8), height: hp(2.8), borderRadius: hp(1.4),
            backgroundColor: 'rgba(124,58,237,0.2)',
            alignItems: 'center', justifyContent: 'center', marginTop: hp(0.2),
        },
        howDotText: { fontFamily: fontFamilies.bold, fontSize: hp(1.4), color: '#a78bfa' },
        howText: { flex: 1, fontFamily: fontFamilies.normal, fontSize: hp(1.6), color: 'rgba(255,255,255,0.6)', lineHeight: hp(2.3) },
        // Skip footer
        skipFooter: {
            marginTop: hp(1),
            padding: hp(2.5),
            borderRadius: hp(2),
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.08)',
            backgroundColor: 'rgba(255,255,255,0.03)',
        },
        skipLabel: {
            fontFamily: fontFamilies.normal,
            fontSize: hp(1.55),
            color: 'rgba(255,255,255,0.45)',
            textAlign: 'center',
            marginBottom: hp(1.5),
        },
        skipRow: { flexDirection: 'row', gap: wp(3) },
        skipBtn: {
            flex: 1,
            borderWidth: 1.5,
            borderColor: 'rgba(255,255,255,0.25)',
            borderRadius: hp(999),
            paddingVertical: hp(1.6),
            alignItems: 'center',
        },
        skipBtnText: { fontFamily: fontFamilies.semiBold, fontSize: hp(1.65), color: theme.white },
    });

    // WebView checkout
    if (url) {
        return (
            <HomeWrapper>
                <ScreenHeader title="Checkout" onBack={() => setUrl('')} />
                <WebView
                    source={{ uri: url }}
                    onNavigationStateChange={handleWebViewNavigationStateChange}
                    style={{ flex: 1 }}
                />
            </HomeWrapper>
        );
    }

    // ---------------------------------------------------------------------------
    // Inline ads view
    // ---------------------------------------------------------------------------
    if (showAdsView) {
        if (!adsLoaded) {
            return (
                <HomeWrapper>
                    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                        <ActivityIndicator color="#a855f7" />
                    </View>
                </HomeWrapper>
            );
        }

        const isAdReady = adLoaded && !adError;
        const btnDisabled = !isAdReady || watching || allDone;

        return (
            <HomeWrapper>
                <ScreenHeader title="Free session" onBack={() => (navigation as any).goBack()} />
                <ScrollView
                    contentContainerStyle={{ paddingHorizontal: wp(5), paddingBottom: hp(5) }}
                    showsVerticalScrollIndicator={false}
                >
                    {/* Progress */}
                    <View style={s.adsCard}>
                        <Text style={[s.adsSectionTitle, { marginBottom: hp(0.5) }]}>
                            {selectedReward === 'voice' ? '10-minute call' : selectedReward === 'chat' ? '20 outgoing texts' : 'Your free session'}
                        </Text>
                        <Text style={[s.adsLabel, { marginBottom: hp(1) }]}>{adsWatched} of {AD_COUNT} ads complete</Text>
                        <View style={s.progressRow}>
                            {Array.from({ length: AD_COUNT }).map((_, i) => (
                                <View key={i} style={s.progressBar}>
                                    <View style={[s.progressFill, { width: i < adsWatched ? '100%' : '0%' }]} />
                                </View>
                            ))}
                        </View>
                        <Text style={s.adsLabel}>
                            {adsWatched === 0 && 'Watch 3 ads to earn your free session reward.'}
                            {adsWatched === 1 && '1 of 3 ads complete. Watch next ad to continue.'}
                            {adsWatched === 2 && '2 of 3 ads complete. One more to go.'}
                            {adsWatched >= 3 && !rewardClaimed && !claimedToday && (selectedReward ? '🎉 All 3 watched. Finding you a listener…' : '🎉 All 3 watched — choose your reward below!')}
                            {claimedToday && !rewardClaimed && '✅ Today\'s reward is claimed. New ads unlock tomorrow.'}
                            {rewardClaimed && '✅ Reward added to your Wallet!'}
                        </Text>
                    </View>

                    {/* Ad launcher */}
                    {!allDone && !rewardClaimed && (
                        <View style={s.adsCard}>
                            <Text style={s.adsSectionTitle}>Ad {adsWatched + 1} of {AD_COUNT}</Text>
                            <Text style={[s.adsLabel, { marginBottom: hp(2) }]}>
                                {adError
                                    ? 'No ad available right now — please try again in a moment.'
                                    : !adLoaded
                                        ? 'Loading ad…'
                                        : 'Tap the button to watch a short ad. You must watch it to the end to earn credit.'}
                            </Text>
                            <TouchableOpacity
                                style={[s.adsBtn, btnDisabled ? s.adsBtnDisabled : s.adsBtnPrimary]}
                                onPress={watchAd}
                                activeOpacity={0.8}
                                disabled={btnDisabled}
                            >
                                {watching || (!adLoaded && !adError)
                                    ? <ActivityIndicator color={theme.white} />
                                    : <Text style={s.adsBtnText}>{adError ? 'Retry' : adsWatched === 0 ? 'Watch ad 1' : 'Watch next ad'}</Text>
                                }
                            </TouchableOpacity>
                        </View>
                    )}

                    {/* Reward choice */}
                    {showRewardChoice && !rewardClaimed && (
                        <View style={[s.adsCard, { alignItems: 'center' }]}>
                            <Text style={{ fontSize: hp(3.5), marginBottom: hp(1) }}>🎁</Text>
                            <Text style={[s.adsSectionTitle, { textAlign: 'center' }]}>Choose your reward</Text>
                            <Text style={[s.adsLabel, { textAlign: 'center', marginBottom: hp(0.5) }]}>
                                Pick the session type you want to use. Good for one session today.
                            </Text>
                            <View style={s.rewardRow}>
                                <TouchableOpacity
                                    style={[s.rewardBtn, { backgroundColor: 'rgba(124,58,237,0.15)', borderColor: 'rgba(167,139,250,0.4)' }]}
                                    onPress={() => claimReward('voice')}
                                    disabled={claiming}
                                    activeOpacity={0.8}
                                >
                                    <Text style={s.rewardEmoji}>📞</Text>
                                    <Text style={s.rewardLabel}>10-minute{'\n'}call</Text>
                                    <Text style={s.rewardSub}>Talk to a Guide</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[s.rewardBtn, { backgroundColor: 'rgba(59,130,246,0.1)', borderColor: 'rgba(147,197,253,0.3)' }]}
                                    onPress={() => claimReward('chat')}
                                    disabled={claiming}
                                    activeOpacity={0.8}
                                >
                                    <Text style={s.rewardEmoji}>💬</Text>
                                    <Text style={s.rewardLabel}>20 outgoing{'\n'}texts</Text>
                                    <Text style={s.rewardSub}>Text at your pace</Text>
                                </TouchableOpacity>
                            </View>
                            {claiming && <ActivityIndicator color="#a855f7" style={{ marginTop: hp(1.5) }} />}
                        </View>
                    )}

                    {/* Already claimed today */}
                    {claimedToday && !rewardClaimed && (
                        <View style={[s.adsCard, { alignItems: 'center' }]}>
                            <Text style={{ fontSize: hp(3.5), marginBottom: hp(1) }}>✅</Text>
                            <Text style={[s.adsSectionTitle, { textAlign: 'center' }]}>Come back tomorrow</Text>
                            <Text style={[s.adsLabel, { textAlign: 'center' }]}>You have claimed today's free reward. New ads unlock tomorrow.</Text>
                        </View>
                    )}

                    {/* Reward claimed */}
                    {rewardClaimed && (
                        <View style={[s.adsCard, { alignItems: 'center' }]}>
                            <Text style={{ fontSize: hp(3.5), marginBottom: hp(1) }}>✅</Text>
                            <Text style={[s.adsSectionTitle, { textAlign: 'center' }]}>Reward added!</Text>
                            <Text style={[s.adsLabel, { textAlign: 'center' }]}>Finding you a listener…</Text>
                        </View>
                    )}

                    {/* How it works */}
                    {!allDone && (
                        <View style={{ marginBottom: hp(1) }}>
                            <Text style={s.adsSectionTitle}>How it works</Text>
                            {[
                                'Tap "Watch Ad" — a short Google Ad will play fullscreen',
                                'Watch to the end to earn credit (skipping means no credit)',
                                'After the 3rd ad your reward is applied and we start finding you a listener',
                                'Come back tomorrow to earn again',
                            ].map((text, i) => (
                                <View key={i} style={s.howStep}>
                                    <View style={s.howDot}>
                                        <Text style={s.howDotText}>{i + 1}</Text>
                                    </View>
                                    <Text style={s.howText}>{text}</Text>
                                </View>
                            ))}
                        </View>
                    )}

                    {/* Rather skip the ads? footer */}
                    {!rewardClaimed && (
                        <View style={s.skipFooter}>
                            <Text style={s.skipLabel}>Rather skip the ads?</Text>
                            <View style={s.skipRow}>
                                <TouchableOpacity
                                    style={s.skipBtn}
                                    onPress={() => (navigation as any).navigate(routes.venterUpgradePlan)}
                                    activeOpacity={0.8}
                                >
                                    <Text style={s.skipBtnText}>Subscribe $25/mo</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={s.skipBtn}
                                    onPress={() => { setShowAdsView(false); handleStartSession(); }}
                                    activeOpacity={0.8}
                                >
                                    <Text style={s.skipBtnText}>Pay as you go</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    )}
                </ScrollView>
            </HomeWrapper>
        );
    }

    // ---------------------------------------------------------------------------
    // Cards view (default)
    // ---------------------------------------------------------------------------
    if (isRemovedMenu && !url) {
        return <HomeWrapper><View /></HomeWrapper>;
    }

    return (
        <HomeWrapper>
            <ScreenHeader title="Start a session" onBack={() => (navigation as any).goBack()} />
            <ScrollView
                contentContainerStyle={{ paddingHorizontal: wp(5), paddingBottom: hp(5), paddingTop: hp(1) }}
                showsVerticalScrollIndicator={false}
            >
                <View style={s.card}>
                    <Text style={s.cardTitle}>Try with ads</Text>
                    <Text style={s.cardSubtitle}>Watch 3 ads to unlock 5 minutes</Text>
                    <TouchableOpacity
                        style={s.greenBtn}
                        onPress={() => setShowAdsView(true)}
                        activeOpacity={0.85}
                    >
                        <Text style={s.greenBtnText}>Watch ads</Text>
                    </TouchableOpacity>
                </View>

                <View style={s.card}>
                    <Text style={s.cardTitle}>Pay as you go</Text>
                    <View style={{ marginBottom: hp(2) }}>
                        <View style={s.rateRow}>
                            <Text style={s.rateLabel}>Voice</Text>
                            <Text style={s.rateValue}>$0.69/min</Text>
                        </View>
                        <View style={s.rateLastRow}>
                            <Text style={s.rateLabel}>Chat</Text>
                            <Text style={s.rateValue}>$0.39/msg</Text>
                        </View>
                    </View>
                    <TouchableOpacity
                        style={s.outlineBtn}
                        onPress={handleStartSession}
                        disabled={loading}
                        activeOpacity={0.8}
                    >
                        {loading
                            ? <ActivityIndicator color={theme.white} />
                            : <Text style={s.outlineBtnText}>Start session</Text>
                        }
                    </TouchableOpacity>
                </View>

                <View style={s.card}>
                    <Text style={s.cardTitle}>Monthly membership</Text>
                    <Text style={s.membershipPrice}>$25/month</Text>
                    <Text style={s.membershipIntro}>Introductory rate</Text>
                    <Text style={s.membershipPerk}>60 ad-free minutes</Text>
                    <Text style={[s.membershipPerk, { marginBottom: hp(2) }]}>Unused minutes roll over</Text>
                    <TouchableOpacity
                        style={s.outlineBtn}
                        onPress={() => (navigation as any).navigate(routes.choosePlan)}
                        activeOpacity={0.8}
                    >
                        <Text style={s.outlineBtnText}>Subscribe</Text>
                    </TouchableOpacity>
                </View>
            </ScrollView>

            <Modal
                visible={showCardModal}
                transparent
                animationType="slide"
                onRequestClose={closeCardModal}
            >
                <View style={s.modalOverlay}>
                    <LinearGradient colors={['rgba(78,88,96,0.98)', 'rgba(30,44,54,0.98)']} style={s.modalSheet}>
                        <Text style={s.modalTitle}>Add a payment method</Text>
                        <Text style={s.modalSubtitle}>
                            Save a card to start pay-as-you-go sessions.{'\n'}
                            You'll only be charged for the time you use.
                        </Text>
                        <TouchableOpacity style={s.modalBtn} onPress={handleAddCard} activeOpacity={0.85}>
                            <Text style={s.modalBtnText}>Add card</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={closeCardModal}>
                            <Text style={s.modalCancelText}>Not now</Text>
                        </TouchableOpacity>
                    </LinearGradient>
                </View>
            </Modal>
        </HomeWrapper>
    );
};

export default VenterAddFunds;
