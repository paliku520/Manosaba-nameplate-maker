/* ============================================================
 * app.js — 纯静态名片合成器
 *
 * 渲染规则与主项目 src/nameplate.py 保持一致（数据解析自游戏 bundle）：
 *   底板 NamePlateBase   601 × 289
 *   基准字号             136
 *   文本左边界           −213（相对底板中心）
 *   文本垂直中心         +14 （相对底板中心，Unity 坐标系）
 *   姓氏首字 = 1.0em / 名字首字 = 0.8em / 其余字 = 0.6em
 *
 * 名字过长时只向右加宽画布（字号不变），与原版 Pillow 实现一致。
 * 所有渲染都在浏览器 Canvas 中完成，无任何后端请求。
 * ============================================================ */
(function () {
  'use strict';

  const i18n = window.MCE_I18N;

  // B站 Toy 适配层：普通浏览器下 env 恒为 web，行为与未接入前一致
  const toyBridge = window.NP_TOY_BRIDGE || null;
  const toyEnv = { ready: false, app: false, album: false, share: false };

  // 缓存脚本缺失 / 执行失败时，退回最原始的 FontFace url() 加载，
  // 保证页面即使完全没有缓存能力也能正常使用。
  const fontCache = window.NP_FONT_CACHE || {
    isAvailable: () => false,
    getInfo: () => null,
    getSummary: () => ({ count: 0, bytes: 0, total: 0, fallback: true, available: false }),
    clear: async () => ({ ok: false, error: 'font cache module unavailable' }),
    loadFace: async (def, spec) => {
      try {
        if (typeof FontFace === 'undefined') throw new Error('FontFace API unavailable');
        const face = new FontFace(def.family, 'url("' + def.file + '")', {
          style: 'normal', weight: '400', display: 'block',
        });
        await face.load();
        document.fonts.add(face);
        if (spec) {
          try { await document.fonts.load(spec); } catch (e) { /* 部分浏览器不支持 */ }
        }
        return {
          ok: true, fromCache: false, cached: false, fallback: true,
          bytes: 0, error: '', warn: '',
        };
      } catch (e) {
        return {
          ok: false, fromCache: false, cached: false, fallback: true,
          bytes: 0, error: (e && e.message) || String(e), warn: '',
        };
      }
    },
  };

  const t = (key, vars) => i18n.t(key, vars);

  const STORAGE_KEY = 'manosaba.nameplate.maker.v1';

  const CONFIG = {
    baseImage: 'assets/NamePlateBase.png',
    baseSize: { width: 601, height: 289 },
    fontSize: 136,
    marginLeft: -213,
    centerY: 14,
    rightPadding: 16,
    steps: { surname_head: 1.0, given_head: 0.8, rest: 0.6 },
    fonts: [
      {
        id: 'TsukushiMincho',
        label: 'TsukushiMincho',
        family: 'NP Tsukushi Mincho',
        file: 'assets/fonts/TsukushiMincho.otf',
      },
      {
        id: 'SourceHanSerifSC',
        label: 'SourceHanSerifSC',
        family: 'NP Source Han Serif SC',
        file: 'assets/fonts/SourceHanSerifSC.otf',
      },
    ],
    // 「自动」模式：只有中文用 SourceHanSerifSC，其余语言一律用 TsukushiMincho
    fontByLang: {
      zh_CN: 'SourceHanSerifSC',
    },
    defaultFont: 'TsukushiMincho',
  };

  const LEVELS = ['surname_head', 'given_head', 'rest'];

  // 游戏标题图：中文使用简体中文原图，其余语言统一使用日文原图
  const GAME_LOGOS = {
    zh_CN: 'assets/game_titles/TitleLogo@ZhHans.png',
    default: 'assets/game_titles/TitleLogo@Ja.png',
  };

  function gameLogoFor(lang) {
    return GAME_LOGOS[lang] || GAME_LOGOS.default;
  }

  // Pillow ImageFont.getmetrics() 的 (ascent, descent)。
  // Canvas 的 fontBoundingBox* 对个别字体（如 TsukushiMincho）与 FreeType
  // 的行高度量不一致，这里直接记录内置字体在三个字号下的度量，保证基线与原版一致。
  const FONT_METRICS = {
    TsukushiMincho: { 136: [120, 17], 109: [96, 14], 82: [73, 10] },
    SourceHanSerifSC: { 136: [157, 39], 109: [126, 32], 82: [95, 24] },
  };

  // 角色主题色（与主项目 webui/css/theme.css 的 html[data-accent] 一致）
  const PALETTE = [
    { id: '', color: '#FFFFFF' },
    { id: 'alisa', color: '#EA4D3E' },
    { id: 'anan', color: '#9D97F9' },
    { id: 'coco', color: '#F77449' },
    { id: 'ema', color: '#FF8FB4' },
    { id: 'hanna', color: '#A7CB1E' },
    { id: 'hiro', color: '#F84F5A' },
    { id: 'leia', color: '#FDB95B' },
    { id: 'margo', color: '#B87BF0' },
    { id: 'meruru', color: '#E2BFB8' },
    { id: 'miria', color: '#EFD28D' },
    { id: 'nanoka', color: '#84909A' },
    { id: 'noah', color: '#65E4EB' },
    { id: 'sherry', color: '#89B5FA' },
    { id: 'jailer', color: '#C5C9D4' },
    { id: 'warden', color: '#B3B1C5' },
    { id: 'yuki', color: '#C3D4ED' },
  ];

  const state = {
    ready: false,
    busy: false,
    dirty: false,
    theme: 'dark',
    surname: '',
    given: '',
    font: 'auto',
    headColor: '',
    fonts: [],
    baseImg: null,
    previewSize: null,
    lastRender: null,
    status: null,
  };

  const modal = {
    open: false,
    current: '#FFFFFF',
    previousFocus: null,
  };
  let modalHideTimer = 0;

  const infoModal = {
    open: false,
    previousFocus: null,
    tab: 'license',
  };
  let infoHideTimer = 0;

  const loadedFaces = new Set();
  const els = {};
  let langDrop = null;
  let fontDrop = null;

  // ═════════════ 小工具 ═════════════

  function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function colorLabel(id) {
    return id || t('np.color_default');
  }

  function rgbToHex(r, g, b) {
    return ('#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')).toUpperCase();
  }

  function hexToRgb(hex) {
    const s = String(hex || '').replace('#', '');
    return {
      r: parseInt(s.slice(0, 2), 16) || 0,
      g: parseInt(s.slice(2, 4), 16) || 0,
      b: parseInt(s.slice(4, 6), 16) || 0,
    };
  }

  /** #RGB / #RRGGBB / RRGGBB / rgb(r,g,b) / r,g,b → #RRGGBB；无效返回 null */
  function parseColor(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const m = raw.match(/^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})/i);
    const parts = m ? [m[1], m[2], m[3]]
      : (raw.indexOf(',') >= 0 ? raw.split(',').map((s) => s.trim()).slice(0, 3) : null);
    if (parts) {
      if (parts.length !== 3 || !parts.every((s) => /^\d{1,3}$/.test(s))) return null;
      const n = parts.map(Number);
      if (n.some((v) => v > 255)) return null;
      return rgbToHex(n[0], n[1], n[2]);
    }
    const s = raw.replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(s)) {
      return ('#' + s.split('').map((c) => c + c).join('')).toUpperCase();
    }
    if (/^[0-9a-fA-F]{6}$/.test(s)) {
      return ('#' + s).toUpperCase();
    }
    return null;
  }

  function hslToHex(h, s, l) {
    const sat = s / 100;
    const light = l / 100;
    const k = (n) => (n + h / 30) % 12;
    const a = sat * Math.min(light, 1 - light);
    const f = (n) => light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return ('#' + [f(0), f(8), f(4)]
      .map((v) => Math.round(255 * v).toString(16).padStart(2, '0')).join('')).toUpperCase();
  }

  function hexToHsl(hex) {
    const s = String(hex || '').replace('#', '');
    const r = parseInt(s.slice(0, 2), 16) / 255;
    const g = parseInt(s.slice(2, 4), 16) / 255;
    const b = parseInt(s.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    let h = 0;
    let sat = 0;
    if (d) {
      sat = d / (1 - Math.abs(2 * l - 1));
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return { h, s: sat * 100, l: l * 100 };
  }

  const NP_SAT = 70;
  const NP_HUE_STOPS = [0, 22, 45, 68, 100, 160, 190, 210, 232, 262, 290, 330];

  function planeColorAt(x, y) {
    const hue = Math.round(Math.min(1, Math.max(0, x)) * 360);
    const yy = Math.min(1, Math.max(0, y));
    const l = yy <= 0.5 ? 100 - yy * 100 : (1 - yy) * 100;
    return hslToHex(hue, NP_SAT, l);
  }

  function planeBackgroundCss() {
    const stops = NP_HUE_STOPS.map((h) =>
      'hsl(' + h + ', ' + NP_SAT + '%, 50%) ' + (h / 360 * 100).toFixed(2) + '%');
    stops.push('hsl(360, ' + NP_SAT + '%, 50%) 100%');
    const hue = 'linear-gradient(to right, ' + stops.join(', ') + ')';
    const light = 'linear-gradient(to bottom, #FFFFFF 0%, rgba(255,255,255,0) 50%, #000000 100%)';
    return light + ', ' + hue;
  }

  function safeName(text) {
    const raw = String(text || '').trim()
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
      .replace(/[. ]+$/g, '');
    if (!raw || raw === '.' || raw === '..') return 'nameplate';
    return raw.slice(0, 160);
  }

  function fontDef(id) {
    return CONFIG.fonts.find((f) => f.id === id) || CONFIG.fonts[0];
  }

  /** 某语言推荐使用的字体 id */
  function preferredFont(lang) {
    return CONFIG.fontByLang[lang] || CONFIG.defaultFont;
  }

  /**
   * 把 'auto' 解析成实际字体；目标字体没加载成功时依次回退到推荐字体、
   * 第一个可用字体。显式指定的字体只要可用就优先使用。
   */
  function effectiveFont(requested) {
    const wanted = requested == null ? state.font : requested;
    if (wanted !== 'auto' && state.fonts.indexOf(wanted) >= 0) return wanted;
    const recommended = preferredFont(i18n.lang);
    if (state.fonts.indexOf(recommended) >= 0) return recommended;
    return state.fonts[0] || recommended;
  }

  function fontSizeForLevel(level) {
    return Math.max(1, Math.round(CONFIG.fontSize * (CONFIG.steps[level] || 0.6)));
  }

  function fontSpec(def, size) {
    return size + 'px "' + def.family + '"';
  }

  function metricsFor(fontId, size) {
    const table = FONT_METRICS[fontId] || {};
    if (table[size]) return table[size];
    const base = table[136] || [Math.round(size * 0.88), Math.round(size * 0.12)];
    const k = size / 136;
    return [Math.round(base[0] * k), Math.round(base[1] * k)];
  }

  // ═════════════ 下拉控件（非原生 select）═════════════

  const dropdownRegistry = [];
  let dropdownSeq = 0;

  function closeAllDropdowns(except) {
    dropdownRegistry.forEach((dd) => {
      if (dd !== except) dd.close();
    });
  }

  /**
   * 轻量自定义下拉：按钮触发 + listbox 菜单，支持鼠标、方向键、Home/End、
   * Enter/Space 选择、Esc 关闭、Tab 关闭并继续移动焦点。
   */
  function createDropdown(config) {
    const opts = config || {};

    const root = document.createElement('div');
    root.className = 'dd' + (opts.className ? ' ' + opts.className : '');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'dd-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    const valueEl = document.createElement('span');
    valueEl.className = 'dd-value';

    const caret = document.createElement('span');
    caret.className = 'dd-caret';
    caret.setAttribute('aria-hidden', 'true');
    caret.innerHTML = '<svg viewBox="0 0 16 16" width="12" height="12">'
      + '<path d="M3.5 6l4.5 4.5L12.5 6" fill="none" stroke="currentColor" '
      + 'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    trigger.appendChild(valueEl);
    trigger.appendChild(caret);

    const menu = document.createElement('div');
    menu.className = 'dd-menu' + (opts.menuClass ? ' ' + opts.menuClass : '');
    menu.id = 'np-dd-menu-' + (++dropdownSeq);
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;
    trigger.setAttribute('aria-controls', menu.id);

    root.appendChild(trigger);
    root.appendChild(menu);

    let options = Array.isArray(opts.options) ? opts.options.slice() : [];
    let value = opts.value == null ? '' : String(opts.value);
    let placeholder = opts.placeholder == null ? '' : String(opts.placeholder);
    let disabled = !!opts.disabled;
    let open = false;
    let ariaBase = opts.ariaLabel ? String(opts.ariaLabel) : '';

    function selectedLabel() {
      const hit = options.find((opt) => String(opt.value) === value);
      return hit ? String(hit.label) : '';
    }

    function syncAria() {
      if (!ariaBase) {
        trigger.removeAttribute('aria-label');
        return;
      }
      const text = selectedLabel() || placeholder;
      trigger.setAttribute('aria-label', ariaBase + (text ? ': ' + text : ''));
    }

    function syncTrigger() {
      const label = selectedLabel();
      valueEl.textContent = label || placeholder;
      trigger.classList.toggle('is-placeholder', !label);
      syncAria();
    }

    function syncSelection() {
      menu.querySelectorAll('.dd-option').forEach((el) => {
        const selected = el.dataset.value === value;
        el.classList.toggle('selected', selected);
        el.setAttribute('aria-selected', String(selected));
      });
    }

    function optionElements() {
      return Array.from(menu.querySelectorAll('.dd-option'));
    }

    function renderOptions() {
      menu.innerHTML = '';
      options.forEach((opt) => {
        const item = document.createElement('div');
        item.className = 'dd-option';
        item.setAttribute('role', 'option');
        item.setAttribute('tabindex', '-1');
        item.setAttribute('aria-selected', 'false');
        item.dataset.value = String(opt.value);
        const label = document.createElement('span');
        label.className = 'dd-option-label';
        label.textContent = String(opt.label);
        const check = document.createElement('span');
        check.className = 'dd-check';
        check.setAttribute('aria-hidden', 'true');
        check.textContent = '\u2713';
        item.appendChild(label);
        item.appendChild(check);
        item.addEventListener('click', () => select(item.dataset.value));
        menu.appendChild(item);
      });
      syncSelection();
    }

    function focusOption(index) {
      const items = optionElements();
      if (!items.length) return;
      const i = Math.max(0, Math.min(items.length - 1, index));
      items.forEach((el, idx) => el.classList.toggle('active', idx === i));
      items[i].focus();
      try { items[i].scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
    }

    function focusSelected(direction) {
      const items = optionElements();
      if (!items.length) return;
      if (direction === 'last') {
        focusOption(items.length - 1);
        return;
      }
      let idx = items.findIndex((el) => el.dataset.value === value);
      if (idx < 0) idx = 0;
      focusOption(idx);
    }

    function openMenu(direction) {
      if (disabled || open || !options.length) return;
      closeAllDropdowns(api);
      open = true;
      menu.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      root.classList.add('open');
      setTimeout(() => {
        if (open) focusSelected(direction);
      }, 0);
    }

    function closeMenu(focusTrigger) {
      if (!open) return;
      open = false;
      menu.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      root.classList.remove('open');
      menu.querySelectorAll('.dd-option.active').forEach((el) => el.classList.remove('active'));
      if (focusTrigger) trigger.focus();
    }

    function select(next) {
      const nextValue = String(next);
      const changed = nextValue !== value;
      value = nextValue;
      syncTrigger();
      syncSelection();
      closeMenu(true);
      if (changed && typeof opts.onChange === 'function') opts.onChange(value);
    }

    function onTriggerKeydown(e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!open) {
          openMenu(e.key === 'ArrowUp' ? 'last' : 'selected');
        } else {
          const items = optionElements();
          const idx = items.indexOf(document.activeElement);
          focusOption(e.key === 'ArrowDown' ? idx + 1 : idx - 1);
        }
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (open) closeMenu(false);
        else openMenu('selected');
        return;
      }
      if (e.key === 'Escape' && open) {
        e.preventDefault();
        closeMenu(true);
      }
    }

    function onMenuKeydown(e) {
      const items = optionElements();
      const idx = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        focusOption(idx < 0 ? 0 : idx + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        focusOption(idx < 0 ? items.length - 1 : idx - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        focusOption(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        focusOption(items.length - 1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (idx >= 0) select(items[idx].dataset.value);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu(true);
      } else if (e.key === 'Tab') {
        closeMenu(true);
      }
    }

    function onDocPointerDown(e) {
      if (open && !root.contains(e.target)) closeMenu(false);
    }

    trigger.addEventListener('click', () => {
      if (open) closeMenu(false);
      else openMenu('selected');
    });
    trigger.addEventListener('keydown', onTriggerKeydown);
    menu.addEventListener('keydown', onMenuKeydown);
    document.addEventListener('pointerdown', onDocPointerDown);

    const api = {
      el: root,
      setOptions(nextOptions, nextPlaceholder) {
        options = Array.isArray(nextOptions) ? nextOptions.slice() : [];
        if (nextPlaceholder !== undefined) placeholder = String(nextPlaceholder);
        if (open) closeMenu(false);
        if (!options.length) {
          value = '';
        } else if (!options.some((opt) => String(opt.value) === value)) {
          value = String(options[0].value);
        }
        renderOptions();
        syncTrigger();
      },
      setValue(next, silent) {
        const nextValue = next == null ? '' : String(next);
        const changed = nextValue !== value;
        value = nextValue;
        syncTrigger();
        syncSelection();
        if (open) closeMenu(false);
        if (changed && !silent && typeof opts.onChange === 'function') opts.onChange(value);
      },
      setDisabled(next) {
        disabled = !!next;
        trigger.disabled = disabled;
        trigger.setAttribute('aria-disabled', String(disabled));
        if (disabled) closeMenu(false);
      },
      setAriaLabel(label) {
        ariaBase = String(label || '');
        if (ariaBase) menu.setAttribute('aria-label', ariaBase);
        else menu.removeAttribute('aria-label');
        syncAria();
      },
      close() { closeMenu(false); },
      isOpen() { return open; },
    };

    if (opts.ariaLabel) api.setAriaLabel(opts.ariaLabel);
    api.setOptions(options, placeholder);
    api.setDisabled(disabled);
    dropdownRegistry.push(api);
    return api;
  }

  // ═════════════ 渲染 ═════════════

  function buildSegments(surname, given) {
    const segs = [];
    const s = Array.from(String(surname || '').trim());
    if (s.length) {
      segs.push({ text: s[0], level: 'surname_head' });
      if (s.length > 1) segs.push({ text: s.slice(1).join(''), level: 'rest' });
    }
    const g = Array.from(String(given || '').trim());
    if (g.length) {
      segs.push({ text: g[0], level: 'given_head' });
      if (g.length > 1) segs.push({ text: g.slice(1).join(''), level: 'rest' });
    }
    return segs;
  }

  function measureTextWidth(ctx, segs, def) {
    let total = 0;
    for (const seg of segs) {
      ctx.font = fontSpec(def, fontSizeForLevel(seg.level));
      for (const ch of Array.from(seg.text)) {
        if (ch !== '\n') total += ctx.measureText(ch).width;
      }
    }
    return total;
  }

  function drawText(ctx, segs, def, headColor, textLeft, baseHeight) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    const metrics = LEVELS.map((level) => metricsFor(def.id, fontSizeForLevel(level)));
    const maxAscent = Math.max.apply(null, metrics.map((m) => m[0]));
    const maxDescent = Math.max.apply(null, metrics.map((m) => m[1]));
    // Unity 的 y 轴向上；Canvas 向下。行盒（最大字号）的垂直中心对齐 +14。
    // Pillow 会把起点/基线的小数部分交给 FreeType 处理；Canvas 在 .5 处会略低/略右，
    // 这里取整以复现原版落点（对 601×289 底板最多 0.5px，肉眼不可见）。
    const baseline = Math.floor(baseHeight / 2 - CONFIG.centerY + (maxAscent - maxDescent) / 2);

    let x = Math.round(textLeft);
    for (const seg of segs) {
      ctx.font = fontSpec(def, fontSizeForLevel(seg.level));
      ctx.fillStyle = (seg.level === 'surname_head' && headColor) ? headColor : '#FFFFFF';
      for (const ch of Array.from(seg.text)) {
        if (ch === '\n') continue;
        ctx.fillText(ch, x, baseline);
        x += ctx.measureText(ch).width;
      }
    }
  }

  /** 生成名片画布（同步）。params: {surname, given, font, headColor} */
  function renderCanvas(params) {
    if (!state.baseImg) throw new Error('Base plate is not loaded');
    const opts = params || {};
    const fontId = effectiveFont(opts.font);
    const def = CONFIG.fonts.find((f) => f.id === fontId);
    if (!def) throw new Error('Unknown font: ' + fontId);
    if (state.fonts.indexOf(def.id) < 0) throw new Error('Font is not available: ' + def.id);

    const surname = String(opts.surname || '').trim();
    const given = String(opts.given || '').trim();
    const headColor = opts.headColor ? (parseColor(opts.headColor) || '#FFFFFF') : '';
    const segs = buildSegments(surname, given);

    const measureCtx = document.createElement('canvas').getContext('2d');
    const textWidth = measureTextWidth(measureCtx, segs, def);

    const baseWidth = CONFIG.baseSize.width;
    const baseHeight = CONFIG.baseSize.height;
    const textLeft = baseWidth / 2 + CONFIG.marginLeft;
    const width = Math.max(baseWidth, Math.ceil(textLeft + textWidth + CONFIG.rightPadding));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = baseHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(state.baseImg, 0, 0);
    if (segs.length) drawText(ctx, segs, def, headColor, textLeft, baseHeight);

    return canvas;
  }

  // ═════════════ UI 状态 ═════════════

  function cacheElements() {
    els.langSlot = document.getElementById('np-lang-dd');
    els.themeBtn = document.getElementById('np-theme-btn');
    els.gameLogo = document.getElementById('np-game-logo');
    els.gameTitle = document.querySelector('.hero-game');
    els.surname = document.getElementById('np-surname');
    els.given = document.getElementById('np-given');
    els.fontSlot = document.getElementById('np-font-dd');
    els.fontTip = document.getElementById('np-font-tip');
    els.cacheInfo = document.getElementById('np-cache-info');
    els.cacheClear = document.getElementById('np-cache-clear');
    els.infoModal = document.getElementById('np-info-modal');
    els.infoTabs = document.getElementById('np-info-tabs');
    els.infoClose = document.getElementById('np-info-close');
    els.aboutLogo = document.getElementById('np-about-logo');
    els.licenseText = document.getElementById('np-license-text');
    els.licenseCopy = document.getElementById('np-license-copy');
    els.disclaimerBody = document.getElementById('np-disclaimer-body');
    els.disclaimerSource = document.querySelector('#np-panel-disclaimer .info-note');
    els.prefsReset = document.getElementById('np-prefs-reset');
    els.colorBtn = document.getElementById('np-color-btn');
    els.colorSwatch = document.getElementById('np-color-swatch');
    els.colorName = document.getElementById('np-color-name');
    els.status = document.getElementById('np-status');
    els.stageEmpty = document.getElementById('np-stage-empty');
    els.img = document.getElementById('np-img');
    els.generate = document.getElementById('np-btn-generate');
    els.copy = document.getElementById('np-btn-copy');
    els.save = document.getElementById('np-btn-save');
    els.share = document.getElementById('np-btn-share');
    els.helpToy = document.getElementById('np-help-toy');
    els.size = document.getElementById('np-size');
    els.dirtyHint = document.getElementById('np-dirty-hint');
    els.modal = document.getElementById('np-color-modal');
    els.colorPreview = document.getElementById('np-color-preview');
    els.colorHex = document.getElementById('np-color-hex');
    els.colorR = document.getElementById('np-color-r');
    els.colorG = document.getElementById('np-color-g');
    els.colorB = document.getElementById('np-color-b');
    els.palette = document.getElementById('np-color-palette');
    els.plane = document.getElementById('np-color-plane');
    els.cursor = document.getElementById('np-color-cursor');
    els.colorCancel = document.getElementById('np-color-cancel');
    els.colorOk = document.getElementById('np-color-ok');
    els.toast = document.getElementById('np-toast');
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        lang: i18n.lang,
        theme: state.theme,
        surname: state.surname,
        given: state.given,
        headColor: state.headColor,
      }));
    } catch (e) { /* file:// 下可能不可用，忽略 */ }
  }

  function setStatus(key, vars, tone) {
    state.status = key ? { key, vars: vars || {}, tone: tone || '' } : null;
    syncStatus();
  }

  function syncStatus() {
    if (!els.status) return;
    if (!state.status) {
      els.status.textContent = '';
      els.status.hidden = true;
      els.status.removeAttribute('data-tone');
      return;
    }
    els.status.hidden = false;
    els.status.textContent = t(state.status.key, state.status.vars);
    if (state.status.tone) els.status.setAttribute('data-tone', state.status.tone);
    else els.status.removeAttribute('data-tone');
  }

  function syncSizeText() {
    if (!els.size) return;
    els.size.textContent = state.previewSize
      ? t('np.size', { w: state.previewSize.w, h: state.previewSize.h })
      : '';
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 KB';
    if (bytes >= 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
    return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  /** 字体提示：只保留一行，显示当前实际使用的字体 */
  function syncFontHint() {
    if (!els.fontTip) return;
    const fontName = fontDef(effectiveFont()).label;
    els.fontTip.textContent = state.font === 'auto'
      ? t('np.font_hint', { font: fontName })
      : t('np.font_hint_manual', { font: fontName });
  }

  /** 缓存状态：不可用时明确说明兜底方式，并隐藏没有意义的清除按钮 */
  function syncCacheInfo() {
    if (!els.cacheInfo) return;
    const summary = fontCache.getSummary();
    let text;
    let showClear = false;

    if (!summary.available || !fontCache.isAvailable()) {
      text = t('np.cache_unavailable');
    } else if (summary.count) {
      text = t('np.cache_status', { size: formatBytes(summary.bytes) });
      showClear = true;
    } else if (summary.fallback) {
      text = t('np.cache_fallback');
    } else {
      text = t('np.cache_none');
    }

    els.cacheInfo.textContent = text;
    if (els.cacheClear) els.cacheClear.hidden = !showClear;
  }

  /** 设置页里的主题与语言选项，选中态跟随主界面状态 */
  function syncSettingsUI() {
    document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
      const active = btn.dataset.themeChoice === state.theme;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    document.querySelectorAll('[data-lang-choice]').forEach((btn) => {
      const active = btn.dataset.langChoice === i18n.lang;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  /** 复制文本：优先 Clipboard API，file:// 下退回 execCommand */
  async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (e) { /* 继续尝试兜底方案 */ }
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) {
      return false;
    }
  }

  async function copyLicenseText() {
    const text = els.licenseText ? els.licenseText.textContent : '';
    if (!text) return;
    const ok = await copyText(text);
    toast(ok ? t('np.info_license_copied') : t('np.copy_failed', { msg: 'clipboard' }),
      ok ? 'success' : 'error');
  }

  /** 恢复默认设置：清掉本地偏好，界面退回默认主题与检测到的语言 */
  function resetPrefs() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* 忽略 */ }

    state.surname = '';
    state.given = '';
    state.headColor = '';
    state.font = 'auto';
    if (els.surname) els.surname.value = '';
    if (els.given) els.given.value = '';
    buildFontSelect();
    syncColorButton();
    markDirty();

    setTheme('dark');
    setLanguage(i18n.detect());
    toast(t('np.settings_reset_done'), 'success');
  }

  function syncDirtyHint() {
    if (!els.dirtyHint) return;
    els.dirtyHint.hidden = !(state.lastRender && state.dirty);
  }

  function markDirty() {
    state.dirty = true;
    syncDirtyHint();
  }

  function syncColorButton() {
    const current = parseColor(state.headColor || '#FFFFFF') || '#FFFFFF';
    if (els.colorSwatch) els.colorSwatch.style.background = current;
    if (els.colorName) {
      const hit = PALETTE.find((c) => c.color.toUpperCase() === current.toUpperCase());
      els.colorName.textContent = hit ? colorLabel(hit.id) : current;
    }
  }

  function updateActions() {
    const fontsReady = state.fonts.length > 0;
    const canUse = state.ready && fontsReady && !state.busy;
    els.generate.disabled = !canUse;
    els.generate.textContent = state.busy ? t('np.rendering') : t('np.generate');
    els.copy.disabled = !canUse;
    els.save.disabled = !canUse;
    if (els.share) els.share.disabled = !canUse;
    if (fontDrop) fontDrop.setDisabled(state.busy || !fontsReady);
  }

  /**
   * 按运行环境调整出口按钮：
   *   B站 App 内 → 「保存到相册」+「分享图片」；保留复制按钮但通常不可用，失败有兜底提示。
   *   普通浏览器 → 与原来一致，只有下载 / 复制，分享按钮保持隐藏。
   */
  function syncToyUI() {
    if (els.save) {
      els.save.textContent = toyEnv.album ? t('np.save_album') : t('np.save');
    }
    if (els.share) els.share.hidden = !toyEnv.share;
    if (els.helpToy) els.helpToy.hidden = !toyEnv.app;
    updateActions();
  }

  /** 订阅 Toy 环境：注册时会立即拿到当前快照，SDK 晚到时再刷新一次 */
  function bindToyEnv() {
    if (!toyBridge || typeof toyBridge.onChange !== 'function') return;
    toyBridge.onChange((env) => {
      toyEnv.ready = !!env.ready;
      toyEnv.app = !!env.app;
      toyEnv.album = !!env.album;
      toyEnv.share = !!env.share;
      syncToyUI();
    });
  }

  function fontOptionLabel(id) {
    return id === 'auto' ? t('np.font_auto') : fontDef(id).label;
  }

  function buildFontSelect() {
    if (!fontDrop) return;
    if (!state.fonts.length) {
      fontDrop.setOptions([], state.ready ? t('np.fonts_empty') : t('np.font_loading'));
      fontDrop.setDisabled(true);
      return;
    }
    const ids = ['auto'].concat(state.fonts.filter((id) => id !== 'auto'));
    if (ids.indexOf(state.font) < 0) state.font = 'auto';
    fontDrop.setOptions(
      ids.map((id) => ({ value: id, label: fontOptionLabel(id) })),
      t('np.no_font')
    );
    fontDrop.setValue(state.font, true);
    fontDrop.setDisabled(state.busy);
    syncFontHint();
  }

  function buildDropdowns() {
    langDrop = createDropdown({
      options: [
        { value: 'zh_CN', label: '中文' },
        { value: 'ja_JP', label: '日本語' },
        { value: 'en_US', label: 'English' },
      ],
      value: i18n.lang,
      placeholder: i18n.lang,
      className: 'dd-lang',
      menuClass: 'dd-menu-right',
      ariaLabel: t('np.lang_label'),
      onChange: (value) => setLanguage(value),
    });
    els.langSlot.appendChild(langDrop.el);

    fontDrop = createDropdown({
      options: [],
      value: state.font,
      placeholder: t('np.font_loading'),
      className: 'dd-font',
      ariaLabel: t('np.font'),
      onChange: (value) => {
        state.font = value;
        savePrefs();
        markDirty();
      },
    });
    els.fontSlot.appendChild(fontDrop.el);
    buildFontSelect();
  }

  let toastTimer = 0;
  function toast(message, kind) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.className = 'toast';
    }, 2800);
  }

  function applyTranslations() {
    i18n.apply(document);
    document.title = t('np.page_title');
    document.documentElement.lang = i18n.htmlLang;
    if (els.img) els.img.alt = t('np.preview_alt');
  }

  /** 按当前语言切换游戏标题图；没有对应图片时回退为文字标题 */
  function syncGameTitle() {
    if (!els.gameLogo || !els.gameTitle) return;
    const src = gameLogoFor(i18n.lang);
    const alt = t('np.game_title');
    els.gameTitle.textContent = alt;
    els.gameLogo.alt = alt;

    // 关于页复用同一张标题图，跟随界面语言
    if (els.aboutLogo && src) els.aboutLogo.src = src;

    if (!src) {
      els.gameLogo.hidden = true;
      els.gameLogo.removeAttribute('src');
      els.gameTitle.hidden = false;
      return;
    }

    const showLogo = () => {
      els.gameLogo.hidden = false;
      els.gameTitle.hidden = true;
    };
    const showText = () => {
      els.gameLogo.hidden = true;
      els.gameTitle.hidden = false;
    };

    if (els.gameLogo.getAttribute('src') === src && els.gameLogo.complete) {
      if (els.gameLogo.naturalWidth > 0) showLogo();
      else showText();
      return;
    }

    els.gameLogo.onload = showLogo;
    els.gameLogo.onerror = showText;
    els.gameLogo.hidden = true;
    els.gameTitle.hidden = false;
    els.gameLogo.src = src;
  }

  function updateThemeButton() {
    if (!els.themeBtn) return;
    const isLight = state.theme === 'light';
    const label = t(isLight ? 'np.theme_dark' : 'np.theme_light');
    els.themeBtn.title = label;
    els.themeBtn.setAttribute('aria-label', label);
  }

  function setTheme(theme) {
    state.theme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = state.theme;
    updateThemeButton();
    syncSettingsUI();
    savePrefs();
  }

  function setLanguage(lang) {
    if (i18n.languages.indexOf(lang) < 0) return;
    const previousFont = effectiveFont();
    i18n.setLang(lang);
    if (langDrop) {
      langDrop.setValue(lang, true);
      langDrop.setAriaLabel(t('np.lang_label'));
    }
    if (fontDrop) fontDrop.setAriaLabel(t('np.font'));
    applyTranslations();
    syncToyUI();
    syncGameTitle();
    updateThemeButton();
    buildPalette();
    buildFontSelect();
    syncFontHint();
    if (effectiveFont() !== previousFont) markDirty();
    syncCacheInfo();
    syncColorButton();
    syncSettingsUI();
    paintDisclaimer();
    syncStatus();
    if (state.busy) els.size.textContent = t('np.rendering');
    else syncSizeText();
    updateActions();
    savePrefs();
  }

  // ═════════════ 颜色模态 ═════════════

  function buildPalette() {
    els.palette.innerHTML = '';
    PALETTE.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'np-color-item';
      btn.dataset.color = item.color;
      btn.dataset.id = item.id;
      btn.title = colorLabel(item.id);
      const swatch = document.createElement('span');
      swatch.className = 'np-swatch';
      swatch.style.background = item.color;
      btn.appendChild(swatch);
      els.palette.appendChild(btn);
    });
    updatePaletteSelection(modal.current);
  }

  function updatePaletteSelection(color) {
    const current = String(color || '').toUpperCase();
    els.palette.querySelectorAll('.np-color-item').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.color.toUpperCase() === current);
    });
  }

  function syncRgbInputs() {
    const c = hexToRgb(modal.current);
    els.colorR.value = String(c.r);
    els.colorG.value = String(c.g);
    els.colorB.value = String(c.b);
  }

  const clamp01 = (v) => Math.min(1, Math.max(0, v));

  function moveColorCursor(xy) {
    let x;
    let y;
    if (xy) {
      x = clamp01(xy.x);
      y = clamp01(xy.y);
    } else {
      const hsl = hexToHsl(modal.current);
      x = clamp01(hsl.h / 360);
      y = hsl.l >= 50 ? (100 - hsl.l) / 100 : 1 - hsl.l / 100;
    }
    els.cursor.style.left = (x * 100).toFixed(2) + '%';
    els.cursor.style.top = (y * 100).toFixed(2) + '%';
  }

  /** keep: '' = 全部回写；'hex' = 不回写 hex 输入框；'rgb' = 不回写 R/G/B 输入框 */
  function applyColor(color, keep, xy) {
    const next = String(color || '#FFFFFF').toUpperCase();
    modal.current = next;
    els.colorPreview.style.background = next;
    if (keep !== 'hex') els.colorHex.value = next;
    if (keep !== 'rgb') syncRgbInputs();
    updatePaletteSelection(next);
    moveColorCursor(xy);
  }

  function openColorModal() {
    if (modal.open) return;
    modal.open = true;
    clearTimeout(modalHideTimer);
    modal.previousFocus = document.activeElement;
    const start = parseColor(state.headColor || '#FFFFFF') || '#FFFFFF';
    els.plane.style.backgroundImage = planeBackgroundCss();
    applyColor(start, '');
    els.modal.hidden = false;
    void els.modal.offsetWidth;   // 先应用 opacity:0，再切到 open 触发过渡
    els.modal.classList.add('open');
    document.body.classList.add('modal-open');
    document.addEventListener('keydown', onModalKeydown);
    setTimeout(() => els.colorHex.focus(), 30);
  }

  function closeColorModal(commit) {
    if (!modal.open) return;
    if (commit) {
      state.headColor = modal.current.toUpperCase() === '#FFFFFF' ? '' : modal.current;
      syncColorButton();
      savePrefs();
      markDirty();
    }
    modal.open = false;
    els.modal.classList.remove('open');
    document.removeEventListener('keydown', onModalKeydown);
    if (modal.previousFocus && typeof modal.previousFocus.focus === 'function') {
      modal.previousFocus.focus();
    }
    clearTimeout(modalHideTimer);
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    modalHideTimer = setTimeout(() => {
      if (modal.open) return;
      els.modal.hidden = true;
      if (!infoModal.open) document.body.classList.remove('modal-open');
    }, reduced ? 0 : 240);
  }

  function onModalKeydown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeColorModal(false);
      return;
    }
    if (e.key !== 'Tab') return;
    const nodes = els.modal.querySelectorAll(
      'button, input, select, a[href], [tabindex]:not([tabindex="-1"])'
    );
    const focusable = Array.from(nodes).filter((el) => !el.disabled && el.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function bindColorModal() {
    els.colorBtn.addEventListener('click', openColorModal);
    els.colorCancel.addEventListener('click', () => closeColorModal(false));
    els.colorOk.addEventListener('click', () => closeColorModal(true));

    els.palette.addEventListener('click', (e) => {
      const item = e.target.closest('.np-color-item');
      if (item) applyColor(item.dataset.color, '');
    });

    const pick = (e) => {
      const rect = els.plane.getBoundingClientRect();
      const w = els.plane.clientWidth;
      const h = els.plane.clientHeight;
      if (!w || !h) return;
      const x = (e.clientX - rect.left - els.plane.clientLeft) / w;
      const y = (e.clientY - rect.top - els.plane.clientTop) / h;
      applyColor(planeColorAt(x, y), '', { x, y });
    };

    els.plane.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { els.plane.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      pick(e);
    });
    els.plane.addEventListener('pointermove', (e) => {
      let captured = false;
      try { captured = els.plane.hasPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (captured) pick(e);
    });

    els.colorHex.addEventListener('input', () => {
      const value = parseColor(els.colorHex.value);
      if (value) applyColor(value, 'hex');
    });

    const onRgbInput = () => {
      const parts = [els.colorR.value, els.colorG.value, els.colorB.value].map((s) => s.trim());
      if (!parts.every((s) => /^\d{1,3}$/.test(s))) return;
      const n = parts.map(Number);
      if (n.some((v) => v > 255)) return;
      applyColor(rgbToHex(n[0], n[1], n[2]), 'rgb');
    };
    [els.colorR, els.colorG, els.colorB].forEach((input) => {
      input.addEventListener('input', onRgbInput);
      input.addEventListener('blur', syncRgbInputs);
    });
  }

  // ═════════════ 统一信息模态（标签页） ═════════════

  function setInfoTab(tab) {
    const tabs = Array.from(els.infoTabs.querySelectorAll('.info-tab'));
    const panels = Array.from(els.infoModal.querySelectorAll('.info-panel'));
    if (!tabs.length) return;
    const valid = tabs.some((btn) => btn.dataset.tab === tab) ? tab : tabs[0].dataset.tab;
    infoModal.tab = valid;
    tabs.forEach((btn) => {
      const active = btn.dataset.tab === valid;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      btn.tabIndex = active ? 0 : -1;
    });
    panels.forEach((panel) => { panel.hidden = panel.dataset.panel !== valid; });
    if (valid === 'disclaimer') loadDisclaimer();
  }

  function openInfoModal(tab) {
    if (infoModal.open || modal.open) return;
    infoModal.open = true;
    infoModal.previousFocus = document.activeElement;
    clearTimeout(infoHideTimer);
    setInfoTab(tab || 'license');
    els.infoModal.hidden = false;
    void els.infoModal.offsetWidth;
    els.infoModal.classList.add('open');
    document.body.classList.add('modal-open');
    document.addEventListener('keydown', onInfoKeydown);
    // 焦点落在对话框本体上，避免刚打开就把焦点环套在激活的标签上
    const dialog = els.infoModal.querySelector('.info-modal');
    if (dialog && typeof dialog.focus === 'function') dialog.focus();
  }

  function closeInfoModal() {
    if (!infoModal.open) return;
    infoModal.open = false;
    els.infoModal.classList.remove('open');
    document.removeEventListener('keydown', onInfoKeydown);
    if (infoModal.previousFocus && typeof infoModal.previousFocus.focus === 'function') {
      infoModal.previousFocus.focus();
    }
    clearTimeout(infoHideTimer);
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    infoHideTimer = setTimeout(() => {
      if (infoModal.open) return;
      els.infoModal.hidden = true;
      if (!modal.open) document.body.classList.remove('modal-open');
    }, reduced ? 0 : 240);
  }

  function onInfoKeydown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeInfoModal();
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const tabs = Array.from(els.infoTabs.querySelectorAll('.info-tab'));
      const idx = tabs.findIndex((btn) => btn === document.activeElement);
      if (idx < 0) return;
      e.preventDefault();
      const next = tabs[(idx + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      setInfoTab(next.dataset.tab);
      next.focus();
      return;
    }
    if (e.key !== 'Tab') return;
    const nodes = els.infoModal.querySelectorAll(
      'button:not([tabindex="-1"]), a[href], [tabindex]:not([tabindex="-1"])'
    );
    const focusable = Array.from(nodes).filter((el) => !el.disabled && el.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function bindInfoModal() {
    document.querySelectorAll('[data-info-tab]').forEach((btn) => {
      btn.addEventListener('click', () => openInfoModal(btn.dataset.infoTab));
    });
    els.infoClose.addEventListener('click', closeInfoModal);
    els.infoModal.addEventListener('click', (e) => {
      if (e.target === els.infoModal) closeInfoModal();
    });
    els.infoTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.info-tab');
      if (tab) setInfoTab(tab.dataset.tab);
    });
  }

  // ═════════════ 免责声明（渲染 DISCLAIMER.md） ═════════════

  const DISCLAIMER_SECTION = {
    zh_CN: '简体中文',
    ja_JP: '日本語',
    en_US: 'English',
  };

  let disclaimerPromise = null;
  let disclaimerText = '';
  let disclaimerFailed = false;

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[ch]));
  }

  /** 行内语法：`code`、**加粗**、*斜体*、[文字](链接) */
  function inlineMarkdown(text) {
    const codes = [];
    let out = escapeHtml(text).replace(/`([^`]+)`/g, (match, code) => {
      codes.push(code);
      return '\u0000' + (codes.length - 1) + '\u0000';
    });
    out = out
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return out.replace(/\u0000(\d+)\u0000/g, (match, index) => '<code>' + codes[Number(index)] + '</code>');
  }

  /** 只覆盖 DISCLAIMER.md 用到的语法：标题 / 段落 / 列表 / 引用 / 分隔线 / 行内标记 */
  function renderMarkdown(source) {
    const lines = String(source).replace(/\r\n?/g, '\n').split('\n');
    const html = [];
    let para = [];
    let list = null;
    let quote = [];

    const flushPara = () => {
      if (para.length) { html.push('<p>' + inlineMarkdown(para.join(' ')) + '</p>'); para = []; }
    };
    const flushList = () => {
      if (list) {
        html.push('<ul>' + list.map((item) => '<li>' + inlineMarkdown(item) + '</li>').join('') + '</ul>');
        list = null;
      }
    };
    const flushQuote = () => {
      if (quote.length) {
        html.push('<blockquote><p>' + inlineMarkdown(quote.join(' ')) + '</p></blockquote>');
        quote = [];
      }
    };
    const flushAll = () => { flushPara(); flushList(); flushQuote(); };

    lines.forEach((raw) => {
      const line = raw.trim();
      if (!line) { flushAll(); return; }
      if (/^-{3,}$/.test(line) || /^\*{3,}$/.test(line)) { flushAll(); html.push('<hr>'); return; }

      const heading = line.match(/^(#{1,4})\s+(.*)$/);
      if (heading) {
        flushAll();
        const level = heading[1].length;
        html.push('<h' + level + '>' + inlineMarkdown(heading[2]) + '</h' + level + '>');
        return;
      }

      const bullet = line.match(/^[-*]\s+(.*)$/);
      if (bullet) { flushPara(); flushQuote(); (list = list || []).push(bullet[1]); return; }

      const quoted = line.match(/^>\s?(.*)$/);
      if (quoted) { flushPara(); flushList(); quote.push(quoted[1]); return; }

      flushList();
      flushQuote();
      para.push(line);
    });

    flushAll();
    return html.join('\n');
  }

  /** 按 "## 语言" 切分，取出当前界面语言的章节正文（标题本身不重复渲染） */
  function disclaimerSection(source, lang) {
    const label = DISCLAIMER_SECTION[lang];
    const sections = {};
    let current = null;

    String(source).replace(/\r\n?/g, '\n').split('\n').forEach((line) => {
      const head = line.match(/^##\s+(.+?)\s*$/);
      if (head) { current = head[1]; sections[current] = []; return; }
      if (current) sections[current].push(line);
    });

    if (label && sections[label]) return sections[label].join('\n');
    if (sections['简体中文']) return sections['简体中文'].join('\n');
    return String(source);
  }

  function paintDisclaimer() {
    if (!els.disclaimerBody) return;
    if (els.disclaimerSource) els.disclaimerSource.hidden = disclaimerFailed;
    if (disclaimerText) {
      els.disclaimerBody.innerHTML = renderMarkdown(disclaimerSection(disclaimerText, i18n.lang));
      return;
    }
    if (disclaimerFailed) {
      // file:// 下读不到文件时，用界面里已有的三句要点顶上，再说明如何看全文
      els.disclaimerBody.innerHTML = [
        t('np.footer_note'),
        t('np.info_license_note'),
        t('np.disclaimer'),
      ].map((text) => '<p>' + escapeHtml(text) + '</p>').join('')
        + '<p class="md-loading">' + escapeHtml(t('np.disclaimer_fallback')) + '</p>';
    }
  }

  /** 懒加载：只在第一次打开「免责声明」标签时读取文件 */
  function loadDisclaimer() {
    if (disclaimerPromise) {
      paintDisclaimer();
      return disclaimerPromise;
    }
    disclaimerPromise = fetch('DISCLAIMER.md', { cache: 'no-cache' })
      .then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then((text) => {
        disclaimerText = text;
        disclaimerFailed = false;
      })
      .catch(() => {
        // file:// 直开时浏览器不允许读取本地 md，退回一句说明 + 打开文件的链接
        disclaimerText = '';
        disclaimerFailed = true;
      })
      .then(() => { paintDisclaimer(); });
    return disclaimerPromise;
  }

  // ═════════════ 生成 / 保存 ═════════════

  async function generate() {
    if (!state.ready || state.busy) return;
    state.busy = true;
    updateActions();
    els.size.textContent = t('np.rendering');
    await delay(16);

    try {
      const canvas = renderCanvas({
        surname: state.surname,
        given: state.given,
        font: state.font,
        headColor: state.headColor,
      });
      state.previewSize = { w: canvas.width, h: canvas.height };
      state.lastRender = {
        canvas,
        surname: String(state.surname || '').trim(),
        given: String(state.given || '').trim(),
        width: canvas.width,
        height: canvas.height,
      };
      els.img.src = canvas.toDataURL('image/png');
      els.img.hidden = false;
      els.stageEmpty.hidden = true;
      state.dirty = false;
      syncDirtyHint();
      syncSizeText();
    } catch (e) {
      console.error('[nameplate] render failed', e);
      state.previewSize = null;
      syncSizeText();
      toast(t('np.render_failed', { msg: (e && e.message) || String(e) }), 'error');
    } finally {
      state.busy = false;
      updateActions();
    }
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('toBlob returned null'));
      }, 'image/png');
    });
  }

  /** Toy SDK 的错误文案统一带 [ToySDK] 前缀，提示里去掉以保持简洁 */
  function toyErrorText(e) {
    if (!e) return 'unknown error';
    return String(e.message || e.msg || e.type || e).replace(/^\[ToySDK\]\s*/, '');
  }

  /** B站 App 内：写入系统相册（base64 由 SDK 交给客户端保存） */
  async function saveToAlbum() {
    try {
      await toyBridge.saveToAlbum(state.lastRender.canvas, t('np.album_hint'));
      toast(t('np.saved_album'), 'success');
    } catch (e) {
      console.warn('[nameplate] saveImageToAlbum failed', e);
      toast(t('np.album_failed', { msg: toyErrorText(e) }), 'error');
    }
  }

  async function savePng() {
    if (!state.lastRender) {
      toast(t('np.nothing_to_save'), 'warning');
      return;
    }
    if (toyEnv.album && toyBridge) {
      await saveToAlbum();
      return;
    }
    try {
      const blob = await canvasToBlob(state.lastRender.canvas);
      const name = safeName(state.lastRender.surname + state.lastRender.given) + '.png';
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast(t('np.saved') + ' · ' + name, 'success');
    } catch (e) {
      toast(t('np.save_failed', { msg: (e && e.message) || String(e) }), 'error');
    }
  }

  /** B站 App 内：分享图片本身（拉起原生分享面板） */
  async function sharePng() {
    if (!state.lastRender) {
      toast(t('np.nothing_to_save'), 'warning');
      return;
    }
    if (!toyBridge || !toyEnv.share) return;
    if (els.share) els.share.disabled = true;
    try {
      await toyBridge.sharePicture(state.lastRender.canvas);
    } catch (e) {
      console.warn('[nameplate] sharePicture failed', e);
      toast(t('np.share_failed', { msg: toyErrorText(e) }), 'error');
    } finally {
      updateActions();
    }
  }

  function legacyCopyPreviewImage() {
    if (!els.img || els.img.hidden) return false;
    const selection = window.getSelection();
    if (!selection) return false;
    const range = document.createRange();
    range.selectNode(els.img);
    selection.removeAllRanges();
    selection.addRange(range);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    selection.removeAllRanges();
    return ok;
  }

  async function copyPng() {
    if (!state.lastRender) {
      toast(t('np.nothing_to_save'), 'warning');
      return;
    }

    const canvas = state.lastRender.canvas;
    // App 内导向「保存到相册」，网页版导向「保存 PNG」
    const unsupported = toyEnv.album ? t('np.copy_unsupported_album') : t('np.copy_unsupported');
    const fallback = (message, kind) => {
      if (legacyCopyPreviewImage()) {
        toast(t('np.copied'), 'success');
      } else {
        toast(message || unsupported, kind || 'warning');
      }
    };

    if (!navigator.clipboard || typeof navigator.clipboard.write !== 'function'
        || typeof ClipboardItem === 'undefined') {
      fallback(unsupported, 'warning');
      return;
    }

    let item = null;
    try {
      item = new ClipboardItem({ 'image/png': canvasToBlob(canvas) });
    } catch (e) {
      fallback(t('np.copy_failed', { msg: (e && e.message) || String(e) }), 'error');
      return;
    }

    try {
      await navigator.clipboard.write([item]);
      toast(t('np.copied'), 'success');
    } catch (e) {
      fallback(t('np.copy_failed', { msg: (e && e.message) || String(e) }), 'error');
    }
  }

  // ═════════════ 资源加载 ═════════════

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(src));
      img.src = src;
    });
  }

  async function loadFont(def) {
    if (loadedFaces.has(def.id)) return true;
    const result = await fontCache.loadFace(def, fontSpec(def, CONFIG.fontSize));
    if (!result.ok) {
      console.warn('[nameplate] font load failed:', def.id, result.error);
      return false;
    }
    if (result.warn) console.warn('[nameplate]', result.warn);
    loadedFaces.add(def.id);
    return true;
  }

  async function bootstrap() {
    setStatus('np.loading_assets');

    const results = await Promise.all(CONFIG.fonts.map(async (def) => ({
      id: def.id,
      ok: await loadFont(def),
    })));
    state.fonts = results.filter((r) => r.ok).map((r) => r.id);

    let baseError = null;
    try {
      state.baseImg = await loadImage(CONFIG.baseImage);
    } catch (e) {
      baseError = e;
    }

    state.ready = !!state.baseImg && state.fonts.length > 0;
    buildFontSelect();
    syncFontHint();
    syncCacheInfo();

    if (baseError) {
      setStatus('np.base_failed', { msg: baseError.message }, 'error');
    } else if (!state.fonts.length) {
      setStatus('np.fonts_failed', null, 'error');
    } else {
      setStatus(null);
    }
    updateActions();
  }

  // ═════════════ 初始化 ═════════════

  function restorePrefs() {
    const prefs = loadPrefs();
    // 字体不做持久化：清掉旧版本留下的 font 字段，每次打开都从 auto 开始
    if (Object.prototype.hasOwnProperty.call(prefs, 'font')) {
      delete prefs.font;
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch (e) { /* 忽略 */ }
    }
    if (typeof prefs.surname === 'string') state.surname = prefs.surname.slice(0, 16);
    if (typeof prefs.given === 'string') state.given = prefs.given.slice(0, 16);
    if (typeof prefs.headColor === 'string') {
      state.headColor = parseColor(prefs.headColor) || '';
    }
    els.surname.value = state.surname;
    els.given.value = state.given;
  }

  function bindEvents() {
    els.themeBtn.addEventListener('click', () => {
      setTheme(state.theme === 'light' ? 'dark' : 'light');
    });

    const onTextInput = (input, key) => {
      input.addEventListener('input', () => {
        state[key] = input.value;
        savePrefs();
        markDirty();
      });
    };
    onTextInput(els.surname, 'surname');
    onTextInput(els.given, 'given');

    if (els.cacheClear) {
      els.cacheClear.addEventListener('click', async () => {
        const result = await fontCache.clear();
        syncCacheInfo();
        toast(result.ok ? t('np.cache_cleared')
          : t('np.cache_clear_failed', { msg: result.error }),
        result.ok ? 'success' : 'error');
      });
    }

    els.generate.addEventListener('click', generate);
    els.copy.addEventListener('click', copyPng);
    els.save.addEventListener('click', savePng);
    if (els.share) els.share.addEventListener('click', sharePng);

    document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
      btn.addEventListener('click', () => setTheme(btn.dataset.themeChoice));
    });
    document.querySelectorAll('[data-lang-choice]').forEach((btn) => {
      btn.addEventListener('click', () => setLanguage(btn.dataset.langChoice));
    });
    if (els.licenseCopy) els.licenseCopy.addEventListener('click', copyLicenseText);
    if (els.prefsReset) els.prefsReset.addEventListener('click', resetPrefs);

    document.querySelector('.np-form').addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        generate();
      }
    });
  }

  function init() {
    cacheElements();

    const prefs = loadPrefs();
    state.theme = prefs.theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = state.theme;
    const lang = i18n.languages.indexOf(prefs.lang) >= 0 ? prefs.lang : i18n.detect();
    i18n.setLang(lang);

    restorePrefs();
    applyTranslations();
    bindToyEnv();
    syncGameTitle();
    updateThemeButton();
    buildPalette();
    buildDropdowns();
    syncColorButton();
    syncFontHint();
    syncCacheInfo();
    syncSettingsUI();
    updateActions();
    bindEvents();
    bindColorModal();
    bindInfoModal();

    bootstrap().catch((e) => {
      console.error('[nameplate] bootstrap failed', e);
      setStatus('np.fonts_failed', null, 'error');
    });
  }

  // 供嵌入 / 自动化测试使用的轻量 API
  window.NameplateMaker = Object.freeze({
    version: '1.1.1',
    ready: () => state.ready,
    render: (params) => renderCanvas(params || {}),
    generate,
    copy: copyPng,
    save: savePng,
    getCanvas: () => (state.lastRender ? state.lastRender.canvas : null),
    /** 当前字体选择：selected 可能是 'auto'，effective 是实际使用的字体 id */
    getFont: () => ({ selected: state.font, effective: effectiveFont() }),
    getFontCacheInfo: () => fontCache.getSummary(),
    /** 运行环境：B站 App 内 app/album/share 为 true，普通浏览器均为 false */
    getEnv: () => ({ app: toyEnv.app, album: toyEnv.album, share: toyEnv.share }),
    clearFontCache: async () => {
      const result = await fontCache.clear();
      syncCacheInfo();
      return result;
    },
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
