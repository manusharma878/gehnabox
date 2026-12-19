// Fails if any seeded product lacks its own artwork, two products share a picture, or a file is broken.
// Run: node scripts/check-images.mjs   (also: npm run check:images)
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";

const slugs = [...readFileSync("lib/product-art.ts", "utf8").matchAll(/"((?:gold|silver|fashion)-[a-z0-9-]+)"/g)].map((m) => m[1]);
const seeded = new Set([...["scripts/seed-data.ts", "supabase/seed_gehnabox.sql"].map((f) => readFileSync(f, "utf8")).join("\n")
  .matchAll(/["'']((?:gold|silver|fashion)-[a-z0-9-]+)["'']/g)].map((m) => m[1]));
const errors = [], seen = new Map();
for (const s of seeded) if (!slugs.includes(s)) errors.push(`no artwork registered for ${s}`);
for (const s of slugs) {
  const f = `public/jewellery/${s}.svg`;
  if (!existsSync(f)) { errors.push(`missing file ${f}`); continue; }
  const txt = readFileSync(f, "utf8");
  if (!txt.startsWith("<svg") || !txt.includes("</svg>")) errors.push(`malformed ${f}`);
  const h = createHash("sha1").update(txt).digest("hex");
  if (seen.has(h)) errors.push(`${s} is identical to ${seen.get(h)}`); else seen.set(h, s);
  const metal = s.split("-")[0];
  if (metal === "silver" && /#d4a82c|#fff1b0/.test(txt)) errors.push(`${s} uses gold colours`);
  if (metal === "gold" && /#b9bec7/.test(txt)) errors.push(`${s} uses silver colours`);
}
console.log(`${slugs.length} artworks, ${seen.size} unique, ${seeded.size} seeded products`);
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log("OK: every product has its own correct, existing image.");
