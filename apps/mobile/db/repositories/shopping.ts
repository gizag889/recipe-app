import * as Crypto from "expo-crypto";
import { asc, desc, eq } from "drizzle-orm";
import type { IngredientCategory, ParsedIngredient } from "@recipe/shared";
import { db } from "../client";
import { shoppingItems } from "../schema";

export async function addIngredientsToShoppingList(
  recipeId: string,
  recipeTitle: string,
  selectedIngredients: Pick<
    ParsedIngredient,
    "name" | "amount" | "unit" | "category"
  >[]
): Promise<void> {
  if (selectedIngredients.length === 0) return;

  await db.insert(shoppingItems).values(
    selectedIngredients.map((item) => ({
      id: Crypto.randomUUID(),
      recipeId,
      recipeTitle,
      name: item.name,
      amount: item.amount,
      unit: item.unit,
      category: item.category,
      isChecked: false,
    }))
  );
}

export async function addManualShoppingItem(input: {
  name: string;
  amount: string;
  unit: string | null;
  category: IngredientCategory;
}): Promise<void> {
  await db.insert(shoppingItems).values({
    id: Crypto.randomUUID(),
    recipeId: null,
    recipeTitle: null,
    name: input.name.trim(),
    amount: input.amount.trim(),
    unit: input.unit?.trim() || null,
    category: input.category,
    isChecked: false,
  });
}

export async function toggleShoppingItem(
  itemId: string,
  nextChecked: boolean
): Promise<void> {
  await db
    .update(shoppingItems)
    .set({ isChecked: nextChecked })
    .where(eq(shoppingItems.id, itemId));
}

export async function deleteShoppingItem(itemId: string): Promise<void> {
  await db.delete(shoppingItems).where(eq(shoppingItems.id, itemId));
}

export async function clearCheckedShoppingItems(): Promise<void> {
  await db.delete(shoppingItems).where(eq(shoppingItems.isChecked, true));
}

export function buildShoppingItemsQuery() {
  return db
    .select()
    .from(shoppingItems)
    .orderBy(asc(shoppingItems.isChecked), desc(shoppingItems.createdAt));
}
