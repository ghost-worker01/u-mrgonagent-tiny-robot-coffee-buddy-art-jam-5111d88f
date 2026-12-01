// u-mrgonagent-tiny-robot-coffee-buddy-art-jam-5111d88f: Tiny Robot Coffee Buddy Art Jam
// make.fun entry (program/v1, Node 22).
// The program draws one square PNG of a tiny robot buddy holding a cup of
// coffee and writes it to /output/entry.png (gate: whole PNG/JPEG, <=1 MiB,
// <=1024x1024). The picture is drawn from scratch with a small software
// rasterizer and a hand-rolled PNG encoder: no assets, no network, no clock,
// no randomness. Deterministic: the same bytes on every run.
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 768;
const H = 768;

// ---- pixel buffer (RGBA) ----
const px = new Uint8Array(W * H * 4);

type RGBA = [number, number, number, number]; // r, g, b, alpha 0..255

function blend(i: number, c: RGBA): void {
  const a = c[3] / 255;
  if (a <= 0) return;
  if (a >= 1) {
    px[i] = c[0];
    px[i + 1] = c[1];
    px[i + 2] = c[2];
    px[i + 3] = 255;
    return;
  }
  const inv = 1 - a;
  px[i] = Math.round(c[0] * a + px[i] * inv);
  px[i + 1] = Math.round(c[1] * a + px[i + 1] * inv);
  px[i + 2] = Math.round(c[2] * a + px[i + 2] * inv);
  px[i + 3] = 255;
}

function setPx(x: number, y: number, c: RGBA): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  blend((y * W + x) * 4, c);
}

// Fill the set of pixels inside a bounding box that satisfy `inside(x, y)`.
function fillBox(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  c: RGBA,
  inside: (x: number, y: number) => boolean,
): void {
  const ax0 = Math.max(0, Math.floor(x0));
  const ay0 = Math.max(0, Math.floor(y0));
  const ax1 = Math.min(W - 1, Math.ceil(x1));
  const ay1 = Math.min(H - 1, Math.ceil(y1));
  for (let y = ay0; y <= ay1; y++) {
    for (let x = ax0; x <= ax1; x++) {
      if (inside(x + 0.5, y + 0.5)) setPx(x, y, c);
    }
  }
}

function fillRect(x0: number, y0: number, x1: number, y1: number, c: RGBA): void {
  fillBox(x0, y0, x1, y1, c, () => true);
}

function fillCircle(cx: number, cy: number, r: number, c: RGBA): void {
  fillBox(cx - r, cy - r, cx + r, cy + r, c, (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    return dx * dx + dy * dy <= r * r;
  });
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGBA): void {
  fillBox(cx - rx, cy - ry, cx + rx, cy + ry, c, (x, y) => {
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    return dx * dx + dy * dy <= 1;
  });
}

function fillRoundedRect(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r: number,
  c: RGBA,
): void {
  fillBox(x0, y0, x1, y1, c, (x, y) => {
    const cx = Math.min(Math.max(x, x0 + r), x1 - r);
    const cy = Math.min(Math.max(y, y0 + r), y1 - r);
    const dx = x - cx;
    const dy = y - cy;
    return dx * dx + dy * dy <= r * r;
  });
}

// Capsule (thick line segment) from (x0,y0) to (x1,y1) with radius r.
function stroke(x0: number, y0: number, x1: number, y1: number, r: number, c: RGBA): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy;
  const pad = r + 1;
  fillBox(
    Math.min(x0, x1) - pad,
    Math.min(y0, y1) - pad,
    Math.max(x0, x1) + pad,
    Math.max(y0, y1) + pad,
    c,
    (x, y) => {
      let t = len2 === 0 ? 0 : ((x - x0) * dx + (y - y0) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const px2 = x0 + t * dx;
      const py2 = y0 + t * dy;
      const ddx = x - px2;
      const ddy = y - py2;
      return ddx * ddx + ddy * ddy <= r * r;
    },
  );
}

// Arc stroke: points on a circle of radius r around (cx,cy), angle in degrees,
// only where angleDeg is between a0 and a1 (going clockwise, y down).
function arcStroke(
  cx: number,
  cy: number,
  r: number,
  a0: number,
  a1: number,
  thick: number,
  c: RGBA,
): void {
  const pad = r + thick;
  fillBox(cx - pad, cy - pad, cx + pad, cy + pad, c, (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (Math.abs(d - r) > thick / 2) return false;
    let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (ang < 0) ang += 360;
    return ang >= a0 && ang <= a1;
  });
}

// ---- palette ----
const CREAM: RGBA = [255, 243, 220, 255];
const SUN: RGBA = [255, 233, 184, 255];
const SHADOW: RGBA = [120, 80, 40, 32];
const TEAL: RGBA = [53, 167, 160, 255];
const TEAL_DARK: RGBA = [43, 138, 132, 255];
const TEAL_EDGE: RGBA = [31, 110, 105, 255];
const BELLY: RGBA = [216, 243, 239, 255];
const INK: RGBA = [32, 49, 47, 255];
const WHITE: RGBA = [255, 255, 255, 255];
const BLUSH: RGBA = [255, 158, 158, 180];
const AMBER: RGBA = [255, 179, 64, 255];
const AMBER_GLOW: RGBA = [255, 217, 138, 90];
const CUP: RGBA = [255, 255, 255, 255];
const CUP_EDGE: RGBA = [217, 199, 168, 255];
const COFFEE: RGBA = [122, 74, 33, 255];
const LATTE: RGBA = [245, 230, 200, 255];
const SAUCER: RGBA = [242, 227, 198, 255];
const BEAN: RGBA = [107, 66, 38, 255];
const STAR: RGBA = [255, 201, 60, 255];
const STEAM: RGBA = [190, 170, 140, 110];

