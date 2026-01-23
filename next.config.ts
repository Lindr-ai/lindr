import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactCompiler: true,
  experimental: {
    externalDir: true,
  },
  serverExternalPackages: ["@react-pdf/renderer"],
};

export default nextConfig;
