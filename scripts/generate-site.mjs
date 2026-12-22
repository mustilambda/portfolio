import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { posix, dirname, resolve } from 'node:path';

const origin = 'https://mustansar.loc.cc';
const ownHosts = new Set(['mustansar.loc.cc', 'portfolio-mustansar.vercel.app', 'portfolio.mustansarseeo.workers.dev']);
const tracked = new Set(execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean));
const assetList = 'cloudflare-assets.txt';
const generated = ['sitemap.xml'];
const publicAssetExtensions = /\.(?:html|css|js|mjs|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|pdf|docx?|xlsx?|pptx?|zip|webmanifest|mp4|webm|mp3|ogg|wav)$/i;
const privatePath = /(?:^|\/)(?:\.[^/]+|api|scripts|tmp|output|node_modules|tests?|private|drafts?)(?:\/|$)/i;

function canonicalPath(file) {
  return '/' + file.replace(/(^|\/)index\.html$/i, '$1').replace(/\.html$/i, '');
}

function publicFile(file) {
  return tracked.has(file) && !privatePath.test(file) && publicAssetExtensions.test(file) && existsSync(file);
}

function resolveReference(reference, source) {
  try {
    const url = new URL(reference.replaceAll('&amp;', '&'), origin + '/' + source);
    if (!ownHosts.has(url.hostname)) return;
    const pathname = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const candidates = [pathname];
    if (!pathname || pathname.endsWith('/')) candidates.push(pathname + 'index.html');
    else if (!posix.extname(pathname)) candidates.push(pathname + '.html', pathname + '/index.html');
    return candidates.find(publicFile);
  } catch {
    return;
  }
}

// Keep the previously approved public assets, dropping files that have been removed.
// New downloads and images are discovered through links on public pages and stylesheets.
const assets = new Set(readFileSync(assetList, 'utf8').split(/\r?\n/).filter(file =>
  publicFile(file) || (file === '_redirects' && tracked.has(file) && existsSync(file))
));
const pages = new Set([...tracked].filter(file =>
  publicFile(file) && (file.endsWith('.html') && (!file.includes('/') || file.startsWith('portfolio/')))
));
for (const file of assets) if (file.endsWith('.html')) pages.add(file);

const queue = [...pages];
const scanned = new Set();
while (queue.length) {
  const file = queue.shift();
  if (scanned.has(file)) continue;
  scanned.add(file);
  assets.add(file);
  if (!/\.(?:html|css|webmanifest)$/i.test(file)) continue;
  const source = readFileSync(file, 'utf8');
  const references = [];
  for (const match of source.matchAll(/\b(?:href|src|poster|data)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) references.push(match[1] ?? match[2]);
  for (const match of source.matchAll(/\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    for (const entry of (match[1] ?? match[2]).split(',')) references.push(entry.trim().split(/\s+/)[0]);
  }
  for (const match of source.matchAll(/\burl\(\s*["']?([^"'\s)]+)["']?\s*\)/gi)) references.push(match[1]);
  if (file.endsWith('.webmanifest')) {
    for (const match of source.matchAll(/"src"\s*:\s*"([^"]+)"/g)) references.push(match[1]);
  }
  for (const reference of references) {
    const target = resolveReference(reference, file);
    if (!target || target === file) continue;
    // HTML links are pages; linked files are assets. Internal implementation directories are excluded.
    assets.add(target);
    if (target.endsWith('.html')) pages.add(target);
    if (!scanned.has(target)) queue.push(target);
  }
}
for (const page of pages) {
  assets.add(page);
  const html = readFileSync(page, 'utf8');
  const url = origin + canonicalPath(page);
  const tag = '<link rel="canonical" href="' + url + '">';
  const pattern = /<link\b[^>]*\brel\s*=\s*["']canonical["'][^>]*>/gi;
  let updated;
  if (pattern.test(html)) {
    let seen = false;
    updated = html.replace(pattern, () => {
      if (seen) return '';
      seen = true;
      return tag;
    });
  } else {
    if (!/<\/head\s*>/i.test(html)) throw new Error('Missing HTML head: ' + page);
    updated = html.replace(/<\/head\s*>/i, match => tag + (html.includes('\r\n') ? '\r\n' : '\n') + match);
  }
  updated = updated.replace(/(<meta\s+property=["']og:url["']\s+content=["'])[^"']*/gi, '$1' + url);
  if (updated !== html) writeFileSync(page, updated);
}

const urls = [...pages].filter(page => {
  const html = readFileSync(page, 'utf8');
  return !/<meta\b[^>]*(?:name\s*=\s*["']robots["'][^>]*content\s*=\s*["'][^"']*noindex|content\s*=\s*["'][^"']*noindex[^"']*["'][^>]*name\s*=\s*["']robots["'])/i.test(html);
}).map(page => origin + canonicalPath(page)).sort();
const escapeXml = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const xml = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...[...new Set(urls)].map(url => '  <url><loc>' + escapeXml(url) + '</loc></url>'), '</urlset>', ''].join('\n');
writeFileSync('sitemap.xml', xml);
for (const file of generated) assets.add(file);
const sortedAssets = [...assets].sort();
writeFileSync(assetList, sortedAssets.join('\n') + '\n');
if (process.argv.includes('--build')) {
  const out = resolve('dist');
  for (const file of sortedAssets) {
    const destination = resolve(out, file);
    if (!destination.startsWith(out + (process.platform === 'win32' ? '\\' : '/'))) throw new Error('Invalid asset path: ' + file);
    mkdirSync(dirname(destination), { recursive: true });
    copyFileSync(file, destination);
  }
}
console.log('Generated sitemap with ' + urls.length + ' pages and asset manifest with ' + sortedAssets.length + ' files.');
