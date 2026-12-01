#!/usr/bin/env node
// Verifies that every inline <script> in the built dist/index.html is allowed
// by a 'sha256-…' source in the CSP that vercel.json sends (enforced or
// report-only). The hashes are maintained by hand, so editing an inline
// script (gtag bootstrap, @ping-pub/widget import map) without updating the
// CSP would otherwise go unnoticed until enforcement breaks the page.
//
// Hashes in the policy that match no inline script are reported as warnings
// (stale entries), not errors.
//
// Usage (after `yarn build`): node .github/scripts/check-csp-hashes.mjs

import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';

const VERCEL = 'vercel.json';
const HTML = 'dist/index.html';
const CSP_KEYS = ['content-security-policy', 'content-security-policy-report-only'];

if (!existsSync(HTML)) {
  console.log(`::error::${HTML} not found; run the build first.`);
  process.exit(1);
}

const config = JSON.parse(readFileSync(VERCEL, 'utf8'));
const policies = (config.headers ?? [])
  .flatMap((rule) => rule.headers ?? [])
  .filter((h) => CSP_KEYS.includes(String(h.key).toLowerCase()));

if (policies.length === 0) {
  console.log(`::notice::No Content-Security-Policy in ${VERCEL}; skipping inline-script hash check.`);
  process.exit(0);
}

// Inline scripts = <script> elements without a src attribute. CSP hashes
// cover the exact text between the tags.
const html = readFileSync(HTML, 'utf8');
const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(([, attrs]) => !/\bsrc\s*=/i.test(attrs))
  .map(([, attrs, body]) => ({
    label: attrs.trim() || '(classic inline script)',
    hash: `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`,
  }));

let errors = 0;
for (const { key, value } of policies) {
  const scriptSrc =
    value
      .split(';')
      .map((d) => d.trim())
      .find((d) => /^script-src\s/i.test(d)) ?? '';
  const allowed = new Set(scriptSrc.split(/\s+/).filter((t) => /^'sha(256|384|512)-/.test(t)));

  for (const s of inline) {
    if (!allowed.has(s.hash)) {
      errors++;
      console.log(`::error file=${VERCEL}::${key} script-src is missing ${s.hash} for inline script ${s.label} in ${HTML}`);
    }
  }
  const used = new Set(inline.map((s) => s.hash));
  for (const h of allowed) {
    if (!used.has(h)) console.log(`::warning file=${VERCEL}::${key} allows ${h}, which matches no inline script in ${HTML} (stale?)`);
  }
}

console.log(
  `Checked ${inline.length} inline script(s) against ${policies.length} CSP header(s): ${errors ? `${errors} missing hash(es)` : 'OK'}`,
);
process.exit(errors ? 1 : 0);
