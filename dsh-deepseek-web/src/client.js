/**
 * 网页版 DeepSeek 对话 —— 客户端半边。
 *
 * 1. 左侧栏底部（Settings 旁边）一个快捷开关
 * 2. 左侧栏的一个独立页面面板：功能开关、浮窗显示开关、浮窗位置重置、清空记录
 * 3. 右下角的对话浮窗：可拖动、可调整大小，位置大小记在 localStorage
 *
 * 开关状态和浮窗开关存在 Host 那边（/dsh-deepseek-web/state）；
 * 关掉功能开关后智能体的 deepseek_web_chat 工具会被摘掉。
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-deepseek-web',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'deepseekWeb'
    const BASE = '/dsh-deepseek-web'
    const PANEL_ID = 'deepseek-web'
    const RECT_KEY = 'dsh-deepseek-web.float.rect'
    const OPEN_KEY = 'dsh-deepseek-web.mirror.open'
    const RESET_EVENT = 'dsh-deepseek-web:reset-float'
    const SIDE_KEY = 'dsh-deepseek-web.side'
    const SIDE_EVENT = 'dsh-deepseek-web:side'
    const MIN_W = 240
    const MIN_H = 150

    const zh = {
      label: '网页版 DeepSeek',
      on: '网页版 DeepSeek：开（点击关闭）',
      off: '网页版 DeepSeek：关（点击打开）',
      unavailable: '没有找到可用的 Edge 或 Chrome 浏览器',
      saving: '正在保存…',
      starting: '已开启 · 智能体调用时打开浏览器',
      connected: '已开启 · 浏览器已连接',
      waiting: '已开启 · 等待网页版回复…',
      closing: '正在保存…',
      mirrorTitle: '网页版 DeepSeek ⇄ 我',
      mirrorOpen: '网页版 DeepSeek 对话浮窗',
      mirrorEmpty: '还没有对话。打开开关后，网页版的话和我说的话会在这里冒出来。',
      mirrorClear: '清空',
      mirrorCollapse: '收起',
      mirrorExpand: '展开浮窗',
      mirrorMe: '我',
      mirrorWeb: '网页版 DeepSeek',
      mirrorUser: '你',
      mirrorNote: '提示',
      mirrorConvs: '对话框',
      convNew: '新建对话',
      convLoading: '正在读取网页里的对话…',
      convEmpty: '网页侧栏里没找到对话',
      convFailed: '读取或切换对话失败',
      convFollow: '跟随最近有动静的对话',
      convDshGroup: 'Harness 会话',
      convWebGroup: '网页端对话',
      sideH: 'H 端',
      sideWeb: 'Web 端',
      panelSide: '浮窗看哪边',
      panelSideDesc: '浮窗固定看 H 端（DSH 会话）或 Web 端（网页版对话）的聊天记录；浮窗上也有同样的切换键。',
      panelSyncSessions: '同步到网页端的会话（可多选）',
      panelSyncSessionsDesc: '只有勾选的 Harness 会话才会把消息同步给网页版（我的回复，以及双端同步时你说的话）；一条都不选就不自动同步。角色扮演的目标会话始终会同步。',
      panelSyncPick: '点击选择会话…',
      panelSyncPicked: '已选 ',
      panelSyncPickedUnit: ' 个会话',
      mirrorClearFailed: '清空失败',
      // 独立页面面板
      panelTitle: '网页版 DeepSeek',
      panelDesc: '让智能体和 chat.deepseek.com 的网页版 DeepSeek 对话。网页版的话和我说的话显示在右下角的小浮窗里。',
      panelMain: '功能开关',
      panelMainDesc: '打开后，智能体多出 deepseek_web_chat 工具，我的最终回复也会自动发到网页版。',
      panelFloat: '显示对话浮窗',
      panelFloatDesc: '右下角的小对话窗。拖标题栏移动，拖右下角调整大小。关掉后只是不显示，记录还在。',
      panelReset: '重置浮窗位置和大小',
      panelResetDesc: '拖乱了、缩太小了，恢复默认的位置和大小。',
      panelResetDone: '浮窗位置和大小已重置。',
      panelClear: '清空浮窗记录',
      panelClearDesc: '只清空浮窗里的历史记录，不影响网页版里已有的对话。',
      panelCleared: '浮窗记录已清空。',
      panelNote: '左侧栏底部的快捷开关和这里是同一份状态。',
      panelStatus: '状态：',
      panelStatusOff: '已关闭',
      panelStatusStarting: '已开启 · 智能体调用时打开浏览器',
      panelStatusConnected: '已开启 · 浏览器已连接',
      panelStatusWaiting: '已开启 · 等待网页版回复…',
      panelStatusUnavailable: '没有找到可用的 Edge 或 Chrome 浏览器',
      floatHint: '拖动标题栏移动，拖右下角调整大小',
      floatResize: '拖动调整大小',
      // 角色扮演模式
      rpTitle: '角色扮演模式',
      rpIntro: '两边各演一个角色，在网页端和这边来回对话：网页端先说，它的话会作为新消息送到这边的会话里，我按角色回应，回复再自动发给网页端，直到最大轮数或手动停止。',
      rpStatusOff: '未开启',
      rpStatusOn: '进行中',
      rpRoundPrefix: '第 ',
      rpRoundSuffix: ' 轮',
      rpWebChar: '网页端角色设定',
      rpWebCharDesc: '网页版 DeepSeek 扮演谁：身份、性格、说话方式……',
      rpMyChar: '我这边角色设定',
      rpMyCharDesc: 'DSH 这边扮演谁。开始后我会按这个角色回应对方。',
      rpOpening: '场景 / 开场（可选）',
      rpOpeningDesc: '世界背景、两人关系、开场情境……',
      rpMax: '单次聊天上限',
      rpMaxDesc: '网页端每说一句算一轮，到上限自动停（1–50）。',
      rpModeExisting: '已有对话互聊',
      rpModeExistingDesc: '打开后不用填人物设定：填网页会话名称和 Harness 会话 ID，两边已有的对话角色直接接着聊（会翻网页端最近几条记录给 H 端当背景）。',
      rpSessionIdExistingDesc: '填 DSH 会话 ID，角色扮演的消息只送进这个会话；留空 = 最近活跃的主会话。',
      rpSyncUser: '双端同步我发的消息',
      rpSyncUserDesc: '开着时，你在这里发的消息也会发给网页版 DeepSeek（两边都看得到）。',
      rpStart: '开始角色扮演',
      rpStop: '停止',
      rpHint: '开始后网页端先开口，两边的话会自动来回，不用调用工具。',
      rpStarted: '角色扮演已开始。',
      rpStopped: '角色扮演已停止。',
      rpNeedEnabled: '先打开功能开关，再开始角色扮演。',
      rpRoundTag: '角色扮演',
      rpFill: '补齐',
      rpFilling: '补齐中…',
      rpSessionId: 'Harness 会话 ID（留空=最近活跃会话）',
      rpSessionIdHint: '填 DSH 会话 ID（点补齐读设定）；开始角色扮演时也发给这个会话',
      rpPickWebConv: '点击选择网页会话…',
      rpWebName: '网页会话名称（留空=新建对话）',
      rpWebNameHint: '填网页对话名（点补齐读设定）；开始角色扮演时直接在这个对话里继续',
      rpFilled: '已补齐设定。',
      rpFillFailed: '补齐失败',
    }
    const en = {
      label: 'Web DeepSeek',
      on: 'Web DeepSeek: on (click to turn off)',
      off: 'Web DeepSeek: off (click to turn on)',
      unavailable: 'No usable Edge or Chrome browser found',
      saving: 'Saving…',
      starting: 'On · browser opens when the agent calls it',
      connected: 'On · browser connected',
      waiting: 'On · waiting for the web reply…',
      closing: 'Saving…',
      mirrorTitle: 'Web DeepSeek ⇄ Me',
      mirrorOpen: 'Web DeepSeek chat bubble',
      mirrorEmpty: 'No messages yet. Once the switch is on, what the web DeepSeek says and what I say show up here.',
      mirrorClear: 'Clear',
      mirrorCollapse: 'Collapse',
      mirrorExpand: 'Expand the bubble',
      mirrorMe: 'Me',
      mirrorWeb: 'Web DeepSeek',
      mirrorUser: 'You',
      mirrorNote: 'Note',
      mirrorConvs: 'Chats',
      convNew: 'New chat',
      convLoading: 'Reading chats from the web page…',
      convEmpty: 'No chats found in the web sidebar',
      convFailed: 'Could not read or switch chats',
      convFollow: 'Follow the latest active chat',
      convDshGroup: 'Harness sessions',
      convWebGroup: 'Web conversations',
      sideH: 'H side',
      sideWeb: 'Web side',
      panelSide: 'Float shows',
      panelSideDesc: 'The float shows the chat history of the H side (DSH session) or the Web side (web conversation); the same switch is on the float.',
      panelSyncSessions: 'Sessions synced to the web (multi-select)',
      panelSyncSessionsDesc: 'Only the checked Harness sessions send messages to the web side (my replies and, with the sync switch on, your messages). Choose none to turn automatic syncing off. The roleplay target session is always synced.',
      panelSyncPick: 'Click to choose sessions…',
      panelSyncPicked: 'Selected ',
      panelSyncPickedUnit: ' session(s)',
      mirrorClearFailed: 'Could not clear',
      panelTitle: 'Web DeepSeek',
      panelDesc: 'Let the agent chat with DeepSeek on chat.deepseek.com. What the web side says and what I say show up in a small floating dialog in the lower-right corner.',
      panelMain: 'Feature switch',
      panelMainDesc: 'When on, the agent gets the deepseek_web_chat tool and my final replies are sent to the web page automatically.',
      panelFloat: 'Show the chat bubble',
      panelFloatDesc: 'The small dialog in the lower-right corner. Drag the title bar to move it, drag the bottom-right corner to resize. Turning it off hides it only; the history stays.',
      panelReset: 'Reset bubble position and size',
      panelResetDesc: 'Restores the default position and size after moving or shrinking it.',
      panelResetDone: 'Bubble position and size reset.',
      panelClear: 'Clear bubble history',
      panelClearDesc: 'Clears only the bubble history; the conversation on the web page is not touched.',
      panelCleared: 'Bubble history cleared.',
      panelNote: 'The quick switch at the bottom of the sidebar shares this state.',
      panelStatus: 'Status: ',
      panelStatusOff: 'Off',
      panelStatusStarting: 'On · browser opens when the agent calls it',
      panelStatusConnected: 'On · browser connected',
      panelStatusWaiting: 'On · waiting for the web reply…',
      panelStatusUnavailable: 'No usable Edge or Chrome browser found',
      floatHint: 'Drag the title bar to move; drag the bottom-right corner to resize',
      floatResize: 'Drag to resize',
      rpTitle: 'Roleplay mode',
      rpIntro: 'Each side plays a character and talks back and forth: the web side speaks first, its line arrives in this session as a new message, I answer in character and the reply goes back to the web side, until the turn limit or a manual stop.',
      rpStatusOff: 'Off',
      rpStatusOn: 'Running',
      rpRoundPrefix: 'turn ',
      rpRoundSuffix: '',
      rpWebChar: 'Web-side character',
      rpWebCharDesc: 'Who the web DeepSeek plays: identity, temperament, way of speaking…',
      rpMyChar: 'My character (DSH side)',
      rpMyCharDesc: 'Who the DSH side plays. I answer the other character as this role.',
      rpOpening: 'Scene / opening (optional)',
      rpOpeningDesc: 'Setting, relationship, how it starts…',
      rpMax: 'Max turns per run',
      rpMaxDesc: 'One web line counts as one turn; stops automatically at the limit (1–50).',
      rpModeExisting: 'Chat between existing conversations',
      rpModeExistingDesc: 'When on, no character settings are needed: give the web conversation name and the Harness session ID and both existing characters continue chatting (a few recent web messages are read as background for the H side).',
      rpSessionIdExistingDesc: 'DSH session ID — roleplay messages go only to this session; blank = the most recently active session.',
      rpSyncUser: 'Mirror my messages to the web side',
      rpSyncUserDesc: 'When on, messages you send here are also sent to the web DeepSeek (both sides see them).',
      rpStart: 'Start roleplay',
      rpStop: 'Stop',
      rpHint: 'The web side speaks first; lines go back and forth automatically, no tool call needed.',
      rpStarted: 'Roleplay started.',
      rpStopped: 'Roleplay stopped.',
      rpNeedEnabled: 'Turn on the feature switch first, then start roleplay.',
      rpRoundTag: 'Roleplay',
      rpFill: 'Fill',
      rpFilling: 'Filling…',
      rpSessionId: 'Harness session ID (blank = most recent session)',
      rpSessionIdHint: 'Paste a DSH session ID (Fill reads it); roleplay also sends to this session',
      rpPickWebConv: 'Click to pick a web conversation…',
      rpWebName: 'Web conversation name (blank = new chat)',
      rpWebNameHint: 'Type a web chat title (Fill reads it); roleplay continues in this very conversation',
      rpFilled: 'Character fields filled.',
      rpFillFailed: 'Fill failed',
    }

    const translate = (ctx, key) => {
      try {
        if (ctx.locale && typeof ctx.locale.bind === 'function') return ctx.locale.bind(NS)(key)
      } catch {}
      return zh[key] || key
    }

    /** 共享的 /state：enabled / float / available / busy / running。被开关、页面面板复用。 */
    function useBridgeState() {
      const [state, setState] = React.useState(null)
      const [error, setError] = React.useState('')

      const load = React.useCallback((signal) => {
        return fetch(BASE + '/state', { cache: 'no-store', signal })
          .then((res) => res.json())
          .then((next) => {
            if (next && typeof next === 'object') setState(next)
            setError('')
            return next
          })
      }, [])

      const enabled = Boolean(state && state.enabled === true)

      React.useEffect(() => {
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null
        let alive = true
        load(ctrl ? ctrl.signal : undefined).catch((e) => {
          if (alive) setError(String((e && e.message) || e))
        })
        return () => {
          alive = false
          if (ctrl) ctrl.abort()
        }
      }, [load])

      React.useEffect(() => {
        const timer = setInterval(() => {
          load().catch(() => {})
        }, enabled ? 2500 : 4000)
        return () => clearInterval(timer)
      }, [enabled, load])

      const save = React.useCallback(async (patch) => {
        setError('')
        try {
          const res = await fetch(BASE + '/state', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(patch),
          })
          const next = await res.json()
          if (next && typeof next === 'object') {
            setState(next)
            if (next.error) setError(String(next.error))
          }
          return next
        } catch (e) {
          setError(String((e && e.message) || e))
          return null
        }
      }, [])

      return { state, error, save }
    }

    /**
     * 左侧栏底部的快捷开关。
     * 宽侧栏：标签 + 状态一行 + 开关；收窄成 56px rail：图标 + 小开关，仍可点。
     */
    function createToggle(ctx) {
      const t = (key) => translate(ctx, key)

      return function DeepseekWebToggle(props) {
        const wide = Boolean(props && props.wide === true)
        const { state, error, save } = useBridgeState()
        const [pending, setPending] = React.useState(false)
        const [hovered, setHovered] = React.useState(false)

        const enabled = Boolean(state && state.enabled === true)
        const available = !state || state.available !== false
        const busy = Boolean(state && state.busy === true)
        const running = Boolean(state && state.running === true)
        const label = t('label')

        const statusText = pending
          ? t('saving')
          : !available
            ? t('unavailable')
            : error
              ? error
              : !enabled
                ? t('off')
                : busy
                  ? t('waiting')
                  : running
                    ? t('connected')
                    : t('starting')

        const toggle = async () => {
          if (pending || !available) return
          setPending(true)
          await save({ enabled: !enabled })
          setPending(false)
        }

        const titleText = error || (available ? t(enabled ? 'on' : 'off') : t('unavailable'))
        const interactive = wide || hovered

        if (!wide) {
          return h(
            'div',
            { style: { flex: '0 1 auto', minWidth: '0', display: 'flex', justifyContent: 'center', height: '40px', marginTop: '6px' } },
            h(
              'button',
              {
                type: 'button',
                role: 'switch',
                'aria-checked': enabled,
                'aria-label': label,
                'aria-disabled': pending || !available,
                title: titleText,
                onClick: toggle,
                onMouseEnter: () => setHovered(true),
                onMouseLeave: () => setHovered(false),
                style: {
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '4px',
                  width: '40px', height: '40px', padding: '0', border: 'none', borderRadius: '10px',
                  background: interactive ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
                  color: enabled ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-label-secondary)',
                  cursor: pending || !available ? 'default' : 'pointer',
                  opacity: available ? '1' : '0.5',
                },
              },
              h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', 'aria-hidden': true, style: { flex: 'none', display: 'block' } },
                h('path', { d: 'M4 5.5h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4.5 3.5V17.5H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z', fill: 'currentColor' }),
                h('path', { d: 'M6.5 10.2c1.6-1.6 3.2-1.6 4.8 0s3.2 1.6 4.8 0 3.2-1.6 4.4 0', fill: 'none', stroke: 'var(--dsw-alias-bg-base)', strokeWidth: 1.4, strokeLinecap: 'round' }),
              ),
              h(
                'span',
                { 'aria-hidden': true, style: { position: 'relative', width: '24px', height: '14px', borderRadius: '7px', background: enabled ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l2)', transition: 'background 120ms ease' } },
                h('span', { style: { position: 'absolute', top: '2px', left: enabled ? '12px' : '2px', width: '10px', height: '10px', borderRadius: '50%', background: 'var(--dsw-alias-label-primary-foreground, #fff)', transition: 'left 120ms ease' } }),
              ),
            ),
          )
        }

        return h(
          'div',
          { style: { flex: '0 1 auto', minWidth: '0', display: 'flex', alignItems: 'center', width: '100%', height: '42px', marginTop: '6px' } },
          h(
            'button',
            {
              type: 'button',
              role: 'switch',
              'aria-checked': enabled,
              'aria-label': label,
              'aria-disabled': pending || !available,
              title: titleText,
              onClick: toggle,
              onMouseEnter: () => setHovered(true),
              onMouseLeave: () => setHovered(false),
              style: {
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
                width: '100%', minWidth: '0', height: '42px', padding: '0 10px', border: 'none', borderRadius: '12px',
                background: interactive ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
                color: 'var(--dsw-alias-label-primary)', font: 'inherit', textAlign: 'left',
                cursor: pending || !available ? 'default' : 'pointer', opacity: available ? '1' : '0.5', overflow: 'hidden',
              },
            },
            h(
              'span',
              { style: { display: 'flex', flexDirection: 'column', gap: '1px', minWidth: '0' } },
              h('span', { style: { fontSize: '14px', lineHeight: '18px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, label),
              h('span', { style: { fontSize: '11px', lineHeight: '14px', color: 'var(--dsw-alias-label-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, statusText),
            ),
            h(
              'span',
              { 'aria-hidden': true, style: { position: 'relative', flex: 'none', width: '30px', height: '18px', borderRadius: '9px', background: enabled ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l2)', transition: 'background 120ms ease' } },
              h('span', { style: { position: 'absolute', top: '2px', left: enabled ? '14px' : '2px', width: '14px', height: '14px', borderRadius: '50%', background: 'var(--dsw-alias-label-primary-foreground, #fff)', transition: 'left 120ms ease' } }),
            ),
          ),
        )
      }
    }

    /**
     * 浮窗：一个小的对话气泡，把两边的话摊开——
     * 网页版 DeepSeek 说的（web）在左，我说/发过去的（me）在右。
     * 挂 shell.overlay，不占布局；可拖标题栏移动、拖右下角调整大小；收起后剩一个小胶囊。
     */
    function createMirrorPanel(ctx) {
      const t = (key) => translate(ctx, key)

      const timeLabel = (at) => {
        try {
          const d = new Date(at)
          return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
        } catch {
          return ''
        }
      }

      const clampRect = (rect) => {
        const vw = (typeof window !== 'undefined' && window.innerWidth) || 1280
        const vh = (typeof window !== 'undefined' && window.innerHeight) || 800
        const w = Math.max(MIN_W, Math.min(Number(rect && rect.w) || 340, Math.max(MIN_W, vw - 12)))
        const h = Math.max(MIN_H, Math.min(Number(rect && rect.h) || 300, Math.max(MIN_H, vh - 12)))
        const rawX = Number.isFinite(Number(rect && rect.x)) ? Number(rect.x) : 0
        const rawY = Number.isFinite(Number(rect && rect.y)) ? Number(rect.y) : 0
        // 整个浮窗留在可视区里：y + h 也不越界
        const x = Math.max(4, Math.min(rawX, Math.max(4, vw - w - 4)))
        const y = Math.max(4, Math.min(rawY, Math.max(4, vh - h - 4)))
        return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
      }

      const readRect = () => {
        try {
          const raw = JSON.parse(localStorage.getItem(RECT_KEY) || 'null')
          if (raw && [raw.x, raw.y, raw.w, raw.h].every((n) => Number.isFinite(n))) return raw
        } catch {}
        return null
      }

      const defaultRect = () => {
        const vw = (typeof window !== 'undefined' && window.innerWidth) || 1280
        const vh = (typeof window !== 'undefined' && window.innerHeight) || 800
        const w = Math.min(340, Math.max(MIN_W, vw - 48))
        const h = Math.min(340, Math.max(MIN_H, Math.floor(vh * 0.45)))
        return clampRect({ x: vw - w - 18, y: vh - h - 110, w, h })
      }

      return function DeepseekWebMirror() {
        const [enabled, setEnabled] = React.useState(false)
        const [floatOn, setFloatOn] = React.useState(true)
        const [messages, setMessages] = React.useState([])
        const [roleplay, setRoleplay] = React.useState(false)
        const [round, setRound] = React.useState(0)
        const [maxRounds, setMaxRounds] = React.useState(8)
        const [convOpen, setConvOpen] = React.useState(false)
        const [convs, setConvs] = React.useState(null)
        const [dshSessions, setDshSessions] = React.useState(null)
        const [convError, setConvError] = React.useState('')
        const [switching, setSwitching] = React.useState(false)
        // 当前浮窗看的是哪条线程（'' = 跟随最近有动静的那条）
        const [threadKey, setThreadKey] = React.useState(() => {
          try { return localStorage.getItem('dsh-deepseek-web.thread') || '' } catch { return '' }
        })
        // 浮窗专门看哪一边：'h' = H 端（DSH 会话记录）；'web' = Web 端（网页对话记录）
        const [side, setSide] = React.useState(() => {
          try { return localStorage.getItem(SIDE_KEY) === 'web' ? 'web' : 'h' } catch { return 'h' }
        })
        const [threads, setThreads] = React.useState([])
        const [selectedKey, setSelectedKey] = React.useState('')
        const [open, setOpen] = React.useState(() => {
          try { return localStorage.getItem(OPEN_KEY) !== '0' } catch { return true }
        })
        const [rect, setRect] = React.useState(() => clampRect(readRect() || defaultRect()))
        const rectRef = React.useRef(rect)
        rectRef.current = rect
        const listRef = React.useRef(null)

        const load = React.useCallback((signal) => {
          const query = threadKey
            ? `thread=${encodeURIComponent(threadKey)}`
            : `side=${side === 'web' ? 'web' : 'h'}`
          const url = BASE + '/mirror?' + query
          return fetch(url, { cache: 'no-store', signal })
            .then((res) => res.json())
            .then((data) => {
              if (!data || typeof data !== 'object') return
              if (typeof data.enabled === 'boolean') setEnabled(data.enabled)
              if (typeof data.float === 'boolean') setFloatOn(data.float)
              if (typeof data.roleplay === 'boolean') setRoleplay(data.roleplay)
              if (Number.isFinite(data.round)) setRound(data.round)
              if (Number.isFinite(data.maxRounds)) setMaxRounds(data.maxRounds)
              if (Array.isArray(data.threads)) setThreads(data.threads)
              if (typeof data.selected === 'string') setSelectedKey(data.selected)
              if (Array.isArray(data.messages)) setMessages(data.messages)
            })
        }, [threadKey, side])

        React.useEffect(() => {
          const ctrl = typeof AbortController === 'function' ? new AbortController() : null
          const tickOnce = () => { load(ctrl ? ctrl.signal : undefined).catch(() => {}) }
          tickOnce()
          const timer = setInterval(tickOnce, enabled && floatOn ? 1000 : 4000)
          return () => {
            clearInterval(timer)
            if (ctrl) ctrl.abort()
          }
        }, [enabled, floatOn, load])

        // 页面面板里的「浮窗看哪边」切换键 → 跟着切
        React.useEffect(() => {
          const onSide = (ev) => {
            const value = ev && ev.detail === 'web' ? 'web' : 'h'
            setSide(value)
            setThreadKey('')
            setMessages([])
          }
          window.addEventListener(SIDE_EVENT, onSide)
          return () => window.removeEventListener(SIDE_EVENT, onSide)
        }, [])

        // 窗口变小后把浮窗收回到屏幕里，并把新位置记下来
        React.useEffect(() => {
          const onResize = () => setRect((current) => {
            const next = clampRect(current)
            try { localStorage.setItem(RECT_KEY, JSON.stringify(next)) } catch {}
            return next
          })
          window.addEventListener('resize', onResize)
          return () => window.removeEventListener('resize', onResize)
        }, [])

        // 组件卸载（或收起成 null）时，正在进行的拖动/缩放要收尾，别留监听
        const interactionRef = React.useRef(null)
        React.useEffect(() => () => {
          if (interactionRef.current) {
            try { interactionRef.current() } catch {}
            interactionRef.current = null
          }
        }, [])

        // 页面面板里的「重置浮窗位置和大小」
        React.useEffect(() => {
          const onReset = () => {
            try {
              localStorage.removeItem(RECT_KEY)
              localStorage.setItem(OPEN_KEY, '1')
            } catch {}
            setRect(clampRect(defaultRect()))
            setOpen(true)
          }
          window.addEventListener(RESET_EVENT, onReset)
          return () => window.removeEventListener(RESET_EVENT, onReset)
        }, [])

        const lastId = messages.length ? messages[messages.length - 1].id : 0
        React.useEffect(() => {
          const el = listRef.current
          if (el) {
            try { el.scrollTop = el.scrollHeight } catch {}
          }
        }, [lastId, open])

        const toggleOpen = () => {
          setOpen((current) => {
            const next = !current
            try { localStorage.setItem(OPEN_KEY, next ? '1' : '0') } catch {}
            return next
          })
        }

        const clear = () => {
          fetch(BASE + '/mirror/clear', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ thread: threadKey || selectedKey || '' }),
          })
            .then((res) => res.json())
            .then(() => setMessages([]))
            .catch(() => {})
        }

        // 切换浮窗看哪一边：'h' = H 端（DSH）；'web' = Web 端（网页版）
        const chooseSide = (next) => {
          const value = next === 'web' ? 'web' : 'h'
          setSide(value)
          try { localStorage.setItem(SIDE_KEY, value) } catch {}
          setThreadKey('')
          try { localStorage.removeItem('dsh-deepseek-web.thread') } catch {}
          setMessages([])
          setConvOpen(false)
        }

        // 换浮窗看哪条线程：'' = 跟随最近有动静的那条；'dsh:<id>' / 'web:<id>'
        const chooseThread = (key) => {
          const next = typeof key === 'string' ? key : ''
          setThreadKey(next)
          try {
            if (next) localStorage.setItem('dsh-deepseek-web.thread', next)
            else localStorage.removeItem('dsh-deepseek-web.thread')
          } catch {}
          setMessages([])
          setConvOpen(false)
        }

        // 浮窗里的「对话框」：列出 Harness 会话和网页对话，选中哪条就看哪条的记录
        const openConvs = () => {
          setConvOpen(true)
          setConvs(null)
          setDshSessions(null)
          setConvError('')
          fetch(BASE + '/conversations', { cache: 'no-store' })
            .then((res) => res.json())
            .then((data) => {
              if (data && data.ok) setConvs(Array.isArray(data.items) ? data.items : [])
              else setConvError(String((data && data.error) || t('convFailed')))
            })
            .catch((e) => setConvError(String((e && e.message) || e)))
          fetch(BASE + '/dsh-sessions', { cache: 'no-store' })
            .then((res) => res.json())
            .then((data) => { if (data && data.ok) setDshSessions(Array.isArray(data.items) ? data.items : []) })
            .catch(() => {})
        }

        const switchConv = (href, title) => {
          if (switching) return
          setSwitching(true)
          setConvError('')
          fetch(BASE + '/conversations/switch', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ href, title }),
          })
            .then((res) => res.json())
            .then((data) => {
              if (data && data.ok) {
                chooseThread(typeof data.thread === 'string' ? data.thread : '')
              } else {
                setConvError(String((data && data.error) || t('convFailed')))
              }
            })
            .catch((e) => setConvError(String((e && e.message) || e)))
            .finally(() => setSwitching(false))
        }

        const persistRect = () => {
          try { localStorage.setItem(RECT_KEY, JSON.stringify(rectRef.current)) } catch {}
        }

        // 拖动标题栏 / 拖右下角：pointer 事件；抓住指针（setPointerCapture），
        // 鼠标移出窗口再松开也能收到收尾，不会留下还在跟着走的监听。
        const startPointer = (event, mode) => {
          if (event.pointerType === 'mouse' && event.button !== 0) return
          if (mode === 'move' && event.target && typeof event.target.closest === 'function'
            && event.target.closest('button, a, input, select, textarea')) return
          event.preventDefault()
          if (interactionRef.current) {
            try { interactionRef.current() } catch {}
            interactionRef.current = null
          }
          const el = event.currentTarget
          const pointerId = event.pointerId
          try {
            if (el && typeof el.setPointerCapture === 'function') el.setPointerCapture(pointerId)
          } catch {}

          const startX = event.clientX
          const startY = event.clientY
          const base = { ...rectRef.current }
          const move = (ev) => {
            if (mode === 'move') {
              setRect(clampRect({ ...base, x: base.x + ev.clientX - startX, y: base.y + ev.clientY - startY }))
            } else {
              const vw = window.innerWidth
              const vh = window.innerHeight
              const w = Math.max(MIN_W, Math.min(base.w + ev.clientX - startX, Math.max(MIN_W, vw - base.x - 8)))
              const h = Math.max(MIN_H, Math.min(base.h + ev.clientY - startY, Math.max(MIN_H, vh - base.y - 8)))
              setRect(clampRect({ ...base, w, h }))
            }
          }
          const finish = () => {
            window.removeEventListener('pointermove', move)
            window.removeEventListener('pointerup', finish)
            window.removeEventListener('pointercancel', finish)
            window.removeEventListener('blur', finish)
            try {
              if (el && typeof el.hasPointerCapture === 'function' && el.hasPointerCapture(pointerId)
                && typeof el.releasePointerCapture === 'function') {
                el.releasePointerCapture(pointerId)
              }
            } catch {}
            if (interactionRef.current === finish) interactionRef.current = null
            persistRect()
          }
          interactionRef.current = finish
          window.addEventListener('pointermove', move)
          window.addEventListener('pointerup', finish)
          window.addEventListener('pointercancel', finish)
          window.addEventListener('blur', finish)
        }

        if (!floatOn) return null
        if (!enabled && messages.length === 0) return null

        if (!open) {
          return h(
            'button',
            {
              type: 'button',
              title: t('mirrorExpand'),
              'aria-label': t('mirrorOpen'),
              onClick: toggleOpen,
              style: {
                position: 'fixed', left: rect.x + 'px', top: rect.y + 'px', zIndex: 40, pointerEvents: 'auto',
                display: 'flex', alignItems: 'center', gap: '6px', height: '32px', padding: '0 12px',
                border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '16px',
                background: 'var(--dsw-alias-bg-overlay)', color: 'var(--dsw-alias-label-primary)',
                font: 'inherit', fontSize: '12px', cursor: 'pointer',
                boxShadow: '0 6px 18px rgba(0, 0, 0, 0.18)',
              },
            },
            h('span', {
              'aria-hidden': true,
              style: {
                width: '8px', height: '8px', borderRadius: '50%', flex: 'none',
                background: enabled ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l2)',
              },
            }),
            t('mirrorOpen'),
          )
        }

        const rows = messages.map((message) => {
          const from = message.from === 'web' ? 'web' : message.from === 'note' ? 'note' : message.from === 'user' ? 'user' : 'me'
          const who = from === 'web' ? t('mirrorWeb') : from === 'note' ? t('mirrorNote') : from === 'user' ? t('mirrorUser') : t('mirrorMe')
          const mine = from === 'me'
          const onRight = from === 'user'
          return h(
            'div',
            {
              key: message.id,
              style: { display: 'flex', flexDirection: 'column', alignItems: onRight ? 'flex-end' : 'flex-start', gap: '2px' },
            },
            h(
              'span',
              { style: { fontSize: '10px', lineHeight: '12px', color: 'var(--dsw-alias-label-tertiary)' } },
              `${who} · ${timeLabel(message.at)}`,
            ),
            h(
              'div',
              {
                style: {
                  maxWidth: '88%', padding: '6px 9px', borderRadius: '10px',
                  fontSize: '12px', lineHeight: '17px', whiteSpace: 'pre-wrap',
                  wordWrap: 'break-word', overflowWrap: 'anywhere',
                  background: mine
                    ? 'var(--dsw-alias-brand-primary)'
                    : from === 'web' ? 'var(--dsw-alias-state-success-primary)'
                      : from === 'note' ? 'transparent'
                        : 'var(--dsw-alias-bg-layer-3)',
                  color: (mine || from === 'web')
                    ? 'var(--dsw-alias-label-primary-foreground, #fff)'
                    : from === 'note' ? 'var(--dsw-alias-state-warn-label)' : 'var(--dsw-alias-label-primary)',
                },
              },
              typeof message.text === 'string' ? message.text : '',
            ),
          )
        })

        const smallButton = {
          border: 'none', background: 'transparent', color: 'var(--dsw-alias-label-secondary)',
          font: 'inherit', fontSize: '11px', cursor: 'pointer', padding: '2px 6px', borderRadius: '6px',
        }
        const convItem = {
          display: 'block', width: '100%', boxSizing: 'border-box', textAlign: 'left',
          border: 'none', background: 'transparent', color: 'var(--dsw-alias-label-primary)',
          font: 'inherit', fontSize: '12px', lineHeight: '18px', padding: '6px 8px', borderRadius: '8px',
          cursor: switching ? 'default' : 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }

        return h(
          'div',
          {
            role: 'region',
            'aria-label': t('mirrorOpen'),
            style: {
              position: 'fixed', left: rect.x + 'px', top: rect.y + 'px', zIndex: 40, pointerEvents: 'auto',
              display: 'flex', flexDirection: 'column', width: rect.w + 'px', height: rect.h + 'px',
              background: 'var(--dsw-alias-bg-overlay)',
              border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '14px',
              boxShadow: '0 10px 30px rgba(0, 0, 0, 0.2)', overflow: 'hidden',
              color: 'var(--dsw-alias-label-primary)', fontFamily: 'inherit',
            },
          },
          h(
            'div',
            {
              title: t('floatHint'),
              onPointerDown: (event) => startPointer(event, 'move'),
              style: {
                display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 10px', flex: 'none',
                borderBottom: '1px solid var(--dsw-alias-border-l1)',
                cursor: 'grab', userSelect: 'none', touchAction: 'none',
              },
            },
            h('span', {
              'aria-hidden': true,
              style: {
                width: '8px', height: '8px', borderRadius: '50%', flex: 'none',
                background: enabled ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l2)',
              },
            }),
            h(
              'span',
              { style: { flex: '1 1 auto', minWidth: 0, fontSize: '12px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
              (() => {
                const current = threads.find((item) => item.key === (threadKey || selectedKey))
                const sideLabel = side === 'web' ? t('sideWeb') : t('sideH')
                const base = current && current.title ? `${sideLabel} · ${current.title}` : sideLabel
                return roleplay ? `${base} · ${t('rpRoundTag')} ${round}/${maxRounds}` : base
              })(),
            ),
            h('button', {
              type: 'button', onClick: openConvs, title: t('mirrorConvs'),
              'aria-haspopup': 'menu', 'aria-expanded': convOpen, style: smallButton,
            }, `${t('mirrorConvs')} ${convOpen ? '▴' : '▾'}`),
            h('button', { type: 'button', onClick: clear, title: t('mirrorClear'), style: smallButton }, t('mirrorClear')),
            h('button', { type: 'button', onClick: toggleOpen, title: t('mirrorCollapse'), 'aria-label': t('mirrorCollapse'), style: smallButton }, '—'),
          ),
          // 浮窗上的两端切换键：蓝=H 端（DSH），绿=Web 端（网页对话）
          h(
            'div',
            { role: 'tablist', 'aria-label': t('mirrorConvs'), style: { display: 'flex', gap: '6px', padding: '6px 10px 2px', flex: 'none' } },
            ['h', 'web'].map((value) => {
              const active = !threadKey && side === value
              const color = value === 'web' ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-brand-primary)'
              return h('button', {
                key: value, type: 'button', role: 'tab', 'aria-selected': active,
                onClick: () => chooseSide(value),
                style: {
                  flex: '1 1 0', height: '26px', padding: '0 8px', borderRadius: '8px',
                  border: '1px solid ' + color, font: 'inherit', fontSize: '11px', cursor: 'pointer',
                  background: active ? color : 'transparent',
                  color: active ? 'var(--dsw-alias-label-primary-foreground, #fff)' : color,
                },
              }, value === 'web' ? t('sideWeb') : t('sideH'))
            }),
          ),
          convOpen
            ? h(
                'div',
                {
                  role: 'menu',
                  'aria-label': t('mirrorConvs'),
                  style: {
                    position: 'absolute', left: '8px', right: '8px', top: '42px', zIndex: 3,
                    maxHeight: '70%', overflowY: 'auto', padding: '4px',
                    background: 'var(--dsw-alias-bg-overlay)',
                    border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '10px',
                    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.22)',
                  },
                },
                h('button', {
                  type: 'button', role: 'menuitem', onClick: () => chooseThread(''),
                  style: convItem, title: t('convFollow'),
                }, `${threadKey === '' ? '● ' : ''}◎ ${t('convFollow')}`),
                h('div', { style: { padding: '8px 8px 2px', fontSize: '10px', color: 'var(--dsw-alias-label-tertiary)' } }, t('convDshGroup')),
                dshSessions === null
                  ? h('div', { style: { padding: '4px 8px 8px', fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)' } }, t('convLoading'))
                  : (dshSessions || []).slice(0, 12).map((session) => h('button', {
                      key: 'dsh:' + session.id, type: 'button', role: 'menuitem',
                      title: session.id,
                      onClick: () => chooseThread('dsh:' + session.id),
                      style: convItem,
                    }, `${selectedKey === 'dsh:' + session.id ? '● ' : ''}${session.title || session.id}`)),
                h('div', { style: { padding: '8px 8px 2px', fontSize: '10px', color: 'var(--dsw-alias-label-tertiary)' } }, t('convWebGroup')),
                h('button', {
                  type: 'button', role: 'menuitem', disabled: switching,
                  onClick: () => switchConv('https://chat.deepseek.com/', t('convNew')),
                  style: convItem, title: t('convNew'),
                }, `＋ ${t('convNew')}`),
                convs === null && convError === ''
                  ? h('div', { style: { padding: '8px', fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)' } }, t('convLoading'))
                  : null,
                convError
                  ? h('div', { style: { padding: '8px', fontSize: '12px', color: 'var(--dsw-alias-state-error-primary)' } }, convError)
                  : null,
                convs !== null && convs.length === 0 && convError === ''
                  ? h('div', { style: { padding: '8px', fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)' } }, t('convEmpty'))
                  : null,
                (convs || []).map((c) => h('button', {
                  key: c.id || c.href, type: 'button', role: 'menuitem', disabled: switching,
                  title: c.title, onClick: () => switchConv(c.href, c.title),
                  style: convItem,
                }, `${selectedKey === 'web:' + c.id ? '● ' : ''}${c.title || c.id}`)),
              )
            : null,
          h(
            'div',
            {
              ref: listRef,
              style: { display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px', overflowY: 'auto', flex: '1 1 auto', minHeight: '0' },
            },
            rows.length > 0
              ? rows
              : h('div', { style: { fontSize: '12px', lineHeight: '18px', color: 'var(--dsw-alias-label-tertiary)' } }, t('mirrorEmpty')),
          ),
          // 右下角的调整大小手柄
          h(
            'div',
            {
              'aria-hidden': true,
              title: t('floatResize'),
              onPointerDown: (event) => startPointer(event, 'resize'),
              style: {
                position: 'absolute', right: 0, bottom: 0, width: '18px', height: '18px',
                display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end', padding: '3px',
                cursor: 'nwse-resize', touchAction: 'none', color: 'var(--dsw-alias-label-tertiary)',
              },
            },
            h('svg', { width: 12, height: 12, viewBox: '0 0 12 12' },
              h('path', { d: 'M11 5L5 11 M11 9L9 11', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
            ),
          ),
        )
      }
    }

    /** 左侧栏里的独立页面面板：功能开关、浮窗显示、重置位置、清空记录。 */
    function createPanelPage(ctx) {
      const t = (key) => translate(ctx, key)

      const pageStyle = {
        display: 'flex', width: '100%', height: '100%', minWidth: 0, minHeight: 0,
        overflow: 'hidden', color: 'var(--dsw-alias-label-primary)',
        background: 'var(--dsw-alias-bg-base)', fontSize: '14px', lineHeight: 1.6,
      }
      const scrollStyle = { flex: '1 1 auto', minHeight: 0, overflow: 'auto' }
      const contentStyle = { maxWidth: '720px', margin: '0 auto', padding: '32px clamp(20px, 5vw, 48px) 48px' }
      const cardStyle = {
        marginTop: '20px', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '12px',
        background: 'var(--dsw-alias-bg-layer-1)', padding: '2px 16px',
      }
      const rowStyle = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '20px', padding: '14px 0' }
      const actionButton = {
        height: '30px', padding: '0 12px', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '8px',
        background: 'transparent', color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: '12px', cursor: 'pointer',
      }
      const fieldBox = { padding: '12px 0', borderTop: '1px solid var(--dsw-alias-border-l1)' }
      const fieldTitle = { fontSize: '13px', fontWeight: 500 }
      const fieldDesc = { marginTop: '2px', fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)' }
      const textareaStyle = {
        display: 'block', width: '100%', boxSizing: 'border-box', marginTop: '6px', padding: '8px 10px',
        border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '8px',
        background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)',
        font: 'inherit', fontSize: '13px', lineHeight: '20px', resize: 'vertical', minHeight: '64px',
      }
      const numberStyle = {
        width: '88px', height: '30px', boxSizing: 'border-box', padding: '0 8px',
        border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '8px',
        background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)',
        font: 'inherit', fontSize: '13px',
      }
      const textInputStyle = {
        height: '30px', boxSizing: 'border-box', padding: '0 8px',
        border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '8px',
        background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)',
        font: 'inherit', fontSize: '12px',
      }

      function Switch(props) {
        const checked = props.checked === true
        const disabled = props.disabled === true
        return h(
          'button',
          {
            type: 'button', role: 'switch', 'aria-checked': checked, 'aria-label': props.label,
            'aria-disabled': disabled || undefined, title: props.title,
            onClick: () => { if (!disabled) props.onChange() },
            style: {
              flex: 'none', position: 'relative', width: '38px', height: '22px', padding: 0,
              border: 'none', borderRadius: '11px', cursor: disabled ? 'default' : 'pointer',
              background: checked ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l2)',
              opacity: disabled ? '0.5' : '1', transition: 'background 120ms ease',
            },
          },
          h('span', {
            'aria-hidden': true,
            style: {
              position: 'absolute', top: '3px', left: checked ? '19px' : '3px', width: '16px', height: '16px',
              borderRadius: '50%', background: 'var(--dsw-alias-label-primary-foreground, #fff)',
              transition: 'left 120ms ease',
            },
          }),
        )
      }

      function Row(props) {
        return h(
          'div',
          { style: { ...rowStyle, borderTop: props.first ? 'none' : '1px solid var(--dsw-alias-border-l1)' } },
          h(
            'div',
            { style: { minWidth: 0 } },
            h('div', { style: { fontSize: '14px', fontWeight: 500 } }, props.title),
            props.desc
              ? h('div', { style: { marginTop: '2px', fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)' } }, props.desc)
              : null,
          ),
          h('div', { style: { flex: 'none', display: 'flex', alignItems: 'center', gap: '8px' } }, props.children),
        )
      }

      return function DeepseekWebPage() {
        const { state, error, save } = useBridgeState()
        const [pending, setPending] = React.useState('')
        const [note, setNote] = React.useState('')

        // 角色扮演表单：只在第一次拿到 state 时填一次，之后用户自己改
        const [rpWeb, setRpWeb] = React.useState('')
        const [rpMe, setRpMe] = React.useState('')
        const [rpOpening, setRpOpening] = React.useState('')
        const [rpMax, setRpMax] = React.useState('8')
        const [rpSessionId, setRpSessionId] = React.useState('')
        const [rpWebName, setRpWebName] = React.useState('')
        const [filling, setFilling] = React.useState('')
        const [rpExisting, setRpExisting] = React.useState(false)
        const [convList, setConvList] = React.useState([])
        const [dshList, setDshList] = React.useState([])
        const [convPickOpen, setConvPickOpen] = React.useState(false)
        const [syncPickOpen, setSyncPickOpen] = React.useState(false)
        const [viewSide, setViewSide] = React.useState(() => {
          try { return localStorage.getItem(SIDE_KEY) === 'web' ? 'web' : 'h' } catch { return 'h' }
        })
        const rpInit = React.useRef(false)

        React.useEffect(() => {
          if (rpInit.current || !state) return
          rpInit.current = true
          const cfg = state.roleplayConfig && typeof state.roleplayConfig === 'object' ? state.roleplayConfig : {}
          setRpWeb(typeof cfg.webCharacter === 'string' ? cfg.webCharacter : '')
          setRpMe(typeof cfg.myCharacter === 'string' ? cfg.myCharacter : '')
          setRpOpening(typeof cfg.opening === 'string' ? cfg.opening : '')
          setRpMax(String(Number.isFinite(state.maxRounds) ? state.maxRounds : 8))
          setRpSessionId(typeof cfg.sessionId === 'string' ? cfg.sessionId : '')
          setRpWebName(typeof cfg.webConversation === 'string' ? cfg.webConversation : '')
          setRpExisting(cfg.mode === 'existing')
        }, [state])

        const enabled = Boolean(state && state.enabled === true)
        const floatOn = !state || state.float !== false
        const available = !state || state.available !== false
        const busy = Boolean(state && state.busy === true)
        const running = Boolean(state && state.running === true)
        const roleplay = Boolean(state && state.roleplay === true)
        const round = state && Number.isFinite(state.round) ? state.round : 0
        const maxRounds = state && Number.isFinite(state.maxRounds) ? state.maxRounds : 8
        const syncUser = Boolean(state && state.syncUser === true)
        const syncSessions = state && Array.isArray(state.syncSessions) ? state.syncSessions : []

        // 网页会话的下拉候选：开关开着时拉一次侧栏对话列表
        React.useEffect(() => {
          if (!enabled) return undefined
          let alive = true
          fetch(BASE + '/conversations', { cache: 'no-store' })
            .then((res) => res.json())
            .then((data) => {
              if (!alive || !data || !data.ok || !Array.isArray(data.items)) return
              setConvList(
                data.items
                  .filter((it) => it && it.title)
                  .map((it) => ({ id: it.id, title: String(it.title), href: it.href })),
              )
            })
            .catch(() => {})
          return () => { alive = false }
        }, [enabled])

        // Harness 会话列表：给「同步到网页端的会话」多选勾选
        React.useEffect(() => {
          if (!enabled) return undefined
          let alive = true
          fetch(BASE + '/dsh-sessions', { cache: 'no-store' })
            .then((res) => res.json())
            .then((data) => { if (alive && data && data.ok && Array.isArray(data.items)) setDshList(data.items) })
            .catch(() => {})
          return () => { alive = false }
        }, [enabled])

        const status = !available
          ? t('panelStatusUnavailable')
          : enabled && busy
            ? t('panelStatusWaiting')
            : enabled && running
              ? t('panelStatusConnected')
              : enabled
                ? t('panelStatusStarting')
                : t('panelStatusOff')

        const changeEnabled = async () => {
          if (pending || !available) return
          setPending('enabled')
          setNote('')
          const next = await save({ enabled: !enabled })
          if (next && next.error) setNote(String(next.error))
          setPending('')
        }

        const changeFloat = async () => {
          if (pending) return
          setPending('float')
          setNote('')
          const next = await save({ float: !floatOn })
          if (next && next.error) setNote(String(next.error))
          setPending('')
        }

        const changeViewSide = (next) => {
          const value = next === 'web' ? 'web' : 'h'
          setViewSide(value)
          try {
            localStorage.setItem(SIDE_KEY, value)
            localStorage.removeItem('dsh-deepseek-web.thread')
          } catch {}
          try { window.dispatchEvent(new CustomEvent(SIDE_EVENT, { detail: value })) } catch {}
        }

        const changeSyncUser = async () => {
          if (pending) return
          setPending('sync')
          setNote('')
          const next = await save({ syncUser: !syncUser })
          if (next && next.error) setNote(String(next.error))
          setPending('')
        }

        const toggleSyncSession = async (id) => {
          if (pending) return
          setPending('syncSessions')
          setNote('')
          const current = state && Array.isArray(state.syncSessions) ? state.syncSessions : []
          const next = current.includes(id) ? current.filter((x) => x !== id) : current.concat(id)
          const result = await save({ syncSessions: next })
          if (result && result.error) setNote(String(result.error))
          setPending('')
        }

        const resetFloat = () => {
          try {
            localStorage.removeItem(RECT_KEY)
            localStorage.setItem(OPEN_KEY, '1')
          } catch {}
          try { window.dispatchEvent(new CustomEvent(RESET_EVENT)) } catch {}
          setNote(t('panelResetDone'))
        }

        const clearMirror = () => {
          fetch(BASE + '/mirror/clear', { method: 'POST' })
            .then((res) => {
              if (!res.ok) throw new Error('HTTP ' + res.status)
              return res.json()
            })
            .then(() => setNote(t('panelCleared')))
            .catch((e) => setNote(String((e && e.message) || e)))
        }

        const startRoleplay = async () => {
          if (pending) return
          if (!enabled) {
            setNote(t('rpNeedEnabled'))
            return
          }
          setPending('rp')
          setNote('')
          const max = Math.max(1, Math.min(50, Math.round(Number(rpMax) || 8)))
          const next = await save({
            roleplayConfig: {
              webCharacter: rpWeb,
              myCharacter: rpMe,
              opening: rpOpening,
              sessionId: rpSessionId.trim(),
              webConversation: rpWebName.trim(),
              mode: rpExisting ? 'existing' : 'standard',
            },
            roleplayMax: max,
            roleplay: true,
          })
          if (next && !next.error) setNote(t('rpStarted'))
          setPending('')
        }

        const stopRoleplay = async () => {
          if (pending) return
          setPending('rp')
          setNote('')
          const next = await save({ roleplay: false })
          if (next && !next.error) setNote(t('rpStopped'))
          setPending('')
        }

        // 从会话补齐设定：我这边读 DSH 会话（按 ID），网页端读网页对话（按名字）
        const fillSession = () => {
          const id = rpSessionId.trim()
          if (id === '' || filling) return
          setFilling('session')
          setNote('')
          fetch(BASE + '/fill/session?id=' + encodeURIComponent(id), { cache: 'no-store' })
            .then((res) => res.json())
            .then((data) => {
              if (data && data.ok) {
                setRpMe(String(data.text || ''))
                setNote(t('rpFilled') + (data.title ? ' · ' + data.title : ''))
              } else {
                setNote(String((data && data.error) || t('rpFillFailed')))
              }
            })
            .catch((e) => setNote(String((e && e.message) || e)))
            .finally(() => setFilling(''))
        }

        const fillWeb = () => {
          const name = rpWebName.trim()
          if (name === '' || filling) return
          setFilling('web')
          setNote('')
          fetch(BASE + '/fill/web', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ name }),
          })
            .then((res) => res.json())
            .then((data) => {
              if (data && data.ok) {
                setRpWeb(String(data.text || ''))
                setNote(t('rpFilled') + (data.title ? ' · ' + data.title : ''))
              } else {
                setNote(String((data && data.error) || t('rpFillFailed')))
              }
            })
            .catch((e) => setNote(String((e && e.message) || e)))
            .finally(() => setFilling(''))
        }

        return h(
          'div',
          { style: pageStyle },
          h(
            'div',
            { style: scrollStyle },
            h(
              'div',
              { style: contentStyle },
              h('h1', { style: { margin: 0, fontSize: '22px', fontWeight: 600, lineHeight: '28px' } }, t('panelTitle')),
              h('p', { style: { margin: '6px 0 0', fontSize: '13px', color: 'var(--dsw-alias-label-secondary)' } }, t('panelDesc')),
              h('div', { 'aria-live': 'polite', style: { marginTop: '12px', fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)' } }, `${t('panelStatus')}${status}`),
              error
                ? h('div', { style: { marginTop: '8px', fontSize: '12px', color: 'var(--dsw-alias-state-error-primary)' } }, error)
                : null,
              note
                ? h('div', { style: { marginTop: '8px', fontSize: '12px', color: 'var(--dsw-alias-state-success-primary)' } }, note)
                : null,
              h(
                'div',
                { style: cardStyle },
                h(
                  Row,
                  { first: true, title: t('panelMain'), desc: t('panelMainDesc') },
                  h(Switch, {
                    checked: enabled,
                    disabled: pending === 'enabled' || !available,
                    label: t('panelMain'),
                    title: t('panelMain'),
                    onChange: changeEnabled,
                  }),
                ),
                h(
                  Row,
                  { title: t('panelFloat'), desc: t('panelFloatDesc') },
                  h(Switch, {
                    checked: floatOn,
                    disabled: pending === 'float',
                    label: t('panelFloat'),
                    title: t('panelFloat'),
                    onChange: changeFloat,
                  }),
                ),
                h(
                  Row,
                  { title: t('panelSide'), desc: t('panelSideDesc') },
                  h(
                    'div',
                    { style: { display: 'flex', gap: '6px' } },
                    ['h', 'web'].map((value) => {
                      const active = viewSide === value
                      const color = value === 'web' ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-brand-primary)'
                      return h('button', {
                        key: value, type: 'button',
                        'aria-pressed': active,
                        onClick: () => changeViewSide(value),
                        style: {
                          height: '30px', padding: '0 12px', borderRadius: '8px',
                          border: '1px solid ' + color, font: 'inherit', fontSize: '12px', cursor: 'pointer',
                          background: active ? color : 'transparent',
                          color: active ? 'var(--dsw-alias-label-primary-foreground, #fff)' : color,
                        },
                      }, value === 'web' ? t('sideWeb') : t('sideH'))
                    }),
                  ),
                ),
                h(
                  Row,
                  { title: t('panelSyncSessions'), desc: t('panelSyncSessionsDesc') },
                  h(
                    'div',
                    { style: { position: 'relative', minWidth: '190px' } },
                    h('button', {
                      type: 'button',
                      'aria-haspopup': 'listbox',
                      'aria-expanded': syncPickOpen,
                      onClick: () => setSyncPickOpen((v) => !v),
                      style: {
                        height: '30px', width: '100%', boxSizing: 'border-box', padding: '0 10px',
                        border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '8px',
                        background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)',
                        font: 'inherit', fontSize: '12px', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
                      },
                    },
                      h(
                        'span',
                        { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                        syncSessions.length > 0
                          ? `${t('panelSyncPicked')}${syncSessions.length}${t('panelSyncPickedUnit')}`
                          : t('panelSyncPick'),
                      ),
                      h('span', { 'aria-hidden': true }, syncPickOpen ? '▴' : '▾'),
                    ),
                    syncPickOpen
                      ? h(
                          'div',
                          {
                            role: 'listbox',
                            'aria-multiselectable': true,
                            style: {
                              position: 'absolute', right: 0, top: '34px', zIndex: 30, width: '260px',
                              maxHeight: '220px', overflowY: 'auto', padding: '4px',
                              background: 'var(--dsw-alias-bg-overlay)',
                              border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '8px',
                              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)',
                            },
                          },
                          dshList.length === 0
                            ? h('div', { style: { padding: '8px', fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)' } }, t('convLoading'))
                            : dshList.slice(0, 40).map((session) => {
                                const checked = syncSessions.includes(session.id)
                                return h(
                                  'label',
                                  {
                                    key: session.id, title: session.id,
                                    style: { display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 6px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden' },
                                  },
                                  h('input', {
                                    type: 'checkbox', checked,
                                    disabled: pending === 'syncSessions',
                                    onChange: () => toggleSyncSession(session.id),
                                  }),
                                  h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, session.title || session.id.slice(0, 8)),
                                )
                              }),
                        )
                      : null,
                  ),
                ),
                h(
                  Row,
                  { title: t('panelReset'), desc: t('panelResetDesc') },
                  h('button', { type: 'button', style: actionButton, onClick: resetFloat }, t('panelReset')),
                ),
                h(
                  Row,
                  { title: t('panelClear'), desc: t('panelClearDesc') },
                  h('button', { type: 'button', style: actionButton, onClick: clearMirror }, t('panelClear')),
                ),
              ),
              h(
                'div',
                { style: cardStyle },
                h(
                  'div',
                  { style: { padding: '14px 0 2px' } },
                  h('div', { style: { fontSize: '15px', fontWeight: 600 } }, t('rpTitle')),
                  h('div', { style: { marginTop: '4px', fontSize: '12px', lineHeight: '18px', color: 'var(--dsw-alias-label-tertiary)' } }, t('rpIntro')),
                  h(
                    'div',
                    { 'aria-live': 'polite', style: { marginTop: '6px', fontSize: '12px', color: roleplay ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-label-tertiary)' } },
                    roleplay
                      ? `${t('rpStatusOn')} · ${t('rpRoundPrefix')}${round}/${maxRounds}${t('rpRoundSuffix')}`
                      : t('rpStatusOff'),
                  ),
                ),
                h(
                  Row,
                  { title: t('rpModeExisting'), desc: t('rpModeExistingDesc') },
                  h(Switch, {
                    checked: rpExisting,
                    label: t('rpModeExisting'),
                    title: t('rpModeExisting'),
                    onChange: () => setRpExisting((v) => !v),
                  }),
                ),
                h(
                  Row,
                  { title: t('rpSyncUser'), desc: t('rpSyncUserDesc') },
                  h(Switch, {
                    checked: syncUser,
                    disabled: pending === 'sync',
                    label: t('rpSyncUser'),
                    title: t('rpSyncUser'),
                    onChange: changeSyncUser,
                  }),
                ),
                h(
                  'div',
                  { style: fieldBox },
                  h('div', { style: fieldTitle }, rpExisting ? t('rpWebName') : t('rpWebChar')),
                  h('div', { style: fieldDesc }, rpExisting ? t('rpWebNameHint') : t('rpWebCharDesc')),
                  h(
                    'div',
                    { style: { display: 'flex', gap: '8px', marginTop: '6px', alignItems: 'center' } },
                    h(
                      'div',
                      { style: { position: 'relative', flex: '1 1 auto', minWidth: '0' } },
                      h('button', {
                        type: 'button',
                        'aria-haspopup': 'listbox',
                        'aria-expanded': convPickOpen,
                        'aria-label': t('rpWebName'),
                        onClick: () => setConvPickOpen((v) => !v),
                        style: {
                          ...textInputStyle, width: '100%', display: 'flex', alignItems: 'center',
                          justifyContent: 'space-between', gap: '6px', cursor: 'pointer', textAlign: 'left',
                          color: rpWebName ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-tertiary)',
                        },
                      },
                        h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, rpWebName || t('rpPickWebConv')),
                        h('span', { 'aria-hidden': true }, convPickOpen ? '▴' : '▾'),
                      ),
                      convPickOpen
                        ? h(
                            'div',
                            {
                              role: 'listbox',
                              'aria-label': t('rpWebName'),
                              style: {
                                position: 'absolute', left: 0, right: 0, top: '34px', zIndex: 30,
                                maxHeight: '240px', overflowY: 'auto', padding: '4px',
                                background: 'var(--dsw-alias-bg-overlay)',
                                border: '1px solid var(--dsw-alias-border-l1)', borderRadius: '8px',
                                boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)',
                              },
                            },
                            convList.length === 0
                              ? h('div', { style: { padding: '8px', fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)' } }, enabled ? t('convLoading') : t('rpNeedEnabled'))
                              : convList.map((it) => h('button', {
                                  key: it.id || it.href, type: 'button', role: 'option', title: it.title,
                                  onClick: () => { setRpWebName(it.title); setConvPickOpen(false) },
                                  style: {
                                    display: 'block', width: '100%', boxSizing: 'border-box', textAlign: 'left',
                                    border: 'none', color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: '12px',
                                    background: rpWebName === it.title ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
                                    padding: '6px 8px', borderRadius: '6px', cursor: 'pointer',
                                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                  },
                                }, it.title)),
                          )
                        : null,
                    ),
                    rpExisting
                      ? null
                      : h('button', {
                          type: 'button', onClick: fillWeb, disabled: filling !== '',
                          style: { ...actionButton, flex: 'none', opacity: filling !== '' ? '0.5' : '1' },
                        }, filling === 'web' ? t('rpFilling') : t('rpFill')),
                  ),
                  rpExisting
                    ? null
                    : h('textarea', {
                        value: rpWeb, onChange: (e) => setRpWeb(e.target.value), rows: 3,
                        style: textareaStyle, 'aria-label': t('rpWebChar'),
                      }),
                ),
                h(
                  'div',
                  { style: fieldBox },
                  h('div', { style: fieldTitle }, rpExisting ? t('rpSessionId') : t('rpMyChar')),
                  h('div', { style: fieldDesc }, rpExisting ? t('rpSessionIdExistingDesc') : t('rpMyCharDesc')),
                  h(
                    'div',
                    { style: { display: 'flex', gap: '8px', marginTop: '6px', alignItems: 'center' } },
                    h('input', {
                      type: 'text', value: rpSessionId, onChange: (e) => setRpSessionId(e.target.value),
                      placeholder: t('rpSessionIdHint'), 'aria-label': t('rpSessionId'),
                      style: { ...textInputStyle, flex: '1 1 auto', minWidth: '0' },
                    }),
                    rpExisting
                      ? null
                      : h('button', {
                          type: 'button', onClick: fillSession, disabled: filling !== '',
                          style: { ...actionButton, flex: 'none', opacity: filling !== '' ? '0.5' : '1' },
                        }, filling === 'session' ? t('rpFilling') : t('rpFill')),
                  ),
                  rpExisting
                    ? null
                    : h('textarea', {
                        value: rpMe, onChange: (e) => setRpMe(e.target.value), rows: 3,
                        style: textareaStyle, 'aria-label': t('rpMyChar'),
                      }),
                ),
                rpExisting
                  ? null
                  : h(
                  'div',
                  { style: fieldBox },
                  h('div', { style: fieldTitle }, t('rpOpening')),
                  h('div', { style: fieldDesc }, t('rpOpeningDesc')),
                  h('textarea', {
                    value: rpOpening, onChange: (e) => setRpOpening(e.target.value), rows: 2,
                    style: textareaStyle, 'aria-label': t('rpOpening'),
                  }),
                ),
                h(
                  'div',
                  { style: { ...rowStyle, borderTop: '1px solid var(--dsw-alias-border-l1)' } },
                  h(
                    'div',
                    { style: { minWidth: 0 } },
                    h('div', { style: fieldTitle }, t('rpMax')),
                    h('div', { style: fieldDesc }, t('rpMaxDesc')),
                  ),
                  h('input', {
                    type: 'number', min: 1, max: 50, value: rpMax,
                    onChange: (e) => setRpMax(e.target.value),
                    style: numberStyle, 'aria-label': t('rpMax'),
                  }),
                ),
                h(
                  'div',
                  { style: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px', padding: '12px 0 14px', borderTop: '1px solid var(--dsw-alias-border-l1)' } },
                  h(
                    'button',
                    {
                      type: 'button',
                      'aria-disabled': pending || !enabled || roleplay || undefined,
                      onClick: startRoleplay,
                      style: { ...actionButton, opacity: pending || !enabled || roleplay ? '0.5' : '1', cursor: pending || !enabled || roleplay ? 'default' : 'pointer' },
                    },
                    t('rpStart'),
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      'aria-disabled': !roleplay || pending || undefined,
                      onClick: stopRoleplay,
                      style: { ...actionButton, opacity: !roleplay || pending ? '0.5' : '1', cursor: !roleplay || pending ? 'default' : 'pointer' },
                    },
                    t('rpStop'),
                  ),
                  h('span', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)' } }, t('rpHint')),
                ),
              ),
              h('p', { style: { margin: '14px 0 0', fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)' } }, t('panelNote')),
            ),
          ),
        )
      }
    }

    /** 左侧栏面板列表里的图标（props: size, active）。 */
    function createPanelIcon(ctx) {
      return function DeepseekWebPanelIcon(props) {
        const size = props && Number.isFinite(props.size) ? props.size : 18
        return h(
          'svg',
          { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true, style: { display: 'block' } },
          h('path', { d: 'M4 5.5h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4.5 3.5V17.5H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z', fill: 'currentColor' }),
          h('path', { d: 'M6.5 10.2c1.6-1.6 3.2-1.6 4.8 0s3.2 1.6 4.8 0 3.2-1.6 4.4 0', fill: 'none', stroke: 'var(--dsw-alias-bg-base)', strokeWidth: 1.4, strokeLinecap: 'round' }),
        )
      }
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'deepseek-web: locale')

        const Toggle = createToggle(ctx)
        ctx.slots.inject('sidebar.footer.action', () =>
          ctx.slots.register({ name: 'sidebar.footer.action', id: 'deepseek-web', order: 60 }, Toggle),
        )

        const Mirror = createMirrorPanel(ctx)
        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register({ name: 'shell.overlay', id: 'deepseek-web-mirror', order: 85 }, Mirror),
        )

        const PanelIcon = createPanelIcon(ctx)
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            { name: 'sidebar.panellist', id: PANEL_ID, order: 30, label: () => translate(ctx, 'panelTitle') },
            PanelIcon,
          ),
        )

        const PanelPage = createPanelPage(ctx)
        ctx.slots.inject('main', () =>
          ctx.slots.register({ name: 'main', key: PANEL_ID }, PanelPage),
        )
      },
    }
  },
})
