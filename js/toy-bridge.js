/* ============================================================
 * toy-bridge.js — B站 Toy SDK 适配层
 *
 * 作用：
 *   1. 等待 window.toy（SDK 由 index.html 异步引入）可用；
 *   2. 读取容器 safeArea，写入 --np-safe-* 变量给 CSS 留白；
 *   3. 提供「保存到相册」「分享图片」两个 App 内能力。
 *
 * 非 Toy 环境（Cloudflare Pages / GitHub Pages / file:// 直开）：
 *   SDK 加载失败或 isSupport 全部为 false 时，本模块静默降级，
 *   app/album/share 均为 false，页面行为与未接入前完全一致。
 * ============================================================ */
(function () {
  'use strict';

  const SDK_ID = 'np-toy-sdk';
  const SDK_TIMEOUT = 3000;
  const ZERO_AREA = { top: 0, right: 0, bottom: 0, left: 0 };

  const root = document.documentElement;

  const state = {
    ready: false,
    app: false,
    album: false,
    share: false,
    safeArea: ZERO_AREA,
    deviceType: '',
    orientation: '',
  };

  const listeners = new Set();
  let bootPromise = null;
  let containerWatched = false;
  let resizeTimer = 0;

  function getToy() {
    const toy = window.toy;
    return toy && typeof toy === 'object' ? toy : null;
  }

  function snapshot() {
    return {
      ready: state.ready,
      app: state.app,
      album: state.album,
      share: state.share,
      safeArea: state.safeArea,
    };
  }

  /** 订阅环境变化；注册时立刻回调一次当前快照 */
  function onChange(listener) {
    if (typeof listener !== 'function') return function () {};
    listeners.add(listener);
    try {
      listener(snapshot());
    } catch (e) {
      console.warn('[nameplate] toy listener failed', e);
    }
    return function () { listeners.delete(listener); };
  }

  function emit() {
    const snap = snapshot();
    listeners.forEach((listener) => {
      try {
        listener(snap);
      } catch (e) {
        console.warn('[nameplate] toy listener failed', e);
      }
    });
  }

  function toPx(value) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  }

  /** safeArea 单位就是 CSS px，直接写进变量，不需要再除 devicePixelRatio */
  function applySafeArea(area) {
    const src = area || ZERO_AREA;
    state.safeArea = {
      top: toPx(src.top),
      right: toPx(src.right),
      bottom: toPx(src.bottom),
      left: toPx(src.left),
    };
    root.style.setProperty('--np-safe-top', state.safeArea.top + 'px');
    root.style.setProperty('--np-safe-right', state.safeArea.right + 'px');
    root.style.setProperty('--np-safe-bottom', state.safeArea.bottom + 'px');
    root.style.setProperty('--np-safe-left', state.safeArea.left + 'px');
  }

  function waitForSdk(timeout) {
    const existing = getToy();
    if (existing) return Promise.resolve(existing);

    return new Promise((resolve) => {
      let done = false;
      let timer = 0;
      let poll = 0;
      const script = document.getElementById(SDK_ID);

      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        clearInterval(poll);
        if (script) {
          script.removeEventListener('load', finish);
          script.removeEventListener('error', finish);
        }
        resolve(getToy());
      };

      if (script) {
        script.addEventListener('load', finish);
        script.addEventListener('error', finish);
      }
      // 部分客户端不触发 load（SDK 走缓存注入），补一个轻量轮询
      poll = setInterval(() => {
        if (getToy()) finish();
      }, 120);
      timer = setTimeout(finish, timeout);
    });
  }

  async function isSupport(toy, ability) {
    try {
      return !!(await toy.isSupport(ability));
    } catch (e) {
      return false;
    }
  }

  async function refreshContainer(toy) {
    try {
      const next = await toy.getContainerState();
      if (!next) return;
      state.deviceType = next.deviceType || state.deviceType;
      state.orientation = next.orientation || state.orientation;
      applySafeArea(next.safeArea);
    } catch (e) {
      // 旧客户端 / 预览态：拿不到就沿用旧值，不做任何假设
    }
  }

  function watchContainer(toy) {
    try {
      toy.onContainerChange((next) => {
        if (!next) return;
        state.deviceType = next.deviceType || state.deviceType;
        state.orientation = next.orientation || state.orientation;
        applySafeArea(next.safeArea);
        emit();
      });
    } catch (e) {
      console.warn('[nameplate] onContainerChange unavailable', e);
    }

    // 旋转 / 键盘弹出后兜底重新取一次，避免只依赖首屏状态
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { refreshContainer(toy); }, 180);
    }, { passive: true });
    window.addEventListener('orientationchange', () => {
      setTimeout(() => { refreshContainer(toy); }, 260);
    }, { passive: true });
  }

  async function detect(toy) {
    state.album = await isSupport(toy, 'saveImageToAlbum');
    state.share = await isSupport(toy, 'sharePicture');
    const container = await isSupport(toy, 'getContainerState');

    state.app = container || state.album;
    root.setAttribute('data-np-env', state.app ? 'app' : 'web');

    if (container && !containerWatched) {
      containerWatched = true;
      await refreshContainer(toy);
      watchContainer(toy);
    }

    state.ready = true;
    emit();
  }

  /** SDK 比超时更晚到达时，补一次能力探测（不做二次等待） */
  function watchLateSdk() {
    const script = document.getElementById(SDK_ID);
    if (!script) return;
    script.addEventListener('load', () => {
      const toy = getToy();
      if (!toy || state.app) return;
      detect(toy).catch((e) => console.warn('[nameplate] toy detect failed', e));
    });
  }

  function boot() {
    if (bootPromise) return bootPromise;
    bootPromise = (async () => {
      const toy = await waitForSdk(SDK_TIMEOUT);
      if (!toy) {
        // 普通浏览器：不设置任何 safeArea，布局与接入前完全一致
        root.setAttribute('data-np-env', 'web');
        state.ready = true;
        emit();
        // SDK 只是慢了一拍（弱网 / 冷启动）时，加载完成后仍补一次探测
        watchLateSdk();
        return;
      }
      await detect(toy);
      watchLateSdk();
    })().catch((e) => {
      console.warn('[nameplate] toy bridge init failed', e);
      state.ready = true;
      emit();
    });
    return bootPromise;
  }

  function toDataUrl(canvas) {
    return canvas.toDataURL('image/png');
  }

  /** 保存到系统相册（仅 B站 App 内）；失败时抛错，由调用方提示 */
  async function saveToAlbum(canvas, hintMsg) {
    const toy = getToy();
    if (!toy || !state.album) {
      const error = new Error('saveImageToAlbum is not supported here');
      error.type = 'unsupported';
      throw error;
    }
    const payload = { base64Data: toDataUrl(canvas) };
    if (hintMsg) payload.hintMsg = String(hintMsg);
    await toy.saveImageToAlbum(payload);
  }

  /** 分享图片本身（仅 B站 App 内）；图片体积须 ≤ 2M */
  async function sharePicture(canvas) {
    const toy = getToy();
    if (!toy || !state.share) {
      const error = new Error('sharePicture is not supported here');
      error.type = 'unsupported';
      throw error;
    }
    await toy.sharePicture({ base64Data: toDataUrl(canvas) });
  }

  window.NP_TOY_BRIDGE = {
    boot,
    onChange,
    saveToAlbum,
    sharePicture,
    get env() { return snapshot(); },
    get toy() { return getToy(); },
  };

  boot();
})();
