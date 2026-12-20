# Cron & Tasks (Crontab & Systemd Timers)

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `cron` (Aliases: `tasks`, `crontab`)
- **Keyboard Shortcut:** `Alt+C` (or Spotlight `Cmd/Ctrl + K` → *Cron & Tasks*)
- **Category:** `06-storage-automation` — Files, Backups & Task Scheduling

---

## 1. Overview & Access Control

The **Cron & Tasks** module (`Cron Jobs & Scheduled Tasks Manager`) provides a unified supervisor for native Linux `crontab` jobs, read-only `systemd` OS timer units (`systemctl list-timers`), an interactive **Run Now** live streaming execution modal, and a persistent SQLite **Execution History** ledger capturing exit codes, durations, `STDOUT`, and `STDERR`.

When you schedule a job through NexusControl, `cronEngine.addCronJob()` writes a standard entry into the host `crontab` wrapped by `/opt/NexusControl/backend/cronWrapper.js`. Every time the Linux cron daemon runs that job, `cronWrapper.js` executes the command, captures its `stdout`, `stderr`, `duration_ms`, and `exit_code`, and persists the record to the `cron_history` table in `/opt/NexusControl/backend/metrics.db`. Pre-existing native crontab entries (such as Certbot or OS maintenance jobs) are also displayed automatically with a **`Native`** badge.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Manage root Linux `crontab` entries with `cronstrue` plain-English schedules, monitor `systemd` timers, stream manual **Run Now** executions, and inspect SQLite job logs (`stdout`, `stderr`, exit code, duration) |
| **Allowed Roles (RBAC)** | `superadmin`, `operator`, `viewer`, `custom` |
| **Granular Policy (FGAC)** | Sidebar visibility and mutating endpoints check `granular_policies.modules.cron` (`requireRole(['superadmin', 'operator'], 'cron')`). |
| **Read vs. Write Permissions** | `viewer` (and any authenticated user) can read `GET /api/cron` (active crontabs + systemd timers) and `GET /api/cron/history`. Creating jobs (`POST /api/cron`), deleting jobs (`DELETE /api/cron`), and manually executing commands (`POST /api/cron/run`) strictly require `superadmin`, `operator`, or `custom` (`modules.cron`), returning HTTP `403 Forbidden` for `viewer`. |
| **License Tier & Behavior** | Ungated across all license tiers and trial states; governed strictly by JWT authentication and RBAC/FGAC middleware. |
| **OS Compatibility** | **Debian/Ubuntu:** `cron` package/service (`systemctl status cron`), `crontab` binary. **AlmaLinux/RHEL:** `cronie` package / `crond` service (`systemctl status crond`), `crontab` binary. `Systemd Timers` tab reads `systemctl list-timers --all --no-pager --full` on any systemd host (degrades gracefully to an empty list in non-systemd containers). |

---

## 2. Interface Layout (Section-by-Section)

All cards, tables, and modals support Light Mode (`bg-white`, `border-zinc-200`, `text-zinc-900`) and Dark Mode (`dark:bg-zinc-950`, `dark:border-zinc-800/80`, `dark:text-zinc-100`) with purple (`#9333EA`) primary accents and emerald/amber/rose status indicators.

### 2.1 Header Banner & Sub-Tab Bar (`CronManager`)
- **Top Header:**
  - Purple clock icon, title **`Cron Jobs & Scheduled Tasks Manager`**, pulsing emerald **`Active Daemon`** pill, and subtitle (`Native Linux crontab supervisor, systemd timers & SQLite execution history`).
  - Controls (stack cleanly on `< md` mobile widths): manual **Refresh** button (`Refresh cron tasks`) and purple **`New Cron Job`** button.
- **3 Horizontally Scrollable Sub-Tabs:**
  1. **`Active Crontab (<N>)`** *(default)* — Live parsed entries from `crontab -l`.
  2. **`Systemd Timers (<N>)`** — Live OS timer units from `systemctl list-timers --all`.
  3. **`Execution History (<N>)`** — Last `100` recorded job executions from SQLite `cron_history`.

