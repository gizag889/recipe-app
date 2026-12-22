import React, { useEffect } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMigrations } from "drizzle-orm/expo-sqlite/migrator";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { db } from "@/db/client";
import migrations from "@/drizzle/migrations";
import { colors } from "@/constants/theme";
import { initNotifications } from "@/lib/notifications";

export default function RootLayout() {
  const { success, error } = useMigrations(db, migrations);

  useEffect(() => {
    initNotifications().catch(() => {});
  }, []);

  if (error) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <View style={styles.center}>
          <Text style={styles.errorTitle}>データベース初期化エラー</Text>
          <Text style={styles.errorBody}>{error.message}</Text>
        </View>
      </SafeAreaProvider>
    );
  }

  if (!success) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={styles.loadingText}>データベースを準備中...</Text>
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: "700" },
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="import"
          options={{
            presentation: "modal",
            title: "レシピを取り込む",
          }}
        />
        <Stack.Screen
          name="recipe/[id]"
          options={{
            title: "レシピ詳細",
          }}
        />
      </Stack>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  loadingText: {
    color: colors.textMuted,
    fontSize: 14,
  },
  errorTitle: {
    color: colors.danger,
    fontSize: 17,
    fontWeight: "700",
  },
  errorBody: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: "center",
  },
});
