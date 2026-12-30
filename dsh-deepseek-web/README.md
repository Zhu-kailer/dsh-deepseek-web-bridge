# DeepSeek Web Chat (DSH plugin)

[中文说明](README.zh-CN.md)

A [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) plugin that lets the agent talk to the **web version** of DeepSeek at `chat.deepseek.com`, mirror the conversation in a floating chat window, and run a roleplay / two-conversation chat between the Harness side and the web side.

No npm dependencies. The host drives a local Edge/Chrome (its own profile directory) over the Chrome DevTools Protocol using Node's built-in WebSocket.

## Features

### Left sidebar switch and panel

- A **Web DeepSeek** switch at the bottom of the left sidebar (beside Settings).
- A dedicated **Web DeepSeek** entry in the sidebar panel list opens a full settings page:
  - main feature switch (same state as the sidebar switch)
  - show/hide the floating chat window
  - floating window position/size reset
  - clear chat history
  - "float shows" H side / Web side switch
  - "sessions synced to the web" multi-select — only the checked Harness sessions relay messages to the web side (my final replies and, with the sync switch on, your messages); none checked = no automatic syncing; the roleplay target session is always synced
  - roleplay card (character settings, existing-conversation chat, sync options, max turns per run)
- While the switch is on, the agent gets a global tool `deepseek_web_chat({ message, newChat? })`. Other sessions see it too — a short system-prompt note is added for every session while the feature is on.

### Floating chat window

- Shown in the lower-right corner (above the composer); drag the title bar to move, drag the bottom-right corner to resize. Position/size are remembered in `localStorage`; the window is clamped into the viewport on resize.
- A **H side** (blue) / **Web side** (green) toggle shows only DSH-session records or only web-conversation records. Bubbles are color-coded per side.
- The `Chats ▾` menu lists Harness sessions and web conversations; pick one to see only that conversation's records, or follow the most recently active one.
- Records are stored **per conversation**: `dsh:<sessionId>` for Harness sessions and `web:<conversationId>` for web conversations — different conversations do not mix.
- Final assistant replies are forwarded to the web side automatically (and, with the sync switch on, your own messages are too). Outgoing messages are prefixed:
  - `来自Harness User：` for your (human) messages
  - `来自Harness：` for the agent's messages
- Detects new messages typed in the web window (and web replies not produced by the plugin): they are appended to the floating records once stable; during roleplay they are also delivered back to the Harness session.
- Collapse to a small pill, expand again; clear the current thread's history.

### Roleplay mode

- Standard mode: set a character for the web side and for the Harness side, an optional scene/opening, and a max number of turns. Character settings can be **filled from existing conversations**: a Harness session ID or a web conversation name (recent messages are read into the field).
- Web-side conversation name is picked from a **click-to-open list** of the web sidebar (no typing needed).
- **Chat between existing conversations**: turn this switch on and only pick the web conversation name (plus an optional Harness session ID to avoid pulling in the wrong session). Both existing conversations keep their own characters; the plugin reads the last few web messages as background for the first turn.
- **Max turns per run** (1–50, default 8).
- **Mirror my messages to the web side** switch (`syncUser`): when on, your own messages are also sent to the web DeepSeek.
- Each web line injected into the Harness session counts as one turn; the run stops at the limit, on manual stop, on web errors, or when the target session is missing.
- While roleplay is active, `deepseek_web_chat` is temporarily unregistered; it comes back when roleplay stops. Roleplay does not survive a plugin reload.

## Install

Requires DSH (DeepSeek Harness) with the web client and a local Edge or Chrome.

- Install this directory as a local bundle in DSH (Plugins → Add plugin → local directory), or use `plugin_manager` `install_bundle` with the package directory as target.
- Enable the plugin; the **Web DeepSeek** switch appears at the bottom of the left sidebar.

## Quick usage

1. Turn on the switch. The plugin opens a dedicated browser window (Edge/Chrome, profile directory `<DSH_HOME>/deepseek-web/browser-profile`).
2. Sign in once in that window if asked; the session stays in the profile directory.
3. Ask the agent to use `deepseek_web_chat`, e.g.
   - `{ "message": "Explain hash tables in one sentence" }` — continue the current web conversation
   - `{ "message": "…", "newChat": true }` — start a new web conversation first
4. The tool returns `{ ok, reply, source }`; the reply is also mirrored into the floating window and records.
5. Turning the switch off removes the tool and closes the browser window (login stays in the profile).

## How it works

- Host half: `src/index.js` — state/routes (`/dsh-deepseek-web/...`), tool registration, roleplay loop, per-conversation records (`mirror.json`), relay and watcher.
- Browser driver: `src/browser.js` — launches Edge/Chrome with a dedicated profile and drives it via CDP (send text, press Enter/click send, wait for a stable reply, detect the login page, list/open conversations, read messages). Works while the browser window is minimized.
- Client half: `src/client.js` — sidebar switch, panel page, floating chat window.
- State and records:
  - `<DSH_HOME>/deepseek-web/state.json` — switches, roleplay config
  - `<DSH_HOME>/deepseek-web/mirror.json` — per-thread chat records
  - `<DSH_HOME>/deepseek-web/browser-profile/` — browser profile (login session)
- Input/answer detection uses best-effort selectors (`.ds-markdown`, `.ds-message`, …). If DeepSeek's web app changes its markup, update the selectors in `src/browser.js`.

## Configuration

Override `config` in the plugin patch (`cordis.patch.yml`):

- `timeoutMs` — total wait time for a reply (default 180000)
- `loginGraceMs` — wait for the composer/login (default 20000)
- `debugPort` — CDP port (default 9333; falls back to a free port if busy)
- `headless` — run the browser headless (default false; don't enable before the first login)
- `browserPath` — explicit browser executable (null = auto-detect)
- `mirrorAgentReplies` — forward final assistant replies (default true)
- `DSH_DEEPSEEK_BROWSER` environment variable can also select the browser

## Known limits

- Login, captchas and risk checks are done by the user in the browser window; the plugin never handles credentials.
- "Reply finished" is judged by text stability (≈2.1 s), not by the web app's internal state; long pauses in a streaming reply may cut it short.
- Only the text of the last Markdown reply block is taken (no thinking content).
- The plugin talks to whichever web conversation is open in the plugin's browser; web-side conversations are global, not per Harness session.
