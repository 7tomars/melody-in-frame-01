// Melody in Frame — SYMPHONY Prelude "Your Melody" presentation card.
// Renders one 1024x1024 PNG (entry.png) with a hand-written rasterizer,
// a single-stroke vector font, and a from-scratch PNG encoder.
// Node.js standard library only. Fully deterministic.

import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// ---------------------------------------------------------------- data
// Holder's melody, derived on-chain (Prelude Pass / Melody No. 851).
const NOTES = [
  { name: "E4", step: 0 },
  { name: "C4", step: -2 },
  { name: "D4", step: -1 },
  { name: "D4", step: -1 },
  { name: "D4", step: -1 },
  { name: "C4", step: -2 },
  { name: "A5", step: 10 },
  { name: "E5", step: 7 },
];
const MELODY_NO = 851;

// ---------------------------------------------------------------- canvas
const W = 1024, H = 1024, SS = 2;
const DW = W * SS, DH = H * SS;
const buf = new Float32Array(DW * DH * 3);

const INK_CENTER = [22, 32, 74];     // #16204a
const INK_EDGE = [6, 10, 28];        // deep navy
const PANEL = [26, 36, 80];          // #1a2450
const PLAQUE = [20, 28, 64];
const GOLD = [201, 162, 39];         // #c9a227
const GOLD_SOFT = [217, 201, 141];
const WARM = [246, 240, 224];        // warm white
const WARM_DIM = [233, 228, 210];
const MUTED = [139, 147, 184];
const STAFF = [206, 212, 235];

function blendPx(i, color, a) {
  if (a <= 0) return;
  if (a > 1) a = 1;
  buf[i] += (color[0] - buf[i]) * a;
  buf[i + 1] += (color[1] - buf[i + 1]) * a;
  buf[i + 2] += (color[2] - buf[i + 2]) * a;
}

// Paint a shape: sdf(x, y) in final-image coordinates returns signed
// distance (negative inside). Coverage is anti-aliased in device pixels.
function paint(x0, y0, x1, y1, sdf, color, alpha) {
  const dx0 = Math.max(0, Math.floor(x0 * SS) - 1);
  const dy0 = Math.max(0, Math.floor(y0 * SS) - 1);
  const dx1 = Math.min(DW - 1, Math.ceil(x1 * SS) + 1);
  const dy1 = Math.min(DH - 1, Math.ceil(y1 * SS) + 1);
  for (let dy = dy0; dy <= dy1; dy++) {
    const fy = (dy + 0.5) / SS;
    let i = (dy * DW + dx0) * 3;
    for (let dx = dx0; dx <= dx1; dx++, i += 3) {
      const fx = (dx + 0.5) / SS;
      const d = sdf(fx, fy) * SS;
      let cov = 0.5 - d;
      if (cov <= 0) continue;
      if (cov > 1) cov = 1;
      blendPx(i, color, cov * alpha);
    }
  }
}

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = ax + t * dx - px, ey = ay + t * dy - py;
  return Math.sqrt(ex * ex + ey * ey);
}

function strokeSeg(ax, ay, bx, by, w, color, alpha) {
  const r = w / 2 + 1;
  paint(Math.min(ax, bx) - r, Math.min(ay, by) - r,
        Math.max(ax, bx) + r, Math.max(ay, by) + r,
        (x, y) => segDist(x, y, ax, ay, bx, by) - w / 2, color, alpha);
}

function sdRoundBox(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - (hw - r);
  const qy = Math.abs(y - cy) - (hh - r);
  const ax = Math.max(qx, 0), ay = Math.max(qy, 0);
  return Math.sqrt(ax * ax + ay * ay) + Math.min(Math.max(qx, qy), 0) - r;
}

function fillRoundRect(cx, cy, hw, hh, r, color, alpha) {
  paint(cx - hw - 1, cy - hh - 1, cx + hw + 1, cy + hh + 1,
        (x, y) => sdRoundBox(x, y, cx, cy, hw, hh, r), color, alpha);
}

function strokeRoundRect(cx, cy, hw, hh, r, w, color, alpha) {
  paint(cx - hw - w, cy - hh - w, cx + hw + w, cy + hh + w,
        (x, y) => Math.abs(sdRoundBox(x, y, cx, cy, hw, hh, r)) - w / 2, color, alpha);
}

