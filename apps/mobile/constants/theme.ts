import type { IngredientCategory } from "@recipe/shared";

export const colors = {
  bg: "#121215",
  surface: "#1c1c21",
  surfaceAlt: "#26262e",
  surfaceElevated: "#2e2e38",
  border: "#34343f",
  borderLight: "#454554",
  text: "#f4f4f5",
  textSecondary: "#c4c4cc",
  textMuted: "#8e8e9a",
  accent: "#5eead4",
  accentDim: "#134e4a",
  accentText: "#0b1414",
  warm: "#fde047",
  warmDim: "#422006",
  danger: "#f87171",
  dangerDim: "#450a0a",
  success: "#4ade80",
  successDim: "#052e16",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 18,
  pill: 999,
} as const;

export const categoryColors: Record<
  IngredientCategory,
  { bg: string; text: string; icon: string }
> = {
  "野菜・果物": {
    bg: "#143525",
    text: "#86efac",
    icon: "leaf-outline",
  },
  "肉・魚": {
    bg: "#3b171b",
    text: "#fca5a5",
    icon: "fish-outline",
  },
  "卵・乳製品・大豆製品": {
    bg: "#3a2f12",
    text: "#fde68a",
    icon: "egg-outline",
  },
  "調味料・油": {
    bg: "#3b2314",
    text: "#fdba74",
    icon: "flask-outline",
  },
  "穀物・麺・パン": {
    bg: "#2d2515",
    text: "#f5d08a",
    icon: "nutrition-outline",
  },
  その他: {
    bg: "#252630",
    text: "#cbd5e1",
    icon: "basket-outline",
  },
};
