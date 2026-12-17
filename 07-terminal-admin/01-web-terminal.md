# Terminal (Root PTY & Mobile VirtualTouchBar)

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `terminal`
- **Keyboard Shortcut:** `Alt+3` / `Ctrl+3` (or Spotlight `Cmd/Ctrl + K` → *Terminal* / *Open Root Terminal*)
- **Category:** `07-terminal-admin` — Shell, Governance & System Maintenance

---

## 1. Overview & Access Control

The **Terminal** module provides a persistent, multi-tab interactive Linux root shell directly inside the browser. It pairs **`@xterm/xterm` v6** (with WebGL acceleration, 10,000-line scrollback, in-buffer search, clickable URLs, Unicode 11, and `.log` serialization) on the frontend with **`node-pty`** (`/bin/bash -i` running in `/root` with `TERM=xterm-256color` and `COLORTERM=truecolor`) over authenticated WebSockets on the backend.

Unlike ephemeral web shells, each backend PTY session retains a **256 KB output ring buffer** and stays alive for **24 hours** after a client disconnects—allowing you to refresh your browser, switch networks, or move from desktop to mobile and resume right where you left off. On smartphones and tablets, a focus-safe 22-key **`VirtualTouchBar`**, `visualViewport` soft-keyboard sizing, and touch-to-scrollback lock provide full control over `nano`, `vim`, `htop`, and shell pipelines.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Persistent multi-tab root bash pseudo-terminal (`node-pty`), mobile `VirtualTouchBar` ergonomics, OS-aware Command Presets library, and session log export |
| **Allowed Roles (RBAC)** | Strictly **`superadmin` only** (`operator`, `viewer`, and `custom` are denied WebSocket shell access) |
| **Granular Policy (FGAC)** | While `/api/terminal/*` REST routes use `auth.requireRole(['superadmin'], 'terminal')`, the WebSocket upgrade handler (`backend/terminalWs.js`) strictly enforces `user.role === 'superadmin'`, returning raw HTTP `403 Forbidden` to any other role (including `custom` roles even if `modules.terminal` is set). |
| **Read vs. Write Permissions** | Full interactive root shell for `superadmin` (and IP-whitelisted client IPs only). No read-only terminal mode exists. |
| **License Tier & Behavior** | Ungated across all license tiers and trial states; governed by JWT authentication, IP Whitelist (`ALLOWED_IPS`), and `superadmin` RBAC. |
| **OS Compatibility** | Cross-distro Linux (`node-pty` spawning `/bin/bash -i`). Built-in **Command Presets** automatically adapt to **Debian/Ubuntu** (`/var/log/syslog`, `apt`, `ufw`) vs. **AlmaLinux/RHEL** (`/var/log/messages`, `dnf`, `firewall-cmd`) via `osAdapter.OS_FAMILY`. |

---

## 2. Interface Layout (Section-by-Section)

The terminal viewport automatically syncs to NexusControl's active theme—Dark Mode (`#09090B` canvas, `#F4F4F5` text, `#06B6D4` cyan cursor) and Light Mode (`#FAFAFA` canvas, `#09090B` text, `#0284C7` blue cursor)—using `'JetBrains Mono', ui-monospace, monospace`.

### 2.1 Top Action Bar & Multi-Session Tabs (`TerminalActionBar`)
- **Session Tabs Strip:** Displays active tabs (e.g., `bash #1`, `bash #2`), persisted across reloads in `localStorage` (`nexus_terminal_tabs`, `nexus_terminal_active_tab`).
  - **Double-click** any tab title to rename it inline.
  - Click **`×`** on any tab (when more than 1 tab is open) to terminate its backend PTY session immediately.
  - Click **`+`** (**Open new terminal session**) to spawn an additional concurrent root shell (up to `MAX_TERMINAL_SESSIONS`, default `10`).
- **Connection Status Pill:** Color-coded indicator (`Connected`, `Connecting`, `Reconnecting`, `Disconnected`).
- **Desktop Toolbar Controls (`md+`):**
  - **Font Size Controls (`-` / `<N>px` / `+`):** Adjusts terminal font between **`11px` and `20px`** (defaults to `13px` on desktop, `11px` on mobile `< 640px`; click `<N>px` to reset; custom sizes persist in `localStorage` under `nexus_terminal_font_size`).
  - **`Copy Selection`** (`Ctrl+Shift+C`), **`Paste Clipboard`** (`Ctrl+Shift+V`), **`Search`** (`Ctrl+Shift+F`), **`Presets`** (**Command Library & Presets**), **`Download .log`**, **`Clear Screen`**, **`Reconnect PTY`**, **`Touch Bar`** toggle, and **`Full-Screen Terminal`**.