function fillEllipse(cx, cy, rx, ry, rot, color, alpha) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const ext = Math.max(rx, ry) + 1;
  paint(cx - ext, cy - ext, cx + ext, cy + ext, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = dx * c + dy * s, v = -dx * s + dy * c;
    const g = Math.sqrt((u * u) / (rx * rx) + (v * v) / (ry * ry));
    return (g - 1) * Math.min(rx, ry);
  }, color, alpha);
}

// ---------------------------------------------------------------- font
// Single-stroke vector glyphs. Units: cap height 10, baseline y=0, y up.
// Each glyph is a list of polylines; each polyline a list of [x, y].
const G = {
  A: [[[0,0],[3.5,10],[7,0]], [[1.4,3.5],[5.6,3.5]]],
  B: [[[0,0],[0,10],[4.2,10],[5.8,8.6],[5.8,6.4],[4.2,5],[0,5]], [[4.2,5],[5.8,3.6],[5.8,1.4],[4.2,0],[0,0]]],
  C: [[[6.5,8.5],[5,10],[2.5,10],[0.5,7.5],[0.5,2.5],[2.5,0],[5,0],[6.5,1.5]]],
  D: [[[0,0],[0,10],[3.5,10],[6.5,7],[6.5,3],[3.5,0],[0,0]]],
  E: [[[6.5,10],[0,10],[0,0],[6.5,0]], [[0,5],[5,5]]],
  F: [[[6.5,10],[0,10],[0,0]], [[0,5.2],[5,5.2]]],
  G: [[[6.5,8.5],[5,10],[2.5,10],[0.5,7.5],[0.5,2.5],[2.5,0],[5,0],[6.5,2],[6.5,4.5],[4,4.5]]],
  H: [[[0,0],[0,10]], [[7,0],[7,10]], [[0,5],[7,5]]],
  I: [[[3.5,0],[3.5,10]], [[1,10],[6,10]], [[1,0],[6,0]]],
  J: [[[6.5,10],[6.5,2],[5,0],[2.5,0],[0.8,1.5]]],
  K: [[[0,0],[0,10]], [[6.5,10],[0.8,4.5]], [[1.8,5.5],[6.5,0]]],
  L: [[[0,10],[0,0],[6.5,0]]],
  M: [[[0,0],[0,10],[3.5,4],[7,10],[7,0]]],
  N: [[[0,0],[0,10],[7,0],[7,10]]],
  O: [[[2,0],[0.5,2],[0.5,8],[2,10],[5,10],[6.5,8],[6.5,2],[5,0],[2,0]]],
  P: [[[0,0],[0,10],[4.5,10],[6.5,8],[6.5,6],[4.5,4.5],[0,4.5]]],
  Q: [[[2,0],[0.5,2],[0.5,8],[2,10],[5,10],[6.5,8],[6.5,2],[5,0],[2,0]], [[4.3,2.3],[7,-0.2]]],
  R: [[[0,0],[0,10],[4.5,10],[6.5,8],[6.5,6],[4.5,4.5],[0,4.5]], [[4,4.5],[6.5,0]]],
  S: [[[6.5,8.5],[5,10],[2,10],[0.5,8],[1,5.8],[6,4.2],[6.5,2],[5,0],[2,0],[0.5,1.5]]],
  T: [[[0,10],[7,10]], [[3.5,10],[3.5,0]]],
  U: [[[0,10],[0,2.5],[1.5,0],[5.5,0],[7,2.5],[7,10]]],
  V: [[[0,10],[3.5,0],[7,10]]],
  W: [[[0,10],[1.5,0],[3.5,6],[5.5,0],[7,10]]],
  X: [[[0,0],[7,10]], [[0,10],[7,0]]],
  Y: [[[0,10],[3.5,5.5],[7,10]], [[3.5,5.5],[3.5,0]]],
  Z: [[[0,10],[7,10],[0,0],[7,0]]],
  a: [[[6.5,7],[6.5,0]], [[6.5,5.5],[5,7],[2,7],[0.5,5],[0.5,2],[2,0],[5,0],[6.5,1.5]]],
  b: [[[0,10],[0,0]], [[0,5.5],[2,7],[5,7],[6.5,5],[6.5,2],[5,0],[2,0],[0,1.5]]],
  c: [[[6.5,5.8],[5,7],[2,7],[0.5,5],[0.5,2],[2,0],[5,0],[6.5,1.2]]],
  d: [[[6.5,10],[6.5,0]], [[6.5,5.5],[5,7],[2,7],[0.5,5],[0.5,2],[2,0],[5,0],[6.5,1.5]]],
  e: [[[0.5,3.5],[6.5,3.5],[6.5,5],[5,7],[2,7],[0.5,5],[0.5,2],[2,0],[5,0],[6.5,1.2]]],
  f: [[[5.5,9.5],[4.5,10],[2.8,9],[2.8,0]], [[0.8,7],[5,7]]],
  g: [[[6.5,7],[6.5,-1.5],[5,-3],[2,-3],[0.8,-1.8]], [[6.5,5.5],[5,7],[2,7],[0.5,5],[0.5,2],[2,0],[5,0],[6.5,1.5]]],
  h: [[[0,10],[0,0]], [[0,5],[2,7],[5,7],[6.5,5],[6.5,0]]],
  i: [[[3.2,7],[3.2,0]], [[3.2,9.4],[3.2,9.4]]],
  j: [[[3.2,7],[3.2,-1.5],[2,-3],[0.8,-2.2]], [[3.2,9.4],[3.2,9.4]]],
  k: [[[0,10],[0,0]], [[6,7],[1,3]], [[2,4],[6.5,0]]],
  l: [[[3,10],[3,0]]],
  m: [[[0,0],[0,7]], [[0,5.2],[1.6,7],[3.2,5.2],[3.2,0]], [[3.2,5.2],[4.8,7],[6.4,5.2],[6.4,0]]],
  n: [[[0,7],[0,0]], [[0,5],[2,7],[5,7],[6.5,5],[6.5,0]]],
  o: [[[2,0],[0.5,2],[0.5,5],[2,7],[5,7],[6.5,5],[6.5,2],[5,0],[2,0]]],
  p: [[[0,7],[0,-3]], [[0,5.5],[2,7],[5,7],[6.5,5],[6.5,2],[5,0],[2,0],[0,1.5]]],
  q: [[[6.5,7],[6.5,-3]], [[6.5,5.5],[5,7],[2,7],[0.5,5],[0.5,2],[2,0],[5,0],[6.5,1.5]]],
  r: [[[0,7],[0,0]], [[0,5],[2,7],[4.5,7],[6.5,6]]],
  s: [[[6.3,5.8],[5,7],[2,7],[0.7,5.8],[1.2,4],[6,3],[6.3,1.2],[5,0],[2,0],[0.7,1.2]]],
  t: [[[3,10],[3,1.5],[4,0],[6,0]], [[1,7],[5.5,7]]],
  u: [[[0,7],[0,2],[1.5,0],[4.5,0],[6.5,1.5]], [[6.5,7],[6.5,0]]],
  v: [[[0,7],[3.2,0],[6.5,7]]],
  w: [[[0,7],[1.4,0],[3.2,4.5],[5,0],[6.5,7]]],
  x: [[[0,0],[6.5,7]], [[0,7],[6.5,0]]],
  y: [[[0,7],[3.4,1]], [[6.5,7],[3.4,1],[2.8,-1.5],[1.5,-3],[0.2,-2.2]]],
  z: [[[0,7],[6.5,7],[0,0],[6.5,0]]],
  "0": [[[2,0],[0.8,2],[0.8,8],[2,10],[4.8,10],[6,8],[6,2],[4.8,0],[2,0]]],
  "1": [[[2,8.5],[4.5,10],[4.5,0]], [[2,0],[6.5,0]]],
  "2": [[[0.8,8.5],[2,10],[5,10],[6.2,8],[6.2,6],[0.8,0],[6.5,0]]],
  "3": [[[0.8,8.8],[2.2,10],[4.8,10],[6,8.2],[4.8,6.2],[3,5.8]], [[3,5.8],[4.8,5.5],[6.2,3.5],[6,1.5],[4.5,0],[2,0],[0.8,1.2]]],
  "4": [[[4.8,0],[4.8,10],[0.5,3],[6.5,3]]],
  "5": [[[6,10],[1,10],[0.8,6],[2.5,6.8],[5,6.5],[6.2,4.5],[5.8,1.8],[4.5,0],[1.8,0],[0.7,1.3]]],
  "6": [[[5.8,8.8],[4.2,10],[2,9],[0.8,6],[0.8,2.5],[2,0],[4.5,0],[6,2],[5.8,4.5],[4.5,6],[2.5,6],[0.8,4.8]]],
  "7": [[[0.5,10],[6.5,10],[3.8,0]]],
  "8": [[[3.4,5.2],[1.8,6.5],[1.8,8.5],[3.4,10],[5,8.5],[5,6.5],[3.4,5.2],[2,3.5],[2,1.5],[3.4,0],[4.8,1.5],[4.8,3.5],[3.4,5.2]]],
  "9": [[[1,1.2],[2.5,0],[4.8,1],[6,4],[6,7.5],[4.8,10],[2.5,10],[1,8],[1.2,5.5],[2.5,4],[4.8,4],[6,5.2]]],
  ".": [[[3,0.7],[3,0.7]]],
  ",": [[[3.6,1.6],[2.9,-1.4]]],
  "·": [[[3,4.2],[3,4.2]]],
  "—": [[[0.5,5],[6.5,5]]],
  "#": [[[2.2,0],[3,10]], [[4.8,0],[5.6,10]], [[0.8,3.5],[6.8,3.5]], [[0.6,6.5],[6.6,6.5]]],
  "'": [[[3.2,10],[3,7.8]]],
  ":": [[[3,1],[3,1]], [[3,6.5],[3,6.5]]],
  "(": [[[5.2,10],[3.2,6.5],[3.2,3.5],[5.2,0]]],
  ")": [[[1.8,10],[3.8,6.5],[3.8,3.5],[1.8,0]]],
  "$": [[[6.5,8.5],[5,10],[2,10],[0.5,8],[1,5.8],[6,4.2],[6.5,2],[5,0],[2,0],[0.5,1.5]], [[3.4,-0.8],[3.4,10.8]]],
  "/": [[[1,0],[6,10]]],
  " ": [],
};

