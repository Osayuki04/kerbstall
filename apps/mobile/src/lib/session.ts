import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { createAuthSession } from "@plug/api-client";
import { config } from "./config";
import { useSession } from "@/stores/session";

/**
 * Username and password sign-in against the Kerbstall API. The access and refresh tokens live in the Keychain / Keystore
 * through expo-secure-store (AsyncStorage on web builds) and are never logged.
 */
const KEY = "plug.auth";

const secure = {
  get: () => (Platform.OS === "web" ? AsyncStorage.getItem(KEY) : SecureStore.getItemAsync(KEY)),
  set: (v: string) => (Platform.OS === "web" ? AsyncStorage.setItem(KEY, v) : SecureStore.setItemAsync(KEY, v)),
  remove: () => (Platform.OS === "web" ? AsyncStorage.removeItem(KEY) : SecureStore.deleteItemAsync(KEY)),
};

export const auth = createAuthSession({ baseUrl: config.apiUrl, store: secure });

export const getToken = () => auth.accessToken();

/** Forgets which side and which business the last account used, so the next account starts clean. */
export function resetSide() {
  const s = useSession.getState();
  s.setBusiness(null);
  s.setMode("customer");
}

/** Signs out here and ends the sign-in on the API. */
export const clearSession = async () => {
  await auth.signOut();
  resetSide();
};
