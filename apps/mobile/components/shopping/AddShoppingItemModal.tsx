import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { INGREDIENT_CATEGORIES, type IngredientCategory } from "@recipe/shared";
import { colors, radius, spacing } from "@/constants/theme";

type AddShoppingItemModalProps = {
  visible: boolean;
  onClose: () => void;
  onAdd: (input: {
    name: string;
    amount: string;
    unit: string | null;
    category: IngredientCategory;
  }) => Promise<void>;
};

export function AddShoppingItemModal({
  visible,
  onClose,
  onAdd,
}: AddShoppingItemModalProps) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("1");
  const [unit, setUnit] = useState("");
  const [category, setCategory] = useState<IngredientCategory>("その他");
  const [isSaving, setIsSaving] = useState(false);

  const reset = () => {
    setName("");
    setAmount("1");
    setUnit("");
    setCategory("その他");
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = async () => {
    if (!name.trim()) return;
    setIsSaving(true);
    try {
      await onAdd({
        name: name.trim(),
        amount: amount.trim() || "適量",
        unit: unit.trim() || null,
        category,
      });
      reset();
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={styles.dismissArea} onPress={handleClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>アイテムを手動追加</Text>
            <Pressable onPress={handleClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </Pressable>
          </View>

          <Text style={styles.label}>品名 *</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="例: 牛乳、キッチンペーパー"
            placeholderTextColor={colors.textMuted}
            autoFocus
          />

          <View style={styles.row}>
            <View style={styles.flex1}>
              <Text style={styles.label}>分量</Text>
              <TextInput
                style={styles.input}
                value={amount}
                onChangeText={setAmount}
                placeholder="例: 1, 適量"
                placeholderTextColor={colors.textMuted}
              />
            </View>
            <View style={styles.unitBox}>
              <Text style={styles.label}>単位</Text>
              <TextInput
                style={styles.input}
                value={unit}
                onChangeText={setUnit}
                placeholder="本, 個"
                placeholderTextColor={colors.textMuted}
              />
            </View>
          </View>

          <Text style={styles.label}>売り場カテゴリ</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryRow}
          >
            {INGREDIENT_CATEGORIES.map((cat) => {
              const selected = cat === category;
              return (
                <Pressable
                  key={cat}
                  style={[styles.chip, selected && styles.chipSelected]}
                  onPress={() => setCategory(cat)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      selected && styles.chipTextSelected,
                    ]}
                  >
                    {cat}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable
            style={[
              styles.submitBtn,
              (!name.trim() || isSaving) && styles.btnDisabled,
            ]}
            onPress={handleSubmit}
            disabled={!name.trim() || isSaving}
          >
            <Text style={styles.submitBtnText}>買い物リストに追加</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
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
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.xs,
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
  },
  label: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    marginTop: spacing.xs,
  },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    color: colors.text,
    fontSize: 14,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  row: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
  },
  unitBox: {
    width: 110,
  },
  categoryRow: {
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipSelected: {
    backgroundColor: colors.accentDim,
    borderColor: colors.accent,
  },
  chipText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  chipTextSelected: {
    color: colors.accent,
  },
  submitBtn: {
    backgroundColor: colors.accent,
    paddingVertical: 14,
    borderRadius: radius.md,
    alignItems: "center",
    marginTop: spacing.md,
  },
  submitBtnText: {
    color: colors.accentText,
    fontWeight: "800",
    fontSize: 15,
  },
  btnDisabled: {
    opacity: 0.5,
  },
});