const ADV = { " ": 5.0, ".": 4.0, ",": 4.0, "·": 4.6, ":": 4.2, "'": 3.6, i: 4.2, l: 4.2, j: 4.4, I: 4.8, "1": 7.8 };
function advance(ch) { return ADV[ch] !== undefined ? ADV[ch] : 8.4; }

function textWidth(text, cap, tracking) {
  const s = cap / 10;
  let w = 0;
  for (const ch of text) w += advance(ch) * s;
  if (text.length > 1) w += tracking * s * (text.length - 1);
  return w;
}

function fitCap(text, cap, maxW, tracking) {
  let c = cap;
  while (textWidth(text, c, tracking) > maxW && c > 9) c *= 0.95;
  return c;
}

// Draw text centered at cx, baseline at baseY. cap = cap height in px.
// tracking in font units; weight in font units.
function drawText(text, cx, baseY, cap, color, opt) {
  const o = opt || {};
  const tracking = o.tracking || 0;
  const weight = o.weight || 1.35;
  const alpha = o.alpha !== undefined ? o.alpha : 1;
  const s = cap / 10;
  const wpx = weight * s;
  let penX = cx - textWidth(text, cap, tracking) / 2;
  for (const ch of text) {
    const glyph = G[ch];
    if (glyph) {
      for (const line of glyph) {
        for (let k = 0; k + 1 < line.length; k++) {
          strokeSeg(penX + line[k][0] * s, baseY - line[k][1] * s,
                    penX + line[k + 1][0] * s, baseY - line[k + 1][1] * s,
                    wpx, color, alpha);
        }
        if (line.length === 1) {
          strokeSeg(penX + line[0][0] * s, baseY - line[0][1] * s,
                    penX + line[0][0] * s, baseY - line[0][1] * s,
                    wpx, color, alpha);
        }
      }
    }
    penX += (advance(ch) + tracking) * s;
  }
}

