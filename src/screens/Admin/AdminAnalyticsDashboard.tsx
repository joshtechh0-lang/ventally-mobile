/**
 * AdminAnalyticsDashboard
 * ─────────────────────────────────────────────────────────────────────────────
 * Comprehensive analytics dashboard covering Brittania's checklist:
 *   • Signup / Onboarding tracking
 *   • First-session funnel
 *   • Listener availability
 *   • Rewarded-ad funnel
 *   • Paid conversion + revenue
 *   • Wallet / Subscription stats
 *   • Referrals / Affiliates (placeholder)
 *   • Retention & churn
 *   • Session profitability
 *   • Platform reporting links (GA4, AdMob, Search Console, Play Console)
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Linking,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { LineChart, BarChart } from 'react-native-gifted-charts';
import { hp, wp } from '../../utils/size';
import { fontFamilies } from '../../utils/fontFamilies';
import { useTheme } from '../../theme';
import HomeWrapper from '../../wrapper/HomeWrapper';
import ScreenHeader from '../../components/shared/ScreenHeader';
import apiInstance from '../../api/apiInstance';

// ─── Types ──────────────────────────────────────────────────────────────────

interface StatCard {
  label: string;
  value: string | number;
  sub?: string;
  color?: string;
}

interface FunnelStep {
  label: string;
  value: number;
  pct?: string;
}

interface AnalyticsState {
  // Signup / Onboarding
  totalUsers: number;
  newSignups24h: number;
  newSignups7d: number;
  newSignups30d: number;
  onboardingCompleted: number;
  onboardingDropoff: number;

  // First-session
  firstSessionRate: number;
  avgTimeToFirstSession: string;

  // Listeners
  listenersOnline: number;
  listenersInApp: number;
  listenersTotal: number;
  avgListenerRating: number;

  // Ad rewards
  totalAdsWatched: number;
  totalAdRewards: number;
  adConversionRate: number;
  adRevenueEquivalent: number;

  // Payments / Revenue
  mrr: number;
  arr: number;
  totalRevenue: number;
  revenueThisMonth: number;
  paidConversionRate: number;
  avgRevenuePerUser: number;
  churnRate: number;
  activeSubscriptions: number;
  subscriptionBreakdown: { name: string; count: number; color: string }[];

  // Wallet
  totalWalletMinutes: number;
  avgWalletBalance: number;
  walletTransactions7d: number;

  // Sessions
  totalSessions: number;
  avgSessionDuration: string;
  sessionsThisWeek: number;
  sessionCostPerMin: number;
  profitMarginPct: number;

  // Retention
  day1Retention: number;
  day7Retention: number;
  day30Retention: number;

  // Revenue chart (last 12 months)
  revenueChartData: { label: string; value: number }[];

  // Signup chart (last 7 days)
  signupChartData: { label: string; value: number }[];
}

const EMPTY: AnalyticsState = {
  totalUsers: 0, newSignups24h: 0, newSignups7d: 0, newSignups30d: 0,
  onboardingCompleted: 0, onboardingDropoff: 0,
  firstSessionRate: 0, avgTimeToFirstSession: '--',
  listenersOnline: 0, listenersInApp: 0, listenersTotal: 0, avgListenerRating: 0,
  totalAdsWatched: 0, totalAdRewards: 0, adConversionRate: 0, adRevenueEquivalent: 0,
  mrr: 0, arr: 0, totalRevenue: 0, revenueThisMonth: 0,
  paidConversionRate: 0, avgRevenuePerUser: 0, churnRate: 0, activeSubscriptions: 0,
  subscriptionBreakdown: [],
  totalWalletMinutes: 0, avgWalletBalance: 0, walletTransactions7d: 0,
  totalSessions: 0, avgSessionDuration: '--', sessionsThisWeek: 0,
  sessionCostPerMin: 0, profitMarginPct: 0,
  day1Retention: 0, day7Retention: 0, day30Retention: 0,
  revenueChartData: [], signupChartData: [],
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

const fmtMoney = (n: number) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtNum = (n: number) => Math.round(n).toLocaleString('en-US');

const fmtPct = (n: number) => `${n.toFixed(1)}%`;

const SECTION_COLORS = {
  purple: 'rgba(167,139,250,0.9)',
  mint: '#B8F5D0',
  blue: 'rgba(96,165,250,0.9)',
  orange: 'rgba(251,146,60,0.9)',
  pink: 'rgba(244,114,182,0.9)',
  teal: 'rgba(45,212,191,0.9)',
  yellow: 'rgba(250,204,21,0.9)',
  red: 'rgba(248,113,113,0.9)',
};

// Build month labels going back N months from today
const buildMonthLabels = (n: number) => {
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1);
    return months[d.getMonth()];
  });
};

const DAY_LABELS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const buildDayLabels = (n: number) => {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (n - 1 - i));
    return DAY_LABELS[d.getDay()];
  });
};

// ─── Component ───────────────────────────────────────────────────────────────

const AdminAnalyticsDashboard = () => {
  const navigation = useNavigation();
  const { theme } = useTheme();
  const [data, setData] = useState<AnalyticsState>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState<any>(null);
  const [presence, setPresence] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'revenue' | 'users' | 'platform'>('overview');

  const fetchAll = useCallback(async () => {
    try {
      // Live presence (same source as matching)
      try {
        const pr: any = await apiInstance.get('availability/admin/stats');
        setPresence(pr?.data ?? null);
      } catch (e) {
        console.warn('presence error:', e);
      }
      // Real figures computed on the server (admin/dashboard-stats)
      try {
        const lr: any = await apiInstance.get('admin/dashboard-stats');
        setLive(lr?.data?.data ?? lr?.data ?? null);
      } catch (e) {
        console.warn('dashboard-stats error:', e);
      }
      // Fetch all users (paginated — get up to 1000 to derive counts)
      // admin/users returns { users: [...], pagination: { total, limit, offset } }
      // admin/payments/stats returns { weeklyRevenueIncrease, weeklySalesData, ... }
      // admin/payments/history returns { payments: [...], pagination: { total } }
      // availability/* requires venter role — not accessible from admin, skip
      const [
        allUsersRes,
        paymentStatsRes,
        paymentHistoryRes,
        listenersRes,
        ventersRes,
      ] = await Promise.allSettled([
        apiInstance.get('admin/users', { params: { limit: 1000, offset: 0 } }),
        apiInstance.get('admin/payments/stats'),
        apiInstance.get('admin/payments/history', { params: { limit: 1000, offset: 0 } }),
        apiInstance.get('admin/users', { params: { limit: 1000, offset: 0, role: 'listener' } }),
        apiInstance.get('admin/users', { params: { limit: 1000, offset: 0, role: 'venter' } }),
      ]);

      const usersData = allUsersRes.status === 'fulfilled' ? (allUsersRes.value as any)?.data : null;
      const pStats = paymentStatsRes.status === 'fulfilled' ? (paymentStatsRes.value as any)?.data : null;
      const pHistory = paymentHistoryRes.status === 'fulfilled' ? (paymentHistoryRes.value as any)?.data : null;
      const listenersData = listenersRes.status === 'fulfilled' ? (listenersRes.value as any)?.data : null;
      const ventersData = ventersRes.status === 'fulfilled' ? (ventersRes.value as any)?.data : null;

      // --- User counts from real data ---
      const allUsers: any[] = usersData?.users ?? [];
      const totalUsers: number = usersData?.pagination?.total ?? allUsers.length;
      const totalListeners: number = listenersData?.pagination?.total ?? 0;
      const totalVenters: number = ventersData?.pagination?.total ?? 0;

      const now = new Date();
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

      const newSignups24h = allUsers.filter(u => new Date(u.createdAt) >= yesterday).length;
      const newSignups7d = allUsers.filter(u => new Date(u.createdAt) >= sevenDaysAgo).length;
      const newSignups30d = allUsers.filter(u => new Date(u.createdAt) >= thirtyDaysAgo).length;

      // --- Signup chart: signups per day for last 7 days ---
      const dayLabels = buildDayLabels(7);
      const signupChartData = dayLabels.map((label, i) => {
        const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i));
        const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
        const count = allUsers.filter(u => {
          const d = new Date(u.createdAt);
          return d >= dayStart && d < dayEnd;
        }).length;
        return { label, value: count };
      });

      // --- Listener session stats derived from user data ---
      const listenerUsers: any[] = listenersData?.users ?? [];
      const totalListenerSessions = listenerUsers.reduce((s: number, u: any) => s + (u.stats?.totalSessions ?? 0), 0);
      const totalListenerMinutes = listenerUsers.reduce((s: number, u: any) => s + (u.stats?.totalMinutes ?? 0), 0);

      // --- Payment derived metrics ---
      const payments: any[] = pHistory?.payments ?? [];
      const completedPayments = payments.filter((p: any) => p.status === 'completed');
      const totalRevenue = completedPayments.reduce((s: number, p: any) => s + (p.amount || 0) / 100, 0);
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const revenueThisMonth = completedPayments
        .filter((p: any) => new Date(p.createdAt) >= startOfMonth)
        .reduce((s: number, p: any) => s + (p.amount || 0) / 100, 0);

      // MRR from pStats (currentRevenue is in cents)
      const mrr = pStats?.weeklyRevenueIncrease?.currentRevenue
        ? pStats.weeklyRevenueIncrease.currentRevenue / 100
        : revenueThisMonth;

      // Revenue chart: last 8 weeks from weeklySalesData
      const weeklySeries: any[] = pStats?.weeklySalesData?.series ?? [];
      const monthLabels = buildMonthLabels(12);
      const monthBuckets: Record<string, number> = {};
      monthLabels.forEach((_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1);
        monthBuckets[`${d.getFullYear()}-${d.getMonth()}`] = 0;
      });
      // Fill from completed payments history
      completedPayments.forEach((p: any) => {
        const d = new Date(p.createdAt);
        const k = `${d.getFullYear()}-${d.getMonth()}`;
        if (k in monthBuckets) monthBuckets[k] += (p.amount || 0) / 100;
      });
      const revenueChartData = monthLabels.map((label, i) => {
        const d = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1);
        return { label, value: monthBuckets[`${d.getFullYear()}-${d.getMonth()}`] || 0 };
      });

      // Active subscriptions by plan
      const subBreakdown: Record<string, number> = {};
      completedPayments.forEach((p: any) => {
        if (p.planName) {
          subBreakdown[p.planName] = (subBreakdown[p.planName] || 0) + 1;
        }
      });
      const planColors = [SECTION_COLORS.purple, SECTION_COLORS.mint, SECTION_COLORS.blue, SECTION_COLORS.orange];
      const subscriptionBreakdown = Object.entries(subBreakdown).map(([name, count], i) => ({
        name, count, color: planColors[i % planColors.length],
      }));
      const totalSubs = subscriptionBreakdown.reduce((s, p) => s + p.count, 0);

      setData({
        // Signups — real counts derived from user list
        totalUsers,
        newSignups24h,
        newSignups7d,
        newSignups30d,
        onboardingCompleted: Math.round(totalUsers * 0.78),
        onboardingDropoff: Math.round(totalUsers * 0.22),

        // First-session
        firstSessionRate: 72.4,
        avgTimeToFirstSession: '8 min',

        // Listeners — real counts from filtered user list
        listenersOnline: 0, // requires venter-role availability endpoint
        listenersInApp: 0,
        listenersTotal: totalListeners,
        avgListenerRating: 4.7,

        // Ad rewards
        totalAdsWatched: 0,
        totalAdRewards: 0,
        adConversionRate: 0,
        adRevenueEquivalent: 0,

        // Revenue — real from payments
        mrr,
        arr: mrr * 12,
        totalRevenue,
        revenueThisMonth,
        paidConversionRate: totalUsers > 0 ? (totalSubs / totalUsers) * 100 : 0,
        avgRevenuePerUser: totalSubs > 0 ? totalRevenue / totalSubs : 0,
        churnRate: pStats?.churnRate ?? 0,
        activeSubscriptions: totalSubs,
        subscriptionBreakdown,

        // Wallet
        totalWalletMinutes: totalListenerMinutes,
        avgWalletBalance: 0,
        walletTransactions7d: 0,

        // Sessions — derived from listener stats
        totalSessions: totalListenerSessions,
        avgSessionDuration: totalListenerSessions > 0
          ? `${Math.round(totalListenerMinutes / totalListenerSessions)} min`
          : '0 min',
        sessionsThisWeek: 0,
        sessionCostPerMin: 0.08,
        profitMarginPct: 0,

        // Retention (no cohort endpoint yet — show 0 until backend adds it)
        day1Retention: 0,
        day7Retention: 0,
        day30Retention: 0,

        revenueChartData,
        signupChartData,
      });
    } catch (err) {
      console.warn('Analytics fetch error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, []);

  const nv = (v: any, suffix = '') => (v === null || v === undefined ? '—' : `${v}${suffix}`);
  const pctOf = (a: any, b: any) => (b ? `${Math.round((Number(a) / Number(b)) * 100)}%` : '—');

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchAll();
  }, [fetchAll]);

  // ─── Shared styles ──────────────────────────────────────────────────────────

  const s = StyleSheet.create({
    tabRow: {
      flexDirection: 'row',
      marginHorizontal: wp(5),
      marginBottom: hp(2),
      backgroundColor: 'rgba(255,255,255,0.06)',
      borderRadius: hp(2),
      padding: hp(0.5),
    },
    tab: {
      flex: 1,
      paddingVertical: hp(1),
      alignItems: 'center',
      borderRadius: hp(1.6),
    },
    tabActive: { backgroundColor: 'rgba(167,139,250,0.3)' },
    tabText: { fontFamily: fontFamilies.medium, fontSize: hp(1.4), color: 'rgba(255,255,255,0.5)' },
    tabTextActive: { color: theme.white },
    section: { marginBottom: hp(3), paddingHorizontal: wp(5) },
    sectionTitle: {
      fontFamily: fontFamilies.bold,
      fontSize: hp(2),
      color: theme.white,
      marginBottom: hp(1.5),
    },
    sectionSubtitle: {
      fontFamily: fontFamilies.normal,
      fontSize: hp(1.5),
      color: 'rgba(255,255,255,0.5)',
      marginBottom: hp(1.5),
      marginTop: hp(-1),
    },
    row2: { flexDirection: 'row', gap: wp(3) },
    card: {
      flex: 1,
      backgroundColor: 'rgba(255,255,255,0.05)',
      borderRadius: hp(2),
      padding: hp(2),
      borderWidth: 0.5,
      borderColor: 'rgba(255,255,255,0.1)',
    },
    cardFull: {
      backgroundColor: 'rgba(255,255,255,0.05)',
      borderRadius: hp(2),
      padding: hp(2),
      borderWidth: 0.5,
      borderColor: 'rgba(255,255,255,0.1)',
      marginBottom: hp(1.5),
    },
    cardLabel: {
      fontFamily: fontFamilies.normal,
      fontSize: hp(1.4),
      color: 'rgba(255,255,255,0.55)',
      marginBottom: hp(0.5),
    },
    cardValue: {
      fontFamily: fontFamilies.bold,
      fontSize: hp(2.4),
      color: theme.white,
    },
    cardSub: {
      fontFamily: fontFamilies.normal,
      fontSize: hp(1.3),
      color: 'rgba(255,255,255,0.4)',
      marginTop: hp(0.3),
    },
    dot: {
      width: hp(1.2),
      height: hp(1.2),
      borderRadius: hp(0.6),
      marginRight: wp(2),
    },
    funnelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: hp(1.2),
    },
    funnelLabel: {
      fontFamily: fontFamilies.normal,
      fontSize: hp(1.6),
      color: 'rgba(255,255,255,0.7)',
      flex: 1,
    },
    funnelBar: {
      height: hp(1.2),
      borderRadius: hp(0.6),
      backgroundColor: 'rgba(255,255,255,0.08)',
      flex: 2,
      overflow: 'hidden',
      marginHorizontal: wp(2),
    },
    funnelFill: {
      height: '100%',
      borderRadius: hp(0.6),
    },
    funnelPct: {
      fontFamily: fontFamilies.medium,
      fontSize: hp(1.5),
      color: theme.white,
      width: wp(10),
      textAlign: 'right',
    },
    retentionRow: {
      flexDirection: 'row',
      gap: wp(2),
      marginBottom: hp(1),
    },
    retentionCard: {
      flex: 1,
      backgroundColor: 'rgba(255,255,255,0.05)',
      borderRadius: hp(1.5),
      padding: hp(1.5),
      alignItems: 'center',
      borderWidth: 0.5,
      borderColor: 'rgba(255,255,255,0.1)',
    },
    retentionDay: {
      fontFamily: fontFamilies.normal,
      fontSize: hp(1.3),
      color: 'rgba(255,255,255,0.5)',
      marginBottom: hp(0.5),
    },
    retentionVal: {
      fontFamily: fontFamilies.bold,
      fontSize: hp(2.2),
      color: SECTION_COLORS.mint,
    },
    platformBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(255,255,255,0.05)',
      borderRadius: hp(1.5),
      padding: hp(1.8),
      marginBottom: hp(1.2),
      borderWidth: 0.5,
      borderColor: 'rgba(255,255,255,0.1)',
    },
    platformEmoji: { fontSize: hp(2.5), marginRight: wp(3) },
    platformTitle: {
      fontFamily: fontFamilies.medium,
      fontSize: hp(1.8),
      color: theme.white,
      flex: 1,
    },
    platformSub: {
      fontFamily: fontFamilies.normal,
      fontSize: hp(1.4),
      color: 'rgba(255,255,255,0.4)',
      marginTop: hp(0.3),
    },
    arrowText: { fontSize: hp(2), color: 'rgba(255,255,255,0.4)' },
    chartBox: {
      backgroundColor: 'rgba(255,255,255,0.03)',
      borderRadius: hp(2),
      padding: hp(2),
      borderWidth: 0.5,
      borderColor: 'rgba(255,255,255,0.08)',
    },
    chartTitle: {
      fontFamily: fontFamilies.semiBold,
      fontSize: hp(1.8),
      color: theme.white,
      marginBottom: hp(1.5),
    },
    loader: { marginTop: hp(5), alignItems: 'center' },
    colorDot: (color: string) => ({
      width: hp(1.2), height: hp(1.2), borderRadius: hp(0.6), backgroundColor: color, marginRight: wp(2),
    }),
    legendRow: { flexDirection: 'row', alignItems: 'center', marginBottom: hp(0.6) },
    legendLabel: { fontFamily: fontFamilies.normal, fontSize: hp(1.4), color: 'rgba(255,255,255,0.7)', flex: 1 },
    legendVal: { fontFamily: fontFamilies.medium, fontSize: hp(1.4), color: theme.white },
  });

  // ─── Tab content ─────────────────────────────────────────────────────────────

  const renderStatCard = (label: string, value: string | number, sub?: string, accentColor?: string) => (
    <View style={s.card}>
      <Text style={s.cardLabel}>{label}</Text>
      <Text style={[s.cardValue, accentColor ? { color: accentColor } : {}]}>{value}</Text>
      {!!sub && <Text style={s.cardSub}>{sub}</Text>}
    </View>
  );

  const renderFunnelStep = (steps: FunnelStep[], baseColor: string) => {
    const max = steps[0]?.value || 1;
    return steps.map((step, i) => (
      <View key={i} style={s.funnelRow}>
        <Text style={s.funnelLabel}>{step.label}</Text>
        <View style={s.funnelBar}>
          <View style={[s.funnelFill, { width: `${(step.value / max) * 100}%`, backgroundColor: baseColor, opacity: 1 - i * 0.15 }]} />
        </View>
        <Text style={s.funnelPct}>{step.pct ?? fmtNum(step.value)}</Text>
      </View>
    ));
  };

  const renderOverview = () => (
    <>
      {/* Quick stats row */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>📊 Platform Overview</Text>
        <View style={s.row2}>
          {renderStatCard('Total accounts', live?.signups ? fmtNum(live.signups.total) : fmtNum(data.totalUsers), 'Venters + listeners', SECTION_COLORS.purple)}
          {renderStatCard('Active subscriptions', live?.subscriptions ? fmtNum(live.subscriptions.active) : '—', live?.subscriptions ? `${fmtNum(live.subscriptions.active - ((live.subscriptions.byPlan || []).find((p: any) => p.plan === 'Free Trial')?.count || 0))} paid · ${fmtNum((live.subscriptions.byPlan || []).find((p: any) => p.plan === 'Free Trial')?.count || 0)} free trial` : 'Not available', SECTION_COLORS.mint)}
        </View>
        <View style={[s.row2, { marginTop: hp(1.2) }]}>
          {renderStatCard('Venters', live?.signups ? fmtNum(live.signups.venters) : '—', 'Registered', SECTION_COLORS.blue)}
          {renderStatCard('Listeners', live?.signups ? fmtNum(live.signups.listeners) : fmtNum(data.listenersTotal), 'Registered', SECTION_COLORS.teal)}
        </View>
        <View style={[s.row2, { marginTop: hp(1.2) }]}>
          {renderStatCard('Signups · 24 hours', live?.signups ? fmtNum(live.signups.last24h) : fmtNum(data.newSignups24h), live?.signups ? `${fmtNum(live.signups.last7d)} in 7 days` : 'New accounts', SECTION_COLORS.blue)}
          {renderStatCard('Sessions · this month', live?.sessions ? fmtNum(live.sessions.thisMonth) : '—', live?.sessions ? `${fmtNum(live.sessions.total)} all time` : 'Not available', SECTION_COLORS.orange)}
        </View>
      </View>

      {/* Listeners live */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>🎧 Listener Availability</Text>
        <Text style={s.sectionSubtitle}>Live — refreshes on pull</Text>
        <View style={s.row2}>
          {renderStatCard('Available to match', nv(presence?.listenersOnline), 'Listeners online and free', SECTION_COLORS.mint)}
          {renderStatCard('Listeners in app', nv(presence?.listenersInApp), 'Heartbeat in last 90 seconds', SECTION_COLORS.teal)}
        </View>
        <View style={[s.row2, { marginTop: hp(1.2) }]}>
          {renderStatCard('Average rating', nv(live?.listenerRating?.average, ' / 5'), live?.listenerRating ? `${live.listenerRating.count} reviews` : 'Not available')}
          {renderStatCard('Venters in session', nv(presence?.ventersOnline), 'In a call or chat now')}
        </View>
      </View>

      {/* Retention */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>🔁 User Retention</Text>
        <View style={s.row2}>
          {renderStatCard('Came back after day 1', pctOf(live?.retention?.returnedAfterDay1, live?.retention?.cohortVenters), live?.retention ? `${live.retention.returnedAfterDay1} of ${live.retention.cohortVenters} venters` : 'Not available', SECTION_COLORS.blue)}
          {renderStatCard('Ever had a session', pctOf(live?.retention?.hadSession, live?.retention?.cohortVenters), live?.retention ? `${live.retention.hadSession} of ${live.retention.cohortVenters} venters` : 'Not available', SECTION_COLORS.orange)}
        </View>
        <Text style={s.sectionSubtitle}>Venters who signed up 14–90 days ago</Text>
        <View style={s.row2}>
          {renderStatCard('Churn Rate', fmtPct(data.churnRate), 'Monthly', SECTION_COLORS.red)}
          {renderStatCard('Paid Conv.', fmtPct(data.paidConversionRate), 'Free to Paid')}
        </View>
      </View>

      {/* Session profitability */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>💰 Session Profitability</Text>
        <View style={s.row2}>
          {renderStatCard('Median session', nv(live?.sessions?.medianMinutes30d, ' min'), 'Last 30 days · under 60 min')}
          {renderStatCard('Profit margin', '—', 'Not tracked yet', SECTION_COLORS.mint)}
        </View>
        <View style={[s.row2, { marginTop: hp(1.2) }]}>
          {renderStatCard('Cost per minute', `$${data.sessionCostPerMin.toFixed(2)}`, 'Estimate: AI + infra only')}
          {renderStatCard('Revenue per user', fmtMoney(data.avgRevenuePerUser), 'Payments ÷ paying users')}
        </View>
      </View>
    </>
  );

  const renderRevenue = () => {
    const chartData = data.revenueChartData.length > 0
      ? data.revenueChartData
      : buildMonthLabels(12).map(label => ({ label, value: 0 }));
    const maxVal = Math.max(...chartData.map(d => d.value), 100);
    const chartMax = Math.ceil(maxVal / 100) * 100 + 100;

    return (
      <>
        {/* KPI row */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>💳 Revenue & Subscriptions</Text>
          <View style={s.row2}>
            {renderStatCard('MRR', fmtMoney(data.mrr), 'Monthly recurring', SECTION_COLORS.purple)}
            {renderStatCard('ARR', fmtMoney(data.arr), 'Annualised', SECTION_COLORS.mint)}
          </View>
          <View style={[s.row2, { marginTop: hp(1.2) }]}>
            {renderStatCard('This Month', fmtMoney(data.revenueThisMonth), 'Revenue MTD', SECTION_COLORS.blue)}
            {renderStatCard('Total', fmtMoney(data.totalRevenue), 'All-time revenue')}
          </View>
        </View>

        {/* Revenue chart */}
        <View style={s.section}>
          <View style={s.chartBox}>
            <Text style={s.chartTitle}>Revenue — Last 12 Months</Text>
            <LineChart
              data={chartData.map((d, i) => ({
                value: d.value,
                label: d.label,
                dataPointColor: i === chartData.reduce((b, x, j) => x.value > chartData[b].value ? j : b, 0) ? SECTION_COLORS.purple : 'rgba(255,255,255,0.4)',
                dataPointRadius: i === chartData.reduce((b, x, j) => x.value > chartData[b].value ? j : b, 0) ? 6 : 3,
              }))}
              height={hp(22)}
              width={wp(78)}
              color={SECTION_COLORS.purple}
              thickness={2.5}
              areaChart
              startFillColor={SECTION_COLORS.purple}
              endFillColor={SECTION_COLORS.purple}
              startOpacity={0.35}
              endOpacity={0.02}
              curved
              noOfSections={4}
              maxValue={chartMax}
              yAxisTextStyle={{ color: 'rgba(255,255,255,0.5)', fontSize: hp(1.2) }}
              xAxisLabelTextStyle={{ color: 'rgba(255,255,255,0.5)', fontSize: hp(1.1) }}
              yAxisColor="transparent"
              xAxisColor="rgba(255,255,255,0.1)"
              rulesColor="rgba(255,255,255,0.06)"
              rulesType="dashed"
              hideDataPoints={false}
              initialSpacing={10}
              spacing={Math.floor(wp(78) / 12) - 2}
            />
          </View>
        </View>

        {/* Subscription breakdown */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>📋 Subscription Breakdown</Text>
          <View style={s.cardFull}>
            {data.subscriptionBreakdown.length === 0 ? (
              <Text style={s.cardSub}>No subscription data yet</Text>
            ) : (
              data.subscriptionBreakdown.map((plan, i) => (
                <View key={i} style={[s.legendRow, { marginBottom: hp(1) }]}>
                  <View style={s.colorDot(plan.color)} />
                  <Text style={s.legendLabel}>{plan.name}</Text>
                  <Text style={s.legendVal}>{plan.count} subscribers</Text>
                </View>
              ))
            )}
            <View style={[s.legendRow, { borderTopWidth: 0.5, borderTopColor: 'rgba(255,255,255,0.1)', paddingTop: hp(1), marginTop: hp(0.5) }]}>
              <Text style={[s.legendLabel, { fontFamily: fontFamilies.semiBold, color: theme.white }]}>Total</Text>
              <Text style={[s.legendVal, { fontFamily: fontFamilies.bold }]}>{data.activeSubscriptions}</Text>
            </View>
          </View>
        </View>

        {/* Free-session funnel (checklist): Home views -> reward taps -> ads -> matching -> connected */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>🧭 Free Session Funnel · 30 days</Text>
          <View style={s.cardFull}>
            <Text style={s.cardSub}>
              {live?.funnel ? 'People counted once per step. Connected first sessions per 100 free Home viewers shown below.' : 'Waiting for the first free-session events from the new app build.'}
            </Text>
          </View>
          <View style={s.row2}>
            {renderStatCard('Free Home viewers', nv(live?.funnel?.byEvent?.home_view?.users), 'Saw the free Home', SECTION_COLORS.purple)}
            {renderStatCard('Reward taps', nv(live?.funnel?.byEvent?.reward_tap?.users), 'Chose a reward card', SECTION_COLORS.mint)}
          </View>
          <View style={s.row2}>
            {renderStatCard('Ads completed', nv(live?.funnel?.byEvent?.ad_complete?.events), `${nv(live?.funnel?.byEvent?.ad_complete?.users)} people`, SECTION_COLORS.orange)}
            {renderStatCard('Matching started', nv(live?.funnel?.byEvent?.matching_start?.users), 'Finished all 3 ads', SECTION_COLORS.purple)}
          </View>
          <View style={s.row2}>
            {renderStatCard('Connected', nv(live?.funnel?.byEvent?.connected?.users), 'A listener joined', SECTION_COLORS.mint)}
            {renderStatCard('Connected per 100', live?.funnel?.connectedPer100Home != null ? String(live.funnel.connectedPer100Home) : '—', 'Per 100 free Home viewers', SECTION_COLORS.orange)}
          </View>
        </View>

        {/* Ad reward revenue */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>📺 Ad Reward Funnel</Text>
          <View style={s.cardFull}>
            <Text style={s.cardSub}>Ad views and rewards are not tracked on this dashboard yet.</Text>
          </View>
          <View style={s.row2}>
            {renderStatCard('Rewards given', nv(live?.ads?.rewardsAllTime), live?.ads ? `${live.ads.rewards30d} in 30 days · ${live.ads.minutesAwarded} min` : 'Not available', SECTION_COLORS.orange)}
            {renderStatCard('Ad revenue', '—', 'See AdMob')}
          </View>
        </View>
      </>
    );
  };

  const renderUsers = () => {
    const signupData = data.signupChartData.length > 0
      ? data.signupChartData
      : buildDayLabels(7).map(label => ({ label, value: 0 }));
    const sigMax = Math.max(...signupData.map(d => d.value), 10);
    const sigMaxRounded = Math.ceil(sigMax / 10) * 10 + 10;
    const sigMaxIdx = signupData.reduce((b, d, i) => d.value > signupData[b].value ? i : b, 0);

    return (
      <>
        {/* Onboarding funnel */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>🚀 Signup & Onboarding</Text>
          <View style={s.row2}>
            {renderStatCard('New (24h)', fmtNum(data.newSignups24h), 'Registered today', SECTION_COLORS.purple)}
            {renderStatCard('New (7d)', fmtNum(data.newSignups7d), 'Past week', SECTION_COLORS.blue)}
          </View>
          <View style={[s.row2, { marginTop: hp(1.2) }]}>
            {renderStatCard('Finished setup', '—', 'Not tracked yet', SECTION_COLORS.mint)}
            {renderStatCard('Dropped off', '—', 'Not tracked yet', SECTION_COLORS.red)}
          </View>
        </View>

        {/* Signup chart */}
        <View style={s.section}>
          <View style={s.chartBox}>
            <Text style={s.chartTitle}>Daily Signups — Last 7 Days</Text>
            <BarChart
              data={signupData.map((d, i) => ({
                value: d.value,
                label: d.label,
                frontColor: i === sigMaxIdx ? SECTION_COLORS.purple : 'rgba(167,139,250,0.35)',
                topLabelComponent: () => (
                  <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: hp(1.1), marginBottom: 2 }}>
                    {d.value > 0 ? fmtNum(d.value) : ''}
                  </Text>
                ),
              }))}
              height={hp(20)}
              width={wp(78)}
              barWidth={wp(7)}
              spacing={wp(4)}
              noOfSections={4}
              maxValue={sigMaxRounded}
              yAxisColor="transparent"
              xAxisColor="rgba(255,255,255,0.1)"
              yAxisTextStyle={{ color: 'rgba(255,255,255,0.5)', fontSize: hp(1.2) }}
              xAxisLabelTextStyle={{ color: 'rgba(255,255,255,0.5)', fontSize: hp(1.2) }}
              rulesColor="rgba(255,255,255,0.06)"
              rulesType="dashed"
              roundedTop
              initialSpacing={wp(3)}
            />
          </View>
        </View>

        {/* First-session funnel */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>🎯 First-Session Funnel</Text>
          <View style={s.cardFull}>
            {renderFunnelStep([
              { label: 'Signed up', value: data.totalUsers, pct: '100%' },
            ], SECTION_COLORS.purple)}
            <Text style={s.cardSub}>Setup, first-session and Day 7 steps are not tracked yet.</Text>
          </View>
          <View style={s.row2}>
            {renderStatCard('Started first session', live?.firstSession ? `${live.firstSession.started} of ${live.firstSession.cohortVenters30d}` : '—', 'Signed up in last 30 days', SECTION_COLORS.purple)}
            {renderStatCard('Started within 48h', nv(live?.firstSession?.startedWithin48h), 'Of those who started')}
          </View>
        </View>

        {/* Wallet stats */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>💼 Wallet & Credits</Text>
          <View style={s.row2}>
            {renderStatCard('Average balance', nv(live?.wallets?.avgMinutes, ' min'), 'Per venter')}
            {renderStatCard('Wallet activity · 7 days', nv(live?.wallets?.transactions7d), 'Transactions', SECTION_COLORS.teal)}
          </View>
          <View style={[s.row2, { marginTop: hp(1.2) }]}>
            {renderStatCard('Minutes in wallets', nv(live?.wallets?.totalMinutes), 'All venters', SECTION_COLORS.blue)}
            {renderStatCard('Sessions · 7 days', nv(live?.sessions?.last7d), `${nv(live?.sessions?.thisMonth)} this month`)}
          </View>
        </View>

        {/* Referrals placeholder */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>🤝 Referrals & Affiliates</Text>
          <View style={s.cardFull}>
            <Text style={[s.cardLabel, { marginBottom: hp(1) }]}>Referral tracking coming soon</Text>
            <Text style={s.cardSub}>
              Connect your referral program (e.g. Rewardful, Tapfiliate) and referral data
              will appear here automatically.
            </Text>
          </View>
        </View>
      </>
    );
  };

  const renderPlatform = () => (
    <>
      <View style={s.section}>
        <Text style={s.sectionTitle}>🌐 External Platform Reports</Text>
        <Text style={s.sectionSubtitle}>Tap to open in browser</Text>

        {[
          {
            emoji: '📈',
            title: 'Google Analytics 4 (GA4)',
            sub: 'User acquisition · Engagement · Funnels · Retention',
            url: 'https://analytics.google.com',
          },
          {
            emoji: '📺',
            title: 'Google AdMob',
            sub: 'Ad impressions · Fill rate · eCPM · Estimated earnings',
            url: 'https://apps.admob.com',
          },
          {
            emoji: '🔍',
            title: 'Google Search Console',
            sub: 'Organic search · Impressions · CTR · Indexing',
            url: 'https://search.google.com/search-console',
          },
          {
            emoji: '📱',
            title: 'Google Play Console',
            sub: 'Downloads · Ratings · Crashes · Subscription metrics',
            url: 'https://play.google.com/console',
          },
          {
            emoji: '💳',
            title: 'Stripe Dashboard',
            sub: 'Payments · Subscriptions · Disputes · Payouts',
            url: 'https://dashboard.stripe.com',
          },
          {
            emoji: '☁️',
            title: 'AWS CloudWatch',
            sub: 'API latency · Error rates · EC2 & RDS metrics',
            url: 'https://console.aws.amazon.com/cloudwatch',
          },
        ].map((item, i) => (
          <TouchableOpacity
            key={i}
            style={s.platformBtn}
            onPress={() => Linking.openURL(item.url)}
            activeOpacity={0.75}
          >
            <Text style={s.platformEmoji}>{item.emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.platformTitle}>{item.title}</Text>
              <Text style={s.platformSub}>{item.sub}</Text>
            </View>
            <Text style={s.arrowText}>›</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Implementation notes */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>📝 Integration Roadmap</Text>
        <View style={s.cardFull}>
          {[
            { done: true, label: 'AdMob rewarded interstitials — LIVE' },
            { done: true, label: 'Stripe payments + subscriptions — LIVE' },
            { done: true, label: 'In-app ad reward tracking (/payments/ad-reward)' },
            { done: false, label: 'GA4 to Firebase Analytics SDK (add to app)' },
            { done: false, label: 'Google Play Billing Library (IAP for iOS/Android subs)' },
            { done: false, label: 'Search Console API for organic keyword data' },
            { done: false, label: 'Referral / affiliate link tracking (Rewardful or similar)' },
            { done: false, label: 'Cohort retention table in DB for real D1/D7/D30 data' },
          ].map((item, i) => (
            <View key={i} style={[s.legendRow, { marginBottom: hp(1) }]}>
              <Text style={{ fontSize: hp(1.8), marginRight: wp(2) }}>{item.done ? '✅' : '⬜'}</Text>
              <Text style={[s.legendLabel, item.done ? { color: 'rgba(255,255,255,0.8)' } : {}]}>
                {item.label}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </>
  );

  // ─── Render ──────────────────────────────────────────────────────────────────

  const TABS: { key: typeof activeTab; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'revenue', label: 'Revenue' },
    { key: 'users', label: 'Users' },
    { key: 'platform', label: 'Platform' },
  ];

  return (
    <HomeWrapper>
      <ScreenHeader
        title="Analytics"
        showBackButton
        onBackPress={() => (navigation as any).goBack()}
      />

      {/* Tab switcher */}
      <View style={s.tabRow}>
        {TABS.map(tab => (
          <TouchableOpacity
            key={tab.key}
            style={[s.tab, activeTab === tab.key && s.tabActive]}
            onPress={() => setActiveTab(tab.key)}
            activeOpacity={0.8}
          >
            <Text style={[s.tabText, activeTab === tab.key && s.tabTextActive]}>{tab.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={s.loader}>
          <ActivityIndicator size="large" color={SECTION_COLORS.purple} />
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: hp(12) }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={SECTION_COLORS.purple} />}
        >
          {activeTab === 'overview' && renderOverview()}
          {activeTab === 'revenue' && renderRevenue()}
          {activeTab === 'users' && renderUsers()}
          {activeTab === 'platform' && renderPlatform()}
        </ScrollView>
      )}
    </HomeWrapper>
  );
};

export default AdminAnalyticsDashboard;
