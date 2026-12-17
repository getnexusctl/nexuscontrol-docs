# App Manager (PaaS Processes & Systemd Runtime)

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `process` (Aliases: `apps`, `applications`, `paas`)
- **Keyboard Shortcut:** `Alt+P` (or Spotlight `Cmd/Ctrl + K` → *App Manager*)
- **Category:** `03-deployments` — Applications & CI/CD

---

## 1. Overview & Access Control

The **App Manager** (`Process & Application Manager`) is NexusControl's lightweight, zero-dependency PaaS process supervisor. Rather than requiring PM2, Supervisord, or an external daemon, NexusControl provisions and supervises background applications directly as **native Linux `systemd` service units** (`nc-app-<name>.service`).

Each managed application receives:
- A dedicated `systemd` service file at `/etc/systemd/system/nc-app-<name>.service` configured with `Restart=always`, `RestartSec=5`, and `WantedBy=multi-user.target` (providing automatic crash recovery and boot persistence out of the box).
- An isolated `0600`-permissioned environment file at `/opt/NexusControl/apps/<name>/.env` loaded via `EnvironmentFile=`.
- Live telemetry polling (`MainPID`, `ActiveState`, `SubState`, `%CPU`, resident memory in MB, and formatted uptime) refreshed every `3.5s`.
- Real-time stdout/stderr log streaming directly from Linux `journald` (`journalctl -u nc-app-<name>.service -n 100 -f`).

> **App Manager vs. Git Deployments:** Use **App Manager** (`Alt+P`) to supervise custom scripts, compiled binaries, or manually uploaded Node.js/Python/Go apps on the server. Use **Git Deployments** (`Alt+G`) when you want automated GitHub/GitLab cloning, build pipelines, zero-downtime release symlinks, Nginx/SSL wiring, or push webhooks.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Provision, supervise, inspect, configure `.env`, stream `journald` logs, and tear down native `systemd` application services (`nc-app-*.service`) |
| **Allowed Roles (RBAC)** | `superadmin`, `operator`, `viewer`, `custom` |
| **Granular Policy (FGAC)** | `granular_policies.modules.process` (controls sidebar visibility and API access for `custom` users) |
| **Read vs. Write Permissions** | `viewer` (and `custom` with `process`) can list apps (`GET /api/process`), inspect `.env` variables (`GET /api/process/:name/env`), and stream live journal logs (`GET /api/process/:name/logs`). Deploying (`POST /api/process`), starting/stopping/restarting (`POST /api/process/:name/action`), editing `.env` (`PUT /api/process/:name/env`), and deleting units (`DELETE /api/process/:name`) strictly require `superadmin`, `operator`, or `custom` with `process` (`403 Forbidden` for `viewer`). Note: action buttons remain visible in the UI for `viewer` accounts and are enforced server-side. |
| **License Tier & Behavior** | Ungated across all license tiers and trial states; governed strictly by JWT authentication and RBAC/FGAC middleware. |
| **OS Compatibility** | Fully supported on **Debian/Ubuntu** and **AlmaLinux/RHEL** hosts running `systemd` as PID 1 (`systemctl`, `journalctl`, `ps`). Not supported inside minimal non-systemd containers lacking an active `systemd` daemon. No PM2 or external process supervisor installation is required. |

---

## 2. Interface Layout (Section-by-Section)

### 2.1 Top Header & Action Controls
- **Title Block:** Indigo `Layers` icon badge, **`Process & Application Manager`** heading with `PaaS` monospace pill, and subtitle (*Native systemd process supervision, automated restarts, environment isolation & log streaming*).
- **Header Actions:**
  - **Refresh Icon Button** (`title="Refresh application states"`): Triggers an immediate manual fetch of `GET /api/process` with a spinning animation and error toast feedback on failure.
  - **`Deploy App`** (primary indigo button): Opens `DeployAppModal` to provision and launch a new `nc-app-<name>.service` unit.

### 2.2 Aggregate Telemetry KPI Row
A 4-card responsive summary strip (`2` columns on mobile, `4` columns on `sm+`) recomputed on every `3.5s` poll cycle:
1. **Managed Units:** Total count of discovered `nc-app-*.service` units.
2. **Running Units:** Count of units in `running` state (emerald); appends an inline rose `(<N> failed)` badge whenever one or more units are in `failed` state, plus `<N>% active` (or `No units deployed`).
3. **App CPU Total:** Summed `%CPU` across all currently running managed units (`Across <N> live worker(s)`).
4. **App RAM Total:** Summed resident memory (`RSS`, displayed in `MB`) across all running managed units (`Resident Memory Footprint`).

