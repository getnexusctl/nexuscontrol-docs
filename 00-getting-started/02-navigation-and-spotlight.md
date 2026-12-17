# Navigation, Themes & Spotlight Command Palette

- **NexusControl Version:** `v1.16.7`
- **Shell Components:** `SidebarNav`, `TopHeader`, `MobileNav`, `CommandPalette` (Spotlight), `ThemeProvider`, `ThemeToggle`, `config/navigation.js`, `config/monacoTheme.js`
- **Keyboard Shortcut:** `Cmd + K` (macOS) or `Ctrl + K` (Windows/Linux) for Spotlight; `Alt + <Key>` / `Ctrl + 0..9` for direct screen jumps
- **Category:** `00-getting-started`

---

## 1. Overview & Access Control

NexusControl uses an **Adaptive Tri-Mode Navigation Shell** (Desktop collapsible sidebar, compact Tablet rail, and Mobile ergonomic bottom dock + slide-up sheet) paired with **NexusControl Spotlight** (`Cmd/Ctrl + K`) and the **Precision Infrastructure** Light/Dark/System theme engine.

Every navigation surface dynamically adapts to the authenticated user's RBAC role (`superadmin`, `operator`, `viewer`, `custom`) and Fine-Grained Access Control (FGAC) policies (`granular_policies`).

| Property | Value |
| --- | --- |
| **Primary Purpose** | Zero-friction keyboard and touch navigation across all 22 top-level screens, 12 deep-linked Docker tabs, 11 quick actions, and live infrastructure search, with synchronized Light/Dark theming |
| **Allowed Roles (RBAC)** | All authenticated roles (`superadmin`, `operator`, `viewer`, `custom`) — shell visibility and Spotlight entries are filtered per user |
| **Role-Based Sidebar Filtering** | `getNavItemsForRole(role, granularPolicies)` in `config/navigation.js`:<br>• `superadmin`: sees all **22** top-level screens.<br>• `operator`: sees **17** screens (hides SuperAdmin-only `Terminal`, `Zero Trust VPN`, `Users & Roles`, `Optimization Wizard`, `Notifications & Alerts`).<br>• `viewer`: sees **11** read-only screens (`Overview`, `Web Apps Hub`, `App Manager`, `PostgreSQL`, `MySQL / MariaDB`, `Redis Cache`, `Cron & Tasks`, `Firewall & Shield`, `Audit Log`, `System Updates`, `License & Billing`).<br>• `custom`: sees **only** modules where `granular_policies.modules[<id>] === true`; empty category headers are automatically pruned (`pruneEmptyHeaders`). |
| **Spotlight RBAC & FGAC Filtering** | `CommandPalette.jsx` filters Pages, Docker Tabs, Quick Actions, and live resource fetches (`allowDocker`, `allowGit`, `allowVhosts`). Docker mutating Quick Actions (`Run New Container`, `Pull Image`, `Build from Dockerfile`, `Create Stack`) additionally check `requireUnrestrictedDocker` (`allowed_containers` must include `'*'` for `custom` roles). |
| **Server-Side Enforcement** | Even if a user presses a direct hotkey for a hidden screen, every backend API enforces `authMiddleware` + `requireRole` + FGAC jails server-side (`HTTP 403 Forbidden`). |
| **License Tier & Behavior** | Shell navigation, theming, and Spotlight are **ungated** across all license states (`trial_active`, `pro`, `agency`, `enterprise`, `grace_period`, `expired`). `TopHeader` surfaces subtle license pills when `<= 5` trial days remain, during `grace_period`, or when `expired`. |

---

## 2. Interface Layout (Section-by-Section)

