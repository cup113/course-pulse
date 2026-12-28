import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const [target, outPrefix, width = '1440', height = '1100', full = '1', scale = '1'] = process.argv
	.slice(2)
	.filter((arg) => arg !== '--');
if (!target || !outPrefix) {
	throw new Error(
		'Usage: pnpm run shots -- <file-or-url> <output-prefix> [width] [height] [full=1]'
	);
}

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({
	viewport: { width: Number(width), height: Number(height) },
	deviceScaleFactor: Number(scale)
});
const url = /^https?:/.test(target) ? target : pathToFileURL(path.resolve(target)).href;
await page.goto(url, { waitUntil: 'networkidle' });
await page.screenshot({ path: `${outPrefix}.png`, fullPage: full === '1' });
await browser.close();
process.stdout.write(`Captured ${outPrefix}.png\n`);
