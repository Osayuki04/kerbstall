import { createPlugClient } from "@plug/api-client";
import { config } from "./config";
import { getToken } from "./session";
import { useSession } from "@/stores/session";

export const api = createPlugClient({
  baseUrl: config.apiUrl,
  getToken,
  onUnauthorized: () => useSession.getState().signedOut(),
});

export { unwrap, ApiError, type Schemas } from "@plug/api-client";
