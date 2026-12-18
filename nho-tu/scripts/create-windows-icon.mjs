import { chromium } from 'playwright';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const base = new URL('../', import.meta.url);
const svg = await readFile(new URL('public/icon.svg', base), 'utf8');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 256, height: 256 }, deviceScaleFactor: 1 });
  const sizes = [16, 24, 32, 48, 64, 128, 256], images = [];
  for (const size of sizes) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><head><style>html,body{margin:0;padding:0;width:100%;height:100%;background:transparent}svg{display:block;width:100%;height:100%}</style></head><body>${svg}</body></html>`);
    images.push(await page.screenshot({ omitBackground: true }));
  }
  const header = Buffer.alloc(6 + sizes.length * 16); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  for (let i = 0; i < sizes.length; i++) {
    const entry = 6 + i * 16;
    header[entry] = sizes[i] === 256 ? 0 : sizes[i]; header[entry + 1] = header[entry];
    header.writeUInt16LE(1, entry + 4); header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(images[i].length, entry + 8); header.writeUInt32LE(offset, entry + 12); offset += images[i].length;
  }
  await mkdir(new URL('build/', base), { recursive: true });
  await writeFile(new URL('build/icon.ico', base), Buffer.concat([header, ...images]));
  await writeFile(new URL('build/icon.png', base), images.at(-1));
} finally { await browser.close(); }
