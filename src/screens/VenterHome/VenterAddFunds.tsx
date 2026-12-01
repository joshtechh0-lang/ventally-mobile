import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ActivityIndicator,
    TouchableOpacity,
    ScrollView,
    Modal,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { hp, wp } from '../../utils/size';
import { fontFamilies } from '../../utils/fontFamilies';
import { useTheme } from '../../theme';
import HomeWrapper from '../../wrapper/HomeWrapper';
import { routes } from '../../navigation/routes';
import apiInstance from '../../api/apiInstance';
import { ScreenHeader } from '../../components';
import { WebView } from 'react-native-webview';
import { toastSuccess } from '../../utils/toast';

const VenterAddFunds = () => {
    const { theme } = useTheme();
    const navigation = useNavigation();

    const [loading, setLoading] = useState(false);
    const [url, setUrl] = useState('');
    const [showCardModal, setShowCardModal] = useState(false);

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
        rateLabel: {
            fontFamily: fontFamilies.normal,
            fontSize: hp(1.7),
            color: theme.white,
        },
        rateValue: {
            fontFamily: fontFamilies.semiBold,
            fontSize: hp(1.7),
            color: theme.white,
        },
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
        modalOverlay: {
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.6)',
            justifyContent: 'flex-end',
        },
        modalSheet: {
            backgroundColor: '#1a1a2e',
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
            color: 'rgba(255,255,255,0.6)',
            textAlign: 'center',
            marginBottom: hp(3),
        },
        modalBtn: {
            backgroundColor: 'rgba(124,58,237,0.8)',
            borderRadius: hp(999),
            paddingVertical: hp(1.9),
            alignItems: 'center',
            marginBottom: hp(1.5),
        },
        modalBtnText: {
            fontFamily: fontFamilies.semiBold,
            fontSize: hp(1.85),
            color: theme.white,
        },
        modalCancelText: {
            fontFamily: fontFamilies.normal,
            fontSize: hp(1.65),
            color: 'rgba(255,255,255,0.4)',
            textAlign: 'center',
        },
    });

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
                        onPress={() => (navigation as any).navigate(routes.venterInternal, { screen: routes.venterWatchAds })}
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
                            <Text style={s.rateValue}>$0.39/min</Text>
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
                        onPress={() => (navigation as any).navigate(routes.venterUpgradePlan)}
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
                onRequestClose={() => setShowCardModal(false)}
            >
                <View style={s.modalOverlay}>
                    <View style={s.modalSheet}>
                        <Text style={s.modalTitle}>Add a payment method</Text>
                        <Text style={s.modalSubtitle}>
                            Save a card to start pay-as-you-go sessions.{'\n'}
                            You'll only be charged for the time you use.
                        </Text>
                        <TouchableOpacity style={s.modalBtn} onPress={handleAddCard} activeOpacity={0.85}>
                            <Text style={s.modalBtnText}>Add card</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => setShowCardModal(false)}>
                            <Text style={s.modalCancelText}>Not now</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </HomeWrapper>
    );
};

export default VenterAddFunds;