### 2.1 Desktop & Tablet Adaptive Sidebar (`SidebarNav.jsx`)
Visible at `md` (`>= 768px`) and hidden on mobile (`hidden md:flex`). Supports two widths persisted in `localStorage['nexus_sidebar_collapsed']`:
- **Expanded Mode (`w-60` / `240px`):** Full logo, hostname, `PRO` badge, collapse button (`ChevronLeft`), Spotlight launcher (`Commands...` + `⌘K`), categorized navigation links with inline `Alt+<key>` shortcut pills, and bottom profile card (`OsBadge`, `username`, `role` badge, live SSE `Active Stream` / `Disconnected` dot, and **Log out** button).
- **Compact Rail Mode (`w-16` / `64px`):** Icon-only rail with left active accent bar (`#0284C7` / `#06B6D4`), horizontal dividers in place of category headers, floating dark hover tooltips (`Label` + `Alt+<key>`), bottom expand button (`ChevronRight`), and OS icon badge.
- **Category Groupings (6 sections, 22 screens):**
  1. *(Core — unheaded top item)*: `Overview`
  2. **Applications:** `Web Apps Hub`, `App Manager`, `Git Deployments`, `Docker`, `Domains & Proxy`
  3. **Data & Cache:** `PostgreSQL`, `MySQL / MariaDB`, `Redis Cache`
  4. **System:** `Files`, `Terminal`, `Cron & Tasks`
  5. **Security:** `SSL & Certificates`, `Firewall & Shield`, `Zero Trust VPN`, `Users & Roles`, `Audit Log`
  6. **Maintenance:** `Backups`, `Optimization Wizard`, `Notifications & Alerts`, `System Updates`, `License & Billing`

### 2.2 Fixed Top Header (`TopHeader.jsx`)
Fixed `h-16` (`64px`) frosted-glass bar (`backdrop-blur-md`) spanning the viewport width right of the sidebar (`left-0 md:left-16 xl:left-60`, or `md:left-16` when collapsed):
- **Left:** Mobile `NexusLogo` (`< md`), breadcrumb `NexusControl /` (`sm+`), active screen icon chip, and current screen title.
- **Center (`md+`):** Wide Spotlight search button (`"Search commands or jump to screen..."` + `⌘ K` keycap).
- **Right:**
  - Mobile Spotlight search icon button (`< md`).
  - Conditional **License Status Pill** (`Trial: N days left → Activate` when `<= 5` days remain, `Grace Period`, or `License Expired → Activate`) clicking through to `License & Billing`.
  - **Live Mini Hardware Chips (`lg+`):** Real-time `CPU %` and `RAM %` readouts fed by the SSE telemetry stream.
  - **Stream Status Pill (`sm+`):** `Live` (pulsing emerald dot) or `Connecting` (amber).
  - **User Role Badge (`xs+`):** Color-coded uppercase role pill (`superadmin` purple, `operator` blue, `viewer`/`custom` amber; hover shows `Logged in as <username> (<role>)`).
  - **Notifications Bell (`superadmin` only):** Quick toggle to `Notifications & Alerts` (`alerts`).
  - **Theme Toggle:** Dropdown switcher for `Light`, `Dark`, and `System`.

### 2.3 Mobile Bottom Dock & "More" Slide-Up Sheet (`MobileNav.jsx`)
Visible strictly below `md` (`< 768px`) with safe-area inset padding (`env(safe-area-inset-bottom)`):
- **Fixed 5-Slot Bottom Dock (`h-16`, `grid-cols-5`):** Displays up to 4 role-permitted `primaryMobile: true` destinations (`Overview`, `Docker`, `Files`, `Terminal`) with a top cyan active bar, plus the 5th **`More`** button (highlighted emerald whenever a secondary module is active).
- **"More" Slide-Up Bottom Sheet (`max-h-[85vh]`):**
  - Drag handle bar, hostname + `OsBadge` + live stream dot, close (`X`) button.
  - **Live Mini Hardware Status Bar:** Real-time `CPU Load` and `Memory Load` progress bars.
  - **Additional Modules (`grid-cols-2`):** Touch-friendly (`min-h-[48px]`) cards for every remaining role-permitted screen.
  - **System Controls:** **`Spotlight (Cmd+K)`** button, embedded **`ThemeToggle`**, and full-width **`Log Out of NexusControl`** button.

