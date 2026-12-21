import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // MCP route needs per-request instances; keep it on Node, not Edge.
  // (Set per-route via `export const runtime = "nodejs"`.)
};

export default nextConfig;
