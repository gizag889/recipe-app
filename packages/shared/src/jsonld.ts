import {
  INGREDIENT_CATEGORIES,
  RecipeSchema,
  normalizeParsedRecipe,
  type IngredientCategory,
  type ParsedIngredient,
  type ParsedRecipe,
  type ParsedStep,
} from "./schema";

export type HtmlExtractResult =
  | {
      kind: "jsonld";
      recipe: ParsedRecipe;
      rawMemo: string;
      sourceUrl: string;
      imageUri: string | null;
    }
  | {
      kind: "no-jsonld";
      sourceUrl: string;
      pageTitle: string;
      extractedTextMemo: string;
    };

const URL_REGEX = /https?:\/\/[^\s<>"'`\u3000]+/i;
const TRAILING_PUNCT_REGEX = /[)\]}.,;:!?。、，．：；！？」』】〉》＞）］｝]+$/;

export function extractFirstHttpUrl(text: string): string | null {
  const match = text.match(URL_REGEX);
  if (!match) return null;
  const cleaned = match[0].replace(TRAILING_PUNCT_REGEX, "").trim();
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isLikelySingleUrl(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  const extracted = extractFirstHttpUrl(trimmed);
  if (!extracted) return false;
  return trimmed.replace(TRAILING_PUNCT_REGEX, "") === trimmed || extracted.startsWith(trimmed.slice(0, 10));
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  frac12: "1/2",
  frac14: "1/4",
  frac34: "3/4",
  frac13: "1/3",
  frac23: "2/3",
  deg: "°",
  times: "×",
  ndash: "-",
  mdash: "-",
};

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#([0-9]+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&([a-zA-Z0-9]+);/g, (full, name: string) => {
      const lower = name.toLowerCase();
      return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, lower)
        ? NAMED_ENTITIES[lower]
        : full;
    });
}

export function stripHtmlTags(input: string): string {
  const withBreaks = input
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return decodeHtmlEntities(withBreaks)
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t\f\v\u00a0]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeFullWidth(input: string): string {
  return input
    .replace(/\u3000/g, " ")
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/／/g, "/")
    .replace(/．/g, ".")
    .replace(/：/g, ":")
    .replace(/（/g, "(")
    .replace(/）/g, ")")
    .replace(/［/g, "[")
    .replace(/］/g, "]")
    .replace(/～|〜/g, "〜")
    .replace(/½/g, "1/2")
    .replace(/¼/g, "1/4")
    .replace(/¾/g, "3/4")
    .replace(/⅓/g, "1/3")
    .replace(/⅔/g, "2/3");
}

