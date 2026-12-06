#!/usr/bin/env node
/* ============================================================
 * tools/capture.mjs — Toy 素材自动截图
 *
 * 用本机 Chrome / Edge 的 DevTools 协议，把 tools/toy-cover.html、
 * tools/toy-icon.html 按目标尺寸截图，导出 PNG + JPG 到 assets/toy/。
 *
 * 用法：
 *   node tools/capture.mjs            # 封面 + 图标
 *   node tools/capture.mjs cover      # 只截封面
 *   node tools/capture.mjs icon       # 只截图标
 *   node tools/capture.mjs --out=dist # 改输出目录
 *   BROWSER_PATH=/path/to/chrome node tools/capture.mjs
 *
 * 依赖：Node 22+（内置 fetch / WebSocket），不需要 npm install。
 * ============================================================ */

import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync, createReadStream } from 'node:fs';
import { extname, join, normalize, resolve, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import net from 'node:net';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const TARGETS = {
  cover: {
    page: 'tools/toy-cover.html',
    width: 1200,
    height: 900,
    name: 'toy-cover-1200x900',
    label: '封面',
  },
  icon: {
    page: 'tools/toy-icon.html',
    width: 500,
    height: 500,
    name: 'toy-icon-500',
    label: '图标',
  },
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function log(msg) {
  process.stdout.write(msg + '\n');
}

function fail(msg) {
  process.stderr.write(msg + '\n');
  process.exitCode = 1;
}

/** 尽量找到一个可用的 Chromium 内核浏览器 */
function findBrowser() {
  const env = process.env;
  const list = [];

  if (env.BROWSER_PATH) list.push(env.BROWSER_PATH);

  if (process.platform === 'win32') {
    const bases = [env['ProgramFiles'], env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean);
    for (const base of bases) {
      list.push(join(base, 'Google', 'Chrome', 'Application', 'chrome.exe'));
      list.push(join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
      list.push(join(base, 'Chromium', 'Application', 'chrome.exe'));
    }
  } else if (process.platform === 'darwin') {
    list.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    );
  } else {
    list.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/microsoft-edge',
    );
  }

  return list.find((p) => p && existsSync(p)) || null;
}

/** 取一个空闲端口 */
function freePort() {
  return new Promise((resolvePort, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolvePort(port));
    });
  });
}

/** 极简静态服务器（只服务仓库目录） */
function startStaticServer(port) {
  const server = createServer((req, res) => {
    let pathname = '/';
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    } catch (e) {
      res.writeHead(400).end('bad request');
      return;
    }
    if (pathname.endsWith('/')) pathname += 'index.html';

    const filePath = normalize(join(ROOT, pathname));
    if (!filePath.startsWith(ROOT + sep) && filePath !== ROOT) {
      res.writeHead(403).end('forbidden');
      return;
    }
    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      res.writeHead(404).end('not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    createReadStream(filePath).pipe(res);
  });

  return new Promise((resolveServer, reject) => {
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => resolveServer(server));
  });
}

/** 极简 CDP 客户端：一条 ws 连接一个页面 target */
class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.seq = 0;
    this.waiters = new Map();
    ws.addEventListener('message', (ev) => {
      let msg = null;
      try {
        msg = JSON.parse(typeof ev.data === 'string' ? ev.data : '');
      } catch (e) {
        return;
      }
      if (!msg || !msg.id) return;
      const waiter = this.waiters.get(msg.id);
      if (!waiter) return;
      this.waiters.delete(msg.id);
      if (msg.error) waiter.reject(new Error(msg.error.message || 'CDP error'));
      else waiter.resolve(msg.result);
    });
  }

  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => {
      ws.addEventListener('open', res, { once: true });
      ws.addEventListener('error', () => rej(new Error('无法连接 DevTools 调试端口')), { once: true });
    });
    return new Cdp(ws);
  }

  send(method, params = {}) {
    const id = ++this.seq;
    return new Promise((resolveSend, reject) => {
      this.waiters.set(id, { resolve: resolveSend, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (!this.waiters.has(id)) return;
        this.waiters.delete(id);
        reject(new Error(`CDP 超时：${method}`));
      }, 30000);
    });
  }

  close() {
    try {
      this.ws.close();
    } catch (e) { /* ignore */ }
  }
}

async function waitForDevTools(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return await res.json();
    } catch (e) { /* 还没起来 */ }
    await sleep(150);
  }
  throw new Error('浏览器调试端口未就绪');
}

