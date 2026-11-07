/**
 * Draws the app icons: an original abstract boxing glove with a megaphone on a deep violet field, in
 * amber, teal and magenta. Shapes are signed distance functions rasterised with one-pixel edge
 * smoothing and written as PNG with node's zlib, so there is no dependency. Run: node scripts/make-icons.mjs
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const OUT_DIR = 'public/icons';
const SIZES = { 'icon-192.png': 192, 'icon-512.png': 512, 'apple-touch-icon.png': 180 };
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CHANNELS = 4;
const BIT_DEPTH = 8;
const COLOR_TYPE_RGBA = 6;
const BYTE_MAX = 255;
const HALF = 0.5;
const CRC_POLYNOMIAL = 0xedb88320;
const CRC_START = 0xffffffff;
const BITS_PER_BYTE = 8;
const CHUNK_LENGTH_BYTES = 4;
const IHDR_BYTES = 13;
const IHDR_HEIGHT_OFFSET = 4;
const IHDR_DEPTH_OFFSET = 8;
const IHDR_COLOR_OFFSET = 9;
const FILTER_NONE_BYTE = 1;
const ALPHA_OFFSET = 3;

const VIOLET_TOP = [0x3b, 0x1d, 0x5e];
const VIOLET_BOTTOM = [0x1b, 0x0d, 0x2e];
const AMBER = [0xf2, 0xa3, 0x3a];
const AMBER_DARK = [0xc2, 0x72, 0x1c];
const TEAL = [0x2b, 0xb8, 0xc9];
const TEAL_LIGHT = [0x7a, 0xe0, 0xea];
const MAGENTA = [0xe0, 0x40, 0x7a];

const GLOVE_TILT = 0.45;
const MEGAPHONE_TILT = 0.62;
const GLOVE_CENTRE = [0.36, 0.66];
const MEGAPHONE_CENTRE = [0.58, 0.4];
const ARC_START = 0.16;
const ARC_RADII = [0.07, 0.13, 0.19];
const ARC_HALF_ANGLE = 0.5;
const ARC_THICKNESS = 0.013;

/** Rotates a point about a centre. */
function rotate(x, y, centre, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = x - centre[0];
  const dy = y - centre[1];
  return [centre[0] + dx * cos - dy * sin, centre[1] + dx * sin + dy * cos];
}

/** Signed distance to a rounded box; negative inside. */
function roundedBox(x, y, cx, cy, halfW, halfH, radius) {
  const qx = Math.abs(x - cx) - halfW + radius;
  const qy = Math.abs(y - cy) - halfH + radius;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
}

/** Signed distance to a convex polygon given counter-clockwise in screen space, by its edges. */
function convexPolygon(x, y, points) {
  let worst = -Infinity;
  for (let i = 0; i < points.length; i += 1) {
    const [ax, ay] = points[i];
    const [bx, by] = points[(i + 1) % points.length];
    const length = Math.hypot(bx - ax, by - ay);
    const distance = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / length;
    worst = Math.max(worst, distance);
  }
  return worst;
}

/** Coverage of a pixel from a distance in unit space. */
function coverage(distance, pixel) {
  return Math.min(Math.max(HALF - distance / pixel, 0), 1);
}

/** Mixes a colour over the current one. */
function over(current, colour, amount) {
  return current.map((value, index) => value + (colour[index] - value) * amount);
}

/** The glove: cuff, fist, thumb and finger grooves, drawn about its own centre and tilted. */
function paintGlove(x, y, pixel, colour) {
  const [rx, ry] = rotate(x, y, GLOVE_CENTRE, GLOVE_TILT);
  const gx = rx - GLOVE_CENTRE[0];
  const gy = ry - GLOVE_CENTRE[1];
  let result = colour;
  result = over(result, MAGENTA, coverage(roundedBox(gx, gy, -0.2, 0, 0.07, 0.15, 0.03), pixel));
  result = over(
    result,
    AMBER_DARK,
    coverage(roundedBox(gx, gy, 0, 0.022, 0.21, 0.17, 0.12), pixel),
  );
  result = over(result, AMBER, coverage(roundedBox(gx, gy, 0, 0, 0.21, 0.17, 0.12), pixel));
  result = over(
    result,
    AMBER_DARK,
    coverage(roundedBox(gx, gy, -0.02, 0.13, 0.115, 0.05, 0.045), pixel),
  );
  result = over(
    result,
    AMBER,
    coverage(roundedBox(gx, gy, -0.02, 0.115, 0.11, 0.05, 0.045), pixel),
  );
  for (const grooveX of [0.07, 0.14]) {
    const groove = roundedBox(gx, gy, grooveX, -0.05, 0.007, 0.08, 0.007);
    result = over(result, AMBER_DARK, coverage(groove, pixel));
  }
  return result;
}

