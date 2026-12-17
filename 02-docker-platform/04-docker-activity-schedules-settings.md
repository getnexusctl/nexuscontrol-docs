# Docker Dashboard — Activity Stream, Automation Schedules & Daemon Settings

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `docker` (Sub-tabs: `activity`, `schedules`, `settings`)
- **Keyboard Shortcut:** `Alt + 4` / `Ctrl + 4`, or **Spotlight (`Cmd/Ctrl + K`)**: *"Docker → Activity (Live Events)"*, *"Docker → Schedules (Cron Automation)"*, *"Docker → Settings (daemon.json & Prune)"*
- **Category:** `02-docker-platform`

---

## 1. Overview & Access Control

This final Docker Platform guide covers the three operational observability, automation, and engine-configuration tabs inside the **Docker Dashboard**: **Activity** (live Docker Engine SSE events + persistent audit/automation history), **Schedules** (cron-driven prune, Alpine volume backups, and image/stack pulls), and **Settings** (engine runtime info, 1-click confirmed System Prune, and the atomic `/etc/docker/daemon.json` editor with automatic `.nexus.bak` rollback).

| Property | Value |
| --- | --- |
| **Primary Purpose** | Real-time Docker daemon event monitoring, recurring maintenance & volume snapshot automation, disk reclamation, and safe host-level `/etc/docker/daemon.json` management |
| **Allowed Roles (RBAC)** | **`superadmin`**, **`operator`**, and **`custom`** (with `granular_policies.modules.docker === true`). **`viewer`** is blocked (`403 Forbidden`) at the `/api/docker` router mount. |
| **Granular Policy (FGAC) Enforcement** | • **Container-jailed `custom` users** (where `allowed_containers` does not include `'*'`):<br>  — Allowed read-only visibility on `GET /api/docker/activity`, `GET /api/docker/events/stream`, `GET /api/docker/schedules`, and `GET /api/docker/settings/daemon`.<br>  — **Blocked (`403 Forbidden` + `SECURITY_VIOLATION`)** by `requireUnrestrictedDocker` from creating/updating/deleting/running schedules, running `POST /api/docker/settings/prune`, or modifying `/etc/docker/daemon.json` (`PUT /api/docker/settings/daemon`). |
| **License Tier & Behavior** | Available across Trial, Pro, Agency, and Enterprise tiers, governed strictly by JWT auth and RBAC/FGAC. |
| **OS Compatibility** | Works across Debian/Ubuntu and AlmaLinux/RHEL hosts running Docker CE + `systemd` (with graceful non-systemd fallback during `daemon.json` verification). |

---

## 2. Interface Layout (Section-by-Section)

### 2.1 Activity Tab (`DockerActivityTab.jsx`)
- **Mode & Stream Controls Bar:**
  - Mode switcher: **`Live Stream`** (default, connects via SSE to `/api/docker/events/stream?since=15m`) vs. **`Audit & History`** (queries `/api/docker/activity?limit=150`).
  - Live connection status badge: `Live` (emerald pulsing dot), `Paused` (amber), `Connecting` (sky), or `Reconnecting` (rose).
  - Action buttons: **`Pause`/`Resume`** and **`Clear`** in Live Stream mode; **`Refresh`** in Audit & History mode.
- **Filter & Search Row:**
  - 6 horizontally scrollable type filter pills: **`All`**, **`Container`**, **`Image`**, **`Volume`**, **`Network`**, and **`Daemon`** (in the UI, `Daemon` groups `daemon`, `schedule`, `registry`, and `stack` records).
  - Live search input (`"Filter actor, action, details..."`).
