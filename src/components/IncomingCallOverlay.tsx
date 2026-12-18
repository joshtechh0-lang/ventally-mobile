import React, { useEffect, useRef, useState } from 'react';
import { Vibration, View, Text, TouchableOpacity, StyleSheet, Platform, Modal, Image, Alert } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fontFamilies } from '../utils/fontFamilies';
import { hp } from '../utils/size';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '../store';
import { removeRequest, clearRequests } from '../store/slices/listenerSlice';
import { navigationRef, dismissedRequestIds } from '../navigation/index';
import { markRequestDeclined } from '../utils/declinedRequests';
import { routes } from '../navigation/routes';
import apiInstance from '../api/apiInstance';
import { sessionStarted, chatSessionStarted, setAgoraCallData } from '../store/slices/callSlice';
import { setSessionInfo } from '../store/slices/sessionSlice';
import { callIcon, messagesIcon } from '../assets/icons';
import { stopForegroundSessionLoop, csLog } from '../hooks/UseNotifications';
import { showRequestOutcome } from '../utils/requestOutcome';

export const IncomingCallOverlay = () => {
  const dispatch = useDispatch();
  const requests = useSelector((state: RootState) => state.listener.requests);
  const isVenter = useSelector((state: RootState) => state.user.isVenter);
  const [visible, setVisible] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const insets = useSafeAreaInsets();
  const acceptingRef = useRef(false);

  const currentRequest = requests.find(r => r.type === 'call') || requests[0];

  useEffect(() => {
    if (!isVenter && requests.length > 0) {
      setVisible(true);
      // Only start vibration if not already visible (new request)
      Vibration.vibrate([500, 500, 500, 500, 500, 500, 500, 500, 500, 500]);
    } else {
      setVisible(false);
      setMinimized(false);
      Vibration.cancel();
    }
  }, [requests, isVenter]);

  // "Session missed": the request expires without a response (venter search lasts 2 minutes)
  const currentRequestId = currentRequest?.id;
  useEffect(() => {
    if (isVenter || !currentRequestId) return;
    const t = setTimeout(() => {
      dismissedRequestIds.add(currentRequestId);
      dispatch(removeRequest(currentRequestId));
      setVisible(false);
      setMinimized(false);
      Vibration.cancel();
      showRequestOutcome('missed');
    }, 120000);
    return () => clearTimeout(t);
  }, [currentRequestId, isVenter]);

  if (!currentRequest) return null;

  const handleAccept = async () => {
    if (!currentRequest || acceptingRef.current) return;
    acceptingRef.current = true;
    stopForegroundSessionLoop();
    dismissedRequestIds.add(currentRequest.id);
    let accepted = false;
    try {
      if (currentRequest.type === 'call') {
        const res = await apiInstance.post(`calls/${currentRequest.id}/accept`);
        accepted = true;
        csLog(`[Accept] call accepted by server (id ${String(currentRequest.id).slice(0, 8)})`).catch(() => {});
        const callData = res?.data?.call ?? res?.data ?? {};
        dispatch(setAgoraCallData({
          token: callData.token ?? null,
          channelName: callData.channelName ?? null,
          uid: callData.uid ?? callData.agoraUid ?? 2,
          agoraAppId: callData.agoraAppId ?? null,
        }));
        dispatch(removeRequest(currentRequest.id));
        dispatch(sessionStarted({ sessionId: callData.id ?? callData.callId ?? currentRequest.requestId ?? currentRequest.id }));
        dispatch(setSessionInfo({
          sessionId: currentRequest.requestId ?? currentRequest.id ?? null,
          requestId: currentRequest.requestId ?? null,
          venterId: currentRequest.venterId ?? null,
          listenerId: currentRequest.listenerId ?? null,
          sessionType: 'call',
          data: currentRequest,
        }));
        setVisible(false);
        setMinimized(false);
        Vibration.cancel();
        navigationRef.current?.navigate(routes.activeCall as never, {
          call: {
            token: callData.token,
            channelName: callData.channelName,
            roomName: callData.channelName,
            uid: callData.uid ?? callData.agoraUid ?? 2,
            agoraAppId: callData.agoraAppId ?? null,
            id: callData.id ?? callData.callId,
          },
          showAcceptRejectBtns: false,
          callerName: currentRequest.title,
          role: 'listener',
        } as never);
      } else {
        const res = await apiInstance.post(`conversations/${currentRequest.id}/accept`);
        accepted = true;
        csLog(`[Accept] chat accepted by server (id ${String(currentRequest.id).slice(0, 8)})`).catch(() => {});
        const conversation = res?.data?.conversation ?? res?.data;
        dispatch(removeRequest(currentRequest.id));
        dispatch(chatSessionStarted({ chatData: res?.data, chatStartTime: Date.now() }));
        dispatch(setSessionInfo({
          sessionId: conversation?.id ?? currentRequest.id ?? null,
          requestId: currentRequest.requestId ?? null,
          venterId: conversation?.venterId ?? currentRequest.venterId ?? null,
          listenerId: currentRequest.listenerId ?? null,
          sessionType: 'chat',
          data: conversation,
        }));
        setVisible(false);
        setMinimized(false);
        Vibration.cancel();
        navigationRef.current?.navigate(routes.chatStack as never, {
          screen: routes.chat,
          params: {
            chat: conversation,
            headerRight: () => null,
          },
        } as never);
      }
    } catch (err: any) {
      console.error('Accept error:', err);
      const status = err?.response?.status;
      const serverMsg = err?.response?.data?.message || err?.response?.data?.error;
      csLog(`[Accept] ERROR accepted=${accepted} status=${status ?? '-'} code=${err?.code ?? '-'} msg=${String(err?.message ?? err).slice(0, 160)} data=${JSON.stringify(err?.response?.data ?? null).slice(0, 160)}`).catch(() => {});
      if (accepted) {
        // The server already accepted (the call is live on its side) but the app failed to open it
        Alert.alert('Accepted, but the call did not open', `${String(err?.message ?? err).slice(0, 140)}\n\nPlease tell support: the call is accepted on the server.`);
      } else if (status && status >= 400 && status < 500) {
        // The request is no longer available (cancelled, taken or expired): clear it so the overlay does not stay stuck
        dispatch(removeRequest(currentRequest.id));
        setVisible(false);
        setMinimized(false);
        Vibration.cancel();
        Alert.alert('Request unavailable', serverMsg || 'This request was cancelled or is no longer available.');
      } else {
        // Network problem: allow a retry
        dismissedRequestIds.delete(currentRequest.id);
        Alert.alert('Could not accept', `No answer from the server (${err?.code ?? err?.message ?? 'unknown'}). Please try again.`);
      }
    } finally {
      acceptingRef.current = false;
    }
  };

  const handleDecline = async () => {
    if (!currentRequest) return;
    stopForegroundSessionLoop();
    dismissedRequestIds.add(currentRequest.id);
    markRequestDeclined(currentRequest.id);
    dispatch(removeRequest(currentRequest.id));
    setVisible(false);
    setMinimized(false);
    Vibration.cancel();
    showRequestOutcome('declined');
    try {
      if (currentRequest.type === 'call') {
        await apiInstance.post(`calls/${currentRequest.id}/decline`);
      } else {
        await apiInstance.post(`conversations/${currentRequest.id}/decline`);
      }
    } catch (_) {
      // Best-effort — overlay is already dismissed locally
    }
  };

  const handleMinimize = () => {
    setMinimized(true);
  };

  const handleExpand = () => {
    setMinimized(false);
  };

  const isCall = currentRequest.type === 'call';
  const callerName = currentRequest.title ?? 'Anonymous';

  // Minimized banner — absolutely positioned, passes touches through except on the banner itself
  if (visible && minimized) {
    return (
      <View style={styles.bannerContainer} pointerEvents="box-none">
        <TouchableOpacity
          activeOpacity={0.95}
          onPress={handleExpand}
          style={styles.banner}
        >
          <View style={styles.bannerInner}>
            <View style={styles.bannerLeft}>
              <View style={styles.pulsingDot} />
              <View style={styles.bannerTextCol}>
                <Text style={styles.bannerLabel}>{isCall ? 'Incoming Call' : 'Incoming Chat'}</Text>
                <Text style={styles.bannerName} numberOfLines={1}>{callerName}</Text>
              </View>
            </View>
            <View style={styles.bannerButtons}>
              <TouchableOpacity
                style={[styles.bannerBtn, styles.bannerDeclineBtn]}
                onPress={handleDecline}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 4 }}
              >
                <Text style={styles.bannerBtnText}>✕</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.bannerBtn, styles.bannerAcceptBtn]}
                onPress={handleAccept}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
              >
                <Text style={styles.bannerBtnText}>✓</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </View>
    );
  }

  // Full overlay — bottom sheet. Tapping the handle minimizes it to the banner.
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleDecline}
    >
      <View style={styles.sheetBackdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
          {/* Gradient is a background layer only. Putting padding on LinearGradient itself made iOS
              apply it twice (content shifted right and clipped). */}
          <LinearGradient
            colors={['#06394C', '#031C26']}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
          <TouchableOpacity
            onPress={handleMinimize}
            activeOpacity={0.7}
            style={styles.handleHit}
            hitSlop={{ top: 12, bottom: 12, left: 40, right: 40 }}
          >
            <View style={styles.handle} />
          </TouchableOpacity>

          <Image source={isCall ? callIcon : messagesIcon} style={styles.sheetIcon} />
          <Text style={styles.sheetTitle}>
            {isCall ? 'Incoming voice request' : 'Incoming text request'}
          </Text>
          <Text style={styles.sheetSubtitle}>A venter is ready to connect.</Text>

          <TouchableOpacity style={styles.acceptBtn} onPress={handleAccept} activeOpacity={0.85}>
            <Text style={styles.acceptText}>Accept request</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.declineBtn} onPress={handleDecline} activeOpacity={0.8}>
            <Text style={styles.declineText}>Decline</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles_sheet = {
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'stretch', backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    width: '100%',
    alignSelf: 'stretch',
    overflow: 'hidden',
    backgroundColor: '#06394C',
    borderTopLeftRadius: 38,
    borderTopRightRadius: 38,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 17,
    paddingTop: 10,
    alignItems: 'center',
  },
  handleHit: { paddingVertical: 6, marginBottom: 18 },
  handle: { width: 46, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.4)' },
  sheetIcon: { width: 40, height: 40, tintColor: '#ffffff', resizeMode: 'contain', marginBottom: 14 },
  sheetTitle: { fontFamily: fontFamilies.bold, fontSize: 25, color: '#ffffff', textAlign: 'center', marginBottom: 6 },
  sheetSubtitle: { fontFamily: fontFamilies.normal, fontSize: 17, color: 'rgba(255,255,255,0.75)', textAlign: 'center', marginBottom: 22 },
  rateCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.04)',
    paddingVertical: 16,
    paddingHorizontal: 18,
    marginBottom: 22,
  },
  rateLeft: { flex: 1 },
  rateLabel: { fontFamily: fontFamilies.bold, fontSize: 18, color: '#ffffff', marginBottom: 2 },
  rateHint: { fontFamily: fontFamilies.normal, fontSize: 14, color: 'rgba(255,255,255,0.65)' },
  rateDivider: { width: 1, alignSelf: 'stretch', backgroundColor: 'rgba(255,255,255,0.3)', marginHorizontal: 14 },
  rateValue: { fontFamily: fontFamilies.bold, fontSize: 24, color: '#ffffff', maxWidth: '45%' },
  acceptBtn: { width: '100%', height: 58, borderRadius: 28, backgroundColor: '#B8F5D0', alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  acceptText: { fontFamily: fontFamilies.bold, fontSize: 19, color: '#000000' },
  declineBtn: { width: '100%', height: 56, borderRadius: 28, borderWidth: 1.5, borderColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  declineText: { fontFamily: fontFamilies.bold, fontSize: 19, color: '#ffffff' },
} as const;

const BANNER_HEIGHT = 64;
const BANNER_TOP = Platform.OS === 'ios' ? 50 : 36;

const styles = StyleSheet.create({
  ...(styles_sheet as any),
  bannerContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
    elevation: 20,
    pointerEvents: 'box-none',
  } as any,
  banner: {
    position: 'absolute',
    top: BANNER_TOP,
    left: 12,
    right: 12,
    height: BANNER_HEIGHT,
    borderRadius: 16,
    backgroundColor: 'rgba(11, 19, 19, 0.96)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    zIndex: 9999,
    elevation: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  bannerInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    justifyContent: 'space-between',
  },
  bannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  pulsingDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#4CAF50',
    marginRight: 10,
  },
  bannerTextCol: {
    flex: 1,
  },
  bannerLabel: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.3,
  },
  bannerName: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  bannerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bannerBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bannerDeclineBtn: {
    backgroundColor: 'rgba(244, 67, 54, 0.85)',
  },
  bannerAcceptBtn: {
    backgroundColor: 'rgba(76, 175, 80, 0.85)',
  },
  bannerBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 18,
  },
  minimizeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  minimizeBtnText: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '300',
    lineHeight: 22,
    marginTop: -1,
  },
});