/** The megaphone: mouthpiece, cone, rim and handle about its own centre, pointing up and right. */
function paintMegaphone(x, y, pixel, colour) {
  const [rx, ry] = rotate(x, y, MEGAPHONE_CENTRE, MEGAPHONE_TILT);
  const mx = rx - MEGAPHONE_CENTRE[0];
  const my = ry - MEGAPHONE_CENTRE[1];
  const cone = [
    [-0.2, -0.06],
    [-0.2, 0.06],
    [0.12, 0.17],
    [0.12, -0.17],
  ];
  let result = colour;
  result = over(
    result,
    MAGENTA,
    coverage(roundedBox(mx, my, -0.1, 0.15, 0.025, 0.06, 0.015), pixel),
  );
  result = over(result, TEAL, coverage(roundedBox(mx, my, -0.23, 0, 0.035, 0.045, 0.02), pixel));
  result = over(result, TEAL, coverage(convexPolygon(mx, my, cone), pixel));
  result = over(
    result,
    MAGENTA,
    coverage(roundedBox(mx, my, -0.02, 0, 0.012, 0.115, 0.006), pixel),
  );
  result = over(
    result,
    TEAL_LIGHT,
    coverage(roundedBox(mx, my, 0.12, 0, 0.026, 0.19, 0.02), pixel),
  );
  return result;
}

/** Sound arcs fanning out of the megaphone's mouth, as thin rings limited to a wedge. */
function paintArcs(x, y, pixel, colour) {
  const axis = -MEGAPHONE_TILT;
  const mouthX = MEGAPHONE_CENTRE[0] + ARC_START * Math.cos(axis);
  const mouthY = MEGAPHONE_CENTRE[1] + ARC_START * Math.sin(axis);
  const angle = Math.atan2(y - mouthY, x - mouthX);
  const offset = Math.abs(Math.atan2(Math.sin(angle - axis), Math.cos(angle - axis)));
  if (offset > ARC_HALF_ANGLE) return colour;
  const radius = Math.hypot(x - mouthX, y - mouthY);
  let result = colour;
  for (const arc of ARC_RADII) {
    result = over(result, AMBER, coverage(Math.abs(radius - arc) - ARC_THICKNESS, pixel));
  }
  return result;
}

/** One pixel's colour at unit coordinates. */
function shade(x, y, pixel) {
  let colour = over(VIOLET_TOP, VIOLET_BOTTOM, y);
  colour = paintGlove(x, y, pixel, colour);
  colour = paintMegaphone(x, y, pixel, colour);
  return paintArcs(x, y, pixel, colour);
}

/** Rasterises a square RGBA image. */
function render(size) {
  const pixel = 1 / size;
  const data = Buffer.alloc(size * size * CHANNELS);
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const colour = shade((column + HALF) * pixel, (row + HALF) * pixel, pixel);
      const at = (row * size + column) * CHANNELS;
      colour.forEach((value, index) => {
        data[at + index] = Math.round(value);
      });
      data[at + ALPHA_OFFSET] = BYTE_MAX;
    }
  }
  return data;
}

/** CRC-32 of a buffer, as PNG chunks need. */
function crc32(buffer) {
  let crc = CRC_START;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < BITS_PER_BYTE; bit += 1)
      crc = crc & 1 ? (crc >>> 1) ^ CRC_POLYNOMIAL : crc >>> 1;
  }
  return (crc ^ CRC_START) >>> 0;
}

/** One PNG chunk. */
function chunk(type, body) {
  const head = Buffer.alloc(CHUNK_LENGTH_BYTES);
  head.writeUInt32BE(body.length);
  const tail = Buffer.alloc(CHUNK_LENGTH_BYTES);
  tail.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type), body])));
  return Buffer.concat([head, Buffer.from(type), body, tail]);
}

/** Encodes RGBA pixels as a PNG file. */
function encodePng(size, rgba) {
  const header = Buffer.alloc(IHDR_BYTES);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, IHDR_HEIGHT_OFFSET);
  header[IHDR_DEPTH_OFFSET] = BIT_DEPTH;
  header[IHDR_COLOR_OFFSET] = COLOR_TYPE_RGBA;
  const stride = size * CHANNELS;
  const raw = Buffer.alloc((stride + FILTER_NONE_BYTE) * size);
  for (let row = 0; row < size; row += 1) {
    rgba.copy(raw, row * (stride + FILTER_NONE_BYTE) + 1, row * stride, (row + 1) * stride);
  }
  return Buffer.concat([
    PNG_SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const [name, size] of Object.entries(SIZES)) {
  writeFileSync(join(OUT_DIR, name), encodePng(size, render(size)));
  process.stdout.write(`wrote ${name}\n`);
}
