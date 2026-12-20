import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The whole site is one prerendered page, so ship it as plain files (out/)
  // and let the CDN serve them. Run as a server app, a CDN miss on the page
  // woke a server that took 1–2s to start; a miss on a static file costs
  // ~0.15s. The few things that do need a server live in lambda/api.
  output: "export",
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
};

export default nextConfig;