### 2.3 Search Bar & View Mode Switcher
- **Search Input:** Placeholder *"Search applications by name, command, or status..."* — filters the visible list client-side against `name`, `cmd`, and `status`.
- **View Mode Switcher:** Segmented icon toggle switching between:
  - **Grid View** (`LayoutGrid`, default) — 1-column mobile, 2-column `md`, 3-column `lg` `AppCard` grid.
  - **Table View** (`List`) — compact horizontally scrollable `AppTable` suited for dense multi-service servers.

### 2.4 Application List (Grid Cards vs. Table View)
- **Status Badges (consistent across Grid and Table views):**
  - `running` (emerald pill with pulsing dot): `ActiveState === 'active'` and `SubState === 'running'`.
  - `failed` (rose pill): `ActiveState === 'failed'` or `SubState === 'failed'`.
  - `inactive` (zinc pill): stopped, dead, or other non-running states.
- **Grid Card (`AppCard`):**
  - Header with app name, unit filename (`nc-app-<name>.service`), and status pill.
  - Monospace command & directory box (`$ <cmd>` and folder icon with `cwd`).
  - 3-column live telemetry bar: **CPU** (`%`), **RAM** (`MB`), and **Uptime** (`Xd Xh Xm Xs` or `Offline`).
  - Metadata footer: `Main PID: <pid | —>` and `State: <subState | activeState>`.
  - Action button bar: **Stop** (when running) or **Start** (when stopped/failed), **Restart**, **View Live Journal Logs**, **Manage Environment Variables**, and right-aligned **Delete Application Unit**.
- **Table View (`AppTable`):**
  - Columns: `Application` (name + `nc-app-<name>.service`), `Status`, `PID`, `CPU (%)`, `RAM (MB)`, `Uptime`, `Command` (truncated with full tooltip), and `Actions`.
  - Visual threshold highlights: CPU values `> 10%` and RAM values `> 150 MB` render in bold amber (`text-amber-500`) for quick anomaly spotting.
- **Loading & Empty States:**
  - Initial load shows *"Querying systemd units..."* (`systemctl list-units --type=service`).
  - Empty state displays *"No applications deployed yet"* with a **`Deploy First Application`** CTA (or *"No matching applications found"* when search yields zero matches).

### 2.5 Modals & Drawers
1. **Deploy Application (PaaS) Modal (`DeployAppModal`):**
   - **Quick Template Presets:** Three 1-click preset pills that pre-fill `ExecStart Command` and starter `.env` rows:
     - `Node.js (node server.js)` → `PORT=3000`, `NODE_ENV=production`
     - `Python (python3 app.py)` → `PORT=8000`, `PYTHONUNBUFFERED=1`
     - `Go Binary (./main)` → `PORT=8080`, `GIN_MODE=release`
   - **Form Inputs:**
     - `App Identifier (Alphanumeric only) *` — Strips non-`[a-zA-Z0-9]` characters as you type, previews `nc-app-<name>.service` inline, and auto-populates Working Directory until manually edited.
     - `ExecStart Command *` — Exact command executed by `systemd` inside the working directory.
     - `Working Directory (CWD)` — Defaults to `/opt/NexusControl/apps/<name>` and is created automatically if it does not exist.
     - `Initial Environment Variables (.env)` — Key/Value row builder (defaults to `PORT=3000` and `NODE_ENV=production`) with **`Add Row`** and per-row trash buttons.
   - Footer: **`Cancel`** and **`Provision & Launch App`**.
2. **Environment Variables Modal (`EnvManagerModal`):**
   - Displays the target file path (`/opt/NexusControl/apps/<name>/.env`) and an amber warning banner stating that saving immediately updates `.env` and restarts `nc-app-<name>.service`.
   - **Editor Modes:**
     - **`Table Editor`** (default): Key/value rows with **`Reveal Values` / `Mask Values`** toggle (masked as `password` fields by default), per-row delete, and **`Add Variable Row`**.
     - **`Raw .env`**: Full multiline `KEY=value` textarea; switching between `Table Editor` and `Raw .env` converts values automatically (note: `#` comment lines are stripped when switching from Raw back to Table).
   - Footer: **`Cancel`** and **`Save & Restart Service`**.
