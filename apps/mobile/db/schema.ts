import {
  sqliteTable,
  text,
  integer,
  real,
  index,
} from "drizzle-orm/sqlite-core";
import { relations, sql } from "drizzle-orm";
import type { IngredientCategory } from "@recipe/shared";

export const recipes = sqliteTable(
  "recipes",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    servings: real("servings"),
    prepTimeMinutes: integer("prep_time_minutes"),
    tags: text("tags", { mode: "json" }).$type<string[]>().notNull().default([]),
    rawMemo: text("raw_memo").notNull(),
    sourceUrl: text("source_url"),
    isDraft: integer("is_draft", { mode: "boolean" }).notNull().default(false),
    imageUri: text("image_uri"),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [index("recipes_updated_at_idx").on(table.updatedAt)]
);

export const ingredients = sqliteTable(
  "ingredients",
  {
    id: text("id").primaryKey(),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    amount: text("amount").notNull(),
    unit: text("unit"),
    category: text("category").$type<IngredientCategory>().notNull(),
    note: text("note"),
    sortOrder: integer("sort_order").notNull(),
  },
  (table) => [
    index("ingredients_recipe_id_idx").on(table.recipeId),
    index("ingredients_name_idx").on(table.name),
  ]
);

export const steps = sqliteTable(
  "steps",
  {
    id: text("id").primaryKey(),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    order: integer("order").notNull(),
    instruction: text("instruction").notNull(),
    timerSeconds: integer("timer_seconds"),
  },
  (table) => [index("steps_recipe_id_idx").on(table.recipeId)]
);

export const shoppingItems = sqliteTable(
  "shopping_items",
  {
    id: text("id").primaryKey(),
    recipeId: text("recipe_id").references(() => recipes.id, {
      onDelete: "set null",
    }),
    // レシピ削除後や買い物中の一覧表示でも出典料理名が分かるようにスナップショット保持
    recipeTitle: text("recipe_title"),
    name: text("name").notNull(),
    amount: text("amount").notNull(),
    unit: text("unit"),
    category: text("category").$type<IngredientCategory>().notNull(),
    isChecked: integer("is_checked", { mode: "boolean" })
      .notNull()
      .default(false),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    index("shopping_items_category_checked_idx").on(
      table.category,
      table.isChecked
    ),
  ]
);

export const recipesRelations = relations(recipes, ({ many }) => ({
  ingredients: many(ingredients),
  steps: many(steps),
}));

export const ingredientsRelations = relations(ingredients, ({ one }) => ({
  recipe: one(recipes, {
    fields: [ingredients.recipeId],
    references: [recipes.id],
  }),
}));

export const stepsRelations = relations(steps, ({ one }) => ({
  recipe: one(recipes, {
    fields: [steps.recipeId],
    references: [recipes.id],
  }),
}));

export type RecipeRow = typeof recipes.$inferSelect;
export type IngredientRow = typeof ingredients.$inferSelect;
export type StepRow = typeof steps.$inferSelect;
export type ShoppingItemRow = typeof shoppingItems.$inferSelect;