### 2.4 Spotlight Command Palette Modal (`CommandPalette.jsx`)
Triggered via `Cmd/Ctrl + K`, the TopHeader search bar, Sidebar `Commands...`, or Mobile `Spotlight (Cmd+K)`:
- **Modal Shell:** Centered `max-w-2xl` dialog (`role="dialog"`, `aria-modal="true"`) over a dimmed backdrop (`backdrop-blur-xs`).
- **Search Input Header:** Auto-focused text input (`"Search pages, Docker tabs, actions, containers, apps, domains..."`), live-search spinner (`Loader2`), clear (`X`) button, and `ESC` badge.
- **Grouped Results List (`max-h-[65vh] sm:max-h-[440px]`):** Deterministically ordered into up to **6 categories** with per-section result counts and highlighted substring matches (`<HighlightMatch>`):
  1. `Pages`
  2. `Docker Tabs`
  3. `Quick Actions`
  4. `Containers` *(live)*
  5. `Apps` *(live)*
  6. `Domains` *(live)*
  - Every result row uses comfortable touch height (`min-h-[44px]`), icon chip, title, optional status badge (`running`/`live`/`HTTPS` in emerald), single-line description, optional shortcut pill (`sm+`), and active right-arrow indicator.
- **Footer Shortcut Guide:** Displays `↑` `↓ navigate`, `↵ open`, total result count (`sm+`), and `NexusControl Spotlight`.

---

## 3. Functions, Controls & Tools Reference

### 3.1 Complete Global Keyboard Shortcuts Table (`App.jsx` & `navigation.js`)

> **Modifier Rule:** Number shortcuts (`0`–`9`) accept **either `Alt + <Digit>` or `Ctrl + <Digit>`**. Letter shortcuts require **`Alt + <Letter>`** so they never hijack OS/browser shortcuts (`Ctrl+C`, `Ctrl+F`, `Ctrl+R`, etc.). All global shortcuts are automatically disabled while typing in inputs, textareas, selects, `contenteditable` fields, Monaco Editor (`.monaco-editor`), or Web Terminal (`.xterm`).

| Shortcut | Destination / Action | Tab ID | Aliases | Permitted Roles |
| --- | --- | --- | --- | --- |
| `Cmd + K` / `Ctrl + K` | Toggle **NexusControl Spotlight** | *(modal)* | — | All roles |
| `Alt + 1` / `Ctrl + 1` | Overview | `overview` | `telemetry` | `superadmin`, `operator`, `viewer` |
| `Alt + 2` / `Ctrl + 2` | Files | `files` | — | `superadmin`, `operator` |
| `Alt + 3` / `Ctrl + 3` | Terminal | `terminal` | — | `superadmin` |
| `Alt + 4` / `Ctrl + 4` | Docker | `docker` | — | `superadmin`, `operator` |
| `Alt + 5` / `Ctrl + 5` | Domains & Proxy | `vhosts` | `domains` | `superadmin`, `operator` |
| `Alt + 6` / `Ctrl + 6` | Audit Log | `audit` | — | `superadmin`, `operator`, `viewer` |
| `Alt + 7` / `Ctrl + 7` | Backups | `backups` | — | `superadmin`, `operator` |
| `Alt + 8` / `Ctrl + 8` | Users & Roles | `users` | — | `superadmin` |
| `Alt + 9` / `Ctrl + 9` | Zero Trust VPN | `network` | `vpn`, `wireguard` | `superadmin` |
| `Alt + 0` / `Ctrl + 0` | Notifications & Alerts | `alerts` | — | `superadmin` |
| `Alt + H` | Web Apps Hub | `apphub` | `hub`, `marketplace`, `installer` | `superadmin`, `operator`, `viewer` |
| `Alt + P` | App Manager | `process` | `apps`, `applications`, `paas` | `superadmin`, `operator`, `viewer` |
| `Alt + G` | Git Deployments | `git-deployments` | `git`, `github` | `superadmin`, `operator` |
| `Alt + D` | PostgreSQL | `database` | `postgres` | `superadmin`, `operator`, `viewer` |
| `Alt + M` | MySQL / MariaDB | `mysql` | `mariadb` | `superadmin`, `operator`, `viewer` |
| `Alt + R` | Redis Cache | `redis` | `cache` | `superadmin`, `operator`, `viewer` |
| `Alt + C` | Cron & Tasks | `cron` | `tasks`, `crontab` | `superadmin`, `operator`, `viewer` |
| `Alt + S` | SSL & Certificates | `ssl` | `certificates`, `letsencrypt` | `superadmin`, `operator` |
| `Alt + F` | Firewall & Shield | `security` | `firewall`, `fail2ban`, `intrusion` | `superadmin`, `operator`, `viewer` |
| `Alt + W` | Optimization Wizard | `wizard` | `optimizer` | `superadmin` |
| `Alt + U` | System Updates | `updates` | `settings` | `superadmin`, `operator`, `viewer` |
| `Alt + L` | License & Billing | `license` | `billing` | `superadmin`, `operator`, `viewer` |

