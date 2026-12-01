"use client";

import { getImageProps, type ImageLoader, type StaticImageData } from "next/image";
import manifest from "@/lib/image-manifest.json";

// Serves a photo from the static renditions scripts/optimize-images.mjs
// writes to public/_img, instead of Next's runtime optimizer: AVIF where the
// browser takes it, WebP otherwise, chosen by <picture> since static files
// can't negotiate on Accept.
function loaderFor(ext: "avif" | "webp"): ImageLoader {
  return ({ src, width }) => {
    const name = src.split("/").pop()!.split(".")[0];
    const hash = (manifest as Record<string, string>)[name];
    if (!hash) {
      throw new Error(`${name} has no renditions: run scripts/optimize-images.mjs`);
    }
    return `/_img/${name}-${hash}-${width}.${ext}`;
  };
}
const avif = loaderFor("avif");
const webp = loaderFor("webp");

// The blur placeholder is a background-image behind the photo. next/image
// drops it once the photo loads; do the same, including for a photo that
// finished loading before hydration (its load event has already fired).
function clearPlaceholder(img: HTMLImageElement | null) {
  if (img?.complete) img.style.backgroundImage = "none";
}

export function Photo({
  src,
  alt,
  sizes,
  className,
  placeholder,
  loading,
  fetchPriority,
}: {
  src: StaticImageData;
  alt: string;
  sizes: string;
  className?: string;
  placeholder?: "blur";
  loading?: "eager" | "lazy";
  fetchPriority?: "high" | "low" | "auto";
}) {
  const common = { src, alt, sizes };
  const {
    props: { srcSet: avifSrcSet },
  } = getImageProps({ ...common, loader: avif });
  const { props } = getImageProps({
    ...common,
    loader: webp,
    placeholder,
    loading,
    fetchPriority,
    className,
  });

  return (
    <picture>
      <source type="image/avif" srcSet={avifSrcSet} sizes={sizes} />
      <img
        {...props}
        alt={alt}
        ref={placeholder ? clearPlaceholder : undefined}
        onLoad={
          placeholder
            ? (e) => {
                e.currentTarget.style.backgroundImage = "none";
              }
            : undefined
        }
      />
    </picture>
  );
}