### 2.2 Tab 1: Active Crontab (`ActiveJobsTable`) {#active-crontab}
- Toolbar displays **`System Crontab Jobs`**, `<N> active` counter badge, and **`New Cron Job`** CTA.
- Horizontally scrollable table (`overflow-x-auto`) with 5 columns:
  - **`Schedule`:** Monospace cron expression badge (e.g., `0 0 * * *`, `*/5 * * * *`).
  - **`Description`:** Automatic 24-hour human-readable translation generated via **`cronstrue`** (e.g., *"At 00:00"*).
  - **`Command`:** Monospace command string (automatically unwrapped from `cronWrapper.js` for readability) with a hover **Copy command** icon.
  - **`Tracking`:** Emerald **`Logged`** pill (with shield icon) for NexusControl-wrapped jobs that record history in SQLite, or zinc **`Native`** pill for pre-existing unwrapped system crontab lines.
  - **`Actions`:** Green **`Play`** button (**Run Now** → launches `LiveTerminalModal`) and **`Trash2`** button (**Delete cron job** → `window.confirm` → `DELETE /api/cron`).

*(Note: Crontab entries run as the `nexuscontrol` service user—`root` by default—and there is no multi-user crontab selector or in-place Edit/Pause toggle in `v1.16.7`; see Workflow 2 for pausing/editing.)*

### 2.3 Tab 2: Systemd Timers (`SystemdTimersTable`) {#systemd-timers}
- Toolbar shows **`Systemd OS Timer Units`**, `<N> monitored` badge, and live search bar (**`Search timer units...`**, matching unit name, target service, or next run time).
- Blue informational callout noting these are native read-only Linux OS event triggers managed by `systemd`.
- Table columns: **`Unit Timer`** (e.g., `certbot.timer`, `logrotate.timer`), **`Next Run`**, **`Time Left`** (blue highlight), **`Last Run`**, **`Passed`**, and **`Target Service`** (`activates`, e.g., `certbot.service`).

### 2.4 Tab 3: Execution History (`ExecutionHistoryTable` & `HistoryDetailModal`) {#execution-history}
- Toolbar shows **`Execution Log Ledger`**, `<N> captured runs` badge, and **Refresh** button.
- Table lists up to the `100` most recent executions (newest first):
  - **`Status`:** Emerald **`Exit 0`** pill for success, or rose **`Exit <N>`** pill for non-zero exit codes.
  - **`Command`**, **`Duration`** (`<N> ms`), **`Executed At`** (UTC timestamp from SQLite), and **`View Logs`** chevron.
- Clicking any row opens **`HistoryDetailModal`**:
  - Header showing full command, exit code badge, execution timestamp, and duration.
  - **`STDOUT (<N> bytes)`** and **`STDERR (<N> bytes)`** tabs plus **`Copy Log`** button.
  - Dark monospace log viewer (`#0c0c0e`, `select-text`, `whitespace-pre-wrap`; `STDOUT` in zinc-200, `STDERR` in rose-400).

### 2.5 Schedule New Cron Job & Live Terminal Modals
- **`Schedule New Cron Job` (`CreateJobModal`):**
  - **`Command to Execute`** text input (executed with root permissions and wrapped by `cronWrapper.js`).
  - **`Execution Schedule`** mode toggle:
    - **`Presets` (8 built-in cards):** `Every Minute` (`* * * * *`), `Every 5 Minutes` (`*/5 * * * *`), `Every 15 Minutes` (`*/15 * * * *`), `Hourly` (`0 * * * *`), `Daily at Midnight` (`0 0 * * *`), `Twice Daily` (`0 0,12 * * *`), `Weekly (Sundays)` (`0 0 * * 0`), and `Monthly (1st)` (`0 0 1 * *`).
    - **`Advanced`:** Freeform 5-field (`min hour day month weekday`) input with column labels beneath.
  - Live purple **`cronstrue`** preview card translating the current expression into plain English in real time (disables **`Add Job`** if `cronstrue` reports an invalid format).
