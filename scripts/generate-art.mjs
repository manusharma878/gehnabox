// Generates one unique, category-accurate SVG per product: public/jewellery/<slug>.svg
// plus lib/product-art.ts (the slug list) and supabase/fix_product_images.sql.
// Run: node scripts/generate-art.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const src = ["scripts/seed-data.ts", "supabase/seed_gehnabox.sql"].map((f) => readFileSync(f, "utf8")).join("\n");
const slugs = [...new Set([...src.matchAll(/["'](gold|silver|fashion)-[a-z0-9-]+["']/g)].map((m) => m[0].slice(1, -1)))].sort();

const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const rnd = (seed) => { let t = seed; return () => ((t = (Math.imul(t ^ (t >>> 15), t | 1) + 0x6d2b79f5) >>> 0) / 4294967296); };

const PAL = {
  gold: { hi: "#fff1b0", mid: "#d4a82c", lo: "#8a6417", bg: ["#fff8e6", "#f3e3b8"], gem: "#b3162d" },
  silver: { hi: "#ffffff", mid: "#b9bec7", lo: "#6b7280", bg: ["#f6f7fa", "#dfe3ea"], gem: "#6a8caf" },
  fashion: { hi: "#ffe7c2", mid: "#d99a6c", lo: "#8d5a3a", bg: ["#fff3ee", "#f1d9cc"], gem: "#2f7d6d" },
};

function kind(slug) {
  const t = slug;
  if (/mangalsutra/.test(t)) return "mangalsutra";
  if (/jhumka|chandbali/.test(t)) return /chandbali/.test(t) ? "chandbali" : "jhumka";
  if (/stud|pearl-drop/.test(t)) return "studs";
  if (/hoop/.test(t)) return "hoops";
  if (/coin/.test(t) && !/necklace/.test(t)) return "coin";
  if (/bangle/.test(t)) return "bangle";
  if (/anklet|payal/.test(t)) return /set/.test(t) ? "set" : "anklet";
  if (/-set|pendant-set|haar/.test(t)) return "set";
  if ((/ring/.test(t) || /band/.test(t)) && !/earring/.test(t)) return "ring";
  if (/pendant/.test(t)) return "pendant";
  if (/bracelet/.test(t)) return "bracelet";
  if (/kada|bangle/.test(t)) return "bangle";
  if (/choker|necklace/.test(t)) return "necklace";
  if (/chain/.test(t)) return "chain";
  return "pendant";
}

const f = (n) => Math.round(n * 10) / 10;
const quad = (p0, c, p1, t) => [(1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]];

function build(slug) {
  const metal = slug.split("-")[0];
  const P = PAL[metal];
  const R = rnd(hash(slug));
  const k = kind(slug);
  const bg = P.bg;
  const tilt = f((R() - 0.5) * 14);
  const g = `url(#m)`, gv = `url(#mv)`;
  let body = "";
  const circle = (x, y, r, fill = g, extra = "") => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}" ${extra}/>`;
  const gem = (x, y, r, c = P.gem) => `<g><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${c}"/><circle cx="${f(x - r * 0.3)}" cy="${f(y - r * 0.3)}" r="${f(r * 0.3)}" fill="#fff" opacity=".55"/></g>`;
  const pearl = (x, y, r) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="url(#pearl)"/>`;
  const curvePts = (p0, c, p1, n) => Array.from({ length: n }, (_, i) => quad(p0, c, p1, (i + 0.5) / n));
  const curvePath = (p0, c, p1) => `M${p0} Q${c} ${p1}`;
  const stroke = (d, w, paint = g) => `<path d="${d}" fill="none" stroke="${paint}" stroke-width="${w}" stroke-linecap="round"/>`;

  if (k === "ring") {
    const w = 15 + R() * 9, ry = 118 + R() * 12;
    body += `<ellipse cx="300" cy="350" rx="118" ry="${f(ry)}" fill="none" stroke="${gv}" stroke-width="${f(w)}"/>`;
    body += `<ellipse cx="300" cy="350" rx="118" ry="${f(ry)}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3" transform="translate(-4 -4)"/>`;
    if (/twist|rope/.test(slug)) for (let i = 0; i < 26; i++) { const a = Math.PI * (0.05 + i * 0.0375); body += `<line x1="${f(300 + Math.cos(a) * 108)}" y1="${f(350 + Math.sin(a) * (ry - 10))}" x2="${f(300 + Math.cos(a) * 130)}" y2="${f(350 + Math.sin(a) * (ry + 10))}" stroke="${P.lo}" stroke-opacity=".5" stroke-width="3"/>`; }
    if (/ruby|moonstone|crystal|solitaire|floral|polki/.test(slug)) {
      const c = /moonstone/.test(slug) ? "#cfd8e8" : /crystal/.test(slug) ? "#e8f1ff" : P.gem;
      body += `<path d="M262 245 L338 245 L322 215 L278 215 Z" fill="${g}"/>` + gem(300, 205, 34, c);
      if (/ruby|floral/.test(slug)) for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; body += circle(300 + Math.cos(a) * 52, 205 + Math.sin(a) * 52, 8); }
    } else if (/signet/.test(slug)) body += `<rect x="252" y="205" width="96" height="62" rx="14" fill="${g}"/><rect x="266" y="218" width="68" height="36" rx="8" fill="none" stroke="${P.lo}" stroke-opacity=".6" stroke-width="3"/>`;
    else if (/oxidised/.test(slug)) for (let i = 0; i < 7; i++) body += `<line x1="${200 + i * 33}" y1="${f(445 + Math.sin(i) * 2)}" x2="${215 + i * 33}" y2="${f(470)}" stroke="#444" stroke-opacity=".45" stroke-width="4"/>`;
  } else if (k === "jhumka" || k === "chandbali") {
    for (const s of [-1, 1]) {
      const x = 300 + s * 105;
      body += circle(x, 150, 14) + `<line x1="${x}" y1="160" x2="${x}" y2="215" stroke="${gv}" stroke-width="7"/>`;
      if (k === "jhumka") {
        body += `<path d="M${x - 62} 345 A62 118 0 0 1 ${x + 62} 345 Z" fill="${gv}"/>`;
        for (let i = 0; i < 5; i++) body += `<path d="M${x - 50 + i * 25} 345 L${x - 40 + i * 25} 345" stroke="${P.lo}" stroke-width="2"/>`;
        for (let i = -2; i <= 2; i++) body += circle(x + i * 24, 300 - Math.abs(i) * 4, 5.5, P.lo, 'opacity=".5"');
        body += gem(x, 270, 12);
        for (let i = 0; i < 6; i++) body += circle(x - 52 + i * 21, 351, 8);
        for (let i = -1; i <= 1; i++) body += pearl(x + i * 28, 388 + (i === 0 ? 12 : 0), 12);
      } else {
        body += `<path d="M${x - 70} 255 Q${x} 420 ${x + 70} 255 Q${x} 330 ${x - 70} 255 Z" fill="${gv}"/>`;
        for (let i = 0; i < 7; i++) body += pearl(x - 60 + i * 20, 340 + Math.sin(i / 6 * Math.PI) * 52, 8);
        body += gem(x, 262, 13);
      }
    }
  } else if (k === "studs") {
    for (const s of [-1, 1]) {
      const x = 300 + s * 115, y = 330;
      if (/pearl-drop/.test(slug)) { body += circle(x, 215, 12) + `<line x1="${x}" y1="225" x2="${x}" y2="285" stroke="${gv}" stroke-width="6"/>` + pearl(x, 330, 36); continue; }
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; body += `<ellipse cx="${f(x + Math.cos(a) * 36)}" cy="${f(y + Math.sin(a) * 36)}" rx="26" ry="26" fill="${gv}"/>`; }
      body += circle(x, y, 24, g) + pearl(x, y, 15);
    }
  } else if (k === "hoops") {
    for (const s of [-1, 1]) { const x = 300 + s * 108; body += `<circle cx="${x}" cy="320" r="${f(88 - R() * 6)}" fill="none" stroke="${gv}" stroke-width="22"/><circle cx="${x - 5}" cy="316" r="82" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="3"/>` + circle(x, 232, 8, P.lo); }
  } else if (k === "mangalsutra") {
    const long = /traditional/.test(slug), nB = long ? 34 : 24, drop = long ? 280 : 200;
    const p0 = [135, 130], c = [300, 130 + drop * 1.15], p1 = [465, 130];
    for (let line = 0; line < (long ? 2 : 1); line++) {
      const off = line * 26;
      curvePts([p0[0] + off, p0[1]], [c[0], c[1] - off * 0.4], [p1[0] - off, p1[1]], nB).forEach(([x, y], i) => {
        body += i % 6 === 3 ? circle(x, y, 7.5) : circle(x, y, 6.2, "#111");
      });
    }
    const tip = quad([135, 130], c, [465, 130], 0.5);
    const py = tip[1] + 12;
    body += `<line x1="300" y1="${f(tip[1] - 4)}" x2="300" y2="${f(py)}" stroke="${gv}" stroke-width="5"/>`;
    body += circle(300, py + 42, 42, gv) + `<circle cx="300" cy="${f(py + 42)}" r="29" fill="none" stroke="${P.lo}" stroke-opacity=".6" stroke-width="3"/>` + gem(300, py + 42, 11) + circle(300, py + 94, 9);
    body += `<path d="M137 130 L135 112 M463 130 L465 112" stroke="${gv}" stroke-width="8" stroke-linecap="round"/>`;
  } else if (k === "chain" || k === "necklace") {
    const layers = /layered/.test(slug) ? 3 : 1, thick = k === "necklace" && /temple|choker/.test(slug);
    for (let l = 0; l < layers; l++) {
      const depth = (k === "chain" ? 250 + R() * 80 : 170 + l * 70) + l * 30;
      const p0 = [120 + l * 22, 100], c = [300, 100 + depth * 1.6], p1 = [480 - l * 22, 100];
      const n = (thick ? 26 : 38) + Math.round(R() * 8);
      body += stroke(curvePath(p0, c, p1), 4, P.lo);
      const small = /box/.test(slug) ? "rect" : /curb|rope|twist/.test(slug) ? "ell" : "ring";
      curvePts(p0, c, p1, n).forEach(([x, y], i) => {
        const rot = i % 2 ? 40 : -40;
        if (small === "rect") body += `<rect x="${f(x - 8)}" y="${f(y - 8)}" width="16" height="16" rx="3" fill="${gv}" transform="rotate(${rot} ${f(x)} ${f(y)})"/>`;
        else if (small === "ell") body += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="11" ry="6.5" fill="none" stroke="${gv}" stroke-width="4.5" transform="rotate(${rot} ${f(x)} ${f(y)})"/>`;
        else body += `<circle cx="${f(x)}" cy="${f(y)}" r="8" fill="none" stroke="${gv}" stroke-width="4.5"/>`;
      });
    }
    const tip = quad([120, 100], [300, 100 + (k === "chain" ? 290 : 190) * 1.6], [480, 100], 0.5);
    if (k === "necklace") {
      const y = (layers === 3 ? 100 + (170 + 60 + 60) * 0.8 : tip[1]) + 4;
      body += circle(300, y + 36, 34, gv) + gem(300, y + 36, 12);
      if (/temple|coin/.test(slug)) for (let i = -2; i <= 2; i++) body += circle(300 + i * 30, y + 82 + Math.abs(i) * 3, 9);
    }
    body += circle(120, 100, 11) + circle(480, 100, 11);
  } else if (k === "bangle") {
    const count = /pair|bridal|filigree|lac/.test(slug) ? 3 : 1;
    for (let i = 0; i < count; i++) {
      const cx = 300 + (i - (count - 1) / 2) * 62, rx = 130 - (count > 1 ? 14 : 0), th = /kada|plain/.test(slug) ? 34 : 26;
      body += `<ellipse cx="${f(cx)}" cy="330" rx="${rx}" ry="160" fill="none" stroke="${gv}" stroke-width="${th}"/><ellipse cx="${f(cx - 6)}" cy="326" rx="${rx - 4}" ry="154" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="3"/>`;
      if (/engraved|filigree|bridal|diamond|lac/.test(slug)) for (let j = 0; j < 14; j++) { const a = Math.PI * (0.6 + j * 0.06) ; body += `<line x1="${f(cx + Math.cos(a) * (rx - 14))}" y1="${f(330 + Math.sin(a) * 146)}" x2="${f(cx + Math.cos(a) * (rx + 14))}" y2="${f(330 + Math.sin(a) * 174)}" stroke="${P.lo}" stroke-opacity=".55" stroke-width="3"/>`; }
    }
  } else if (k === "bracelet") {
    const n = 14 + Math.round(R() * 4);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; const x = 300 + Math.cos(a) * 150, y = 320 + Math.sin(a) * 112;
      body += /evil/.test(slug) ? (i % 3 === 0 ? `<circle cx="${f(x)}" cy="${f(y)}" r="19" fill="#1d4f9c"/><circle cx="${f(x)}" cy="${f(y)}" r="12" fill="#fff"/><circle cx="${f(x)}" cy="${f(y)}" r="6" fill="#111"/>` : circle(x, y, 9, "#cfd5e3"))
        : `<ellipse cx="${f(x)}" cy="${f(y)}" rx="22" ry="12" fill="none" stroke="${gv}" stroke-width="6" transform="rotate(${f(a * 57.3 + 90)} ${f(x)} ${f(y)})"/>`; }
    if (/charm/.test(slug)) for (let i = 0; i < 4; i++) { const a = 0.9 + i * 0.45; body += `<line x1="${f(300 + Math.cos(a) * 150)}" y1="${f(320 + Math.sin(a) * 112)}" x2="${f(300 + Math.cos(a) * 160)}" y2="${f(335 + Math.sin(a) * 124)}" stroke="${P.lo}" stroke-width="3"/>` + circle(300 + Math.cos(a) * 160, 345 + Math.sin(a) * 124, 12); }
    if (/baby/.test(slug)) body += gem(300, 208, 12, "#ffd1dc");
  } else if (k === "anklet") {
    const p0 = [90, 170], c = [300, 470], p1 = [510, 170];
    body += stroke(curvePath(p0, c, p1), 8, gv);
    curvePts(p0, c, p1, /ghungroo/.test(slug) ? 11 : 9).forEach(([x, y]) => { body += `<line x1="${f(x)}" y1="${f(y)}" x2="${f(x)}" y2="${f(y + 22)}" stroke="${P.lo}" stroke-width="3"/>` + circle(x, y + 40, 17, gv) + `<line x1="${f(x - 8)}" y1="${f(y + 42)}" x2="${f(x + 8)}" y2="${f(y + 42)}" stroke="${P.lo}" stroke-width="3"/>`; });
    if (/oxidised/.test(slug)) body += stroke(curvePath([90, 190], [300, 490], [510, 190]), 3, "#333");
  } else if (k === "pendant") {
    body += stroke("M170 90 Q300 290 430 90", 6, P.lo) + `<path d="M170 90 Q300 290 430 90" fill="none" stroke="${gv}" stroke-width="3" stroke-dasharray="9 5"/>`;
    body += `<ellipse cx="300" cy="206" rx="13" ry="20" fill="none" stroke="${gv}" stroke-width="7"/>`;
    if (/leaf/.test(slug)) { body += `<path d="M300 232 C210 290 215 400 300 470 C385 400 390 290 300 232 Z" fill="${gv}"/><path d="M300 245 L300 455" stroke="${P.lo}" stroke-width="4"/>`; for (let i = 0; i < 4; i++) body += `<path d="M300 ${290 + i * 40} L${260} ${270 + i * 40} M300 ${290 + i * 40} L340 ${270 + i * 40}" stroke="${P.lo}" stroke-opacity=".7" stroke-width="3"/>`; }
    else { body += circle(300, 340, 100, gv) + `<circle cx="300" cy="340" r="82" fill="none" stroke="${P.lo}" stroke-opacity=".6" stroke-width="4"/>`; if (/om/.test(slug)) body += `<text x="300" y="372" text-anchor="middle" font-size="104" font-family="serif" fill="${P.lo}">ॐ</text>`; else body += gem(300, 340, 24); }
  } else if (k === "coin") {
    body += `<circle cx="300" cy="320" r="168" fill="${gv}"/><circle cx="300" cy="320" r="148" fill="none" stroke="${P.lo}" stroke-opacity=".6" stroke-width="5"/><circle cx="300" cy="320" r="158" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3"/>`;
    for (let i = 0; i < 36; i++) { const a = i / 36 * 6.283; body += `<line x1="${f(300 + Math.cos(a) * 148)}" y1="${f(320 + Math.sin(a) * 148)}" x2="${f(300 + Math.cos(a) * 160)}" y2="${f(320 + Math.sin(a) * 160)}" stroke="${P.lo}" stroke-opacity=".6" stroke-width="3"/>`; }
    for (let i = 0; i < 8; i++) body += `<ellipse cx="300" cy="${f(268)}" rx="17" ry="38" fill="${P.hi}" stroke="${P.lo}" stroke-opacity=".7" stroke-width="3" transform="rotate(${i * 45} 300 320)"/>`;
    body += circle(300, 320, 24, gv) + `<text x="300" y="440" text-anchor="middle" font-size="34" font-weight="700" font-family="Georgia,serif" fill="${P.lo}">999</text>`;
  } else if (k === "set") {
    body += stroke("M150 90 Q300 440 450 90", 5, P.lo);
    curvePts([150, 90], [300, 440], [450, 90], 26).forEach(([x, y]) => { body += `<circle cx="${f(x)}" cy="${f(y)}" r="9" fill="none" stroke="${gv}" stroke-width="5"/>`; });
    body += circle(300, 292, 30, gv) + gem(300, 292, 11);
    for (const s of [-1, 1]) { const x = 300 + s * 138; body += circle(x, 440, 11) + `<line x1="${x}" y1="450" x2="${x}" y2="480" stroke="${gv}" stroke-width="5"/>` + pearl(x, 505, 20); }
    if (/anklet|payal/.test(slug)) body += circle(300, 520, 28, gv);
  }

  const label = slug.replace(/^(gold|silver|fashion)-/, "").replace(/-/g, " ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" role="img" aria-label="${label}">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient>
<linearGradient id="m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P.hi}"/><stop offset=".45" stop-color="${P.mid}"/><stop offset="1" stop-color="${P.lo}"/></linearGradient>
<linearGradient id="mv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.hi}"/><stop offset=".5" stop-color="${P.mid}"/><stop offset="1" stop-color="${P.lo}"/></linearGradient>
<radialGradient id="pearl" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#f1ece2"/><stop offset="1" stop-color="#c9c1b2"/></radialGradient>
<radialGradient id="glow" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
</defs>
<rect width="600" height="600" fill="url(#bg)"/><circle cx="300" cy="320" r="270" fill="url(#glow)"/>
<g transform="translate(300 330) rotate(${tilt}) scale(1.14) translate(-300 -320)" filter="drop-shadow(0 10px 8px rgba(70,50,10,.28))">${body}</g>
</svg>
`;
}

mkdirSync("public/jewellery", { recursive: true });
for (const s of slugs) writeFileSync(`public/jewellery/${s}.svg`, build(s));
writeFileSync("lib/product-art.ts", `// Generated by scripts/generate-art.mjs. One unique illustration per seeded product (public/jewellery/<slug>.svg).\nexport const PRODUCT_ART: ReadonlySet<string> = new Set([\n${slugs.map((s) => `  "${s}",`).join("\n")}\n]);\n`);
writeFileSync("supabase/fix_product_images.sql", `-- Optional: point each product row at its own artwork (the app already prefers it by slug).\n-- Generated by scripts/generate-art.mjs. Safe to re-run.\nbegin;\n${slugs.map((s) => `update public.products set image = '/jewellery/${s}.svg'${"" /* image_url added by seed_gehnabox */}, image_url = '/jewellery/${s}.svg' where slug = '${s}';`).join("\n")}\ncommit;\n`);
console.log(`${slugs.length} products ->`, slugs.map((s) => `${s}:${kind(s)}`).join("\n"));
