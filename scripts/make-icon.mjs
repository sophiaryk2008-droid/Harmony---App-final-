// Генерация исходной иконки 1024x1024 (RGBA PNG) без внешних зависимостей.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const N = 1024;
const buf = Buffer.alloc(N * N * 4);
const A = [0x4f, 0x5b, 0xd5];
const B = [0x7a, 0x86, 0xf0];

function inRoundRect(x, y, r) {
  const cx = Math.min(Math.max(x, r), N - r);
  const cy = Math.min(Math.max(y, r), N - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}
function inEllipse(x, y, cx, cy, rx, ry, rot) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const dx = x - cx, dy = y - cy;
  const u = dx * c + dy * s, v = -dx * s + dy * c;
  return (u / rx) ** 2 + (v / ry) ** 2 <= 1;
}
function shapeAt(x, y) {
  if (!inRoundRect(x, y, 230)) return null; // фон
  // нотоносец
  for (let i = 0; i < 5; i++) {
    const ly = 330 + i * 78;
    if (x > 150 && x < 874 && Math.abs(y - ly) < 8) return 'w';
  }
  // нотная головка + штиль
  if (inEllipse(x, y, 430, 640, 92, 66, -0.38)) return 'w';
  if (x > 498 && x < 526 && y > 250 && y < 625) return 'w';
  if (inEllipse(x, y, 700, 560, 92, 66, -0.38)) return 'w';
  if (x > 768 && x < 796 && y > 170 && y < 545) return 'w';
  if (y > 170 && y < 230 && x > 498 && x < 796 && y > 170 + (x - 498) * 0.0 - 0 && y < 170 + 62) return 'w';
  return 'bg';
}
const SS = 2;
for (let py = 0; py < N; py++) {
  for (let px = 0; px < N; px++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const x = px + (sx + 0.5) / SS, y = py + (sy + 0.5) / SS;
      const t = shapeAt(x, y);
      if (t === null) continue;
      a += 1;
      if (t === 'w') { r += 255; g += 255; b += 255; }
      else {
        const k = (px + py) / (2 * N);
        r += A[0] + (B[0] - A[0]) * (1 - k); g += A[1] + (B[1] - A[1]) * (1 - k); b += A[2] + (B[2] - A[2]) * (1 - k);
      }
    }
    const i = (py * N + px) * 4;
    const cnt = SS * SS;
    if (a > 0) { buf[i] = r / a; buf[i + 1] = g / a; buf[i + 2] = b / a; }
    buf[i + 3] = Math.round((a / cnt) * 255);
  }
}
// PNG
const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
const raw = Buffer.alloc((N * 4 + 1) * N);
for (let y = 0; y < N; y++) { raw[y * (N * 4 + 1)] = 0; buf.copy(raw, y * (N * 4 + 1) + 1, y * N * 4, (y + 1) * N * 4); }
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(N, 0); ihdr.writeUInt32BE(N, 4); ihdr[8] = 8; ihdr[9] = 6;
writeFileSync('app-icon.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
console.log('app-icon.png written');
