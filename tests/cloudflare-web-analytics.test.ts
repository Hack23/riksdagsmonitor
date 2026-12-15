import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { renderChromeHead } from '../scripts/render-lib/chrome/head.js';
import {
  CLOUDFLARE_WEB_ANALYTICS_SCRIPT,
  ensureCloudflareWebAnalytics,
  injectCloudflareWebAnalyticsInTree,
} from '../scripts/render-lib/cloudflare-web-analytics.js';

const tempRoots: string[] = [];

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe('Cloudflare Web Analytics HTML injection', () => {
  it('adds the canonical beacon once before the closing head tag', () => {
    const html = '<html><head><title>Test</title></head><body></body></html>';

    const withBeacon = ensureCloudflareWebAnalytics(html);

    expect(withBeacon).toContain(`${CLOUDFLARE_WEB_ANALYTICS_SCRIPT}\n</head>`);
    expect(ensureCloudflareWebAnalytics(withBeacon)).toBe(withBeacon);
    expect(withBeacon.match(/static\.cloudflareinsights\.com\/beacon\.min\.js/g)).toHaveLength(1);
  });

  it('does not confuse documentation mentioning the beacon URL with an existing script', () => {
    const html =
      '<html><head></head><body>Example URL: https://static.cloudflareinsights.com/beacon.min.js</body></html>';

    expect(ensureCloudflareWebAnalytics(html)).toContain(CLOUDFLARE_WEB_ANALYTICS_SCRIPT);
  });

  it('normalizes the previously inserted single-quoted beacon', () => {
    const legacy =
      `<!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "4f9411af50644890aabca8c4b8c80837"}'></script><!-- End Cloudflare Web Analytics -->`;

    const normalized = ensureCloudflareWebAnalytics(`<html><head>${legacy}</head></html>`);

    expect(normalized).toContain(CLOUDFLARE_WEB_ANALYTICS_SCRIPT);
    expect(normalized).not.toContain(legacy);
    expect(normalized.match(/static\.cloudflareinsights\.com\/beacon\.min\.js/g)).toHaveLength(1);
  });

  it('adds the beacon to every HTML page in a generated output tree', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cloudflare-analytics-'));
    tempRoots.push(root);
    fs.mkdirSync(path.join(root, 'nested'));
    fs.writeFileSync(path.join(root, 'index.html'), '<html><head></head><body></body></html>');
    fs.writeFileSync(
      path.join(root, 'nested', 'article.html'),
      '<html><head></head><body></body></html>',
    );
    fs.writeFileSync(path.join(root, 'nested', 'readme.txt'), 'not HTML');

    expect(injectCloudflareWebAnalyticsInTree(root)).toBe(2);
    expect(injectCloudflareWebAnalyticsInTree(root)).toBe(0);
    for (const file of ['index.html', path.join('nested', 'article.html')]) {
      const html = fs.readFileSync(path.join(root, file), 'utf8');
      expect(html).toContain(CLOUDFLARE_WEB_ANALYTICS_SCRIPT);
    }
  });

  it('includes the beacon in pages rendered through the shared article chrome', () => {
    const html = renderChromeHead({
      lang: 'en',
      title: 'Test',
      description: 'Test description.',
      canonicalPath: 'news/test-en.html',
    });

    expect(html).toContain(CLOUDFLARE_WEB_ANALYTICS_SCRIPT);
    expect(html.match(/static\.cloudflareinsights\.com\/beacon\.min\.js/g)).toHaveLength(1);
  });

  it('reports malformed documents and conflicting beacon configuration', () => {
    expect(() => ensureCloudflareWebAnalytics('<html><body></body></html>')).toThrow(
      'no closing </head> tag',
    );
    expect(() =>
      ensureCloudflareWebAnalytics(
        '<html><head><script src="https://static.cloudflareinsights.com/beacon.min.js"></script></head></html>',
      ),
    ).toThrow('unexpected or duplicate configuration');
  });
});
