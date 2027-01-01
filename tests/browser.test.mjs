import test from 'node:test';
import assert from 'node:assert/strict';
import {mockState} from './mock-core.mjs';
import {
  browseUrl,
  decodeHtmlEntities,
  isDownloadableUrl,
  normalizeUrlInput,
  parseGitHubReleasesJson,
  parseGitHubRoute,
  parseHtmlPage,
  resolveRelativeUrl,
} from '../services/browser.js';

test('URL normalization blocks dangerous schemes and resolves relative links accurately', () => {
  assert.equal(normalizeUrlInput('github.com/drakmor/ShadowMountPlus'), 'https://github.com/drakmor/ShadowMountPlus');
  assert.equal(normalizeUrlInput('javascript:alert(1)'), null);
  assert.equal(normalizeUrlInput('file:///etc/shadow'), null);

  assert.equal(
    resolveRelativeUrl('../files/App.exfat?v=1', 'https://example.org/apps/list/index.html'),
    'https://example.org/apps/files/App.exfat?v=1',
  );
  assert.equal(
    resolveRelativeUrl('//cdn.example.org/tool.pkg', 'https://example.org/'),
    'https://cdn.example.org/tool.pkg',
  );
  assert.equal(resolveRelativeUrl('mailto:test@example.org', 'https://example.org/'), null);
  assert.equal(decodeHtmlEntities('A &amp; B &quot;C&quot; &#x2F; &#39;D&#39;'), 'A & B "C" / \'D\'');
});

test('parseHtmlPage classifies direct downloads and strips scripts', () => {
  const html = `
    <html>
      <head><title>Open Homebrew &amp; Tools</title></head>
      <body>
        <script>const x = "<a href='evil.pkg'>bad</a>";</script>
        <p>Welcome to the archive.</p>
        <a href="/dl/Demo.exfat">Demo Image</a>
        <a href="https://example.org/releases/download/v1/App.ffpfsc">Compressed App</a>
        <a href="about.html">About Page</a>
        <a href="javascript:void(0)">Ignore JS</a>
      </body>
    </html>
  `;
  const page = parseHtmlPage(html, 'https://brew.example.org/index.html');
  assert.equal(page.title, 'Open Homebrew & Tools');
  assert.equal(page.downloads.length, 2);
  assert.equal(page.downloads[0].url, 'https://brew.example.org/dl/Demo.exfat');
  assert.equal(page.downloads[0].format, 'exfat');
  assert.equal(page.downloads[1].format, 'ffpfsc');
  assert.equal(page.links.length, 1);
  assert.equal(page.links[0].url, 'https://brew.example.org/about.html');
});

test('parseGitHubRoute and parseGitHubReleasesJson extract structured release assets', async () => {
  const route = parseGitHubRoute('https://github.com/drakmor/ShadowMountPlus/releases');
  assert.equal(route.apiUrl, 'https://api.github.com/repos/drakmor/ShadowMountPlus/releases?per_page=10');
  assert.equal(parseGitHubRoute('https://github.com/topics/ps5-homebrew'), null);

  mockState.reset();
  mockState.httpHandler = async () => ({
    status: 200,
    ok: true,
    url: route.apiUrl,
    headers: {'content-type': 'application/json'},
    json: async () => ([{
      tag_name: 'v1.0',
      html_url: 'https://github.com/drakmor/ShadowMountPlus/releases/tag/v1.0',
      assets: [{
        name: 'shadowmountplus.elf',
        size: 12345,
        browser_download_url: 'https://github.com/drakmor/ShadowMountPlus/releases/download/v1.0/shadowmountplus.elf',
      }],
    }]),
  });

  const page = await browseUrl('https://github.com/drakmor/ShadowMountPlus/releases');
  assert.equal(page.kind, 'github-releases');
  assert.equal(page.downloads.length, 1);
  assert.equal(page.downloads[0].sizeBytes, 12345);
  assert.equal(isDownloadableUrl(page.downloads[0].url), true);

  const parsed = parseGitHubReleasesJson({tag_name: 'v2', assets: []}, 'https://github.com/a/b', {owner: 'a', repo: 'b'});
  assert.equal(parsed.downloads.length, 0);
});

test('window blocker strips and counts popups, redirects, ad iframes, and ad links', () => {
  const html = `
    <html>
      <head>
        <meta http-equiv="refresh" content="0;url=https://popads.net/trap">
        <title>Test Mirror</title>
      </head>
      <body>
        <script>window.open('https://evil.example/ad'); top.location = 'https://popcash.net';</script>
        <iframe src="https://doubleclick.net/frame"></iframe>
        <a href="https://popads.net/go">Fake Download</a>
        <a href="https://example.org/ok" onclick="window.open('https://x.test')">Popup Link</a>
        <a href="/files/App.exfat">Real App</a>
      </body>
    </html>
  `;
  const page = parseHtmlPage(html, 'https://brew.example.org/index.html', {windowBlockerEnabled: true});
  assert.ok(page.blockedCount >= 5, `expected >= 5 blocked windows, got ${page.blockedCount}`);
  assert.equal(page.downloads.length, 1);
  assert.equal(page.downloads[0].filename, 'App.exfat');
  assert.equal(page.links.length, 0);
});