// ---------------------------------------------------------------- scene
function background() {
  const cx = 512, cy = 430, maxD = 760;
  for (let dy = 0; dy < DH; dy++) {
    const fy = (dy + 0.5) / SS;
    let i = dy * DW * 3;
    for (let dx = 0; dx < DW; dx++, i += 3) {
      const fx = (dx + 0.5) / SS;
      const ddx = fx - cx, ddy = fy - cy;
      let t = Math.sqrt(ddx * ddx + ddy * ddy) / maxD;
      t = t > 1 ? 1 : t;
      t = t * t * (3 - 2 * t);
      let r = INK_CENTER[0] + (INK_EDGE[0] - INK_CENTER[0]) * t;
      let g = INK_CENTER[1] + (INK_EDGE[1] - INK_CENTER[1]) * t;
      let b = INK_CENTER[2] + (INK_EDGE[2] - INK_CENTER[2]) * t;
      // vignette toward the corners
      const vx = Math.abs(fx - 512) / 512, vy = Math.abs(fy - 512) / 512;
      const v = Math.max(vx, vy);
      const dark = 1 - 0.22 * Math.max(0, v - 0.55) / 0.45;
      buf[i] = r * dark; buf[i + 1] = g * dark; buf[i + 2] = b * dark;
    }
  }
}

