export default {
  devIndicators: false,
  poweredByHeader: false,
  experimental: { cpus: 2 },
  webpack(config) {
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      ".js": [".js", ".ts", ".tsx"],
    };
    return config;
  },
};
