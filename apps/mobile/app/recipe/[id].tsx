import React, { useState } from "react";
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useKeepAwake } from "expo-keep-awake";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { asc, eq } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";
import { db } from "@/db/client";
import {
  ingredients as ingredientsTable,
  recipes as recipesTable,
  steps as stepsTable,
  type IngredientRow,
} from "@/db/schema";
import { deleteRecipe } from "@/db/repositories/recipe";
import { addIngredientsToShoppingList } from "@/db/repositories/shopping";
import { useCookingTimers } from "@/hooks/useCookingTimers";
import { TimerBadge } from "@/components/recipe/TimerBadge";
import { IngredientPickerSheet } from "@/components/recipe/IngredientPickerSheet";
import { categoryColors, colors, radius, spacing } from "@/constants/theme";

export default function RecipeDetailScreen() {
  useKeepAwake();

  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const recipeId = typeof params.id === "string" ? params.id : "";

  const [prepCheckedIds, setPrepCheckedIds] = useState<Set<string>>(new Set());
  const [showRawMemo, setShowRawMemo] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);

  const { data: recipeRows = [] } = useLiveQuery(
    db.select().from(recipesTable).where(eq(recipesTable.id, recipeId)),
    [recipeId]
  );

  const { data: ingredientRows = [] } = useLiveQuery(
    db
      .select()
      .from(ingredientsTable)
      .where(eq(ingredientsTable.recipeId, recipeId))
      .orderBy(asc(ingredientsTable.sortOrder)),
    [recipeId]
  );

  const { data: stepRows = [] } = useLiveQuery(
    db
      .select()
      .from(stepsTable)
      .where(eq(stepsTable.recipeId, recipeId))
      .orderBy(asc(stepsTable.order)),
    [recipeId]
  );

  const recipe = recipeRows[0];
  const { timers, startTimer, pauseTimer, resetTimer } =
    useCookingTimers(stepRows);

  const togglePrepCheck = (id: string) => {
    setPrepCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    Haptics.selectionAsync().catch(() => {});
  };

  const handleConfirmShoppingAdd = async (selected: IngredientRow[]) => {
    if (!recipe) return;
    await addIngredientsToShoppingList(recipe.id, recipe.title, selected);
    setPickerVisible(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {}
    );
    Alert.alert(
      "追加しました",
      `${selected.length}件の材料を買い物リストに追加しました。`
    );
  };

  const handleDelete = () => {
    if (!recipe) return;
    Alert.alert(
      "レシピを削除",
      `「${recipe.title}」を削除しますか？この操作は取り消せません。`,
      [
        { text: "キャンセル", style: "cancel" },
        {
          text: "削除",
          style: "destructive",
          onPress: async () => {
            await deleteRecipe(recipe.id);
            router.back();
          },
        },
      ]
    );
  };

  const handleOpenSourceUrl = async () => {
    if (!recipe?.sourceUrl) return;
    try {
      await Linking.openURL(recipe.sourceUrl);
    } catch {
      Alert.alert("エラー", "元のページを開けませんでした。");
    }
  };

  const getDomainLabel = (url: string): string => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return url;
    }
  };

  if (!recipe) {
    return (
      <View style={styles.emptyState}>
        <Stack.Screen options={{ title: "レシピ詳細" }} />
        <Text style={styles.emptyText}>レシピが見つかりませんでした。</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          title: recipe.title,
          headerRight: () => (
            <Pressable
              onPress={() =>
                router.push(`/import?mode=edit&recipeId=${recipe.id}`)
              }
              hitSlop={10}
            >
              <Ionicons name="create-outline" size={22} color={colors.accent} />
            </Pressable>
          ),
        }}
      />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* タイトル・メタ情報 */}
        <View style={styles.heroCard}>
          <Text style={styles.title}>{recipe.title}</Text>
          <View style={styles.metaRow}>
            {recipe.prepTimeMinutes != null ? (
              <View style={styles.metaChip}>
                <Ionicons
                  name="time-outline"
                  size={15}
                  color={colors.textSecondary}
                />
                <Text style={styles.metaText}>{recipe.prepTimeMinutes}分</Text>
              </View>
            ) : null}
            {recipe.servings != null ? (
              <View style={styles.metaChip}>
                <Ionicons
                  name="people-outline"
                  size={15}
                  color={colors.textSecondary}
                />
                <Text style={styles.metaText}>{recipe.servings}人前</Text>
              </View>
            ) : null}
            <View style={styles.metaChip}>
              <Ionicons name="sunny-outline" size={14} color={colors.accent} />
              <Text style={styles.awakeText}>画面オン維持中</Text>
            </View>
          </View>

          {recipe.tags && recipe.tags.length > 0 ? (
            <View style={styles.tagRow}>
              {recipe.tags.map((tag) => (
                <View key={tag} style={styles.tagChip}>
                  <Text style={styles.tagText}>#{tag}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {recipe.sourceUrl ? (
            <Pressable
              style={styles.sourceUrlBtn}
              onPress={handleOpenSourceUrl}
            >
              <Ionicons name="open-outline" size={15} color={colors.accent} />
              <Text style={styles.sourceUrlText} numberOfLines={1}>
                元のレシピページを開く（{getDomainLabel(recipe.sourceUrl)}）
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* 下書きバナー */}
        {recipe.isDraft ? (
          <View style={styles.draftBanner}>
            <View style={styles.draftBannerHeader}>
              <Ionicons name="document-text" size={18} color={colors.warm} />
              <Text style={styles.draftBannerTitle}>下書き保存中</Text>
            </View>
            <Text style={styles.draftBannerBody}>
              オンライン時にAIで解析すると、材料・手順・タイマーを自動整理できます。
            </Text>
            <Pressable
              style={styles.draftParseBtn}
              onPress={() =>
                router.push(`/import?mode=reparse&recipeId=${recipe.id}`)
              }
            >
              <Ionicons name="sparkles" size={16} color={colors.accentText} />
              <Text style={styles.draftParseBtnText}>この原文をAI解析</Text>
            </Pressable>
          </View>
        ) : null}

        {/* 材料セクション */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              材料（{ingredientRows.length}）
            </Text>
            {ingredientRows.length > 0 ? (
              <Pressable
                style={styles.addShoppingBtn}
                onPress={() => setPickerVisible(true)}
              >
                <Ionicons name="cart-outline" size={15} color={colors.accent} />
                <Text style={styles.addShoppingText}>買い物リストに追加</Text>
              </Pressable>
            ) : null}
          </View>

          {ingredientRows.length === 0 ? (
            <Text style={styles.emptySection}>材料が登録されていません。</Text>
          ) : (
            ingredientRows.map((item) => {
              const checked = prepCheckedIds.has(item.id);
              const catStyle = categoryColors[item.category];
              return (
                <Pressable
                  key={item.id}
                  style={styles.ingredientRow}
                  onPress={() => togglePrepCheck(item.id)}
                >
                  <Ionicons
                    name={
                      checked
                        ? "checkmark-circle"
                        : "ellipse-outline"
                    }
                    size={21}
                    color={checked ? colors.accent : colors.textMuted}
                  />
                  <View style={styles.ingredientBody}>
                    <View style={styles.ingredientTop}>
                      <Text
                        style={[
                          styles.ingredientName,
                          checked && styles.strikethrough,
                        ]}
                      >
                        {item.name}
                      </Text>
                      <Text style={styles.ingredientAmount}>
                        {item.amount}
                        {item.unit ?? ""}
                      </Text>
                    </View>
                    <View style={styles.ingredientMeta}>
                      <View
                        style={[
                          styles.categoryBadge,
                          { backgroundColor: catStyle.bg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.categoryBadgeText,
                            { color: catStyle.text },
                          ]}
                        >
                          {item.category}
                        </Text>
                      </View>
                      {item.note ? (
                        <Text style={styles.ingredientNote}>{item.note}</Text>
                      ) : null}
                    </View>
                  </View>
                </Pressable>
              );
            })
          )}
        </View>

        {/* 手順セクション */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>調理手順（{stepRows.length}）</Text>
          {stepRows.length === 0 ? (
            <Text style={styles.emptySection}>手順が登録されていません。</Text>
          ) : (
            stepRows.map((step) => (
              <View key={step.id} style={styles.stepRow}>
                <View style={styles.stepBadge}>
                  <Text style={styles.stepBadgeText}>{step.order}</Text>
                </View>
                <View style={styles.stepBody}>
                  <Text style={styles.stepText}>{step.instruction}</Text>
                  {step.timerSeconds && step.timerSeconds > 0 ? (
                    <TimerBadge
                      durationSeconds={step.timerSeconds}
                      state={timers[step.id]}
                      onStart={() => startTimer(step)}
                      onPause={() => pauseTimer(step.id)}
                      onReset={() => resetTimer(step.id, step.timerSeconds!)}
                    />
                  ) : null}
                </View>
              </View>
            ))
          )}
        </View>

        {/* 原文メモ */}
        <View style={styles.card}>
          <Pressable
            style={styles.sectionHeader}
            onPress={() => setShowRawMemo((prev) => !prev)}
          >
            <Text style={styles.sectionTitle}>保存された原文メモ</Text>
            <Ionicons
              name={showRawMemo ? "chevron-up" : "chevron-down"}
              size={18}
              color={colors.textMuted}
            />
          </Pressable>
          {showRawMemo || recipe.isDraft ? (
            <Text style={styles.rawMemo}>
              {recipe.rawMemo || "（原文メモなし）"}
            </Text>
          ) : null}
        </View>

        {/* 操作ボタン群 */}
        <View style={styles.actionsCard}>
          <Pressable
            style={styles.actionBtn}
            onPress={() =>
              router.push(`/import?mode=edit&recipeId=${recipe.id}`)
            }
          >
            <Ionicons name="create-outline" size={18} color={colors.text} />
            <Text style={styles.actionBtnText}>手動で編集</Text>
          </Pressable>
          <Pressable
            style={styles.actionBtn}
            onPress={() =>
              router.push(`/import?mode=reparse&recipeId=${recipe.id}`)
            }
          >
            <Ionicons name="sparkles-outline" size={18} color={colors.accent} />
            <Text style={[styles.actionBtnText, { color: colors.accent }]}>
              原文をAI再解析
            </Text>
          </Pressable>
          <Pressable
            style={[styles.actionBtn, styles.deleteBtn]}
            onPress={handleDelete}
          >
            <Ionicons name="trash-outline" size={18} color={colors.danger} />
            <Text style={[styles.actionBtnText, { color: colors.danger }]}>
              レシピを削除
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      <IngredientPickerSheet
        visible={pickerVisible}
        ingredients={ingredientRows}
        onClose={() => setPickerVisible(false)}
        onConfirm={handleConfirmShoppingAdd}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  emptyState: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xxl,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 15,
  },
  scrollContent: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl * 2,
  },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "800",
    lineHeight: 30,
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
    alignItems: "center",
  },
  metaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  metaText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  awakeText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "600",
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  tagChip: {
    backgroundColor: colors.accentDim,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  tagText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "600",
  },
  sourceUrlBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  sourceUrlText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: "600",
    maxWidth: 280,
  },
  draftBanner: {
    backgroundColor: colors.warmDim,
    borderWidth: 1,
    borderColor: colors.warm,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  draftBannerHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  draftBannerTitle: {
    color: colors.warm,
    fontSize: 15,
    fontWeight: "700",
  },
  draftBannerBody: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  draftParseBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    backgroundColor: colors.warm,
    paddingVertical: 11,
    borderRadius: radius.md,
    marginTop: spacing.xs,
  },
  draftParseBtnText: {
    color: colors.accentText,
    fontSize: 14,
    fontWeight: "800",
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
  },
  addShoppingBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.accentDim,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  addShoppingText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "700",
  },
  emptySection: {
    color: colors.textMuted,
    fontSize: 14,
  },
  ingredientRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  ingredientBody: {
    flex: 1,
    gap: 4,
  },
  ingredientTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  ingredientName: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  ingredientAmount: {
    color: colors.warm,
    fontSize: 14,
    fontWeight: "700",
  },
  strikethrough: {
    textDecorationLine: "line-through",
    color: colors.textMuted,
  },
  ingredientMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.sm,
  },
  categoryBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  categoryBadgeText: {
    fontSize: 10,
    fontWeight: "700",
  },
  ingredientNote: {
    color: colors.textMuted,
    fontSize: 12,
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    paddingVertical: 6,
  },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.accentDim,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  stepBadgeText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: "800",
  },
  stepBody: {
    flex: 1,
  },
  stepText: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 23,
  },
  rawMemo: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 21,
    backgroundColor: colors.bg,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  actionsCard: {
    gap: spacing.sm,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 13,
  },
  deleteBtn: {
    borderColor: colors.dangerDim,
    backgroundColor: colors.dangerDim,
  },
  actionBtnText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
});
