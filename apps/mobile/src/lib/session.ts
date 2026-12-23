import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { createAuthSession } from "@plug/api-client";
import { config } from "./config";

/**
 * Username and password sign-in against the Plug API. The access and refresh tokens live in the Keychain / Keystore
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

/** Signs out here and ends the sign-in on the API. */
export const clearSession = () => auth.signOut();
