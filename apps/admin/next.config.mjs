import { fileURLToPath } from "node:url";

export default {
  devIndicators: false,
  poweredByHeader: false,
  experimental: { cpus: 2 },
  webpack(config) {
    // Keep these paths in sync with tsconfig.json, independent of the build directory.
    config.resolve.alias = {
      ...config.resolve.alias,
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@shared": fileURLToPath(new URL("../../packages/shared/src", import.meta.url)),
    };
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      ".js": [".js", ".ts", ".tsx"],
    };
    return config;
  },
};
