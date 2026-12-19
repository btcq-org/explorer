#!/usr/bin/env node
// Validates chains/{mainnet,testnet}/*.json, which are bundled into the app
// at build time. Replaces the old ping-dashboard-config-checker action.
//
// Checks: valid JSON, required fields present, and every LCD/RPC endpoint
// uses https:// (an http:// endpoint is blocked as mixed content on the
// HTTPS site and is open to tampering in transit).
//
// Usage: node .github/scripts/check-chain-configs.mjs   (from the repo root)

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const DIRS = ['chains/mainnet', 'chains/testnet'];
const errors = [];
let checked = 0;

const endpointUrl = (e) => (typeof e === 'string' ? e : e?.address);

for (const dir of DIRS) {
  if (!existsSync(dir)) continue;
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const file = join(dir, name);
    checked++;
    let conf;
    try {
      conf = JSON.parse(readFileSync(file, 'utf8'));
    } catch (e) {
      errors.push(`${file}: invalid JSON (${e.message})`);
      continue;
    }
    if (typeof conf.chain_name !== 'string' || !conf.chain_name) {
      errors.push(`${file}: "chain_name" is required`);
    }
    for (const key of ['api', 'rpc']) {
      const list = conf[key];
      if (!Array.isArray(list) || list.length === 0) {
        errors.push(`${file}: "${key}" must be a non-empty array`);
        continue;
      }
      for (const entry of list) {
        const url = endpointUrl(entry);
        if (typeof url !== 'string' || !url.startsWith('https://')) {
          errors.push(`${file}: ${key} endpoint must use https:// (got ${JSON.stringify(url)})`);
        }
      }
    }
    if (!Array.isArray(conf.assets) || conf.assets.length === 0) {
      errors.push(`${file}: "assets" must be a non-empty array`);
    }
  }
}

if (checked === 0) errors.push(`no chain configs found in ${DIRS.join(', ')}`);

for (const e of errors) console.log(`::error::${e}`);
console.log(`Checked ${checked} chain config(s): ${errors.length ? `${errors.length} error(s)` : 'OK'}`);
process.exit(errors.length ? 1 : 0);
