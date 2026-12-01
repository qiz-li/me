import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The one Tailwind stylesheet is a second hop on the critical path: the
  // browser can't discover it until the HTML is parsed, so it blocks first
  // paint for ~140ms on a cold cache. It's small and atomic, so ship it in a
  // <style> tag with the HTML rather than as a <link>. Production only — dev
  // still links. Costs repeat visitors the bytes on every document; worth it
  // for a single-route site with no cross-page cache to give up.
  experimental: {
    inlineCss: true,
  },
  // A stray lockfile in the home directory makes Next.js infer the wrong
  // workspace root without this.
  turbopack: {
    root: __dirname,
  },
  images: {
    // Photos are pre-rendered at build time (scripts/optimize-images.mjs,
    // served by components/photo.tsx), not by the runtime optimizer. These
    // are the only widths Next will put in a srcset, so they are the only
    // ones the script renders: panels show at 240–280 CSS px and experience
    // photos at 420–440, at 1x to 3x. Keep the two lists in step.
    imageSizes: [256, 384],
    deviceSizes: [640, 828, 1080, 1320],
  },
  async headers() {
    return [
      {
        // Without this the host serves /public files with max-age=5, so the
        // CDN re-fetches the videos from origin for nearly every viewer.
        // Immutable is a promise: replacing a clip means renaming the file.
        source: "/:path(.*\\.mp4|_img/.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