- **Mobile Overflow Menu (`< md`):** Groups Font Size, Copy, Paste, Download `.log`, Clear Screen, Reconnect PTY, and Touch Bar toggle cleanly inside a **`More`** (`⋯`) dropdown so the tab strip stays uncluttered.
- **Inline Search Bar (`Ctrl/Cmd+Shift+F`):** Expandable bar beneath the toolbar powered by `@xterm/addon-search` with **`Match Case`** toggle, **`Previous Match` (`Shift+Enter`)**, **`Next Match` (`Enter`)**, **`Close` (`Esc`)**, amber match highlights, and emerald active-match highlight.

### 2.2 Main `xterm.js` Viewport (`TerminalView`)
- **Renderer & Addons:** Loads `FitAddon` (live `ResizeObserver` + `60ms` debounced resize sync), `WebglAddon` (auto-falls back to canvas on WebGL context loss), `SearchAddon`, `WebLinksAddon` (clickable URLs), `Unicode11Addon` (`activeVersion = '11'`), and `SerializeAddon`.
- **Scrollback & Floating Jump Pill:** Maintains **`10,000` lines** of client scrollback; scrolling up reveals a floating **`↓ Bottom`** pill in the bottom-right corner to jump straight back to live output.
- **Mobile Touch Ergonomics:**
  - Locks outer page scrolling and browser pull-to-refresh via CSS (`overscroll-behavior: contain`, `touch-action: none`) plus a direct single-finger touch-to-scrollback listener (`6px` tap deadzone so tap-to-focus remains responsive).
  - Dynamically tracks `window.visualViewport` on viewports `< 1024px` (and in Full-Screen mode) so the terminal and `VirtualTouchBar` resize cleanly above the mobile on-screen keyboard.
  - Disables mobile `autocorrect`, `autocapitalize`, `autocomplete`, and `spellcheck` on `.xterm-helper-textarea` with `enterkeyhint="send"`.

### 2.3 Mobile `VirtualTouchBar`
Automatically shown on screens `< 768px` or coarse-pointer touch devices (`pointer: coarse`), and toggleable on any device via the **`Touch Bar`** toolbar button. Every button prevents focus theft (`onMouseDown`/`onPointerDown` `preventDefault()`, `tabIndex={-1}`) so tapping keys never collapses the mobile keyboard, and triggers a subtle `10ms` haptic pulse (`navigator.vibrate(10)`).

| Key Group | Buttons (Exact Order) | Sent Sequence / Behavior |
| --- | --- | --- |
| **Navigation & Modifiers** | `ESC`, `TAB`, `CTRL`, `ALT` | `\x1B`, `\x09`, sticky one-shot **`CTRL`** (highlights cyan when armed; converts next typed key `A–Z` to `0x01–0x1A` or `@[\]^_?`, strips mobile IME auto-space, then disarms), sticky one-shot **`ALT`** (prefixes next input with `\x1B`, mutually exclusive with `CTRL`) |
| **Cursor / History Arrows** | `↑`, `↓`, `←`, `→` | ANSI CSI sequences `\x1B[A`, `\x1B[B`, `\x1B[D`, `\x1B[C` |
| **Shell Symbols** | `\|`, `/`, `-`, `~` | Literal pipe, slash, dash, and tilde characters |
| **Control Shortcuts** | `^C` *(amber)*, `^D`, `^L` | `\x03` (SIGINT Interrupt), `\x04` (EOF / Exit), `\x0C` (Clear Screen) |
| **`nano` Editor Keys** | `^X`, `^O`, `^W`, `^K`, `^U` *(indigo)* | `\x18` (Exit), `\x0F` (WriteOut / Save), `\x17` (Where Is / Search), `\x0B` (Cut Line), `\x15` (Uncut / Paste) |
| **Utility & Submit** | `Paste` *(cyan)*, `Enter` *(emerald)* | Reads system clipboard into stdin; sends `\r` |

