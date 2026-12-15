const T = window.WM_STRINGS;
function fill(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => (vars[key] == null ? '' : String(vars[key])));
}

    const FONT = '"Segoe UI", "Microsoft YaHei", sans-serif';
    const TYPES = {
      'image/jpeg': { mime: 'image/jpeg', quality: 0.92, ext: 'jpg', label: T.jpegLabel },
      'image/png': { mime: 'image/png', ext: 'png', label: 'PNG' },
      'image/webp': { mime: 'image/webp', quality: 0.92, ext: 'webp', label: T.webpLabel },
      'image/gif': { mime: 'image/png', ext: 'png', label: T.gifLabel }
    };
    const EXT = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };

    const $ = (id) => document.getElementById(id);
    const els = {
      stage: $('stage'),
      plate: $('plate'),
      view: $('view'),
      empty: $('empty'),
      file: $('file'),
      pickEmpty: $('pickEmpty'),
      pickRail: $('pickRail'),
      fileMeta: $('fileMeta'),
      keep: $('keep'),
      text: $('text'),
      color: $('color'),
      opacity: $('opacity'),
      opacityValue: $('opacityValue'),
      font: $('font'),
      fontValue: $('fontValue'),
      angle: $('angle'),
      angleValue: $('angleValue'),
      wordField: $('wordField'),
      wordGap: $('wordGap'),
      wordValue: $('wordValue'),
      lineField: $('lineField'),
      lineGap: $('lineGap'),
      lineValue: $('lineValue'),
      positionHint: $('positionHint'),
      modeHeading: $('modeHeading'),
      status: $('status'),
      download: $('download'),
      reset: $('reset')
    };
    const modeButtons = [...document.querySelectorAll('[data-mode]')];

    function createState() {
      return {
        text: T.defaultText,
        color: '#ffffff',
        opacity: 0.4,
        mode: 'single',
        single: { x: 0.82, y: 0.86, angle: 0, fontPct: 0.04 },
        tile: { angle: -30, wordGap: 0.08, lineGap: 0.18, fontPct: 0.025 }
      };
    }

    let state = createState();
    let image = null;
    let drag = null;
    let hit = null;
    let paintQueued = false;
    let exporting = false;
    let loadToken = 0;

    function shortSide(w, h) { return Math.min(w, h); }
    function fontPx(w, h, pct) { return Math.max(1, shortSide(w, h) * pct); }

    function applyFont(ctx, px) {
      ctx.font = `500 ${px}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
    }

    function measureInk(ctx, text, px) {
      applyFont(ctx, px);
      const m = ctx.measureText(text);
      let asc = m.actualBoundingBoxAscent;
      let desc = m.actualBoundingBoxDescent;
      if (!(asc > 0) || !(desc > 0)) {
        asc = px * 0.82;
        desc = px * 0.18;
      }
      return { tw: Math.max(1, m.width), th: Math.max(1, asc + desc) };
    }

    function rotatedHalfExtents(tw, th, angleDeg) {
      const rad = angleDeg * Math.PI / 180;
      const c = Math.abs(Math.cos(rad));
      const s = Math.abs(Math.sin(rad));
      return {
        extX: (tw / 2) * c + (th / 2) * s,
        extY: (tw / 2) * s + (th / 2) * c
      };
    }

    function placeSingle(w, h, s, ink) {
      const { extX, extY } = rotatedHalfExtents(ink.tw, ink.th, s.single.angle);
      let cx = s.single.x * w;
      let cy = s.single.y * h;
      const fitsX = extX * 2 < w;
      const fitsY = extY * 2 < h;
      cx = fitsX ? Math.min(Math.max(cx, extX), w - extX) : w / 2;
      cy = fitsY ? Math.min(Math.max(cy, extY), h - extY) : h / 2;
      return { cx, cy, fitsX, fitsY };
    }

    function activePlacement() {
      return state.mode === 'single' ? state.single : state.tile;
    }

    function paint(ctx, w, h, source, s) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, w, h);
      if (!s.text) return null;
      if (s.mode === 'single') return paintSingle(ctx, w, h, s);
      paintTile(ctx, w, h, s);
      return null;
    }

    function paintSingle(ctx, w, h, s) {
      const px = fontPx(w, h, s.single.fontPct);
      const ink = measureInk(ctx, s.text, px);
      const place = placeSingle(w, h, s, ink);
      ctx.save();
      ctx.translate(place.cx, place.cy);
      ctx.rotate(s.single.angle * Math.PI / 180);
      ctx.globalAlpha = s.opacity;
      ctx.fillStyle = s.color;
      applyFont(ctx, px);
      ctx.fillText(s.text, 0, 0);
      ctx.restore();
      return { cx: place.cx, cy: place.cy, tw: ink.tw, th: ink.th, angle: s.single.angle };
    }

    function paintTile(ctx, w, h, s) {
      const px = fontPx(w, h, s.tile.fontPct);
      const ink = measureInk(ctx, s.text, px);
      const wordGap = shortSide(w, h) * s.tile.wordGap;
      const lineGap = shortSide(w, h) * s.tile.lineGap;
      const advanceX = ink.tw + wordGap;
      const advanceY = ink.th + lineGap;
      if (!(advanceX > 0.5) || !(advanceY > 0.5)) return;

      const sprite = document.createElement('canvas');
      const pad = 2;
      sprite.width = Math.ceil(ink.tw + pad * 2);
      sprite.height = Math.ceil(ink.th + pad * 2);
      const sctx = sprite.getContext('2d');
      sctx.fillStyle = s.color;
      applyFont(sctx, px);
      sctx.fillText(s.text, sprite.width / 2, sprite.height / 2);

      const radius = Math.hypot(w, h) / 2;
      const cols = Math.ceil(radius / advanceX) + 1;
      const rows = Math.ceil(radius / advanceY) + 1;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(s.tile.angle * Math.PI / 180);
      ctx.globalAlpha = s.opacity;
      for (let row = -rows; row <= rows; row += 1) {
        for (let col = -cols; col <= cols; col += 1) {
          ctx.drawImage(
            sprite,
            col * advanceX - sprite.width / 2,
            row * advanceY - sprite.height / 2
          );
        }
      }
      ctx.restore();
    }

    function applyClamp() {
      if (!image || !state.text) return;
      const ctx = els.view.getContext('2d');
      const px = fontPx(image.width, image.height, state.single.fontPct);
      const ink = measureInk(ctx, state.text, px);
      const place = placeSingle(image.width, image.height, state, ink);
      if (Math.abs(place.cx - state.single.x * image.width) > 0.5) state.single.x = place.cx / image.width;
      if (Math.abs(place.cy - state.single.y * image.height) > 0.5) state.single.y = place.cy / image.height;
    }

    function singleOverflows() {
      if (!image || !state.text) return false;
      const ctx = els.view.getContext('2d');
      const px = fontPx(image.width, image.height, state.single.fontPct);
      const ink = measureInk(ctx, state.text, px);
      return !placeSingle(image.width, image.height, state, ink).fitsX
        || !placeSingle(image.width, image.height, state, ink).fitsY;
    }

    function previewBox() {
      const pad = 56;
      const paneW = Math.max(0, els.stage.clientWidth - pad);
      const paneH = Math.max(0, els.stage.clientHeight - pad);
      if (!image || paneW < 40 || paneH < 40) return null;
      const scale = Math.min(1, paneW / image.width, paneH / image.height);
      const cssW = Math.max(1, Math.round(image.width * scale));
      const cssH = Math.max(1, Math.round(image.height * scale));
      const dpr = window.devicePixelRatio || 1;
      return {
        cssW,
        cssH,
        bufW: Math.max(1, Math.round(cssW * dpr)),
        bufH: Math.max(1, Math.round(cssH * dpr))
      };
    }

    function drawPreview() {
      const box = previewBox();
      const has = !!image && !!box;
      els.view.hidden = !has;
      els.empty.hidden = !!image;
      els.plate.classList.toggle('is-empty', !image);
      if (!has) {
        hit = null;
        return;
      }
      els.view.style.width = `${box.cssW}px`;
      els.view.style.height = `${box.cssH}px`;
      if (els.view.width !== box.bufW) els.view.width = box.bufW;
      if (els.view.height !== box.bufH) els.view.height = box.bufH;
      hit = paint(els.view.getContext('2d'), box.bufW, box.bufH, image.el, state);
      els.view.setAttribute('aria-label', state.mode === 'single' ? T.previewSingle : T.previewTile);
    }

    function pctLabel(fraction, digits) {
      return `${(fraction * 100).toFixed(digits)}%`;
    }

    function pxLabel(fraction) {
      if (!image) return '';
      return fill(T.aboutPx, { n: Math.round(shortSide(image.width, image.height) * fraction) });
    }

    function paintRange(el) {
      const min = Number(el.min);
      const max = Number(el.max);
      const val = Number(el.value);
      const pct = max === min ? 0 : ((val - min) / (max - min)) * 100;
      el.style.setProperty("--fill", pct + "%");
    }

    function setRange(el, value) {
      if (document.activeElement !== el) {
        const next = String(value);
        if (el.value !== next) el.value = next;
      }
      paintRange(el);
    }

    function syncControls() {
      const single = state.mode === 'single';
      const placement = activePlacement();
      if (els.text.value !== state.text) els.text.value = state.text;
      if (els.color.value.toLowerCase() !== state.color.toLowerCase()) els.color.value = state.color;
      setRange(els.opacity, Math.round(state.opacity * 100));
      els.opacityValue.textContent = `${Math.round(state.opacity * 100)}%`;
      setRange(els.font, (placement.fontPct * 100).toFixed(1));
      els.fontValue.textContent = `${pctLabel(placement.fontPct, 1)}${pxLabel(placement.fontPct)}`;
      setRange(els.angle, Math.round(placement.angle));
      els.angleValue.textContent = `${Math.round(placement.angle)}°`;
      setRange(els.wordGap, (state.tile.wordGap * 100).toFixed(1));
      els.wordValue.textContent = `${pctLabel(state.tile.wordGap, 1)}${pxLabel(state.tile.wordGap)}`;
      setRange(els.lineGap, (state.tile.lineGap * 100).toFixed(1));
      els.lineValue.textContent = `${pctLabel(state.tile.lineGap, 1)}${pxLabel(state.tile.lineGap)}`;
      els.wordField.hidden = single;
      els.lineField.hidden = single;
      els.modeHeading.textContent = single ? T.single : T.tile;
      for (const btn of modeButtons) {
        const on = btn.dataset.mode === state.mode;
        btn.setAttribute('aria-checked', on ? 'true' : 'false');
        btn.tabIndex = on ? 0 : -1;
      }
      if (single) {
        const overflow = singleOverflows();
        const pos = fill(T.position, { x: Math.round(state.single.x * 100), y: Math.round(state.single.y * 100) });
        els.positionHint.textContent = overflow ? fill(T.positionClip, { x: Math.round(state.single.x * 100), y: Math.round(state.single.y * 100) }) : pos;
        const t = state.tile;
        els.keep.textContent = fill(T.keepTile, { size: pctLabel(t.fontPct, 1), angle: Math.round(t.angle), word: pctLabel(t.wordGap, 1), line: pctLabel(t.lineGap, 1) });
      } else {
        els.positionHint.textContent = T.tileHint;
        const s = state.single;
        els.keep.textContent = fill(T.keepSingle, { size: pctLabel(s.fontPct, 1), angle: Math.round(s.angle), x: Math.round(s.x * 100), y: Math.round(s.y * 100) });
      }
      els.pickRail.textContent = image ? T.change : T.choose;
      els.download.disabled = !image || exporting;
      if (!image) {
        els.fileMeta.textContent = T.noImage;
      } else {
        const plan = TYPES[image.type];
        els.fileMeta.textContent = fill(T.fileMeta, { w: image.width, h: image.height, plan: plan.label });
      }
    }

    function setStatus(message, isError) {
      els.status.textContent = message || '';
      els.status.classList.toggle('is-error', !!isError);
    }

    function render() {
      applyClamp();
      syncControls();
      drawPreview();
    }

    function schedule() {
      if (paintQueued) return;
      paintQueued = true;
      requestAnimationFrame(() => {
        paintQueued = false;
        render();
      });
    }

    function normalizeType(file) {
      let type = (file.type || '').toLowerCase();
      if (type === 'image/jpg' || type === 'image/pjpeg') type = 'image/jpeg';
      if (TYPES[type]) return type;
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      return EXT[ext] || null;
    }

    function loadFile(file, ignoredExtras) {
      const type = normalizeType(file);
      if (!type) {
        setStatus(T.badType, true);
        return;
      }
      const token = ++loadToken;
      const url = URL.createObjectURL(file);
      const el = new Image();
      el.onload = () => {
        if (token !== loadToken) {
          URL.revokeObjectURL(url);
          return;
        }
        if (!el.naturalWidth || !el.naturalHeight) {
          URL.revokeObjectURL(url);
          setStatus(T.cantOpen, true);
          return;
        }
        if (image?.url) URL.revokeObjectURL(image.url);
        image = { el, width: el.naturalWidth, height: el.naturalHeight, type, name: file.name, url };
        setStatus(ignoredExtras ? T.onlyFirst : '');
        render();
      };
      el.onerror = () => {
        URL.revokeObjectURL(url);
        if (token !== loadToken) return;
        setStatus(T.cantOpen, true);
      };
      el.src = url;
    }

    function takeFiles(list, ignoredFlag) {
      const files = [...list];
      if (!files.length) return;
      loadFile(files[0], ignoredFlag || files.length > 1);
    }

    function stemOf(name) {
      const base = (name || 'image').split(/[/\\]/).pop();
      const dot = base.lastIndexOf('.');
      const stem = (dot > 0 ? base.slice(0, dot) : base).replace(/[\u0000-\u001f"]/g, '');
      return stem || 'image';
    }

    function releaseCanvas(canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }

    async function exportImage() {
      if (!image || exporting) return;
      exporting = true;
      els.download.textContent = T.exporting;
      render();
      await new Promise((resolve) => setTimeout(resolve, 0));
      const plan = TYPES[image.type];
      const canvas = document.createElement('canvas');
      try {
        canvas.width = image.width;
        canvas.height = image.height;
      } catch (error) {
        releaseCanvas(canvas);
        exporting = false;
        els.download.textContent = T.download;
        setStatus(T.tooBig, true);
        render();
        return;
      }
      if (canvas.width !== image.width || canvas.height !== image.height) {
        releaseCanvas(canvas);
        exporting = false;
        els.download.textContent = T.download;
        setStatus(T.tooBig, true);
        render();
        return;
      }
      try {
        paint(canvas.getContext('2d'), image.width, image.height, image.el, state);
      } catch (error) {
        releaseCanvas(canvas);
        exporting = false;
        els.download.textContent = T.download;
        setStatus(T.tooBig, true);
        render();
        return;
      }
      const blob = await new Promise((resolve) => {
        if (plan.quality == null) canvas.toBlob(resolve, plan.mime);
        else canvas.toBlob(resolve, plan.mime, plan.quality);
      });
      releaseCanvas(canvas);
      exporting = false;
      els.download.textContent = T.download;
      if (!blob) {
        setStatus(T.exportFail, true);
        render();
        return;
      }
      const href = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = href;
      link.download = `${stemOf(image.name)}-watermark.${plan.ext}`;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(href), 4000);
      setStatus(fill(T.started, { name: link.download }));
      render();
    }

    function pointerRatio(event) {
      const rect = els.view.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      return {
        x: (event.clientX - rect.left) / rect.width,
        y: (event.clientY - rect.top) / rect.height
      };
    }

    function pointerOnText(event) {
      if (!hit || state.mode !== 'single' || els.view.hidden) return false;
      const rect = els.view.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      const x = (event.clientX - rect.left) / rect.width * els.view.width;
      const y = (event.clientY - rect.top) / rect.height * els.view.height;
      const dx = x - hit.cx;
      const dy = y - hit.cy;
      const rad = -hit.angle * Math.PI / 180;
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
      const pad = 14 * (els.view.width / rect.width);
      return Math.abs(lx) <= hit.tw / 2 + pad && Math.abs(ly) <= hit.th / 2 + pad;
    }

    els.pickEmpty.addEventListener('click', () => els.file.click());
    els.pickRail.addEventListener('click', () => els.file.click());
    els.file.addEventListener('change', () => {
      const files = [...els.file.files];
      els.file.value = '';
      takeFiles(files);
    });

    els.text.addEventListener('input', () => {
      state.text = els.text.value.replace(/\r?\n/g, '');
      schedule();
    });
    els.color.addEventListener('input', () => {
      state.color = els.color.value;
      schedule();
    });
    els.opacity.addEventListener('input', () => {
      state.opacity = Number(els.opacity.value) / 100;
      schedule();
    });
    els.font.addEventListener('input', () => {
      activePlacement().fontPct = Number(els.font.value) / 100;
      schedule();
    });
    els.angle.addEventListener('input', () => {
      activePlacement().angle = Number(els.angle.value);
      schedule();
    });
    els.wordGap.addEventListener('input', () => {
      state.tile.wordGap = Number(els.wordGap.value) / 100;
      schedule();
    });
    els.lineGap.addEventListener('input', () => {
      state.tile.lineGap = Number(els.lineGap.value) / 100;
      schedule();
    });

    for (const btn of modeButtons) {
      btn.addEventListener('click', () => {
        state.mode = btn.dataset.mode;
        drag = null;
        render();
      });
    }
    document.querySelector('[role="radiogroup"]').addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      state.mode = state.mode === 'single' ? 'tile' : 'single';
      drag = null;
      render();
      document.querySelector(`[data-mode="${state.mode}"]`).focus();
    });

    els.reset.addEventListener('click', () => {
      const next = createState();
      state = next;
      drag = null;
      setStatus('');
      render();
    });
    els.download.addEventListener('click', () => { exportImage(); });

    els.view.addEventListener('pointerdown', (event) => {
      if (state.mode !== 'single' || !pointerOnText(event)) return;
      const ratio = pointerRatio(event);
      if (!ratio) return;
      drag = { dx: state.single.x - ratio.x, dy: state.single.y - ratio.y };
      els.view.setPointerCapture(event.pointerId);
      els.view.style.cursor = 'grabbing';
      event.preventDefault();
    });
    els.view.addEventListener('pointermove', (event) => {
      if (!drag) {
        els.view.style.cursor = pointerOnText(event) ? 'grab' : 'default';
        return;
      }
      const ratio = pointerRatio(event);
      if (!ratio) return;
      state.single.x = ratio.x + drag.dx;
      state.single.y = ratio.y + drag.dy;
      schedule();
    });
    function endDrag() {
      drag = null;
      els.view.style.cursor = 'default';
    }
    els.view.addEventListener('pointerup', endDrag);
    els.view.addEventListener('pointercancel', endDrag);

    els.plate.addEventListener('dragenter', (event) => {
      event.preventDefault();
      els.plate.classList.add('hot');
    });
    els.plate.addEventListener('dragover', (event) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      els.plate.classList.add('hot');
    });
    els.plate.addEventListener('dragleave', (event) => {
      if (!els.plate.contains(event.relatedTarget)) els.plate.classList.remove('hot');
    });
    els.plate.addEventListener('drop', (event) => {
      event.preventDefault();
      event.stopPropagation();
      els.plate.classList.remove('hot');
      takeFiles(event.dataTransfer.files);
    });
    window.addEventListener('dragover', (event) => event.preventDefault());
    window.addEventListener('drop', (event) => {
      event.preventDefault();
      if (els.plate.contains(event.target)) return;
      if (event.dataTransfer?.files?.length) setStatus(T.dropOnTable);
    });

    window.addEventListener('resize', schedule);
    new ResizeObserver(schedule).observe(els.stage);
    function watchDpr() {
      const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      mq.addEventListener('change', () => {
        watchDpr();
        schedule();
      }, { once: true });
    }
    watchDpr();
    render();

function browserLocale() {
  const list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en'];
  for (const tag of list) {
    const value = String(tag).toLowerCase();
    if (/^zh-(tw|hk|mo|hant)\b/.test(value)) continue;
    if (value === 'zh' || /^zh-(cn|sg|hans|my)\b/.test(value) || value.startsWith('zh-hans')) return 'zh';
    if (/^fr\b/.test(value)) return 'fr';
    if (/^ja\b/.test(value)) return 'ja';
    if (/^ko\b/.test(value)) return 'ko';
    if (/^es\b/.test(value)) return 'es';
    if (/^en\b/.test(value)) return 'en';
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
