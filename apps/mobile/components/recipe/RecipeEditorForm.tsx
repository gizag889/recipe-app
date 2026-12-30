import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  INGREDIENT_CATEGORIES,
  RecipeSchema,
  normalizeParsedRecipe,
  type IngredientCategory,
  type ParsedIngredient,
  type ParsedRecipe,
  type ParsedStep,
} from "@recipe/shared";
import { colors, radius, spacing } from "@/constants/theme";

type RecipeEditorFormProps = {
  initialValue: ParsedRecipe;
  rawMemo: string;
  initialSourceUrl?: string | null;
  importedNotice?: string | null;
  submitLabel: string;
  isSubmitting?: boolean;
  onSubmit: (
    value: ParsedRecipe,
    meta: { sourceUrl: string | null }
  ) => Promise<void> | void;
  onCancel?: () => void;
};

type EditableIngredient = ParsedIngredient & { localKey: string };
type EditableStep = ParsedStep & { localKey: string };

const TIMER_PRESETS = [
  { label: "1分", seconds: 60 },
  { label: "3分", seconds: 180 },
  { label: "5分", seconds: 300 },
  { label: "10分", seconds: 600 },
];

let keyCounter = 0;
function nextKey(prefix: string): string {
  keyCounter += 1;
  return `${prefix}-${Date.now()}-${keyCounter}`;
}