**Inside Spotlight Modal:**
- `ArrowDown` (`↓`) / `ArrowUp` (`↑`): Wrap-around selection across all visible grouped results (auto-scrolls active row into view).
- `Enter` (`↵`): Executes selected entry and closes Spotlight.
- `Escape` (`Esc`): Closes Spotlight immediately.

### 3.2 Spotlight Indexed Sub-Tabs & Quick Actions (`CommandPalette.jsx`)

- **Overview Sub-Section Jump Points (`Pages`):** `Live Telemetry & Gauges`, `Processes & Systemd Services`, `System Logs (Journal Streamer)` (all permitted `overview` users), plus **`VPS Memory & OOM Stabilization`** (`superadmin` only → deep-links to `updates` / `subTab: 'os'`).
- **All 12 Deep-Linked `Docker Tabs`** *(visible when user has `docker` access)*:
  `Overview`, `Containers`, `Stacks (Compose YAML)`, `Images`, `Volumes`, `Networks`, `Registries`, `Environments (Env Profiles)`, `Configs (Templates)`, `Activity (Live Events)`, `Schedules (Cron Automation)`, `Settings (daemon.json & Prune)`.
- **All 11 `Quick Actions`:**

| Quick Action | Target / Intent | Required Access |
| --- | --- | --- |
| **Toggle Dark / Light Theme** | Cycles `ThemeProvider.toggleTheme()` (`dark → light → system`) + info toast | All roles |
| **Docker: Run New Container** | `docker` / `subTab: 'containers'` / `action: 'run_container'` | `superadmin`, `operator`, or unrestricted `custom` (`docker` + `allowed_containers: ['*']`) |
| **Docker: Pull Image** | `docker` / `subTab: 'images'` / `action: 'pull_image'` | Unrestricted `docker` |
| **Docker: Build from Dockerfile** | `docker` / `subTab: 'images'` / `action: 'build_dockerfile'` (opens `DockerfileBuilderModal`) | Unrestricted `docker` |
| **Docker: Create Stack** | `docker` / `subTab: 'stacks'` / `action: 'create_stack'` | Unrestricted `docker` |
| **Git: Deploy New Application** | `git-deployments` / `action: 'new_app'` (opens New Git App wizard) | `superadmin`, `operator`, or `custom` (`git-deployments`) |
| **Git: Manage Credentials & Webhooks** | `git-deployments` / `action: 'credentials'` (opens Settings modal on `ssh` tab) | `superadmin`, `operator`, or `custom` (`git-deployments`) |
| **Domains: Create New Nginx Virtual Host** | `vhosts` / `action: 'create_vhost'` | `superadmin`, `operator`, or `custom` (`vhosts`) |
| **Backups: Trigger Manual Snapshot** | `backups` / `action: 'manual_snapshot'` | `superadmin`, `operator`, or `custom` (`backups`) |
| **System: Check / Apply VPS OOM Stabilization** | `updates` / `subTab: 'os'` | `superadmin` only |
| **Open Web Terminal (Root SSH / PTY)** | `terminal` (`Alt + 3`) | `superadmin` only |

