/* ============================================================
 * font-cache.js — 字体本地缓存
 *
 * 字体文件体积很大（TsukushiMincho 约 12 MB，SourceHanSerifSC 约 24 MB），
 * 直接以 base64 写进 localStorage 会瞬间超出 5~10 MB 的配额，因此拆成两层：
 *
 *   localStorage  → 只存轻量元数据（哪个字体已缓存、字节数、时间、状态）
 *   Cache Storage → 存字体响应本体（专为二进制设计，配额远大于 localStorage）
 *
 * 在 file:// 或不支持 Cache Storage / fetch 的环境下，自动降级为原来的
 * FontFace url() 加载方式，由浏览器自身的 HTTP 缓存负责，功能不受影响。
 * ============================================================ */
(function () {
  'use strict';

  const META_KEY = 'manosaba.nameplate.fontcache.v1';
  const CACHE_NAME = 'manosaba-fonts-v1';

  function readMeta() {
    try {
      const raw = localStorage.getItem(META_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object' && parsed.fonts
          && typeof parsed.fonts === 'object') return parsed;
    } catch (e) { /* 忽略损坏数据 */ }
    return { version: 1, fonts: {} };
  }

  function writeMeta(meta) {
    try {
      localStorage.setItem(META_KEY, JSON.stringify(meta));
    } catch (e) { /* 隐私模式 / 配额不足时静默降级 */ }
  }

  function cacheable() {
    return location.protocol !== 'file:'
      && typeof fetch === 'function'
      && typeof caches !== 'undefined';
  }

  function cacheKey(file) {
    try { return new URL(file, location.href).href; }
    catch (e) { return file; }
  }

  function writeEntry(def, result) {
    const meta = readMeta();
    const previous = meta.fonts[def.id] || {};
    meta.fonts[def.id] = {
      url: def.file,
      status: result.ok ? 'ready' : 'failed',
      cached: !!result.cached,
      bytes: result.bytes || 0,
      // 命中缓存时保留最初的缓存时间，避免每次刷新都被重置
      cachedAt: result.fromCache ? (previous.cachedAt || Date.now())
        : (result.cached ? Date.now() : 0),
      checkedAt: Date.now(),
      fallback: !!result.fallback,
      error: result.error ? String(result.error).slice(0, 200) : '',
    };
    writeMeta(meta);
  }

  /**
   * 加载一个 FontFace：优先读 Cache Storage，未命中则下载并写入缓存。
   * 缓存链路任何一步失败（API 不可用 / 网络失败 / 配额不足）都会回退到
   * 原始的 FontFace url() 方式，保证字体仍能加载、页面仍能出图。
   * @param {{id:string, family:string, file:string}} def
   * @param {string} spec document.fonts.load() 用的字体描述，例如 '136px "NP Tsukushi Mincho"'
   * @returns {Promise<{ok:boolean, fromCache:boolean, cached:boolean, fallback:boolean,
   *                    bytes:number, error:string, warn:string}>}
   */
  async function loadFace(def, spec) {
    const result = {
      ok: false, fromCache: false, cached: false, fallback: false,
      bytes: 0, error: '', warn: '',
    };

    try {
      if (typeof FontFace === 'undefined') throw new Error('FontFace API unavailable');

      let source = null;
      if (cacheable()) {
        try {
          const key = cacheKey(def.file);
          const cache = await caches.open(CACHE_NAME);
          let response = null;
          try { response = await cache.match(key); } catch (e) { response = null; }

          if (response && response.ok) {
            result.fromCache = true;
            result.cached = true;
            const copy = response.clone();
            const buffer = await copy.arrayBuffer();
            result.bytes = buffer.byteLength;
            source = buffer;
          } else {
            response = await fetch(key, { cache: 'default' });
            if (!response.ok) throw new Error('HTTP ' + response.status);
            const copy = response.clone();
            const buffer = await response.arrayBuffer();
            result.bytes = buffer.byteLength;
            source = buffer;
            try {
              await cache.put(key, copy);
              result.cached = true;
            } catch (e) {
              // 配额不足等：不影响本次渲染，下次仍会重新下载
              result.warn = 'cache write failed: ' + ((e && e.message) || e);
            }
          }
        } catch (e) {
          result.warn = 'cache path failed: ' + ((e && e.message) || e);
        }
      }

      if (!source) {
        // 兜底：file://、缓存 API 不可用、缓存与网络都失败时回到原始加载方式
        source = 'url("' + def.file + '")';
        result.fallback = true;
        result.bytes = 0;
      }

      const face = new FontFace(def.family, source, {
        style: 'normal',
        weight: '400',
        display: 'block',
      });
      await face.load();
      document.fonts.add(face);
      if (spec) {
        try { await document.fonts.load(spec); } catch (e) { /* 部分浏览器不支持 */ }
      }
      result.ok = true;
    } catch (e) {
      result.error = (e && e.message) || String(e);
    }

    writeEntry(def, result);
    return result;
  }

  function getInfo(id) {
    const meta = readMeta();
    return meta.fonts[id] || null;
  }

  function getSummary() {
    const meta = readMeta();
    const entries = Object.keys(meta.fonts).map((key) => meta.fonts[key]);
    const cached = entries.filter((entry) => entry && entry.cached);
    return {
      count: cached.length,
      bytes: cached.reduce((sum, entry) => sum + (entry.bytes || 0), 0),
      total: entries.length,
      fallback: entries.some((entry) => entry && (entry.fallback || entry.error)),
      available: cacheable(),
    };
  }

  /** 删除字体缓存本体与 localStorage 元数据；当前页面已加载的字体不受影响 */
  async function clear() {
    if (!cacheable()) {
      return { ok: false, error: 'font cache unavailable in this environment' };
    }
    let error = '';
    if (typeof caches !== 'undefined') {
      try { await caches.delete(CACHE_NAME); }
      catch (e) { error = (e && e.message) || String(e); }
    }
    try { localStorage.removeItem(META_KEY); }
    catch (e) { error = error || ((e && e.message) || String(e)); }
    return { ok: !error, error };
  }

  window.NP_FONT_CACHE = Object.freeze({
    META_KEY,
    CACHE_NAME,
    isAvailable: cacheable,
    loadFace,
    getInfo,
    getSummary,
    clear,
  });
})();
