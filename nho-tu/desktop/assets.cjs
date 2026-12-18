const path = require('node:path');
const { readFile } = require('node:fs/promises');

const origin = 'nho-tu://app';
const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm'
};
const securityHeaders = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-cache'
};
function assetPath(root, rawUrl) {
  const url = new URL(rawUrl);
  if (url.protocol !== 'nho-tu:' || url.hostname !== 'app' || url.port || url.username || url.password) return null;
  const pathname = decodeURIComponent(url.pathname);
  if (pathname.includes('\\') || pathname.includes('\0')) return null;
  const name = pathname === '/' || pathname === '' ? 'index.html' : pathname.slice(1);
  if (!['index.html', 'icon.svg', 'THIRD-PARTY-NOTICES.txt'].includes(name) && !name.startsWith('assets/')) return null;
  const file = path.resolve(root, name), relative = path.relative(root, file);
  if (relative.startsWith('..') || path.isAbsolute(relative) || !contentTypes[path.extname(file)]) return null;
  return file;
}
async function handleAsset(root, request) {
  const headers = { ...securityHeaders };
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
  try {
    const file = assetPath(root, request.url);
    if (!file) return new Response('Not found', { status: 404, headers });
    const bytes = await readFile(file);
    return new Response(request.method === 'HEAD' ? null : bytes, { headers: { ...headers, 'Content-Type': contentTypes[path.extname(file)] } });
  } catch (error) {
    return new Response('Not found', { status: error instanceof URIError ? 400 : 404, headers });
  }
}
function allowedNavigation(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === 'nho-tu:' && url.hostname === 'app' && !url.port && !url.username && !url.password && ['', '/', '/index.html'].includes(url.pathname);
  } catch { return false; }
}
module.exports = { origin, assetPath, handleAsset, allowedNavigation };