- **`LiveTerminalModal` (Run Now):**
  - Full-height (`h-[85vh]`) dark console streaming `POST /api/cron/run` output over HTTP chunked transfer in real time (green monospace text with auto-scroll).
  - Header shows command, pulsing amber **`Streaming Output...`** or emerald **`Completed`** badge, **Copy output** icon, rose **`Stop`** button (aborts HTTP stream and sends `SIGTERM` to the running process), and **Close**.

---

## 3. Functions, Controls & Tools Reference

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| `New Cron Job` → `Add Job` | Header / `ActiveJobsTable` → `CreateJobModal` | Validates 5-field or `@special` schedule, wraps command with `node /opt/NexusControl/backend/cronWrapper.js "<cmd>"`, appends `# NexusControl Managed Job` + line to root crontab via `crontab -` | `superadmin`, `operator`, `custom` (`cron`) | Modal form; Audit: **`CRON_JOB_CREATE`** (`INFO`) |
| `Presets` / `Advanced` Switcher | `CreateJobModal` | Chooses from 8 built-in schedule presets or enters a custom 5-field cron expression with live `cronstrue` preview | `superadmin`, `operator`, `custom` (`cron`) | Client-side `cronstrue` validation |
| `Play` (`Run Now`) | `ActiveJobsTable` Row → `LiveTerminalModal` | Spawns command via `POST /api/cron/run` (`shell: true`), streams live combined `stdout`/`stderr` over HTTP chunked transfer, and writes exit code, logs, and duration to `cron_history` | `superadmin`, `operator`, `custom` (`cron`) | Instant stream (`Stop` sends `SIGTERM`); recorded in `cron_history` (no audit ledger entry) |
| `Trash2` (`Delete cron job`) | `ActiveJobsTable` Row | Removes matching command line (and preceding `#` comment line) from root crontab via `DELETE /api/cron` | `superadmin`, `operator`, `custom` (`cron`) | Browser `window.confirm`; Audit: **`CRON_JOB_DELETE`** (`WARNING`) |
| `Copy command` | `ActiveJobsTable` Row | Copies the unwrapped command string to the clipboard | Any permitted role | Toast notification |
| `Search timer units...` | `SystemdTimersTable` | Client-side filter across systemd timer unit name, target service, and next run time | Any permitted role | None |
| History Row → `STDOUT` / `STDERR` / `Copy Log` | `ExecutionHistoryTable` → `HistoryDetailModal` | Inspects persisted output, error stream, exit code, and execution duration from SQLite `cron_history` | Any permitted role | None |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Create a Daily Maintenance Script & Test Immediately with Run Now
1. Place your maintenance logic in an executable script (e.g., `/opt/scripts/cleanup-tmp.sh` with `#!/usr/bin/env bash` and `chmod +x`) so it avoids crontab escaping issues and `$PATH` surprises.
2. Press **`Alt+C`** to open **Cron & Tasks** and click **`New Cron Job`**.
3. In **`Command to Execute`**, enter `/opt/scripts/cleanup-tmp.sh`.
4. Under **`Execution Schedule`**, keep **`Presets`** selected and click **`Daily at Midnight`** (`0 0 * * *`). Confirm the preview card displays *"At 00:00"*.
5. Click **`Add Job`**. Verify the new entry appears in **`Active Crontab`** with the emerald **`Logged`** badge.
6. Click the green **`Play`** (**Run Now**) icon on the new row to verify it immediately inside **`LiveTerminalModal`**. Confirm it prints `[NexusControl] Process exited with code 0 in <N>ms`, then close the terminal and check **`Execution History`** to verify the run was persisted.

### Workflow 2: Temporarily Pause (Disable) or Edit an Existing Cron Job
Because `v1.16.7` manages active crontab lines directly without an in-place Pause/Edit button:
1. **To pause without deleting (recommended for temporary maintenance):**
   - Open **Terminal** (`Alt+3`, `superadmin`) and run `crontab -e`.
   - Prefix the target job line with `# ` (e.g., `# 0 0 * * * node /opt/NexusControl/backend/cronWrapper.js "/opt/scripts/cleanup-tmp.sh"`) and save.
   - Return to **Cron & Tasks** (`Alt+C`) and click **Refresh**—the commented line is hidden from **`Active Crontab`** while preserved safely in the crontab file until you uncomment it.
