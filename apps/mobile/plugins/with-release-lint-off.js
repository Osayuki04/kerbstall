// Turns off Android lint for release builds. Release lint resolves Stripe's card-issuing push-provisioning
// classpath, which needs Google's play-services-tapandpay; that artifact is not published, so the build fails
// even though Plug never issues cards and the dependency is compile-only.
const { withAppBuildGradle } = require("expo/config-plugins");

module.exports = function withReleaseLintOff(config) {
  return withAppBuildGradle(config, (c) => {
    if (!c.modResults.contents.includes("checkReleaseBuilds false")) {
      c.modResults.contents = c.modResults.contents.replace(
        /^android\s*\{/m,
        (start) => `${start}\n    lint {\n        checkReleaseBuilds false\n    }`,
      );
    }
    return c;
  });
};
