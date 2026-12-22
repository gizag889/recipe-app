import React, { useMemo, useState } from "react";
import {
  Alert,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";
import { INGREDIENT_CATEGORIES, type IngredientCategory } from "@recipe/shared";
import {
  addManualShoppingItem,
  buildShoppingItemsQuery,
  clearCheckedShoppingItems,
  deleteShoppingItem,
  toggleShoppingItem,
} from "@/db/repositories/shopping";
import type { ShoppingItemRow } from "@/db/schema";
import { AddShoppingItemModal } from "@/components/shopping/AddShoppingItemModal";
import { categoryColors, colors, radius, spacing } from "@/constants/theme";

type ShoppingSection = {
  category: IngredientCategory;
  data: ShoppingItemRow[];
};

export default function ShoppingListScreen() {
  const [modalVisible, setModalVisible] = useState(false);

  const { data: items = [] } = useLiveQuery(buildShoppingItemsQuery());

  const checkedCount = useMemo(
    () => items.filter((item) => item.isChecked).length,
    [items]
  );

  const sections = useMemo<ShoppingSection[]>(() => {
    const grouped = new Map<IngredientCategory, ShoppingItemRow[]>();
    for (const item of items) {
      const bucket = grouped.get(item.category) ?? [];
      bucket.push(item);
      grouped.set(item.category, bucket);
    }

    return INGREDIENT_CATEGORIES.filter((cat) => grouped.has(cat)).map(
      (cat) => ({
        category: cat,
        data: grouped.get(cat) ?? [],
      })
    );
  }, [items]);

  const handleToggle = async (item: ShoppingItemRow) => {
    await toggleShoppingItem(item.id, !item.isChecked);
    Haptics.selectionAsync().catch(() => {});
  };

  const handleClearChecked = () => {
    if (checkedCount === 0) return;
    Alert.alert(
      "チェック済みを削除",
      `チェック済みの ${checkedCount} 件を買い物リストから削除しますか？`,
      [
        { text: "キャンセル", style: "cancel" },
        {
          text: "削除",
          style: "destructive",
          onPress: async () => {
            await clearCheckedShoppingItems();
            Haptics.notificationAsync(
              Haptics.NotificationFeedbackType.Success
            ).catch(() => {});
          },
        },
      ]
    );
  };

  const handleDeleteSingle = async (itemId: string) => {
    await deleteShoppingItem(itemId);
    Haptics.selectionAsync().catch(() => {});
  };

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <Text style={styles.summary}>
          残り {items.length - checkedCount} 件 / 合計 {items.length} 件
        </Text>
        <View style={styles.toolbarActions}>
          {checkedCount > 0 ? (
            <Pressable
              style={styles.clearBtn}
              onPress={handleClearChecked}
            >
              <Ionicons name="trash-outline" size={14} color={colors.danger} />
              <Text style={styles.clearBtnText}>
                済を削除({checkedCount})
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            style={styles.addBtn}
            onPress={() => setModalVisible(true)}
          >
            <Ionicons name="add" size={16} color={colors.accentText} />
            <Text style={styles.addBtnText}>手動追加</Text>
          </Pressable>
        </View>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={
          sections.length === 0 ? styles.emptyList : styles.listContent
        }
        renderSectionHeader={({ section }) => {
          const catStyle = categoryColors[section.category];
          return (
            <View style={styles.sectionHeader}>
              <View style={[styles.sectionDot, { backgroundColor: catStyle.text }]} />
              <Text style={[styles.sectionTitle, { color: catStyle.text }]}>
                {section.category}
              </Text>
              <Text style={styles.sectionCount}>{section.data.length}</Text>
            </View>
          );
        }}
        renderItem={({ item }) => (
          <View
            style={[
              styles.itemRow,
              item.isChecked && styles.itemRowChecked,
            ]}
          >
            <Pressable
              style={styles.itemMain}
              onPress={() => handleToggle(item)}
            >
              <Ionicons
                name={item.isChecked ? "checkbox" : "square-outline"}
                size={22}
                color={item.isChecked ? colors.accent : colors.textMuted}
              />
              <View style={styles.itemInfo}>
                <View style={styles.itemTitleRow}>
                  <Text
                    style={[
                      styles.itemName,
                      item.isChecked && styles.strikethrough,
                    ]}
                  >
                    {item.name}
                  </Text>
                  <Text
                    style={[
                      styles.itemAmount,
                      item.isChecked && styles.strikethrough,
                    ]}
                  >
                    {item.amount}
                    {item.unit ?? ""}
                  </Text>
                </View>
                {item.recipeTitle ? (
                  <View style={styles.sourceBadge}>
                    <Ionicons
                      name="book-outline"
                      size={11}
                      color={colors.textMuted}
                    />
                    <Text style={styles.sourceText} numberOfLines={1}>
                      {item.recipeTitle}
                    </Text>
                  </View>
                ) : null}
              </View>
            </Pressable>

            <Pressable
              onPress={() => handleDeleteSingle(item.id)}
              hitSlop={8}
              style={styles.deleteIconBtn}
            >
              <Ionicons
                name="close"
                size={18}
                color={colors.textMuted}
              />
            </Pressable>
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons
              name="cart-outline"
              size={48}
              color={colors.borderLight}
            />
            <Text style={styles.emptyTitle}>買い物リストは空です</Text>
            <Text style={styles.emptySubtitle}>
              レシピ詳細から材料を選択して追加するか、「手動追加」ボタンから登録できます。
            </Text>
          </View>
        }
      />

      <AddShoppingItemModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onAdd={addManualShoppingItem}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  summary: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  toolbarActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  clearBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.dangerDim,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  clearBtnText: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: "700",
  },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.accent,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  addBtnText: {
    color: colors.accentText,
    fontSize: 12,
    fontWeight: "800",
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: "center",
    padding: spacing.xxl,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  sectionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  sectionCount: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
    paddingRight: spacing.sm,
  },
  itemRowChecked: {
    opacity: 0.65,
    backgroundColor: colors.bg,
  },
  itemMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  itemInfo: {
    flex: 1,
    gap: 4,
  },
  itemTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  itemName: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  itemAmount: {
    color: colors.warm,
    fontSize: 14,
    fontWeight: "700",
  },
  strikethrough: {
    textDecorationLine: "line-through",
    color: colors.textMuted,
  },
  sourceBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  sourceText: {
    color: colors.textMuted,
    fontSize: 11,
  },
  deleteIconBtn: {
    padding: 6,
  },
  emptyState: {
    alignItems: "center",
    gap: spacing.sm,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
    marginTop: spacing.sm,
  },
  emptySubtitle: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 21,
  },
});
