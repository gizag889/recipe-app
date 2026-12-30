import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  extractFirstHttpUrl,
  extractRecipeFromHtml,
  extractTimerSecondsFromText,
  inferIngredientCategory,
  isLikelySingleUrl,
  parseIngredientLine,
  parseIsoDurationMinutes,
} from "../src/jsonld";

describe("@recipe/shared jsonld parser", () => {
  it("extracts URLs cleanly from shared text with Japanese punctuation", () => {
    assert.equal(
      extractFirstHttpUrl("これ作ってみて！https://example.com/recipes/123。"),
      "https://example.com/recipes/123"
    );
    assert.equal(
      extractFirstHttpUrl("【レシピ】https://example.com/r/1?a=1&b=2」"),
      "https://example.com/r/1?a=1&b=2"
    );
    assert.equal(extractFirstHttpUrl("卵2個を焼く"), null);
    assert.equal(isLikelySingleUrl("https://example.com/recipes/1"), true);
    assert.equal(
      isLikelySingleUrl("おすすめ https://example.com/recipes/1"),
      false
    );
  });

  it("parses Japanese ingredient lines into name/amount/unit/category/note", () => {
    const pork = parseIngredientLine("豚バラ肉（薄切り） 200g");
    assert.deepEqual(pork, {
      name: "豚バラ肉",
      amount: "200",
      unit: "g",
      category: "肉・魚",
      note: "薄切り",
    });

    const soy = parseIngredientLine("★醤油 大さじ2");
    assert.deepEqual(soy, {
      name: "醤油",
      amount: "2",
      unit: "大さじ",
      category: "調味料・油",
      note: "★",
    });

    const sugar = parseIngredientLine("砂糖 小さじ1/2");
    assert.deepEqual(sugar, {
      name: "砂糖",
      amount: "1/2",
      unit: "小さじ",
      category: "調味料・油",
      note: null,
    });

    const salt = parseIngredientLine("塩こしょう 少々");
    assert.deepEqual(salt, {
      name: "塩こしょう",
      amount: "少々",
      unit: null,
      category: "調味料・油",
      note: null,
    });

    const daikon = parseIngredientLine("大根…1/4本");
    assert.deepEqual(daikon, {
      name: "大根",
      amount: "1/4",
      unit: "本",
      category: "野菜・果物",
      note: null,
    });

    const egg = parseIngredientLine("卵2個");
    assert.deepEqual(egg, {
      name: "卵",
      amount: "2",
      unit: "個",
      category: "卵・乳製品・大豆製品",
      note: null,
    });

    assert.equal(inferIngredientCategory("ごま油"), "調味料・油");
    assert.equal(inferIngredientCategory("豆乳"), "卵・乳製品・大豆製品");
    assert.equal(inferIngredientCategory("うどん"), "穀物・麺・パン");
  });

  it("extracts cooking timers and ISO 8601 durations", () => {
    assert.equal(extractTimerSecondsFromText("中火で3分焼く。"), 180);
    assert.equal(extractTimerSecondsFromText("レンジで1分30秒加熱"), 90);
    assert.equal(extractTimerSecondsFromText("蓋をして2分半蒸らす"), 150);
    assert.equal(extractTimerSecondsFromText("1時間15分煮込む"), 4500);
    assert.equal(extractTimerSecondsFromText("器に盛り付ける"), null);

    assert.equal(parseIsoDurationMinutes("PT25M"), 25);
    assert.equal(parseIsoDurationMinutes("PT1H20M"), 80);
    assert.equal(parseIsoDurationMinutes("PT90S"), 2);
    assert.equal(parseIsoDurationMinutes("invalid"), null);
  });

  it("extracts Recipe JSON-LD inside @graph even with broken prior script tags", () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <title>Fallback Title</title>
          <script type="application/ld+json">{broken json</script>
          <script id="schema" type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@graph": [
                { "@type": "WebPage", "name": "Top" },
                {
                  "@type": ["Recipe"],
                  "name": "鶏もも肉の&amp;照り焼き",
                  "recipeYield": "2人分",
                  "totalTime": "PT20M",
                  "image": { "@type": "ImageObject", "url": "https://example.com/img.jpg" },
                  "recipeIngredient": [
                    "鶏もも肉 300g",
                    "醤油 大さじ2",
                    "みりん 大さじ2"
                  ],
                  "recipeInstructions": [
                    {
                      "@type": "HowToSection",
                      "name": "下準備",
                      "itemListElement": [
                        { "@type": "HowToStep", "text": "鶏肉をひと口大に切る。" }
                      ]
                    },
                    {
                      "@type": "HowToStep",
                      "text": "皮目から中火で3分焼く。"
                    }
                  ],
                  "keywords": "和食, 鶏肉, 時短, 和食"
                }
              ]
            }
          </script>
        </head>
        <body></body>
      </html>
    `;

    const result = extractRecipeFromHtml(html, "https://example.com/teriyaki");
    assert.equal(result.kind, "jsonld");
    if (result.kind !== "jsonld") return;

    assert.equal(result.recipe.title, "鶏もも肉の&照り焼き");
    assert.equal(result.recipe.servings, 2);
    assert.equal(result.recipe.prepTimeMinutes, 20);
    assert.equal(result.imageUri, "https://example.com/img.jpg");
    assert.equal(result.recipe.ingredients.length, 3);
    assert.equal(result.recipe.ingredients[0]?.category, "肉・魚");
    assert.equal(result.recipe.steps.length, 2);
    assert.equal(result.recipe.steps[0]?.order, 1);
    assert.equal(result.recipe.steps[1]?.timerSeconds, 180);
    assert.deepEqual(result.recipe.tags, ["和食", "鶏肉", "時短"]);
    assert.match(result.rawMemo, /https:\/\/example\.com\/teriyaki/);
  });

  it("returns no-jsonld fallback with cleaned page text when JSON-LD is missing", () => {
    const html = `
      <html>
        <head>
          <meta property="og:title" content="簡単スープブログ" />
        </head>
        <body>
          <header>ナビゲーション</header>
          <article>
            <h1>キャベツスープ</h1>
            <p>キャベツ1/4個とコンソメ小さじ2を5分煮る。</p>
            <script>console.log("ignore me")</script>
          </article>
          <footer>Copyright</footer>
        </body>
      </html>
    `;

    const result = extractRecipeFromHtml(html, "https://blog.example.com/soup");
    assert.equal(result.kind, "no-jsonld");
    if (result.kind !== "no-jsonld") return;

    assert.equal(result.pageTitle, "簡単スープブログ");
    assert.match(result.extractedTextMemo, /キャベツ1\/4個/);
    assert.doesNotMatch(result.extractedTextMemo, /ignore me/);
    assert.doesNotMatch(result.extractedTextMemo, /ナビゲーション/);
  });
});
