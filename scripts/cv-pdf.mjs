// Render a Markdown CV to an A4 PDF using a locally installed Chromium browser.
// Usage: node scripts/cv-pdf.mjs [input.md] [output.pdf]
// Defaults to docs/cv-fde.md -> docs/cv-fde.pdf. Set CHROME_PATH to pick the browser.

import { spawnSync } from 'node:child_process';
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import markdownIt from 'markdown-it';

const input = resolve(process.argv[2] ?? 'docs/cv-fde.md');
const output = resolve(process.argv[3] ?? input.replace(/\.md$/, '.pdf'));

if (!input.endsWith('.md') || !existsSync(input)) {
	console.error(`Input must be an existing .md file: ${input}`);
	process.exit(1);
}
if (!output.endsWith('.pdf')) {
	console.error(`Output must be a .pdf file: ${output}`);
	process.exit(1);
}

// Known install locations, checked in order when CHROME_PATH is not set.
const BROWSER_CANDIDATES = [
	'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
	'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
	'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
	'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
	'/usr/bin/google-chrome',
	'/usr/bin/google-chrome-stable',
	'/usr/bin/chromium',
	'/usr/bin/chromium-browser',
];

function findBrowser() {
	if (process.env.CHROME_PATH) {
		return process.env.CHROME_PATH;
	}
	return BROWSER_CANDIDATES.find((candidate) => existsSync(candidate));
}

const STYLES = `
@page { size: A4; margin: 14mm 16mm; }
* { box-sizing: border-box; }
body { font-family: "Segoe UI", Arial, sans-serif; font-size: 9.6pt; line-height: 1.38; color: #1a1a1a; margin: 0; }
h1 { font-size: 20pt; margin: 0 0 2pt; }
h1 + p { margin-top: 0; }
h2 { font-size: 11.5pt; text-transform: uppercase; letter-spacing: .06em; color: #0d4f8b; border-bottom: 1px solid #c9d6e3; padding-bottom: 2pt; margin: 10pt 0 5pt; }
h3 { font-size: 10.8pt; margin: 9pt 0 2pt; break-after: avoid; }
h4 { font-size: 9.8pt; margin: 6pt 0 2pt; color: #333; break-after: avoid; }
p { margin: 0 0 5pt; }
ul { margin: 0 0 5pt; padding-left: 14pt; }
li { margin-bottom: 2pt; break-inside: avoid; }
hr { display: none; }
a { color: #0d4f8b; text-decoration: none; }
/* Keep short job entries on one page; long ones (with h4 subsections) may split. */
.job:not(:has(h4)) { break-inside: avoid; }
`;

function renderHtml(markdown) {
	const md = markdownIt({ html: false, linkify: false, breaks: true });
	// Emoji render as broken glyphs in some PDF fonts, so drop the email icon.
	let body = md.render(markdown.replace('📧 ', ''));
	// Wrap each h3 job entry in a section so page breaks can treat it as a unit.
	body = body.replace(
		/<h3>[\s\S]*?(?=<h3>|<h2>|$)/g,
		(block) => `<section class="job">${block}</section>`,
	);
	return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>CV — James Davies</title><style>${STYLES}</style></head><body>${body}</body></html>`;
}

const browser = findBrowser();
if (!browser) {
	console.error(
		'No Chrome, Chromium or Edge found. Set CHROME_PATH to the browser executable.',
	);
	process.exit(1);
}

const workDir = mkdtempSync(join(tmpdir(), 'cv-pdf-'));
try {
	const htmlPath = join(workDir, 'cv.html');
	writeFileSync(htmlPath, renderHtml(readFileSync(input, 'utf8')));

	const result = spawnSync(
		browser,
		[
			'--headless=new',
			'--disable-gpu',
			'--no-pdf-header-footer',
			`--print-to-pdf=${output}`,
			pathToFileURL(htmlPath).href,
		],
		{ stdio: 'inherit' },
	);
	if (result.status !== 0 || !existsSync(output)) {
		console.error(`PDF generation failed (exit code ${result.status}).`);
		process.exit(1);
	}
	console.log(`Wrote ${output}`);
} finally {
	rmSync(workDir, { recursive: true, force: true });
}
