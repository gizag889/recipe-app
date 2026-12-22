import { useMemo, useState } from "react";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";
import { db } from "@/db/client";
import { recipes } from "@/db/schema";
import { buildRecipesSearchQuery } from "@/db/repositories/recipe";

export function useRecipesSearch() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  const { data: filteredRecipes = [], error } = useLiveQuery(
    buildRecipesSearchQuery(searchQuery, selectedTag),
    [searchQuery, selectedTag]
  );

  const { data: allRecipes = [] } = useLiveQuery(
    db.select({ tags: recipes.tags }).from(recipes)
  );

  const availableTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of allRecipes) {
      for (const tag of row.tags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ja"))
      .map(([tag]) => tag);
  }, [allRecipes]);

  const toggleTag = (tag: string) => {
    setSelectedTag((prev) => (prev === tag ? null : tag));
  };

  return {
    searchQuery,
    setSearchQuery,
    selectedTag,
    toggleTag,
    clearTag: () => setSelectedTag(null),
    availableTags,
    recipes: filteredRecipes,
    error,
  };
}
