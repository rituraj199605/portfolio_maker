import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The public page (app/[username]/route.ts) is a force-dynamic route handler with
  // explicit CDN cache headers (design-spec G.2); we keep Next's own caching simple.
  reactStrictMode: true,
};

export default nextConfig;
