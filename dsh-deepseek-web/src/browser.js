/**
 * 网页版 DeepSeek 的浏览器驱动。
 *
 * 不依赖 playwright / puppeteer：直接启动本机 Edge/Chrome（独立用户目录），
 * 通过 CDP（Chrome DevTools Protocol）在 chat.deepseek.com 里输入消息、回车发送、
 * 等回复稳定后把最后一段回复文本读回来。
 *
 * 第一次使用：浏览器窗口里打开 chat.deepseek.com，用户自己登录一次，
 * 登录态留在 <dataDir>/browser-profile 里，之后不再需要登录。
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import net from 'node:net'

const DEFAULT_URL = 'https://chat.deepseek.com/'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** 带错误码的错误，方便上层区分「要登录」「页面没就绪」「超时」等情况。 */
export class WebChatError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'WebChatError'
    this.code = code
  }
}

/** 找本机可用的 Edge / Chrome。custom 优先，其次环境变量，再按平台常见路径找。 */
export function findBrowser(custom) {
  const candidates = []
  if (typeof custom === 'string' && custom !== '') candidates.push(custom)
  if (process.env.DSH_DEEPSEEK_BROWSER) candidates.push(process.env.DSH_DEEPSEEK_BROWSER)
  if (process.platform === 'win32') {
    const pf = process.env.ProgramFiles || 'C:\\Program Files'
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'
    const local = process.env.LOCALAPPDATA || ''
    candidates.push(
      join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(local, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    )
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    )
  } else {
    candidates.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/microsoft-edge',
      '/usr/bin/microsoft-edge-stable',
    )
  }
  return candidates.find((p) => typeof p === 'string' && p !== '' && existsSync(p)) ?? null
}

async function httpJson(url, timeoutMs = 1500) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

function portFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', () => resolve(false))
    server.once('listening', () => server.close(() => resolve(true)))
    server.listen(port, '127.0.0.1')
  })
}

async function pickFreePort() {
  return await new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      server.close(() => resolve(port))
    })
  })
}

/** 一条 CDP（浏览器调试协议）连接。用 Node 自带的 WebSocket，走扁平 session。 */
class CdpClient {
  constructor(url) {
    this.url = url
    this.nextId = 0
    this.pending = new Map()
    this.ws = null
    this.closed = false
    this.callTimeoutMs = 30000
  }

  connect(timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      let settled = false
      const ws = new WebSocket(this.url)
      this.ws = ws
      const timer = setTimeout(() => {
        if (settled) return
        settled = true
        try { ws.close() } catch {}
        reject(new Error('连接浏览器调试端口超时'))
      }, timeoutMs)

      ws.addEventListener('open', () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve()
      })
      ws.addEventListener('error', () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        reject(new Error('浏览器调试连接失败'))
      })
      ws.addEventListener('close', () => {
        this.closed = true
        for (const p of this.pending.values()) {
          clearTimeout(p.timer)
          p.reject(new Error('浏览器调试连接已断开'))
        }
        this.pending.clear()
      })
      ws.addEventListener('message', (event) => this.onMessage(event))
    })
  }

  onMessage(event) {
    let msg
    try {
      msg = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data))
    } catch {
      return
    }
    if (msg.id === undefined) return
    const p = this.pending.get(msg.id)
    if (!p) return
    this.pending.delete(msg.id)
    clearTimeout(p.timer)
    if (msg.error) p.reject(new Error(msg.error.message || '浏览器协议错误'))
    else p.resolve(msg.result)
  }

  send(method, params = {}, sessionId) {
    if (this.closed || !this.ws) return Promise.reject(new Error('浏览器调试连接已断开'))
    const id = ++this.nextId
    const payload = sessionId ? { id, method, params, sessionId } : { id, method, params }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`浏览器操作超时：${method}`))
      }, this.callTimeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      try {
        this.ws.send(JSON.stringify(payload))
      } catch (error) {
        clearTimeout(timer)
        this.pending.delete(id)
        reject(error)
      }
    })
  }

  close() {
    this.closed = true
    try { this.ws?.close() } catch {}
  }
}

