// iOS build fix. @clerk/expo includes a native Google Sign-In module whose Swift
// dependency AppCheckCore imports GoogleUtilities and RecaptchaInterop. Those
// pods don't define modules, so `pod install` stops with "The following Swift pods
// cannot yet be integrated as static libraries". Turning on modular headers for
// just those two pods fixes it without changing how anything else is linked.

const { withDangerousMod } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

const PODS = ["GoogleUtilities", "RecaptchaInterop"];
const MARKER = "# withGoogleModularHeaders";

function addModularHeaders(podfile) {
  if (podfile.includes(MARKER)) return podfile;
  const lines = PODS.map((p) => `  pod '${p}', :modular_headers => true`).join("\n");
  // Put the pods inside the app target, right after the Expo modules are added.
  const anchor = /^(\s*)use_expo_modules!.*$/m;
  if (!anchor.test(podfile)) {
    throw new Error("withGoogleModularHeaders: could not find use_expo_modules! in the Podfile");
  }
  return podfile.replace(anchor, (line) => `${line}\n  ${MARKER}\n${lines}`);
}

const withGoogleModularHeaders = (config) =>
  withDangerousMod(config, [
    "ios",
    async (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, "Podfile");
      fs.writeFileSync(file, addModularHeaders(fs.readFileSync(file, "utf8")));
      return cfg;
    },
  ]);

module.exports = withGoogleModularHeaders;
module.exports.addModularHeaders = addModularHeaders;
