import * as Crypto from "expo-crypto";
import { and, asc, desc, eq, or, sql, type SQL } from "drizzle-orm";
import { normalizeParsedRecipe, type ParsedRecipe } from "@recipe/shared";
import { db } from "../client";
import {
  recipes,
  ingredients,
  steps,
  type IngredientRow,
  type RecipeRow,
  type StepRow,
} from "../schema";

export type RecipeWithDetails = {
  recipe: RecipeRow;
  ingredients: IngredientRow[];
  steps: StepRow[];
};

export type SaveRecipeOptions = {
  sourceUrl?: string | null;
  imageUri?: string | null;
};

export async function saveParsedRecipe(
  parsed: ParsedRecipe,
  rawMemo: string,
  options?: SaveRecipeOptions
): Promise<string> {
  const normalized = normalizeParsedRecipe(parsed);
  const recipeId = Crypto.randomUUID();
  const sourceUrl = options?.sourceUrl?.trim() || null;
  const imageUri = options?.imageUri?.trim() || null;

  await db.transaction(async (tx) => {
    await tx.insert(recipes).values({
      id: recipeId,
      title: normalized.title,
      servings: normalized.servings,
      prepTimeMinutes: normalized.prepTimeMinutes,
      tags: normalized.tags,
      rawMemo,
      sourceUrl,
      imageUri,
      isDraft: false,
    });

    if (normalized.ingredients.length > 0) {
      await tx.insert(ingredients).values(
        normalized.ingredients.map((item, index) => ({
          id: Crypto.randomUUID(),
          recipeId,
          name: item.name,
          amount: item.amount,
          unit: item.unit,
          category: item.category,
          note: item.note,
          sortOrder: index,
        }))
      );
    }

    if (normalized.steps.length > 0) {
      await tx.insert(steps).values(
        normalized.steps.map((step) => ({
          id: Crypto.randomUUID(),
          recipeId,
          order: step.order,
          instruction: step.instruction,
          timerSeconds: step.timerSeconds,
        }))
      );
    }
  });

  return recipeId;
}

export async function saveDraftRecipe(
  rawMemo: string,
  title?: string,
  options?: Pick<SaveRecipeOptions, "sourceUrl">
): Promise<string> {
  const recipeId = Crypto.randomUUID();
  const trimmed = rawMemo.trim();
  const fallbackTitle =
    title?.trim() || trimmed.split("\n")[0]?.slice(0, 30) || "無題の下書き";

  await db.insert(recipes).values({
    id: recipeId,
    title: fallbackTitle,
    tags: [],
    rawMemo,
    sourceUrl: options?.sourceUrl?.trim() || null,
    isDraft: true,
  });

  return recipeId;
}

/**
 * プレビュー編集（edit）および下書き解析・原文再解析（reparse）後の反映に使用。
 * トランザクション内で ingredients / steps をアトミックに入れ替え、isDraft を false に戻す。
 */
export async function updateRecipe(
  recipeId: string,
  parsed: ParsedRecipe,
  rawMemo: string,
  options?: SaveRecipeOptions
): Promise<void> {
  const normalized = normalizeParsedRecipe(parsed);

  await db.transaction(async (tx) => {
    await tx
      .update(recipes)
      .set({
        title: normalized.title,
        servings: normalized.servings,
        prepTimeMinutes: normalized.prepTimeMinutes,
        tags: normalized.tags,
        rawMemo,
        ...(options?.sourceUrl !== undefined
          ? { sourceUrl: options.sourceUrl?.trim() || null }
          : {}),
        ...(options?.imageUri !== undefined
          ? { imageUri: options.imageUri?.trim() || null }
          : {}),
        isDraft: false,
        updatedAt: new Date(),
      })
      .where(eq(recipes.id, recipeId));

    await tx.delete(ingredients).where(eq(ingredients.recipeId, recipeId));
    await tx.delete(steps).where(eq(steps.recipeId, recipeId));

    if (normalized.ingredients.length > 0) {
      await tx.insert(ingredients).values(
        normalized.ingredients.map((item, index) => ({
          id: Crypto.randomUUID(),
          recipeId,
          name: item.name,
          amount: item.amount,
          unit: item.unit,
          category: item.category,
          note: item.note,
          sortOrder: index,
        }))
      );
    }

    if (normalized.steps.length > 0) {
      await tx.insert(steps).values(
        normalized.steps.map((step) => ({
          id: Crypto.randomUUID(),
          recipeId,
          order: step.order,
          instruction: step.instruction,
          timerSeconds: step.timerSeconds,
        }))
      );
    }
  });
}

export async function deleteRecipe(recipeId: string): Promise<void> {
  await db.delete(recipes).where(eq(recipes.id, recipeId));
}

export async function getRecipeWithDetails(
  recipeId: string
): Promise<RecipeWithDetails | null> {
  const [recipe] = await db
    .select()
    .from(recipes)
    .where(eq(recipes.id, recipeId))
    .limit(1);

  if (!recipe) return null;

  const [recipeIngredients, recipeSteps] = await Promise.all([
    db
      .select()
      .from(ingredients)
      .where(eq(ingredients.recipeId, recipeId))
      .orderBy(asc(ingredients.sortOrder)),
    db
      .select()
      .from(steps)
      .where(eq(steps.recipeId, recipeId))
      .orderBy(asc(steps.order)),
  ]);

  return {
    recipe,
    ingredients: recipeIngredients,
    steps: recipeSteps,
  };
}

/**
 * タイトル・材料名・JSONタグ（json_each）の横断検索クエリ。
 * EXISTS サブクエリを使うことで、複数材料が一致しても同一レシピが重複しない。
 */
export function buildRecipesSearchQuery(queryText: string, tag: string | null) {
  const conditions: SQL[] = [];
  const trimmed = queryText.trim();

  if (trimmed.length > 0) {
    const pattern = `%${trimmed}%`;
    const keywordCondition = or(
      sql`${recipes.title} LIKE ${pattern}`,
      sql`EXISTS (
        SELECT 1 FROM ${ingredients}
        WHERE ${ingredients.recipeId} = ${recipes.id}
          AND ${ingredients.name} LIKE ${pattern}
      )`,
      sql`EXISTS (
        SELECT 1 FROM json_each(${recipes.tags})
        WHERE value LIKE ${pattern}
      )`
    );
    if (keywordCondition) {
      conditions.push(keywordCondition);
    }
  }

  if (tag && tag.trim().length > 0) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM json_each(${recipes.tags})
        WHERE value = ${tag.trim()}
      )`
    );
  }

  return db
    .select()
    .from(recipes)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(recipes.updatedAt));
}
