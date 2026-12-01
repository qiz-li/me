// Pre-renders every photo to the widths <Photo> asks for, as AVIF and WebP,
// into public/_img. Runs before `next dev` and `next build`.
//
// Why: Next's runtime optimizer (/_next/image) encodes on the first request
// each CloudFront edge sees, and on Amplify that costs 1.5–5s. With a handful
// of visitors a day spread over many edges, almost every visit was that first
// request (RUM: the five slowest resources on slow loads were these photos,
// all "waiting" on the server, not downloading). Static files skip it.
//
// Outputs are named <name>-<content hash>-<width>.<ext>, so they can be cached
// immutably; lib/image-manifest.json maps each name to its current hash.
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

// Keep in step with images.imageSizes + images.deviceSizes in next.config.ts:
// they are the widths Next writes into every srcset.
const WIDTHS = [256, 384, 640, 828, 1080, 1320];
const SOURCES = ["public/experience", "public/panels"];
const OUT = "public/_img";
const MANIFEST = "lib/image-manifest.json";

const root = path.join(import.meta.dirname, "..");
const out = path.join(root, OUT);

const manifest = {};
const jobs = [];
for (const dir of SOURCES) {
  for (const file of await readdir(path.join(root, dir))) {
    if (!/\.(jpe?g|png|webp)$/i.test(file)) continue;
    // Static imports come back as /_next/static/media/<name>.<hash>.<ext>, and
    // the loader keys on <name>, so names must be unique across SOURCES.
    const name = file.split(".")[0];
    if (name in manifest) throw new Error(`duplicate image name: ${name}`);
    const input = await readFile(path.join(root, dir, file));
    const hash = createHash("sha256").update(input).digest("hex").slice(0, 10);
    manifest[name] = hash;
    jobs.push({ name, hash, input });
  }
}

// Leave alone what this exact manifest already produced, so dev restarts and
// repeat builds are instant; anything stale gets rebuilt.
let previous = {};
try {
  previous = JSON.parse(await readFile(path.join(root, MANIFEST), "utf8"));
} catch {}
const existing = new Set(await readdir(out).catch(() => []));
const expected = new Set();

const started = Date.now();
let made = 0;
await Promise.all(
  jobs.map(async ({ name, hash, input }) => {
    for (const width of WIDTHS) {
      for (const ext of ["avif", "webp"]) {
        const file = `${name}-${hash}-${width}.${ext}`;
        expected.add(file);
        if (previous[name] === hash && existing.has(file)) continue;
        // Same settings as Next's own optimizer at quality 60, which is what
        // these photos were tuned at.
        const img = sharp(input)
          .rotate()
          .resize(width, undefined, { withoutEnlargement: true });
        const buf =
          ext === "avif"
            ? await img.avif({ quality: 40, effort: 4 }).toBuffer()
            : await img.webp({ quality: 60 }).toBuffer();
        await mkdir(out, { recursive: true });
        await writeFile(path.join(out, file), buf);
        made++;
      }
    }
  }),
);

for (const file of existing) {
  if (!expected.has(file)) await rm(path.join(out, file));
}
await writeFile(
  path.join(root, MANIFEST),
  JSON.stringify(manifest, null, 2) + "\n",
);
console.log(
  `optimize-images: ${made} written, ${expected.size - made} reused, ${Date.now() - started}ms`,
);
