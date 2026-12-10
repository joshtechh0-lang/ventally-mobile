import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  ScrollView,
} from 'react-native';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { WebView, WebViewNavigation } from 'react-native-webview';
import { useNavigation } from '@react-navigation/native';
import { hp, wp } from '../../utils/size';
import { fontFamilies } from '../../utils/fontFamilies';
import { useTheme } from '../../theme';
import HomeWrapper from '../../wrapper/HomeWrapper';
import { ScreenHeader } from '../../components';
import Button from '../../components/Button';
import { useVerifyPass } from '../../hooks/useVerifyPass';

// ---------------------------------------------------------------------------
// SUCCESS URL DETECTION
// The WebView detects when VerifyPass redirects to our callback URL.
// After detection, we poll the status endpoint since the webhook is async.
// ---------------------------------------------------------------------------
const VERIFYPASS_SUCCESS_URL_PREFIX = 'https://api.ventally.co/api/v1/verify-pass/callback';
// Fallback URL used if the /url endpoint is unreachable
const VERIFYPASS_VERIFY_URL_FALLBACK = 'https://verifypass.com/auth/1c6225a415';

// Community type display names
const COMMUNITY_LABELS: Record<string, string> = {
  student: 'Student',
  teacher: 'Teacher / Educator',
  military: 'Active Military',
  veteran: 'Veteran',
  healthcare: 'Healthcare Worker',
  nonprofit: 'Non-Profit Employee',
};

function formatCommunityType(type: string | null): string {
  if (!type) return 'Community Member';
  return COMMUNITY_LABELS[type.toLowerCase()] ?? type;
}

// ---------------------------------------------------------------------------
// "Who qualifies" tiles (icon + label), drawn with react-native-svg
// ---------------------------------------------------------------------------
type QualifierIcon = 'student' | 'teacher' | 'military' | 'veteran' | 'healthcare' | 'nonprofit';

const QUALIFIERS: { key: QualifierIcon; label: string }[] = [
  { key: 'student', label: 'Students' },
  { key: 'teacher', label: 'Teachers & educators' },
  { key: 'military', label: 'Active military' },
  { key: 'veteran', label: 'Veterans' },
  { key: 'healthcare', label: 'Healthcare workers' },
  { key: 'nonprofit', label: 'Nonprofit employees' },
];

const QualifierGlyph = ({ name, size }: { name: QualifierIcon; size: number }) => {
  const p = { stroke: '#FFFFFF', strokeWidth: 1.6, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'student' && (
        <>
          <Path d="M2 9l10-5 10 5-10 5-10-5z" {...p} />
          <Path d="M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5" {...p} />
          <Path d="M22 9v6" {...p} />
        </>
      )}
      {name === 'teacher' && (
        <>
          <Path d="M12 6.5C10.5 5.3 8.2 4.8 4 5v13c4.2-.2 6.5.3 8 1.5 1.5-1.2 3.8-1.7 8-1.5V5c-4.2-.2-6.5.3-8 1.5z" {...p} />
          <Path d="M12 6.5v13" {...p} />
        </>
      )}
      {name === 'military' && (
        <>
          <Path d="M12 3l7 3v5.5c0 4.4-3 8-7 9.5-4-1.5-7-5.1-7-9.5V6l7-3z" {...p} />
          <Path d="M12 8.5l1.1 2.3 2.5.3-1.8 1.7.5 2.5-2.3-1.2-2.3 1.2.5-2.5-1.8-1.7 2.5-.3L12 8.5z" {...p} />
        </>
      )}
      {name === 'veteran' && (
        <>
          <Circle cx={12} cy={9} r={5.5} {...p} />
          <Path d="M8.6 13.6L7 21l5-2.5 5 2.5-1.6-7.4" {...p} />
          <Path d="M12 6.6l.8 1.7 1.8.2-1.3 1.2.4 1.8-1.7-.9-1.7.9.4-1.8-1.3-1.2 1.8-.2.8-1.7z" {...p} />
        </>
      )}
      {name === 'healthcare' && (
        <>
          <Rect x={3.5} y={3.5} width={17} height={17} rx={3.5} {...p} />
          <Path d="M12 8v8M8 12h8" {...p} />
        </>
      )}
      {name === 'nonprofit' && (
        <>
          <Circle cx={12} cy={8.5} r={2.6} {...p} />
          <Circle cx={5.5} cy={10} r={2} {...p} />
          <Circle cx={18.5} cy={10} r={2} {...p} />
          <Path d="M7.5 19c0-2.8 2-4.5 4.5-4.5s4.5 1.7 4.5 4.5" {...p} />
          <Path d="M2 18c0-2 1.3-3.5 3.5-3.5M22 18c0-2-1.3-3.5-3.5-3.5" {...p} />
        </>
      )}
    </Svg>
  );
};

