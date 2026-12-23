// The e2e build talks to the API on the CI host over plain HTTP (http://10.0.2.2:8080 from the emulator).
// Android release builds block cleartext traffic, so allow it in that build only; store builds stay HTTPS-only.
const { withAndroidManifest } = require("expo/config-plugins");

module.exports = function withE2eCleartext(config) {
  return withAndroidManifest(config, (c) => {
    const app = c.modResults.manifest.application?.[0];
    if (app) app.$["android:usesCleartextTraffic"] = "true";
    return c;
  });
};
