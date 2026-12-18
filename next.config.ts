import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  // Proof files can be up to 2 MB; leave room for the other form fields.
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
};

export default nextConfig;
