import { createPlugClient } from "@plug/api-client";
import { config } from "./config";
import { auth, getToken } from "./session";
import { useSession } from "@/stores/session";

export const api = createPlugClient({
  baseUrl: config.apiUrl,
  getToken,
  // Try one refresh; if the session is gone, show the signed-out state.
  onUnauthorized: () => {
    void auth.handleUnauthorized().then(async () => {
      if (!(await auth.isSignedIn())) useSession.getState().signedOut();
    });
  },
});

auth.onChange((signedIn) => {
  if (!signedIn) useSession.getState().signedOut();
});

export { unwrap, ApiError, type Schemas } from "@plug/api-client";
