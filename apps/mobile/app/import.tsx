import React, { useCallback, useEffect, useRef, useState } from "react";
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
import { useShareIntentContext } from "expo-share-intent";
import { Ionicons } from "@expo/vector-icons";
import {
  extractFirstHttpUrl,
  isLikelySingleUrl,
  type ParsedRecipe,
} from "@recipe/shared";
import { RecipeEditorForm } from "@/components/recipe/RecipeEditorForm";
import { colors, radius, spacing } from "@/constants/theme";
import {
  getRecipeWithDetails,
  saveDraftRecipe,
  saveParsedRecipe,
  updateRecipe,
} from "@/db/repositories/recipe";
import { parseRecipeMemo } from "@/lib/api";
import { fetchAndExtractRecipeFromUrl } from "@/lib/url-import";

type ImportMode = "create" | "edit" | "reparse" | "share";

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
    params.mode === "edit" ||
    params.mode === "reparse" ||
    params.mode === "share"
      ? params.mode
      : "create";
  const recipeId =
    typeof params.recipeId === "string" ? params.recipeId : undefined;

  const { hasShareIntent, shareIntent, resetShareIntent } =
    useShareIntentContext();
  const handledShareRef = useRef(false);

  const [urlInput, setUrlInput] = useState("");
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [memo, setMemo] = useState("");
  const [fallbackTitle, setFallbackTitle] = useState<string | undefined>(
    undefined
  );
  const [step, setStep] = useState<"input" | "preview">(
    mode === "edit" ? "preview" : "input"
  );
  const [previewRecipe, setPreviewRecipe] = useState<ParsedRecipe | null>(null);
  const [importedNotice, setImportedNotice] = useState<string | null>(null);
  const [isNoJsonLdFallback, setIsNoJsonLdFallback] = useState(false);
  const [isLoadingInitial, setIsLoadingInitial] = useState(
    mode === "edit" || mode === "reparse"
  );
  const [isFetchingUrl, setIsFetchingUrl] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isBusy = isFetchingUrl || isParsing || isSaving;
  const isCreateLike = mode === "create" || mode === "share";

  const runParse = useCallback(async (text: string) => {
    setErrorMessage(null);
    setIsNoJsonLdFallback(false);
    const trimmed = text.trim();
    if (trimmed.length < 5) {
      setErrorMessage("5文字以上のレシピメモを入力してください。");
      return;
    }

    setIsParsing(true);
    try {
      const parsed = await parseRecipeMemo(trimmed);
      setPreviewRecipe(parsed);
      setImportedNotice(null);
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

  const runUrlImport = useCallback(async (rawUrl: string) => {
    setErrorMessage(null);
    setIsNoJsonLdFallback(false);

    const extractedUrl = extractFirstHttpUrl(rawUrl);
    if (!extractedUrl) {
      setErrorMessage("有効な URL（http:// または https://）を入力してください。");
      return;
    }

    setUrlInput(extractedUrl);
    setSourceUrl(extractedUrl);
    setIsFetchingUrl(true);

    try {
      const result = await fetchAndExtractRecipeFromUrl(extractedUrl);
      setSourceUrl(result.sourceUrl);
      setUrlInput(result.sourceUrl);

      if (result.kind === "jsonld") {
        setMemo(result.rawMemo);
        setImageUri(result.imageUri);
        setPreviewRecipe(result.recipe);
        setImportedNotice(
          "URLのJSON-LDからAIを使わず自動抽出しました。分量やカテゴリを確認・調整して保存してください。"
        );
        setStep("preview");
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success
        ).catch(() => {});
      } else {
        setMemo(result.extractedTextMemo);
        setFallbackTitle(result.pageTitle || undefined);
        setIsNoJsonLdFallback(true);
        setErrorMessage(
          "このページには構造化データ（JSON-LD）が見つかりませんでした。取得した本文をAI解析するか、そのまま下書き保存できます。"
        );
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Warning
        ).catch(() => {});
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "URLからの取り込みに失敗しました。"
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
        () => {}
      );
    } finally {
      setIsFetchingUrl(false);
    }
  }, []);

  // 既存レシピの読み込み（edit / reparse）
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
        setSourceUrl(details.recipe.sourceUrl ?? null);
        setImageUri(details.recipe.imageUri ?? null);
        if (details.recipe.sourceUrl) {
          setUrlInput(details.recipe.sourceUrl);
        }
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

  // OS共有メニュー（expo-share-intent）からの取り込み
  useEffect(() => {
    if (!hasShareIntent || handledShareRef.current) return;
    if (mode === "edit" || mode === "reparse") return;

    handledShareRef.current = true;
    const sharedText = shareIntent.text ?? "";
    const sharedUrl =
      shareIntent.webUrl || extractFirstHttpUrl(sharedText);

    // ループ遷移を防ぐため、読み取った直後に必ずリセットする
    resetShareIntent();

    if (sharedUrl) {
      setUrlInput(sharedUrl);
      setSourceUrl(sharedUrl);
      runUrlImport(sharedUrl).catch(() => {});
    } else if (sharedText.trim()) {
      setMemo(sharedText);
    }
  }, [hasShareIntent, mode, resetShareIntent, runUrlImport, shareIntent]);

  const handlePasteOnly = async () => {
    const text = await Clipboard.getStringAsync();
    if (!text.trim()) {
      setErrorMessage("クリップボードにテキストがありません。");
      return;
    }
    if (isLikelySingleUrl(text)) {
      setUrlInput(text.trim());
    }
    setMemo(text);
    setErrorMessage(null);
    setIsNoJsonLdFallback(false);
  };

  const handlePasteAndImport = async () => {
    const text = await Clipboard.getStringAsync();
    if (!text.trim()) {
      setErrorMessage("クリップボードにテキストがありません。");
      return;
    }
    if (isLikelySingleUrl(text)) {
      await runUrlImport(text);
      return;
    }
    setMemo(text);
    await runParse(text);
  };

  const handleManualCreate = () => {
    setErrorMessage(null);
    setImportedNotice(null);
    setPreviewRecipe(EMPTY_RECIPE);
    setStep("preview");
  };

  const handleSaveDraft = async () => {
    const draftContent = memo.trim() || urlInput.trim();
    if (!draftContent) {
      setErrorMessage("下書き保存するメモまたはURLを入力してください。");
      return;
    }

    setIsSaving(true);
    try {
      const effectiveSourceUrl =
        sourceUrl || extractFirstHttpUrl(urlInput) || null;
      const newId = await saveDraftRecipe(draftContent, fallbackTitle, {
        sourceUrl: effectiveSourceUrl,
      });
      router.replace(`/recipe/${newId}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "下書き保存に失敗しました。"
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmitRecipe = async (
    edited: ParsedRecipe,
    meta: { sourceUrl: string | null }
  ) => {
    setIsSaving(true);
    try {
      if ((mode === "edit" || mode === "reparse") && recipeId) {
        await updateRecipe(recipeId, edited, memo, {
          sourceUrl: meta.sourceUrl,
          imageUri,
        });
        router.back();
      } else {
        const newId = await saveParsedRecipe(edited, memo, {
          sourceUrl: meta.sourceUrl,
          imageUri,
        });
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
          : mode === "share"
            ? "共有から取り込み"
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
          initialSourceUrl={sourceUrl}
          importedNotice={importedNotice}
          submitLabel={isCreateLike ? "レシピを保存" : "変更を保存"}
          isSubmitting={isSaving}
          onSubmit={handleSubmitRecipe}
          onCancel={
            mode === "edit" ? () => router.back() : () => setStep("input")
          }
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.inputContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* URL 取り込み（JSON-LD・AI不要） */}
          {isCreateLike ? (
            <View style={styles.urlCard}>
              <View style={styles.urlHeader}>
                <Ionicons name="link-outline" size={18} color={colors.accent} />
                <Text style={styles.urlTitle}>URLから自動抽出（AI不要）</Text>
              </View>
              <Text style={styles.urlDescription}>
                クックパッド・クラシル・白ごはん.com 等のURLなら、JSON-LD構造化データからAIコストなしで瞬時に取り込めます。
              </Text>
              <View style={styles.quickActionRow}>
                <TextInput
                  style={[styles.urlInput, styles.flex1]}
                  value={urlInput}
                  onChangeText={setUrlInput}
                  placeholder="https://..."
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  returnKeyType="go"
                  onSubmitEditing={() => runUrlImport(urlInput)}
                  editable={!isBusy}
                />
                <Pressable
                  style={[styles.urlBtn, isBusy && styles.btnDisabled]}
                  onPress={() => runUrlImport(urlInput)}
                  disabled={isBusy}
                >
                  {isFetchingUrl ? (
                    <ActivityIndicator color={colors.accentText} size="small" />
                  ) : (
                    <Text style={styles.urlBtnText}>URL読込</Text>
                  )}
                </Pressable>
              </View>
            </View>
          ) : null}

          <View style={styles.infoBox}>
            <Ionicons name="sparkles" size={18} color={colors.accent} />
            <Text style={styles.infoText}>
              {mode === "reparse"
                ? "保存された原文メモをAIで再解析します。結果はプレビュー画面で確認・編集してから上書き保存されます。"
                : "URLがクリップボードにある場合は「貼付して取り込み」でJSON-LD抽出を自動実行します。自由記述メモの場合はAIで構造化します。"}
            </Text>
          </View>

          {isCreateLike ? (
            <View style={styles.quickActionRow}>
              <Pressable
                style={[styles.primaryBtn, styles.flex1]}
                onPress={handlePasteAndImport}
                disabled={isBusy}
              >
                <Ionicons
                  name="clipboard-outline"
                  size={18}
                  color={colors.accentText}
                />
                <Text style={styles.primaryBtnText}>貼付して取り込み</Text>
              </Pressable>
              <Pressable
                style={styles.secondaryBtn}
                onPress={handlePasteOnly}
                disabled={isBusy}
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
              onChangeText={(text) => {
                setMemo(text);
                if (isNoJsonLdFallback) setIsNoJsonLdFallback(false);
              }}
              placeholder={
                "例:\n豚こまとキャベツの味噌炒め（2人分）\n豚肉200g、キャベツ1/4個\n味噌大1、酒大1、みりん大1\n\n豚肉とキャベツを強火で3分炒め、調味料を絡める。"
              }
              placeholderTextColor={colors.textMuted}
              multiline
              maxLength={10000}
              editable={!isBusy}
            />
          </View>

          {errorMessage ? (
            <View style={styles.errorBox}>
              <View style={styles.errorHeader}>
                <Ionicons
                  name={isNoJsonLdFallback ? "information-circle" : "warning"}
                  size={18}
                  color={colors.warm}
                />
                <Text style={styles.errorTitle}>{errorMessage}</Text>
              </View>
              <View style={styles.errorActions}>
                {isNoJsonLdFallback ? (
                  <Pressable
                    style={styles.retryBtn}
                    onPress={() => runParse(memo)}
                    disabled={isBusy}
                  >
                    <Ionicons
                      name="sparkles-outline"
                      size={16}
                      color={colors.accent}
                    />
                    <Text style={styles.retryBtnText}>
                      ページ本文をAIで解析
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    style={styles.retryBtn}
                    onPress={() =>
                      urlInput.trim() && !memo.trim()
                        ? runUrlImport(urlInput)
                        : runParse(memo)
                    }
                    disabled={isBusy}
                  >
                    <Ionicons name="refresh" size={16} color={colors.accent} />
                    <Text style={styles.retryBtnText}>再試行</Text>
                  </Pressable>
                )}
                {isCreateLike ? (
                  <Pressable
                    style={styles.draftBtn}
                    onPress={handleSaveDraft}
                    disabled={isBusy}
                  >
                    <Ionicons
                      name="document-text-outline"
                      size={16}
                      color={colors.warm}
                    />
                    <Text style={styles.draftBtnText}>このまま下書き保存</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          <Pressable
            style={[styles.primaryBtn, isBusy && styles.btnDisabled]}
            onPress={() => runParse(memo)}
            disabled={isBusy}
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

          {isCreateLike ? (
            <View style={styles.altRow}>
              <Pressable
                style={styles.ghostBtn}
                onPress={handleSaveDraft}
                disabled={isBusy || (!memo.trim() && !urlInput.trim())}
              >
                <Text
                  style={[
                    styles.ghostBtnText,
                    !memo.trim() &&
                      !urlInput.trim() &&
                      styles.ghostBtnTextDisabled,
                  ]}
                >
                  下書きとして保存
                </Text>
              </Pressable>
              <Pressable
                style={styles.ghostBtn}
                onPress={handleManualCreate}
                disabled={isBusy}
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
    paddingBottom: spacing.xxl * 2,
  },
  urlCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.accent,
    gap: spacing.sm,
  },
  urlHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  urlTitle: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: "800",
  },
  urlDescription: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  urlInput: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    color: colors.text,
    fontSize: 14,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  urlBtn: {
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 86,
  },
  urlBtnText: {
    color: colors.accentText,
    fontSize: 14,
    fontWeight: "800",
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
    minHeight: 180,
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
