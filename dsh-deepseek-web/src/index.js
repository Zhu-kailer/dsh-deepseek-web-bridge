/**
 * 网页版 DeepSeek 对话 —— Host 半边。
 *
 * - 左边栏开关（客户端）通过 /dsh-deepseek-web/state 读写开关状态
 * - 开关打开时才把 deepseek_web_chat 工具注册给智能体；关掉就摘掉
 * - 工具调用会驱动本机 Edge/Chrome 在 chat.deepseek.com 里发消息、取回复
 * - 对话记录按线程分开：'dsh:<sessionId>'（Harness 会话）/ 'web:<convId>'（网页对话）
 */
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { WebChatSession, findBrowser } from './browser.js'

const HOME_DIR = process.env.DSH_HOME || join(homedir(), '.dsh')
const DATA_DIR = join(HOME_DIR, 'deepseek-web')
const STATE_FILE = join(DATA_DIR, 'state.json')
const MIRROR_FILE = join(DATA_DIR, 'mirror.json')
const ROUTE = '/dsh-deepseek-web'
const CHAT_URL = 'https://chat.deepseek.com/'
const ROLEPLAY_SOURCE_KIND = 'deepseek-web-roleplay'

export const inject = ['webServer', 'tools', 'systemPrompt']

function normalizeConfig(raw = {}) {
  const int = (value, fallback, min, max) => {
    const n = Number(value)
    return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : fallback
  }
  return {
    timeoutMs: int(raw.timeoutMs, 180000, 5000, 600000),
    loginGraceMs: int(raw.loginGraceMs, 20000, 1000, 120000),
    debugPort: int(raw.debugPort, 9333, 1024, 65535),
    headless: raw.headless === true,
    browserPath: typeof raw.browserPath === 'string' && raw.browserPath !== '' ? raw.browserPath : null,
    // 把我的最终回复也自动发到网页版那边（浮窗里能看到两个方向的对话）
    mirrorAgentReplies: raw.mirrorAgentReplies !== false,
  }
}

function clampMax(value) {
  const n = Number(value)
  return Number.isFinite(n) ? Math.max(1, Math.min(50, Math.round(n))) : 8
}

function readState() {
  const text = (value) => (typeof value === 'string' ? value.slice(0, 4000) : '')
  try {
    const raw = JSON.parse(readFileSync(STATE_FILE, 'utf8').replace(/^\uFEFF/, ''))
    const cfg = raw.roleplayConfig && typeof raw.roleplayConfig === 'object' ? raw.roleplayConfig : {}
    return {
      enabled: raw.enabled === true,
      browserPort: Number.isInteger(raw.browserPort) ? raw.browserPort : null,
      // 对话浮窗显示开关（默认显示）
      float: raw.float !== false,
      // 双端同步：我在 DSH 发的消息也发给网页端
      syncUser: raw.syncUser === true,
      // 只同步这些 Harness 会话（sessionId 列表，可多选）
      syncSessions: Array.isArray(raw.syncSessions)
        ? raw.syncSessions.filter((x) => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()).slice(0, 50)
        : [],
      // 角色扮演模式
      roleplay: raw.roleplay === true,
      roleplayRound: Number.isInteger(raw.roleplayRound) && raw.roleplayRound >= 0 ? raw.roleplayRound : 0,
      roleplayMax: clampMax(raw.roleplayMax),
      roleplayConfig: {
        myCharacter: text(cfg.myCharacter),
        webCharacter: text(cfg.webCharacter),
        opening: text(cfg.opening),
        // 角色扮演直接和已有对话聊：DSH 会话 ID / 网页会话名称（留空 = 最近活跃会话 / 新建对话）
        sessionId: text(cfg.sessionId),
        webConversation: text(cfg.webConversation),
        // 'standard' = 用人物设定开场；'existing' = 两个已有对话直接互聊（只填网页会话名）
        mode: cfg.mode === 'existing' ? 'existing' : 'standard',
      },
    }
  } catch {
    return {
      enabled: false,
      browserPort: null,
      float: true,
      syncUser: false,
      syncSessions: [],
      roleplay: false,
      roleplayRound: 0,
      roleplayMax: 8,
      roleplayConfig: { myCharacter: '', webCharacter: '', opening: '', sessionId: '', webConversation: '', mode: 'standard' },
    }
  }
}

/** 读对话记录：新格式 { records:[], threads:{} }；旧格式（单数组）迁到 'web:legacy' 线程。 */
function readRecords() {
  const fallback = { records: [], threads: {} }
  const clean = (entry, index, thread) => {
    if (!entry || typeof entry !== 'object' || typeof entry.text !== 'string') return null
    if (!['me', 'web', 'note', 'user'].includes(entry.from)) return null
    return {
      id: Number.isInteger(entry.id) ? entry.id : index + 1,
      thread: typeof entry.thread === 'string' && entry.thread !== '' ? entry.thread : thread,
      from: entry.from,
      text: entry.text,
      at: Number.isFinite(entry.at) ? entry.at : 0,
    }
  }
  try {
    const raw = JSON.parse(readFileSync(MIRROR_FILE, 'utf8').replace(/^\uFEFF/, ''))
    if (Array.isArray(raw)) {
      const records = raw.map((e, i) => clean(e, i, 'web:legacy')).filter(Boolean).slice(-200)
      const threads = records.length
        ? { 'web:legacy': { kind: 'web', id: 'legacy', title: '旧记录', updatedAt: records[records.length - 1].at || 0 } }
        : {}
      return { records, threads }
    }
    if (raw && typeof raw === 'object' && Array.isArray(raw.records)) {
      const records = raw.records.map((e, i) => clean(e, i, 'web:legacy')).filter(Boolean)
      const threads = raw.threads && typeof raw.threads === 'object' ? raw.threads : {}
      return { records, threads }
    }
  } catch {}
  return fallback
}

