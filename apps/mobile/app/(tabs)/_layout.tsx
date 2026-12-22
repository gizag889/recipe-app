import React from "react";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { eq } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";
import { db } from "@/db/client";
import { shoppingItems } from "@/db/schema";
import { colors } from "@/constants/theme";

export default function TabsLayout() {
  const { data: uncheckedRows = [] } = useLiveQuery(
    db
      .select({ id: shoppingItems.id })
      .from(shoppingItems)
      .where(eq(shoppingItems.isChecked, false))
  );

  const uncheckedCount = uncheckedRows.length;

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: "700" },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "レシピ",
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="book-outline"
              size={size}
              color={typeof color === "string" ? color : colors.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="shopping"
        options={{
          title: "買い物リスト",
          tabBarBadge: uncheckedCount > 0 ? uncheckedCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.accent,
            color: colors.accentText,
            fontWeight: "700",
            fontSize: 11,
          },
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="cart-outline"
              size={size}
              color={typeof color === "string" ? color : colors.textMuted}
            />
          ),
        }}
      />
    </Tabs>
  );
}
