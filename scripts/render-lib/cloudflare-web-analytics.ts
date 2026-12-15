/**
 * @module render-lib/cloudflare-web-analytics
 * @description Shared Cloudflare Web Analytics beacon and HTML injection.
 *
 * @author Hack23 AB
 * @license Apache-2.0
 */

import fs from 'node:fs';
import path from 'node:path';

export const CLOUDFLARE_WEB_ANALYTICS_SCRIPT =
  '<!-- Cloudflare Web Analytics --><script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon="{&quot;token&quot;: &quot;4f9411af50644890aabca8c4b8c80837&quot;}"></script><!-- End Cloudflare Web Analytics -->';

const BEACON_SCRIPT_RE =
  /<script\b(?=[^>]*\bsrc\s*=\s*(['"])https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js\1)[^>]*>/gi;
const LEGACY_CLOUDFLARE_WEB_ANALYTICS_SCRIPT =
  `<!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "4f9411af50644890aabca8c4b8c80837"}'></script><!-- End Cloudflare Web Analytics -->`;
const CLOSE_HEAD_RE = /<\/head\s*>/i;
const SKIPPED_DIRECTORIES = new Set(['.git', 'node_modules', 'dist', 'builds']);

/** Add the canonical beacon immediately before the document's closing head tag. */
export function ensureCloudflareWebAnalytics(html: string): string {
  const beaconScripts = [...html.matchAll(BEACON_SCRIPT_RE)];
  if (beaconScripts.length > 0) {
    if (beaconScripts.length === 1 && html.includes(CLOUDFLARE_WEB_ANALYTICS_SCRIPT)) return html;
    if (beaconScripts.length === 1 && html.includes(LEGACY_CLOUDFLARE_WEB_ANALYTICS_SCRIPT)) {
      return html.replace(LEGACY_CLOUDFLARE_WEB_ANALYTICS_SCRIPT, CLOUDFLARE_WEB_ANALYTICS_SCRIPT);
    }
    throw new Error('HTML contains a Cloudflare beacon with an unexpected or duplicate configuration.');
  }
  if (!CLOSE_HEAD_RE.test(html)) {
    throw new Error('Cannot add Cloudflare Web Analytics: HTML has no closing </head> tag.');
  }
  return html.replace(CLOSE_HEAD_RE, `    ${CLOUDFLARE_WEB_ANALYTICS_SCRIPT}\n$&`);
}

/**
 * Add the beacon to every HTML document below a path.
 *
 * @returns Number of files updated.
 */
export function injectCloudflareWebAnalyticsInTree(rootPath: string): number {
  const absoluteRoot = path.resolve(rootPath);
  if (!fs.existsSync(absoluteRoot)) {
    throw new Error(`Cloudflare Web Analytics target does not exist: ${absoluteRoot}`);
  }

  const stat = fs.statSync(absoluteRoot);
  if (stat.isFile()) {
    if (!absoluteRoot.endsWith('.html')) {
      throw new Error(`Cloudflare Web Analytics target is not an HTML file or directory: ${absoluteRoot}`);
    }
    return injectFile(absoluteRoot);
  }
  if (!stat.isDirectory()) {
    throw new Error(`Cloudflare Web Analytics target is not a file or directory: ${absoluteRoot}`);
  }

  let changed = 0;
  for (const entry of fs.readdirSync(absoluteRoot, { withFileTypes: true })) {
    const child = path.join(absoluteRoot, entry.name);
    if (entry.isDirectory()) {
      if (SKIPPED_DIRECTORIES.has(entry.name)) continue;
      changed += injectCloudflareWebAnalyticsInTree(child);
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      changed += injectFile(child);
    }
  }
  return changed;
}

function injectFile(filePath: string): number {
  const before = fs.readFileSync(filePath, 'utf8');
  const after = ensureCloudflareWebAnalytics(before);
  if (after === before) return 0;
  fs.writeFileSync(filePath, after, 'utf8');
  return 1;
}
