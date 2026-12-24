import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Each language has its own root layout, so unknown addresses need a page of their own.
  experimental: { globalNotFound: true },
  // Its badge would cover the name of the piece at the bottom left.
  devIndicators: false,
};

export default nextConfig;
