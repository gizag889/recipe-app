import { z } from "zod";

// スーパーの売り場動線に沿ったカテゴリ定義（順序もUI表示に利用）
export const INGREDIENT_CATEGORIES = [
  "野菜・果物",
  "肉・魚",
  "卵・乳製品・大豆製品",
  "調味料・油",
  "穀物・麺・パン",
  "その他",
] as const;

export const IngredientCategorySchema = z.enum(INGREDIENT_CATEGORIES);

export const IngredientSchema = z.object({
  name: z.string().min(1).describe("材料名。例: 鶏もも肉、醤油、玉ねぎ"),
  amount: z
    .string()
    .describe(
      "分量。数値だけでなく '適量'、'少々'、'1/2' などもそのまま文字列で格納"
    ),
  unit: z
    .string()
    .nullable()
    .describe("単位。例: g, ml, 大さじ, 個。単位がない場合（適量など）はnull"),
  category: IngredientCategorySchema.describe("スーパーの売り場基準のカテゴリ"),
  note: z
    .string()
    .nullable()
    .describe("下処理や補足。例: ひと口大に切る、お好みで。なければnull"),
});

export const StepSchema = z.object({
  order: z.number().int().min(1).describe("手順の番号（1から連番）"),
  instruction: z.string().min(1).describe("1ステップ分の具体的な調理手順"),
  timerSeconds: z
    .number()
    .int()
    .positive()
    .nullable()
    .describe(
      "手順内に明確な加熱・放置時間があれば秒数で抽出（例: 3分 -> 180）。なければnull"
    ),
});

export const RecipeSchema = z.object({
  title: z
    .string()
    .min(1)
    .describe("レシピ名。メモに明記がなければ内容から簡潔に命名"),
  servings: z
    .number()
    .positive()
    .nullable()
    .describe("何人前か（数値のみ）。例: '2人分' -> 2。不明ならnull"),
  prepTimeMinutes: z
    .number()
    .int()
    .positive()
    .nullable()
    .describe("調理時間の目安（分）。不明ならnull"),
  ingredients: z.array(IngredientSchema).describe("材料リスト"),
  steps: z.array(StepSchema).describe("調理手順のリスト"),
  tags: z
    .array(z.string().min(1))
    .max(5)
    .describe("検索用タグ（最大5個）。例: 和食, 時短, 鶏肉, 作り置き"),
});

export const ParseRequestSchema = z.object({
  memo: z
    .string()
    .trim()
    .min(5, "メモが短すぎます（5文字以上）")
    .max(10000, "メモが長すぎます（10,000文字以内）"),
});

export type IngredientCategory = z.infer<typeof IngredientCategorySchema>;
export type ParsedIngredient = z.infer<typeof IngredientSchema>;
export type ParsedStep = z.infer<typeof StepSchema>;
export type ParsedRecipe = z.infer<typeof RecipeSchema>;
export type ParseRequest = z.infer<typeof ParseRequestSchema>;

/**
 * AI出力・ユーザー編集結果を保存前/返却前に正規化する。
 * - steps.order を 1..N の連番に振り直す
 * - tags の前後空白を除去し、重複を除いて最大5件に収める
 */
export function normalizeParsedRecipe(recipe: ParsedRecipe): ParsedRecipe {
  const seenTags = new Set<string>();
  const normalizedTags: string[] = [];

  for (const rawTag of recipe.tags) {
    const tag = rawTag.trim();
    if (tag.length === 0 || seenTags.has(tag)) continue;
    seenTags.add(tag);
    normalizedTags.push(tag);
    if (normalizedTags.length >= 5) break;
  }

  return {
    ...recipe,
    title: recipe.title.trim(),
    ingredients: recipe.ingredients.map((item) => ({
      ...item,
      name: item.name.trim(),
      amount: item.amount.trim(),
      unit: item.unit?.trim() || null,
      note: item.note?.trim() || null,
    })),
    steps: recipe.steps.map((step, index) => ({
      ...step,
      order: index + 1,
      instruction: step.instruction.trim(),
    })),
    tags: normalizedTags,
  };
}