// 誤分類を防ぐため、調味料・油や大豆製品・穀物を野菜・果物より先に判定する
const CATEGORY_KEYWORDS: ReadonlyArray<{
  category: IngredientCategory;
  keywords: readonly string[];
}> = [
  {
    category: "調味料・油",
    keywords: [
      "醤油",
      "しょうゆ",
      "しょう油",
      "みりん",
      "味醂",
      "料理酒",
      "酒",
      "日本酒",
      "赤ワイン",
      "白ワイン",
      "味噌",
      "みそ",
      "砂糖",
      "きび砂糖",
      "黒糖",
      "はちみつ",
      "ハチミツ",
      "蜂蜜",
      "塩",
      "こしょう",
      "コショウ",
      "胡椒",
      "酢",
      "米酢",
      "穀物酢",
      "バルサミコ",
      "油",
      "オイル",
      "ごま油",
      "胡麻油",
      "サラダ油",
      "オリーブ油",
      "オリーブオイル",
      "米油",
      "ラード",
      "マヨネーズ",
      "ケチャップ",
      "ソース",
      "ウスター",
      "中濃",
      "オイスター",
      "めんつゆ",
      "麺つゆ",
      "白だし",
      "だし",
      "出汁",
      "ほんだし",
      "顆粒だし",
      "コンソメ",
      "鶏がら",
      "中華だし",
      "中華スープ",
      "ブイヨン",
      "ポン酢",
      "ぽん酢",
      "ドレッシング",
      "焼肉のたれ",
      "豆板醤",
      "コチュジャン",
      "甜麺醤",
      "味噌だれ",
      "ナンプラー",
      "にんにくチューブ",
      "しょうがチューブ",
      "おろしにんにく",
      "おろししょうが",
      "おろし生姜",
      "わさび",
      "からし",
      "マスタード",
      "七味",
      "一味",
      "ラー油",
      "鷹の爪",
      "輪切り唐辛子",
      "タバスコ",
      "カレー粉",
      "カレールー",
      "シチュールー",
      "コンスターチ",
      "コーンスターチ",
      "片栗粉",
      "ベーキングパウダー",
      "シナモン",
      "ナツメグ",
      "ローリエ",
      "クミン",
      "ターメリック",
      "山椒",
      "すりごま",
      "いりごま",
      "白ごま",
      "黒ごま",
      "ごま",
      "胡麻",
      "かつお節",
      "鰹節",
      "花かつお",
      "昆布",
      "だし汁",
      "水",
      "お湯",
      "熱湯",
      "ぬるま湯",
    ],
  },
  {
    category: "肉・魚",
    keywords: [
      "鶏",
      "とり",
      "チキン",
      "ささみ",
      "手羽",
      "もも肉",
      "むね肉",
      "砂肝",
      "豚",
      "ぶた",
      "ポーク",
      "バラ肉",
      "豚バラ",
      "豚こま",
      "ロース",
      "牛",
      "うし",
      "ビーフ",
      "ひき肉",
      "挽肉",
      "合いびき",
      "合挽",
      "ミンチ",
      "ベーコン",
      "ハム",
      "ウインナー",
      "ソーセージ",
      "サラミ",
      "生ハム",
      "焼豚",
      "チャーシュー",
      "レバー",
      "ホルモン",
      "鮭",
      "さけ",
      "サーモン",
      "サバ",
      "さば",
      "鯖",
      "アジ",
      "あじ",
      "鯵",
      "イワシ",
      "いわし",
      "サンマ",
      "ぶり",
      "ブリ",
      "鰤",
      "マグロ",
      "まぐろ",
      "たら",
      "タラ",
      "鱈",
      "たい",
      "タイ",
      "鯛",
      "かつお",
      "カツオ",
      "ししゃも",
      "しらす",
      "ちりめん",
      "ツナ",
      "シーチキン",
      "えび",
      "エビ",
      "海老",
      "いか",
      "イカ",
      "たこ",
      "タコ",
      "ほたて",
      "ホタテ",
      "あさり",
      "アサリ",
      "しじみ",
      "牡蠣",
      "かき",
      "カニ",
      "かに",
      "カニカマ",
      "ちくわ",
      "竹輪",
      "かまぼこ",
      "はんぺん",
      "さつま揚げ",
      "魚",
      "明太子",
      "たらこ",
      "いくら",
    ],
  },
  {
    category: "卵・乳製品・大豆製品",
    keywords: [
      "卵",
      "たまご",
      "玉子",
      "卵黄",
      "卵白",
      "うずら",
      "牛乳",
      "ミルク",
      "豆乳",
      "生クリーム",
      "ホイップ",
      "バター",
      "マーガリン",
      "チーズ",
      "粉チーズ",
      "パルメザン",
      "モッツァレラ",
      "クリームチーズ",
      "ヨーグルト",
      "スキムミルク",
      "豆腐",
      "とうふ",
      "絹ごし",
      "木綿",
      "厚揚げ",
      "油揚げ",
      "薄揚げ",
      "がんも",
      "おから",
      "納豆",
      "枝豆",
      "大豆",
      "高野豆腐",
      "湯葉",
    ],
  },
  {
    category: "穀物・麺・パン",
    keywords: [
      "米",
      "ご飯",
      "ごはん",
      "白米",
      "玄米",
      "炊飯",
      "もち",
      "餅",
      "パン",
      "食パン",
      "バゲット",
      "パン粉",
      "小麦粉",
      "薄力粉",
      "強力粉",
      "中力粉",
      "米粉",
      "ホットケーキミックス",
      "パスタ",
      "スパゲッティ",
      "スパゲティ",
      "マカロニ",
      "ペンネ",
      "うどん",
      "そば",
      "蕎麦",
      "ラーメン",
      "中華麺",
      "焼きそば",
      "そうめん",
      "素麺",
      "ひやむぎ",
      "春雨",
      "ビーフン",
      "フォー",
      "オートミール",
      "餃子の皮",
      "春巻きの皮",
      "ワンタンの皮",
      "ピザ生地",
      "トルティーヤ",
      "シリアル",
      "コーンフレーク",
    ],
  },
  {
    category: "野菜・果物",
    keywords: [
      "玉ねぎ",
      "たまねぎ",
      "玉葱",
      "長ねぎ",
      "長ネギ",
      "白ねぎ",
      "青ねぎ",
      "小ねぎ",
      "万能ねぎ",
      "ねぎ",
      "ネギ",
      "ニラ",
      "にら",
      "キャベツ",
      "白菜",
      "はくさい",
      "レタス",
      "ほうれん草",
      "ほうれんそう",
      "小松菜",
      "水菜",
      "チンゲン菜",
      "春菊",
      "もやし",
      "大根",
      "だいこん",
      "人参",
      "にんじん",
      "ニンジン",
      "じゃがいも",
      "ジャガイモ",
      "新じゃが",
      "さつまいも",
      "サツマイモ",
      "里芋",
      "さといも",
      "長芋",
      "山芋",
      "ごぼう",
      "ゴボウ",
      "れんこん",
      "レンコン",
      "かぼちゃ",
      "カボチャ",
      "南瓜",
      "なす",
      "ナス",
      "茄子",
      "きゅうり",
      "キュウリ",
      "トマト",
      "ミニトマト",
      "ピーマン",
      "パプリカ",
      "ししとう",
      "ズッキーニ",
      "ゴーヤ",
      "ブロッコリー",
      "カリフラワー",
      "アスパラ",
      "オクラ",
      "いんげん",
      "さやえんどう",
      "スナップえんどう",
      "そら豆",
      "とうもろこし",
      "コーン",
      "かぶ",
      "カブ",
      "セロリ",
      "みょうが",
      "大葉",
      "青じそ",
      "しそ",
      "バジル",
      "パセリ",
      "パクチー",
      "にんにく",
      "ニンニク",
      "生姜",
      "しょうが",
      "ショウガ",
      "しいたけ",
      "椎茸",
      "しめじ",
      "エリンギ",
      "えのき",
      "まいたけ",
      "舞茸",
      "マッシュルーム",
      "きのこ",
      "たけのこ",
      "筍",
      "アボカド",
      "レモン",
      "ゆず",
      "柚子",
      "すだち",
      "かぼす",
      "ライム",
      "りんご",
      "リンゴ",
      "バナナ",
      "いちご",
      "みかん",
      "オレンジ",
      "グレープフルーツ",
      "ぶどう",
      "桃",
      "梨",
      "キウイ",
      "ブルーベリー",
      "パイナップル",
      "梅干し",
      "わかめ",
      "ひじき",
      "のり",
      "海苔",
      "きくらげ",
    ],
  },
];