### 3.3 Theme System (`ThemeProvider.jsx`, `ThemeToggle.jsx`, `index.html`, `monacoTheme.js`)
- **Three Modes:** `Light` (Alabaster `#FAFAFA` canvas, `#FFFFFF` surface, `#0284C7` sky accent), `Dark` (Obsidian `#09090B` canvas, `#111114` surface, `#06B6D4` cyan accent — default on first visit), and `System` (tracks OS `prefers-color-scheme: dark` live).
- **Zero-FOUC Boot:** An inline script in `frontend/index.html` reads `localStorage['nexus_theme']` and toggles `<html class="dark">` + `documentElement.style.colorScheme` before React mounts.
- **Monaco Code Editor Sync:** `frontend/src/config/monacoTheme.js` registers custom theme **`nexus-dark`** (`vs-dark` base with `#09090B` editor background, `#111114` gutter, `#06B6D4` cursor, and `'JetBrains Mono'` font). All Monaco editors across File Manager and Docker inspect/YAML/Dockerfile editors dynamically bind `resolvedTheme === 'dark' ? 'nexus-dark' : 'light'`.

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Deep-Linking Directly to a Docker Sub-Tab via Spotlight
1. Press `Cmd + K` (macOS) or `Ctrl + K` (Windows/Linux) from any screen.
2. Type `daemon.json` or `compose yaml` (multi-word substring search matches labels, descriptions, categories, and keyword synonyms).
3. Use `↑` / `↓` to highlight **`Docker → Settings (daemon.json & Prune)`** or **`Docker → Stacks (Compose YAML)`** under **Docker Tabs**.
4. Press `Enter`. NexusControl switches to `docker` and passes `{ target: 'docker', subTab: 'settings' }` (or `'stacks'`) so `DockerView` opens directly on that sub-tab.

### Workflow 2: Finding a Live Container, Git App, or Nginx Domain by Name
1. Open Spotlight (`Cmd/Ctrl + K`).
2. Type at least **2 characters** of the resource name (e.g., `nginx-proxy`, `api.example.com`, or `postgres`).
3. After a `180ms` debounce, Spotlight queries your permitted live endpoints in parallel (indicated by the spinning cyan loader in the search bar) and displays up to 6 matches per group under **`Containers`**, **`Apps`**, and **`Domains`**.
4. Select a match and press `Enter`:
   - Selecting a **Container** opens `Docker → Containers` with the container search filter pre-populated (`search: <name>`).
   - Selecting a **Domain** opens `Domains & Proxy` with the domain search filter pre-populated (`search: <domain>`).
   - Selecting a **Git App** opens `Git Deployments`.

### Workflow 3: Running a Quick Action Without Touching the Mouse
1. Press `Cmd/Ctrl + K`.
2. Type `dockerfile` to highlight **`Docker: Build from Dockerfile`**, or type `theme` to highlight **`Toggle Dark / Light Theme`**, or type `earlyoom` (as `superadmin`) to highlight **`System: Check / Apply VPS OOM Stabilization`**.
3. Press `Enter`. The action runs immediately—opening the `DockerfileBuilderModal`, cycling the active theme with a toast, or navigating directly to the VPS OOM Stabilization section.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 Spotlight Parallel Live-Search Endpoints (`CommandPalette.jsx`)

Live search triggers once per modal open when `query.trim().length >= 2`, debounced by **`180 ms`**, guarded by an `AbortController`, and executed in parallel via `Promise.allSettled(...)`:

| Group | REST Endpoint | Pre-Fetch Permission Check | Matching Fields | Result Cap & Deep-Link Intent |
| --- | --- | --- | --- | --- |
| **Containers** | `GET /api/docker/containers` | `canAccess({ moduleId: 'docker', roles: ['superadmin', 'operator'] })` | `name`, `image`, `state`, `status`, `shortId` | Up to `6`; navigates `{ target: 'docker', subTab: 'containers', search }` |
| **Apps** | `GET /api/git/apps` | `canAccess({ moduleId: 'git-deployments', roles: ['superadmin', 'operator'] })` | `name`, `slug`, `domain`, `repo_url`, `deploy_mode` | Up to `6`; navigates `{ target: 'git-deployments' }` |
| **Domains** | `GET /api/vhosts` | `canAccess({ moduleId: 'vhosts', roles: ['superadmin', 'operator'] })` | `domain`/`serverName`/`filename`, `type`, `proxyPass`, `root` | Up to `6`; navigates `{ target: 'vhosts', search: domain }` |

### 5.2 Deep-Linking Intent Architecture (`App.jsx`)
- `CommandPalette` invokes `onSpotlightNavigate(intent)` with `{ target, subTab?, action?, search? }`.
- `App.jsx` calls `setActiveTab(intent.target)` and stamps `setSpotlightIntent({ ...intent, _ts: Date.now() })` so repeated triggers of the same action always re-fire effects.
- Five views accept `spotlightIntent` and `onConsumeSpotlightIntent`: `DockerView`, `GitDeploymentsView`, `VHostView`, `BackupsView`, and `UpdatesView`. Each view verifies `spotlightIntent.target === '<its-id>'`, applies `subTab` / `search` / modal-open state, and calls `onConsumeSpotlightIntent()` to clear the intent cleanly.

