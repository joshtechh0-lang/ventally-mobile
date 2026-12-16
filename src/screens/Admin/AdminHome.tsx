import React from 'react';
import { View, Text, StyleSheet, ScrollView, Image, BackHandler, ActivityIndicator, TouchableOpacity } from 'react-native';
import { useTranslationWithUpdate } from '../../hooks/useTranslationWithUpdate';
import { LineChart, BarChart } from 'react-native-gifted-charts';
import { hp, wp } from '../../utils/size';
import { fontFamilies } from '../../utils/fontFamilies';
import { useTheme } from '../../theme';
import HomeWrapper from '../../wrapper/HomeWrapper';
import HomeHeader from '../../components/shared/HomeHeader';
import GlassWrapper from '../../components/GlassWrapper';
import { logoWithText, notification } from '../../assets/icons';
import { routes } from '../../navigation/routes';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { Dropdown } from '../../components';
import { useAdmin } from '../../api/apiHooks/useAdmin';
import apiInstance from '../../api/apiInstance';

const PERIOD_OPTIONS = [
  { label: 'Week', value: 'week' },
  { label: 'Month', value: 'month' },
];


const FALLBACK_CARDS = [
  { key: 'activeUsers', value: '--', change: '--', positive: true },
  { key: 'monthlySessions', value: '--', change: '--', positive: false },
  { key: 'newSignups', value: '--', change: '--', positive: true },
  { key: 'listenerOnlineMinutes', value: '--', change: '--', positive: true },
];

const CARD_LABELS: Record<string, string> = {
  activeUsers: 'Total \n Accounts',
  monthlySessions: 'Sessions \n This Month',
  newSignups: 'New Signups \n 24 hours',
  listenerOnlineMinutes: 'Sessions \n 7 Days',
};

const formatNumber = (n: number) =>
  n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);

