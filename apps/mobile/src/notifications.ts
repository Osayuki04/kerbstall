import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { router } from "expo-router";
import { openRef } from "@/lib/links";
import { Platform } from "react-native";
import { api } from "./lib/api";

/**
 * Push set-up (C31). Categories give lock-screen actions. The API names the category on each push:
 * booking_reminder (Confirm, Cancel), order_ready (Directions), booking_abandoned (Finish booking) and,
 * for business people, new_booking (View). Taps open the notification's ref (see lib/links).
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }),
});

export async function setUpCategories() {
  await Notifications.setNotificationCategoryAsync("booking_reminder", [
    // The booking is already confirmed; this just clears the reminder without opening the app.
    { identifier: "confirm", buttonTitle: "Confirm", options: { opensAppToForeground: false } },
    // Cancelling has refund rules to read first, so it opens the booking rather than cancelling from the lock screen.
    { identifier: "cancel", buttonTitle: "Cancel", options: { opensAppToForeground: true, isDestructive: true } },
  ]);
  await Notifications.setNotificationCategoryAsync("order_ready", [
    { identifier: "directions", buttonTitle: "Directions", options: { opensAppToForeground: true } },
  ]);
  await Notifications.setNotificationCategoryAsync("booking_abandoned", [
    { identifier: "finish", buttonTitle: "Finish booking", options: { opensAppToForeground: true } },
  ]);
  await Notifications.setNotificationCategoryAsync("new_booking", [
    { identifier: "view", buttonTitle: "View", options: { opensAppToForeground: true } },
  ]);
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", { name: "Bookings and orders", importance: Notifications.AndroidImportance.HIGH, lightColor: "#0B0B0B" });
  }
}

/** Asks for permission (once) and registers this device's Expo push token with the API. */
export async function registerForPush(): Promise<void> {
  if (!Device.isDevice) return;
  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  const token = (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
  await api.POST("/v1/me/devices", { body: { token, platform: Platform.OS } });
}

export function listenForTaps(): () => void {
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const data = r.notification.request.content.data as { type?: string; id?: string };
    if (r.actionIdentifier === "confirm") {
      void Notifications.dismissNotificationAsync(r.notification.request.identifier);
      return;
    }
    if (r.actionIdentifier === "finish" && data.type === "appointment" && data.id) {
      // The abandoned booking was released; start again from the business, keeping nothing stale.
      void api.GET("/v1/bookings/{id}", { params: { path: { id: data.id } } }).then(({ data: b }) => {
        if (b?.business?.slug) router.push({ pathname: "/(customer)/business/[slug]", params: { slug: b.business.slug } });
      });
      return;
    }
    openRef(data.type, data.id);
  });
  return () => sub.remove();
}