const VerifyPassScreen = () => {
  const { theme } = useTheme();
  const navigation = useNavigation();
  const { status, verifyUrl, loading, error, fetchStatus, fetchVerifyUrl, confirmVerification } =
    useVerifyPass();

  const [webviewVisible, setWebviewVisible] = useState(false);
  const [webviewUrl, setWebviewUrl] = useState<string | null>(null);
  const [webviewLoading, setWebviewLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [hasAttempted, setHasAttempted] = useState(false);
  const handledRef = useRef(false);

  // Load status when screen mounts
  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleStartVerification = useCallback(async () => {
    handledRef.current = false;
    setHasAttempted(true);
    // Try fetching the URL from backend; fall back to the known static URL
    const url = (await fetchVerifyUrl()) ?? VERIFYPASS_VERIFY_URL_FALLBACK;
    setWebviewUrl(url);
    setWebviewVisible(true);
  }, [fetchVerifyUrl]);

  const handleCloseWebview = useCallback(() => {
    setWebviewVisible(false);
    setWebviewUrl(null);
    setWebviewLoading(true);
    handledRef.current = false;
  }, []);

  const pollForVerification = useCallback(async () => {
    // Poll status up to 10 times (20 seconds) waiting for the webhook to fire
    setConfirming(true);
    let attempts = 0;
    const maxAttempts = 10;
    const interval = 2000;

    const check = async (): Promise<void> => {
      await fetchStatus();
      attempts++;
      // fetchStatus updates the `status` state — check via a fresh fetch
      const result = await fetchStatus();
      if (result?.isVerified) {
        setConfirming(false);
        Alert.alert(
          '🎉 Verification Complete!',
          "You've been verified as a community member and qualify for a 20% discount on all sessions.",
          [{ text: 'Great!', style: 'default' }],
        );
        return;
      }
      if (attempts < maxAttempts) {
        setTimeout(check, interval);
      } else {
        setConfirming(false);
        Alert.alert(
          'Verification Submitted',
          "Your verification is being processed. Check back in a few minutes — your discount will be applied automatically once confirmed.",
          [{ text: 'OK', style: 'default' }],
        );
      }
    };

    setTimeout(check, interval); // First check after 2s
  }, [fetchStatus]);

  const handleNavigationStateChange = useCallback(
    async (navState: WebViewNavigation) => {
      const { url } = navState;
      if (!url || handledRef.current) return;

      // Detect when VerifyPass redirects back to our callback URL
      if (url.startsWith(VERIFYPASS_SUCCESS_URL_PREFIX)) {
        handledRef.current = true;
        setWebviewVisible(false);
        // Webhook handles the actual verification — poll until it lands
        pollForVerification();
      }
    },
    [pollForVerification],
  );

  const styles = StyleSheet.create({
    content: {
      flex: 1,
      paddingHorizontal: wp(5),
      paddingTop: hp(2),
    },
    loadingContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    card: {
      backgroundColor: theme.surface,
      borderRadius: wp(4),
      padding: wp(5),
      marginBottom: hp(2.5),
    },
    cardTitle: {
      fontFamily: fontFamilies.bold,
      fontSize: hp(2),
      color: theme.white,
      marginBottom: hp(1),
    },
    cardBody: {
      fontFamily: fontFamilies.regular,
      fontSize: hp(1.8),
      color: theme.textSecondary,
      lineHeight: hp(2.8),
    },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#1E4D2B',
      borderRadius: wp(2),
      paddingVertical: hp(0.6),
      paddingHorizontal: wp(3),
      alignSelf: 'flex-start',
      marginTop: hp(1),
    },
    badgeText: {
      fontFamily: fontFamilies.semiBold ?? fontFamilies.bold,
      fontSize: hp(1.7),
      color: '#4ADE80',
    },
    discountRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: hp(1.5),
    },
    discountLabel: {
      fontFamily: fontFamilies.regular,
      fontSize: hp(1.8),
      color: theme.textSecondary,
      flex: 1,
    },
    discountValue: {
      fontFamily: fontFamilies.bold,
      fontSize: hp(2),
      color: theme.text,
    },
    benefitRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      marginTop: hp(1),
    },
    benefitBullet: {
      fontFamily: fontFamilies.bold,
      fontSize: hp(1.8),
      color: theme.textSecondary,
      marginRight: wp(2),
      marginTop: hp(0.1),
    },
    benefitText: {
      fontFamily: fontFamilies.regular,
      fontSize: hp(1.8),
      color: theme.textSecondary,
      flex: 1,
      lineHeight: hp(2.8),
    },
    button: {
      backgroundColor: theme.primary,
      borderRadius: wp(3),
      paddingVertical: hp(1.8),
      alignItems: 'center',
      marginTop: hp(1),
    },
    buttonText: {
      fontFamily: fontFamilies.bold,
      fontSize: hp(2),
      color: theme.white,
    },
    buttonDisabled: {
      opacity: 0.6,
    },
    errorText: {
      fontFamily: fontFamilies.regular,
      fontSize: hp(1.8),
      color: '#EF4444',
      textAlign: 'center',
      marginTop: hp(1),
    },
    // Community Discount layout (glass cards)
    scrollContent: {
      paddingHorizontal: wp(5),
      paddingTop: hp(2),
      paddingBottom: hp(6),
    },
    heroCard: {
      backgroundColor: 'rgba(255,255,255,0.07)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.18)',
      borderRadius: wp(5),
      paddingVertical: hp(3.5),
      paddingHorizontal: wp(5),
      alignItems: 'center',
      marginBottom: hp(3),
    },
    heroValue: {
      fontFamily: fontFamilies.bold,
      fontSize: hp(8),
      color: '#FFFFFF',
      lineHeight: hp(9),
    },
    heroSub: {
      fontFamily: fontFamilies.regular,
      fontSize: hp(2.6),
      color: '#FFFFFF',
      marginTop: hp(0.5),
    },
    heroDivider: {
      alignSelf: 'stretch',
      height: 1,
      backgroundColor: 'rgba(255,255,255,0.15)',
      marginVertical: hp(2),
    },
    heroBody: {
      fontFamily: fontFamilies.regular,
      fontSize: hp(2),
      color: 'rgba(255,255,255,0.8)',
      textAlign: 'center',
      lineHeight: hp(3),
    },
    sectionTitle: {
      fontFamily: fontFamilies.bold,
      fontSize: hp(2.8),
      color: '#FFFFFF',
      marginBottom: hp(1.5),
    },
    tileGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      marginBottom: hp(3),
    },
    tile: {
      width: '48.5%',
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(255,255,255,0.06)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.15)',
      borderRadius: wp(3.5),
      paddingVertical: hp(1.8),
      paddingHorizontal: wp(3),
      marginBottom: hp(1.2),
    },
    tileLabel: {
      flex: 1,
      marginLeft: wp(3),
      fontFamily: fontFamilies.regular,
      fontSize: hp(1.9),
      color: '#FFFFFF',
    },
    howBody: {
      fontFamily: fontFamilies.regular,
      fontSize: hp(2),
      color: 'rgba(255,255,255,0.8)',
      lineHeight: hp(3),
      marginBottom: hp(3),
    },
    // WebView modal
    modalContainer: {
      flex: 1,
      backgroundColor: '#000',
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: wp(4),
      paddingTop: hp(6),
      paddingBottom: hp(1.5),
      backgroundColor: theme.surface,
    },
    modalTitle: {
      fontFamily: fontFamilies.bold,
      fontSize: hp(2),
      color: theme.text,
    },
    modalClose: {
      fontFamily: fontFamilies.regular,
      fontSize: hp(1.8),
      color: theme.primary,
      paddingVertical: hp(0.5),
      paddingHorizontal: wp(2),
    },
    webviewLoaderOverlay: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0,0,0,0.6)',
    },
  });

  // ---- Loading / error state ----
  if (loading && !status) {
    return (
      <HomeWrapper>
        <ScreenHeader onBackPress={() => navigation.goBack()} title="Community Discount" />
        <View style={[styles.content, styles.loadingContainer]}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      </HomeWrapper>
    );
  }

  const isVerified = status?.isVerified ?? false;

  return (
    <HomeWrapper>
      <ScreenHeader onBackPress={() => navigation.goBack()} title="Community Discount" />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Status / hero card */}
        {isVerified ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Verification Status</Text>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>✓ Verified</Text>
            </View>
            <Text style={[styles.cardBody, { marginTop: hp(1.2) }]}>
              You are verified as a{' '}
              <Text style={{ fontFamily: fontFamilies.bold }}>
                {formatCommunityType(status?.communityType ?? null)}
              </Text>
              .
            </Text>
            <View style={styles.discountRow}>
              <Text style={styles.discountLabel}>Your community discount</Text>
              <Text style={styles.discountValue}>20% off</Text>
            </View>
          </View>
        ) : (
          <View style={styles.heroCard}>
            <Text style={styles.heroValue}>20% off</Text>
            <Text style={styles.heroSub}>All Ventally sessions</Text>
            <View style={styles.heroDivider} />
            <Text style={styles.heroBody}>Verify your community status to unlock your discount.</Text>
          </View>
        )}

        {/* Who qualifies */}
        <Text style={styles.sectionTitle}>Who qualifies</Text>
        <View style={styles.tileGrid}>
          {QUALIFIERS.map((q) => (
            <View key={q.key} style={styles.tile}>
              <QualifierGlyph name={q.key} size={hp(3.6)} />
              <Text style={styles.tileLabel}>{q.label}</Text>
            </View>
          ))}
        </View>

        {/* How it works */}
        <Text style={styles.sectionTitle}>How it works</Text>
        <Text style={styles.howBody}>
          Complete the secure verification form. Your discount is applied automatically once verified.
        </Text>

        {/* Error — only show after a verification attempt, not on initial status load */}
        {!!error && !webviewVisible && !confirming && hasAttempted && (
          <Text style={styles.errorText}>{error}</Text>
        )}

        {/* CTA */}
        <Button
          title={confirming ? '' : isVerified ? 'Done' : 'Verify my status'}
          onPress={isVerified ? () => navigation.goBack() : handleStartVerification}
          disabled={loading || confirming}
          loading={confirming}
        />
      </ScrollView>

      {/* VerifyPass WebView Modal */}
      <Modal
        visible={webviewVisible}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={handleCloseWebview}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Community Verification</Text>
            <TouchableOpacity onPress={handleCloseWebview}>
              <Text style={styles.modalClose}>Cancel</Text>
            </TouchableOpacity>
          </View>

          {!!webviewUrl && (
            <WebView
              source={{ uri: webviewUrl }}
              onNavigationStateChange={handleNavigationStateChange}
              onLoadStart={() => setWebviewLoading(true)}
              onLoadEnd={() => setWebviewLoading(false)}
              onError={() => {
                setWebviewLoading(false);
                Alert.alert('Error', 'The verification page failed to load. Please try again.');
                handleCloseWebview();
              }}
              javaScriptEnabled
              domStorageEnabled
              startInLoadingState
            />
          )}

          {webviewLoading && (
            <View style={styles.webviewLoaderOverlay}>
              <ActivityIndicator size="large" color={theme.primary} />
            </View>
          )}
        </View>
      </Modal>
    </HomeWrapper>
  );
};

export default VerifyPassScreen;
