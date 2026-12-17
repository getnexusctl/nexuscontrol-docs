# Docker Dashboard — Core (Overview, Containers, Live Logs & Exec Shell)

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `docker` (Core sub-tabs: `overview`, `containers`; deep-linkable via Spotlight)
- **Keyboard Shortcut:** `Alt + 4` or `Ctrl + 4` (also accessible via **Spotlight `Cmd/Ctrl + K`**: *"Docker"*, *"Docker → Overview"*, *"Docker → Containers"*, *"Docker: Run New Container"*)
- **Category:** `02-docker-platform`

---

## 1. Overview & Access Control

The **Docker Dashboard** is NexusControl's native, zero-dependency Docker control plane built directly on the host Docker CLI (`execFile`/`spawn` with strict allowlist validation) and Unix socket (`/var/run/docker.sock`). This first Docker Platform guide covers the **Dashboard Shell**, **Overview** tab, **Containers** tab (full lifecycle, live stats, Monaco inspection, Pull & Recreate, Run Container, and Dockerfile fork/rebuild links), **Live SSE Logs**, and the **Interactive WebSocket Exec Shell**.

*(See [02-docker-workloads.md](./02-docker-workloads.md), [03-docker-registries-env-configs.md](./03-docker-registries-env-configs.md), and [04-docker-activity-schedules-settings.md](./04-docker-activity-schedules-settings.md) for the remaining 10 Docker Dashboard tabs.)*

| Property | Value |
| --- | --- |
| **Primary Purpose** | Engine health & `docker system df` monitoring, full container lifecycle control, real-time CPU/RAM/Net/Disk I/O stats, Monaco JSON inspection, SSE log streaming/download, and interactive `xterm.js` container shells |
| **Docker Prerequisite & Offline Behavior** | Requires Docker Engine (`dockerd`) and the `docker` CLI accessible to `nexuscontrol.service` (running as `root`). If Docker is not installed (e.g., installed with `--no-docker`) or `docker.service` is stopped, the header renders a rose **`Daemon Unavailable`** pill, `GET /api/docker/overview` returns `{ available: false }` with zeroed counts, and `GET /api/docker/containers` returns `[]` cleanly without crashing the panel. |
| **Allowed Roles (RBAC)** | **`superadmin`**, **`operator`**, and **`custom`** (with `granular_policies.modules.docker === true`).<br>**`viewer` is blocked (`403 Forbidden`)** on both `/api/docker/*` and `/ws/docker/exec` and does not see Docker in navigation. |
| **Granular Policy (FGAC) Container Jail** | For `custom` users whose `granular_policies.resources.allowed_containers` does **not** include `'*'`:<br>• `GET /api/docker/containers` returns only explicitly permitted containers.<br>• Per-container actions (`inspect`, `logs/stream`, `logs/download`, `action`, `recreate`, `delete`, `/ws/docker/exec`) enforce `enforceContainerJail` via **exact name/ID match** or **strict 12–64 char hexadecimal container ID prefix match** (`^[a-f0-9]{12,64}$`, never arbitrary name prefixing). Violations return **`403 Forbidden`** and log **`SECURITY_VIOLATION`** (`CONTAINER_JAILBREAK_ATTEMPT`).<br>• Host-wide mutations (`POST /api/docker/containers/run`, `POST /api/docker/images/pull`, `/api/docker/builds*`) enforce `requireUnrestrictedDocker`, returning **`403 Forbidden`** and logging **`SECURITY_VIOLATION`** (`DOCKER_JAIL_HOST_MUTATION_BLOCKED`). |
| **License Tier & Behavior** | Core Docker Dashboard endpoints in `/api/docker/*` and `/ws/docker/exec` are available across Trial, Pro, Agency, and Enterprise tiers and are governed strictly by JWT auth + RBAC/FGAC. |
| **OS Compatibility** | Works identically on Debian/Ubuntu and AlmaLinux/RHEL hosts running Docker CE (`docker-ce`, `docker-ce-cli`, `containerd.io`). |

---

## 2. Interface Layout (Section-by-Section)

### 2.1 Docker Dashboard Header & 12-Tab Bar (`DockerView.jsx`)
- **Top Identity Row:** Icon chip, **`Docker Dashboard`** title, live status pill (**`Engine v<version>`** in emerald when reachable or **`Daemon Unavailable`** in rose), and summary description.
- **Global Action Buttons (Top-Right):**
  - **`Refresh`** (re-fetches overview, containers, networks, and managed builds).
  - **`Pull Image`** (jumps to `Images` tab and opens the live SSE image pull modal).
  - **`Build from Dockerfile`** (emerald button opening `DockerfileBuilderModal`).
  - **`Run Container`** (primary cyan/sky button opening `RunContainerModal`).
