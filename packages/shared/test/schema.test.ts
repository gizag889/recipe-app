import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { z } from "zod";
import {
  INGREDIENT_CATEGORIES,
  ParseRequestSchema,
  RecipeSchema,
  normalizeParsedRecipe,
} from "../src/schema.ts";

describe("@recipe/shared schema", () => {
  it("parses valid recipes with string amounts and nullable fields", () => {
    const parsed = RecipeSchema.parse({
      title: "鶏の照り焼き",
      servings: 2,
      prepTimeMinutes: 15,
      ingredients: [
        {
          name: "鶏もも肉",
          amount: "300",
          unit: "g",
          category: "肉・魚",
          note: "ひと口大に切る",
        },
        {
          name: "塩こしょう",
          amount: "適量",
          unit: null,
          category: "調味料・油",
          note: null,
        },
        {
          name: "玉ねぎ",
          amount: "1/2",
          unit: "個",
          category: "野菜・果物",
          note: null,
        },
      ],
      steps: [
        {
          order: 1,
          instruction: "皮目から中火で3分焼く。",
          timerSeconds: 180,
        },
        {
          order: 2,
          instruction: "調味料を加えて絡める。",
          timerSeconds: null,
        },
      ],
      tags: ["和食", "鶏肉", "時短"],
    });

    assert.equal(parsed.title, "鶏の照り焼き");
    assert.equal(parsed.ingredients[1]?.amount, "適量");
    assert.equal(parsed.ingredients[1]?.unit, null);
    assert.equal(parsed.ingredients[2]?.amount, "1/2");
    assert.equal(parsed.steps[0]?.timerSeconds, 180);
    assert.equal(INGREDIENT_CATEGORIES.length, 6);
  });

  it("normalizes step order, trims strings, and deduplicates tags up to 5", () => {
    const normalized = normalizeParsedRecipe({
      title: "  親子丼  ",
      servings: 1,
      prepTimeMinutes: 10,
      ingredients: [
        {
          name: "  卵 ",
          amount: " 2 ",
          unit: "  ",
          category: "卵・乳製品・大豆製品",
          note: "  ",
        },
      ],
      steps: [
        { order: 5, instruction: "  具材を煮る  ", timerSeconds: 120 },
        { order: 9, instruction: "  卵でとじる ", timerSeconds: 60 },
      ],
      tags: ["和食", " 和食 ", "時短", "鶏肉", "丼", "簡単", "定番"],
    });

    assert.equal(normalized.title, "親子丼");
    assert.equal(normalized.ingredients[0]?.name, "卵");
    assert.equal(normalized.ingredients[0]?.amount, "2");
    assert.equal(normalized.ingredients[0]?.unit, null);
    assert.equal(normalized.ingredients[0]?.note, null);
    assert.deepEqual(
      normalized.steps.map((s) => s.order),
      [1, 2]
    );
    assert.equal(normalized.steps[0]?.instruction, "具材を煮る");
    assert.deepEqual(normalized.tags, ["和食", "時短", "鶏肉", "丼", "簡単"]);
  });

  it("validates ParseRequestSchema memo boundaries", () => {
    assert.equal(ParseRequestSchema.safeParse({ memo: "   " }).success, false);
    assert.equal(ParseRequestSchema.safeParse({ memo: "1234" }).success, false);
    assert.equal(
      ParseRequestSchema.safeParse({ memo: "a".repeat(10001) }).success,
      false
    );
    const valid = ParseRequestSchema.safeParse({ memo: "  卵2個を焼く  " });
    assert.equal(valid.success, true);
    if (valid.success) {
      assert.equal(valid.data.memo, "卵2個を焼く");
    }
  });

  it("converts RecipeSchema cleanly with Zod v4 z.toJSONSchema", () => {
    const jsonSchema = z.toJSONSchema(RecipeSchema) as {
      type?: string;
      properties?: Record<string, unknown>;
    };
    assert.equal(jsonSchema.type, "object");
    assert.ok(jsonSchema.properties?.ingredients);
    assert.ok(jsonSchema.properties?.steps);
    assert.ok(jsonSchema.properties?.title);
  });
});
