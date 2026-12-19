import zlib from 'node:zlib';
function dxtColors(c0, c1, dxt1) {
  const e = (v) => [((v >> 11) & 31) * 255 / 31, ((v >> 5) & 63) * 255 / 63, (v & 31) * 255 / 31];
  const a = e(c0), b = e(c1); const p = [a, b];
  if (!dxt1 || c0 > c1) { p.push(a.map((x, i) => (2 * x + b[i]) / 3), a.map((x, i) => (x + 2 * b[i]) / 3)); }
  else { p.push(a.map((x, i) => (x + b[i]) / 2), [0, 0, 0]); }
  return p.map((q, i) => [Math.round(q[0]), Math.round(q[1]), Math.round(q[2]), dxt1 && c0 <= c1 && i === 3 ? 0 : 255]);
}
export function decodeBLP(buf) {
  const magic = buf.toString('latin1', 0, 4);
  if (magic !== 'BLP2') throw new Error('bad magic ' + magic);
  const comp = buf[8], alphaDepth = buf[9], alphaType = buf[10];
  const w = buf.readUInt32LE(12), h = buf.readUInt32LE(16);
  const off = buf.readUInt32LE(20), size = buf.readUInt32LE(84);
  if (!off || !size) throw new Error('no inline mip0');
  const d = buf.subarray(off, off + size); const out = Buffer.alloc(w * h * 4);
  if (comp === 3) { for (let i = 0; i < w * h; i++) { out[i*4]=d[i*4+2]; out[i*4+1]=d[i*4+1]; out[i*4+2]=d[i*4]; out[i*4+3]=d[i*4+3]; } }
  else if (comp === 1) {
    const pal = buf.subarray(148, 148 + 1024);
    for (let i = 0; i < w * h; i++) { const k = d[i] * 4; out[i*4]=pal[k+2]; out[i*4+1]=pal[k+1]; out[i*4+2]=pal[k]; out[i*4+3]=255; }
    const ao = w * h;
    for (let i = 0; i < w * h; i++) {
      let a = 255;
      if (alphaDepth === 8) a = d[ao + i]; else if (alphaDepth === 4) a = ((d[ao + (i >> 1)] >> ((i & 1) * 4)) & 15) * 17; else if (alphaDepth === 1) a = ((d[ao + (i >> 3)] >> (i & 7)) & 1) * 255;
      out[i*4+3] = a;
    }
  } else if (comp === 2) {
    const dxt1 = alphaType === 0 || alphaDepth === 0 && alphaType !== 1 && alphaType !== 7 && alphaType !== 8;
    const bs = dxt1 ? 8 : 16; const bw = Math.ceil(w / 4), bh = Math.ceil(h / 4);
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      const o = (by * bw + bx) * bs; const co = o + (dxt1 ? 0 : 8);
      const c0 = d.readUInt16LE(co), c1 = d.readUInt16LE(co + 2), bits = d.readUInt32LE(co + 4);
      const pal = dxtColors(c0, c1, dxt1);
      let al = null;
      if (alphaType === 1) { al = (i) => { const v = (d[o + (i >> 1)] >> ((i & 1) * 4)) & 15; return v * 17; }; }
      else if (alphaType === 7 || alphaType === 8) {
        const a0 = d[o], a1 = d[o + 1]; const t = [a0, a1];
        if (a0 > a1) for (let k = 1; k < 7; k++) t.push(Math.round(((7 - k) * a0 + k * a1) / 7)); else { for (let k = 1; k < 5; k++) t.push(Math.round(((5 - k) * a0 + k * a1) / 5)); t.push(0, 255); }
        const ab = d.readUIntLE(o + 2, 6);
        al = (i) => t[Number((BigInt(d.readUIntLE(o + 2, 6)) >> BigInt(3 * i)) & 7n)];
      }
      for (let py = 0; py < 4; py++) for (let px = 0; px < 4; px++) {
        const x = bx * 4 + px, y = by * 4 + py; if (x >= w || y >= h) continue;
        const i = py * 4 + px; const c = pal[(bits >> (2 * i)) & 3]; const q = (y * w + x) * 4;
        out[q] = c[0]; out[q+1] = c[1]; out[q+2] = c[2]; out[q+3] = al ? al(i) : c[3];
      }
    }
  } else throw new Error('unknown compression ' + comp);
  return { w, h, rgba: out };
}
export function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const chunk = (t, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(t), data]); const c = Buffer.alloc(4); c.writeUInt32BE(zlib.crc32(td) >>> 0); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