- **Horizontally Scrollable 12-Tab Navigation Bar:**
  1. `Overview` — *this guide*
  2. `Containers (N)` — *this guide*
  3. `Stacks`
  4. `Images (N)`
  5. `Volumes (N)`
  6. `Networks (N)`
  7. `Registries`
  8. `Environments`
  9. `Configs`
  10. `Activity`
  11. `Schedules`
  12. `Settings`
  - Every tab supports direct deep-linking from **Spotlight (`Cmd/Ctrl + K`)** via `spotlightIntent`.

### 2.2 Overview Tab (`activeTab === 'overview'`)
- **4 Clickable KPI Summary Cards (`1 → 2 → 4 cols`):**
  1. **Containers:** Total count + `<running> running • <stopped> stopped [• <paused> paused]` (clicks through to `Containers`).
  2. **Images:** Total local images (clicks through to `Images`).
  3. **Volumes:** Total named persistent volumes (clicks through to `Volumes`).
  4. **Networks:** Total Docker networks (clicks through to `Networks`).
- **Docker Storage Breakdown (`system df`) Card (2/3 desktop width):**
  - Displays `Resource Type`, `Total`, `Active`, `Size`, and `Reclaimable` (amber) parsed from `docker system df --format '{{json .}}'`.
  - Top-right **`Prune Unused`** button runs parallel dangling-image prune (`all: false`), unused-volume prune, and unused-network prune.
- **Engine Runtime Card (1/3 desktop width):**
  - Key-value specs from `docker info`: `Version`, `Operating System`, `Architecture`, `Kernel`, `Host CPUs`, `Host Memory`, `Storage Driver`, and `Cgroup Driver`.

### 2.3 Containers Tab (`activeTab === 'containers'`)
- **Filter & Stats Toolbar:**
  - Search input (`"Search containers by name, image, or ID..."`).
  - Status pill filter: **`All`**, **`Running`**, **`Stopped`**, **`Unhealthy`** (matches `health === 'unhealthy'` or `/unhealthy/i` in status string).
  - **`Live I/O Stats`** toggle button: when OFF (default), refreshes every `10s` and overlays live CPU/RAM metrics from the host SSE telemetry stream; when ON, polls `/api/docker/containers?stats=1` every `6s` to include live `Net I/O` and `Disk Block I/O` via `docker stats --no-stream`.
  - **`Run Container`** primary button.
- **Responsive Dual Layout:**
  - **Desktop (`lg+`):** Fixed-layout 5-column table (`Container`, `State`, `Ports`, `Resources`, `Actions`). State badges are color-coded: `running` (emerald), `paused` (amber), `restarting` (cyan/sky), `exited` (neutral zinc), `dead` (rose). Shows up to 2 port mappings inline (`+N more` when additional mappings exist), CPU %, RAM usage, and Net/Disk I/O. Inline buttons: `Stop` (or `Start`/`Unpause`), `Live Logs`, `Interactive Shell` (disabled when stopped), and `More (⋯)`.
  - **Mobile / Tablet (`< lg`):** Full-width stacked cards (`overflow-visible`) showing state badge, name, image + short ID, status/CPU/port chips, and a compact horizontal action bar (`Stop`/`Start`/`Resume`, `Logs`, `Shell`, and `More (⋯)`).
- **Portal-Mounted `More (⋯)` Menu (`createPortal(..., document.body)`):**
  - Renders with viewport-clamped `fixed` positioning and a transparent `fixed inset-0 z-40` click-away backdrop so it is never clipped by cards or tables on mobile or desktop (closes on `Esc`, resize, or outside click; `min-h-[40px]` touch targets).
  - Conditional running items: **`Restart`**, **`Pause`**, **`Kill (SIGKILL)`**; conditional paused item: **`Unpause`**.
  - Always-available items: **`Inspect`**, **`Pull & Recreate`**, smart Dockerfile item (**`Edit Dockerfile & Rebuild`** when container carries label `nexus.managed.build_id=<id>`, or **`Customize with Dockerfile`** for third-party containers), divider, and **`Delete Container`** (rose).

