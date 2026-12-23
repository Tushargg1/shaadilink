import fs from 'node:fs';
import path from 'node:path';

const OUT_ROOT = path.resolve(process.cwd(), 'client', 'public', 'tdy');
const CATALOG_PATH = path.resolve(process.cwd(), 'client', 'src', 'lib', 'theDigitalYesCatalog.ts');
const SLUGS_OUT = path.resolve(process.cwd(), 'client', 'src', 'lib', 'extractedTdySlugs.ts');

function loadCatalog() {
  const txt = fs.readFileSync(CATALOG_PATH, 'utf8');
  const m = txt.match(/export const THE_DIGITAL_YES_ITEMS[^=]*=\s*(\[[\s\S]*?\n\]);/);
  if (!m) throw new Error('Could not parse THE_DIGITAL_YES_ITEMS');
  return JSON.parse(m[1]);
}

async function fetchBuf(url, timeoutMs = 15_000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  } finally {
    clearTimeout(t);
  }
}

function scrubBranding(text) {
  return text
    .replace(/<script[^>]*tdy-demo\.js[^>]*><\/script>/gi, '')
    .replace(/<script[^>]*\/__l5e\/events[^>]*><\/script>/gi, '')
    .replace(/<link[^>]*rel=["']icon["'][^>]*>/gi, '')
    .replace(/<meta[^>]*name=["']twitter:site["'][^>]*>/gi, '')
    .replace(/<meta[^>]*name=["']author["'][^>]*>/gi, '')
    .replace(/Save the date\s*\|\s*The Digital Yes/gi, 'Baman & Priyanka — Wedding Invitation')
    .replace(/Made with love by\s+The Digital Yes/gi, 'With love, Baman & Priyanka')
    .replace(/Made with love by\s+ShaadiLink/gi, 'With love, Baman & Priyanka')
    .replace(/MADE WITH LOVE BY\s+THE DIGITAL YES/gi, 'WITH LOVE, BAMAN & PRIYANKA')
    .replace(/MADE WITH LOVE BY\s+SHAADILINK/gi, 'WITH LOVE, BAMAN & PRIYANKA')
    .replace(/The Digital Yes/gi, 'ShaadiLink')
    .replace(/thedigitalyes\.com/gi, 'shaadilink.app')
    .replace(/https:\/\/storage\.googleapis\.com\/gpt-engineer-file-uploads\/[^"'\s)]+/gi, '')
    .replace(/Clara\s*&\s*Nour/gi, 'Baman & Priyanka')
    .replace(/\bClara\b/g, 'Priyanka')
    .replace(/\bNour\b/g, 'Baman');
}

function safeLocalName(relPath) {
  const clean = relPath.split('?')[0];
  const base = path.basename(clean).replace(/[^a-zA-Z0-9._-]/g, '_');
  const hash = clean.split('/').filter(Boolean).slice(-2, -1)[0]?.slice(0, 8);
  return hash && relPath.includes('/__l5e/') ? `${hash}-${base}` : base;
}

function rewriteRootMediaToOrigin(txt, baseUrl) {
  // Rewrite "/__l5e/assets-v1/..." and "/assets/..." (for binary media/fonts) to absolute origin URL
  // so lightweight bundles load crisp images/videos/fonts without bloating git.
  return txt
    .replace(/(["'(])(\/__l5e\/assets-v1\/[^"'\s)]+)/g, `$1${baseUrl}$2`)
    .replace(/(["'(])(\/assets\/[^"'\s)]+\.(?:png|jpe?g|webp|gif|svg|woff2?|ttf|otf|mp3|m4a|mp4|webm))/gi, `$1${baseUrl}$2`);
}

async function extractOne(item, lightMode) {
  const slug = item.slug;
  const baseUrl = item.demoUrl.replace(/\/+$/, '');
  const destDir = path.join(OUT_ROOT, slug);
  const assetsDir = path.join(destDir, 'assets');
  fs.mkdirSync(assetsDir, { recursive: true });

  const htmlRaw = (await fetchBuf(`${baseUrl}/`)).toString('utf8');
  let html = scrubBranding(htmlRaw);

  const assetMatches = new Set();
  for (const m of html.matchAll(/(?:src|href)=["'](\/(?:assets|__l5e)\/[^"']+)["']/g)) {
    assetMatches.add(m[1]);
  }

  let jsCssCount = 0;
  for (const rel of assetMatches) {
    const fileName = safeLocalName(rel);
    const localRel = `./assets/${fileName}`;
    try {
      const buf = await fetchBuf(`${baseUrl}${rel}`);
      let content = buf;
      if (/\.(js|mjs|css)$/i.test(fileName)) {
        let txt = buf.toString('utf8');
        txt = scrubBranding(txt);
        if (lightMode) {
          txt = rewriteRootMediaToOrigin(txt, baseUrl);
        } else {
          const nested = new Set();
          for (const nm of txt.matchAll(/(?:["'(])(\/(?:assets|__l5e\/assets-v1)\/[^"'\s)]+\.(?:png|jpe?g|webp|gif|svg|woff2?|mp3|m4a|mp4|webm))/gi)) {
            nested.add(nm[1]);
          }
          for (const nrel of nested) {
            const nName = safeLocalName(nrel);
            const nPath = path.join(assetsDir, nName);
            try {
              if (!fs.existsSync(nPath)) {
                const nBuf = await fetchBuf(`${baseUrl}${nrel}`);
                if (nBuf.length <= 8 * 1024 * 1024) fs.writeFileSync(nPath, nBuf);
                else continue;
              }
              txt = txt.split(nrel).join(`./assets/${nName}`);
            } catch {
              // ignore missing nested asset
            }
          }
        }
        content = Buffer.from(txt, 'utf8');
        jsCssCount++;
      }
      fs.writeFileSync(path.join(assetsDir, fileName), content);
      html = html.split(rel).join(localRel);
    } catch {
      // skip missing asset
    }
  }

  if (jsCssCount === 0) {
    fs.rmSync(destDir, { recursive: true, force: true });
    throw new Error('No JS/CSS bundles found');
  }

  html = html.replace(/<title>[\s\S]*?<\/title>/i, '<title>Baman &amp; Priyanka — Wedding Invitation</title>');
  if (!/<base\s/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (m) => `${m}\n    <base href="/tdy/${slug}/" />`);
  }
  fs.writeFileSync(path.join(destDir, 'index.html'), html, 'utf8');
  return { slug, bytes: html.length, jsCssCount };
}

function writeExtractedIndex() {
  if (!fs.existsSync(OUT_ROOT)) return [];
  const slugs = fs
    .readdirSync(OUT_ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(OUT_ROOT, d.name, 'index.html')))
    .map((d) => d.name)
    .sort();
  const content = `// Auto-generated by scripts/extract-tdy.mjs\nexport const EXTRACTED_TDY_SLUGS = new Set<string>([\n${slugs.map((s) => `  '${s}',`).join('\n')}\n]);\n`;
  fs.writeFileSync(SLUGS_OUT, content, 'utf8');
  console.log(`Updated ${SLUGS_OUT} with ${slugs.length} extracted slug(s).`);
  return slugs;
}

const args = process.argv.slice(2);
const lightMode = args.includes('--light');
const allMissing = args.includes('--all-missing');
const targets = args.filter((a) => a.startsWith('tdy-'));

const items = loadCatalog();
let selected;
if (allMissing) {
  selected = items.filter((i) => !fs.existsSync(path.join(OUT_ROOT, i.slug, 'index.html')));
} else if (targets.length) {
  selected = items.filter((i) => targets.includes(i.slug));
} else {
  const limit = Number(args.find((a) => /^\d+$/.test(a)) || 3);
  selected = items.slice(0, limit);
}

console.log(`Extracting ${selected.length} TDY templates (light=${lightMode}) with concurrency=8...`);
let ok = 0;
let fail = 0;
let idx = 0;
async function worker() {
  while (idx < selected.length) {
    const item = selected[idx++];
    try {
      const info = await extractOne(item, lightMode);
      ok++;
      if (ok % 10 === 0 || ok === selected.length) {
        console.log(`  [${ok}/${selected.length}] latest: ${info.slug} (${info.jsCssCount} bundles)`);
      }
    } catch (err) {
      fail++;
      console.warn(`  [SKIP] ${item.slug}: ${err.message}`);
    }
  }
}

await Promise.all(Array.from({ length: Math.min(8, selected.length || 1) }, worker));
writeExtractedIndex();
console.log(`Done: ${ok} succeeded, ${fail} skipped.`);
