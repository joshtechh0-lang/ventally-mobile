import React, { useEffect, useState, Component } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Provider } from "react-redux";
import { PersistGate } from "redux-persist/integration/react";
import { store, persistor } from "./src/store/store";
import { MainNavigator } from "./src/navigation";
import { LogBox, Platform, View, Text, ScrollView, StyleSheet } from "react-native";
import i18n from "./src/locales/i18n";
import { StripeProvider } from "@stripe/stripe-react-native";

LogBox.ignoreAllLogs();

// === TEMPORARY DEBUG ERROR BOUNDARY ===
// Shows JS errors on screen instead of crashing silently on release builds.
// Remove this once the Android Sign Up crash is identified and fixed.
interface ErrorBoundaryState { hasError: boolean; error: string; stack: string; componentStack: string; }
class ErrorBoundary extends Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: '', stack: '', componentStack: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error?.message || String(error), stack: error?.stack || '', componentStack: '' };
  }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[ErrorBoundary] Caught error:', error.message);
    console.error('[ErrorBoundary] Stack:', error.stack);
    console.error('[ErrorBoundary] Component stack:', info.componentStack);
    this.setState({ componentStack: info.componentStack || '' });
  }
  render() {
    if (this.state.hasError) {
      return (
        <View style={errStyles.container}>
          <ScrollView contentContainerStyle={errStyles.scroll}>
            <Text style={errStyles.title}>⚠️ App Crashed</Text>
            <Text style={errStyles.label}>Error:</Text>
            <Text style={errStyles.message}>{this.state.error}</Text>
            <Text style={errStyles.label}>Component Stack (READ THIS):</Text>
            <Text style={errStyles.stack}>{this.state.componentStack}</Text>
            <Text style={errStyles.label}>JS Stack:</Text>
            <Text style={errStyles.stack}>{this.state.stack}</Text>
          </ScrollView>
        </View>
      );
    }
    return this.props.children;
  }
}
const errStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1a0000', padding: 16, paddingTop: 60 },
  scroll: { flexGrow: 1 },
  title: { color: '#ff4444', fontSize: 20, fontWeight: 'bold', marginBottom: 16 },
  label: { color: '#ffaa00', fontSize: 14, fontWeight: 'bold', marginTop: 12 },
  message: { color: '#ffffff', fontSize: 13, fontFamily: 'monospace' },
  stack: { color: '#cccccc', fontSize: 11, fontFamily: 'monospace' },
});
// === END TEMPORARY DEBUG ERROR BOUNDARY ===

function onBeforeLift() {
  const state = store.getState();
  const preferredLanguage = state?.app?.preferredLanguage;
  if (preferredLanguage) {
    i18n.changeLanguage(preferredLanguage);
  }
}

const STRIPE_PUBLISHABLE_KEY = "pk_live_51RbvtNBxyJXvp7xfj6OKeZIBbHgdX1v5UNyGTx7mpRKXCn2CxLjttoKStNzwM1Eu1704QnclvmUPvkWP4fxi2uPP00KiZhCAvV";

function AppContent() {
  const [currentLang, setCurrentLang] = useState(i18n.language);

  useEffect(() => {
    if (Platform.OS !== "android") {
      import("react-native-google-mobile-ads").then(({ default: mobileAds }) => {
        mobileAds().initialize()
          .then(() => console.log("[AdMob] SDK initialised"))
          .catch((e: any) => console.warn("[AdMob] Init error", e));
      }).catch((e: any) => console.warn("[AdMob] import error", e));
    }

    if (Platform.OS === "ios") {
      import("./src/services/iapService").then(({ default: iapService }) => {
        iapService.initialize();
        iapService.setupListeners(
          (purchase: any) => console.log("[IAP] Purchase success:", purchase.productId),
          (error: any) => console.error("[IAP] Purchase error:", error.message)
        );
      });
    }
    return () => {
      if (Platform.OS === "ios") {
        import("./src/services/iapService").then(({ default: iapService }) => {
          iapService.destroy();
        });
      }
    };
  }, []);

  useEffect(() => {
    const handleLanguageChange = (lang: string) => { setCurrentLang(lang); };
    i18n.on("languageChanged", handleLanguageChange);
    return () => { i18n.off("languageChanged", handleLanguageChange); };
  }, []);

  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <MainNavigator />
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <StripeProvider publishableKey={STRIPE_PUBLISHABLE_KEY} merchantIdentifier="merchant.com.ventally">
        <Provider store={store}>
          <PersistGate loading={null} persistor={persistor} onBeforeLift={onBeforeLift}>
            <AppContent />
          </PersistGate>
        </Provider>
      </StripeProvider>
    </ErrorBoundary>
  );
}

export default App;