### 2.4 Slide-Over Drawers (`ContainerInspectDrawer`, `ContainerLogsDrawer`, `ContainerShellDrawer`)
All three tools open as right-hand slide-over drawers (`fixed inset-0 z-50`, Precision Infrastructure Light/Dark shell):
- **Inspect Drawer (`max-w-3xl`):** 5 sub-tabs — **`Summary`** (12 metadata cards including PID, restart policy/count, working dir, entrypoint, command), **`Ports & Networks`** (host bindings + network IP/gateway/MAC), **`Mounts (N)`** (`Type`, `Read/Write` vs. `Read-Only`, `Source`, `Target`), **`Environment (N)`** (auto-masks variables matching `SECRET|PASS|TOKEN|KEY|AUTH|PRIVATE` behind `••••••••••••` with a **`Reveal Sensitive Values`** toggle), and **`Raw JSON`** (read-only **Monaco Editor** synced to `nexus-dark` / `light` + **`Copy JSON`** button).
- **Live Logs Drawer (`max-w-4xl`):** Obsidian `#09090B` console (`stdout` light, `stderr`/`error` rose, `system` cyan) with live status pill (`Live SSE` / `Paused` / `Disconnected`), filter input, `Tail: 100 / 500 / 2000` dropdown, **`Timestamps`** toggle, **`Follow`** auto-scroll toggle, **`Pause`/`Resume`**, **Clear**, and **`Download .log`**.
- **Exec Shell Drawer (`max-w-4xl`):** Embedded **`@xterm/xterm`** + `FitAddon` terminal (`#09090B` background, `#06B6D4` cyan cursor, `'JetBrains Mono'`), live `docker exec -it` command preview, connection badge (`connecting` / `connected` / `disconnected` / `error`), **Shell** selector (`/bin/sh`, `/bin/bash`, `/bin/ash`, `/bin/zsh`), **`Run as root`** (`--user root`) checkbox, and **`Reconnect`** button.

---

## 3. Functions, Controls & Tools Reference

### 3.1 Container Actions & Dashboard Controls

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| **`Start` / `Stop` / `Restart` / `Pause` / `Unpause` / `Kill (SIGKILL)`** | Container row / `More (⋯)` | Calls `POST /api/docker/containers/:id/action` with `{ action }` | `superadmin`, `operator`, or jailed `custom` (for permitted container) | Immediate; logs `DOCKER_START`, `DOCKER_STOP`, `DOCKER_RESTART`, `DOCKER_PAUSE`, `DOCKER_UNPAUSE`, or `DOCKER_KILL` |
| **`Pull & Recreate`** | `More (⋯)` | Calls `POST /api/docker/containers/:id/recreate` (`{ pull: true }`): inspects config, pulls latest image, stops (`-t 10`) & removes old container, recreates with identical name, env, ports, mounts, networks, restart policy, and cmd | `superadmin`, `operator`, or jailed `custom` (for permitted container) | Immediate; logs `DOCKER_RECREATE` |
| **`Delete Container`** | `More (⋯)` | Opens confirmation modal with **Force remove (`-f`)** (pre-checked if running) and **Remove anonymous volumes (`-v`)** checkboxes; calls `DELETE /api/docker/containers/:id?force=...&volumes=...` | `superadmin`, `operator`, or jailed `custom` | Confirm modal; logs `DOCKER_DELETE` |
| **`Inspect`** | `More (⋯)` | Opens `ContainerInspectDrawer` (`GET /api/docker/containers/:id/inspect`) with Monaco Raw JSON & masked Env viewer | Permitted `docker` role + container jail | Read-only |
| **`Edit Dockerfile & Rebuild` / `Customize with Dockerfile`** | `More (⋯)` | Opens `DockerfileBuilderModal` either loading the saved `nexus.managed.build_id` record or forking the container with a pre-filled `FROM <image>` Dockerfile | Unrestricted `docker` (build routes enforce `requireUnrestrictedDocker`) | Modal workflow; logs `DOCKER_BUILD_*` |
| **`Logs`** | Container row / card | Opens `ContainerLogsDrawer` streaming `GET /api/docker/containers/:id/logs/stream` via SSE; `Download .log` calls `/logs/download` | Permitted `docker` role + container jail | Read-only |
| **`Shell`** | Container row / card (running only) | Opens `ContainerShellDrawer` over WebSocket `/ws/docker/exec` | Permitted `docker` role + container jail | Logs `DOCKER_EXEC_START` and `DOCKER_EXEC_END` |
| **`Prune Unused`** | Overview tab (`system df` card) | Calls `POST /api/docker/images/prune` (`all: false`), `/volumes/prune`, and `/networks/prune` in parallel | Unrestricted `docker` | Immediate; logs `DOCKER_IMAGE_PRUNE`, `DOCKER_VOLUME_PRUNE`, `DOCKER_NETWORK_PRUNE` |

