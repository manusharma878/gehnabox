import { ART_KINDS, buildArt } from "@/lib/product-art-svg";

/**
 * /jewellery-art/<gold|silver|fashion>/<kind>/<slug>.svg
 * A unique illustration for any product that has no artwork of its own (e.g. added later in the admin),
 * seeded by its slug so two products never share a picture.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ metal: string; kind: string; file: string }> }) {
  const { metal, kind, file } = await params;
  const slug = file.replace(/\.svg$/, "").toLowerCase();
  if (!["gold", "silver", "fashion"].includes(metal) || !ART_KINDS.includes(kind) || !/^[a-z0-9-]{1,120}$/.test(slug)) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(buildArt(slug, { metal, text: kind }), {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
