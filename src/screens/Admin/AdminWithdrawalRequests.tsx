import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, Alert, Modal, TextInput } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { hp, wp } from '../../utils/size';
import { fontFamilies } from '../../utils/fontFamilies';
import { useTheme } from '../../theme';
import HomeWrapper from '../../wrapper/HomeWrapper';
import ScreenHeader from '../../components/shared/ScreenHeader';
import GlassView from '../../components/GlassWrapper';
import { Button } from '../../components';
import { Loader } from '../../components/Loader';
import apiInstance from '../../api/apiInstance';
import { toastError, toastSuccess } from '../../utils/toast';

type WithdrawalRequest = {
    id: string;
    listenerId: string;
    listenerEmail: string | null;
    amount: number;
    status: string;
    declineReason?: string | null;
    lastApprovalError?: string | null;
    requestedAt?: string | null;
    processedAt?: string | null;
};

const money = (n: number) => '$' + Number(n || 0).toFixed(2);
const when = (s?: string | null) => (s ? new Date(s).toLocaleString() : '');

const AdminWithdrawalRequests = () => {
    const { theme } = useTheme();
    const styles = getStyles(theme);
    const navigation = useNavigation();

    const [tab, setTab] = useState<'pending' | 'history'>('pending');
    const [requests, setRequests] = useState<WithdrawalRequest[]>([]);
    const [pendingTotal, setPendingTotal] = useState(0);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [declineTarget, setDeclineTarget] = useState<WithdrawalRequest | null>(null);
    const [declineReason, setDeclineReason] = useState('');

    const load = async (scope: 'pending' | 'history', isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        try {
            const res = await apiInstance.get('earnings/admin/withdrawals', { params: { scope, limit: 100 } });
            setRequests(res?.data?.requests || []);
            setPendingTotal(Number(res?.data?.pendingTotal || 0));
        } catch (e: any) {
            toastError({ text: e?.response?.data?.message || e?.message || 'Could not load withdrawal requests' });
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            load(tab);
            // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [tab])
    );

    const approve = (item: WithdrawalRequest) => {
        Alert.alert(
            'Approve withdrawal?',
            `Send ${money(item.amount)} to ${item.listenerEmail || 'this listener'} now? This pays out real money.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Approve and pay',
                    onPress: async () => {
                        setLoading(true);
                        try {
                            await apiInstance.post(`earnings/admin/withdrawals/${item.id}/approve`);
                            toastSuccess({ text: 'Approved. Payout sent.' });
                            await load(tab);
                        } catch (e: any) {
                            toastError({ text: e?.response?.data?.message || e?.message || 'Approval failed' });
                            await load(tab);
                        } finally {
                            setLoading(false);
                        }
                    },
                },
            ]
        );
    };

    const submitDecline = async () => {
        if (!declineTarget) return;
        const target = declineTarget;
        setDeclineTarget(null);
        setLoading(true);
        try {
            await apiInstance.post(`earnings/admin/withdrawals/${target.id}/decline`, { reason: declineReason.trim() });
            toastSuccess({ text: 'Declined. Money returned to the listener.' });
            setDeclineReason('');
            await load(tab);
        } catch (e: any) {
            toastError({ text: e?.response?.data?.message || e?.message || 'Decline failed' });
        } finally {
            setLoading(false);
        }
    };

    const renderItem = ({ item }: { item: WithdrawalRequest }) => (
        <GlassView bordered glassStyles={styles.card}>
            <View style={styles.rowBetween}>
                <Text style={styles.email} numberOfLines={1}>{item.listenerEmail || 'Unknown listener'}</Text>
                <Text style={styles.amount}>{money(item.amount)}</Text>
            </View>
            <Text style={styles.details}>Requested {when(item.requestedAt)}</Text>
            {item.status === 'pending' && item.lastApprovalError ? (
                <Text style={styles.warn}>Last payout attempt failed: {item.lastApprovalError}. Fund the Stripe balance, then approve again.</Text>
            ) : null}
            {item.status === 'pending' ? (
                <View style={styles.buttonRow}>
                    <Button title="Decline" onPress={() => { setDeclineReason(''); setDeclineTarget(item); }} glassStyles={styles.flex1} borderedGlassButton />
                    <Button title="Approve" onPress={() => approve(item)} glassStyles={styles.flex1} titleStyle={styles.approveText} />
                </View>
            ) : (
                <Text style={styles.details}>
                    {item.status === 'completed' ? 'Approved and paid ' : 'Declined '}{when(item.processedAt)}
                    {item.status === 'cancelled' && item.declineReason ? `: ${item.declineReason}` : ''}
                </Text>
            )}
        </GlassView>
    );

    return (
        <HomeWrapper>
            <ScreenHeader title="Withdrawal requests" onBackPress={() => navigation.goBack()} />
            <View style={styles.tabs}>
                {(['pending', 'history'] as const).map(k => (
                    <TouchableOpacity key={k} onPress={() => setTab(k)} style={[styles.tab, tab === k && styles.tabActive]}>
                        <Text style={styles.tabText}>{k === 'pending' ? 'Pending' : 'History'}</Text>
                    </TouchableOpacity>
                ))}
            </View>
            {tab === 'pending' && requests.length > 0 ? (
                <Text style={styles.summary}>{requests.length} waiting, {money(pendingTotal)} total</Text>
            ) : null}
            <FlatList
                data={requests}
                renderItem={renderItem}
                keyExtractor={(i) => i.id}
                contentContainerStyle={styles.list}
                showsVerticalScrollIndicator={false}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(tab, true)} tintColor={theme.white} />}
                ListEmptyComponent={!loading ? (
                    <View style={styles.empty}><Text style={styles.emptyText}>{tab === 'pending' ? 'No withdrawal requests waiting' : 'No past requests yet'}</Text></View>
                ) : null}
            />
            <Loader isVisible={loading} />

            <Modal visible={!!declineTarget} transparent animationType="fade" onRequestClose={() => setDeclineTarget(null)}>
                <View style={styles.modalBackdrop}>
                    <View style={styles.modalBox}>
                        <Text style={styles.modalTitle}>Decline {declineTarget ? money(declineTarget.amount) : ''}?</Text>
                        <Text style={styles.details}>The money goes back to the listener's balance. The reason is shown to them.</Text>
                        <TextInput
                            value={declineReason}
                            onChangeText={setDeclineReason}
                            placeholder="Reason (optional)"
                            placeholderTextColor="#888"
                            style={styles.input}
                            maxLength={200}
                        />
                        <View style={styles.buttonRow}>
                            <Button title="Cancel" onPress={() => setDeclineTarget(null)} glassStyles={styles.flex1} borderedGlassButton />
                            <Button title="Decline" onPress={submitDecline} glassStyles={styles.flex1} titleStyle={styles.approveText} />
                        </View>
                    </View>
                </View>
            </Modal>
        </HomeWrapper>
    );
};

const getStyles = (theme: any) => StyleSheet.create({
    list: { paddingHorizontal: wp(5), paddingBottom: hp(10), flexGrow: 1 },
    tabs: { flexDirection: 'row', gap: wp(3), paddingHorizontal: wp(5), marginBottom: hp(1.5) },
    tab: { paddingVertical: hp(1), paddingHorizontal: wp(5), borderRadius: 999, backgroundColor: theme.white10 },
    tabActive: { backgroundColor: theme.white + '33' },
    tabText: { fontFamily: fontFamilies.medium, fontSize: hp(1.6), color: theme.white },
    summary: { fontFamily: fontFamilies.medium, fontSize: hp(1.6), color: theme.white + 'cc', paddingHorizontal: wp(5), marginBottom: hp(1) },
    card: { padding: wp(4), borderRadius: hp(2.5), marginBottom: hp(2), backgroundColor: theme.black + '10', gap: hp(1) },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: wp(3) },
    email: { flex: 1, fontFamily: fontFamilies.medium, fontSize: hp(1.8), color: theme.white },
    amount: { fontFamily: fontFamilies.medium, fontSize: hp(2.2), color: theme.white },
    details: { fontFamily: fontFamilies.normal, fontSize: hp(1.4), color: theme.white + 'cc' },
    warn: { fontFamily: fontFamilies.normal, fontSize: hp(1.4), color: '#ffb74d' },
    buttonRow: { flexDirection: 'row', gap: wp(3), marginTop: hp(0.5) },
    flex1: { flex: 1 },
    approveText: { fontFamily: fontFamilies.medium, fontSize: hp(1.6), color: theme.white },
    empty: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: hp(20) },
    emptyText: { fontFamily: fontFamilies.medium, fontSize: hp(1.8), color: theme.white60 },
    modalBackdrop: { flex: 1, backgroundColor: '#000a', justifyContent: 'center', padding: wp(6) },
    modalBox: { backgroundColor: '#1e1e24', borderRadius: hp(2.5), padding: wp(5), gap: hp(1.5) },
    modalTitle: { fontFamily: fontFamilies.medium, fontSize: hp(2), color: '#fff' },
    input: { borderWidth: 1, borderColor: '#555', borderRadius: hp(1.5), padding: wp(3), color: '#fff', fontFamily: fontFamilies.normal, fontSize: hp(1.7) },
});

export default AdminWithdrawalRequests;
