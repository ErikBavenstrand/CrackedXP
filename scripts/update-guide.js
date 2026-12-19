#!/usr/bin/env node
'use strict';

/*
 * update-guide.js — decrypt an account-locked RXP import, repack it into the
 * page's embedded bundle, and (optionally) commit + push to deploy.
 *
 *   node scripts/update-guide.js <encrypted-guide.txt> <BattleTag> [options]
 *
 * Options:
 *   --html <file>     page to update (default: index.html)
 *
 * Rewrites index.html in place. Deploying it (git commit + push) is a separate
 * step you run yourself. No dependencies — Node's built-in zlib does the work.
 */

const fs = require('fs');
const zlib = require('zlib');

function die(msg) { console.error('error: ' + msg); process.exit(1); }

// --- RC4 + key derivation (identical to the CrackedXP page / RXPGuides addon) ---
function deriveKey(tag) {
  const b = Buffer.from(String(tag).toLowerCase(), 'utf8').subarray(-16);
  const key = new Array(16).fill(0);
  for (let i = 0; i < b.length; i++) key[16 - b.length + i] = b[i];
  for (let i = 0; i < 16; i++) {
    key[(-i) & 15] = key[(15 - i) & 15] ^ key[(13 - i) & 15] ^ key[(12 - i) & 15] ^ key[(10 - i) & 15];
  }
  return key;
}

function rc4(data, key) {
  const S = Array.from({ length: 256 }, (_, i) => i);
  let j = 0;
  for (let i = 0; i < 256; i++) { j = (j + S[i] + key[i & 15]) & 255; [S[i], S[j]] = [S[j], S[i]]; }
  const out = Buffer.allocUnsafe(data.length);
  let i = 0; j = 0;
  for (let k = 0; k < data.length; k++) {
    i = (i + 1) & 255; j = (j + S[i]) & 255; [S[i], S[j]] = [S[j], S[i]];
    out[k] = data[k] ^ S[(S[i] + S[j]) & 255];
  }
  return out;
}

// --- decrypt a `count|checksum:base64%...|version` import into guide chunks ---
function decrypt(importText, tag) {
  const key = deriveKey(tag);
  const re = /\d+\|(-?\d+)(\D)([A-Za-z0-9+/=]+)%/g;
  let m, chunks = [], blocks = 0;
  while ((m = re.exec(importText))) {
    const checksum = parseInt(m[1], 10), mode = m[2], b64 = m[3];
    if (mode !== ':') die(`unsupported encryption mode "${mode}" (expected ":")`);
    const comp = rc4(Buffer.from(b64, 'base64'), key);
    if ((comp.readUInt32BE(comp.length - 4) >>> 0) !== (checksum >>> 0)) {
      die('wrong BattleTag for this import — it is locked to the account that bought it');
    }
    const text = zlib.inflateSync(comp).toString('utf8');
    for (const c of text.split('\x00')) if (c.trim()) chunks.push(c.replace(/\r\n|\r/g, '\n'));
    blocks++;
  }
  if (!chunks.length) die('no guide data found in the import file');
  const vm = importText.match(/%\|(\d+)\s*$/);           // trailing |version
  return { chunks, blocks, version: vm ? parseInt(vm[1], 10) : null };
}

// --- repack guide chunks into the unencrypted embedded bundle ---
function pack(chunks, version) {
  const z = zlib.deflateSync(Buffer.from(chunks.join('\x00'), 'utf8'));
  return {
    count: chunks.length,
    version,
    blocks: [{ checksum: z.readUInt32BE(z.length - 4) >>> 0, data: z.toString('base64') }],
  };
}

function main() {
  const argv = process.argv.slice(2);
  const hi = argv.indexOf('--html');
  const htmlPath = hi !== -1 && argv[hi + 1] ? argv[hi + 1] : 'index.html';
  const positional = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--html');
  const [guideFile, tag] = positional;

  if (!guideFile || !tag) {
    console.error('usage: node scripts/update-guide.js <encrypted-guide.txt> <BattleTag> [--html index.html]');
    process.exit(1);
  }
  if (!fs.existsSync(guideFile)) die(`no such file: ${guideFile}`);
  if (!fs.existsSync(htmlPath)) die(`no such file: ${htmlPath}`);

  const { chunks, blocks, version: importVersion } = decrypt(fs.readFileSync(guideFile, 'utf8'), tag);
  const noName = chunks.filter(c => !c.includes('#name')).length;
  if (noName) console.warn(`warning: ${noName} chunk(s) have no #name line`);

  let html = fs.readFileSync(htmlPath, 'utf8');
  const currentVersion = (html.match(/const bundle = \{[\s\S]*?"version":(\d+)/) || [])[1];
  const version = importVersion != null ? importVersion
    : currentVersion != null ? parseInt(currentVersion, 10) : 40000;

  const bundle = pack(chunks, version);
  const bundleLine = 'const bundle = ' + JSON.stringify(bundle) + ';';
  const re = /const bundle = \{[\s\S]*?\};\n(const meta)/;
  if (!re.test(html)) die(`could not find the "const bundle = {…};" line in ${htmlPath}`);
  html = html.replace(re, () => bundleLine + '\nconst meta');
  html = html.replace(/(const meta = \{"built":")[^"]*(")/, '$1' + new Date().toISOString().slice(0, 10) + '$2');
  fs.writeFileSync(htmlPath, html);

  console.log(`updated ${htmlPath}: ${chunks.length} guides · version ${version} · ${blocks} block(s) · checksum ${bundle.blocks[0].checksum}`);
  console.log('Deploy it yourself when ready (git add / commit / push).');
}

main();
