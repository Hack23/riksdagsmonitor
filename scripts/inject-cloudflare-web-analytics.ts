/**
 * @module inject-cloudflare-web-analytics
 * @description Ensure every HTML page in the supplied build tree has the
 * Cloudflare Web Analytics beacon.
 *
 * @author Hack23 AB
 * @license Apache-2.0
 */

import { injectCloudflareWebAnalyticsInTree } from './render-lib/cloudflare-web-analytics.js';

const targets = process.argv.slice(2);
if (targets.length === 0) {
  throw new Error('Usage: tsx scripts/inject-cloudflare-web-analytics.ts <html-file-or-directory> [...]');
}

let updated = 0;
for (const target of targets) {
  updated += injectCloudflareWebAnalyticsInTree(target);
}

console.log(`Added Cloudflare Web Analytics to ${updated} HTML page(s).`);