/* ---------- 在网页里跑的 JS 片段（字符串，交给 Runtime.evaluate） ---------- */

/** 找可见的输入框：DeepSeek 网页版是 textarea（历史上 id=chat-input），也接受 contenteditable。 */
const FIND_INPUT_JS = `(() => {
  const sels = ['textarea#chat-input', 'textarea[placeholder]', 'textarea', 'div[contenteditable="true"]', '[contenteditable="true"]'];
  const visible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0';
  };
  for (const sel of sels) {
    const el = [...document.querySelectorAll(sel)].find(visible);
    if (el) return el;
  }
  return null;
})()`

const CHECK_COMPOSER_JS = `(() => {
  const el = ${FIND_INPUT_JS};
  if (el) return { ok: true };
  const text = document.body ? (document.body.innerText || '') : '';
  return {
    ok: false,
    url: location.href,
    title: document.title,
    login: /(登录|Log in|Sign in|注册|验证码|手机号|phone number|email address|Continue with)/i.test(text),
    text: text.slice(0, 200),
  };
})()`

/** 读出「最后一段回复文本」：找 Markdown 渲染块，排除思考过程块。 */
const READ_STATE_JS = `(() => {
  const sels = ['div.ds-markdown', '.ds-markdown', '[class*="ds-markdown"]', '[data-testid*="markdown"]', '[data-role="assistant"]'];
  let all = [];
  for (const sel of sels) {
    const found = [...document.querySelectorAll(sel)];
    if (found.length) { all = found; break; }
  }
  const notThinking = (el) => !el.closest('[class*="think"], [class*="reason"]');
  const filtered = all.filter(notThinking);
  const els = filtered.length ? filtered : all;
  const last = els.length ? els[els.length - 1] : null;
  return { count: els.length, text: last ? (last.innerText || '') : '' };
})()`

/** 网页侧栏里的对话列表（DeepSeek 的会话链接形如 /a/chat/s/<id>）。 */
const LIST_CONVERSATIONS_JS = `(() => {
  const anchors = [...document.querySelectorAll('a[href]')].filter((a) => /\\/chat\\/s\\//.test(a.getAttribute('href') || ''));
  const seen = new Set();
  const items = [];
  for (const a of anchors) {
    const raw = a.getAttribute('href') || '';
    const m = raw.match(/\\/chat\\/s\\/([^/?#]+)/);
    if (!m) continue;
    const id = m[1];
    if (seen.has(id)) continue;
    seen.add(id);
    let href = raw;
    if (!/^https?:/i.test(href)) href = 'https://chat.deepseek.com' + (href.startsWith('/') ? '' : '/') + href;
    const title = ((a.innerText || a.textContent || '').replace(/\\s+/g, ' ').trim() || id).slice(0, 80);
    items.push({ id, title, href });
  }
  const cur = (location.pathname.match(/\\/chat\\/s\\/([^/?#]+)/) || [])[1] || '';
  return { current: cur, url: location.href, items: items.slice(0, 80) };
})()`

/** 读出整页对话里所有 Markdown 回复块的文本（按出现顺序），给浮窗监听用。 */
const READ_CONVERSATION_JS = `(() => {
  const sels = ['div.ds-markdown', '.ds-markdown', '[class*="ds-markdown"]', '[data-testid*="markdown"]', '[data-role="assistant"]'];
  let all = [];
  for (const sel of sels) {
    const found = [...document.querySelectorAll(sel)];
    if (found.length) { all = found; break; }
  }
  const notThinking = (el) => !el.closest('[class*="think"], [class*="reason"]');
  const filtered = all.filter(notThinking);
  const els = filtered.length ? filtered : all;
  return els.map((el) => (el.innerText || '').trim()).filter((t) => t !== '');
})()`

