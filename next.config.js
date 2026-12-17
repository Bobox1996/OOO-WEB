const nextConfig = {
  ...(process.env.OOO_CINEMA_PREVIEW === "1" && { devIndicators: false }),
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdebmhgnxgwciwyqnhzp.supabase.co",
        port: "",
        pathname: "/storage/v1/object/public/**",
      },
    ],
    // Enable modern image formats for better compression
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [{
      source: "/console/covers/:file",
      headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
    }];
  },
  // Increase body size limit for API routes (for base64 image uploads)
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
};

module.exports = async (phase) => {
  // Run before Next collects static files, even when the host invokes
  // next build directly and skips npm lifecycle scripts.
  if (phase === "phase-production-build") {
    await import("./scripts/prepare-console-covers.mjs");
  }
  return nextConfig;
};