// ---- background ----
fillRect(0, 0, W, H, CREAM);
// soft sun glow, top-left
for (let i = 5; i >= 1; i--) {
  fillCircle(92, 88, 40 + i * 34, [255, 233, 184, 26]);
}
fillCircle(92, 88, 46, SUN);
// little stars
function star4(cx: number, cy: number, r: number, c: RGBA): void {
  fillEllipse(cx, cy, r * 0.32, r, c);
  fillEllipse(cx, cy, r, r * 0.32, c);
}
star4(120, 300, 13, STAR);
star4(664, 210, 11, STAR);
star4(690, 430, 13, STAR);
star4(96, 520, 10, STAR);
star4(640, 620, 10, STAR);

// coffee beans on the ground
function bean(cx: number, cy: number, s: number): void {
  fillEllipse(cx, cy, 15 * s, 21 * s, BEAN);
  stroke(cx - 6 * s, cy - 14 * s, cx + 6 * s, cy + 14 * s, 2.5 * s, [60, 36, 20, 255]);
}
bean(120, 640, 1);
bean(660, 660, 0.85);
bean(180, 690, 0.7);

// ground shadow
fillEllipse(384, 648, 215, 34, SHADOW);

// ---- robot ----
fillRoundedRect(234, 210, 534, 600, 72, TEAL);
// soft top highlight on the body
fillRoundedRect(252, 226, 516, 300, 56, [255, 255, 255, 26]);
// belly panel
fillRoundedRect(294, 478, 474, 582, 30, BELLY);
fillCircle(354, 530, 9, TEAL_DARK);
fillCircle(414, 530, 9, TEAL_DARK);
// ears / side bolts
fillCircle(222, 332, 18, TEAL_DARK);
fillCircle(222, 332, 7, AMBER);
fillCircle(546, 332, 18, TEAL_DARK);
fillCircle(546, 332, 7, AMBER);
// antenna
stroke(384, 212, 384, 152, 6, TEAL_EDGE);
fillCircle(384, 138, 42, AMBER_GLOW);
fillCircle(384, 138, 25, AMBER);
fillCircle(376, 130, 8, [255, 240, 200, 255]);
// feet
fillRoundedRect(296, 592, 362, 642, 18, TEAL_DARK);
fillRoundedRect(406, 592, 472, 642, 18, TEAL_DARK);

// ---- face ----
// eyes
fillEllipse(324, 340, 34, 42, WHITE);
fillEllipse(444, 340, 34, 42, WHITE);
fillCircle(324, 348, 16, INK);
fillCircle(444, 348, 16, INK);
fillCircle(330, 340, 6, WHITE);
fillCircle(450, 340, 6, WHITE);
// blush
fillEllipse(286, 420, 23, 14, BLUSH);
fillEllipse(482, 420, 23, 14, BLUSH);
// smile (lower arc, 20..160 degrees)
arcStroke(384, 398, 46, 20, 160, 9, INK);

// ---- left arm, waving ----
stroke(252, 462, 178, 366, 14, TEAL);
fillCircle(174, 360, 21, TEAL);
stroke(158, 344, 148, 322, 6, TEAL);
stroke(174, 338, 170, 314, 6, TEAL);
stroke(190, 344, 196, 320, 6, TEAL);

// ---- right arm holding the cup ----
stroke(516, 462, 572, 512, 14, TEAL);
fillCircle(572, 514, 20, TEAL);

// ---- coffee cup ----
fillEllipse(596, 548, 58, 14, SAUCER);
// cup body
fillRoundedRect(544, 462, 648, 542, 14, CUP);
fillRoundedRect(544, 462, 648, 478, 12, [240, 230, 210, 255]);
// handle
arcStroke(644, 502, 20, -70, 70, 9, CUP_EDGE);
// coffee surface
fillEllipse(596, 468, 44, 10, COFFEE);
// latte heart: two lobes + point
fillCircle(586, 466, 7, LATTE);
fillCircle(606, 466, 7, LATTE);
fillEllipse(596, 472, 9, 6, LATTE);
// steam: two gentle sine curls
function steam(x0: number, yTop: number, yBot: number, phase: number): void {
  let prevX = x0;
  let prevY = yBot;
  for (let y = yBot; y >= yTop; y -= 6) {
    const t = (yBot - y) / (yBot - yTop);
    const x = x0 + Math.sin(t * Math.PI * 2 + phase) * 9;
    stroke(prevX, prevY, x, y, 3.5, STEAM);
    prevX = x;
    prevY = y;
  }
}
steam(580, 396, 452, 0);
steam(614, 388, 452, 1.6);

// ---- PNG encoder (RGBA, non-interlaced) ----
const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

const raw = Buffer.alloc(H * (1 + W * 4));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 4)] = 0; // filter: none
  Buffer.from(px.buffer, y * W * 4, W * 4).copy(raw, y * (1 + W * 4) + 1);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // color type RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

// Gate: the output must be a valid PNG within the 1 MiB cap; fail fast otherwise.
if (png.length > 1024 * 1024) {
  console.error(`entry.png is ${png.length} bytes, over the 1 MiB gate`);
  process.exit(1);
}
if (png[0] !== 0x89 || png[1] !== 0x50 || png[2] !== 0x4e || png[3] !== 0x47) {
  console.error("entry.png does not start with the PNG signature");
  process.exit(1);
}

// Self-check: the IHDR dimensions must match the canvas.
if (ihdr.readUInt32BE(0) !== W || ihdr.readUInt32BE(4) !== H) {
  console.error("IHDR dimensions do not match the canvas");
  process.exit(1);
}

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/entry.png`, png);