3. **Live Log Terminal Modal (`LiveLogModal`):**
   - Full dark terminal container (`bg-black text-green-400`) showing unit name `nc-app-<name>.service`, live connection pill (`LIVE` pulsing emerald vs. `DISCONNECTED` zinc), and command subtitle (`journalctl -u nc-app-<name>.service -n 100 -f`).
   - Toolbar controls: **`Auto-scroll`** toggle (default on), **`Stop`** / **`Resume`** stream button, **`Copy`** output button, **`Clear`** terminal window button (client-side buffer clear only—does not truncate host `journald`), and **Close** (`X`).
   - Footer displays `App: nc-app-<name>` and `Log Destination: journald (Native Linux Zero-Disk Rotation)`.
4. **Delete Confirmation Modal (`ConfirmModal`):**
   - Title: `Delete Application: <name>`.
   - Explains that confirming stops the process, disables `nc-app-<name>.service`, and removes the systemd unit file.
   - Destructive confirmation button: **`Tear Down & Delete`**.

---

## 3. Functions, Controls & Tools Reference

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| Refresh (`RefreshCw`) | Top Header | Manually re-fetches `GET /api/process` | Any authenticated user | None |
| `Deploy App` / `Deploy First Application` | Top Header / Empty State | Opens `DeployAppModal` | `superadmin`, `operator`, `custom` (`process`) | Modal form |
| Quick Presets (`Node.js`, `Python`, `Go Binary`) | `DeployAppModal` | Pre-fills `ExecStart Command` and starter `.env` rows | `superadmin`, `operator`, `custom` (`process`) | None |
| `Provision & Launch App` | `DeployAppModal` | Writes `.env` (`0600`), creates `/etc/systemd/system/nc-app-<name>.service`, runs `systemctl daemon-reload && systemctl enable --now` | `superadmin`, `operator`, `custom` (`process`) | Audit: `PROCESS_APP_CREATE` (`INFO`) |
| Search Input | Filter Bar | Filters listed apps client-side by `name`, `cmd`, or `status` | Any authenticated user | None |
| Grid View / Table View toggle | Filter Bar | Switches between `AppCard` grid and `AppTable` table | Any authenticated user | None |
| `Start Application` (`Play`) | `AppCard` / `AppTable` (when stopped/failed) | Calls `POST /api/process/:name/action` with `{ action: "start" }` | `superadmin`, `operator`, `custom` (`process`) | Audit: `PROCESS_APP_START` (`INFO`) |
| `Stop Application` (`Square`) | `AppCard` / `AppTable` (when running) | Calls `POST /api/process/:name/action` with `{ action: "stop" }` | `superadmin`, `operator`, `custom` (`process`) | Audit: `PROCESS_APP_STOP` (`INFO`) |
| `Restart Application` (`RotateCw`) | `AppCard` / `AppTable` | Calls `POST /api/process/:name/action` with `{ action: "restart" }` | `superadmin`, `operator`, `custom` (`process`) | Audit: `PROCESS_APP_RESTART` (`INFO`) |
| `View Live Journal Logs` (`Terminal`) | `AppCard` / `AppTable` | Opens `LiveLogModal` and connects chunked stream `GET /api/process/:name/logs` | `superadmin`, `operator`, `viewer`, `custom` (`process`) | None |
| `Auto-scroll` / `Stop` / `Resume` / `Copy` / `Clear` | `LiveLogModal` toolbar | Controls terminal scroll-lock, aborts/reconnects `journalctl` stream, copies text, or clears local viewer buffer | `superadmin`, `operator`, `viewer`, `custom` (`process`) | None |
| `Manage Environment Variables` (`Key`) | `AppCard` / `AppTable` | Opens `EnvManagerModal` and loads `GET /api/process/:name/env` | `superadmin`, `operator`, `viewer`, `custom` (`process`) | None |
| `Table Editor` / `Raw .env` & `Reveal Values` / `Mask Values` | `EnvManagerModal` | Switches editing format and toggles password masking on values | `superadmin`, `operator`, `viewer`, `custom` (`process`) | None |
| `Save & Restart Service` | `EnvManagerModal` | Calls `PUT /api/process/:name/env`, overwrites `.env` (`0600`), and restarts `nc-app-<name>.service` | `superadmin`, `operator`, `custom` (`process`) | Audit: `PROCESS_APP_ENV_UPDATE` (`NOTICE`) |
| `Delete Application Unit` (`Trash2`) | `AppCard` / `AppTable` | Opens `ConfirmModal` for unit teardown | `superadmin`, `operator`, `custom` (`process`) | Confirmation modal |
| `Tear Down & Delete` | `ConfirmModal` | Calls `DELETE /api/process/:name` (`systemctl disable --now`, removes unit file, `daemon-reload`) | `superadmin`, `operator`, `custom` (`process`) | Confirm modal; Audit: `PROCESS_APP_DELETE` (`WARNING`) |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Provision & Launch a New Background Node.js Service
1. Upload or place your application code into `/opt/NexusControl/apps/myapi` (or any custom directory such as `/srv/myapi`) using **Files** (`Alt+2`) or **Terminal** (`Alt+3`), and install its dependencies.
2. Open **App Manager** (`Alt+P`) and click **`Deploy App`**.
3. Click the **`Node.js (node server.js)`** quick preset (or type an absolute binary path such as `/usr/bin/node server.js` if your runtime is outside systemd's default `PATH`).
4. Enter **`myapi`** in **App Identifier** (alphanumeric only; preview updates to `nc-app-myapi.service` and CWD auto-fills to `/opt/NexusControl/apps/myapi`).
5. Adjust **Working Directory (CWD)** if your code lives elsewhere, and add any required secrets (`PORT`, `DATABASE_URL`, `API_KEY`) under **Initial Environment Variables (.env)**.
6. Click **`Provision & Launch App`**. NexusControl writes `/opt/NexusControl/apps/myapi/.env` (`0600`), creates `/etc/systemd/system/nc-app-myapi.service`, reloads systemd, enables the unit for boot persistence, and starts it immediately.
7. Confirm the card transitions to **`running`** with a non-zero `Main PID`, live CPU/RAM stats, and ticking uptime.

### Workflow 2: Diagnose a Crash-Looping or `failed` Application
1. Look at the **Running Units** KPI card for an inline `(<N> failed)` count, or filter the search bar by typing `failed`.
2. Notice whether the card's `Uptime` keeps resetting every `~5s` (`RestartSec=5` crash loop) or shows `failed`.
3. Click the **`View Live Journal Logs`** (`Terminal`) icon on the affected app card or table row.
4. `LiveLogModal` immediately loads the last `100` `journalctl` entries and streams new stdout/stderr output in real time. Look for missing modules, bad `ExecStart` paths, port conflicts (`EADDRINUSE`), or missing environment variables.
5. Click **`Stop`** in the log toolbar to freeze the scrollback while reading stack traces, or **`Copy`** to share diagnostics.
6. If a missing or incorrect secret caused the crash, close the log modal, click **`Manage Environment Variables`** (`Key`), fix the key/value, and click **`Save & Restart Service`**.

### Workflow 3: Update Runtime Secrets & Verify Boot Persistence
1. Click the **`Manage Environment Variables`** (`Key`) icon on any managed application.
2. Click **`Reveal Values`** (if needed) in **Table Editor**, or switch to **`Raw .env`** to paste a block of `KEY=value` lines.
3. Click **`Save & Restart Service`**. NexusControl saves `/opt/NexusControl/apps/<name>/.env` with `0600` permissions and runs `systemctl restart nc-app-<name>.service` so the new environment takes effect immediately.
4. **Boot Persistence:** No additional "Save" button is required—every unit created by App Manager is automatically registered with `systemctl enable` under `multi-user.target` and restarts automatically after server reboots.

### Workflow 4: Stop & Remove an Obsolete Application Unit
1. If you only want to pause an app temporarily without deleting its systemd configuration, click **`Stop Application`** (`Square`). The unit transitions to **`inactive`** and can be started again anytime.
2. To permanently remove the service unit, click **`Delete Application Unit`** (`Trash2`).
3. In the confirmation modal, verify the unit name (`nc-app-<name>.service`) and click **`Tear Down & Delete`**.
4. NexusControl stops and disables the service, deletes `/etc/systemd/system/nc-app-<name>.service`, reloads `systemd`, and logs `PROCESS_APP_DELETE`.
5. *(Optional)* Your application source directory and `.env` under `/opt/NexusControl/apps/<name>/` are intentionally preserved on disk; remove them manually via **Files** (`Alt+2`) if no longer needed.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints & Real-Time Log Stream
All App Manager routes are mounted at `/api/process` behind `auth.authMiddleware`.

| Method / Protocol | Endpoint | Auth / Role Middleware | Polling / Push Interval | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/process` | `authMiddleware` | Auto-polled every `3.5s` while tab is open | Discovers all `nc-app-*.service` units and returns live `systemctl show` + `ps` stats sorted alphabetically |
| `POST` | `/api/process` | `authMiddleware` + `requireRole(['superadmin', 'operator'], 'process')` | One-shot | Validates `{ name, cmd, cwd, env }`, writes `.env` (`0600`) and unit file, runs `daemon-reload` + `enable --now` |
| `POST` | `/api/process/:name/action` | `authMiddleware` + `requireRole(['superadmin', 'operator'], 'process')` | One-shot | Executes `systemctl <action> nc-app-<name>.service`; allowed `action` values: `start`, `stop`, `restart`, `reload` (UI exposes `start`, `stop`, `restart`) |
| `DELETE` | `/api/process/:name` | `authMiddleware` + `requireRole(['superadmin', 'operator'], 'process')` | One-shot | Runs `systemctl disable --now`, unlinks unit file, and runs `systemctl daemon-reload` |
| `GET` | `/api/process/:name/env` | `authMiddleware` + `requireRole(['superadmin', 'operator', 'viewer'], 'process')` | On modal open | Reads `/opt/NexusControl/apps/<name>/.env` and returns `{ raw, env, list }` |
| `PUT` | `/api/process/:name/env` | `authMiddleware` + `requireRole(['superadmin', 'operator'], 'process')` | One-shot | Accepts `{ env }` (object/array) or `{ raw }` (string), writes `.env` (`0600`), and restarts `nc-app-<name>.service` |
| `GET` (Chunked Stream) | `/api/process/:name/logs` | `authMiddleware` + `requireRole(['superadmin', 'operator', 'viewer'], 'process')` | Live push (`text/plain`, `Transfer-Encoding: chunked`) | Spawns `journalctl -u nc-app-<name>.service -n 100 -f --no-tail` and pipes stdout/stderr until client disconnects |

### 5.2 Data Storage, Unit Template & OS Commands
- **No SQLite Table Required:** `systemd` itself (`/etc/systemd/system/nc-app-*.service`) and `/opt/NexusControl/apps/<name>/` serve as the live source of truth.
- **Generated Systemd Unit Template (`/etc/systemd/system/nc-app-<name>.service`):**
  ```ini
  [Unit]
  Description=NexusControl Managed App: <name>
  After=network.target

  [Service]
  Type=simple
  WorkingDirectory=<cwd>
  ExecStart=<cmd>
  EnvironmentFile=/opt/NexusControl/apps/<name>/.env
  Restart=always
  RestartSec=5
  StandardOutput=journal
  StandardError=journal

  [Install]
  WantedBy=multi-user.target
  ```
- **Environment File Path & Mode:** `/opt/NexusControl/apps/<name>/.env` written with POSIX mode `0600` (owner read/write only).
- **Linux CLI Invocations:**
  - **Discovery:** `systemctl list-units --type=service --all --no-legend --no-pager`, merged with directory scans of `/etc/systemd/system/` and `/opt/NexusControl/apps/`.
  - **Unit Metadata:** `systemctl show nc-app-<name>.service -p ActiveState,SubState,MainPID,ExecStart,WorkingDirectory,Description`.
  - **Live Process Metrics:** `ps -p <MainPID> -o %cpu,%mem,rss,etimes --no-headers` (when `MainPID > 0` and `ActiveState === 'active'`).
  - **Provision / Control / Teardown:** `systemctl daemon-reload && systemctl enable --now nc-app-<name>.service`, `systemctl <start|stop|restart|reload> nc-app-<name>.service`, `systemctl disable --now nc-app-<name>.service`. (All names strictly validated via `^[a-zA-Z0-9]+$` and actions allowlisted before execution.)
  - **Log Streaming:** `spawn('journalctl', ['-u', 'nc-app-<name>.service', '-n', '100', '-f', '--no-tail'])` (argument array, zero shell interpolation); `req.on('close')` sends `SIGTERM` to prevent orphaned `journalctl` processes.
- **Audit Log Events (`auditLogger.logEvent`):**
  - `PROCESS_APP_CREATE` (`INFO`) — target `nc-app-<name>.service`, payload `{ name, cmd, cwd }`.
  - `PROCESS_APP_START` / `PROCESS_APP_STOP` / `PROCESS_APP_RESTART` / `PROCESS_APP_RELOAD` (`INFO`) — target `nc-app-<name>.service`, payload `{ name, action }`.
  - `PROCESS_APP_ENV_UPDATE` (`NOTICE`) — target `nc-app-<name>.service`, payload `{ name }` (secret values are **never** written to the audit ledger).
  - `PROCESS_APP_DELETE` (`WARNING`) — target `nc-app-<name>.service`, payload `{ name }`.

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Strict `nc-app-*` Namespace Isolation (Panel & OS Protection):** `validateAppName()` rejects any character outside `^[a-zA-Z0-9]+$` (blocking spaces, dashes, dots, path traversal `../`, and shell metacharacters) and every backend operation hardcodes the `nc-app-<name>.service` prefix. As a result, the App Manager can **never** stop, modify, or delete `nexuscontrol.service`, `nginx.service`, `sshd.service`, `docker.service`, `mariadb.service`, or Git-deployed `nexus-git-*.service` units.
- **Secret Protection at Rest & in UI/Audits:** `.env` files are written with `0600` permissions, values are masked by default in `EnvManagerModal`, and `PROCESS_APP_ENV_UPDATE` audit logs record only the app name—never raw `.env` secrets.
- **Non-Destructive Unit Deletion:** Deleting an application tears down and removes only the `systemd` unit file; source code and `.env` files in `/opt/NexusControl/apps/<name>/` (or a custom `cwd`) remain intact on disk.
- **Stream Process Cleanup:** Closing `LiveLogModal` or clicking **`Stop`** aborts the `fetch()` stream via `AbortController`, triggering `req.on('close')` on the backend to terminate the spawned `journalctl` child process with `SIGTERM`.
- **Automatic Journald Log Rotation:** Routing stdout/stderr to `journald` prevents unbounded `.log` files from filling the root filesystem; retention is governed centrally by `/etc/systemd/journald.conf`.

### 6.2 Common Issues & Resolutions
| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| `App name must be alphanumeric only (letters and digits, no spaces or special characters)` | Entered hyphens, underscores, spaces, or dots in **App Identifier** | Use letters and digits only (e.g., `myapi2` instead of `my-api-2`) |
| Unit immediately enters `failed` (`status=203/EXEC`) in live logs | `systemd` requires an absolute executable path (e.g., `node` installed under `nvm` is not in systemd's default `PATH`) or the binary lacks `+x` | Run `which node` / `which python3` in **Terminal** (`Alt+3`) and recreate the unit using the full path (e.g., `/usr/bin/node server.js`), or `chmod +x ./main` for compiled binaries |
| App keeps restarting every 5 seconds (`Uptime` resets near `0s–5s`) | Application is exiting with an error (missing dependency, `EADDRINUSE` port collision, or missing `.env` key) and `Restart=always` + `RestartSec=5` is restarting it | Open **View Live Journal Logs** (`Terminal` icon) to inspect the exact crash traceback, fix the port or `.env` variable via `EnvManagerModal`, and verify it stays `running` |
| High memory usage (`RAM` highlighted amber `> 150 MB`) or unexpected `SIGKILL` (`OOM`) | Memory leak or heavy runtime footprint exceeding host RAM | Inspect live logs and host memory in **Overview** (`Alt+1`), pass runtime heap limits (e.g., `NODE_OPTIONS=--max-old-space-size=512` in `.env`), and ensure **VPS Memory & OOM Stabilization** (`Alt+U`) swap is configured |
| `403 Forbidden` when deploying, restarting, saving `.env`, or deleting | Logged in as a `viewer` or a `custom` user without `granular_policies.modules.process` | Use an `operator` or `superadmin` account, or grant the `process` module in **Users & Roles** (`Alt+8`) |
| Live Log Modal shows `[NexusControl Error]: Failed to spawn journalctl` or empty unit list | Running inside a minimal container environment without `systemd` / `journald` | App Manager requires a `systemd`-booted Linux VPS; check `pidof systemd` on the host |
