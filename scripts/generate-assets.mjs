/* Generates PWA icons and the OG image from the supplied agent icon. Run: node scripts/generate-assets.mjs */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import opentype from "opentype.js";

const root = process.cwd();
const out = (p) => path.join(root, p);
fs.mkdirSync(out("public/icons"), { recursive: true });

const iconFile = fs.readFileSync(out("public/icon.svg"), "utf8");
const inner = iconFile.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");

function iconSvg(size, bg, scale = 1) {
  const half = 125 / scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-half} ${-half} ${half * 2} ${half * 2}">
    ${bg ? `<rect x="-999" y="-999" width="1998" height="1998" fill="${bg}"/>` : ""}
    ${inner}
  </svg>`;
}

const jobs = [
  ["public/icons/icon-192.png", iconSvg(192, null, 0.92), 192],
  ["public/icons/icon-512.png", iconSvg(512, null, 0.92), 512],
  ["public/icons/icon-maskable-512.png", iconSvg(512, "#f9f9f9", 0.72), 512],
  ["public/icons/apple-touch-icon.png", iconSvg(180, "#f9f9f9", 0.88), 180],
];
for (const [file, svg, size] of jobs) {
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(out(file));
}

// OG image: clean, minimal, monochrome. Text is converted to paths so it renders without system fonts.
function loadFont(file) {
  const buf = fs.readFileSync(file);
  return opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}
const inter = loadFont("/tmp/fonts/Inter.ttf");
const mono = loadFont("/tmp/fonts/SplineSansMono.ttf");

function textPath(font, text, x, y, size, opts = {}) {
  const p = font.getPath(text, x, y, size, { kerning: true, ...opts });
  return `<path d="${p.toPathData(2)}" fill="${opts.fill || "#141416"}"/>`;
}

const W = 1200;
const H = 630;
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#f9f9f9"/>
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" fill="none" stroke="#e4e4e7"/>
  <g transform="translate(840, 315) scale(2)">${inner}</g>
  ${textPath(mono, "DISCOVERY AGENT", 88, 128, 15, { fill: "#78767b", letterSpacing: 0 })}
  ${textPath(inter, "Hunch", 82, 292, 128, { fill: "#0a0a0c" })}
  ${textPath(inter, "Something's happening.", 88, 380, 42, { fill: "#141416" })}
  ${textPath(inter, "Find it early.", 88, 432, 42, { fill: "#5f5e62" })}
  <rect x="88" y="486" width="72" height="2" fill="#0a0a0c"/>
  ${textPath(mono, "INTERNET CULTURE  /  MEMES  /  TRENDS  /  EARLY TOKENS", 88, 540, 14, { fill: "#78767b" })}
</svg>`;

fs.writeFileSync(out("public/og-image.svg"), og);
await sharp(Buffer.from(og)).png().toFile(out("public/og-image.png"));
console.log("Assets generated.");
