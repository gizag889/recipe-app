import React, { useEffect, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { categoryColors, colors, radius, spacing } from "@/constants/theme";
import type { IngredientRow } from "@/db/schema";

type IngredientPickerSheetProps = {
  visible: boolean;
  ingredients: IngredientRow[];
  onClose: () => void;
  onConfirm: (selected: IngredientRow[]) => Promise<void> | void;
};

export function IngredientPickerSheet({
  visible,
  ingredients,
  onClose,
  onConfirm,
}: IngredientPickerSheetProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (visible) {
      setSelectedIds(new Set(ingredients.map((item) => item.id)));
    }
  }, [visible, ingredients]);

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleAll = () => {
    if (selectedIds.size === ingredients.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(ingredients.map((item) => item.id)));
    }
  };

  const excludeSeasonings = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const item of ingredients) {
        if (item.category === "調味料・油") {
          next.delete(item.id);
        }
      }
      return next;
    });
  };

  const hasSeasoningSelected = ingredients.some(
    (item) => item.category === "調味料・油" && selectedIds.has(item.id)
  );

  const handleConfirm = async () => {
    const selected = ingredients.filter((item) => selectedIds.has(item.id));
    if (selected.length === 0) return;
    setIsSubmitting(true);
    try {
      await onConfirm(selected);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>買い物リストに追加する材料</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </Pressable>
          </View>

          <View style={styles.quickRow}>
            <Pressable style={styles.quickChip} onPress={toggleAll}>
              <Text style={styles.quickChipText}>
                {selectedIds.size === ingredients.length
                  ? "すべて解除"
                  : "すべて選択"}
              </Text>
            </Pressable>
            {hasSeasoningSelected ? (
              <Pressable style={styles.quickChip} onPress={excludeSeasonings}>
                <Text style={styles.quickChipText}>調味料・油を除外</Text>
              </Pressable>
            ) : null}
          </View>

          <ScrollView style={styles.list}>
            {ingredients.map((item) => {
              const checked = selectedIds.has(item.id);
              const badge = categoryColors[item.category];
              return (
                <Pressable
                  key={item.id}
                  style={styles.row}
                  onPress={() => toggleItem(item.id)}
                >
                  <Ionicons
                    name={checked ? "checkbox" : "square-outline"}
                    size={22}
                    color={checked ? colors.accent : colors.textMuted}
                  />
                  <View style={styles.itemInfo}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Text style={styles.itemAmount}>
                      {item.amount}
                      {item.unit ?? ""}
                    </Text>
                  </View>
                  <View
                    style={[styles.categoryPill, { backgroundColor: badge.bg }]}
                  >
                    <Text style={[styles.categoryText, { color: badge.text }]}>
                      {item.category}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable
            style={[
              styles.confirmBtn,
              (selectedIds.size === 0 || isSubmitting) && styles.btnDisabled,
            ]}
            onPress={handleConfirm}
            disabled={selectedIds.size === 0 || isSubmitting}
          >
            <Ionicons name="cart-outline" size={18} color={colors.accentText} />
            <Text style={styles.confirmBtnText}>
              {selectedIds.size}件を買い物リストに追加
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    paddingTop: spacing.sm,
    maxHeight: "80%",
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.borderLight,
    alignSelf: "center",
    marginBottom: spacing.md,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
  },
  quickRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  quickChip: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  quickChipText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  list: {
    marginBottom: spacing.lg,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  itemAmount: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  categoryPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  categoryText: {
    fontSize: 11,
    fontWeight: "600",
  },
  confirmBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.accent,
    paddingVertical: 14,
    borderRadius: radius.md,
  },
  confirmBtnText: {
    color: colors.accentText,
    fontSize: 15,
    fontWeight: "800",
  },
  btnDisabled: {
    opacity: 0.5,
  },
});