function scene() {
  background();

  // double gold frame
  strokeRoundRect(512, 512, 512 - 28, 512 - 28, 10, 2.6, GOLD, 0.9);
  strokeRoundRect(512, 512, 512 - 40, 512 - 40, 8, 1.3, GOLD, 0.65);

  // header
  drawText("SYMPHONY · PRELUDE", 512, 108, 27, GOLD, { tracking: 3.4, weight: 1.5 });
  drawText("Your Melody", 512, 238, 88, WARM, { weight: 1.12 });
  // gold rule with center diamond
  strokeSeg(392, 272, 496, 272, 2, GOLD, 0.85);
  strokeSeg(528, 272, 632, 272, 2, GOLD, 0.85);
  paint(500, 260, 524, 284, (x, y) => Math.abs(x - 512) + Math.abs(y - 272) - 9, GOLD, 0.95);

  // presentation card
  fillRoundRect(512, 500 + 8, 420, 200, 26, [0, 0, 0], 0.30);
  fillRoundRect(512, 492, 420, 200, 26, PANEL, 1);
  strokeRoundRect(512, 492, 420, 200, 26, 1.5, GOLD, 0.55);

  // staff: bottom line E4 at y=500, line gap 26, step = half gap (13)
  const staffL = 148, staffR = 876;
  const yOf = (step) => 500 - 13 * step;
  for (let ln = 0; ln < 5; ln++) {
    const y = 500 - 26 * ln;
    strokeSeg(staffL, y, staffR, y, 2, STAFF, 0.55);
  }

  const xs = NOTES.map((_, i) => 218 + i * 86.5);
  const headRx = 15.5, headRy = 10.5;

  // ledger lines (C4 below, A5 above)
  for (let i = 0; i < NOTES.length; i++) {
    const st = NOTES[i].step;
    for (let ls = -2; ls >= st; ls -= 2) {
      if (st < 0) strokeSeg(xs[i] - 24, yOf(ls), xs[i] + 24, yOf(ls), 2.2, STAFF, 0.6);
    }
    for (let ls = 10; ls <= st; ls += 2) {
      if (st > 8) strokeSeg(xs[i] - 24, yOf(ls), xs[i] + 24, yOf(ls), 2.2, STAFF, 0.6);
    }
  }

  // stems + beams
  const stemUpX = (i) => xs[i] + 13.5;
  const stemDnX = (i) => xs[i] - 13.5;
  function beamUp(i0, i1, drop) {
    const ax = stemUpX(i0), bx = stemUpX(i1);
    const ay = yOf(NOTES[i0].step) - drop, by = yOf(NOTES[i1].step) - drop;
    for (let i = i0; i <= i1; i++) {
      const sx = stemUpX(i);
      const t = (sx - ax) / (bx - ax);
      strokeSeg(sx, yOf(NOTES[i].step) - 2, sx, ay + (by - ay) * t + 5, 3.4, WARM, 1);
    }
    strokeSeg(ax, ay, bx, by, 12, WARM, 1);
  }
  function beamDown(i0, i1, endA, endB) {
    const ax = stemDnX(i0), bx = stemDnX(i1);
    const ay = endA, by = endB;
    for (let i = i0; i <= i1; i++) {
      const sx = stemDnX(i);
      const t = (sx - ax) / (bx - ax);
      strokeSeg(sx, yOf(NOTES[i].step) + 2, sx, ay + (by - ay) * t - 5, 3.4, WARM, 1);
    }
    strokeSeg(ax, ay, bx, by, 12, WARM, 1);
  }
  beamUp(0, 3, 100);
  beamUp(4, 5, 100);
  beamDown(6, 7, 470, 492);

  // note heads
  for (let i = 0; i < NOTES.length; i++) {
    fillEllipse(xs[i], yOf(NOTES[i].step), headRx, headRy, -0.32, WARM, 1);
  }

  // note name labels under the staff
  for (let i = 0; i < NOTES.length; i++) {
    drawText(NOTES[i].name, xs[i], 572, 26, WARM_DIM, { weight: 1.45, alpha: 0.95 });
  }

  // caption inside the card
  const caption = "Notes: E4 · C4 · D4 · D4 · D4 · C4 · A5 · E5";
  drawText(caption, 512, 652, fitCap(caption, 25, 760, 0.4), GOLD_SOFT, { tracking: 0.4, weight: 1.4 });

  // Melody No. plaque
  fillRoundRect(512, 786, 320, 64, 20, PLAQUE, 1);
  strokeRoundRect(512, 786, 320, 64, 20, 1.5, GOLD, 0.5);
  drawText("Melody No. " + MELODY_NO, 512, 792, 58, GOLD, { weight: 1.25 });
  const sub = "Prelude Pass · Rhapsody No. 1 · BNB Chain";
  drawText(sub, 512, 830, fitCap(sub, 22, 560, 0.3), [207, 212, 234], { tracking: 0.3, weight: 1.4, alpha: 0.9 });

  // footer
  const foot = "Derived from the holder's own address by SYMPHONY's public recipe · 7tomars.ai";
  drawText(foot, 512, 950, fitCap(foot, 17, 880, 0.2), MUTED, { tracking: 0.2, weight: 1.5 });
}