### 5.3 Client-Side Storage Keys & CSS Variables

| Storage | Key | Values / Default | Purpose |
| --- | --- | --- | --- |
| `localStorage` | `nexus_theme` | `'dark'` (default), `'light'`, `'system'` | Active theme preference (read synchronously by `index.html` FOUC script and `ThemeProvider`) |
| `localStorage` | `nexus_sidebar_collapsed` | `'true'` / `'false'` (default `'false'`) | Persists Desktop/Tablet sidebar expanded vs. compact rail state |
| `localStorage` | `nx_token` | Signed JWT string | Authenticated session bearer token |
| `sessionStorage` | `nx_dismiss_2fa_banner` | `'true'` | Remembers SuperAdmin 2FA reminder banner dismissal for the current browser tab session |
| *(In-Memory React State)* | `activeTab` | Defaults to `'overview'` | Active screen ID (resets to `overview` on hard page refresh) |

- **Root Semantic CSS Variables (`frontend/src/index.css`):** `--bg-canvas`, `--bg-surface`, `--bg-muted`, `--border-subtle`, `--accent-primary`, `--accent-success`, `--text-primary`, `--text-secondary`, plus offline-safe font stacks (`Inter, system-ui, -apple-system, sans-serif` and `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace`).

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Active-Element Hotkey Guard (`App.jsx`):** Global `keydown` listeners exit immediately when focus is inside `<input>`, `<textarea>`, `<select>`, `[contenteditable]`, `.monaco-editor`, or `.xterm`, preventing accidental tab switches while editing files or running shell commands.
- **Non-Blocking Partial Live Search:** Because Spotlight uses `Promise.allSettled` with `AbortController`, if Docker is not installed (`--no-docker`), slow, or returns an error (`403`/`500`), static pages, actions, Git apps, and Nginx domains still render immediately with zero error toasts.
- **FGAC Docker Jail Protection:** Users with `custom` roles restricted to specific `allowed_containers` (without wildcard `'*'`) cannot see global Docker creation/pull/build/stack Quick Actions in Spotlight, matching the backend `requireUnrestrictedDocker` middleware.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **Modules or Quick Actions are missing from Sidebar or Spotlight** (e.g., `Terminal`, `Users & Roles`, `VPS OOM Stabilization`, or `Docker: Build from Dockerfile`) | Filtered by your RBAC role (`operator`/`viewer`) or `custom` FGAC policy (`modules` or `allowed_containers` jail) | Check your role pill in `TopHeader`. Ask a `superadmin` to grant the required role or module permission in **Users & Roles** (`Alt + 8`). |
| **`Alt + <Letter>` produces special characters on macOS** | macOS maps the Option (`⌥`) key to accented Unicode characters in browsers | Use **`Cmd + K`** (Spotlight) to jump to any screen or sub-tab by name, or use **`Ctrl + 0..9`** for numbered screens. |
| **Global shortcuts stop responding while on Files or Terminal** | Focus is currently inside the Monaco Code Editor (`.monaco-editor`) or xterm.js terminal (`.xterm`) where the Active-Element Guard intentionally yields all keystrokes to the editor/shell | Click outside the editor/terminal (e.g., on the TopHeader or Sidebar) or click the Spotlight search bar directly. |
| **Live Containers / Apps / Domains do not appear in Spotlight** | Query is fewer than `2` characters, or your role lacks read permission for `docker`, `git-deployments`, or `vhosts` | Type at least 2 characters (e.g., `ng` or `db`) and wait ~`180ms`. Live results are cached while Spotlight stays open; close and reopen (`Esc` → `Cmd/Ctrl + K`) to refresh newly created resources. |
| **Theme flashes or Monaco Editor stays dark in Light Mode** | Stale browser cache from an older build or `Theme` is set to `System` while your OS is in Dark Mode | Open the **Theme Toggle** dropdown in `TopHeader` and explicitly choose **`Light`** or **`Dark`**, then hard-reload (`Ctrl/Cmd + Shift + R`). |