function writeState(state) {
  mkdirSync(DATA_DIR, { recursive: true })
  writeFileSync(
    STATE_FILE,
    JSON.stringify({
      enabled: state.enabled === true,
      browserPort: state.browserPort ?? null,
      float: state.float !== false,
      syncUser: state.syncUser === true,
      syncSessions: Array.isArray(state.syncSessions) ? state.syncSessions : [],
      roleplay: state.roleplay === true,
      roleplayRound: Number.isInteger(state.roleplayRound) ? state.roleplayRound : 0,
      roleplayMax: clampMax(state.roleplayMax),
      roleplayConfig: {
        myCharacter: typeof state.roleplayConfig?.myCharacter === 'string' ? state.roleplayConfig.myCharacter : '',
        webCharacter: typeof state.roleplayConfig?.webCharacter === 'string' ? state.roleplayConfig.webCharacter : '',
        opening: typeof state.roleplayConfig?.opening === 'string' ? state.roleplayConfig.opening : '',
        sessionId: typeof state.roleplayConfig?.sessionId === 'string' ? state.roleplayConfig.sessionId : '',
        webConversation: typeof state.roleplayConfig?.webConversation === 'string' ? state.roleplayConfig.webConversation : '',
        mode: state.roleplayConfig?.mode === 'existing' ? 'existing' : 'standard',
      },
    }, null, 2),
    'utf8',
  )
}

function sendJson(res, status, value) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(value))
}

function readJsonBody(req, limit = 65536) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('请求体太大'))
        try { req.destroy() } catch {}
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (chunks.length === 0) return resolve({})
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(new Error('请求体不是 JSON'))
      }
    })
    req.on('error', reject)
  })
}

/** 对话名没找到时，给几个名字相近的候选（按共同字符算相似度）。 */
function similarTitles(items, wanted, limit = 3) {
  const target = String(wanted || '')
  const b = new Set(target)
  const score = (title) => {
    const a = new Set(String(title || ''))
    if (a.size === 0 || b.size === 0) return 0
    let common = 0
    for (const ch of a) if (b.has(ch)) common += 1
    return common / Math.max(a.size, b.size)
  }
  const seen = new Set()
  const out = []
  for (const it of Array.isArray(items) ? items : []) {
    const title = String((it && it.title) || '').trim()
    if (title === '' || title === target || seen.has(title)) continue
    seen.add(title)
    out.push({ title, score: score(title) })
  }
  return out.filter((x) => x.score >= 0.3).sort((x, y) => y.score - x.score).slice(0, limit).map((x) => x.title)
}

/** 角色扮演注入的消息是带框的，显示到会话记录里时把对方台词抽出来。 */
function extractRoleplayLine(text) {
  const raw = typeof text === 'string' ? text : ''
  const marker = '对方先开口了：'
  const at = raw.indexOf(marker)
  if (at >= 0) return raw.slice(at + marker.length).trim()
  const lines = raw.split('\n')
  if (lines.length >= 2 && lines[0].startsWith('【角色扮演')) {
    let body = lines.slice(1).join('\n')
    const cut = body.indexOf('\n\n（轮到你了')
    if (cut >= 0) body = body.slice(0, cut)
    return body.trim()
  }
  return raw.trim()
}

