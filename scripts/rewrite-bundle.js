#!/usr/bin/env node
'use strict';

/*
 * rewrite-bundle.js — rewrite index.html's embedded guide from a file that already
 * holds the new base64 bundle data (one block's zlib+base64 string). No BattleTag,
 * no decryption — this just drops the given guide payload into the page.
 *
 *   node scripts/rewrite-bundle.js <base64-file> [--html index.html]
 *
 * The file must contain the base64 of a zlib stream of the guides, joined by NUL
 * bytes (the same form stored in `bundle.blocks[0].data`). No dependencies.
 */

const fs = require('fs');
const zlib = require('zlib');

function die(msg) { console.error('error: ' + msg); process.exit(1); }

function main() {
  const argv = process.argv.slice(2);
  const hi = argv.indexOf('--html');
  const htmlPath = hi !== -1 && argv[hi + 1] ? argv[hi + 1] : 'index.html';
  const b64file = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--html');

  if (!b64file) {
    console.error('usage: node scripts/rewrite-bundle.js <base64-file> [--html index.html]');
    process.exit(1);
  }
  if (!fs.existsSync(b64file)) die(`no such file: ${b64file}`);
  if (!fs.existsSync(htmlPath)) die(`no such file: ${htmlPath}`);

  const b64 = fs.readFileSync(b64file, 'utf8').replace(/\s+/g, '');
  let z;
  try { z = Buffer.from(b64, 'base64'); } catch { die('input is not valid base64'); }
  if (z[0] !== 0x78) die('input base64 does not decode to zlib data (expected a 0x78 header)');

  let payload;
  try { payload = zlib.inflateSync(z); } catch { die('input base64 is not a valid zlib stream'); }
  const chunks = payload.toString('utf8').split('\x00').filter(c => c.trim());
  if (!chunks.length) die('no guides found in the decompressed payload');
  const noName = chunks.filter(c => !c.includes('#name')).length;
  if (noName) console.warn(`warning: ${noName} chunk(s) have no #name line`);

  const checksum = z.readUInt32BE(z.length - 4) >>> 0;

  let html = fs.readFileSync(htmlPath, 'utf8');
  const currentVersion = (html.match(/const bundle = \{[\s\S]*?"version":(\d+)/) || [])[1];
  const version = currentVersion != null ? parseInt(currentVersion, 10) : 40000;

  const bundle = { count: chunks.length, version, blocks: [{ checksum, data: b64 }] };
  const bundleLine = 'const bundle = ' + JSON.stringify(bundle) + ';';
  const re = /const bundle = \{[\s\S]*?\};\n(const meta)/;
  if (!re.test(html)) die(`could not find the "const bundle = {…};" line in ${htmlPath}`);
  html = html.replace(re, () => bundleLine + '\nconst meta');
  html = html.replace(/(const meta = \{"built":")[^"]*(")/, '$1' + new Date().toISOString().slice(0, 10) + '$2');
  fs.writeFileSync(htmlPath, html);

  console.log(`rewrote ${htmlPath}: ${chunks.length} guides · version ${version} · checksum ${checksum}`);
}

main();