- **Events Feed (`max-h-[600px]` scrollable):**
  - Displays up to `300` newest live events (newest on top) or up to `150` merged persistent history items (`docker_activity_log` + `audit_logs` where `action LIKE 'DOCKER_%'`).
  - Each row stacks cleanly on mobile (`flex-col sm:flex-row`) with type icon, uppercase type label, severity-colored action badge (rose for `die`/`oom`/`kill`/`delete`/`error`/`fail`, emerald for `start`/`create`/`up`/`run_*`, sky for `pull`/`build`/`config`, amber for `stop`/`pause`/`health`/`prune`/`restart`), actor name, optional cyan audit-user shield pill (`source === 'audit'`), key-value detail summary, and `HH:MM:SS · Mon DD` timestamp.

### 2.2 Schedules Tab (`DockerSchedulesTab.jsx`)
- **Header Toolbar:** Title **`Docker Automation Schedules`**, **`Refresh`**, and **`New Schedule`** button.
- **Schedule Cards (`grid-cols-1`):**
  - Displays schedule name, color-coded task badge (**`System Prune`** amber, **`Volume Backup`** emerald, **`Image Update`** sky), last-run status pill (`Success`, `Failed`, or spinning `Running`), raw 5-field cron expression + human-readable schedule summary (`cronstrue`), target config summary, and `Last run` timestamp.
  - **Action Controls (`flex-wrap`):** **`Enabled` / `Disabled`** toggle pill, **`Run Now`** trigger, **`Output`** modal button (when `last_output` is non-empty), **`Edit`**, and **`Delete`**.
- **Create / Edit Schedule Modal (`max-w-lg`):**
  - **`Schedule Name`**, **`Task Type`** selector (`System / Builder Prune`, `Volume Tar Snapshot Backup`, `Image Update Check / Auto-Pull`), **`Cron Expression (5 fields)`** input with 4 quick presets (`Daily 3:00 AM`, `Weekly Sun 4:00 AM`, `Every 6 Hours`, `Hourly`), dynamic config panel per task type, and **`Enable schedule immediately`** checkbox.
- **Last Run Output Modal (`max-w-2xl`):** Displays the stored stdout/stderr log (capped at `16 KiB`) after **`Run Now`** or clicking **`Output`**.

### 2.3 Daemon Settings Tab (`DockerSettingsTab.jsx`)
- **Top 2-Column Row (`grid-cols-1 lg:grid-cols-2`):**
  1. **Docker Engine Runtime Card:** 6 metadata tiles (`Engine Version`, `Storage Driver`, `Cgroup Driver / Ver`, `Architecture / OS`, `Docker Root Dir`, `Config Path`) + embedded **`Disk Usage (docker system df)`** table (`Type`, `Total / Active`, `Size`, `Reclaimable`).
  2. **System Prune & Disk Cleanup Card:** 3 checkboxes — **`Include BuildKit build cache`** (checked by default), **`Include all unused images (-a)`** (unchecked by default), and **`Include unused volumes (--volumes)`** (unchecked by default, rose warning) — plus **`Run System Prune`** button (opens confirmation modal summarizing exactly what will be deleted vs. protected) and scrollable output preview.
- **Atomic `/etc/docker/daemon.json` Editor Card:**
  - Header with config file path (`/etc/docker/daemon.json`) and emerald **`Atomic + Auto-Rollback`** badge.
  - Helper toolbar: **`+ Log Rotation (10m)`** snippet merger, **`+ Live Restore`** snippet merger, **`Format JSON`**, **`Validate`**, and **`Save & Reload Docker`** primary button.
  - Inline validation/rollback status banner (emerald on valid/reloaded, rose on JSON syntax error or automatic rollback).
  - **Monaco JSON Editor (`DockerCodeEditor.jsx`, `language="json"`, `340px` height)** synced to `nexus-dark` / `light`.

---

## 3. Functions, Controls & Tools Reference

### 3.1 Supported Automation Schedule Task Types (`backend/dockerManager.js`)