### 2.4 Command Library & Presets Modal (`PresetsDropdown`)
Searchable modal (`Search presets by name, command, or description...`) backed by SQLite `terminal_presets`:
- **12 OS-Aware Built-In Presets:** `htop`, `df -h`, `free -m`, `uptime`, `docker ps -a`, `docker stats --no-stream`, `ss -tulpn`, `ip a`, plus distro-specific log/package/firewall presets (`tail -f /var/log/syslog`, `apt update`, `apt upgrade -y`, `ufw status verbose` on Debian/Ubuntu; `tail -f /var/log/messages`, `dnf check-update`, `dnf update -y`, `firewall-cmd --list-all` on AlmaLinux/RHEL).
- Per-preset **`Insert`** (types into prompt without pressing Enter) and **`Run`** (executes immediately with `\r`), plus **`New Preset`** creation modal and custom preset deletion (built-ins are protected with HTTP `403`).

---

## 3. Functions, Controls & Tools Reference

| Control / Shortcut | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| `+` (`New terminal tab`) | `TerminalActionBar` | Opens a new tab (`bash #N`) and spawns a fresh PTY session over `/api/terminal/ws` | `superadmin` | Audit: **`TERMINAL_SESSION_CONNECT`** |
| Tab Double-Click / `×` (`Close`) | `TerminalActionBar` | Renames tab locally; `×` sends WebSocket `{ type: 'kill' }` (active tab) or `DELETE /api/terminal/sessions/:id` (inactive tab) | `superadmin` | Instant kill; Audit: **`TERMINAL_SESSION_KILL`** |
| `A-` / `<N>px` / `A+` | `TerminalActionBar` / Mobile `More` | Adjusts font (`11px–20px`), saves to `localStorage`, and triggers `fitAddon.fit()` + PTY `resize` | `superadmin` | None |
| `Copy Selection` (`Ctrl/Cmd+Shift+C`) | Toolbar / Keyboard | Copies highlighted `xterm.js` selection via `navigator.clipboard.writeText` | `superadmin` | Toast notification |
| `Paste Clipboard` (`Ctrl/Cmd+Shift+V` / Touch Bar `Paste`) | Toolbar / Touch Bar / Keyboard | Reads clipboard via `navigator.clipboard.readText` and sends as WebSocket `input` | `superadmin` | Toast on permission denial |
| `Search` (`Ctrl/Cmd+Shift+F`) | Toolbar / Keyboard | Searches the 10,000-line scrollback buffer with match highlighting and `Match Case` | `superadmin` | None |
| `Presets` → `Insert` / `Run` / `New Preset` | `PresetsDropdown` | Lists/creates/deletes presets in SQLite `terminal_presets` and injects into active shell | `superadmin` | Built-in presets cannot be deleted (`403`) |
| `Download .log` | Toolbar / Mobile `More` | Serializes active terminal buffer via `SerializeAddon` and downloads `terminal-<sessionId>-<timestamp>.log` | `superadmin` | Toast notification |
| `Clear Screen` | Toolbar / Mobile `More` | Clears `xterm.js` buffer and sends `\x0C` (`Ctrl+L`) to PTY | `superadmin` | None |
| `Reconnect PTY` | Toolbar / Mobile `More` | Resets backoff counter and reattaches WebSocket to the active `sessionId` (replaying 256 KB ring buffer) | `superadmin` | Audit: **`TERMINAL_SESSION_CONNECT`** |
| `Touch Bar` & `Full-Screen` | Toolbar / Mobile `More` | Toggles `VirtualTouchBar` visibility or full-viewport (`fixed inset-y-0 z-40`) mode | `superadmin` | Triggers immediate PTY `resize` |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Launch a Persistent Root Shell, Run Commands & Export Output
1. Sign in as a `superadmin` and press **`Alt+3`** (or **`Ctrl+3`**, or Spotlight `Cmd/Ctrl + K` → *Open Root Terminal*).
2. Wait for the status indicator to turn **`Connected`** (green). Your root shell starts in `/root` (`bash #1`).
3. Run commands directly or click **`Presets`** → **`Run`** on a built-in command (e.g., `ss -tulpn` or `df -h`).
4. Resize the browser window or toggle **`Full-Screen Terminal`**—`FitAddon` automatically sends `{ type: "resize", cols, rows }` so interactive TUIs like `htop` or `journalctl` redraw cleanly.
5. Click **`Download .log`** in the toolbar to export the complete serialized terminal buffer for incident notes.