### 3.2 Run Container Modal Fields (`RunContainerModal.jsx`)

| Field | Required | Validation & Behavior |
| --- | --- | --- |
| **Image Reference** | Yes | Validated against `/^[a-zA-Z0-9][a-zA-Z0-9._/:@-]{0,255}$/` (no `..`), e.g., `nginx:alpine` or `redis:7-alpine` |
| **Container Name** | Optional | Validated against `/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/` (`--name <name>`) |
| **Restart Policy** | Default `unless-stopped` | Allowlist: `unless-stopped`, `always`, `on-failure`, `no` (`--restart`) |
| **Network** | Default `bridge` | Populated from live host networks (`--network <name>`) |
| **Port Mappings** | Optional | Repeating `Host Port` (`1–65535`, optional for ephemeral binding) → `Container Port` (`1–65535`) + `tcp`/`udp` (`-p`) |
| **Environment Variables** | Optional | Manual `KEY`/`value` pairs (`KEY` matches `/^[A-Za-z_][A-Za-z0-9_]*$/`) plus **`Import Env Profile...`** dropdown that loads and merges decrypted variables from saved SQLite Environment Profiles (`GET /api/docker/environments/:id`) |
| **Volume Mounts** | Optional | Repeating `Source` (named volume or `/host/path`), `Target` (absolute `/container/path`), and **`RO`** (read-only `:ro`) toggle; blocks `..`, null bytes, and shell metacharacters |
| **Command Override** | Optional | Plain whitespace/quote-tokenized arguments passed after the image ref; rejects `; & | \` $ < >` |

*(Note: CPU/memory limit fields are not part of `RunContainerModal` in `v1.16.7`; configure container resource constraints in Compose Stacks when needed.)*

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Launching a New Container with Port Bindings & an Env Profile
1. Open **Docker Dashboard** (`Alt + 4` or `Ctrl + 4`) and click **`Run Container`** in the header (or run **`Docker: Run New Container`** in Spotlight).
2. Enter **Image Reference** (e.g., `redis:7-alpine`) and optional **Container Name** (e.g., `cache-prod`).
3. Keep **Restart Policy** at `unless-stopped` and select a target **Network** (or leave on `Default (bridge)`).
4. Under **Port Mappings**, click **`Add Port`** and enter Host `6379` → Container `6379` (`tcp`).
5. Under **Environment Variables**, select a saved profile from **`Import Env Profile...`** (if created in the `Environments` tab) or click **`Add Env`** to enter variables manually.
6. Optionally click **`Add Mount`** under **Volume Mounts** (e.g., `redis_data` → `/data`) and enter a **Command Override** (e.g., `redis-server --appendonly yes`).
7. Click **`Run Container`**. NexusControl runs `docker run -d ...`, logs `DOCKER_RUN` to the audit ledger, switches to the `Containers` tab, and displays the new running container.

### Workflow 2: Diagnosing a Crashing or Unhealthy Container with Live Logs & Inspect
1. Switch to **Docker → Containers** and click the **`Unhealthy`** or **`Stopped`** filter pill (or search by name).
2. Click **`Logs`** on the failing container to open `ContainerLogsDrawer`.
3. Enable **`Timestamps`**, select `Tail: 500` or `Tail: 2000`, and type `error` or `exception` into **`Filter log lines...`** to isolate stderr traces (highlighted in rose). Click **`Download .log`** if you need to share a snapshot.
4. Close Logs, open **`More (⋯)` → `Inspect`**, and check:
   - **`Summary`:** verify `Status`, `Restart Count`, `Entrypoint`, and `Command`.
   - **`Environment`:** confirm required variables are set (click **`Reveal Sensitive Values`** if needed).
   - **`Ports & Networks`** / **`Mounts`:** verify port bindings and volume paths, or switch to **`Raw JSON`** for full Monaco-highlighted `docker inspect` output.