| Task Kind | UI Label | Config Fields & Validation | Execution Behavior & Timeout |
| --- | --- | --- | --- |
| `system_prune` | **System / Builder Prune** | `allImages` (bool, default `false`), `buildCache` (bool, default `true`), `volumes` (bool, default `false`) | Runs `docker system prune -f [-a] [--volumes]` (`120s` timeout) followed by `docker builder prune -f` (`120s` timeout) when `buildCache` is enabled |
| `volume_backup` | **Volume Tar Snapshot Backup** | `volumeName` (validated `VOLUME_NETWORK_NAME_REGEX`), `retention` (`1..50`, default `5`) | Runs `docker run --rm -v <vol>:/source:ro -v /opt/NexusControl/backups/docker-volumes:/backup alpine:latest tar czf /backup/<vol>-<stamp>.tar.gz -C /source .` (`300s` timeout), creates backup dir with mode `0700`, and deletes snapshots beyond `retention` |
| `image_pull` | **Image Update Check / Auto-Pull** | `images[]` (validated `IMAGE_REF_REGEX`) and/or `stacks[]` (validated `STACK_NAME_REGEX`); at least one required | Runs `docker pull <image>` (`300s` timeout each) and/or `docker compose ... pull` on each listed stack |

- **Cron Validation:** Strictly 5 space-separated fields matching `/^[0-9*,\/-]+$/` validated via `node-cron` (`cron.validate()`).
- **Run History & Output Retention:** Each schedule stores `last_run_at`, `last_status`, and `last_output` (truncated safely at `16 KiB` / `16384` bytes); each run also writes an event to `docker_activity_log` (which retains the latest `500` entries).

### 3.2 Common `/etc/docker/daemon.json` Keys & Built-In Snippets
- **`+ Log Rotation (10m)` snippet:** Merges `"log-driver": "json-file"` and `"log-opts": { "max-size": "10m", "max-file": "3" }` without erasing existing keys.
- **`+ Live Restore` snippet:** Merges `"live-restore": true` so running containers stay alive across `dockerd` restarts/upgrades.
- Other commonly configured keys supported by Docker Engine: `"default-address-pools"`, `"registry-mirrors"`, `"max-concurrent-downloads"`, `"data-root"` *(note: keys like `data-root` or `storage-driver` require a full `systemctl restart docker`, whereas reloadable keys like `log-opts` and `live-restore` apply immediately on `systemctl reload docker`)*.
- **Strict Pre-Write Validation:** Both client and server reject empty content, malformed JSON, JSON arrays, or primitives—only a top-level JSON object (`{ ... }`) is accepted.

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Monitoring Live Container Start, Die & OOM Events
1. Open **Docker → Activity** (`Alt + 4` → `Activity`, or Spotlight *"Docker → Activity"*).
2. Confirm mode is **`Live Stream`** and the status pill reads **`Live`** (pre-populated with the last 15 minutes of Docker daemon events).
3. Click the **`Container`** filter pill and optionally type `oom` or `die` (or a container name) in **`Filter actor, action, details...`**.
4. Click **`Pause`** whenever you need to freeze a fast-moving feed to inspect exit codes or attributes, then click **`Resume`** or switch to **`Audit & History`** to inspect past dashboard/scheduler actions.

### Workflow 2: Creating a Weekly System Prune or Nightly Volume Backup Schedule
1. Open **Docker → Schedules** and click **`New Schedule`**.
2. Enter a descriptive **Schedule Name** (e.g., `Weekly Builder Prune` or `Nightly Postgres Volume Backup`).
3. Choose **Task Type**:
   - For cleanup: select **`System / Builder Prune`**, keep **BuildKit cache** checked, leave **`--volumes`** unchecked unless intentional, and click preset **`Weekly Sun 4:00 AM`** (`0 4 * * 0`).
   - For backup: select **`Volume Tar Snapshot Backup`**, pick your named volume (e.g., `postgres_data`), set **Retention Count** (e.g., `7`), and click preset **`Daily 3:00 AM`** (`0 3 * * *`).
