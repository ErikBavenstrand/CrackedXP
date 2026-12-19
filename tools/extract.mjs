// Usage: node extract.mjs [outDir] "<regex on lowercase listfile path>" ...   (default: the UI set below)
// Needs tools/listfile.csv (wowdev/wow-listfile). BLP -> PNG, other files raw. Writes outDir/manifest.json.
import fs from 'node:fs';
import path from 'node:path';
import { readBuildInfo, readConfig, Local, Encoding, parseRoot, blte } from './casc.mjs';
import { decodeBLP, encodePNG } from './blp.mjs';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
let args = process.argv.slice(2);
const outDir = args[0] && !/[\\^$*()|\[\]]/.test(args[0]) && !args[0].includes('/') || (args[0] && /^[A-Za-z]:/.test(args[0])) ? args.shift() : path.join(here, '..', 'tex');
const DEFAULT = [
  '^interface/dialogframe/', '^interface/tooltips/', '^interface/frame ?general/', '^interface/common/',
  '^interface/buttons/(ui-panel|ui-dialogbox|ui-dropdown|ui-scrollbar|ui-slider|ui-checkbox|ui-silver|white8x8|ui-quickslot|ui-grouploot|ui-stopbutton|ui-radiobutton|ui-editbox|ui-reputationbar)',
  '^interface/paperdollinfoframe/ui-gearmanager', '^interface/paperdollinfoframe/ui-character', '^interface/questframe/', '^interface/classtrainerframe/',
  '^interface/glues/common/', '^interface/chatframe/ui-chatinputborder', '^interface/chatframe/chatframebackground',
  '^fonts/(frizqt__|arialn|morpheus|skurri)\\.ttf$',
];
const res = (args.length ? args : DEFAULT).map((r) => new RegExp(r));
fs.mkdirSync(outDir, { recursive: true });

console.log('reading listfile…');
const picks = new Map();
for (const line of fs.readFileSync(path.join(here, 'listfile.csv'), 'latin1').split('\n')) {
  const i = line.indexOf(';'); if (i < 0) continue; const p = line.slice(i + 1).trim();
  if ((p.startsWith('interface/') || p.startsWith('fonts/')) && res.some((r) => r.test(p))) picks.set(+line.slice(0, i), p);
}
console.log('candidates', picks.size);

const bi = readBuildInfo('wowf'); const cfg = readConfig(bi['Build Key']); const L = new Local();
const cache = (n) => path.join(here, 'cache', n); fs.mkdirSync(path.join(here, 'cache'), { recursive: true });
let encBuf, rootBuf;
if (fs.existsSync(cache('encoding.bin'))) encBuf = fs.readFileSync(cache('encoding.bin')); else { encBuf = L.read(cfg.encoding[1]); fs.writeFileSync(cache('encoding.bin'), encBuf); }
const E = new Encoding(encBuf);
if (fs.existsSync(cache('root.bin'))) rootBuf = fs.readFileSync(cache('root.bin')); else { rootBuf = L.read(E.lookup(cfg.root[0])); fs.writeFileSync(cache('root.bin'), rootBuf); }
const root = parseRoot(rootBuf, new Set(picks.keys()));
console.log('in root', root.size);

const manifest = []; let miss = 0, fail = 0;
for (const [id, p] of picks) {
  const ents = root.get(id); if (!ents) { miss++; continue; }
  const ent = ents.find((e) => e.localeFlags & 2) ?? ents[0];
  const ek = E.lookup(ent.cKey); if (!ek) { miss++; continue; }
  let data; try { data = L.read(ek); } catch (e) { fail++; console.log('fail', p, e.message); continue; }
  if (!data) { miss++; continue; }
  const rel = p.replace(/^interface\//, '');
  try {
    if (p.endsWith('.blp')) {
      const { w, h, rgba } = decodeBLP(data); const f = path.join(outDir, rel.replace(/\.blp$/, '.png'));
      fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, encodePNG(w, h, rgba));
      manifest.push({ name: rel.replace(/\.blp$/, ''), source: p, fileDataID: id, size: `${w}x${h}` });
    } else {
      const f = path.join(outDir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data);
      manifest.push({ name: rel, source: p, fileDataID: id, size: data.length + ' bytes' });
    }
  } catch (e) { fail++; console.log('decode fail', p, e.message); }
}
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 1));
console.log('extracted', manifest.length, 'missing-locally', miss, 'failed', fail, '->', outDir);