### Workflow 3: Opening an Interactive Exec Shell into a Running Container
1. Locate a **running** container on **Docker → Containers** and click **`Shell`**.
2. `ContainerShellDrawer` connects over `/ws/docker/exec` using `/bin/sh` by default (maximizing compatibility with Alpine, Debian, and Ubuntu images).
3. If you prefer bash features (tab completion, history), switch **Shell** to `/bin/bash` (or `/bin/ash` for Alpine); toggle **`Run as root`** if you need `--user root` inside a non-root container.
4. Resize the browser freely—`ResizeObserver` + `FitAddon` automatically emits WebSocket `resize` frames to `node-pty`. Close the drawer when done to terminate the remote shell process cleanly.

### Workflow 4: Forking a Third-Party Container with `Customize with Dockerfile`
1. On any non-managed container (e.g., `nginx:alpine`), open **`More (⋯)`** and click **`Customize with Dockerfile`**.
2. `DockerfileBuilderModal` opens pre-populated with `FROM <container-image>` and the container's runtime parameters.
3. Add custom `RUN`, `COPY`, or `ENV` layers in the Monaco Dockerfile editor, save, and build with live SSE progress.
4. Future containers launched from that managed build receive the label `nexus.managed.build_id=<id>`, automatically switching the menu item to **`Edit Dockerfile & Rebuild`**.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST, SSE & WebSocket Endpoints (`dockerRouter.js` & `dockerExecWs.js`)

| Protocol / Method | Endpoint | Middleware | Underlying Docker CLI / Behavior |
| --- | --- | --- | --- |
| `GET` | `/api/docker/status` | `authMiddleware`, `requireRole(['superadmin', 'operator'], 'docker')` | Checks `/var/run/docker.sock` via `dockerEngine` + returns engine version & counts |
| `GET` | `/api/docker/overview` | Same | `docker info --format '{{json .}}'`, `docker system df --format '{{json .}}'`, `docker volume ls -q`, `docker network ls -q` |
| `GET` | `/api/docker/containers?stats=0\|1` | Same + FGAC list filter | `docker ps -a --no-trunc --format '{{json .}}'` (+ `docker stats --no-stream --format '{{json .}}'` when `stats=1`; otherwise overlays cached SSE container metrics) |
| `POST` | `/api/docker/containers/run` | Same + `requireUnrestrictedDocker` | `docker run -d ...` built strictly via `buildDockerRunArgs()` (`201 Created`) |
| `GET` | `/api/docker/containers/:id/inspect` *(alias: `/containers/:id`)* | Same + `enforceContainerJail` | `docker inspect <id>` |
| `POST` | `/api/docker/containers/:id/action` | Same + `enforceContainerJail` | `docker <start\|stop\|restart\|pause\|unpause\|kill> [-t <0..300>] <id>` |
| `POST` | `/api/docker/containers/:id/recreate` | Same + `enforceContainerJail` | `inspect` → optional `pull` → `stop -t 10` → `rm -f` → `run -d` → `network connect` for secondary networks |
| `DELETE` | `/api/docker/containers/:id?force=0\|1&volumes=0\|1` | Same + `enforceContainerJail` | `docker rm [-f] [-v] <id>` |
| `GET` (SSE) | `/api/docker/containers/:id/logs/stream?tail=500&timestamps=1&token=<jwt>` | Same + `enforceContainerJail` | `spawn('docker', ['logs', '-f', '--timestamps', '--tail', '<1..10000>', '<id>'])`; `: keepalive` every `15s`; sends `data: [DONE]` on exit |
| `GET` | `/api/docker/containers/:id/logs/download?tail=500&timestamps=1` | Same + `enforceContainerJail` | `execFile('docker', ['logs', '--timestamps', '--tail', '<1..10000>', '<id>'])` returned as `text/plain` attachment `<id>-logs.log` |
| `WS` | `/ws/docker/exec` *(alias: `/api/docker/exec/ws`)* | IP whitelist + JWT (`Sec-WebSocket-Protocol: nexus-docker-exec, <jwt>`, `Authorization`, `nx_token` cookie, or `?token=`) + RBAC + container jail | `node-pty` `docker exec -it [--user <user>] <id> <shell>` (automatic `spawn('docker', ['exec', '-i', ...])` pipe fallback if `node-pty` unavailable) |