export function apply(ctx, rawConfig = {}) {
  const config = normalizeConfig(rawConfig)
  const state = readState()
  const log = (text) => { try { ctx.logger?.info?.('dsh-deepseek-web: ' + text) } catch {} }
  // 上次运行到一半的角色扮演不跨重载续跑：启动时直接关掉
  if (state.roleplay === true) {
    state.roleplay = false
    try { writeState(state) } catch {}
  }

  let session = null
  let toolDispose = null

  // ── 对话记录：按线程分开存（mirror.json） ──
  //   'dsh:<sessionId>'  Harness 会话（user=真人 / me=DSH 助手 / web=角色扮演里对方台词）
  //   'web:<convId|new>' 网页对话（user=发过去的话 / web=网页版 DeepSeek 回复）
  //   'sys'              提示 / 报错
  const RECORD_MAX = 800
  const RECORD_PER_THREAD = 200
  const RECORD_TEXT_MAX = 8000
  const stored = readRecords()
  const records = stored.records
  const threads = stored.threads
  let recordSeq = records.reduce((max, entry) => Math.max(max, Number.isInteger(entry?.id) ? entry.id : 0), 0)

  const saveRecords = () => {
    try {
      mkdirSync(DATA_DIR, { recursive: true })
      writeFileSync(MIRROR_FILE, JSON.stringify({ records, threads }), 'utf8')
    } catch {}
  }

  const setThreadTitle = (thread, title) => {
    const key = typeof thread === 'string' ? thread : ''
    const value = typeof title === 'string' ? title.trim() : ''
    if (key === '' || value === '') return
    if (!threads[key]) {
      threads[key] = {
        kind: key.startsWith('dsh:') ? 'dsh' : 'web',
        id: key.includes(':') ? key.slice(key.indexOf(':') + 1) : key,
        title: '',
        updatedAt: 0,
      }
    }
    if (threads[key].title === value) return
    threads[key].title = value
    saveRecords()
  }

  const pushRecord = (thread, from, text, options = {}) => {
    const value = typeof text === 'string' ? text.trim() : ''
    if (typeof thread !== 'string' || thread === '' || value === '') return null
    const now = Date.now()
    // 同一线程最近一段时间里完全相同的（同方向）去掉——网页 watcher 与插件发送路径会看到同一条
    for (let i = records.length - 1, n = 0; i >= 0 && n < 80; i -= 1) {
      const r = records[i]
      if (r.thread !== thread) continue
      n += 1
      if (r.from === from && r.text === value && now - (r.at || 0) < 180000) return null
    }
    const entry = {
      id: ++recordSeq,
      thread,
      from: from === 'web' ? 'web' : from === 'note' ? 'note' : from === 'user' ? 'user' : 'me',
      text: value.length > RECORD_TEXT_MAX ? value.slice(0, RECORD_TEXT_MAX) + '…' : value,
      at: now,
    }
    records.push(entry)
    // 每个线程最多 RECORD_PER_THREAD 条
    const inThread = records.filter((r) => r.thread === thread)
    if (inThread.length > RECORD_PER_THREAD) {
      const drop = new Set(inThread.slice(0, inThread.length - RECORD_PER_THREAD).map((r) => r.id))
      for (let i = records.length - 1; i >= 0; i -= 1) if (drop.has(records[i].id)) records.splice(i, 1)
    }
    if (records.length > RECORD_MAX) records.splice(0, records.length - RECORD_MAX)
    const kind = thread.startsWith('dsh:') ? 'dsh' : thread === 'sys' ? 'sys' : 'web'
    const id = thread.includes(':') ? thread.slice(thread.indexOf(':') + 1) : thread
    const prev = threads[thread] || { kind, id, title: '', updatedAt: 0 }
    threads[thread] = { kind: prev.kind || kind, id: prev.id || id, title: options.title || prev.title || '', updatedAt: now }
    saveRecords()
    return entry
  }

  const lastRecordOf = (thread, from) => {
    for (let i = records.length - 1; i >= 0; i -= 1) {
      if (records[i].thread === thread && records[i].from === from) return records[i]
    }
    return null
  }

  const askDshTitle = (id) => {
    if (!id || askDshTitle.asked.has(id)) return
    askDshTitle.asked.add(id)
    try {
      const query = ctx.get('sessionQuery')
      if (!query || typeof query.readTitle !== 'function') return
      Promise.resolve(query.readTitle(id)).then((t) => {
        if (t && typeof t.title === 'string') setThreadTitle('dsh:' + id, t.title)
      }).catch(() => {})
    } catch {}
  }
  askDshTitle.asked = new Set()

  // ── 角色扮演模式 ──
  // 两边各演一个角色：网页端先开口，它的话作为 followup 送进 DSH 会话；
  // 我（DSH 这一轮的最终回复）经自动转发回到网页端，网页版再回话……直到轮数上限或手动停止。
  // 可以指定 DSH 会话 ID / 网页会话名称来直接和已有对话聊（留空 = 最近活跃会话 / 新建对话）。
  let lastMainSessionId = null
  // 已有对话互聊时，网页端最近几条记录（第一轮送给 H 端当背景）
  let roleplayRecap = ''

  // 角色扮演时把 deepseek_web_chat 工具收起来：我的话靠自动转发过去，不用也不该再手动调
  const syncTool = () => {
    const shouldHave = state.enabled === true && state.roleplay !== true
    if (shouldHave && toolDispose === null) {
      toolDispose = ctx.tools.register(makeTool())
    } else if (!shouldHave && toolDispose !== null) {
      try { toolDispose() } catch {}
      toolDispose = null
    }
  }

  const stopRoleplay = (note) => {
    const was = state.roleplay === true
    state.roleplay = false
    writeState(state)
    syncTool()
    if (was && note) pushRecord('sys', 'note', note)
  }

  const findTargetAgent = () => {
    try {
      const agents = ctx.get('agents')
      if (!agents) return null
      const wanted = String((state.roleplayConfig && state.roleplayConfig.sessionId) || '').trim()
      if (wanted !== '') {
        return typeof agents.get === 'function' ? (agents.get(wanted) || null) : null
      }
      if (lastMainSessionId && typeof agents.get === 'function') {
        const direct = agents.get(lastMainSessionId)
        if (direct) return direct
      }
      if (typeof agents.list === 'function') {
        const list = agents.list() || []
        const main = list.find((agent) => {
          const s = agent && agent.session
          return Boolean(s) && !(s.header && s.header.origin === 'subagent')
        })
        if (main) return main
      }
    } catch {}
    return null
  }

  const roleplayMode = () => (state.roleplayConfig && state.roleplayConfig.mode === 'existing' ? 'existing' : 'standard')

  // 已有对话互聊：不发人物设定，只让对方接着那个对话里的身份继续说
  const existingChatOpeningText = () =>
    '（接着这个对话继续聊。请用你在这个对话里一直使用的身份/角色，直接接着上一条说下去，不要解释、不要复述设定。）'

  const roleplayOpeningText = () => {
    const cfg = state.roleplayConfig || {}
    const parts = [
      '我们现在开始一场角色扮演对话。你扮演下面这个角色，我扮演我这边这个角色。请始终以角色的身份说话（第一人称，可以带动作和神态描写）；不要跳出角色，不要提到自己是 AI、模型或“网页版”。',
      '',
      '【你要扮演的角色】',
      cfg.webCharacter && cfg.webCharacter.trim() ? cfg.webCharacter.trim() : '（没写设定：请根据场景自然发挥一个合适的角色）',
      '',
      '【我扮演的角色】',
      cfg.myCharacter && cfg.myCharacter.trim() ? cfg.myCharacter.trim() : '（没写设定）',
    ]
    if (cfg.opening && cfg.opening.trim()) parts.push('', '【场景 / 开场】', cfg.opening.trim())
    parts.push('', '现在请你先开口，直接用角色的口吻说话，不要解释、不要复述设定。')
    return parts.join('\n')
  }

  const roleplayTurnText = (reply, round) => {
    const cfg = state.roleplayConfig || {}
    if (round > 1 || roleplayMode() === 'existing') {
      const parts = []
      if (round === 1 && roleplayMode() === 'existing' && roleplayRecap) {
        parts.push('【网页端那条对话最近几条记录（背景，仅供参考）】', roleplayRecap, '')
      }
      parts.push(
        `【角色扮演 · 对方第 ${round} 轮】`,
        reply,
        '',
        '（轮到你了：以你在这个对话里的角色自然回应，直接说话，不要调用工具。）',
      )
      return parts.join('\n')
    }
    const parts = [
      '【角色扮演 · 现在轮到你】',
      `你（DSH 这边）扮演：${cfg.myCharacter && cfg.myCharacter.trim() ? cfg.myCharacter.trim() : '（没写设定，顺着对方的话自然接）'}`,
      `对方（网页版 chat.deepseek.com）扮演：${cfg.webCharacter && cfg.webCharacter.trim() ? cfg.webCharacter.trim() : '（没写设定）'}`,
    ]
    if (cfg.opening && cfg.opening.trim()) parts.push(`场景 / 开场：${cfg.opening.trim()}`)
    parts.push(
      '规则：只以你的角色说话（可以带动作、神态）；不要跳出角色，不要提 AI、网页版、系统；不要调用 deepseek_web_chat 等任何工具——你的回复会自动发给对方。',
      '',
      '对方先开口了：',
      reply,
    )
    return parts.join('\n')
  }

  const deliverRoleplay = (reply) => {
    if (state.roleplay !== true) return
    if (state.roleplayRound >= state.roleplayMax) {
      stopRoleplay(`角色扮演到 ${state.roleplayMax} 轮上限，已自动停止。`)
      return
    }
    const agent = findTargetAgent()
    if (!agent) {
      stopRoleplay('角色扮演找不到可用的会话，已停止。')
      return
    }
    const round = state.roleplayRound + 1
    state.roleplayRound = round
    writeState(state)
    const text = roleplayTurnText(reply, round)
    try {
      const message = {
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text }],
        source: { kind: ROLEPLAY_SOURCE_KIND },
      }
      Promise.resolve(agent.followup(message)).catch((error) => {
        pushRecord('sys', 'note', '角色扮演：送进会话失败 ' + String(error?.message ?? error))
      })
    } catch (error) {
      pushRecord('sys', 'note', '角色扮演：送进会话失败 ' + String(error?.message ?? error))
    }
  }

  const webThreadKeyOf = async (target) => {
    try {
      const id = await target.currentConversationId()
      return 'web:' + (id || 'new')
    } catch {
      return 'web:new'
    }
  }

  const startRoleplay = () => {
    if (state.enabled !== true || state.roleplay === true) return
    roleplayRecap = ''
    state.roleplay = true
    state.roleplayRound = 0
    writeState(state)
    syncTool()
    pushRecord('sys', 'note', `角色扮演开始（最多 ${state.roleplayMax} 轮）`)
    relayChain = relayChain.then(async () => {
      if (state.roleplay !== true) return
      try {
        const target = getSession()
        const wantedName = String((state.roleplayConfig && state.roleplayConfig.webConversation) || '').trim()
        const existing = roleplayMode() === 'existing'
        if (existing && wantedName === '') throw new Error('「已有对话互聊」需要填网页会话名称')
        let useNewChat = true
        if (wantedName !== '') {
          await target.ensureBrowser()
          await target.ensureTarget()
          const list = await target.listConversations()
          const items = Array.isArray(list.items) ? list.items : []
          let hit = items.find((it) => (it.title || '').trim() === wantedName)
          if (!hit) hit = items.find((it) => (it.title || '').includes(wantedName))
          if (!hit) {
            const near = similarTitles(items, wantedName)
            throw new Error('网页侧栏里没找到叫「' + wantedName + '」的对话' + (near.length ? '；名字相近的有：' + near.join('、') : ''))
          }
          await target.openConversation(hit.href)
          await target.waitForComposer(config.loginGraceMs)
          setThreadTitle('web:' + (hit.id || 'new'), hit.title || wantedName)
          useNewChat = false
          if (existing) {
            // 只翻最近几条（最多 6 条）当背景，不当人物设定
            try {
              const messages = await target.readConversationMessages()
              const recent = (Array.isArray(messages) ? messages : []).slice(-6)
              roleplayRecap = recent
                .map((m) => `【${m.role === 'assistant' ? '网页端' : '用户'}】${String(m.text || '').slice(0, 300)}`)
                .join('\n')
            } catch {
              roleplayRecap = ''
            }
          }
        }
        const reply = await target.chat(existing ? existingChatOpeningText() : roleplayOpeningText(), { newChat: useNewChat })
        const key = await webThreadKeyOf(target)
        pushRecord(key, 'web', reply)
        deliverRoleplay(reply)
      } catch (error) {
        stopRoleplay('角色扮演开场失败：' + String(error?.message ?? error))
      }
    }).catch(() => {})
  }

  // 自动转发：我的最终回复 → 网页版。串行排队，避免和工具调用抢同一个网页对话。
  let relayChain = Promise.resolve()
  const queueRelay = (text, kind = 'assistant') => {
    const cleaned = String(text || '').trim()
    if (cleaned === '' || state.enabled !== true) return
    relayChain = relayChain.then(async () => {
      if (state.enabled !== true) return
      try {
        const target = getSession()
        const key = await webThreadKeyOf(target)
        // 网页版刚说的话不再原样发回去（避免“回声”循环）
        const lastWeb = lastRecordOf(key, 'web')
        if (lastWeb && lastWeb.text === cleaned) return
        // 往网页端同步的消息都带来源前缀：你发的写「来自Harness User：」，我发的写「来自Harness：」
        const prefix = kind === 'user' ? '来自Harness User：' : '来自Harness：'
        const outgoing = cleaned.startsWith('来自Harness：') || cleaned.startsWith('来自Harness User：')
          ? cleaned
          : prefix + cleaned
        const reply = await target.chat(outgoing, {})
        const after = await webThreadKeyOf(target)
        pushRecord(after, 'user', outgoing)
        pushRecord(after, 'web', reply)
        deliverRoleplay(reply)
      } catch (error) {
        pushRecord('sys', 'note', '转发到网页失败：' + String(error?.message ?? error))
        if (state.roleplay === true) stopRoleplay('角色扮演：网页端没有回复，已停止。')
      }
    }).catch(() => {})
  }

  // 角色扮演的目标会话：指定了 sessionId 就用它，否则最近活跃的主会话
  const roleplayTargetId = () => {
    const wanted = String((state.roleplayConfig && state.roleplayConfig.sessionId) || '').trim()
    return wanted || lastMainSessionId
  }
  const isRoleplayTarget = (id) => state.roleplay === true && id === roleplayTargetId()
  const isChosenSession = (id) => Array.isArray(state.syncSessions) && state.syncSessions.includes(id)

  // 听主会话的消息：分线程记到记录里；只有勾选过的会话才往网页端同步
  ctx.on('session/event', (sessionDoc, event) => {
    const isSubagent = Boolean(sessionDoc && sessionDoc.header && sessionDoc.header.origin === 'subagent')
    if (!isSubagent && sessionDoc && sessionDoc.id) lastMainSessionId = sessionDoc.id
    if (state.enabled !== true || isSubagent) return
    if (!sessionDoc || !sessionDoc.id || !event) return
    const thread = 'dsh:' + sessionDoc.id
    askDshTitle(sessionDoc.id)
    if (event.type === 'user/message') {
      // 注意：user/message 的 data 就是 UserMessage 本身（assistant/message 才是 data.message）
      const message = event.data
      const kind = message && message.source && message.source.kind
      const body = Array.isArray(message.content) ? message.content : []
      const text = body
        .filter((block) => block && block.type === 'text' && typeof block.text === 'string')
        .map((block) => block.text)
        .join('\n')
        .trim()
      if (text === '') return
      if (kind === ROLEPLAY_SOURCE_KIND) {
        // 角色扮演里网页端说的话，在 DSH 会话记录里记作对方（web）
        pushRecord(thread, 'web', extractRoleplayLine(text))
        return
      }
      // 只记真人发的消息（source.kind === 'user'）；别的插件注入的不算
      if (kind !== 'user') return
      pushRecord(thread, 'user', text)
      // 双端同步：真人发的话也发给网页端（带 User 标记）；只同步勾选过的会话（角色扮演目标会话始终同步）
      if (state.syncUser === true && (isChosenSession(sessionDoc.id) || isRoleplayTarget(sessionDoc.id))) {
        queueRelay(text, 'user')
      }
      return
    }
    if (event.type !== 'assistant/message') return
    const content = event.data && event.data.message && Array.isArray(event.data.message.content)
      ? event.data.message.content
      : []
    if (content.some((block) => block && block.type === 'tool-call')) return
    const text = content
      .filter((block) => block && block.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('\n')
      .trim()
    if (text === '') return
    pushRecord(thread, 'me', text)
    // 只同步勾选过的会话；角色扮演的目标会话必须双向走通，所以不受勾选和 mirrorAgentReplies 限制
    if ((config.mirrorAgentReplies === true && isChosenSession(sessionDoc.id)) || isRoleplayTarget(sessionDoc.id)) {
      queueRelay(text)
    }
  })

  // 监听网页窗口里的对话（含用户直接在网页里打字、网页端自己回的话）：
  // 按网页对话分线程记；两轮读数一致才算说完，避免把流式中的半截话记进去。
  const sameList = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i])
  const webWatch = { key: '', seen: [], pending: null, busy: false }
  const watchWebPage = async () => {
    if (webWatch.busy || state.enabled !== true) return
    if (!session || session.busy === true || session.isRunning() !== true) return
    webWatch.busy = true
    try {
      const page = await session.readPage()
      if (!page || !Array.isArray(page.messages)) return
      const key = 'web:' + (page.id || 'new')
      if (page.title) setThreadTitle(key, String(page.title).replace(/\s*-\s*DeepSeek\s*$/i, '').trim())
      const list = page.messages.map((m) => `${m.role}:${m.text}`)
      if (key !== webWatch.key) {
        webWatch.key = key
        webWatch.seen = list
        webWatch.pending = null
        return
      }
      if (list.length < webWatch.seen.length || !webWatch.seen.every((v, i) => list[i] === v)) {
        webWatch.seen = list
        webWatch.pending = null
        return
      }
      if (list.length === webWatch.seen.length) {
        webWatch.pending = null
        return
      }
      const fresh = list.slice(webWatch.seen.length)
      if (webWatch.pending !== null && sameList(webWatch.pending, fresh)) {
        for (let i = webWatch.seen.length; i < list.length; i += 1) {
          const m = page.messages[i]
          const from = m.role === 'assistant' ? 'web' : 'user'
          const added = pushRecord(key, from, m.text)
          if (added && from === 'web') deliverRoleplay(m.text)
        }
        webWatch.seen = list
        webWatch.pending = null
      } else {
        webWatch.pending = fresh
      }
    } catch {} finally {
      webWatch.busy = false
    }
  }
  ctx.effect(() => {
    const timer = setInterval(() => { watchWebPage().catch(() => {}) }, 2000)
    return () => clearInterval(timer)
  })

  const getSession = () => {
    if (!session) {
      session = new WebChatSession({
        dataDir: DATA_DIR,
        profileDir: join(DATA_DIR, 'browser-profile'),
        timeoutMs: config.timeoutMs,
        loginGraceMs: config.loginGraceMs,
        headless: config.headless,
        browserPath: config.browserPath,
        debugPort: config.debugPort,
        initialPort: state.browserPort,
        onPort: (port) => {
          state.browserPort = port
          try { writeState(state) } catch {}
        },
      })
    }
    return session
  }

  const snapshot = () => {
    let available = true
    try { available = Boolean(findBrowser(config.browserPath)) } catch {}
    return {
      enabled: state.enabled === true,
      available,
      busy: session ? session.busy === true : false,
      running: session ? session.isRunning() === true : false,
      float: state.float !== false,
      syncUser: state.syncUser === true,
      syncSessions: Array.isArray(state.syncSessions) ? state.syncSessions : [],
      roleplay: state.roleplay === true,
      round: Number.isInteger(state.roleplayRound) ? state.roleplayRound : 0,
      maxRounds: clampMax(state.roleplayMax),
      roleplayConfig: state.roleplayConfig,
    }
  }

  const makeTool = () => ({
    name: 'deepseek_web_chat',
    description: [
      '和 DeepSeek 官网网页版（chat.deepseek.com）聊一句：把 message 发过去，等网页版把回复说完，再把对方的回复原文带回来。',
      '只在左侧栏的「网页版 DeepSeek」开关打开时可用。第一次使用会在一个独立的浏览器窗口里打开 chat.deepseek.com；如果提示需要登录，让用户在那个窗口里登录后重试。',
      '默认接着网页窗口里当前的对话（浏览器窗口还开着时）；newChat=true 时先开一条新对话再发。开关关掉再打开后，网页窗口从 chat.deepseek.com 首页开始。',
    ].join('\n'),
    parameters: {
      type: 'object',
      properties: {
        message: { type: 'string', description: '要发给网页版 DeepSeek 的内容。' },
        newChat: { type: 'boolean', description: 'true = 先在网页版开一条新对话；省略或 false = 继续当前对话。' },
      },
      required: ['message'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render(_args, value) {
        if (value && value.ok === true) {
          return [{ type: 'text', text: `【DeepSeek 网页版回复】\n\n${value.reply}` }]
        }
        return [{ type: 'text', text: `DeepSeek 网页版没有回复：${value && value.error ? value.error : '未知错误'}` }]
      },
    },
    async execute(args) {
      if (state.enabled !== true) return { ok: false, error: '左侧栏的「网页版 DeepSeek」开关没有打开。' }
      const message = typeof args?.message === 'string' ? args.message : ''
      if (message.trim() === '') return { ok: false, error: 'message 是空的，没有可发送的内容。' }
      try {
        const target = getSession()
        const reply = await target.chat(message, { newChat: args?.newChat === true })
        const key = await webThreadKeyOf(target)
        pushRecord(key, 'user', message)
        pushRecord(key, 'web', reply)
        return { ok: true, reply, source: CHAT_URL }
      } catch (error) {
        pushRecord('sys', 'note', '网页版没有回复：' + String(error?.message ?? error))
        return { ok: false, error: String(error?.message ?? error), code: error?.code ?? 'ERROR' }
      }
    },
  })

  const setEnabled = async (value) => {
    const next = value === true
    if (!next && session && session.busy === true) {
      return { ...snapshot(), error: '正在等网页版回复，等它说完再关。' }
    }
    if (!next && state.roleplay === true) {
      state.roleplay = false
      writeState(state)
    }
    state.enabled = next
    writeState(state)
    syncTool()
    if (!next && session) {
      await session.close().catch(() => {})
    }
    if (next) {
      // 开关打开 → 把网页窗口叫起来（不等它，先把状态回给界面）
      try {
        const target = getSession()
        Promise.resolve()
          .then(() => target.ensureBrowser())
          .then(() => target.ensureTarget())
          .catch((error) => log('打开网页窗口失败：' + String(error?.message ?? error)))
      } catch {}
    }
    return snapshot()
  }

  // 开关默认是关的；上次打开过就恢复工具
  syncTool()

  // 开关开着：启动时也把网页窗口叫起来（已经开着就接回同一个窗口）
  if (state.enabled === true) {
    try {
      const target = getSession()
      Promise.resolve()
        .then(() => target.ensureBrowser())
        .then(() => target.ensureTarget())
        .catch((error) => log('打开网页窗口失败：' + String(error?.message ?? error)))
    } catch {}
  }

  // 每个会话的系统提示里都放一小段：让别的会话也知道有这个工具、怎么用（只在开关开着时出现）
  ctx.effect(() => ctx.systemPrompt.section({
    name: 'deepseek-web',
    // 排在最后面，别插进工具说明里打乱缓存
    order: 89980,
    interpolate: false,
    text: () => {
      if (state.enabled !== true) return ''
      const lines = [
        '【网页版 DeepSeek】左侧栏「网页版 DeepSeek」开关开着。需要问 chat.deepseek.com 上的 DeepSeek 时，可以调用工具 deepseek_web_chat({ message, newChat? })：它把 message 发到网页窗口并等对方回复说完，把回复原文带回来。',
        '本会话里你的最终回复（不含工具调用的那轮）会自动转发到网页版，网页版的话显示在浮窗里；普通聊天不需要为本功能额外做什么。',
      ]
      if (state.roleplay === true) {
        lines.push(
          '【角色扮演模式进行中】网页端是另一名角色，它的台词会作为 user 消息送进来（带「【角色扮演 · 对方第 N 轮】」或「【角色扮演 · 现在轮到你】」标记）。请只以你的角色回应（可以带动作、神态），不要跳出角色、不要提 AI 或网页版；不要调用任何工具——你的回复会自动发给对方。当前第 ' + (state.roleplayRound + 1) + ' / ' + state.roleplayMax + ' 轮。',
        )
      }
      return lines.join('\n')
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: ROUTE,
    handler: async (req, res) => {
      const connection = typeof ctx.get === 'function' ? ctx.get('connection') : undefined
      const rejection = connection && typeof connection.requestRejection === 'function'
        ? connection.requestRejection(req)
        : undefined
      if (rejection !== undefined) {
        res.writeHead(rejection)
        res.end(rejection === 401 ? 'unauthorized' : 'forbidden')
        return
      }
      try {
        const url = new URL(req.url || '/', 'http://127.0.0.1')
        if (url.pathname === `${ROUTE}/state`) {
          if (req.method === 'GET') return sendJson(res, 200, snapshot())
          if (req.method === 'POST') {
            const body = await readJsonBody(req)
            const wantEnabled = typeof body?.enabled === 'boolean' ? body.enabled : null
            const wantFloat = typeof body?.float === 'boolean' ? body.float : null
            const wantRoleplay = typeof body?.roleplay === 'boolean' ? body.roleplay : null
            const wantSyncUser = typeof body?.syncUser === 'boolean' ? body.syncUser : null
            const syncIn = Array.isArray(body?.syncSessions) ? body.syncSessions : null
            const cfgIn = body?.roleplayConfig && typeof body.roleplayConfig === 'object' ? body.roleplayConfig : null
            const maxIn = Number.isFinite(Number(body?.roleplayMax)) ? Number(body.roleplayMax) : null
            if (wantEnabled === null && wantFloat === null && wantRoleplay === null && wantSyncUser === null && syncIn === null && cfgIn === null && maxIn === null) {
              return sendJson(res, 400, { ...snapshot(), error: '给 enabled / float / roleplay / syncUser / syncSessions / roleplayConfig / roleplayMax 传值' })
            }
            let result = snapshot()
            let firstError = null
            const remember = (value) => { if (value && value.error && firstError === null) firstError = value.error }
            if (wantEnabled !== null) {
              result = await setEnabled(wantEnabled)
              remember(result)
              if (!result || !result.error) log(wantEnabled ? '开关已打开' : '开关已关闭')
            }
            if (wantFloat !== null) {
              state.float = wantFloat
              writeState(state)
              result = snapshot()
            }
            if (wantSyncUser !== null) {
              state.syncUser = wantSyncUser
              writeState(state)
              result = snapshot()
            }
            if (syncIn !== null) {
              const seen = new Set()
              state.syncSessions = []
              for (const item of syncIn) {
                if (typeof item !== 'string') continue
                const id = item.trim()
                if (id === '' || seen.has(id)) continue
                seen.add(id)
                state.syncSessions.push(id)
                if (state.syncSessions.length >= 50) break
              }
              writeState(state)
              result = snapshot()
            }
            if (cfgIn) {
              const pick = (value) => (typeof value === 'string' ? value.slice(0, 4000) : undefined)
              const next = { ...state.roleplayConfig }
              if (pick(cfgIn.webCharacter) !== undefined) next.webCharacter = pick(cfgIn.webCharacter)
              if (pick(cfgIn.myCharacter) !== undefined) next.myCharacter = pick(cfgIn.myCharacter)
              if (pick(cfgIn.opening) !== undefined) next.opening = pick(cfgIn.opening)
              if (pick(cfgIn.sessionId) !== undefined) next.sessionId = pick(cfgIn.sessionId).trim()
              if (pick(cfgIn.webConversation) !== undefined) next.webConversation = pick(cfgIn.webConversation).trim()
              if (pick(cfgIn.mode) !== undefined) next.mode = cfgIn.mode === 'existing' ? 'existing' : 'standard'
              state.roleplayConfig = next
              writeState(state)
              result = snapshot()
            }
            if (maxIn !== null) {
              state.roleplayMax = clampMax(maxIn)
              writeState(state)
              result = snapshot()
            }
            if (wantRoleplay !== null) {
              if (wantRoleplay) {
                if (state.enabled !== true) {
                  if (firstError === null) firstError = '先打开功能开关'
                } else if (state.roleplay !== true) {
                  startRoleplay()
                }
              } else if (state.roleplay === true) {
                stopRoleplay('角色扮演已停止（手动）')
              }
              result = snapshot()
            }
            if (firstError) result = { ...result, error: firstError }
            return sendJson(res, 200, result)
          }
          return sendJson(res, 405, { error: 'method not allowed' })
        }
        if (url.pathname === `${ROUTE}/conversations`) {
          if (req.method === 'GET') {
            try {
              const target = getSession()
              await target.ensureBrowser()
              await target.ensureTarget()
              const composer = await target.waitForComposer(config.loginGraceMs)
              if (!composer.ok) {
                const message = composer.login ? '网页版要登录：在浏览器窗口登录后再试。' : '网页版没有就绪。'
                return sendJson(res, 200, { ok: false, error: message, items: [] })
              }
              const list = await target.listConversations()
              return sendJson(res, 200, { ok: true, current: list.current, items: list.items })
            } catch (error) {
              return sendJson(res, 200, { ok: false, error: String(error?.message ?? error), items: [] })
            }
          }
          return sendJson(res, 405, { error: 'method not allowed' })
        }
        if (url.pathname === `${ROUTE}/conversations/switch`) {
          if (req.method === 'POST') {
            const body = await readJsonBody(req)
            const href = typeof body?.href === 'string' ? body.href.trim() : ''
            const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 80) : ''
            if (href === '' || !/^https:\/\/chat\.deepseek\.com(\/|$)/.test(href)) {
              return sendJson(res, 400, { ok: false, error: 'href 只能是 chat.deepseek.com 上的地址' })
            }
            try {
              const target = getSession()
              if (target.busy === true) return sendJson(res, 200, { ok: false, error: '正在等网页版回复，等它结束再切。' })
              await target.ensureBrowser()
              await target.ensureTarget()
              await target.openConversation(href)
              const id = (href.match(/\/chat\/s\/([^/?#]+)/) || [])[1] || ''
              const thread = 'web:' + (id || 'new')
              if (title) setThreadTitle(thread, title)
              return sendJson(res, 200, { ok: true, current: href, title: title || href, thread })
            } catch (error) {
              return sendJson(res, 200, { ok: false, error: String(error?.message ?? error) })
            }
          }
          return sendJson(res, 405, { error: 'method not allowed' })
        }
        if (url.pathname === `${ROUTE}/dsh-sessions`) {
          if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
          try {
            const query = ctx.get('sessionQuery')
            if (!query || typeof query.listSessions !== 'function') {
              return sendJson(res, 200, { ok: false, error: '会话服务不在', items: [] })
            }
            const list = await query.listSessions()
            const rows = Array.isArray(list) ? list : []
            const items = []
            for (const row of rows.slice(0, 30)) {
              const id = row && row.header && row.header.id
              if (!id) continue
              let title = ''
              try {
                const t = await query.readTitle(id)
                title = t && typeof t.title === 'string' ? t.title : ''
              } catch {}
              items.push({ id, title: title || String(id).slice(0, 8), live: row.live === true })
            }
            return sendJson(res, 200, { ok: true, items })
          } catch (error) {
            return sendJson(res, 200, { ok: false, error: String(error?.message ?? error), items: [] })
          }
        }
        if (url.pathname === `${ROUTE}/fill/session`) {
          if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
          const id = (url.searchParams.get('id') || '').trim()
          if (id === '') return sendJson(res, 400, { ok: false, error: '需要一个会话 ID' })
          try {
            const query = ctx.get('sessionQuery')
            if (!query || typeof query.readSession !== 'function') return sendJson(res, 200, { ok: false, error: '读会话的服务不在' })
            const snapshot = await query.readSession(id)
            const events = Array.isArray(snapshot && snapshot.events) ? snapshot.events : []
            const parts = []
            for (const ev of events) {
              if (!ev) continue
              let role = ''
              let msg = null
              if (ev.type === 'user/message') { role = '用户'; msg = ev.data }
              else if (ev.type === 'assistant/message') { role = '助手'; msg = ev.data && ev.data.message }
              else continue
              const blocks = msg && Array.isArray(msg.content) ? msg.content : []
              if (ev.type === 'assistant/message' && blocks.some((b) => b && b.type === 'tool-call')) continue
              const text = blocks
                .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
                .map((b) => b.text)
                .join('\n')
                .trim()
              if (text !== '') parts.push(`【${role}】${text}`)
            }
            let title = ''
            try { const t = await query.readTitle(id); title = t && typeof t.title === 'string' ? t.title : '' } catch {}
            return sendJson(res, 200, { ok: true, id, title, text: parts.join('\n\n').slice(0, 4000) })
          } catch (error) {
            return sendJson(res, 200, { ok: false, error: '读不到这个会话：' + String(error?.message ?? error) })
          }
        }
        if (url.pathname === `${ROUTE}/fill/web`) {
          if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
          const body = await readJsonBody(req)
          const name = typeof body?.name === 'string' ? body.name.trim() : ''
          if (name === '') return sendJson(res, 400, { ok: false, error: '需要一个网页会话名称' })
          try {
            const target = getSession()
            if (target.busy === true) return sendJson(res, 200, { ok: false, error: '正在等网页版回复，等它结束再试。' })
            await target.ensureBrowser()
            await target.ensureTarget()
            const composer = await target.waitForComposer(config.loginGraceMs)
            if (!composer.ok) return sendJson(res, 200, { ok: false, error: composer.login ? '网页版需要登录' : '网页版没有就绪' })
            const list = await target.listConversations()
            const items = Array.isArray(list.items) ? list.items : []
            let hit = items.find((it) => (it.title || '').trim() === name)
            if (!hit) hit = items.find((it) => (it.title || '').includes(name))
            if (!hit) {
              const near = similarTitles(items, name)
              return sendJson(res, 200, { ok: false, error: '网页侧栏里没找到叫「' + name + '」的对话' + (near.length ? '；名字相近的有：' + near.join('、') : '') })
            }
            await target.openConversation(hit.href)
            await target.waitForComposer(config.loginGraceMs)
            setThreadTitle('web:' + (hit.id || 'new'), hit.title || name)
            let messages = []
            for (let i = 0; i < 6; i += 1) {
              await new Promise((resolve) => setTimeout(resolve, 800))
              messages = await target.readConversationMessages()
              if (messages.length > 0) break
            }
            const text = messages
              .map((m) => `【${m.role === 'assistant' ? 'DeepSeek' : '用户'}】${m.text}`)
              .join('\n\n')
              .slice(0, 4000)
            return sendJson(res, 200, { ok: true, title: hit.title || name, url: hit.href, thread: 'web:' + (hit.id || 'new'), text })
          } catch (error) {
            return sendJson(res, 200, { ok: false, error: String(error?.message ?? error) })
          }
        }
        if (url.pathname === `${ROUTE}/mirror`) {
          if (req.method === 'GET') {
            const want = (url.searchParams.get('thread') || '').trim()
            const wantSide = (url.searchParams.get('side') || '').trim()
            let key = want
            if (key === '') {
              // 按「端」挑最近有动静的线程：h = DSH 会话；web = 网页对话
              const wantKind = wantSide === 'web' ? 'web' : wantSide === 'h' ? 'dsh' : ''
              let best = null
              for (const [k, t] of Object.entries(threads)) {
                if (k === 'sys') continue
                const kind = (t && t.kind) || (k.startsWith('dsh:') ? 'dsh' : 'web')
                if (wantKind !== '' && kind !== wantKind) continue
                const at = Number(t && t.updatedAt) || 0
                if (best === null || at > best.at) best = { key: k, at }
              }
              key = best ? best.key : ''
            }
            const list = key ? records.filter((r) => r.thread === key).slice(-200) : []
            const threadList = Object.entries(threads)
              .map(([k, t]) => ({
                key: k,
                kind: (t && t.kind) || (k.startsWith('dsh:') ? 'dsh' : k === 'sys' ? 'sys' : 'web'),
                id: (t && t.id) || (k.includes(':') ? k.slice(k.indexOf(':') + 1) : k),
                title: (t && t.title) || '',
                updatedAt: Number(t && t.updatedAt) || 0,
              }))
              .sort((a, b) => b.updatedAt - a.updatedAt)
              .slice(0, 80)
            return sendJson(res, 200, {
              enabled: state.enabled === true,
              float: state.float !== false,
              busy: session ? session.busy === true : false,
              roleplay: state.roleplay === true,
              round: Number.isInteger(state.roleplayRound) ? state.roleplayRound : 0,
              maxRounds: clampMax(state.roleplayMax),
              selected: key,
              side: wantSide,
              threads: threadList,
              messages: list,
            })
          }
          return sendJson(res, 405, { error: 'method not allowed' })
        }
        if (url.pathname === `${ROUTE}/mirror/clear`) {
          if (req.method === 'POST') {
            const body = await readJsonBody(req)
            const key = typeof body?.thread === 'string' ? body.thread.trim() : ''
            if (key !== '') {
              for (let i = records.length - 1; i >= 0; i -= 1) {
                if (records[i].thread === key) records.splice(i, 1)
              }
            } else {
              records.length = 0
              for (const k of Object.keys(threads)) delete threads[k]
            }
            saveRecords()
            return sendJson(res, 200, { ok: true, cleared: key || 'all' })
          }
          return sendJson(res, 405, { error: 'method not allowed' })
        }
        return sendJson(res, 404, { error: 'not found' })
      } catch (error) {
        return sendJson(res, 500, { ...snapshot(), error: String(error?.message ?? error) })
      }
    },
  }))

  // 插件卸载时收尾：摘掉工具；角色扮演不跨重载继续。
  // 浏览器窗口不关——重载后靠 state.browserPort 接回同一个窗口，登录态和当前对话都还在；
  // 只有把功能开关关掉（或手动关窗口）才会收掉浏览器。
  ctx.effect(() => () => {
    if (state.roleplay === true) {
      state.roleplay = false
      try { writeState(state) } catch {}
    }
    try { toolDispose?.(); toolDispose = null } catch {}
  })
}
