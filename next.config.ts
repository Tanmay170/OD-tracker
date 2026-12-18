import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // The sample data CSVs are read at runtime, so ship them with every server route.
  outputFileTracingIncludes: { "/**": ["./sample-data/**"] },
  // Proof files can be up to 2 MB; leave room for the other form fields.
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
};

export default nextConfig;