### Workflow 2: Edit Files with `nano` and Control `htop` on a Phone Using `VirtualTouchBar`
1. Open **Terminal** on a smartphone or tablet—the **`VirtualTouchBar`** appears automatically along the bottom edge, and `visualViewport` keeps it anchored above your soft keyboard.
2. Type `nano /etc/nginx/nginx.conf` and tap the emerald **`Enter`** key.
3. Scroll through the file using the **`↑` / `↓` / `←` / `→`** arrow buttons, or swipe vertically inside the terminal canvas to browse scrollback without triggering browser pull-to-refresh.
4. Tap **`^W`** to search inside `nano`, **`^O`** + **`Enter`** to save (WriteOut), and **`^X`** to exit.
5. To stop a runaway command or `tail -f` stream, tap the amber **`^C`** key. For custom control combinations not shown as dedicated buttons (e.g., `Ctrl+Z` or `Ctrl+A`), tap **`CTRL`** (turns glowing cyan), then type `z` or `a` on your phone keyboard—the sticky modifier transforms that single keystroke and automatically disarms.

### Workflow 3: Manage Multiple Sessions & Recover a Dropped Connection
1. Click **`+`** on the tab bar to open `bash #2` (e.g., tailing logs in `bash #1` while restarting a service in `bash #2`). Double-click the tab name to label it `logs` or `deploy`.
2. If your Wi-Fi or VPN briefly drops, NexusControl automatically retries WebSocket reconnection up to **5 times** with exponential backoff (`1s`, `2s`, `4s`, `8s`, `8s`), reattaching to the still-running backend PTY and replaying up to **256 KB** of missed output.
3. If all 5 automatic retries expire while offline, click **`Reconnect PTY`** once connectivity returns—your shell remains preserved for up to **24 hours** of idle disconnect time.
4. When finished with an extra shell, click **`×`** on its tab to terminate the underlying `bash` process immediately.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 WebSocket & REST Endpoints

| Protocol / Method | Endpoint | Auth & Middleware | Protocol / Purpose |
| --- | --- | --- | --- |
| `WSS` / `WS` | `/api/terminal/ws?sessionId=<id>&cols=<c>&rows=<r>` | Upgrade check: IP Whitelist (`403`) → JWT (`401`) → `user.role === 'superadmin'` (`403`) | Interactive PTY stream; subprotocol `['nexus-terminal', <JWT>]` (fallbacks: `Authorization: Bearer`, `nx_token` cookie, `?token=`). Keepalive `ping`/`pong` every **25s**. |
| `GET` | `/api/terminal/sessions` | `authMiddleware`, `requireRole(['superadmin'], 'terminal')` | Lists active backend PTY sessions (`id`, `title`, `createdAt`, `lastActivity`, `connectedClients`, `cols`, `rows`, `isAlive`) |
| `POST` | `/api/terminal/sessions` | `authMiddleware`, `requireRole(['superadmin'], 'terminal')` | Explicitly spawns a new PTY session (`{ title, cols, rows }`); returns `429` if `MAX_TERMINAL_SESSIONS` reached |
| `DELETE` | `/api/terminal/sessions/:id` | `authMiddleware`, `requireRole(['superadmin'], 'terminal')` | Destroys a PTY session immediately and logs `TERMINAL_SESSION_KILL` |
| `GET` | `/api/terminal/presets` | `authMiddleware`, `requireRole(['superadmin'], 'terminal')` | Returns all built-in + custom presets from SQLite `terminal_presets` |
| `POST` | `/api/terminal/presets` | `authMiddleware`, `requireRole(['superadmin'], 'terminal')` | Creates a custom command preset (`{ title, command, category, description }`) |
| `DELETE` | `/api/terminal/presets/:id` | `authMiddleware`, `requireRole(['superadmin'], 'terminal')` | Deletes a custom preset (`403` for `is_default = 1` system presets) |

#### WebSocket JSON Frame Protocol (`backend/terminalWs.js`)
- **Client → Server:**
  - `{ "type": "input", "data": "<string>" }` *(raw non-JSON text is also accepted as `input`)*
  - `{ "type": "resize", "cols": 120, "rows": 36 }`
  - `{ "type": "attach", "sessionId": "<id>", "cols": 120, "rows": 36 }`
  - `{ "type": "kill", "sessionId": "<id>" }`
  - `{ "type": "ping" }` *(sent every `25s` by `TerminalView.jsx`)*
- **Server → Client:**
  - `{ "type": "session_init", "sessionId": "<id>", "title": "...", "cols": 80, "rows": 24 }`
  - `{ "type": "output", "data": "<utf8 chunk or 256KB ring buffer replay>" }`
  - `{ "type": "pong" }`
  - `{ "type": "session_closed", "sessionId": "<id>", "exitCode": 0, "signal": 0, "reason": "process_exit|killed|ttl_expired|server_shutdown" }`
  - `{ "type": "error", "code": "MAX_SESSIONS_REACHED|SESSION_ERROR", "message": "..." }`

