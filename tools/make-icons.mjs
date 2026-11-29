// Generates the app icons (PNG + SVG) with no dependencies: signed-distance shapes,
// 4x4 supersampling, and a minimal PNG encoder. Run: node tools/make-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const OUT = new URL('../icons/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = buf => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
}
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// geometry in a 0..1 unit square
const segDist = (px, py, ax, ay, bx, by) => {
  const vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
};
const roundRect = (px, py, r) => { const qx = Math.abs(px - 0.5) - (0.5 - r), qy = Math.abs(py - 0.5) - (0.5 - r); return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };

function render(size, { maskable = false, radius = 0.225 } = {}) {
  const buf = Buffer.alloc(size * size * 4);
  const S = 4;
  const scale = maskable ? 0.62 : 0.78; // safe zone for maskable
  const stroke = 0.062;
  const gold = [214, 185, 138], gold2 = [170, 135, 85];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const px = (x + (sx + 0.5) / S) / size, py = (y + (sy + 0.5) / S) / size;
      // background
      const inBg = maskable ? 1 : (roundRect(px, py, radius) <= 0 ? 1 : 0);
      if (!inBg) continue;
      const glow = Math.max(0, 1 - Math.hypot(px - 0.72, py - 0.12) / 0.9);
      let cr = 13 + 16 * glow, cg = 13 + 13 * glow, cb = 15 + 6 * glow;
      // inner hairline border
      if (!maskable) { const d = -roundRect(px, py, radius); if (d < 0.012) { cr += 22; cg += 19; cb += 13; } }
      // mark (in centered, scaled coordinates)
      const ux = (px - 0.5) / scale + 0.5, uy = (py - 0.5) / scale + 0.5;
      const dV = Math.min(segDist(ux, uy, 0.2, 0.24, 0.5, 0.8), segDist(ux, uy, 0.5, 0.8, 0.8, 0.24));
      const dBar = segDist(ux, uy, 0.37, 0.24, 0.63, 0.24);
      const t = Math.min(1, Math.max(0, uy));
      const col = gold.map((c, i) => c + (gold2[i] - c) * t);
      if (dV < stroke / 2) { cr = col[0]; cg = col[1]; cb = col[2]; }
      else if (dBar < stroke / 2) { cr = cr + (col[0] - cr) * 0.55; cg = cg + (col[1] - cg) * 0.55; cb = cb + (col[2] - cb) * 0.55; }
      r += cr; g += cg; b += cb; a += 255;
    }
    const n = S * S, i = (y * size + x) * 4;
    const cov = a / n / 255;
    buf[i] = cov ? r / (n * cov) : 0; buf[i + 1] = cov ? g / (n * cov) : 0; buf[i + 2] = cov ? b / (n * cov) : 0; buf[i + 3] = a / n;
  }
  return png(size, size, buf);
}

writeFileSync(new URL('icon-192.png', OUT), render(192));
writeFileSync(new URL('icon-512.png', OUT), render(512));
writeFileSync(new URL('maskable-512.png', OUT), render(512, { maskable: true }));
writeFileSync(new URL('apple-touch-icon.png', OUT), render(180, { maskable: true }));
writeFileSync(new URL('icon.svg', OUT), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><radialGradient id="g" cx=".72" cy=".12" r=".9"><stop offset="0" stop-color="#1d1a15"/><stop offset="1" stop-color="#0d0d0f"/></radialGradient><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d6b98a"/><stop offset="1" stop-color="#aa8755"/></linearGradient></defs><rect width="512" height="512" rx="115" fill="url(#g)"/><rect x="3" y="3" width="506" height="506" rx="112" fill="none" stroke="#d6b98a" stroke-opacity=".18" stroke-width="6"/><g transform="translate(256 256) scale(.78) translate(-256 -256)" fill="none" stroke="url(#a)" stroke-width="32" stroke-linecap="round" stroke-linejoin="round"><path d="M102 123 256 410 410 123"/><path d="M189 123h134" stroke-opacity=".6"/></g></svg>`);
console.log('icons written');
