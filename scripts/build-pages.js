const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const messages = JSON.parse(fs.readFileSync(path.join(root, 'i18n', 'messages.json'), 'utf8'));
const config = JSON.parse(fs.readFileSync(path.join(root, 'site.config.json'), 'utf8'));
const origin = String(config.origin || '').replace(/\/$/, '');
const codes = ['en', 'zh', 'fr', 'ja', 'ko', 'es'];

for (const code of codes) {
  if (!messages[code] || !messages[code].title) throw new Error('missing locale ' + code);
}

const extraCss = `
header { align-items: center; justify-content: space-between; flex-wrap: wrap; }
.brand { display: flex; align-items: baseline; gap: 12px; min-width: 0; }
.langs { display: flex; flex-wrap: wrap; gap: 8px 12px; }
.langs a { color: var(--muted); text-decoration: none; font-size: 14px; min-height: 44px; display: inline-flex; align-items: center; }
.langs a[aria-current="page"] { color: var(--ink); font-weight: 600; }
.lang-offer {
  flex: 1 0 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 24px;
  background: var(--ink);
  color: var(--surface);
}
.lang-offer a { color: var(--surface); font-weight: 600; }
.lang-offer button {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--surface);
  min-width: 44px;
  min-height: 44px;
  cursor: pointer;
  font-size: 20px;
}
.explain { padding: 32px 24px 48px; max-width: 70ch; }
.explain h2 { color: var(--ink); font-size: 18px; margin: 0 0 8px; }
.explain p { margin: 0 0 12px; }
.explain ol { margin: 0; padding-left: 1.2em; }
.explain li { margin: 4px 0; }
`;

