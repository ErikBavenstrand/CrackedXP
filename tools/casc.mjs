// Minimal local CASC reader for the WoW install (reads Data/data/*.idx + data.NNN, no network).
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';

export const WOW = 'C:/Program Files (x86)/World of Warcraft';
const DATA = `${WOW}/Data`;

export function readBuildInfo(product = 'wowf') {
  const lines = fs.readFileSync(`${WOW}/.build.info`, 'utf8').split(/\r?\n/).filter(Boolean);
  const hdr = lines[0].split('|').map((h) => h.split('!')[0]);
  for (const l of lines.slice(1)) {
    const f = l.split('|'); const o = Object.fromEntries(hdr.map((h, i) => [h, f[i]]));
    if (o.Product === product) return o;
  }
  throw new Error('product not found');
}
export function readConfig(key) {
  const t = fs.readFileSync(`${DATA}/config/${key.slice(0, 2)}/${key.slice(2, 4)}/${key}`, 'utf8');
  const o = {};
  for (const l of t.split(/\r?\n/)) { const m = l.match(/^([\w-]+) = (.*)$/); if (m) o[m[1]] = m[2].split(' '); }
  return o;
}

export function blte(buf) {
  if (buf.toString('latin1', 0, 4) !== 'BLTE') throw new Error('not BLTE');
  const hs = buf.readUInt32BE(4);
  const out = [];
  if (hs === 0) return decodeChunk(buf.subarray(8));
  const n = buf.readUIntBE(9, 3);
  let p = hs;
  for (let i = 0; i < n; i++) {
    const cs = buf.readUInt32BE(12 + i * 24);
    out.push(decodeChunk(buf.subarray(p, p + cs))); p += cs;
  }
  return Buffer.concat(out);
}
function decodeChunk(c) {
  const t = String.fromCharCode(c[0]);
  if (t === 'N') return c.subarray(1);
  if (t === 'Z') return zlib.inflateSync(c.subarray(1));
  throw new Error('unsupported BLTE chunk ' + t);
}

export class Local {
  constructor() {
    this.idx = [];
    for (const f of fs.readdirSync(`${DATA}/data`).filter((f) => f.endsWith('.idx'))) {
      const b = fs.readFileSync(`${DATA}/data/${f}`);
      const size = b.readUInt32LE(0x20);
      this.idx.push({ b, count: Math.floor(size / 18) });
    }
    this.fds = new Map();
  }
  find(ekeyHex) {
    const k = Buffer.from(ekeyHex.slice(0, 18), 'hex');
    for (const { b, count } of this.idx) {
      let lo = 0, hi = count - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1; const o = 0x28 + mid * 18;
        const c = Buffer.compare(b.subarray(o, o + 9), k);
        if (c === 0) {
          const off = b.readUIntBE(o + 9, 5);
          return { arch: Math.floor(off / 2 ** 30), off: off % 2 ** 30, size: b.readUInt32LE(o + 14) };
        }
        if (c < 0) lo = mid + 1; else hi = mid - 1;
      }
    }
    return null;
  }
  read(ekeyHex) {
    const e = this.find(ekeyHex); if (!e) return null;
    const name = `${DATA}/data/data.${String(e.arch).padStart(3, '0')}`;
    let fd = this.fds.get(name); if (fd === undefined) { fd = fs.openSync(name, 'r'); this.fds.set(name, fd); }
    const buf = Buffer.alloc(e.size); fs.readSync(fd, buf, 0, e.size, e.off);
    return blte(buf.subarray(0x1e));
  }
}

export class Encoding {
  constructor(buf) {
    this.b = buf;
    this.hc = buf[3]; this.he = buf[4];
    this.cps = buf.readUInt16BE(5) * 1024;
    this.cpc = buf.readUInt32BE(9);
    const spec = buf.readUInt32BE(18);
    this.idxOff = 22 + spec;
    this.pageOff = this.idxOff + (this.hc + 16) * this.cpc;
  }
  lookup(ckeyHex) {
    const k = Buffer.from(ckeyHex, 'hex'); const b = this.b;
    let lo = 0, hi = this.cpc - 1, page = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1; const o = this.idxOff + mid * (this.hc + 16);
      if (Buffer.compare(b.subarray(o, o + this.hc), k) <= 0) { page = mid; lo = mid + 1; } else hi = mid - 1;
    }
    const base = this.pageOff + page * this.cps; let p = base;
    while (p < base + this.cps) {
      const n = b[p]; if (!n) break;
      const ck = b.subarray(p + 6, p + 6 + this.hc);
      if (ck.equals(k)) return b.toString('hex', p + 6 + this.hc, p + 6 + this.hc + this.he);
      p += 6 + this.hc + n * this.he;
    }
    return null;
  }
}

// Root: returns Map(fileDataID -> [{cKey, contentFlags, localeFlags}]) for wanted IDs (Set) only.
export function parseRoot(buf, wanted) {
  const out = new Map();
  const magic = buf.readUInt32LE(0);
  let ptr, version = 0, named = true;
  if (magic === 0x4d465354) {
    const first = buf.readUInt32LE(4); const nf = first < 100;
    ptr = nf ? first : 12; version = nf ? buf.readUInt32LE(8) : 0;
    const total = nf ? buf.readUInt32LE(12) : first; const nm = nf ? buf.readUInt32LE(16) : buf.readUInt32LE(8);
    named = total === nm ? true : 'mixed';
    while (ptr < buf.length) {
      const n = buf.readUInt32LE(ptr); let cf, lf;
      if (version >= 2) { lf = buf.readUInt32LE(ptr + 4); cf = buf.readUInt32LE(ptr + 8) | buf.readUInt32LE(ptr + 12) | (buf[ptr + 16] << 17); ptr += 17; }
      else { cf = buf.readUInt32LE(ptr + 4); lf = buf.readUInt32LE(ptr + 8); ptr += 12; }
      const ids = new Array(n); let cur = -1;
      for (let i = 0; i < n; i++) { cur += buf.readUInt32LE(ptr) + 1; ids[i] = cur; ptr += 4; }
      for (let i = 0; i < n; i++) {
        if (wanted.has(ids[i])) {
          const a = out.get(ids[i]) ?? []; a.push({ cKey: buf.toString('hex', ptr, ptr + 16), contentFlags: cf, localeFlags: lf }); out.set(ids[i], a);
        }
        ptr += 16;
      }
      if (!(named === 'mixed' && (cf & 0x10000000))) ptr += 8 * n;
    }
  } else throw new Error('legacy root unsupported');
  return out;
}