2. **To change a job's schedule or command from the UI:**
   - Hover the job row in **`Active Crontab`** and click **Copy command**.
   - Click **`Trash2`** (**Delete cron job**) to remove the old entry, then click **`New Cron Job`**, paste the command, pick the updated schedule, and click **`Add Job`**.

### Workflow 3: Debug a Failing Scheduled Task Using Execution History
1. Open **Cron & Tasks** (`Alt+C`) and switch to the **`Execution History`** tab.
2. Locate rows flagged with a rose **`Exit <N>`** badge (e.g., `Exit 1` or `Exit 127`).
3. Click the failing row to open **`HistoryDetailModal`**.
4. Switch to the **`STDERR (<N> bytes)`** tab to read the exact error message (for example, `command not found`, `Permission denied`, or a curl timeout).
5. Fix the underlying script or path, then return to **`Active Crontab`** and click **`Play`** (**Run Now**) to confirm the command now exits with **`Exit 0`**.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints & Streaming

Mounted at `/api/cron` in `/opt/NexusControl/backend/server.js` behind `auth.authMiddleware`. There is no background polling interval; the UI loads on mount and refreshes manually or after creating, deleting, or finishing a **Run Now** stream.

| Method / Protocol | Endpoint | Role Middleware | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/cron` | `authMiddleware` | Returns `{ crontab, systemd }` by parsing `crontab -l` (with `cronstrue` descriptions) and `systemctl list-timers --all --no-pager --full` |
| `POST` | `/api/cron` | `requireRole(['superadmin', 'operator'], 'cron')` | Validates `{ schedule, command }`, wraps with `cronWrapper.js`, writes via `crontab -`, and logs `CRON_JOB_CREATE` |
| `DELETE` | `/api/cron` | `requireRole(['superadmin', 'operator'], 'cron')` | Removes line(s) matching `{ command }` (body or query) via `crontab -` (`404` if not found) and logs `CRON_JOB_DELETE` |
| `GET` | `/api/cron/history` | `authMiddleware` | Returns last `limit` (default `100`) rows from SQLite `cron_history` ordered by `id DESC` |
| `POST` (HTTP Chunked) | `/api/cron/run` | `requireRole(['superadmin', 'operator'], 'cron')` | Spawns `{ command }` (`shell: true`), streams live `stdout`/`stderr` (`Content-Type: text/plain`, `Transfer-Encoding: chunked`), kills child with `SIGTERM` on client abort, and records execution in `cron_history` |

### 5.2 Data Storage, OS Commands & Audit Events
- **SQLite Table (`/opt/NexusControl/backend/metrics.db` → `backend/db.js`):**
  - `cron_history` (`id INTEGER PRIMARY KEY AUTOINCREMENT`, `command TEXT`, `exit_code INTEGER`, `stdout TEXT`, `stderr TEXT`, `duration_ms INTEGER`, `executed_at DATETIME DEFAULT CURRENT_TIMESTAMP`).
- **Execution Wrapper Script:** `/opt/NexusControl/backend/cronWrapper.js` (executable Node.js script invoked from crontab as `node /opt/NexusControl/backend/cronWrapper.js "<command>"`).
- **OS Commands Invoked (`backend/cronEngine.js` & `backend/cronRouter.js`):**
  - `crontab -l` (read active user's crontab; gracefully handles exit code `1` when empty)
  - `spawnSync('crontab', ['-'], { input })` (atomic crontab replacement via stdin)
  - `systemctl list-timers --all --no-pager --full` (read-only OS timer discovery)
  - `spawn(command, { shell: true, env: process.env })` (manual **Run Now** and inside `cronWrapper.js`)
- **Audit Log Events (`backend/cronRouter.js` → SHA-256 hash-chained ledger):**
  - `CRON_JOB_CREATE` (`INFO`) — records `schedule` and `command`.
  - `CRON_JOB_DELETE` (`WARNING`) — records deleted `command`.

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Schedule Format Validation:** `addCronJob()` validates schedules against `^(@(reboot|yearly|annually|monthly|weekly|daily|midnight|hourly)|\S+\s+\S+\s+\S+\s+\S+\s+\S+)$` before writing to `crontab -`, preventing malformed expressions from breaking the entire crontab file.
- **Role Isolation:** `viewer` accounts and unauthorized `custom` roles are strictly blocked (`403`) from creating jobs, deleting jobs, or running arbitrary commands via `POST /api/cron/run`.
- **Stream Abort Cleanup:** Closing **`LiveTerminalModal`** or clicking **`Stop`** aborts the HTTP fetch and triggers `req.on('close')`, which sends `SIGTERM` to the spawned child process so runaway manual commands do not linger.
- **Double-Quote Escaping in Crontab Entries:** `addCronJob()` escapes `"` as `\"` when wrapping commands for `cronWrapper.js`.
- **Operational Cautions in `v1.16.7`:**
  - **Substring Deletion Match:** `deleteCronJob(targetCommand)` removes any active crontab line where `line.includes(targetCommand)` (plus its immediately preceding `#` comment). Always use unique, specific command/script paths so deleting a short command cannot accidentally match another line, and avoid deleting `Native` system/Certbot entries.
  - **Avoid Raw Newlines in Commands:** Never paste multi-line commands into `CreateJobModal`; store multi-line logic in a script file (e.g., `/opt/scripts/task.sh`) so crontab lines remain strictly single-line.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **Job works in `Run Now`, but fails with `Exit 127` / `command not found` when triggered by `cron`** | Linux `cron` runs with a minimal default `$PATH` (`/usr/bin:/bin`), whereas **Run Now** inherits `nexuscontrol.service`'s full `process.env`. | Use absolute paths for binaries (e.g., `/usr/bin/curl`, `/usr/local/bin/docker`), or define `PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin` inside your `.sh` script (and ensure `node` is available in `/usr/bin/node` so `cronWrapper.js` launches cleanly). |
