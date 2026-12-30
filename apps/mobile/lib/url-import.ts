import {
  extractFirstHttpUrl,
  extractRecipeFromHtml,
  type HtmlExtractResult,
} from "@recipe/shared";

const FETCH_TIMEOUT_MS = 15_000;

export async function fetchAndExtractRecipeFromUrl(
  rawUrl: string
): Promise<HtmlExtractResult> {
  const url = extractFirstHttpUrl(rawUrl);
  if (!url) {
    throw new Error("有効な URL（http:// または https://）を入力してください。");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "ja,en-US;q=0.7,en;q=0.3",
        "User-Agent":
          "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36",
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      if (res.status === 403 || res.status === 401) {
        throw new Error(
          `サイトへのアクセスが拒否されました（HTTP ${res.status}）。本文をコピーして貼り付けるか、下書き保存をご利用ください。`
        );
      }
      if (res.status === 404) {
        throw new Error("指定されたページが見つかりませんでした（404）。");
      }
      throw new Error(`ページの取得に失敗しました（HTTP ${res.status}）。`);
    }

    const html = await res.text();
    if (!html || html.trim().length === 0) {
      throw new Error("ページの内容が空でした。");
    }

    const finalUrl = res.url && /^https?:\/\//i.test(res.url) ? res.url : url;
    return extractRecipeFromHtml(html, finalUrl);
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(
        "ページの読み込みがタイムアウトしました。通信環境を確認して再試行してください。"
      );
    }
    if (err instanceof TypeError) {
      throw new Error(
        "ページを取得できませんでした。通信状態やURLを確認してください。"
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}