/** 整页对话里的消息（带角色）：.ds-message 是消息块，带 .ds-markdown 的是助手回复。 */
const READ_MESSAGES_JS = `(() => {
  const out = [];
  for (const el of document.querySelectorAll('.ds-message')) {
    const text = (el.innerText || '').trim();
    if (!text) continue;
    const isAssistant = Boolean(el.querySelector('.ds-markdown, .ds-assistant-message-main-content'));
    out.push({ role: isAssistant ? 'assistant' : 'user', text: text.slice(0, 8000) });
  }
  return out;
})()`

/** 当前网页：对话 id、标题、整页消息（角色 + 文本）。 */
const READ_PAGE_JS = `(() => {
  const out = [];
  for (const el of document.querySelectorAll('.ds-message')) {
    const text = (el.innerText || '').trim();
    if (!text) continue;
    const isAssistant = Boolean(el.querySelector('.ds-markdown, .ds-assistant-message-main-content'));
    out.push({ role: isAssistant ? 'assistant' : 'user', text: text.slice(0, 8000) });
  }
  const m = location.pathname.match(/\\/chat\\/s\\/([^/?#]+)/);
  return { id: m ? m[1] : '', title: document.title || '', messages: out };
})()`

const READ_INPUT_JS = `(() => {
  const el = ${FIND_INPUT_JS};
  if (!el) return '';
  return el.value !== undefined ? String(el.value) : String(el.innerText || el.textContent || '');
})()`

/** 发送按钮兜底：按 aria-label/title 找「发送 / Send」；找不到就找输入框同区里最后一个 primary 按钮（DeepSeek 的发送箭头）。 */
const CLICK_SEND_JS = `(() => {
  const input = ${FIND_INPUT_JS};
  if (!input) return false;
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none';
  };
  const usable = (el) => !el.disabled && el.getAttribute('aria-disabled') !== 'true';
  let scope = input.closest('form');
  if (!scope) {
    let up = input.parentElement;
    for (let i = 0; i < 8 && up; i += 1) {
      if (up.querySelector('button, [role="button"]')) { scope = up; break; }
      up = up.parentElement;
    }
  }
  if (!scope) scope = document.body;
  const buttons = [...scope.querySelectorAll('button, [role="button"]')].filter(visible);
  const labelled = buttons.find((b) => usable(b) && /(发送|send|submit)/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('title') || '')));
  if (labelled) { labelled.click(); return true; }
  const primary = [...buttons].reverse().find((b) => usable(b) && /primary/i.test(String(b.className || '')));
  if (primary) { primary.click(); return true; }
  const last = [...buttons].reverse().find((b) => usable(b));
  if (last) { last.click(); return true; }
  return false;
})()`

/** 会话：管一个浏览器进程、一个 chat.deepseek.com 标签页，发消息、取回复。 */
export class WebChatSession {
  constructor(options = {}) {
    this.dataDir = options.dataDir || process.cwd()
    this.profileDir = options.profileDir || join(this.dataDir, 'browser-profile')
    this.timeoutMs = options.timeoutMs ?? 180000
    this.loginGraceMs = options.loginGraceMs ?? 20000
    this.headless = options.headless === true
    this.browserPath = options.browserPath || null
    this.debugPort = options.debugPort ?? 9333
    this.onPort = options.onPort || (() => {})
    this.initialPort = options.initialPort ?? null
    this.port = null
    this.version = null
    this.cdp = null
    this.sessionId = null
    this.targetId = null
    this.proc = null
    this.busy = false
  }

  isRunning() {
    return !!(this.cdp && !this.cdp.closed)
  }

  async connectToPort(port) {
    const version = await httpJson(`http://127.0.0.1:${port}/json/version`)
    if (!version || !version.webSocketDebuggerUrl) return false
    if (this.cdp && !this.cdp.closed) this.cdp.close()
    const cdp = new CdpClient(version.webSocketDebuggerUrl)
    await cdp.connect()
    this.cdp = cdp
    this.port = port
    this.version = version
    this.sessionId = null
    this.targetId = null
    return true
  }