/** 等页面把 data-art-ready 打上，并且字体、图片都就绪 */
async function waitForArtReady(cdp, timeoutMs) {
  const expr = `(() => {
    const root = document.documentElement;
    if (root.getAttribute('data-art-error')) return 'error:' + root.getAttribute('data-art-error');
    const ready = root.getAttribute('data-art-ready') === '1';
    const fonts = !document.fonts || document.fonts.status === 'loaded';
    const imgs = Array.from(document.images).every((img) => img.complete && img.naturalWidth > 0);
    return ready && fonts && imgs ? 'ok' : 'pending';
  })()`;

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const { result } = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true });
    const value = result && result.value;
    if (value === 'ok') return;
    if (typeof value === 'string' && value.startsWith('error:')) {
      throw new Error('页面渲染失败：' + value.slice(6));
    }
    await sleep(200);
  }
  throw new Error('等待页面就绪超时（字体约 24MB，首次运行会慢一些）');
}

async function captureTarget(cdp, baseUrl, target, outDir) {
  const url = `${baseUrl}/${target.page}`;
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: target.width,
    height: target.height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await cdp.send('Page.navigate', { url });
  await waitForArtReady(cdp, 90000);
  await sleep(250); // 让最后一帧合成稳定

  const clip = { x: 0, y: 0, width: target.width, height: target.height, scale: 1 };

  const png = await cdp.send('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: false });
  const pngPath = join(outDir, `${target.name}.png`);
  writeFileSync(pngPath, Buffer.from(png.data, 'base64'));

  const jpg = await cdp.send('Page.captureScreenshot', {
    format: 'jpeg',
    quality: 95,
    clip,
    captureBeyondViewport: false,
  });
  const jpgPath = join(outDir, `${target.name}.jpg`);
  writeFileSync(jpgPath, Buffer.from(jpg.data, 'base64'));

  const kb = (p) => (statSync(p).size / 1024).toFixed(1) + ' KB';
  log(`  ${target.label} ${target.width}×${target.height}`);
  log(`    ${pngPath.replace(ROOT + sep, '')}  ${kb(pngPath)}`);
  log(`    ${jpgPath.replace(ROOT + sep, '')}  ${kb(jpgPath)}`);
}

async function main() {
  if (typeof WebSocket === 'undefined' || typeof fetch === 'undefined') {
    fail('需要 Node 22 或更高版本（脚本用到内置的 WebSocket / fetch）。');
    return;
  }

  const argv = process.argv.slice(2);
  const outArg = argv.find((a) => a.startsWith('--out='));
  const outDir = outArg ? resolve(process.cwd(), outArg.slice(6)) : join(ROOT, 'assets', 'toy');
  const pick = (argv.find((a) => !a.startsWith('-')) || 'all').toLowerCase();

  const jobs = pick === 'all'
    ? [TARGETS.cover, TARGETS.icon]
    : [TARGETS[pick]];

  if (jobs.some((job) => !job)) {
    fail(`未知目标：${pick}（可选 cover / icon / all）`);
    return;
  }

  const browser = findBrowser();
  if (!browser) {
    fail('没找到 Chrome / Edge。请安装其中之一，或用 BROWSER_PATH 指定可执行文件路径。');
    return;
  }

  mkdirSync(outDir, { recursive: true });

  const [staticPort, cdpPort] = [await freePort(), await freePort()];
  const profileDir = join(tmpdir(), `np-toy-capture-${Date.now()}`);
  mkdirSync(profileDir, { recursive: true });

  let server = null;
  let child = null;
  let cdp = null;

  try {
    server = await startStaticServer(staticPort);
    const baseUrl = `http://127.0.0.1:${staticPort}`;
    log(`静态服务 ${baseUrl}`);

    child = spawn(browser, [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-component-update',
      `--user-data-dir=${profileDir}`,
      `--remote-debugging-port=${cdpPort}`,
      'about:blank',
    ], { stdio: 'ignore' });

    child.on('error', (e) => fail('启动浏览器失败：' + e.message));

    await waitForDevTools(cdpPort);

    const created = await fetch(
      `http://127.0.0.1:${cdpPort}/json/new?${encodeURIComponent(baseUrl + '/' + jobs[0].page)}`,
      { method: 'PUT' },
    ).then((r) => r.json());

    cdp = await Cdp.connect(created.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    log(`截图输出到 ${outDir.replace(ROOT + sep, '')}`);
    for (const job of jobs) {
      await captureTarget(cdp, baseUrl, job, outDir);
    }
    log('完成。');
  } catch (e) {
    fail('截图失败：' + (e && e.message ? e.message : String(e)));
  } finally {
    if (cdp) cdp.close();
    if (child && !child.killed) {
      child.kill();
      await sleep(400);
    }
    if (server) await new Promise((r) => server.close(r));
    try {
      rmSync(profileDir, { recursive: true, force: true });
    } catch (e) { /* Windows 下偶尔还有句柄，忽略 */ }
  }

  if (process.exitCode) process.exit(process.exitCode);
}

main();