// ---------------------------------------------------------------- png
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(data) {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePNG() {
  // downscale SS x SS box filter
  const px = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++) {
        let i = ((y * SS + sy) * DW + x * SS) * 3;
        for (let sx = 0; sx < SS; sx++, i += 3) { r += buf[i]; g += buf[i + 1]; b += buf[i + 2]; }
      }
      const n = SS * SS, o = (y * W + x) * 3;
      px[o] = Math.max(0, Math.min(255, Math.round(r / n)));
      px[o + 1] = Math.max(0, Math.min(255, Math.round(g / n)));
      px[o + 2] = Math.max(0, Math.min(255, Math.round(b / n)));
    }
  }
  // per-row filter choice among None/Sub/Up by absolute-difference score
  const stride = W * 3;
  const raw = Buffer.alloc((stride + 1) * H);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < H; y++) {
    const row = px.subarray(y * stride, (y + 1) * stride);
    let bestType = 0, bestScore = Infinity, best = null;
    for (let type = 0; type <= 2; type++) {
      const cand = new Uint8Array(stride);
      let score = 0;
      for (let i = 0; i < stride; i++) {
        const a = i >= 3 ? row[i - 3] : 0;
        const b = prev[i];
        const pred = type === 0 ? 0 : type === 1 ? a : b;
        const v = (row[i] - pred) & 0xff;
        cand[i] = v;
        score += v < 128 ? v : 256 - v;
      }
      if (score < bestScore) { bestScore = score; bestType = type; best = cand; }
    }
    raw[y * (stride + 1)] = bestType;
    raw.set(best, y * (stride + 1) + 1);
    prev = row;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 2;  // color type RGB
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- main
scene();
const png = encodePNG();
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, "entry.png");
writeFileSync(outPath, png);
console.log("wrote " + outPath + " (" + png.length + " bytes, " + W + "x" + H + ")");