export function inferIngredientCategory(name: string): IngredientCategory {
  const normalized = normalizeFullWidth(name).trim().toLowerCase();
  if (!normalized) return "その他";

  for (const entry of CATEGORY_KEYWORDS) {
    for (const kw of entry.keywords) {
      if (normalized.includes(kw.toLowerCase())) {
        return entry.category;
      }
    }
  }
  return "その他";
}

const PREFIX_UNIT_REGEX =
  /^(大さじ|小さじ|大匙|小匙|大|小|カップ|cup)\s*([0-9]+(?:\.[0-9]+)?(?:\s*\/\s*[0-9]+)?(?:[〜\-][0-9]+(?:\.[0-9]+)?)?|半分|少々|適量)?/i;

const UNITLESS_AMOUNT_REGEX =
  /^(適量|適宜|少々|ひとつまみ|ふたつまみ|お好みで?|お好みの量|たっぷり|たっぷりめ|おおよそ|各適量|各少々|適量の)$/;

const SUFFIX_UNIT_REGEX =
  /^((?:約|およそ|各)?\s*[0-9]+(?:\.[0-9]+)?(?:\s*\/\s*[0-9]+)?(?:\s*[〜\-]\s*[0-9]+(?:\.[0-9]+)?(?:\s*\/\s*[0-9]+)?)?|半分|一|二|三)\s*(kg|g|ml|mL|cc|L|l|個|本|枚|片|かけ|丁|束|袋|パック|箱|缶|切れ|切|尾|匹|杯|株|玉|房|節|かけら|粒|合|膳|人分|人前|cm|mm|g位|gくらい|g程度)?$/i;

