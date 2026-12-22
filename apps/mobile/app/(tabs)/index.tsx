import React from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, spacing } from "@/constants/theme";
import { useRecipesSearch } from "@/hooks/useRecipesSearch";
import type { RecipeRow } from "@/db/schema";

export default function RecipesListScreen() {
  const router = useRouter();
  const {
    searchQuery,
    setSearchQuery,
    selectedTag,
    toggleTag,
    clearTag,
    availableTags,
    recipes,
    error,
  } = useRecipesSearch();

  const renderItem = ({ item }: { item: RecipeRow }) => (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={() => router.push(`/recipe/${item.id}`)}
    >
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {item.title}
        </Text>
        {item.isDraft ? (
          <View style={styles.draftBadge}>
            <Text style={styles.draftBadgeText}>下書き</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.metaRow}>
        {item.prepTimeMinutes != null ? (
          <View style={styles.metaItem}>
            <Ionicons
              name="time-outline"
              size={14}
              color={colors.textMuted}
            />
            <Text style={styles.metaText}>{item.prepTimeMinutes}分</Text>
          </View>
        ) : null}
        {item.servings != null ? (
          <View style={styles.metaItem}>
            <Ionicons
              name="people-outline"
              size={14}
              color={colors.textMuted}
            />
            <Text style={styles.metaText}>{item.servings}人前</Text>
          </View>
        ) : null}
        {item.isDraft ? (
          <Text style={styles.draftHint}>タップしてAI解析できます</Text>
        ) : null}
      </View>

      {item.tags && item.tags.length > 0 ? (
        <View style={styles.tagRow}>
          {item.tags.map((tag) => (
            <View key={tag} style={styles.tagChip}>
              <Text style={styles.tagText}>#{tag}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Pressable>
  );

  return (
    <View style={styles.container}>
      <View style={styles.searchSection}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="タイトル・材料名・タグで検索"
            placeholderTextColor={colors.textMuted}
            clearButtonMode="while-editing"
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
              <Ionicons
                name="close-circle"
                size={18}
                color={colors.textMuted}
              />
            </Pressable>
          ) : null}
        </View>

        {availableTags.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterTagRow}
          >
            <Pressable
              style={[
                styles.filterChip,
                selectedTag === null && styles.filterChipActive,
              ]}
              onPress={clearTag}
            >
              <Text
                style={[
                  styles.filterChipText,
                  selectedTag === null && styles.filterChipTextActive,
                ]}
              >
                すべて
              </Text>
            </Pressable>
            {availableTags.map((tag) => {
              const active = selectedTag === tag;
              return (
                <Pressable
                  key={tag}
                  style={[
                    styles.filterChip,
                    active && styles.filterChipActive,
                  ]}
                  onPress={() => toggleTag(tag)}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      active && styles.filterChipTextActive,
                    ]}
                  >
                    #{tag}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {error ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.errorText}>読み込みエラー: {error.message}</Text>
        </View>
      ) : (
        <FlatList
          data={recipes}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={
            recipes.length === 0 ? styles.emptyList : styles.listContent
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons
                name="restaurant-outline"
                size={48}
                color={colors.borderLight}
              />
              <Text style={styles.emptyTitle}>
                {searchQuery || selectedTag
                  ? "一致するレシピがありません"
                  : "レシピがまだありません"}
              </Text>
              <Text style={styles.emptySubtitle}>
                {searchQuery || selectedTag
                  ? "検索キーワードやタグを変更してください。"
                  : "右下の「＋」ボタンからレシピメモを貼り付けて登録しましょう。"}
              </Text>
            </View>
          }
        />
      )}

      <Pressable
        style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
        onPress={() => router.push("/import?mode=create")}
        accessibilityLabel="レシピを追加"
      >
        <Ionicons name="add" size={28} color={colors.accentText} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  searchSection: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    paddingVertical: 10,
  },
  filterTagRow: {
    gap: spacing.xs,
    paddingTop: 2,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: {
    backgroundColor: colors.accentDim,
    borderColor: colors.accent,
  },
  filterChipText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  filterChipTextActive: {
    color: colors.accent,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: 96,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: "center",
    padding: spacing.xxl,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  cardPressed: {
    opacity: 0.85,
    borderColor: colors.accent,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  cardTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
    lineHeight: 23,
  },
  draftBadge: {
    backgroundColor: colors.warmDim,
    borderWidth: 1,
    borderColor: colors.warm,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  draftBadgeText: {
    color: colors.warm,
    fontSize: 11,
    fontWeight: "700",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.md,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaText: {
    color: colors.textMuted,
    fontSize: 13,
  },
  draftHint: {
    color: colors.warm,
    fontSize: 12,
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
    marginTop: 2,
  },
  tagChip: {
    backgroundColor: colors.accentDim,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tagText: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: "600",
  },
  emptyContainer: {
    alignItems: "center",
    gap: spacing.sm,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
    marginTop: spacing.sm,
  },
  emptySubtitle: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 21,
  },
  errorText: {
    color: colors.danger,
    fontSize: 14,
  },
  fab: {
    position: "absolute",
    right: spacing.xl,
    bottom: spacing.xl,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  fabPressed: {
    transform: [{ scale: 0.95 }],
  },
});