export function RecipeEditorForm({
  initialValue,
  rawMemo,
  initialSourceUrl = null,
  importedNotice = null,
  submitLabel,
  isSubmitting = false,
  onSubmit,
  onCancel,
}: RecipeEditorFormProps) {
  const [title, setTitle] = useState(initialValue.title);
  const [sourceUrlText, setSourceUrlText] = useState(initialSourceUrl ?? "");
  const [servingsText, setServingsText] = useState(
    initialValue.servings != null ? String(initialValue.servings) : ""
  );
  const [prepTimeText, setPrepTimeText] = useState(
    initialValue.prepTimeMinutes != null
      ? String(initialValue.prepTimeMinutes)
      : ""
  );
  const [ingredients, setIngredients] = useState<EditableIngredient[]>(() =>
    initialValue.ingredients.map((item) => ({
      ...item,
      localKey: nextKey("ing"),
    }))
  );
  const [steps, setSteps] = useState<EditableStep[]>(() =>
    initialValue.steps.map((step, index) => ({
      ...step,
      order: index + 1,
      localKey: nextKey("step"),
    }))
  );
  const [tags, setTags] = useState<string[]>(initialValue.tags);
  const [tagInput, setTagInput] = useState("");
  const [showRawMemo, setShowRawMemo] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const updateIngredient = (
    localKey: string,
    patch: Partial<ParsedIngredient>
  ) => {
    setIngredients((prev) =>
      prev.map((item) =>
        item.localKey === localKey ? { ...item, ...patch } : item
      )
    );
  };

  const addIngredient = () => {
    setIngredients((prev) => [
      ...prev,
      {
        localKey: nextKey("ing"),
        name: "",
        amount: "",
        unit: null,
        category: "その他",
        note: null,
      },
    ]);
  };

  const removeIngredient = (localKey: string) => {
    setIngredients((prev) => prev.filter((item) => item.localKey !== localKey));
  };

  const updateStep = (localKey: string, patch: Partial<ParsedStep>) => {
    setSteps((prev) =>
      prev.map((step) =>
        step.localKey === localKey ? { ...step, ...patch } : step
      )
    );
  };

  const addStep = () => {
    setSteps((prev) => [
      ...prev,
      {
        localKey: nextKey("step"),
        order: prev.length + 1,
        instruction: "",
        timerSeconds: null,
      },
    ]);
  };

  const moveStep = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= steps.length) return;
    setSteps((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next.map((s, idx) => ({ ...s, order: idx + 1 }));
    });
  };

  const removeStep = (localKey: string) => {
    setSteps((prev) =>
      prev
        .filter((step) => step.localKey !== localKey)
        .map((s, idx) => ({ ...s, order: idx + 1 }))
    );
  };

  const handleAddTag = () => {
    const nextTag = tagInput.trim();
    if (!nextTag) return;
    if (tags.includes(nextTag)) {
      setTagInput("");
      return;
    }
    if (tags.length >= 5) {
      setErrorMessage("タグは最大5個まで登録できます。");
      return;
    }
    setTags((prev) => [...prev, nextTag]);
    setTagInput("");
    setErrorMessage(null);
  };

  const handleRemoveTag = (tag: string) => {
    setTags((prev) => prev.filter((t) => t !== tag));
  };

  const handleSave = async () => {
    setErrorMessage(null);

    const parsedServings = servingsText.trim()
      ? Number(servingsText.trim())
      : null;
    if (
      parsedServings !== null &&
      (!Number.isFinite(parsedServings) || parsedServings <= 0)
    ) {
      setErrorMessage("人数は正の数値で入力してください。");
      return;
    }

    const parsedPrepTime = prepTimeText.trim()
      ? Number(prepTimeText.trim())
      : null;
    if (
      parsedPrepTime !== null &&
      (!Number.isInteger(parsedPrepTime) || parsedPrepTime <= 0)
    ) {
      setErrorMessage("調理時間は正の整数（分）で入力してください。");
      return;
    }

    const cleanedIngredients = ingredients
      .filter((item) => item.name.trim().length > 0)
      .map(({ localKey: _k, ...item }) => ({
        name: item.name.trim(),
        amount: item.amount.trim(),
        unit: item.unit?.trim() || null,
        category: item.category,
        note: item.note?.trim() || null,
      }));

    const cleanedSteps = steps
      .filter((step) => step.instruction.trim().length > 0)
      .map(({ localKey: _k, ...step }, index) => ({
        order: index + 1,
        instruction: step.instruction.trim(),
        timerSeconds:
          step.timerSeconds && step.timerSeconds > 0
            ? Math.round(step.timerSeconds)
            : null,
      }));

    const candidate = {
      title: title.trim(),
      servings: parsedServings,
      prepTimeMinutes: parsedPrepTime,
      ingredients: cleanedIngredients,
      steps: cleanedSteps,
      tags,
    };

    const validated = RecipeSchema.safeParse(candidate);
    if (!validated.success) {
      const firstIssue = validated.error.issues[0];
      setErrorMessage(
        firstIssue?.path[0] === "title"
          ? "レシピ名を入力してください。"
          : `入力内容を確認してください: ${firstIssue?.message ?? ""}`
      );
      return;
    }

    await onSubmit(normalizeParsedRecipe(validated.data), {
      sourceUrl: sourceUrlText.trim() || null,
    });
  };

  return (
    <View style={styles.wrapper}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {importedNotice ? (
          <View style={styles.noticeBanner}>
            <Ionicons name="checkmark-circle" size={18} color={colors.accent} />
            <Text style={styles.noticeText}>{importedNotice}</Text>
          </View>
        ) : null}

        {errorMessage ? (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={18} color={colors.danger} />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {/* 基本情報 */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>基本情報</Text>
          <Text style={styles.label}>レシピ名 *</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="例: 鶏の照り焼き"
            placeholderTextColor={colors.textMuted}
          />

          <View style={styles.row}>
            <View style={styles.flex1}>
              <Text style={styles.label}>人数（人前）</Text>
              <TextInput
                style={styles.input}
                value={servingsText}
                onChangeText={setServingsText}
                keyboardType="decimal-pad"
                placeholder="例: 2"
                placeholderTextColor={colors.textMuted}
              />
            </View>
            <View style={styles.flex1}>
              <Text style={styles.label}>調理時間（分）</Text>
              <TextInput
                style={styles.input}
                value={prepTimeText}
                onChangeText={setPrepTimeText}
                keyboardType="number-pad"
                placeholder="例: 15"
                placeholderTextColor={colors.textMuted}
              />
            </View>
          </View>

          <Text style={styles.label}>出典URL（任意）</Text>
          <TextInput
            style={styles.input}
            value={sourceUrlText}
            onChangeText={setSourceUrlText}
            placeholder="https://..."
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
        </View>

        {/* タグ */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>タグ（最大5個）</Text>
          <View style={styles.tagList}>
            {tags.map((tag) => (
              <Pressable
                key={tag}
                style={styles.tagChip}
                onPress={() => handleRemoveTag(tag)}
              >
                <Text style={styles.tagChipText}>#{tag}</Text>
                <Ionicons name="close" size={14} color={colors.accent} />
              </Pressable>
            ))}
          </View>
          {tags.length < 5 ? (
            <View style={styles.row}>
              <TextInput
                style={[styles.input, styles.flex1]}
                value={tagInput}
                onChangeText={setTagInput}
                placeholder="例: 時短、和食、作り置き"
                placeholderTextColor={colors.textMuted}
                onSubmitEditing={handleAddTag}
                returnKeyType="done"
              />
              <Pressable style={styles.smallButton} onPress={handleAddTag}>
                <Text style={styles.smallButtonText}>追加</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        {/* 材料 */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              材料（{ingredients.length}）
            </Text>
            <Pressable style={styles.inlineAddBtn} onPress={addIngredient}>
              <Ionicons name="add" size={16} color={colors.accent} />
              <Text style={styles.inlineAddText}>追加</Text>
            </Pressable>
          </View>

          {ingredients.length === 0 ? (
            <Text style={styles.emptyHint}>
              材料がまだありません。「追加」ボタンから入力できます。
            </Text>
          ) : null}

          {ingredients.map((item, idx) => (
            <View key={item.localKey} style={styles.subCard}>
              <View style={styles.subCardHeader}>
                <Text style={styles.subIndex}>材料 {idx + 1}</Text>
                <Pressable
                  onPress={() => removeIngredient(item.localKey)}
                  hitSlop={8}
                >
                  <Ionicons
                    name="trash-outline"
                    size={18}
                    color={colors.danger}
                  />
                </Pressable>
              </View>

              <TextInput
                style={styles.input}
                value={item.name}
                onChangeText={(v) =>
                  updateIngredient(item.localKey, { name: v })
                }
                placeholder="材料名（例: 鶏もも肉）"
                placeholderTextColor={colors.textMuted}
              />

              <View style={styles.row}>
                <TextInput
                  style={[styles.input, styles.flex1]}
                  value={item.amount}
                  onChangeText={(v) =>
                    updateIngredient(item.localKey, { amount: v })
                  }
                  placeholder="分量（例: 300, 適量, 1/2）"
                  placeholderTextColor={colors.textMuted}
                />
                <TextInput
                  style={[styles.input, styles.unitInput]}
                  value={item.unit ?? ""}
                  onChangeText={(v) =>
                    updateIngredient(item.localKey, { unit: v || null })
                  }
                  placeholder="単位"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              <TextInput
                style={styles.input}
                value={item.note ?? ""}
                onChangeText={(v) =>
                  updateIngredient(item.localKey, { note: v || null })
                }
                placeholder="補足・下処理（任意）"
                placeholderTextColor={colors.textMuted}
              />

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.categoryRow}
              >
                {INGREDIENT_CATEGORIES.map((category: IngredientCategory) => {
                  const selected = item.category === category;
                  return (
                    <Pressable
                      key={category}
                      style={[
                        styles.categoryChip,
                        selected && styles.categoryChipSelected,
                      ]}
                      onPress={() =>
                        updateIngredient(item.localKey, { category })
                      }
                    >
                      <Text
                        style={[
                          styles.categoryChipText,
                          selected && styles.categoryChipTextSelected,
                        ]}
                      >
                        {category}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ))}
        </View>

        {/* 手順 */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>調理手順（{steps.length}）</Text>
            <Pressable style={styles.inlineAddBtn} onPress={addStep}>
              <Ionicons name="add" size={16} color={colors.accent} />
              <Text style={styles.inlineAddText}>追加</Text>
            </Pressable>
          </View>

          {steps.length === 0 ? (
            <Text style={styles.emptyHint}>
              手順がまだありません。「追加」ボタンから入力できます。
            </Text>
          ) : null}

          {steps.map((step, idx) => (
            <View key={step.localKey} style={styles.subCard}>
              <View style={styles.subCardHeader}>
                <Text style={styles.subIndex}>手順 {idx + 1}</Text>
                <View style={styles.stepActions}>
                  <Pressable
                    onPress={() => moveStep(idx, -1)}
                    disabled={idx === 0}
                    hitSlop={8}
                  >
                    <Ionicons
                      name="arrow-up"
                      size={18}
                      color={idx === 0 ? colors.borderLight : colors.textMuted}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => moveStep(idx, 1)}
                    disabled={idx === steps.length - 1}
                    hitSlop={8}
                  >
                    <Ionicons
                      name="arrow-down"
                      size={18}
                      color={
                        idx === steps.length - 1
                          ? colors.borderLight
                          : colors.textMuted
                      }
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => removeStep(step.localKey)}
                    hitSlop={8}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={18}
                      color={colors.danger}
                    />
                  </Pressable>
                </View>
              </View>

              <TextInput
                style={[styles.input, styles.multilineInput]}
                value={step.instruction}
                onChangeText={(v) =>
                  updateStep(step.localKey, { instruction: v })
                }
                placeholder="このステップの調理手順を入力"
                placeholderTextColor={colors.textMuted}
                multiline
              />

              <View style={styles.timerRow}>
                <Ionicons
                  name="timer-outline"
                  size={16}
                  color={colors.textMuted}
                />
                <Text style={styles.timerLabel}>タイマー（秒）:</Text>
                <TextInput
                  style={[styles.input, styles.timerInput]}
                  value={step.timerSeconds ? String(step.timerSeconds) : ""}
                  onChangeText={(v) => {
                    const numeric = v.replace(/[^0-9]/g, "");
                    updateStep(step.localKey, {
                      timerSeconds: numeric ? Number(numeric) : null,
                    });
                  }}
                  keyboardType="number-pad"
                  placeholder="なし"
                  placeholderTextColor={colors.textMuted}
                />
                {step.timerSeconds ? (
                  <Pressable
                    onPress={() =>
                      updateStep(step.localKey, { timerSeconds: null })
                    }
                    hitSlop={8}
                  >
                    <Ionicons
                      name="close-circle"
                      size={18}
                      color={colors.textMuted}
                    />
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.presetRow}>
                {TIMER_PRESETS.map((preset) => (
                  <Pressable
                    key={preset.seconds}
                    style={[
                      styles.presetChip,
                      step.timerSeconds === preset.seconds &&
                        styles.presetChipActive,
                    ]}
                    onPress={() =>
                      updateStep(step.localKey, {
                        timerSeconds: preset.seconds,
                      })
                    }
                  >
                    <Text
                      style={[
                        styles.presetText,
                        step.timerSeconds === preset.seconds &&
                          styles.presetTextActive,
                      ]}
                    >
                      {preset.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </View>

        {/* 原文確認 */}
        {rawMemo.trim().length > 0 ? (
          <View style={styles.card}>
            <Pressable
              style={styles.sectionHeader}
              onPress={() => setShowRawMemo((prev) => !prev)}
            >
              <Text style={styles.sectionTitle}>原文メモと照合</Text>
              <Ionicons
                name={showRawMemo ? "chevron-up" : "chevron-down"}
                size={18}
                color={colors.textMuted}
              />
            </Pressable>
            {showRawMemo ? (
              <Text style={styles.rawMemoText}>{rawMemo}</Text>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        {onCancel ? (
          <Pressable
            style={[styles.footerBtn, styles.cancelBtn]}
            onPress={onCancel}
            disabled={isSubmitting}
          >
            <Text style={styles.cancelBtnText}>戻る</Text>
          </Pressable>
        ) : null}
        <Pressable
          style={[
            styles.footerBtn,
            styles.submitBtn,
            isSubmitting && styles.btnDisabled,
          ]}
          onPress={handleSave}
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <ActivityIndicator color={colors.accentText} size="small" />
          ) : (
            <Text style={styles.submitBtnText}>{submitLabel}</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scrollContent: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  noticeBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.accentDim,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  noticeText: {
    flex: 1,
    color: colors.accent,
    fontSize: 13,
    lineHeight: 19,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.dangerDim,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  errorText: {
    flex: 1,
    color: colors.danger,
    fontSize: 13,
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
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  label: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 4,
  },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    color: colors.text,
    fontSize: 14,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  multilineInput: {
    minHeight: 70,
    textAlignVertical: "top",
  },
  row: {
    flexDirection: "row",
    gap: spacing.sm,
    alignItems: "center",
  },
  flex1: {
    flex: 1,
  },
  unitInput: {
    width: 90,
  },
  smallButton: {
    backgroundColor: colors.accentDim,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 11,
  },
  smallButtonText: {
    color: colors.accent,
    fontWeight: "700",
    fontSize: 13,
  },
  tagList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  tagChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.accentDim,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  tagChipText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: "600",
  },
  inlineAddBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.accentDim,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  inlineAddText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: "700",
  },
  emptyHint: {
    color: colors.textMuted,
    fontSize: 13,
  },
  subCard: {
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  subCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  subIndex: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "700",
  },
  stepActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  categoryRow: {
    gap: spacing.xs,
    paddingTop: 2,
  },
  categoryChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryChipSelected: {
    backgroundColor: colors.accentDim,
    borderColor: colors.accent,
  },
  categoryChipText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  categoryChipTextSelected: {
    color: colors.accent,
  },
  timerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  timerLabel: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  timerInput: {
    width: 84,
    paddingVertical: 6,
  },
  presetRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  presetChipActive: {
    borderColor: colors.warm,
    backgroundColor: colors.warmDim,
  },
  presetText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  presetTextActive: {
    color: colors.warm,
  },
  rawMemoText: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 20,
    backgroundColor: colors.bg,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  footer: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerBtn: {
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtn: {
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cancelBtnText: {
    color: colors.text,
    fontWeight: "600",
    fontSize: 15,
  },
  submitBtn: {
    flex: 1,
    backgroundColor: colors.accent,
  },
  submitBtnText: {
    color: colors.accentText,
    fontWeight: "800",
    fontSize: 15,
  },
  btnDisabled: {
    opacity: 0.6,
  },
});
