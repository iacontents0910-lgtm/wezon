import React, { useEffect, useState } from "react";
import { View, ActivityIndicator } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import { LogBox } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as Font from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { QueryClientProvider } from "@tanstack/react-query";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ErrorBoundary } from "@/src/components/error-boundary";
import { queryClient } from "@/src/query-client";
import { AuthProvider, useAuth } from "@/src/auth";
import { ToastProvider } from "@/src/components/ui";
import { LegalGate } from "@/src/components/LegalGate";
import { useTheme } from "@/src/theme";

LogBox.ignoreAllLogs(true);
SplashScreen.preventAutoHideAsync().catch(() => {});

const FONT_BASE = "https://cdn.jsdelivr.net/fontsource/fonts";

async function loadFonts() {
  try {
    await Font.loadAsync({
      Inter: { uri: `${FONT_BASE}/inter@latest/latin-400-normal.ttf` },
      InterMedium: { uri: `${FONT_BASE}/inter@latest/latin-500-normal.ttf` },
      InterBold: { uri: `${FONT_BASE}/inter@latest/latin-700-normal.ttf` },
      Bricolage: { uri: `${FONT_BASE}/bricolage-grotesque@latest/latin-700-normal.ttf` },
      BricolageBold: { uri: `${FONT_BASE}/bricolage-grotesque@latest/latin-800-normal.ttf` },
      MaterialDesignIcons: require("@react-native-vector-icons/material-design-icons/fonts/MaterialDesignIcons.ttf"),
    });
  } catch {
    try {
      await Font.loadAsync({
        MaterialDesignIcons: require("@react-native-vector-icons/material-design-icons/fonts/MaterialDesignIcons.ttf"),
      });
    } catch {}
  }
}

function Gate() {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const { colors, scheme } = useTheme();

  useEffect(() => {
    if (loading) return;
    const inAuth = segments[0] === "(auth)";
    const seg = segments[0] as string;
    const isPublic = inAuth || ["legal", "invitation", "verification-2fa"].includes(seg);
    if (!user && !isPublic) router.replace("/(auth)/login");
    else if (user?.mfa_setup_required && seg !== "deux-facteurs") router.replace("/deux-facteurs");
    else if (user && (inAuth || seg === "verification-2fa")) router.replace("/(tabs)");
  }, [user, loading, segments, router]);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={colors.brandPrimary} size="large" />
      </View>
    );
  }
  return (
    <>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }} />
      <LegalGate />
    </>
  );
}

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    (async () => {
      await loadFonts();
      setReady(true);
      SplashScreen.hideAsync().catch(() => {});
    })();
  }, []);

  if (!ready) return null;

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <QueryClientProvider client={queryClient}>
            <KeyboardProvider>
              <AuthProvider>
                <ToastProvider>
                  <Gate />
                </ToastProvider>
              </AuthProvider>
            </KeyboardProvider>
          </QueryClientProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}
