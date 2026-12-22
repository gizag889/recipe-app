import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, type AppStateStatus } from "react-native";
import * as Haptics from "expo-haptics";
import {
  cancelTimerNotification,
  scheduleTimerNotification,
} from "@/lib/notifications";

export type TimerState = {
  durationSeconds: number;
  remainingSeconds: number;
  endAt: number | null;
  isRunning: boolean;
  isFinished: boolean;
  notificationId: string | null;
};

type StepTimerInput = {
  id: string;
  order: number;
  instruction: string;
  timerSeconds: number | null;
};

export function useCookingTimers(steps: StepTimerInput[]) {
  const [timers, setTimers] = useState<Record<string, TimerState>>({});
  const timersRef = useRef<Record<string, TimerState>>({});
  timersRef.current = timers;

  // 新しく登場したタイマー手順を初期化
  useEffect(() => {
    setTimers((prev) => {
      let changed = false;
      const next = { ...prev };

      for (const step of steps) {
        if (!step.timerSeconds || step.timerSeconds <= 0) continue;
        const existing = next[step.id];
        if (!existing) {
          next[step.id] = {
            durationSeconds: step.timerSeconds,
            remainingSeconds: step.timerSeconds,
            endAt: null,
            isRunning: false,
            isFinished: false,
            notificationId: null,
          };
          changed = true;
        } else if (
          !existing.isRunning &&
          existing.durationSeconds !== step.timerSeconds
        ) {
          next[step.id] = {
            durationSeconds: step.timerSeconds,
            remainingSeconds: step.timerSeconds,
            endAt: null,
            isRunning: false,
            isFinished: false,
            notificationId: null,
          };
          changed = true;
        }
      }

      return changed ? next : prev;
    });
  }, [steps]);

  const syncRemaining = useCallback(() => {
    const now = Date.now();
    let anyFinished = false;

    setTimers((prev) => {
      let changed = false;
      const next: Record<string, TimerState> = { ...prev };

      for (const [stepId, state] of Object.entries(prev)) {
        if (!state.isRunning || state.endAt === null) continue;
        const remaining = Math.max(0, Math.ceil((state.endAt - now) / 1000));
        if (remaining === 0) {
          next[stepId] = {
            ...state,
            remainingSeconds: 0,
            endAt: null,
            isRunning: false,
            isFinished: true,
            notificationId: null,
          };
          changed = true;
          anyFinished = true;
        } else if (remaining !== state.remainingSeconds) {
          next[stepId] = {
            ...state,
            remainingSeconds: remaining,
          };
          changed = true;
        }
      }

      return changed ? next : prev;
    });

    if (anyFinished) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {}
      );
    }
  }, []);

  const hasRunning = Object.values(timers).some((t) => t.isRunning);

  useEffect(() => {
    if (!hasRunning) return;
    const interval = setInterval(syncRemaining, 500);
    return () => clearInterval(interval);
  }, [hasRunning, syncRemaining]);

  // バックグラウンド復帰時に endAt との差分で即座に同期
  useEffect(() => {
    const subscription = AppState.addEventListener(
      "change",
      (nextState: AppStateStatus) => {
        if (nextState === "active") {
          syncRemaining();
        }
      }
    );
    return () => subscription.remove();
  }, [syncRemaining]);

  // 画面アンマウント時に予約済み通知を掃除
  useEffect(() => {
    return () => {
      for (const state of Object.values(timersRef.current)) {
        if (state.notificationId) {
          cancelTimerNotification(state.notificationId).catch(() => {});
        }
      }
    };
  }, []);

  const startTimer = useCallback(async (step: StepTimerInput) => {
    if (!step.timerSeconds || step.timerSeconds <= 0) return;

    const current = timersRef.current[step.id];
    const baseSeconds =
      current && !current.isFinished && current.remainingSeconds > 0
        ? current.remainingSeconds
        : step.timerSeconds;

    if (current?.notificationId) {
      await cancelTimerNotification(current.notificationId);
    }

    const endAt = Date.now() + baseSeconds * 1000;
    const notificationId = await scheduleTimerNotification(
      step.order,
      step.instruction,
      baseSeconds
    );

    setTimers((prev) => ({
      ...prev,
      [step.id]: {
        durationSeconds: step.timerSeconds ?? baseSeconds,
        remainingSeconds: baseSeconds,
        endAt,
        isRunning: true,
        isFinished: false,
        notificationId,
      },
    }));

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, []);

  const pauseTimer = useCallback(async (stepId: string) => {
    const current = timersRef.current[stepId];
    if (!current || !current.isRunning) return;

    const remaining =
      current.endAt !== null
        ? Math.max(0, Math.ceil((current.endAt - Date.now()) / 1000))
        : current.remainingSeconds;

    await cancelTimerNotification(current.notificationId);

    setTimers((prev) => ({
      ...prev,
      [stepId]: {
        ...current,
        remainingSeconds: remaining,
        endAt: null,
        isRunning: false,
        isFinished: remaining === 0,
        notificationId: null,
      },
    }));

    Haptics.selectionAsync().catch(() => {});
  }, []);

  const resetTimer = useCallback(
    async (stepId: string, durationSeconds: number) => {
      const current = timersRef.current[stepId];
      if (current?.notificationId) {
        await cancelTimerNotification(current.notificationId);
      }

      setTimers((prev) => ({
        ...prev,
        [stepId]: {
          durationSeconds,
          remainingSeconds: durationSeconds,
          endAt: null,
          isRunning: false,
          isFinished: false,
          notificationId: null,
        },
      }));

      Haptics.selectionAsync().catch(() => {});
    },
    []
  );

  return {
    timers,
    startTimer,
    pauseTimer,
    resetTimer,
  };
}
