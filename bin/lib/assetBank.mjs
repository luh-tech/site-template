// Asset-bank records and their bytes, for the sync tools that draw banked assets on a site (0.25.0,
// d-2026-12-04-lb-site-ground-and-marks OUT-3, OUT-8): luhtech-sync-mark-set and luhtech-sync-boards.
//
// A record (schema-registry portfolio/asset-bank) names its bytes by uri and their sha256. The bytes are fetched
// from that uri -- never from a URL built here -- and refused unless they hash to the record. --bytes DIR reads
// DIR/<uri basename> instead, as schema-registry tools/check_mark_set.py does, for a local mirror or a test.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function recordsIn(doc) {
  if (Array.isArray(doc)) return doc;
  if (doc && Array.isArray(doc.records)) return doc.records;
  if (doc && typeof doc.assetId === 'string') return [doc];
  return [];
}

/**
 * assetId -> record, over each path: a file holding one record, an array of records or { records: [...] } (the
 * site's content/assets/.../asset-bank.*.json), or a directory of such files. An assetId listed twice fails.
 */
export function loadAssetRecords(paths) {
  const out = new Map();
  const files = [];
  for (const p of paths) {
    if (!existsSync(p)) throw new Error(`no asset-bank records at ${p}`);
    if (statSync(p).isDirectory()) {
      for (const f of readdirSync(p).filter((n) => n.endsWith('.json')).sort()) files.push(join(p, f));
    } else {
      files.push(p);
    }
  }
  for (const f of files) {
    for (const rec of recordsIn(JSON.parse(readFileSync(f, 'utf-8')))) {
      if (typeof rec?.assetId !== 'string') continue;
      if (out.has(rec.assetId)) throw new Error(`assetId ${rec.assetId} appears twice (${out.get(rec.assetId).file}, ${f})`);
      out.set(rec.assetId, { record: rec, file: f });
    }
  }
  return out;
}

/** A reader of a record's bytes: from its uri over https, or from bytesDir/<uri basename> when given. */
export function byteReader(bytesDir) {
  if (bytesDir) {
    return async (uri) => readFileSync(join(bytesDir, basename(new URL(uri).pathname)));
  }
  return async (uri) => {
    if (!uri.startsWith('https://')) throw new Error(`not an https uri: ${uri}`);
    const res = await fetch(uri);
    if (!res.ok) throw new Error(`${uri}: HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  };
}

/**
 * The record's verified bytes: read through `read` and refused unless they hash to record.sha256. Throws a
 * message beginning with `who` (the markId or board id the site names).
 */
export async function verifiedBytes(who, record, read) {
  let bytes;
  try {
    bytes = await read(record.uri);
  } catch (err) {
    throw new Error(`${who}: ${record.assetId} bytes unreadable at ${record.uri} (${err.message})`);
  }
  const got = sha256(bytes);
  if (got !== record.sha256) {
    throw new Error(`${who}: ${record.assetId} bytes hash to ${got}, its asset-bank record says ${record.sha256} -- refused`);
  }
  return bytes;
}