### 5.2 Execution Security, Stream Teardown & Audit Events
- **Zero Shell Interpolation:** `backend/dockerManager.js` uses **strictly** `execFile('docker', args)` and `spawn('docker', args)` with allowlist regexes (`CONTAINER_ID_REGEX`, `IMAGE_REF_REGEX`, `VOLUME_NETWORK_NAME_REGEX`, `ENV_KEY_REGEX`, `USER_REGEX`, `ALLOWED_SHELLS`, `ALLOWED_ACTIONS`, `ALLOWED_RESTART_POLICIES`). `exec()` is never used.
- **Node.js 22 Child-Process Leak Prevention:**
  - `GET /api/docker/containers/:id/logs/stream` attaches `cleanup()` (`clearInterval(keepAlive)` + `child.kill('SIGKILL')`) to **both** `req.on('close')` and `res.on('close')`.
  - `/ws/docker/exec` runs idempotent `cleanup()` (killing `ptyProc` or `childProc` with `SIGKILL`) on `ws.on('close')`, `ws.on('error')`, and process exit.
  - Client-side `ContainerLogsDrawer` batches SSE lines with `requestAnimationFrame` and caps browser memory at `5000` lines (trimming to newest `3500`).
- **SHA-256 Audit Ledger Events:** `DOCKER_RUN`, `DOCKER_START`, `DOCKER_STOP`, `DOCKER_RESTART`, `DOCKER_PAUSE`, `DOCKER_UNPAUSE`, `DOCKER_KILL`, `DOCKER_RECREATE`, `DOCKER_DELETE`, `DOCKER_EXEC_START`, `DOCKER_EXEC_END`, `SECURITY_VIOLATION` (`CONTAINER_JAILBREAK_ATTEMPT` / `DOCKER_JAIL_HOST_MUTATION_BLOCKED`).

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Strict Hex-Only Container Jail Prefixing:** `isContainerPolicyMatch()` never allows arbitrary substring/prefix matching on container names (e.g., permitting `web` will never match `web-admin`). Prefix matching is allowed strictly between 12–64 char hexadecimal container IDs (`shortId ↔ fullId`).
- **Automatic Secret Masking in Inspect:** `ContainerInspectDrawer` automatically masks environment variables whose keys match `SECRET`, `PASS`, `TOKEN`, `KEY`, `AUTH`, or `PRIVATE` until the operator explicitly clicks **`Reveal Sensitive Values`**.
- **Predefined Network Protection & Delete Confirmation:** `Delete Container` always opens a confirmation modal with explicit Force (`-f`) and Anonymous Volumes (`-v`, unchecked by default) checkboxes so persistent data is not removed accidentally.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| Header shows **`Daemon Unavailable`** or container list is empty | Docker Engine is stopped, not installed (`--no-docker`), or `/var/run/docker.sock` is inaccessible | Check `sudo systemctl status docker` and start it with `sudo systemctl enable --now docker`. Confirm `nexuscontrol.service` runs as `root` with access to `/var/run/docker.sock`. |
| **`Run Container` fails with `port is already allocated`** | Another container or host daemon is already listening on the requested host port | Inspect open host ports in **Overview → Security → Listening Ports** or `sudo ss -tulpn \| grep :<PORT>`, then choose an unused host port. |
| **`Run Container` fails with `Conflict. The container name "/..." is already in use`** | A stopped or running container already holds that exact name | Remove or rename the existing container in **Docker → Containers** (check the **`Stopped`** filter), or pick a different container name. |
| **Exec Shell connects and immediately exits (`exit code 126`/`127` or `executable file not found`)** | Minimal/distroless/scratch container image does not contain `/bin/bash` (or any shell at all) | Try switching the Shell dropdown to **`/bin/sh`** or **`/bin/ash`**. If the container uses a `distroless` or `scratch` image with no shell binary, use **Live Logs** and **Inspect** instead (or fork with **`Customize with Dockerfile`** to build a debug image). |
| **`403 Forbidden` on `Run Container` or a specific container** | Logged-in account is a `viewer` (blocked from Docker) or a `custom` role with an `allowed_containers` jail | Check the **Audit Log** (`Alt + 6`) for `SECURITY_VIOLATION` details and ask a `superadmin` to adjust the user's role or `allowed_containers` list in **Users & Roles** (`Alt + 8`). |
| **Live Logs stream stops updating behind a custom reverse proxy** | Reverse proxy buffers SSE responses or closes idle WebSocket/SSE connections | Ensure Nginx has `proxy_buffering off;`, `proxy_cache off;`, WebSocket `Upgrade`/`Connection` headers, and `proxy_read_timeout 86400s;` (configured automatically by `install.sh`). |
