import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import type { ParsedRecipe } from "@recipe/shared";
import { RecipeEditorForm } from "@/components/recipe/RecipeEditorForm";
import { colors, radius, spacing } from "@/constants/theme";
import {
  getRecipeWithDetails,
  saveDraftRecipe,
  saveParsedRecipe,
  updateRecipe,
} from "@/db/repositories/recipe";
import { parseRecipeMemo } from "@/lib/api";

type ImportMode = "create" | "edit" | "reparse";

const EMPTY_RECIPE: ParsedRecipe = {
  title: "",
  servings: null,
  prepTimeMinutes: null,
  ingredients: [],
  steps: [],
  tags: [],
};

export default function ImportModalScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; recipeId?: string }>();
  const mode: ImportMode =
    params.mode === "edit" || params.mode === "reparse"
      ? params.mode
      : "create";
  const recipeId =
    typeof params.recipeId === "string" ? params.recipeId : undefined;

  const [memo, setMemo] = useState("");
  const [step, setStep] = useState<"input" | "preview">(
    mode === "edit" ? "preview" : "input"
  );
  const [previewRecipe, setPreviewRecipe] = useState<ParsedRecipe | null>(null);
  const [isLoadingInitial, setIsLoadingInitial] = useState(
    mode === "edit" || mode === "reparse"
  );
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if ((mode !== "edit" && mode !== "reparse") || !recipeId) {
      setIsLoadingInitial(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const details = await getRecipeWithDetails(recipeId);
        if (cancelled) return;
        if (!details) {
          Alert.alert("エラー", "対象のレシピが見つかりませんでした。", [
            { text: "閉じる", onPress: () => router.back() },
          ]);
          return;
        }
        setMemo(details.recipe.rawMemo);
        if (mode === "edit") {
          setPreviewRecipe({
            title: details.recipe.title,
            servings: details.recipe.servings,
            prepTimeMinutes: details.recipe.prepTimeMinutes,
            tags: details.recipe.tags,
            ingredients: details.ingredients.map((item) => ({
              name: item.name,
              amount: item.amount,
              unit: item.unit,
              category: item.category,
              note: item.note,
            })),
            steps: details.steps.map((s) => ({
              order: s.order,
              instruction: s.instruction,
              timerSeconds: s.timerSeconds,
            })),
          });
          setStep("preview");
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error ? err.message : "読み込みに失敗しました。"
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingInitial(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [mode, recipeId, router]);

  const runParse = useCallback(async (text: string) => {
    setErrorMessage(null);
    const trimmed = text.trim();
    if (trimmed.length < 5) {
      setErrorMessage("5文字以上のレシピメモを入力してください。");
      return;
    }

    setIsParsing(true);
    try {
      const parsed = await parseRecipeMemo(trimmed);
      setPreviewRecipe(parsed);
      setStep("preview");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {}
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "AI解析に失敗しました。"
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
        () => {}
      );
    } finally {
      setIsParsing(false);
    }
  }, []);

  const handlePasteOnly = async () => {
    const text = await Clipboard.getStringAsync();
    if (!text.trim()) {
      setErrorMessage("クリップボードにテキストがありません。");
      return;
    }
    setMemo(text);
    setErrorMessage(null);
  };

  const handlePasteAndParse = async () => {
    const text = await Clipboard.getStringAsync();
    if (!text.trim()) {
      setErrorMessage("クリップボードにテキストがありません。");
      return;
    }
    setMemo(text);
    await runParse(text);
  };

  const handleManualCreate = () => {
    setErrorMessage(null);
    setPreviewRecipe(EMPTY_RECIPE);
    setStep("preview");
  };

  const handleSaveDraft = async () => {
    if (!memo.trim()) {
      setErrorMessage("下書き保存するメモを入力してください。");
      return;
    }

    setIsSaving(true);
    try {
      const newId = await saveDraftRecipe(memo);
      router.replace(`/recipe/${newId}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "下書き保存に失敗しました。"
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmitRecipe = async (edited: ParsedRecipe) => {
    setIsSaving(true);
    try {
      if ((mode === "edit" || mode === "reparse") && recipeId) {
        await updateRecipe(recipeId, edited, memo);
        router.back();
      } else {
        const newId = await saveParsedRecipe(edited, memo);
        router.replace(`/recipe/${newId}`);
      }
    } catch (err) {
      Alert.alert(
        "保存エラー",
        err instanceof Error ? err.message : "レシピの保存に失敗しました。"
      );
    } finally {
      setIsSaving(false);
    }
  };

  const headerTitle =
    mode === "edit"
      ? "レシピを編集"
      : mode === "reparse"
        ? step === "preview"
          ? "再解析プレビュー"
          : "原文をAI再解析"
        : step === "preview"
          ? "内容を確認・編集"
          : "レシピを取り込む";

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Stack.Screen
        options={{
          title: headerTitle,
          headerRight: () => (
            <Pressable onPress={() => router.back()} hitSlop={10}>
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          ),
        }}
      />

      {isLoadingInitial ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={styles.loadingText}>レシピを読み込み中...</Text>
        </View>
      ) : step === "preview" && previewRecipe ? (
        <RecipeEditorForm
          initialValue={previewRecipe}
          rawMemo={memo}
          submitLabel={mode === "create" ? "レシピを保存" : "変更を保存"}
          isSubmitting={isSaving}
          onSubmit={handleSubmitRecipe}
          onCancel={
            mode === "edit"
              ? () => router.back()
              : () => setStep("input")
          }
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.inputContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.infoBox}>
            <Ionicons name="sparkles" size={18} color={colors.accent} />
            <Text style={styles.infoText}>
              {mode === "reparse"
                ? "保存された原文メモをAIで再解析します。結果はプレビュー画面で確認・編集してから上書き保存されます。"
                : "メモアプリやWebからコピーした自由記述のレシピを貼り付けると、AIが材料・分量・手順・タイマーに自動整理します。"}
            </Text>
          </View>

          {mode === "create" ? (
            <View style={styles.quickActionRow}>
              <Pressable
                style={[styles.primaryBtn, styles.flex1]}
                onPress={handlePasteAndParse}
                disabled={isParsing || isSaving}
              >
                <Ionicons
                  name="clipboard-outline"
                  size={18}
                  color={colors.accentText}
                />
                <Text style={styles.primaryBtnText}>
                  貼り付けてAI解析
                </Text>
              </Pressable>
              <Pressable
                style={styles.secondaryBtn}
                onPress={handlePasteOnly}
                disabled={isParsing || isSaving}
              >
                <Text style={styles.secondaryBtnText}>貼付のみ</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={styles.memoCard}>
            <View style={styles.memoHeader}>
              <Text style={styles.memoLabel}>レシピメモ（原文）</Text>
              <Text style={styles.charCount}>{memo.length} / 10,000</Text>
            </View>
            <TextInput
              style={styles.memoInput}
              value={memo}
              onChangeText={setMemo}
              placeholder={
                "例:\n豚こまとキャベツの味噌炒め（2人分）\n豚肉200g、キャベツ1/4個\n味噌大1、酒大1、みりん大1\n\n豚肉とキャベツを強火で3分炒め、調味料を絡める。"
              }
              placeholderTextColor={colors.textMuted}
              multiline
              maxLength={10000}
              editable={!isParsing && !isSaving}
            />
          </View>

          {errorMessage ? (
            <View style={styles.errorBox}>
              <View style={styles.errorHeader}>
                <Ionicons name="warning" size={18} color={colors.warm} />
                <Text style={styles.errorTitle}>{errorMessage}</Text>
              </View>
              <View style={styles.errorActions}>
                <Pressable
                  style={styles.retryBtn}
                  onPress={() => runParse(memo)}
                  disabled={isParsing || isSaving}
                >
                  <Ionicons name="refresh" size={16} color={colors.accent} />
                  <Text style={styles.retryBtnText}>再試行</Text>
                </Pressable>
                {mode === "create" ? (
                  <Pressable
                    style={styles.draftBtn}
                    onPress={handleSaveDraft}
                    disabled={isParsing || isSaving}
                  >
                    <Ionicons
                      name="document-text-outline"
                      size={16}
                      color={colors.warm}
                    />
                    <Text style={styles.draftBtnText}>
                      メモのまま下書き保存
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          <Pressable
            style={[
              styles.primaryBtn,
              (isParsing || isSaving) && styles.btnDisabled,
            ]}
            onPress={() => runParse(memo)}
            disabled={isParsing || isSaving}
          >
            {isParsing ? (
              <>
                <ActivityIndicator color={colors.accentText} size="small" />
                <Text style={styles.primaryBtnText}>AIで構造化中...</Text>
              </>
            ) : (
              <>
                <Ionicons
                  name="sparkles-outline"
                  size={18}
                  color={colors.accentText}
                />
                <Text style={styles.primaryBtnText}>
                  AIで解析してプレビュー
                </Text>
              </>
            )}
          </Pressable>

          {mode === "create" ? (
            <View style={styles.altRow}>
              <Pressable
                style={styles.ghostBtn}
                onPress={handleSaveDraft}
                disabled={isParsing || isSaving || !memo.trim()}
              >
                <Text
                  style={[
                    styles.ghostBtnText,
                    !memo.trim() && styles.ghostBtnTextDisabled,
                  ]}
                >
                  下書きとして保存
                </Text>
              </Pressable>
              <Pressable
                style={styles.ghostBtn}
                onPress={handleManualCreate}
                disabled={isParsing || isSaving}
              >
                <Text style={styles.ghostBtnText}>手動で入力して作成</Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
  },
  loadingText: {
    color: colors.textMuted,
    fontSize: 14,
  },
  inputContent: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  infoBox: {
    flexDirection: "row",
    gap: spacing.sm,
    backgroundColor: colors.accentDim,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  infoText: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  quickActionRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.accent,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
  },
  primaryBtnText: {
    color: colors.accentText,
    fontSize: 15,
    fontWeight: "800",
  },
  secondaryBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  memoCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  memoHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  memoLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  charCount: {
    color: colors.textMuted,
    fontSize: 12,
  },
  memoInput: {
    minHeight: 220,
    color: colors.text,
    fontSize: 15,
    lineHeight: 22,
    textAlignVertical: "top",
  },
  errorBox: {
    backgroundColor: colors.warmDim,
    borderWidth: 1,
    borderColor: colors.warm,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.md,
  },
  errorHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  errorTitle: {
    flex: 1,
    color: colors.warm,
    fontSize: 13,
    lineHeight: 19,
  },
  errorActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.accentDim,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.md,
  },
  retryBtnText: {
    color: colors.accent,
    fontWeight: "700",
    fontSize: 13,
  },
  draftBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.warm,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.md,
  },
  draftBtnText: {
    color: colors.warm,
    fontWeight: "700",
    fontSize: 13,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  altRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  ghostBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  ghostBtnText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  ghostBtnTextDisabled: {
    color: colors.textMuted,
  },
});
