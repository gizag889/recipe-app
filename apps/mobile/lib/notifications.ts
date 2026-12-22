import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

const TIMER_CHANNEL_ID = "cooking-timers";

let initialized = false;

export async function initNotifications(): Promise<void> {
  if (initialized || Platform.OS === "web") return;
  initialized = true;

  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(TIMER_CHANNEL_ID, {
        name: "調理タイマー",
        importance: Notifications.AndroidImportance.HIGH,
        sound: "default",
        vibrationPattern: [0, 300, 200, 300],
      });
    }
  } catch (err) {
    console.warn("Notifications init skipped:", err);
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
}

export async function scheduleTimerNotification(
  stepOrder: number,
  instruction: string,
  seconds: number
): Promise<string | null> {
  if (Platform.OS === "web") return null;

  try {
    const granted = await ensureNotificationPermission();
    if (!granted) return null;

    const preview =
      instruction.length > 40 ? `${instruction.slice(0, 40)}…` : instruction;

    return await Notifications.scheduleNotificationAsync({
      content: {
        title: `手順 ${stepOrder} のタイマーが終了しました`,
        body: preview,
        sound: "default",
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.max(1, Math.round(seconds)),
        repeats: false,
        ...(Platform.OS === "android" ? { channelId: TIMER_CHANNEL_ID } : {}),
      },
    });
  } catch (err) {
    console.warn("Failed to schedule timer notification:", err);
    return null;
  }
}

export async function cancelTimerNotification(
  notificationId: string | null | undefined
): Promise<void> {
  if (!notificationId || Platform.OS === "web") return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // すでに通知済み・キャンセル済みの場合は無視
  }
}