4. Keep **`Enable schedule immediately`** checked and click **`Create Schedule`**.
5. Click **`Run Now`** on the new card to test execution immediately and review the command log in the Output modal.

### Workflow 3: Safely Enabling JSON Log Rotation & Live Restore in `/etc/docker/daemon.json`
1. Open **Docker → Settings** (or Spotlight *"Docker → Settings (daemon.json & Prune)"*).
2. Click **`+ Log Rotation (10m)`** and/or **`+ Live Restore`** above the Monaco JSON editor to merge the recommended keys cleanly.
3. Click **`Validate`** (confirm emerald `Valid JSON object.`) and **`Format JSON`** if you edited keys manually.
4. Click **`Save & Reload Docker`**. NexusControl backs up the existing file to `/etc/docker/daemon.json.nexus.bak`, atomically writes the new JSON, and runs `systemctl reload docker`. If Docker rejects any option, NexusControl automatically restores `.nexus.bak` and displays the exact daemon error.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST & SSE Endpoints (`backend/dockerRouter.js`)

| Module | Method / Protocol | Endpoint | Gate | Behavior / CLI |
| --- | --- | --- | --- | --- |
| **Activity** | `GET` (SSE) | `/api/docker/events/stream?since=15m&token=<jwt>` | `docker` | `spawn('docker', ['events', '--format', '{{json .}}', '--since', '<Ns\|m\|h\|d>'])`; `: keepalive` every `15s`; `SIGKILL` cleanup on `req.on('close')` & `res.on('close')` |
| **Activity** | `GET` | `/api/docker/activity?type=&limit=100` | `docker` | Merges `docker_activity_log` + `audit_logs` (`DOCKER_%`), sorted newest-first, capped at `1..500` |
| **Schedules** | `GET` | `/api/docker/schedules` | `docker` | Lists all `docker_schedules` rows with `cron_human` (`cronstrue`) |
| **Schedules** | `POST` / `PUT` / `DELETE` | `/api/docker/schedules` & `/:id` | `requireUnrestrictedDocker` | CRUD in SQLite + immediately syncs in-memory `node-cron` timer (`scheduler.registerDockerSchedule` / `unregisterDockerSchedule`) |
| **Schedules** | `POST` | `/api/docker/schedules/:id/run` | `requireUnrestrictedDocker` | Executes `dockerManager.runScheduleNow(id)` immediately and returns `{ ok, status, output, schedule }` |
| **Settings** | `GET` | `/api/docker/settings/daemon` | `docker` | Reads `/etc/docker/daemon.json` + `docker info` + `docker system df` |
| **Settings** | `PUT` | `/api/docker/settings/daemon` | `requireUnrestrictedDocker` | Validates JSON object → `.nexus.bak` copy → `writeFileAtomic` (`0644`) → `systemctl reload docker` (`20s` timeout) → auto-rollback on error |
| **Settings** | `POST` | `/api/docker/settings/prune` | `requireUnrestrictedDocker` | Runs `docker system prune -f [-a] [--volumes]` + optional `docker builder prune -f` |

### 5.2 SQLite Schemas, Scheduler Deduplication & Audit Events

- **SQLite Tables (`/opt/NexusControl/backend/metrics.db`):**
  - `docker_schedules`: `id` (`TEXT PK`), `name`, `kind`, `cron_expr`, `config_json`, `enabled` (`INTEGER DEFAULT 1`), `last_run_at`, `last_status`, `last_output`, `created_at`, `updated_at` (indexed on `enabled`).
  - `docker_activity_log`: `id` (`TEXT PK`), `timestamp`, `type`, `action`, `actor_name`, `actor_id`, `user`, `details_json` (indexed on `timestamp DESC`, auto-trimmed to latest `500` rows).
- **Scheduler Deduplication & Overlap Lock (`backend/scheduler.js`):**
  - `registerDockerSchedule(schedule)` always stops and deletes any previous `node-cron` task for `schedule.id` before registering the updated timer, preventing duplicate timers on edit or reload (`syncAllDockerSchedules`).
  - An in-memory `runningDockerSchedules` Set prevents overlapping cron executions of the same schedule if a long-running backup or image pull is still in progress.
