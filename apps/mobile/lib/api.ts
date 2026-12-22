import {
  RecipeSchema,
  normalizeParsedRecipe,
  type ParsedRecipe,
} from "@recipe/shared";

const API_URL = process.env.EXPO_PUBLIC_API_URL;
const APP_TOKEN = process.env.EXPO_PUBLIC_APP_TOKEN;
const REQUEST_TIMEOUT_MS = 30_000;

export async function parseRecipeMemo(memo: string): Promise<ParsedRecipe> {
  if (!API_URL) {
    throw new Error(
      "APIエンドポイント（EXPO_PUBLIC_API_URL）が設定されていません。.env を確認してください。"
    );
  }

  const trimmed = memo.trim();
  if (trimmed.length < 5) {
    throw new Error("メモが短すぎます（5文字以上入力してください）。");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const endpoint = `${API_URL.replace(/\/+$/, "")}/api/parse-recipe`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-App-Token": APP_TOKEN ?? "",
      },
      body: JSON.stringify({ memo: trimmed }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.status === 401) {
        throw new Error(
          "認証に失敗しました（EXPO_PUBLIC_APP_TOKEN を確認してください）。"
        );
      }
      if (res.status === 429) {
        throw new Error(
          err.error ??
            "リクエスト回数の上限に達しました。少し待ってから再試行してください。"
        );
      }
      throw new Error(err.error ?? "レシピの解析に失敗しました。");
    }

    const json = (await res.json()) as { data: unknown };
    const parsed = RecipeSchema.parse(json.data);
    return normalizeParsedRecipe(parsed);
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(
        "解析がタイムアウトしました。通信状況を確認して再試行してください。"
      );
    }
    if (err instanceof TypeError) {
      throw new Error(
        "APIサーバーに接続できませんでした。オフラインの場合は下書き保存できます。"
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}