function normalizePrefixUnit(raw: string): string {
  if (raw === "大" || raw === "大匙") return "大さじ";
  if (raw === "小" || raw === "小匙") return "小さじ";
  if (raw.toLowerCase() === "cup") return "カップ";
  return raw;
}

function parseQuantityPart(rawQty: string): {
  amount: string;
  unit: string | null;
} {
  const qty = normalizeFullWidth(rawQty).trim();
  if (!qty) return { amount: "", unit: null };

  if (UNITLESS_AMOUNT_REGEX.test(qty)) {
    return { amount: qty, unit: null };
  }

  const prefixMatch = qty.match(PREFIX_UNIT_REGEX);
  if (prefixMatch && prefixMatch[2]) {
    const rawUnit = normalizePrefixUnit(prefixMatch[1]);
    const amount = prefixMatch[2].replace(/\s+/g, "");
    const remainder = qty.slice(prefixMatch[0].length).trim();
    if (!remainder || remainder === "強" || remainder === "弱" || remainder === "強め") {
      return { amount: remainder ? `${amount}${remainder}` : amount, unit: rawUnit };
    }
  }

  const suffixMatch = qty.match(SUFFIX_UNIT_REGEX);
  if (suffixMatch) {
    const amount = suffixMatch[1].replace(/\s+/g, "");
    const unit = suffixMatch[2]?.trim() || null;
    return { amount, unit };
  }

  // "1/2カップ" や "2大さじ" のような逆順表記にも対応
  const reversePrefixMatch = qty.match(
    /^([0-9]+(?:\.[0-9]+)?(?:\s*\/\s*[0-9]+)?)\s*(大さじ|小さじ|カップ|cup)$/i
  );
  if (reversePrefixMatch) {
    return {
      amount: reversePrefixMatch[1].replace(/\s+/g, ""),
      unit: normalizePrefixUnit(reversePrefixMatch[2]),
    };
  }

  return { amount: qty, unit: null };
}