### 5.2 Backend PTY Engine, Storage & Audit Events
- **PTY Spawn (`backend/terminalSessions.js` → `node-pty ^1.1.0`):**
  - Shell: `/bin/bash -i`, `cwd: '/root'`, `name: 'xterm-256color'`, `TERM=xterm-256color`, `COLORTERM=truecolor`, `LANG=en_US.UTF-8`, `LC_ALL=en_US.UTF-8`, `HOME=/root`.
  - Session cap: `MAX_TERMINAL_SESSIONS` env var (default `10`).
  - Persistence: `256 KB` `OutputRingBuffer` per session; `24-hour` idle TTL cleanup timer started when `clients.size === 0` and cancelled on reconnect.
  - Graceful server shutdown (`backend/server.js`): `SIGINT`/`SIGTERM` invokes `terminalSessions.destroyAllSessions()` to kill every active PTY cleanly.
- **SQLite Table (`/opt/NexusControl/backend/metrics.db`):**
  - `terminal_presets` (`id`, `title`, `command`, `category`, `description`, `is_default`, `created_at`).
- **Audit Log Events (`backend/terminalWs.js`, `terminalSessions.js`, `terminalRouter.js` → SHA-256 ledger):**
  - `TERMINAL_SESSION_CONNECT` — logs `cols`, `rows`, `title`, `isNew`.
  - `TERMINAL_SESSION_CLOSE` — logs `reason` (`client_disconnect`, `process_exit` with `exitCode`/`signal`, or `ttl_expired`).
  - `TERMINAL_SESSION_KILL` — logs `via` (`websocket` or `rest_api`).

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Triple-Layer Upgrade Gate:** Every WebSocket connection to `/api/terminal/ws` must pass (1) IP Whitelist (`ALLOWED_IPS`), (2) valid JWT verification (sent via `Sec-WebSocket-Protocol` so tokens are not leaked into Nginx access logs), and (3) strict `user.role === 'superadmin'` check before the socket is ever upgraded.
- **Session Cap & Zombie PTY Prevention:** `MAX_TERMINAL_SESSIONS` (default `10`) prevents fork-bombing PTY resources; idle disconnected sessions are automatically reaped after `24 hours`, explicit tab closes kill the PTY immediately, and backend restarts destroy all open PTYs via `destroyAllSessions()`.
- **Global Shortcut Isolation (`App.jsx`):** When focus is inside `.xterm`, NexusControl suppresses panel-wide navigation hotkeys so keystrokes go strictly to your shell.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **Terminal disconnects immediately with `401` / `403` (`Authentication required` or `Client IP is not in whitelist`)** | Logged in as a non-`superadmin` role (`operator`/`viewer`/`custom`), expired JWT, or client IP excluded from `ALLOWED_IPS`. | Sign in as a `superadmin`, ensure your current IP is permitted in `ALLOWED_IPS`, or re-authenticate if your session expired. |
| **WebSocket fails behind Nginx reverse proxy or drops every 60s** | Nginx `location` block is missing WebSocket upgrade headers or `proxy_read_timeout` is too short. | Add `proxy_http_version 1.1; proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade"; proxy_read_timeout 86400s;` to the panel Nginx vHost (the built-in 25s ping also keeps healthy proxies alive). |
| **`Maximum concurrent terminal sessions (10) reached` (close code `4029`)** | `10` active or detached (within 24h TTL) PTY sessions are already alive in memory. | Close unused tabs (`×`) to kill their sessions, or increase `MAX_TERMINAL_SESSIONS` in `/opt/NexusControl/backend/.env` and restart `nexuscontrol`. |
| **`Clipboard copy/read permission denied` toast** | Browser Clipboard API (`navigator.clipboard`) requires a secure context (`https://` or `localhost`) and explicit browser clipboard permission. | Access NexusControl over **HTTPS** (configure TLS via **SSL & Certificates** `Alt+S`), or use native browser right-click / long-press paste when on plain HTTP. |
| **`VirtualTouchBar` is hidden on a tablet or hybrid laptop** | Viewport width is `>= 768px` and the browser reports a fine pointer (`mouse`/`trackpad`). | Tap the **`Touch Bar`** toggle button in the top action bar (or inside the mobile **`More`** menu) to enable it manually. |
| **WebGL rendering glitches on older GPUs / headless browsers** | Hardware WebGL context loss or restricted GPU driver. | `TerminalView` automatically catches `WebglAddon` errors and context-loss events, disposing WebGL and falling back cleanly to the standard DOM/canvas renderer. |