  async ensureBrowser() {
    if (this.cdp && !this.cdp.closed) return
    const candidates = []
    if (this.port) candidates.push(this.port)
    if (this.initialPort && !candidates.includes(this.initialPort)) candidates.push(this.initialPort)
    for (const port of candidates) {
      try {
        if (await this.connectToPort(port)) {
          this.initialPort = port
          this.onPort(port)
          return
        }
      } catch {}
    }
    await this.launchBrowser()
  }

  async launchBrowser() {
    const exe = findBrowser(this.browserPath)
    if (!exe) {
      throw new WebChatError('NO_BROWSER', '没有找到可用的 Edge 或 Chrome 浏览器：请确认本机已安装，或在插件配置里设置 browserPath。')
    }
    mkdirSync(this.profileDir, { recursive: true })
    let port = this.debugPort
    if (!(await portFree(port))) port = await pickFreePort()

    const args = [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${this.profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-session-crashed-bubble',
      '--hide-crash-restore-bubble',
      ...(this.headless ? ['--headless=new', '--disable-gpu'] : ['--window-size=1180,860']),
      DEFAULT_URL,
    ]
    const proc = spawn(exe, args, { stdio: 'ignore', detached: false })
    this.proc = proc
    proc.on('exit', () => {
      if (this.proc === proc) this.proc = null
    })

    const deadline = Date.now() + 25000
    let connected = false
    while (Date.now() < deadline) {
      await sleep(400)
      try {
        if (await this.connectToPort(port)) {
          connected = true
          break
        }
      } catch {}
      if (proc.exitCode !== null) break
    }
    if (!connected) {
      throw new WebChatError('BROWSER_START_FAILED', '浏览器已经打开了，但调试端口没有就绪。请关掉那个浏览器窗口后重试。')
    }
    this.initialPort = port
    this.onPort(port)
  }

  async ensureTarget() {
    if (this.sessionId) return
    const { targetInfos } = await this.cdp.send('Target.getTargets')
    let target = (targetInfos || []).find(
      (t) => t.type === 'page' && typeof t.url === 'string' && t.url.startsWith('https://chat.deepseek.com'),
    )
    if (!target) {
      const created = await this.cdp.send('Target.createTarget', { url: DEFAULT_URL })
      target = { targetId: created.targetId }
    }
    const attached = await this.cdp.send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
    this.targetId = target.targetId
    this.sessionId = attached.sessionId
  }

  resetTarget() {
    this.sessionId = null
    this.targetId = null
  }

  async evaluate(expression) {
    const result = await this.cdp.send(
      'Runtime.evaluate',
      { expression, returnByValue: true, awaitPromise: true, userGesture: true },
      this.sessionId,
    )
    if (result && result.exceptionDetails) throw new Error('页面脚本执行失败')
    return result && result.result ? result.result.value : undefined
  }

  async navigate(url) {
    try {
      await this.cdp.send('Page.navigate', { url }, this.sessionId)
    } catch {
      // Page 没 enable 时个别浏览器会报，直接再用 location 兜底
      await this.evaluate(`location.href = ${JSON.stringify(url)}`)
    }
    await sleep(1200)
  }

  /** 轮询等输入框出现；超时把最后一次看到的信息返回。 */
  async waitForComposer(timeoutMs) {
    const deadline = Date.now() + timeoutMs
    let last = { ok: false, login: false, text: '' }
    while (Date.now() < deadline) {
      try {
        const info = await this.evaluate(CHECK_COMPOSER_JS)
        if (info && info.ok) return info
        if (info) last = info
      } catch {}
      await sleep(500)
    }
    return last
  }

  async readState() {
    const state = await this.evaluate(READ_STATE_JS)
    return state && typeof state === 'object' ? state : { count: 0, text: '' }
  }

  /** 读出整页对话里所有回复块的文本；没连上/读不到时返回 null。 */
  async readConversation() {
    if (!this.cdp || this.cdp.closed || !this.sessionId) return null
    const texts = await this.evaluate(READ_CONVERSATION_JS)
    return Array.isArray(texts) ? texts : null
  }

  /** 读出整页对话的消息（用户 + 助手，按出现顺序），给「补齐设定」用。 */
  async readConversationMessages() {
    if (!this.cdp || this.cdp.closed || !this.sessionId) return []
    const result = await this.evaluate(READ_MESSAGES_JS)
    return Array.isArray(result) ? result : []
  }

  /** 读当前网页：对话 id、标题、整页消息（用户 + 助手），给浮窗按网页对话分线程用。 */
  async readPage() {
    if (!this.cdp || this.cdp.closed || !this.sessionId) return null
    const page = await this.evaluate(READ_PAGE_JS)
    return page && typeof page === 'object' ? page : null
  }

  /** 当前网页对话的 id（从地址栏取；首页 / 新对话是空串）。 */
  async currentConversationId() {
    try {
      const id = await this.evaluate(`(location.pathname.match(/\\/chat\\/s\\/([^/?#]+)/) || [])[1] || ''`)
      return typeof id === 'string' ? id : ''
    } catch {
      return ''
    }
  }

  /** 读出网页侧栏里的对话列表。 */
  async listConversations() {
    const result = await this.evaluate(LIST_CONVERSATIONS_JS)
    if (!result || typeof result !== 'object' || !Array.isArray(result.items)) {
      return { current: '', url: '', items: [] }
    }
    return result
  }

  /** 切到某个网页对话（或新建对话：href 用站点根地址）。 */
  async openConversation(href) {
    await this.navigate(href)
    const composer = await this.waitForComposer(this.loginGraceMs)
    return { ok: composer && composer.ok === true }
  }

  /** 发一条消息，等回复，返回回复原文。 */
  async chat(text, options = {}) {
    if (this.busy) throw new WebChatError('BUSY', '上一条还在等网页版回复，等它结束再发。')
    this.busy = true
    try {
      await this.ensureBrowser()
      await this.ensureTarget()

      // 窗口最小化 / 在后台时：把标签页提到前面，并让页面以为自己处于聚焦状态，
      // 否则页面的键盘处理可能不生效，消息发不出去（窗口本身不强制还原）。
      try { await this.cdp.send('Page.bringToFront', {}, this.sessionId) } catch {}
      try { await this.cdp.send('Page.setWebLifecycleState', { state: 'active' }, this.sessionId) } catch {}
      try { await this.cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }, this.sessionId) } catch {}

      if (options.newChat === true) {
        await this.navigate(DEFAULT_URL)
      }

      const composer = await this.waitForComposer(this.loginGraceMs)
      if (!composer.ok) {
        if (composer.login) {
          throw new WebChatError(
            'LOGIN_REQUIRED',
            '网页版 DeepSeek 需要登录：已经在浏览器窗口打开 chat.deepseek.com，请在那个窗口里登录后重试。',
          )
        }
        throw new WebChatError('PAGE_NOT_READY', 'chat.deepseek.com 没有出现输入框（页面可能还在加载，或网页结构变了）。稍后重试。')
      }

      const baseline = await this.readState()
      await this.sendMessage(text, baseline)
      return await this.waitReply(baseline, text)
    } finally {
      this.busy = false
    }
  }

  async sendMessage(text, baseline) {
    try { await this.cdp.send('Page.bringToFront', {}, this.sessionId) } catch {}
    try { await this.cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }, this.sessionId) } catch {}
    const focused = await this.evaluate(
      `(() => { const el = ${FIND_INPUT_JS}; if (!el) return false; el.focus(); if (typeof el.click === 'function') el.click(); return true; })()`,
    )
    if (!focused) throw new WebChatError('NO_COMPOSER', '找不到网页版的输入框。')

    // 先把输入框清空（上次没发出去的残留 / 草稿），再插入要发的文字
    await this.evaluate(`(() => {
      const el = ${FIND_INPUT_JS};
      if (!el) return false;
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLDivElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) { setter.call(el, ''); el.dispatchEvent(new Event('input', { bubbles: true })); return true; }
      return false;
    })()`).catch(() => false)

    // 用 CDP 的 insertText：和真人输入一样走输入事件，React 受控组件也认。
    await this.cdp.send('Input.insertText', { text }, this.sessionId)
    await sleep(250)

    let value = await this.evaluate(READ_INPUT_JS).catch(() => '')
    if (typeof value === 'string' && value.length === 0) {
      // 兜底：原生 setter + input 事件
      await this.evaluate(`(() => {
        const el = ${FIND_INPUT_JS};
        if (!el) return false;
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLDivElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) { setter.call(el, ${JSON.stringify(text)}); el.dispatchEvent(new Event('input', { bubbles: true })); return true; }
        return false;
      })()`).catch(() => false)
      await sleep(200)
    }

    // 回车发送（DeepSeek 网页版默认 Enter 发送）
    const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 }
    await this.cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', ...enter }, this.sessionId)
    await this.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...enter }, this.sessionId)
    await sleep(1200)

    const sent = async () => {
      const after = await this.readState().catch(() => ({ count: 0, text: '' }))
      const input = await this.evaluate(READ_INPUT_JS).catch(() => null)
      const cleared = typeof input === 'string' && input.trim() === ''
      return cleared || after.count > baseline.count || (after.text !== '' && after.text !== baseline.text)
    }

    if (await sent()) return

    // 回车没发出去：按发送按钮兜底
    const clicked = await this.evaluate(CLICK_SEND_JS).catch(() => false)
    if (clicked) {
      await sleep(1200)
      if (await sent()) return
    }
    throw new WebChatError('SEND_FAILED', '消息没有发出去：输入框里还有内容，网页版也没有出现新的回复。')
  }

  async waitReply(baseline, sentText) {
    const trimmedSent = String(sentText || '').trim()
    const start = Date.now()
    let lastText = ''
    let stable = 0
    let lastSeen = ''
    while (Date.now() - start < this.timeoutMs) {
      await sleep(700)
      let state
      try {
        state = await this.readState()
      } catch {
        continue
      }
      const text = typeof state.text === 'string' ? state.text : ''
      lastSeen = text
      const isNew = text.trim() !== '' && text !== baseline.text && text.trim() !== trimmedSent
      if (!isNew) {
        stable = 0
        continue
      }
      if (text === lastText) stable += 1
      else {
        lastText = text
        stable = 0
      }
      if (stable >= 2) return text.trim()
    }
    const partial = lastSeen ? `；已经收到一部分：${lastSeen.slice(0, 500)}` : ''
    throw new WebChatError('TIMEOUT', `等网页版 DeepSeek 的回复超时（${Math.round(this.timeoutMs / 1000)} 秒）${partial}`)
  }

  /** 关闭浏览器窗口并清掉连接（登录态留在 profile 里）。 */
  async close() {
    const proc = this.proc
    try {
      if (this.cdp && !this.cdp.closed) {
        await Promise.race([this.cdp.send('Browser.close'), sleep(2500)])
      }
    } catch {}
    try { this.cdp?.close() } catch {}
    this.cdp = null
    this.sessionId = null
    this.targetId = null
    this.port = null
    this.version = null
    this.initialPort = null
    if (proc && proc.exitCode === null) {
      // 等浏览器自己退出，让 cookies / localStorage 写进 profile 再收工；
      // 等不到才强杀（强杀可能丢掉刚更新的登录 cookie，下次又得重新登录）
      const exited = await Promise.race([
        new Promise((resolve) => proc.once('exit', () => resolve(true))),
        sleep(6000).then(() => false),
      ])
      if (!exited) {
        try { proc.kill() } catch {}
      }
    } else if (this.proc) {
      try { this.proc.kill() } catch {}
    }
    this.proc = null
    this.onPort(null)
  }
}