| **Scheduled job never appears in `Execution History`** | Either the entry is a **`Native`** (unwrapped) crontab job, the `cron`/`crond` daemon is stopped, or `node` is not on `cron`'s minimal `$PATH`. | Check `systemctl status cron` (Debian/Ubuntu) or `systemctl status crond` (AlmaLinux/RHEL), verify `which node` resolves inside `/usr/bin` (symlink if installed via NVM), and inspect `/var/log/syslog` or `journalctl -u cron -u crond`. |
| **Commands containing `%` (e.g., `date +%F`) fail silently in `cron`** | Standard `cron` treats unescaped `%` characters in crontab entries as newlines (stdin delimiters). | Escape percent signs as `\%` (e.g., `date +\%F`), or move the command into an executable `.sh` script file and schedule the script path instead. |
| **Job runs at the wrong hour compared to local time** | `cron` evaluates schedules in the VPS OS timezone (`timedatectl`), while `Execution History` timestamps (`executed_at`) are stored in UTC (`datetime('now')`). | Run `timedatectl` in **Terminal** (`Alt+3`) to verify the host timezone, and account for UTC offset when scheduling or reading `Execution History`. |
| **Cannot save `@reboot` in `CreateJobModal` (`Advanced` mode)** | Backend `addCronJob()` supports `@reboot`/`@daily`/etc., but frontend `cronstrue` validation in `CreateJobModal` rejects `@reboot` as an invalid 5-field expression. | Use a 5-field expression in the UI, or add `@reboot` jobs directly via `POST /api/cron` or `crontab -e` in **Terminal** (`Alt+3`). |
| **Long-running cron jobs overlap and spike CPU/RAM** | `cron` launches a new instance on every matching tick even if the previous run has not exited. | Wrap the command with `flock` non-blocking locking: `/usr/bin/flock -n /tmp/my_task.lock /opt/scripts/my_task.sh`. |
