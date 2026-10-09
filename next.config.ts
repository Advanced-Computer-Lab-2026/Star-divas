import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Opt in to exact LAN/tunnel hostnames locally; localhost is allowed by Next.
  allowedDevOrigins: (process.env.DEV_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((hostname) => hostname.trim())
    .filter(Boolean),
  reactCompiler: true,
  agentRules: false,
};

export default nextConfig;
