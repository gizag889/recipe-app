import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, spacing } from "@/constants/theme";
import type { TimerState } from "@/hooks/useCookingTimers";

type TimerBadgeProps = {
  durationSeconds: number;
  state?: TimerState;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
};

export function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${minutes}:${pad(seconds)}`;
}

export function TimerBadge({
  durationSeconds,
  state,
  onStart,
  onPause,
  onReset,
}: TimerBadgeProps) {
  const isRunning = state?.isRunning ?? false;
  const isFinished = state?.isFinished ?? false;
  const remaining = state?.remainingSeconds ?? durationSeconds;
  const isModified = remaining !== durationSeconds || isFinished;

  return (
    <View
      style={[
        styles.container,
        isRunning && styles.containerRunning,
        isFinished && styles.containerFinished,
      ]}
    >
      <Pressable
        style={styles.mainBtn}
        onPress={isRunning ? onPause : onStart}
      >
        <Ionicons
          name={isRunning ? "pause" : isFinished ? "checkmark-circle" : "play"}
          size={15}
          color={
            isFinished
              ? colors.success
              : isRunning
                ? colors.warm
                : colors.accent
          }
        />
        <Text
          style={[
            styles.timeText,
            isRunning && styles.timeTextRunning,
            isFinished && styles.timeTextFinished,
          ]}
        >
          {isFinished ? "完了!" : formatSeconds(remaining)}
        </Text>
      </Pressable>

      {isModified ? (
        <Pressable
          style={styles.resetBtn}
          onPress={onReset}
          hitSlop={8}
        >
          <Ionicons name="refresh" size={14} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: colors.accentDim,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.accent,
    marginTop: spacing.sm,
    overflow: "hidden",
  },
  containerRunning: {
    backgroundColor: colors.warmDim,
    borderColor: colors.warm,
  },
  containerFinished: {
    backgroundColor: colors.successDim,
    borderColor: colors.success,
  },
  mainBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  timeText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  timeTextRunning: {
    color: colors.warm,
  },
  timeTextFinished: {
    color: colors.success,
  },
  resetBtn: {
    paddingRight: 10,
    paddingLeft: 2,
    paddingVertical: 6,
  },
});