- **Volume Backup Directory:** `/opt/NexusControl/backups/docker-volumes/` (`chmod 0700`, overrideable via `DOCKER_VOLUME_BACKUP_DIR`); snapshots follow `<volume>-<YYYYMMDDHHMMSS>.tar.gz`.
- **SHA-256 Audit Ledger Events:** `DOCKER_SCHEDULE_CREATE`, `DOCKER_SCHEDULE_UPDATE`, `DOCKER_SCHEDULE_DELETE`, `DOCKER_SCHEDULE_RUN`, `DOCKER_DAEMON_CONFIG_UPDATE`, `DOCKER_SYSTEM_PRUNE`, and `SECURITY_VIOLATION`.

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Automatic `daemon.json` Rollback:** If `systemctl reload docker` exits non-zero (e.g., invalid Docker option or conflicting systemd CLI flag), `saveDaemonConfig()` immediately restores `/etc/docker/daemon.json` from `/etc/docker/daemon.json.nexus.bak` (or deletes the new file if none existed prior) and returns HTTP `400` (`rolledBack: true`).
- **Node.js 22 SSE Child Cleanup:** `/api/docker/events/stream` binds `cleanup()` (`clearInterval(keepAlive)` + `child.kill('SIGKILL')`) to both `req.on('close')` and `res.on('close')` so switching tabs or closing the browser never leaks `docker events` processes.
- **Safe Volume Prune Default:** Both scheduled and 1-click System Prunes leave `--volumes` **unchecked by default** and require explicit confirmation in the Settings tab before running.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **`Save & Reload Docker` fails and reports `Automatically rolled back /etc/docker/daemon.json`** | Unknown Docker daemon key, invalid value type, or a key in `daemon.json` conflicts with a CLI flag in `docker.service` (such as `hosts` vs. `-H fd://`) | Inspect the error details returned in the rose banner (or `sudo journalctl -u docker -n 30 --no-pager`), remove the conflicting directive, click **`Validate`**, and save again. Your previous working config is already restored intact. |
| **Changes to `data-root` or `storage-driver` in `daemon.json` did not take effect after reload** | `systemctl reload docker` (`SIGHUP`) only applies live-reloadable options (`log-opts`, `live-restore`, `debug`, etc.) | After saving valid JSON, restart Docker explicitly via **Overview → Systemd Service Supervisor → `docker` → Restart** (or `sudo systemctl restart docker` during a maintenance window). |
| **Volume Backup schedule fails with `pull access denied` or `alpine:latest` timeout** | Host is air-gapped or cannot reach Docker Hub to pull the `alpine:latest` tar helper image | Pre-pull or load `alpine:latest` locally (`docker pull alpine:latest` or `docker load`), and confirm the named volume exists and `/` has enough free space for the compressed `.tar.gz` archive. |
| **Volume Backup grows disk usage on `/` unexpectedly** | Large database volume backed up with a high `retention` count (up to `50`) | Lower **Retention Count** (e.g., `3`–`7`), check `/opt/NexusControl/backups/docker-volumes/`, and offload backups using **Backups & Cloud Sync** (`Alt + 7`). |
| **Scheduled job appears skipped at its scheduled minute** | Previous run of that exact schedule was still executing (`runningDockerSchedules` overlap lock) or schedule is toggled to **`Disabled`** | Check **`Last run`** status and **`Output`** on the schedule card; widen the cron interval if a large backup/pull routinely exceeds the schedule frequency. |
| **Activity `Live Stream` stays on `Reconnecting`** | Docker daemon is stopped or a reverse proxy is buffering SSE responses | Verify `sudo systemctl status docker` and confirm Nginx has `proxy_buffering off;` on `/api/docker/events/stream`. |