export function parseIngredientLine(rawLine: string): ParsedIngredient | null {
  let line = normalizeFullWidth(decodeHtmlEntities(rawLine))
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!line) return null;

  // 先頭の箇条書き記号を除去
  line = line.replace(/^[・•·■□◆◇●○\-–—]+\s*/, "").trim();

  const notes: string[] = [];

  // 先頭のグループ記号（★, ☆, ◎, [A], 【A】等）を補足へ退避
  const groupMatch = line.match(
    /^([★☆◎○●▲△※◆◇]+|\[[A-Za-z0-9ぁ-んァ-ヶ一-龥]{1,3}\]|【[A-Za-z0-9ぁ-んァ-ヶ一-龥]{1,4}】|\([A-Za-z0-9]{1,2}\))\s*/
  );
  if (groupMatch) {
    notes.push(groupMatch[1]);
    line = line.slice(groupMatch[0].length).trim();
  }

  // 括弧内の補足（例: 玉ねぎ(薄切り)）を抽出
  const parenMatches = line.match(/\([^()]{1,40}\)/g);
  if (parenMatches) {
    for (const m of parenMatches) {
      const inner = m.slice(1, -1).trim();
      if (inner) notes.push(inner);
    }
    line = line.replace(/\([^()]{1,40}\)/g, " ").replace(/\s+/g, " ").trim();
  }

  if (!line) return null;

  let name = line;
  let amount = "";
  let unit: string | null = null;

  // 区切り文字（:, …, ‥, ・連続, 空白）で材料名と分量に分割
  const sepMatch = line.match(
    /^(.+?)(?:\s*[:：…‥]+\s*|\s*・{2,}\s*|\s+)(.+)$/
  );
  if (sepMatch) {
    const candidateName = sepMatch[1].trim();
    const candidateQty = sepMatch[2].trim();
    // 末尾が分量らしい場合のみ分割（例: "鶏もも肉 ひと口大" の誤分割を回避）
    const looksLikeQty =
      /^[0-9]|^(大さじ|小さじ|大|小|カップ|適量|適宜|少々|ひとつまみ|ふたつまみ|お好み|半分|約|およそ|各)/.test(
        candidateQty
      );
    if (looksLikeQty) {
      name = candidateName;
      const parsed = parseQuantityPart(candidateQty);
      amount = parsed.amount;
      unit = parsed.unit;
    } else {
      // 区切りが明示的（コロン等）でなければそのまま name に残す
      if (/[:：…]/.test(line.slice(candidateName.length, candidateName.length + 5))) {
        name = candidateName;
        amount = candidateQty;
      } else {
        name = line;
      }
    }
  } else {
    // 空白なし形式（例: "卵2個", "醤油大さじ1", "塩少々"）
    const attachedMatch = line.match(
      /^([^\d\s]+?)\s*((?:大さじ|小さじ|カップ)\s*[0-9./〜\-]+|[0-9]+(?:\.[0-9]+)?(?:\s*\/\s*[0-9]+)?(?:kg|g|ml|mL|cc|L|l|個|本|枚|片|丁|束|袋|パック|缶|杯|株|玉|粒|合)|適量|少々|ひとつまみ|ふたつまみ)$/i
    );
    if (attachedMatch) {
      name = attachedMatch[1].trim();
      const parsed = parseQuantityPart(attachedMatch[2]);
      amount = parsed.amount;
      unit = parsed.unit;
    }
  }

  return {
    name: name.trim(),
    amount: amount.trim(),
    unit,
    category: inferIngredientCategory(name),
    note: notes.length > 0 ? notes.join(" / ") : null,
  };
}

export function extractTimerSecondsFromText(instruction: string): number | null {
  const text = normalizeFullWidth(instruction);

  // 例: "1時間30分"
  const hourMinMatch = text.match(/(\d+)\s*時間\s*(?:(\d+)\s*分)?/);
  if (hourMinMatch) {
    const hours = Number.parseInt(hourMinMatch[1], 10);
    const minutes = hourMinMatch[2] ? Number.parseInt(hourMinMatch[2], 10) : 0;
    const total = hours * 3600 + minutes * 60;
    if (total > 0 && total <= 86400) return total;
  }

  // 例: "1分30秒" / "2分半" / "3〜4分" / "10分"
  const minSecMatch = text.match(
    /(\d+)(?:\s*[〜\-]\s*\d+)?\s*分\s*(半|(\d+)\s*秒)?/
  );
  if (minSecMatch) {
    const minutes = Number.parseInt(minSecMatch[1], 10);
    let extraSeconds = 0;
    if (minSecMatch[2] === "半") {
      extraSeconds = 30;
    } else if (minSecMatch[3]) {
      extraSeconds = Number.parseInt(minSecMatch[3], 10);
    }
    const total = minutes * 60 + extraSeconds;
    if (total > 0 && total <= 86400) return total;
  }

  // 例: "30秒" / "45〜60秒"
  const secMatch = text.match(/(\d+)(?:\s*[〜\-]\s*\d+)?\s*秒/);
  if (secMatch) {
    const seconds = Number.parseInt(secMatch[1], 10);
    if (seconds > 0 && seconds <= 86400) return seconds;
  }

  return null;
}

export function parseIsoDurationMinutes(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toUpperCase();
  const match = trimmed.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!match) return null;

  const days = match[1] ? Number.parseInt(match[1], 10) : 0;
  const hours = match[2] ? Number.parseInt(match[2], 10) : 0;
  const minutes = match[3] ? Number.parseInt(match[3], 10) : 0;
  const seconds = match[4] ? Number.parseInt(match[4], 10) : 0;

  const totalSeconds = days * 86400 + hours * 3600 + minutes * 60 + seconds;
  if (totalSeconds <= 0) return null;
  return Math.max(1, Math.round(totalSeconds / 60));
}

