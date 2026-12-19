"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

/**
 * next/image that swaps to a local placeholder if the photo fails to load, so a dead
 * URL never shows a broken-image icon. The ref check covers images that failed
 * before React attached the onError handler (server-rendered pages).
 */
export function SafeImage({ fallback = "/placeholders/necklace.svg", ...props }: ImageProps & { fallback?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <Image
      {...props}
      alt={props.alt}
      src={failed ? fallback : props.src}
      onError={() => setFailed(true)}
      ref={(img) => { if (img && img.complete && img.naturalWidth === 0) setFailed(true); }}
    />
  );
}
