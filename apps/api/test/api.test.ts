import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createApp, type Bindings } from "../src/index";

const baseEnv: Bindings = {
  GEMINI_API_KEY: "test-gemini-key",
  APP_SECRET_TOKEN: "test-secret-token",
  PARSE_RATE_LIMITER: {
    limit: async () => ({ success: true }),
  },
};

describe("@recipe/api", () => {
  it("responds to / and /health without auth", async () => {
    const app = createApp();
    const rootRes = await app.request("/", undefined, baseEnv);
    assert.equal(rootRes.status, 200);
    assert.deepEqual(await rootRes.json(), {
      service: "recipe-parse-api",
      status: "ok",
    });

    const res = await app.request("/health", undefined, baseEnv);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: "ok" });
  });

  it("handles CORS preflight allowing X-App-Token", async () => {
    const app = createApp();
    const res = await app.request(
      "/api/parse-recipe",
      {
        method: "OPTIONS",
        headers: {
          Origin: "http://localhost:8081",
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "Content-Type, X-App-Token",
        },
      },
      baseEnv
    );
    assert.equal(res.status, 204);
    const allowHeaders = res.headers.get("access-control-allow-headers") ?? "";
    assert.match(allowHeaders, /X-App-Token/i);
  });

  it("returns 401 when X-App-Token is missing or invalid", async () => {
    const app = createApp();
    const resMissing = await app.request(
      "/api/parse-recipe",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memo: "卵2個を焼く" }),
      },
      baseEnv
    );
    assert.equal(resMissing.status, 401);

    const resWrong = await app.request(
      "/api/parse-recipe",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-App-Token": "wrong-token",
        },
        body: JSON.stringify({ memo: "卵2個を焼く" }),
      },
      baseEnv
    );
    assert.equal(resWrong.status, 401);
  });

  it("returns 429 when rate limiter rejects the request", async () => {
    const app = createApp();
    const res = await app.request(
      "/api/parse-recipe",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-App-Token": baseEnv.APP_SECRET_TOKEN,
          "cf-connecting-ip": "203.0.113.10",
        },
        body: JSON.stringify({ memo: "卵2個を焼く" }),
      },
      {
        ...baseEnv,
        PARSE_RATE_LIMITER: {
          limit: async () => ({ success: false }),
        },
      }
    );
    assert.equal(res.status, 429);
  });

  it("returns 400 when memo is too short", async () => {
    const app = createApp();
    const res = await app.request(
      "/api/parse-recipe",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-App-Token": baseEnv.APP_SECRET_TOKEN,
        },
        body: JSON.stringify({ memo: "卵" }),
      },
      baseEnv
    );
    assert.equal(res.status, 400);
  });

  it("returns 502 when AI returns malformed JSON or invalid schema", async () => {
    const appBadJson = createApp({
      generateStructuredRecipe: async () => "{not-json",
    });
    const resBadJson = await appBadJson.request(
      "/api/parse-recipe",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-App-Token": baseEnv.APP_SECRET_TOKEN,
        },
        body: JSON.stringify({ memo: "卵2個を焼く" }),
      },
      baseEnv
    );
    assert.equal(resBadJson.status, 502);

    const appBadSchema = createApp({
      generateStructuredRecipe: async () =>
        JSON.stringify({ title: "無効", ingredients: "not-array" }),
    });
    const resBadSchema = await appBadSchema.request(
      "/api/parse-recipe",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-App-Token": baseEnv.APP_SECRET_TOKEN,
        },
        body: JSON.stringify({ memo: "卵2個を焼く" }),
      },
      baseEnv
    );
    assert.equal(resBadSchema.status, 502);
  });

  it("returns 200 with normalized recipe data on valid AI output", async () => {
    const app = createApp({
      generateStructuredRecipe: async () =>
        JSON.stringify({
          title: "  簡単オムレツ  ",
          servings: 1,
          prepTimeMinutes: 5,
          ingredients: [
            {
              name: "卵",
              amount: "2",
              unit: "個",
              category: "卵・乳製品・大豆製品",
              note: "溶いておく",
            },
            {
              name: "塩",
              amount: "少々",
              unit: null,
              category: "調味料・油",
              note: null,
            },
          ],
          steps: [
            { order: 3, instruction: "  フライパンで焼く  ", timerSeconds: 90 },
            { order: 7, instruction: "  皿に盛る  ", timerSeconds: null },
          ],
          tags: ["卵", " 卵 ", "時短", "朝ごはん"],
        }),
    });

    const res = await app.request(
      "/api/parse-recipe",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-App-Token": baseEnv.APP_SECRET_TOKEN,
        },
        body: JSON.stringify({ memo: "卵2個と塩少々をフライパンで90秒焼く" }),
      },
      baseEnv
    );

    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      data: {
        title: string;
        steps: Array<{ order: number; instruction: string }>;
        tags: string[];
      };
    };
    assert.equal(body.data.title, "簡単オムレツ");
    assert.deepEqual(
      body.data.steps.map((s) => s.order),
      [1, 2]
    );
    assert.deepEqual(body.data.tags, ["卵", "時短", "朝ごはん"]);
  });
});