function parseServings(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return raw;
  }
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value;
  }
  if (typeof value !== "string") return null;
  const normalized = normalizeFullWidth(stripHtmlTags(value));
  const match = normalized.match(/(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const num = Number.parseFloat(match[1]);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function isRecipeType(node: unknown): boolean {
  if (!node || typeof node !== "object") return false;
  const typeVal = (node as Record<string, unknown>)["@type"];
  if (typeof typeVal === "string") {
    return typeVal === "Recipe" || typeVal.endsWith("/Recipe");
  }
  if (Array.isArray(typeVal)) {
    return typeVal.some(
      (t) => typeof t === "string" && (t === "Recipe" || t.endsWith("/Recipe"))
    );
  }
  return false;
}

function findRecipeNode(node: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 8 || !node) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRecipeNode(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof node === "object") {
    if (isRecipeType(node)) {
      return node as Record<string, unknown>;
    }
    const obj = node as Record<string, unknown>;
    if (obj["@graph"]) {
      const found = findRecipeNode(obj["@graph"], depth + 1);
      if (found) return found;
    }
    if (obj.mainEntity) {
      const found = findRecipeNode(obj.mainEntity, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

function flattenInstructions(raw: unknown): string[] {
  const results: string[] = [];

  const visit = (node: unknown) => {
    if (!node) return;
    if (typeof node === "string") {
      const parts = stripHtmlTags(node)
        .split(/\n+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      results.push(...parts);
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (typeof node === "object") {
      const obj = node as Record<string, unknown>;
      // HowToSection
      if (Array.isArray(obj.itemListElement)) {
        for (const sub of obj.itemListElement) visit(sub);
        return;
      }
      // HowToStep
      if (typeof obj.text === "string" && obj.text.trim()) {
        results.push(stripHtmlTags(obj.text));
      } else if (typeof obj.name === "string" && obj.name.trim()) {
        results.push(stripHtmlTags(obj.name));
      }
    }
  };

  visit(raw);
  return results
    .map((line) => line.replace(/^\d+[\.．)）\s]+/, "").trim())
    .filter((line) => line.length > 0);
}

function extractImageUri(raw: unknown): string | null {
  if (!raw) return null;
  if (typeof raw === "string" && raw.trim()) {
    return raw.trim();
  }
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const found = extractImageUri(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.url === "string" && obj.url.trim()) {
      return obj.url.trim();
    }
    if (typeof obj.contentUrl === "string" && obj.contentUrl.trim()) {
      return obj.contentUrl.trim();
    }
  }
  return null;
}

function extractTags(node: Record<string, unknown>): string[] {
  const collected: string[] = [];

  const pushSplit = (value: unknown) => {
    if (typeof value === "string") {
      for (const part of value.split(/[,、，・/]/)) {
        const trimmed = stripHtmlTags(part).trim();
        if (trimmed && trimmed.length <= 20) {
          collected.push(trimmed);
        }
      }
    } else if (Array.isArray(value)) {
      for (const item of value) pushSplit(item);
    }
  };

  pushSplit(node.keywords);
  pushSplit(node.recipeCategory);
  pushSplit(node.recipeCuisine);

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const tag of collected) {
    if (seen.has(tag)) continue;
    seen.add(tag);
    unique.push(tag);
    if (unique.length >= 5) break;
  }
  return unique;
}

function extractPageTitle(html: string): string {
  const ogMatch = html.match(
    /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i
  );
  if (ogMatch?.[1]) return decodeHtmlEntities(ogMatch[1]).trim();

  const ogRevMatch = html.match(
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i
  );
  if (ogRevMatch?.[1]) return decodeHtmlEntities(ogRevMatch[1]).trim();

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch?.[1]) return stripHtmlTags(titleMatch[1]);

  return "";
}

function extractFallbackBodyText(html: string): string {
  const articleMatch =
    html.match(/<article[^>]*>([\s\S]*?)<\/article>/i) ??
    html.match(/<main[^>]*>([\s\S]*?)<\/main>/i) ??
    html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);

  const target = articleMatch ? articleMatch[1] : html;
  const cleaned = target
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<header[\s\S]*?<\/header>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");

  const text = stripHtmlTags(cleaned);
  return text.slice(0, 6000);
}

const JSON_LD_SCRIPT_REGEX =
  /<script\b[^>]*\btype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/gi;

export function extractRecipeFromHtml(
  html: string,
  sourceUrl: string
): HtmlExtractResult {
  const pageTitle = extractPageTitle(html);

  let recipeNode: Record<string, unknown> | null = null;
  let match: RegExpExecArray | null;
  JSON_LD_SCRIPT_REGEX.lastIndex = 0;

  while ((match = JSON_LD_SCRIPT_REGEX.exec(html)) !== null) {
    const rawScript = (match[1] ?? "")
      .trim()
      .replace(/^<!--/, "")
      .replace(/-->$/, "")
      .trim();
    if (!rawScript) continue;

    try {
      const parsed = JSON.parse(rawScript) as unknown;
      const found = findRecipeNode(parsed);
      if (found) {
        recipeNode = found;
        break;
      }
    } catch {
      // 壊れたJSON-LDブロックが1つあっても他のscriptタグの走査を継続する
      continue;
    }
  }

  if (recipeNode) {
    const title =
      (typeof recipeNode.name === "string" && stripHtmlTags(recipeNode.name)) ||
      pageTitle ||
      "取り込んだレシピ";

    const rawIngredients = Array.isArray(recipeNode.recipeIngredient)
      ? recipeNode.recipeIngredient
      : Array.isArray(recipeNode.ingredients)
        ? recipeNode.ingredients
        : [];

    const ingredientLines: string[] = rawIngredients
      .filter((item): item is string => typeof item === "string")
      .map((line) => stripHtmlTags(line))
      .filter((line) => line.length > 0);

    const parsedIngredients: ParsedIngredient[] = ingredientLines
      .map((line) => parseIngredientLine(line))
      .filter((item): item is ParsedIngredient => item !== null);

    const stepLines = flattenInstructions(recipeNode.recipeInstructions);
    const parsedSteps: ParsedStep[] = stepLines.map((instruction, index) => ({
      order: index + 1,
      instruction,
      timerSeconds: extractTimerSecondsFromText(instruction),
    }));

    const totalMinutes = parseIsoDurationMinutes(recipeNode.totalTime);
    const prepMinutes = parseIsoDurationMinutes(recipeNode.prepTime);
    const cookMinutes = parseIsoDurationMinutes(recipeNode.cookTime);
    const prepTimeMinutes =
      totalMinutes ??
      (prepMinutes !== null || cookMinutes !== null
        ? (prepMinutes ?? 0) + (cookMinutes ?? 0) || null
        : null);

    const candidate = {
      title,
      servings: parseServings(recipeNode.recipeYield),
      prepTimeMinutes,
      ingredients: parsedIngredients,
      steps: parsedSteps,
      tags: extractTags(recipeNode),
    };

    const validated = RecipeSchema.safeParse(candidate);
    if (validated.success) {
      const normalized = normalizeParsedRecipe(validated.data);
      const rawMemoLines = [
        `出典URL: ${sourceUrl}`,
        "",
        `【${title}】`,
        ingredientLines.length > 0
          ? `\n材料:\n${ingredientLines.map((l) => `- ${l}`).join("\n")}`
          : "",
        stepLines.length > 0
          ? `\n手順:\n${stepLines.map((l, i) => `${i + 1}. ${l}`).join("\n")}`
          : "",
      ]
        .filter((s) => s !== undefined)
        .join("\n")
        .trim();

      return {
        kind: "jsonld",
        recipe: normalized,
        rawMemo: rawMemoLines,
        sourceUrl,
        imageUri: extractImageUri(recipeNode.image),
      };
    }
  }

  const bodyText = extractFallbackBodyText(html);
  const extractedTextMemo = [
    `出典URL: ${sourceUrl}`,
    pageTitle ? `タイトル: ${pageTitle}` : "",
    bodyText ? `\n${bodyText}` : "",
  ]
    .filter(Boolean)
    .join("\n")
    .trim();

  return {
    kind: "no-jsonld",
    sourceUrl,
    pageTitle,
    extractedTextMemo,
  };
}

export { INGREDIENT_CATEGORIES };