function extractAssets() {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const styleStart = html.indexOf('<style>');
  const styleEnd = html.indexOf('</style>');
  const scriptStart = html.indexOf('<script>');
  const scriptEnd = html.lastIndexOf('</script>');
  if (styleStart < 0) return;
  let css = html.slice(styleStart + 7, styleEnd).trim();
  if (!css.includes('.lang-offer')) css += '\n' + extraCss;
  let js = html.slice(scriptStart + 8, scriptEnd).trim();
  js = js.replace(/^\s*\/\/[^\n]*\r?\n/gm, '');
  const pairs = [
    ["text: '水印',", 'text: T.defaultText,'],
    ["label: 'JPEG，质量 0.92'", 'label: T.jpegLabel'],
    ["label: 'WebP，质量 0.92'", 'label: T.webpLabel'],
    ["label: 'PNG，只用第一帧'", 'label: T.gifLabel'],
    ["state.mode === 'single' ? '预览，单枚水印' : '预览，平铺水印'", 'state.mode === \'single\' ? T.previewSingle : T.previewTile'],
    ['return ` · 约 ${Math.round(shortSide(image.width, image.height) * fraction)}px`;', 'return fill(T.aboutPx, { n: Math.round(shortSide(image.width, image.height) * fraction) });'],
    ["els.modeHeading.textContent = single ? '单枚' : '平铺';", 'els.modeHeading.textContent = single ? T.single : T.tile;'],
    ['const pos = `位置 ${Math.round(state.single.x * 100)}% , ${Math.round(state.single.y * 100)}%。在台面上拖动文字。`;',
      'const pos = fill(T.position, { x: Math.round(state.single.x * 100), y: Math.round(state.single.y * 100) });'],
    ["els.positionHint.textContent = overflow ? `${pos}文字超出画面，已尽量置中，边缘被裁切。` : pos;",
      'els.positionHint.textContent = overflow ? fill(T.positionClip, { x: Math.round(state.single.x * 100), y: Math.round(state.single.y * 100) }) : pos;'],
    ['els.keep.textContent = `平铺仍保留  字号 ${pctLabel(t.fontPct, 1)} · 角度 ${Math.round(t.angle)}° · 字距 ${pctLabel(t.wordGap, 1)} · 行距 ${pctLabel(t.lineGap, 1)}`;',
      'els.keep.textContent = fill(T.keepTile, { size: pctLabel(t.fontPct, 1), angle: Math.round(t.angle), word: pctLabel(t.wordGap, 1), line: pctLabel(t.lineGap, 1) });'],
    ["els.positionHint.textContent = '图案相对图片居中。平铺不能拖。';", 'els.positionHint.textContent = T.tileHint;'],
    ['els.keep.textContent = `单枚仍保留  字号 ${pctLabel(s.fontPct, 1)} · 角度 ${Math.round(s.angle)}° · 位置 ${Math.round(s.x * 100)}% , ${Math.round(s.y * 100)}%`;',
      'els.keep.textContent = fill(T.keepSingle, { size: pctLabel(s.fontPct, 1), angle: Math.round(s.angle), x: Math.round(s.x * 100), y: Math.round(s.y * 100) });'],
    ["els.pickRail.textContent = image ? '更换图片' : '选择图片';", 'els.pickRail.textContent = image ? T.change : T.choose;'],
    ["els.fileMeta.textContent = '未放入图片';", 'els.fileMeta.textContent = T.noImage;'],
    ['els.fileMeta.textContent = `${image.width} × ${image.height} 像素 · 下载 ${plan.label}`;',
      'els.fileMeta.textContent = fill(T.fileMeta, { w: image.width, h: image.height, plan: plan.label });'],
    ["setStatus('只接受 JPEG、PNG、WebP、GIF。这个文件请换成 JPEG 或 PNG。', true);", 'setStatus(T.badType, true);'],
    ["setStatus('这张图浏览器打不开。请换成 JPEG 或 PNG。', true);", 'setStatus(T.cantOpen, true);'],
    ["setStatus(ignoredExtras ? '一次放进多张，只用了第一张。' : '');", 'setStatus(ignoredExtras ? T.onlyFirst : \'\');'],
    ["els.download.textContent = '正在导出';", 'els.download.textContent = T.exporting;'],
    ["els.download.textContent = '下载';", 'els.download.textContent = T.download;'],
    ["setStatus('这张图有一边超过浏览器画布上限，没有缩小，也没有导出。', true);", 'setStatus(T.tooBig, true);'],
    ["setStatus('这台浏览器没有把文件导出成功。', true);", 'setStatus(T.exportFail, true);'],
    ['setStatus(`已开始下载 ${link.download}`);', 'setStatus(fill(T.started, { name: link.download }));'],
    ["if (event.dataTransfer?.files?.length) setStatus('拖到台面上才能换图。');", 'if (event.dataTransfer?.files?.length) setStatus(T.dropOnTable);']
  ];
  for (const [from, to] of pairs) {
    const count = js.split(from).length - 1;
    if (count < 1) throw new Error('patch missing: ' + from.slice(0, 60));
    js = js.split(from).join(to);
  }
  const leftover = js.split(/\n/).filter((line) => /水印|下载/.test(line));
  if (leftover.length) throw new Error('Chinese UI strings remain:\n' + leftover.join('\n'));
  const header = `const T = window.WM_STRINGS;
function fill(template, vars) {
  return String(template).replace(/\\{(\\w+)\\}/g, (_, key) => (vars[key] == null ? '' : String(vars[key])));
}
`;
  const offer = `
function browserLocale() {
  const list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en'];
  for (const tag of list) {
    const value = String(tag).toLowerCase();
    if (/^zh-(tw|hk|mo|hant)\\b/.test(value)) continue;
    if (value === 'zh' || /^zh-(cn|sg|hans|my)\\b/.test(value) || value.startsWith('zh-hans')) return 'zh';
    if (/^fr\\b/.test(value)) return 'fr';
    if (/^ja\\b/.test(value)) return 'ja';
    if (/^ko\\b/.test(value)) return 'ko';
    if (/^es\\b/.test(value)) return 'es';
    if (/^en\\b/.test(value)) return 'en';
  }
  return 'en';
}
function setupLanguage() {
  document.querySelectorAll('[data-lang-link]').forEach((link) => {
    link.addEventListener('click', () => localStorage.setItem('wm-lang', link.dataset.langLink));
  });
  const bar = document.getElementById('langOffer');
  const page = window.WM_PAGE;
  const saved = localStorage.getItem('wm-lang');
  const suggested = saved || browserLocale();
  if (!bar || suggested === page || sessionStorage.getItem('wm-offer-dismissed') === '1') return;
  const match = (window.WM_LANGS || []).find((item) => item.code === suggested);
  if (!match) return;
  const link = document.getElementById('langOfferLink');
  link.href = match.href;
  link.textContent = match.offer;
  link.dataset.langLink = match.code;
  bar.hidden = false;
  document.getElementById('langOfferClose').addEventListener('click', () => {
    bar.hidden = true;
    sessionStorage.setItem('wm-offer-dismissed', '1');
  });
}
setupLanguage();
`;
  fs.mkdirSync(path.join(root, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(root, 'assets', 'app.css'), css + '\n', 'utf8');
  fs.writeFileSync(path.join(root, 'assets', 'app.js'), header + '\n' + js + '\n' + offer, 'utf8');
}

function esc(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function hrefFor(from, to) {
  if (from === to) return './';
  if (from === 'en') return to + '/';
  if (to === 'en') return '../';
  return '../' + to + '/';
}

function pageUrl(code) {
  return origin + (code === 'en' ? '/' : '/' + code + '/');
}

function renderPage(code) {
  const t = messages[code];
  const asset = code === 'en' ? 'assets/' : '../assets/';
  const langs = codes.map((item) => {
    const pack = messages[item];
    return {
      code: item,
      href: hrefFor(code, item),
      short: pack.short,
      offer: pack.switchLabel,
      current: item === code
    };
  });
  const hreflang = codes.map((item) =>
    `    <link rel="alternate" hreflang="${esc(messages[item].hreflang)}" href="${esc(pageUrl(item))}">`
  ).concat(`    <link rel="alternate" hreflang="x-default" href="${esc(pageUrl('en'))}">`).join('\n');
  const nav = langs.map((item) =>
    `<a href="${esc(item.href)}" data-lang-link="${item.code}"${item.current ? ' aria-current="page"' : ''}>${esc(item.short)}</a>`
  ).join('');
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: t.h1,
    description: t.description,
    url: pageUrl(code),
    applicationCategory: 'MultimediaApplication',
    operatingSystem: 'Any',
    inLanguage: t.hreflang,
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }
  };
  const strings = JSON.stringify(t).replace(/</g, '\\u003c');
  const langMeta = JSON.stringify(langs.map(({ code: langCode, href, offer }) => ({ code: langCode, href, offer }))).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="${esc(t.htmlLang)}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(t.title)}</title>
  <meta name="description" content="${esc(t.description)}">
  <link rel="canonical" href="${esc(pageUrl(code))}">
${hreflang}
  <meta property="og:type" content="website">
  <meta property="og:title" content="${esc(t.title)}">
  <meta property="og:description" content="${esc(t.description)}">
  <meta property="og:url" content="${esc(pageUrl(code))}">
  <meta property="og:locale" content="${esc(t.ogLocale)}">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${esc(t.title)}">
  <meta name="twitter:description" content="${esc(t.description)}">
  <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
  <link rel="stylesheet" href="${asset}app.css">
</head>
<body>
  <div class="app">
    <header>
      <div class="brand">
        <h1>${esc(t.h1)}</h1>
        <p>${esc(t.tagline)}</p>
      </div>
      <nav class="langs" aria-label="${esc(t.langLabel)}">${nav}</nav>
      <div class="lang-offer" id="langOffer" hidden>
        <a id="langOfferLink" href=""></a>
        <button type="button" id="langOfferClose" aria-label="${esc(t.close)}">×</button>
      </div>
    </header>
    <div class="stage" id="stage">
      <div class="plate is-empty" id="plate">
        <canvas id="view" hidden draggable="false"></canvas>
        <div class="empty" id="empty">
          <p>${esc(t.emptyTitle)}</p>
          <span>${esc(t.emptyHint)}</span>
          <button type="button" class="pick" id="pickEmpty">${esc(t.choose)}</button>
        </div>
      </div>
    </div>
    <aside class="rail">
      <div class="rail-body">
        <section class="file-line">
          <button type="button" class="quiet" id="pickRail">${esc(t.choose)}</button>
          <p class="meta" id="fileMeta">${esc(t.noImage)}</p>
        </section>
        <section>
          <h2>${esc(t.place)}</h2>
          <div class="modes" role="radiogroup" aria-label="${esc(t.place)}">
            <button type="button" role="radio" data-mode="single" aria-checked="true">${esc(t.single)}</button>
            <button type="button" role="radio" data-mode="tile" aria-checked="false" tabindex="-1">${esc(t.tile)}</button>
          </div>
          <p class="keep" id="keep"></p>
        </section>
        <section>
          <h2>${esc(t.text)}</h2>
          <div class="field">
            <label for="text">${esc(t.content)}</label>
            <input class="text-input" id="text" type="text" value="${esc(t.defaultText)}" autocomplete="off" spellcheck="false">
          </div>
          <div class="pair">
            <div class="field">
              <label for="color">${esc(t.color)}</label>
              <input id="color" type="color" value="#ffffff">
            </div>
            <div class="field">
              <div class="field-top">
                <label for="opacity">${esc(t.opacity)}</label>
                <output id="opacityValue" for="opacity">40%</output>
              </div>
              <input id="opacity" type="range" min="0" max="100" step="1" value="40">
            </div>
          </div>
        </section>
        <section>
          <h2 id="modeHeading">${esc(t.single)}</h2>
          <div class="field">
            <div class="field-top">
              <label for="font">${esc(t.size)}</label>
              <output id="fontValue" for="font">4.0%</output>
            </div>
            <input id="font" type="range" min="1" max="20" step="0.1" value="4">
          </div>
          <div class="field">
            <div class="field-top">
              <label for="angle">${esc(t.angle)}</label>
              <span class="aside">${esc(t.clockwise)}</span>
              <output id="angleValue" for="angle">0°</output>
            </div>
            <input id="angle" type="range" min="-180" max="180" step="1" value="0">
          </div>
          <div class="field" id="wordField" hidden>
            <div class="field-top">
              <label for="wordGap">${esc(t.wordGap)}</label>
              <output id="wordValue" for="wordGap">8.0%</output>
            </div>
            <input id="wordGap" type="range" min="0" max="40" step="0.5" value="8">
          </div>
          <div class="field" id="lineField" hidden>
            <div class="field-top">
              <label for="lineGap">${esc(t.lineGap)}</label>
              <output id="lineValue" for="lineGap">18.0%</output>
            </div>
            <input id="lineGap" type="range" min="0" max="40" step="0.5" value="18">
          </div>
          <p class="hint" id="positionHint"></p>
        </section>
      </div>
      <div class="actions">
        <p class="status" id="status" role="status"></p>
        <button type="button" class="primary" id="download" disabled>${esc(t.download)}</button>
        <button type="button" class="quiet" id="reset">${esc(t.reset)}</button>
      </div>
    </aside>
  </div>
  <footer class="explain">
    <h2>${esc(t.seoH2)}</h2>
    <p>${esc(t.privacy)}</p>
    <ol>
      <li>${esc(t.step1)}</li>
      <li>${esc(t.step2)}</li>
      <li>${esc(t.step3)}</li>
    </ol>
  </footer>
  <input class="file-input" id="file" type="file" accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif">
  <script>window.WM_PAGE=${JSON.stringify(code)};window.WM_STRINGS=${strings};window.WM_LANGS=${langMeta};</script>
  <script src="${asset}app.js"></script>
</body>
</html>
`;
}

extractAssets();
for (const code of codes) {
  const file = code === 'en'
    ? path.join(root, 'index.html')
    : path.join(root, code, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, renderPage(code), 'utf8');
}
const urls = codes.map(pageUrl);
fs.writeFileSync(path.join(root, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`, 'utf8');
fs.writeFileSync(path.join(root, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((url) => `  <url><loc>${url}</loc></url>`).join('\n')}\n</urlset>\n`, 'utf8');
console.log('built', codes.join(', '));
