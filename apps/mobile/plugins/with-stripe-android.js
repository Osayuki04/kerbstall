// Android build settings for @stripe/stripe-react-native.
// Stripe's card-issuing push provisioning depends on Google's play-services-tapandpay, which is not published.
// Kerbstall never issues cards, so the dependency is compile-only, but two release steps still trip over it:
// - release lint resolves its classpath and fails to download it, so release lint is off;
// - R8 sees Stripe classes that refer to it and stops, so R8 is told those classes are absent on purpose.
const fs = require("fs");
const path = require("path");
const { withAppBuildGradle, withDangerousMod } = require("expo/config-plugins");

const RULES = `
# Stripe card-issuing push provisioning (not used by Kerbstall; its Google Pay dependency is not published)
-dontwarn com.stripe.android.pushProvisioning.**
-dontwarn com.google.android.gms.tapandpay.**
`;

function withReleaseLintOff(config) {
  return withAppBuildGradle(config, (c) => {
    if (!c.modResults.contents.includes("checkReleaseBuilds false")) {
      c.modResults.contents = c.modResults.contents.replace(
        /^android\s*\{/m,
        (start) => `${start}\n    lint {\n        checkReleaseBuilds false\n    }`,
      );
    }
    return c;
  });
}

function withProguardRules(config) {
  return withDangerousMod(config, [
    "android",
    async (c) => {
      const file = path.join(c.modRequest.platformProjectRoot, "app", "proguard-rules.pro");
      const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
      if (!current.includes("com.stripe.android.pushProvisioning")) fs.writeFileSync(file, current + RULES);
      return c;
    },
  ]);
}

module.exports = function withStripeAndroid(config) {
  return withProguardRules(withReleaseLintOff(config));
};