const formatChange = (pct: number) =>
  `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;

const AdminHome = () => {
  // Add hardware back press listener to exit app
  useFocusEffect(
    React.useCallback(() => {
      const onBackPress = () => {
        if (navigation.isFocused()) {
          BackHandler.exitApp();
          return true;
        }
        return false;
      };

      const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);

      return () => subscription.remove();
    }, [])
  );

  const navigation = useNavigation();
  const { theme } = useTheme();
  const { t } = useTranslationWithUpdate();
  const { } = useAdmin(); // kept for future admin hook usage

  const [selectedPeriod, setSelectedPeriod] = React.useState('week');
  const [statsLoading, setStatsLoading] = React.useState(true);
  const [onlineListeners, setOnlineListeners] = React.useState<number | null>(null);
  const [onlineVenters, setOnlineVenters] = React.useState<number | null>(null);
  const [inAppListeners, setInAppListeners] = React.useState<number | null>(null);
  const [overviewCards, setOverviewCards] = React.useState(FALLBACK_CARDS);
  const [engagementData, setEngagementData] = React.useState<{ value: number; label: string }[]>([]);
  const [sessionData, setSessionData] = React.useState<{ value: number; label: string }[]>([]);

  // Fetch online listener/venter counts — uses admin-only endpoint
  React.useEffect(() => {
    const fetchOnline = () => {
      apiInstance.get('availability/admin/stats')
        .then((res: any) => {
          const data = res?.data;
          setOnlineListeners(data?.listenersOnline ?? 0);
          setInAppListeners(data?.listenersInApp ?? 0);
          setOnlineVenters(data?.ventersOnline ?? 0);
        })
        .catch(() => {});
    };
    fetchOnline();
    const interval = setInterval(fetchOnline, 30000);
    return () => clearInterval(interval);
  }, []);

// Load stats on mount and re-fetch when period changes
  React.useEffect(() => {
    const fetchStats = async () => {
      try {
        setStatsLoading(true);

        // Fetch real user data — admin/users returns { users, pagination: { total } }
        const now = new Date();
        const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

        const [usersRes, listenersRes] = await Promise.allSettled([
          apiInstance.get('admin/users', { params: { limit: 1000, offset: 0 } }),
          apiInstance.get('admin/users', { params: { limit: 1000, offset: 0, role: 'listener' } }),
        ]);

        const usersData = usersRes.status === 'fulfilled' ? (usersRes.value as any)?.data : null;
        const listenersData = listenersRes.status === 'fulfilled' ? (listenersRes.value as any)?.data : null;

        let live: any = null;
        try {
          const lr: any = await apiInstance.get('admin/dashboard-stats');
          live = lr?.data?.data ?? lr?.data ?? null;
        } catch (e) {
          console.warn('dashboard-stats error:', e);
        }

        const allUsers: any[] = usersData?.users ?? [];
        const totalUsers: number = live?.signups?.total ?? usersData?.pagination?.total ?? allUsers.length;
        const listenerUsers: any[] = listenersData?.users ?? [];

        const newSignups24h = allUsers.filter(u => new Date(u.createdAt) >= yesterday).length;
        const prevSignups24h = allUsers.filter(u => {
          const d = new Date(u.createdAt);
          return d >= new Date(yesterday.getTime() - 24 * 60 * 60 * 1000) && d < yesterday;
        }).length;
        const signupChangePct = prevSignups24h > 0
          ? ((newSignups24h - prevSignups24h) / prevSignups24h) * 100
          : newSignups24h > 0 ? 100 : 0;

        const nf = (v: any) => (v === null || v === undefined ? '--' : formatNumber(Number(v)));
        const signups24 = live?.signups?.last24h ?? newSignups24h;

        setOverviewCards([
          { key: 'activeUsers', value: nf(totalUsers), change: '', positive: true },
          { key: 'monthlySessions', value: nf(live?.sessions?.thisMonth), change: '', positive: true },
          { key: 'newSignups', value: nf(signups24), change: formatChange(signupChangePct), positive: signupChangePct >= 0 },
          { key: 'listenerOnlineMinutes', value: nf(live?.sessions?.last7d), change: '', positive: true },
        ]);

        // Build engagement chart: signups per day for last 7 or 30 days
        const DAYS_LABEL = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const MONTHS_LABEL = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const BUCKETS = selectedPeriod === 'week' ? 7 : 12;

        const aggregated = Array.from({ length: BUCKETS }, (_, bi) => {
          if (selectedPeriod === 'week') {
            const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - bi));
            const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
            const count = allUsers.filter(u => {
              const d = new Date(u.createdAt);
              return d >= dayStart && d < dayEnd;
            }).length;
            return { value: count, label: DAYS_LABEL[dayStart.getDay()] };
          } else {
            const monthStart = new Date(now.getFullYear(), now.getMonth() - (11 - bi), 1);
            const monthEnd = new Date(now.getFullYear(), now.getMonth() - (10 - bi), 1);
            const count = allUsers.filter(u => {
              const d = new Date(u.createdAt);
              return d >= monthStart && d < monthEnd;
            }).length;
            return { value: count, label: MONTHS_LABEL[monthStart.getMonth()] };
          }
        });

        setEngagementData(aggregated);

        // Sessions per day (last 7 days) / per month (last 12 months) from the server
        const series = live?.sessionSeries;
        const rows: { key: string; count: number }[] = (selectedPeriod === 'week' ? series?.daily : series?.monthly) ?? [];
        const byKey: Record<string, number> = {};
        rows.forEach(r => { byKey[r.key] = Number(r.count) || 0; });
        const pad = (n: number) => String(n).padStart(2, '0');
        const sessionBuckets = Array.from({ length: BUCKETS }, (_, bi) => {
          if (selectedPeriod === 'week') {
            const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (6 - bi)));
            const key = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
            return { value: byKey[key] ?? 0, label: DAYS_LABEL[d.getUTCDay()] };
          }
          const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (11 - bi), 1));
          const key = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
          return { value: byKey[key] ?? 0, label: MONTHS_LABEL[d.getUTCMonth()] };
        });
        setSessionData(sessionBuckets);
      } catch (error) {
        console.error('Failed to load admin stats:', error);
      } finally {
        setStatsLoading(false);
      }
    };

    fetchStats();
  }, [selectedPeriod]); // re-fetch when period dropdown changes


  // User Progress chart (LineChart) — live hourly data or fallback
  const chartData =
    engagementData.length > 0
      ? engagementData
      : ['', '', '', '', '', '', ''].map(() => ({ value: 0, label: '' }));

  // Session Traffic chart (BarChart) — same live data; fallback to day-of-week static
  const barSource = sessionData.length > 0 ? sessionData : engagementData.map(d => ({ value: 0, label: d.label }));
  const barData = barSource.map((d, i) => ({
    value: d.value,
    label: d.label,
    frontColor: d.value > 0 && i === barSource.reduce((best, x, j) => x.value > barSource[best].value ? j : best, 0)
      ? theme.magenda
      : theme.white,
  }));

  const niceMax = (v: number, sections: number) => Math.max(sections, Math.ceil(v / sections) * sections);
  const lineMax = niceMax(Math.max(...chartData.map(d => d.value), 0), 4);
  const lineLabels = Array.from({ length: 5 }, (_, i) => String((lineMax / 4) * i));
  const barMaxRounded = niceMax(Math.max(...barData.map(d => d.value), 0), 5);
  const barYLabels = Array.from({ length: 6 }, (_, i) => {
    const v = (barMaxRounded / 5) * i;
    return String(Math.round(v));
  });

  const styles = StyleSheet.create({
    container: {
      flexGrow: 1,
      paddingHorizontal: wp(5),
      paddingBottom: hp(14),
    },
    scrollContent: {
      flex: 1,
      paddingBottom: hp(4),
    },
    overviewTitle: {
      fontFamily: fontFamilies.bold,
      fontSize: hp(2.2),
      color: theme.white,
      marginBottom: hp(2),
    },
    cardsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      marginBottom: hp(4),
    },
    card: {
      width: '47%',
      paddingVertical: hp(2),
      paddingHorizontal: wp(3),
      borderRadius: hp(2),
      marginBottom: hp(1.5),
      backgroundColor: theme.black + '08'
    },
    cardLabel: {
      fontFamily: fontFamilies.normal,
      fontSize: hp(1.6),
      color: theme.white + 'cc',
      marginBottom: hp(0.5),
    },
    cardValue: {
      fontFamily: fontFamilies.bold,
      fontSize: hp(2.2),
      color: theme.white,
    },
    cardChange: {
      fontFamily: fontFamilies.medium,
      fontSize: hp(1.3),
    },
    chartSection: {
      marginTop: hp(1),
    },
    chartTitle: {
      fontFamily: fontFamilies.bold,
      fontSize: hp(1.8),
      color: theme.white,
      marginBottom: hp(2),
    },
    chartWrapper: {
      padding: wp(4),
      borderRadius: hp(2),
      overflow: 'hidden',
    },
    chartContainer: {
      width: '100%',
    },
    dropdownContainer: {
      width: wp(30),
    },
    dropdownSubContainer: {
      height: hp(4),
      borderBottomWidth: 0,
      backgroundColor: theme.white + '1A',
      borderRadius: hp(2),
      paddingHorizontal: wp(3),
    },
    dropdownSelectedText: {
      fontSize: hp(1.4),
      fontFamily: fontFamilies.normal,
      color: theme.white,
    },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: hp(2),
    },
    barChartTitle: {
      fontFamily: fontFamilies.bold,
      fontSize: hp(2.2),
      color: theme.white,
    },
    loaderRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      marginBottom: hp(4),
    },
    loaderCard: {
      width: '47%',
      height: hp(9),
      borderRadius: hp(2),
      marginBottom: hp(1.5),
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: theme.black + '08'
    },
  });

  return (
    <HomeWrapper>
      <HomeHeader
        leftIcon={logoWithText}
        admin
        title={t('Admin.home.welcome')}
        subtitle={t('Admin.home.adminStore')}
        rightIcon={notification}
        onRightPress={() => {
          (navigation as any).navigate(routes.notifications);
        }}
      />

      <ScrollView
        contentContainerStyle={styles.container}
        style={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.overviewTitle}>{t('Admin.home.overview')}</Text>

        {/* Overview Cards */}
        {statsLoading ? (
          <View style={styles.loaderRow}>
            {FALLBACK_CARDS.map((card) => (
              <GlassWrapper key={card.key} glassStyles={styles.loaderCard}>
                <ActivityIndicator size="small" color={theme.white} />
              </GlassWrapper>
            ))}
          </View>
        ) : (
          <View style={styles.cardsGrid}>
            {overviewCards.map((card) => (
              <GlassWrapper key={card.key} glassStyles={styles.card}>
                <Text style={styles.cardLabel}>
                  {CARD_LABELS[card.key] ?? t(`Admin.home.${card.key}`)}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: wp(3) }}>
                  <Text style={styles.cardValue}>{card.value}</Text>
                  {!!card.change && (
                    <Text
                      style={[
                        styles.cardChange,
                        { color: card.positive ? theme.success : theme.error },
                      ]}
                    >
                      {card.change}
                    </Text>
                  )}
                </View>
              </GlassWrapper>
            ))}
          </View>
        )}

        {/* Analytics Dashboard shortcut */}
    <TouchableOpacity
      onPress={() => (navigation as any).navigate(routes.adminInternal, { screen: routes.adminAnalyticsDashboard })}
      activeOpacity={0.8}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: 'rgba(167,139,250,0.15)',
        borderRadius: hp(2),
        paddingVertical: hp(1.8),
        paddingHorizontal: wp(4),
        marginBottom: hp(2),
        borderWidth: 0.5,
        borderColor: 'rgba(167,139,250,0.4)',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: wp(2) }}>
        <Text style={{ fontSize: hp(2.2) }}>📊</Text>
        <View>
          <Text style={{ fontFamily: fontFamilies.semiBold, fontSize: hp(1.8), color: theme.white }}>Analytics Dashboard</Text>
          <Text style={{ fontFamily: fontFamilies.normal, fontSize: hp(1.3), color: 'rgba(255,255,255,0.5)' }}>Signups · Revenue · Funnels · Retention</Text>
        </View>
      </View>
      <Text style={{ fontSize: hp(2.2), color: 'rgba(255,255,255,0.4)' }}>›</Text>
    </TouchableOpacity>

    {/* Live Online Stats */}
    <View style={{ flexDirection: 'row', gap: wp(2), marginBottom: hp(2) }}>
      <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: hp(2), paddingVertical: hp(1.6), paddingHorizontal: wp(3), flexDirection: 'column', alignItems: 'flex-start', gap: hp(0.6) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: wp(2) }}>
          <View style={{ width: wp(2), height: wp(2), borderRadius: wp(1), backgroundColor: '#4ade80' }} />
          <Text style={{ color: 'rgba(255,255,255,0.9)', fontFamily: fontFamilies.semiBold, fontSize: hp(1.4) }}>Available Listeners</Text>
        </View>
        <Text style={{ color: '#fff', fontFamily: fontFamilies.bold, fontSize: hp(2.5) }}>{onlineListeners !== null ? onlineListeners : '--'}</Text>
      </View>
      <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: hp(2), paddingVertical: hp(1.6), paddingHorizontal: wp(3), flexDirection: 'column', alignItems: 'flex-start', gap: hp(0.6) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: wp(2) }}>
          <View style={{ width: wp(2), height: wp(2), borderRadius: wp(1), backgroundColor: '#a78bfa' }} />
          <Text style={{ color: 'rgba(255,255,255,0.9)', fontFamily: fontFamilies.semiBold, fontSize: hp(1.4) }}>In-App</Text>
        </View>
        <Text style={{ color: '#fff', fontFamily: fontFamilies.bold, fontSize: hp(2.5) }}>{inAppListeners !== null ? inAppListeners : '--'}</Text>
      </View>
      <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: hp(2), paddingVertical: hp(1.6), paddingHorizontal: wp(3), flexDirection: 'column', alignItems: 'flex-start', gap: hp(0.6) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: wp(2) }}>
          <View style={{ width: wp(2), height: wp(2), borderRadius: wp(1), backgroundColor: '#60a5fa' }} />
          <Text style={{ color: 'rgba(255,255,255,0.9)', fontFamily: fontFamilies.semiBold, fontSize: hp(1.4) }}>Venters in session</Text>
        </View>
        <Text style={{ color: '#fff', fontFamily: fontFamilies.bold, fontSize: hp(2.5) }}>{onlineVenters !== null ? onlineVenters : '--'}</Text>
      </View>
    </View>

    {/* User Progress / Engagement Chart */}
        <View style={styles.chartSection}>
          <Text style={styles.chartTitle}>
            {selectedPeriod === 'week' ? 'Signups per day · last 7 days' : 'Signups per month · last 12 months'}
          </Text>
          <GlassWrapper bordered style={styles.chartWrapper}>
            <View style={styles.chartContainer}>
              <LineChart
                data={chartData}
                areaChart
                curved
                width={wp(75)}
                height={hp(20)}
                hideDataPoints={false}
                spacing={wp(10.5)}
                initialSpacing={wp(3)}
                color={theme.magenda}
                thickness={2}
                startFillColor={theme.magenda}
                endFillColor={theme.magenda}
                startOpacity={0.4}
                endOpacity={0.05}
                xAxisColor={theme.white20}
                yAxisColor={'transparent'}
                xAxisLabelTextStyle={{
                  color: theme.white60,
                  fontFamily: fontFamilies.normal,
                  fontSize: hp(1.2),
                }}
                yAxisTextStyle={{
                  color: theme.white60,
                  fontFamily: fontFamilies.normal,
                  fontSize: hp(1.2),
                }}
                hideAxesAndRules={false}
                rulesColor={theme.white + '15'}
                rulesType="dashed"
                dashGap={5}
                dashWidth={2}
                noOfSections={4}
                maxValue={lineMax}
                backgroundColor="transparent"
                yAxisLabelTexts={lineLabels}
              />
            </View>
          </GlassWrapper>
        </View>

        {/* Session Traffic Chart */}
        <View style={[styles.chartSection, { marginTop: hp(4) }]}>
          <GlassWrapper bordered style={styles.chartWrapper}>
            <View style={styles.headerRow}>
              <Text style={styles.barChartTitle}>
                {selectedPeriod === 'week' ? 'Session Traffic · last 7 days' : 'Session Traffic · last 12 months'}
              </Text>
              <Dropdown
                options={PERIOD_OPTIONS}
                value={selectedPeriod}
                onSelect={setSelectedPeriod}
                placeholder="Select"
                containerStyle={styles.dropdownContainer}
                subContainerStyle={styles.dropdownSubContainer}
                selectedTextStyle={styles.dropdownSelectedText}
              />
            </View>

            <View style={[styles.chartContainer, { height: hp(28) }]}>
              <BarChart
                data={barData}
                barWidth={wp(7)}
                spacing={wp(4.5)}
                roundedTop
                roundedBottom
                hideRules={false}
                rulesColor={theme.white + '15'}
                rulesType="solid"
                yAxisColor="transparent"
                xAxisColor="transparent"
                yAxisLabelTexts={barYLabels}
                yAxisTextStyle={{
                  color: theme.white,
                  fontFamily: fontFamilies.normal,
                  fontSize: hp(1.4),
                }}
                xAxisLabelTextStyle={{
                  color: theme.white,
                  fontFamily: fontFamilies.normal,
                  fontSize: hp(1.4),
                  textAlign: 'center',
                }}
                noOfSections={5}
                maxValue={barMaxRounded}
                backgroundColor="transparent"
                height={hp(22)}
                width={wp(80)}
                initialSpacing={wp(3)}
              />
            </View>
          </GlassWrapper>
        </View>
      </ScrollView>
    </HomeWrapper>
  );
};

export default AdminHome;
