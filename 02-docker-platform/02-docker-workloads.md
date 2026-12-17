# Docker Dashboard — Stacks, Images, Dockerfile Builder, Volumes & Networks

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `docker` (Sub-tabs: `stacks`, `images`, `volumes`, `networks`; plus `DockerfileBuilderModal`)
- **Keyboard Shortcut:** `Alt + 4` / `Ctrl + 4`, or **Spotlight (`Cmd/Ctrl + K`)**: *"Docker → Stacks"*, *"Docker → Images"*, *"Docker: Pull Image"*, *"Docker: Build from Dockerfile"*, *"Docker: Create Stack"*, *"Docker → Volumes"*, *"Docker → Networks"*
- **Category:** `02-docker-platform`

---

## 1. Overview & Access Control

This guide documents the five core workload and storage/networking modules inside the **Docker Dashboard**: **Compose Stacks**, **Images**, **Dockerfile Builder & Managed Rebuilds**, **Volumes**, and **Networks**. All code/JSON/YAML/Dockerfile editors reuse the shared **`DockerCodeEditor`** wrapper powered by Monaco Editor synced to NexusControl's `nexus-dark` and `light` themes.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Authoring and operating Docker Compose stacks, pulling/tagging/inspecting/pruning images, building custom images & atomically recreating managed containers from saved Dockerfiles, and managing persistent volumes and isolated networks |
| **Allowed Roles (RBAC)** | **`superadmin`**, **`operator`**, and **`custom`** (with `granular_policies.modules.docker === true`). **`viewer`** is blocked (`403 Forbidden`) at the `/api/docker` router mount. |
| **Granular Policy (FGAC) Enforcement** | • **Container-jailed `custom` users** (where `allowed_containers` does not include `'*'`):<br>  — **Blocked (`403 Forbidden` + `SECURITY_VIOLATION`)** by `requireUnrestrictedDocker` on **all** `/api/docker/builds*` endpoints (read + write) and on all host-wide mutations (`POST /images/pull`, `POST /images/tag`, `POST /images/prune`, `DELETE /images/:id`, `POST/DELETE /volumes*`, `POST/DELETE /networks*`, `POST/PUT/DELETE /stacks*`, `POST /stacks/:name/action`).<br>  — Allowed to read list/inspect routes for stacks, images, volumes, and networks, and to connect/disconnect **only** their permitted containers via `POST /networks/:id/connect` and `/disconnect` (`enforceContainerJail`). |
| **License Tier & Behavior** | All five workload modules are available across Trial, Pro, Agency, and Enterprise tiers, governed by JWT auth and RBAC/FGAC. |
| **OS Compatibility** | Identical across Debian/Ubuntu and AlmaLinux/RHEL hosts running Docker Engine with Compose v2 (`docker compose`). |

---

## 2. Interface Layout (Section-by-Section)

### 2.1 Stacks Tab (`DockerStacksTab.jsx`)
- **Toolbar:** Search input (`"Search Docker Compose stacks..."`), **`Refresh`**, and **`Create Stack`** (opens the Create modal; also triggered by Spotlight `Docker: Create Stack` or 1-click **"Deploy as Stack"** from the `Configs` tab).
- **2-Column Stack Card Grid (`grid-cols-1 lg:grid-cols-2`):**
  - Displays both live stacks discovered via `docker compose ls --all` and stopped managed stacks found in `/opt/NexusControl/docker/stacks/<name>/docker-compose.yml`.
  - Each card shows stack name, status pill (emerald when `/running/i`, neutral zinc when stopped), **`Managed`** badge (sky/cyan for stacks under `/opt/NexusControl/docker/stacks/`), and config file path.
  - **Horizontal Action Bar:** **`Up`**, **`Restart`**, **`Pull`**, **`Down`**, **`Edit`**, and **Delete (`Trash2`)** (with browser confirmation dialog).
- **Create / Edit Stack Modal (`max-w-4xl`):**
  - Displays sandbox path `/opt/NexusControl/docker/stacks/<name>`, stack name input (on Create), 3 sub-tabs (**`docker-compose.yml`** Monaco YAML editor, **`.env`** Monaco editor, and **`Services (N)`** per-service status/health/ports list on Edit), plus quick-import dropdowns: **`Load Config Template...`** (from `Configs` tab `kind=compose`) and **`Import Env Profile...`** (appends decrypted variables from `Environments` tab).
  - On Create, includes a **`Deploy immediately (docker compose up -d)`** checkbox (enabled by default).

### 2.2 Images Tab (`DockerImagesTab.jsx`)
- **Toolbar:** Search input (`"Filter images by repository, tag, or ID..."`), **`Refresh`**, **`Prune Dangling`** (`all: false`), **`Prune All Unused`** (`all: true`, rose), **`Build from Dockerfile`** (emerald CTA), and **`Pull Image`** (primary cyan/sky CTA).
- **Managed Dockerfile Builds Section (shown when `managedBuilds.length > 0`):**
  - Lists every saved record from `docker_builds` with build `slug`, monospace `imageTag`, status pill (`success` emerald, `failed` rose, `building`/`idle` zinc), live linked container badge (`Container: <name> (<state>)` when matched), `Last built` timestamp, **`Edit & Rebuild`**, and **Delete** button.
- **Image Inventory Table:**
  - Columns: `Repository : Tag`, `Image ID` (12-char short ID), `Status` (`In Use` emerald / `Unused` zinc + `Dangling` amber), `Size`, `Created`, and `Actions` (**`Inspect & Layer History`** drawer with `Layer History (N)` cards + read-only Monaco `Inspect JSON`, **`Tag image`** modal, and **`Remove image`**).
- **Pull Image Modal (Live SSE Progress):**
  - Accepts any image ref (e.g., `nginx:alpine` or `ghcr.io/org/app:latest`) and streams `docker pull` output in real time inside an obsidian `#09090B` console (`ERROR` lines in rose, `Successfully` lines in emerald).

### 2.3 Dockerfile Builder Modal (`DockerfileBuilderModal.jsx`)
Opened from the Docker header (`Build from Dockerfile`), Images tab (`Build from Dockerfile` / `Edit & Rebuild`), Spotlight (`Docker: Build from Dockerfile`), or Containers `More (⋯)` (`Edit Dockerfile & Rebuild` / `Customize with Dockerfile`):
- **Header:** Dynamic title (`Dockerfile Builder`, `Edit Dockerfile & Rebuild — <slug>`, or `Customize Container — <name>`) and sandbox path readout `/opt/NexusControl/docker/builds/<slug>/Dockerfile`.
- **Metadata & Templates Row:**
  - **`Build Slug *`** (auto-sanitized lowercase `[a-z0-9_-]`; locked when editing) and **`Image Tag *`** (auto-suggests `nexus-custom/<slug>:latest`).
  - **4 Starter Template Buttons:** **`Alpine Utility`** (`alpine-tools`), **`Nginx Custom`** (`nginx-custom`), **`Node.js 22 Service`** (`node22-service`), and **`Python FastAPI`** (`python-fastapi`).
  - **`Force clean build (--no-cache)`** checkbox.
- **Monaco Dockerfile Editor:** `DockerCodeEditor` in `dockerfile` language mode (`260px` height, read-only while a build is active).
- **Build Arguments (`--build-arg`, non-secret):** Dynamic `KEY`/`value` repeater (`Add Arg`).
- **Run / Recreate Container After Build Accordion:**
  - Checkbox: *"Automatically stop previous container and launch a new container after successful build"*.
  - Fields: **`Container Name`** (defaults to `<slug>`), **`Restart Policy`** (`unless-stopped`, `always`, `on-failure`, `no`), **`Environment Profile (Encrypted Secrets)`** selector, **`Network`** selector, and **`Port Mappings (Host : Container)`** repeater (`tcp`/`udp`).
- **Live Build Output Console:** Dark `#09090B` terminal streaming `docker build --progress=plain` lines via SSE (capped at 800 lines in browser state) with live `Building...` / `Succeeded` / `Failed` status indicator.
- **Footer Actions:** **`Close`**, **`Save Only`**, and **`Save & Build Image`** (switches to **`Build & Recreate Container`** when auto-run is checked, and **`Cancel Build`** in rose using `AbortController` while building).

### 2.4 Volumes Tab (`DockerVolumesTab.jsx`)
- **Toolbar:** Search (`name`, `driver`, `mountpoint`, or attached container), **`Refresh`**, **`Prune Unused`**, and **`Create Volume`**.
- **Volume Table:** Columns for `Volume Name`, `Driver`, `Attached Containers` (emerald chips for active containers or `Unused` zinc chip), `Mountpoint`, and `Actions` (`Inspect` Monaco JSON slide-over drawer + `Remove`).
- **Create Volume Modal:** `Volume Name *` and `Driver` (default `local`).

### 2.5 Networks Tab (`DockerNetworksTab.jsx`)
- **Toolbar:** Search (`name`, `driver`, or `subnet`), **`Refresh`**, **`Prune Unused`**, and **`Create Network`**.
- **Network Table:** Columns for `Network Name` (with **`System`** lock badge on predefined networks), `Driver / Scope`, `IPAM Subnet`, `Containers` (`N attached`), and `Actions` (`Inspect / Manage` drawer + `Delete` disabled on predefined networks).
- **Create Network Modal:** `Network Name *`, `Driver` (`bridge`, `macvlan`, `ipvlan`), optional IPv4 CIDR `Subnet` (e.g., `172.28.0.0/16`), optional IPv4 `Gateway` (e.g., `172.28.0.1`), and **`Internal network (restrict external internet egress)`** checkbox (`--internal`).
- **Inspect / Manage Drawer:** Top **Connect Container** dropdown + **`Connect`** button, list of **Attached Containers** (name, IPv4, short ID) with 1-click **`Disconnect`**, and read-only Monaco Inspect JSON.

---

## 3. Functions, Controls & Tools Reference

### 3.1 Input Validation & Sandbox Rules (`backend/dockerManager.js`)

| Entity / Field | Exact Validation Rule | Notes |
| --- | --- | --- |
| **Stack Name** | `/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/` | Sandboxed strictly to `/opt/NexusControl/docker/stacks/<name>/` (`path.resolve` prefix check); Compose & `.env` reads capped at `256 KiB` (`STACK_FILE_MAX_BYTES`); `.env` written atomically with mode `0600` |
| **Build Slug** | `/^[a-z0-9][a-z0-9_-]{1,62}$/` | Rejects `..`, `/`, `\`; sandboxed strictly to `/opt/NexusControl/docker/builds/<slug>/Dockerfile` |
| **Dockerfile Content** | Non-empty UTF-8, no null bytes, `<= 128 KiB` (`DOCKERFILE_MAX_BYTES = 131072`) | Written atomically (`writeFileAtomic`) before `docker build` |
| **Image Tag / Ref** | `/^[a-zA-Z0-9][a-zA-Z0-9._/:@-]{0,255}$/` (no `..`) | Enforced on pull, tag, remove, and Dockerfile build `-t` |
| **Build Args** | Keys match `ENV_KEY_REGEX` (`/^[A-Za-z_][A-Za-z0-9_]*$/`), no null bytes | Passed as `--build-arg KEY=VALUE` (intended for non-secret build arguments; use Environment Profiles for runtime secrets) |
| **Volume / Network Name** | `/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/` (no `..`) | Network creation rejects predefined names (`bridge`, `host`, `none`, `ingress`, `docker_gwbridge`) |
| **Network Driver / IPAM** | Drivers: `bridge`, `overlay`, `macvlan`, `ipvlan`, `null`; Subnet: IPv4 CIDR; Gateway: IPv4 | Passes `--driver`, optional `--subnet`, `--gateway`, and `--internal` |

### 3.2 Managed Container Linking (`nexus.managed.*` Labels)
When a Dockerfile build finishes with **Run / Recreate Container After Build** enabled (`recreate: true` or `runConfig.autoRun: true`), `finalizeDockerBuildRun()`:
1. Stops (`stop -t 10`) and removes (`rm -f`) any prior container matching `last_container_id` or `containerName`.
2. Launches the new container with Docker labels **`nexus.managed.build_id=<id>`** and **`nexus.managed.build_slug=<slug>`**.
3. Stores `last_container_id`, `last_status = 'success'`, and `last_built_at` in `docker_builds`.
4. Back in the **Containers** tab, `DockerView.jsx` inspects those labels so `More (⋯)` displays **`Edit Dockerfile & Rebuild`** instead of `Customize with Dockerfile`.

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Deploying a Multi-Container Compose Stack with a `.env` File
1. Open **Docker → Stacks** (or run **`Docker: Create Stack`** from Spotlight).
2. Click **`Create Stack`**, enter a stack name (e.g., `app-stack`), and either author YAML in the **`docker-compose.yml`** Monaco editor or select a saved blueprint from **`Load Config Template...`**.
3. Switch to the **`.env`** tab and enter your environment variables (or click **`Import Env Profile...`** to insert decrypted variables from an existing profile).
4. Ensure **`Deploy immediately`** is checked and click **Save / Create**. NexusControl writes `docker-compose.yml` (`0644`) and `.env` (`0600`) atomically into `/opt/NexusControl/docker/stacks/app-stack/` and runs `docker compose -p app-stack --env-file ... -f ... up -d --remove-orphans`.
5. Later, click **`Edit`** → **`Services (N)`** to inspect per-service container states, or use **`Pull`**, **`Restart`**, and **`Down`** directly on the stack card.

### Workflow 2: Pulling a Public or Private Image with Live SSE Progress
1. *(For private registries)* First save and test credentials in **Docker → Registries** (see [03-docker-registries-env-configs.md](./03-docker-registries-env-configs.md)).
2. Open **Docker → Images** and click **`Pull Image`** (or trigger **`Docker: Pull Image`** in Spotlight).
3. Enter the image reference (e.g., `nginx:1.27-alpine` or `ghcr.io/example/service:latest`) and click **`Pull`**.
4. Watch real-time layer download and extraction lines stream over SSE in the console; on completion, the image table refreshes automatically with size and `Unused` / `In Use` badges.

### Workflow 3: Building, Auto-Running, and Atomically Rebuilding a Custom Dockerfile
1. Click **`Build from Dockerfile`** in the Docker header or Images tab.
2. Pick a starter template (e.g., **`Node.js 22 Service`**) or paste your custom `Dockerfile` into the Monaco editor; customize **`Build Slug`** and **`Image Tag`**.
3. Expand **`Run / Recreate Container After Build`**, enable the auto-run checkbox, set **`Container Name`**, map **`Port Mappings`** (e.g., `8080 : 3000`), and optionally attach an encrypted **`Environment Profile`** and **`Network`**.
4. Click **`Build & Recreate Container`** and watch the live `docker build --progress=plain` SSE console (click **`Cancel Build`** anytime to abort cleanly).
5. When you later need to update packages or code layers, click **`Edit & Rebuild`** in **Images → Managed Dockerfile Builds** (or **`Edit Dockerfile & Rebuild`** in **Containers → `More (⋯)`**), edit the Dockerfile, optionally check `--no-cache`, and click **`Build & Recreate Container`** to replace the running container cleanly.

### Workflow 4: Creating an Isolated Bridge Network & Persistent Volume
1. Open **Docker → Volumes**, click **`Create Volume`**, enter `app-data-vol` (driver `local`), and click **`Create Volume`**.
2. Open **Docker → Networks**, click **`Create Network`**, enter `app-internal-net`, select driver `bridge`, optionally set Subnet `172.28.0.0/16` & Gateway `172.28.0.1`, check **`Internal network`** if no outbound internet access is needed, and click **`Create Network`**.
3. Click **`Inspect / Manage`** on `app-internal-net` to live-connect or disconnect running containers without restarting them.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST & SSE Endpoints (`backend/dockerRouter.js`)

| Module | Method / Protocol | Endpoint | Gate | Underlying CLI / Purpose |
| --- | --- | --- | --- | --- |
| **Stacks** | `GET` | `/api/docker/stacks` | `docker` | `docker compose ls --all --format json` merged with `/opt/NexusControl/docker/stacks/*` |
| **Stacks** | `GET` | `/api/docker/stacks/:name` | `docker` | `docker compose -p <name> ps --all --format json` + capped read (`256 KiB`) of YAML & `.env` |
| **Stacks** | `POST` / `PUT` | `/api/docker/stacks` & `/:name` | `requireUnrestrictedDocker` | Atomic write of `docker-compose.yml` (`0644`) & `.env` (`0600`) + optional `up -d` |
| **Stacks** | `POST` | `/api/docker/stacks/:name/action` | `requireUnrestrictedDocker` | `docker compose -p <name> ... <up\|down\|pull\|restart>` |
| **Stacks** | `DELETE` | `/api/docker/stacks/:name?volumes=0\|1` | `requireUnrestrictedDocker` | `docker compose down [--volumes]` + sandboxed removal of managed stack dir |
| **Images** | `GET` | `/api/docker/images` | `docker` | `docker images --no-trunc --format '{{json .}}'` + in-use cross-check |
| **Images** | `POST` (SSE) | `/api/docker/images/pull` | `requireUnrestrictedDocker` | `spawn('docker', ['pull', imageRef])` streamed as SSE with `15s` keepalive & `res.on('close')` kill |
| **Images** | `POST` | `/api/docker/images/tag` & `/prune` | `requireUnrestrictedDocker` | `docker tag <src> <dst>` / `docker image prune -f [-a]` |
| **Images** | `GET` | `/api/docker/images/:id/inspect` & `/history` | `docker` | `docker image inspect` / `docker history --no-trunc --format '{{json .}}'` |
| **Images** | `DELETE` | `/api/docker/images/:id?force=0\|1` | `requireUnrestrictedDocker` | `docker rmi [-f] <id>` |
| **Builds** | `GET` | `/api/docker/builds` & `/builds/:id` | `requireUnrestrictedDocker` | Lists/reads SQLite `docker_builds` records enriched with live container state |
| **Builds** | `POST` / `PUT` / `DELETE` | `/api/docker/builds` & `/:id[?removeImage=1]` | `requireUnrestrictedDocker` | CRUD on `docker_builds` + sandboxed `/opt/NexusControl/docker/builds/<slug>/Dockerfile` |
| **Builds** | `POST` (SSE) | `/api/docker/builds/:id/build` | `requireUnrestrictedDocker` | `spawn('docker', ['build', '--progress=plain', '-t', tag, ...])` + optional container recreate via transient `0600` `--env-file` |
| **Volumes** | `GET` / `POST` / `DELETE` | `/api/docker/volumes`, `/:name/inspect`, `/prune`, `/:name` | `requireUnrestrictedDocker` on writes | `docker volume ls/create/inspect/rm/prune` |
| **Networks** | `GET` / `POST` / `DELETE` | `/api/docker/networks`, `/:id/inspect`, `/prune`, `/:id` | `requireUnrestrictedDocker` on create/prune/delete | `docker network ls/create/inspect/rm/prune` (predefined networks locked) |
| **Networks** | `POST` | `/api/docker/networks/:id/connect` & `/disconnect` | `enforceContainerJail` | `docker network connect` / `disconnect [-f]` |

### 5.2 SQLite Schema, Disk Sandboxes, Transient Env-File & Audit Events
- **SQLite `docker_builds` Table (`backend/metrics.db`):**
  Columns: `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`), `slug` (`TEXT UNIQUE NOT NULL`), `image_tag` (`TEXT NOT NULL`), `dockerfile` (`TEXT NOT NULL`), `build_args_json` (`TEXT DEFAULT '{}'`), `run_config_json` (`TEXT DEFAULT '{}'`), `last_container_id` (`TEXT`), `last_status` (`TEXT DEFAULT 'idle'`), `last_built_at` (`TEXT`), `created_at`, `updated_at`, indexed on `slug`.
- **Sandboxed Disk Directories:**
  - Managed Stacks: `/opt/NexusControl/docker/stacks/<name>/` (overridable via `DOCKER_STACKS_BASE_DIR`).
  - Managed Dockerfile Contexts: `/opt/NexusControl/docker/builds/<slug>/Dockerfile` (overridable via `DOCKER_BUILDS_BASE_DIR`).
- **Transient Secret Injection (`finalizeDockerBuildRun`):** When a managed build references an encrypted Environment Profile (`runConfig.envProfileId`), `dockerManager.js` decrypts it into a unique temp file in `os.tmpdir()` (`nexus-build-env-<hex>.env`) with mode **`0600`**, passes `--env-file <tmpEnvFile>` to `docker run -d`, and deletes the temp file unconditionally inside a `finally` block—secrets never appear in CLI argv or build logs.
- **Node.js 22 SSE Abort Cleanup:** Both `POST /api/docker/images/pull` and `POST /api/docker/builds/:id/build` attach idempotent `cleanup()` (clearing the `15s` keepalive timer and sending `SIGKILL` to the spawned `docker` child if `!res.writableEnded`) to `res.on('close')` (and `req.on('close')` when `req.aborted || res.destroyed` on builds), so clicking **`Cancel Build`** or closing the modal never leaves orphaned `docker build` processes running.
- **SHA-256 Audit Ledger Events:** `DOCKER_STACK_CREATE`, `DOCKER_STACK_UPDATE`, `DOCKER_STACK_UP`, `DOCKER_STACK_DOWN`, `DOCKER_STACK_PULL`, `DOCKER_STACK_RESTART`, `DOCKER_STACK_DELETE`, `DOCKER_IMAGE_PULL`, `DOCKER_IMAGE_TAG`, `DOCKER_IMAGE_PRUNE`, `DOCKER_IMAGE_DELETE`, `DOCKER_BUILD_CREATE`, `DOCKER_BUILD_UPDATE`, `DOCKER_BUILD_RUN`, `DOCKER_BUILD_DELETE`, `DOCKER_VOLUME_CREATE`, `DOCKER_VOLUME_PRUNE`, `DOCKER_VOLUME_DELETE`, `DOCKER_NETWORK_CREATE`, `DOCKER_NETWORK_PRUNE`, `DOCKER_NETWORK_CONNECT`, `DOCKER_NETWORK_DISCONNECT`, `DOCKER_NETWORK_DELETE`, and `SECURITY_VIOLATION`.

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Strict Path Sandboxing:** Both `resolveStackDir()` and `resolveBuildDir()` validate names against strict allowlist regexes and verify `resolvedPath.startsWith(baseDir + path.sep)` before creating, writing, or deleting files—blocking `..`, symlinks, and path-traversal attempts with HTTP `400`.
- **Predefined Network Deletion Lock:** `bridge`, `host`, `none`, `ingress`, and `docker_gwbridge` are locked in both the UI and backend (`assertNotPredefinedNetwork` returns `400`).
- **Atomic File Writes:** All managed `docker-compose.yml`, `.env`, and `Dockerfile` saves write to a random `.tmp` file first and atomically `rename()` into place (`writeFileAtomic`), preventing half-written configs on crash.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **`400 Bad Request`: Invalid slug / stack name / Dockerfile exceeds 128 KiB** | Build slug contains uppercase/spaces/`..`, stack name violates regex, or pasted Dockerfile exceeds `128 KiB` | Use lowercase alphanumeric characters, hyphens, or underscores for slugs (`^[a-z0-9][a-z0-9_-]{1,62}$`) and keep Dockerfiles concise (pull large assets inside `RUN` or mount volumes instead of embedding them inline). |
| **Cannot delete a Docker image, volume, or network (`in use` / `active endpoints`)** | A running or stopped container still references the image, mounts the volume, or is attached to the network | Check the `In Use` / `Attached Containers` badges. Stop and remove the referencing container (or click **`Disconnect`** in the Network `Inspect / Manage` drawer) before removing the resource. |
| **Compose stack `Up` fails with YAML parsing or validation error** | Indentation error, tabs instead of spaces, or invalid Compose v2 key in `docker-compose.yml` | Open **`Edit`** on the stack, inspect the Monaco YAML syntax highlights (2-space indentation), fix the reported line, save, and click **`Up`** again. |
| **Dockerfile build stalls or gets OOM-killed (`exit code 137`)** | Heavy `npm install`, `cargo build`, or `pip` compilation exhausted VPS RAM during `docker build` | Click **`Cancel Build`** to abort cleanly, then verify VPS swap and OOM stabilization in **System Updates → VPS Memory & OOM Stabilization** (`Alt + U`), or use multi-stage slim base images (`alpine`/`slim`) and avoid `--no-cache` unless required. |
| **Private image pull fails (`unauthorized` / `pull access denied`)** | Missing or expired registry credentials in Docker Engine | Open **Docker → Registries**, configure and click **Test Login** for the target registry (e.g., `ghcr.io` or Docker Hub), then retry **`Pull Image`**. |
| **`403 Forbidden` when opening Dockerfile Builder or creating Stacks/Volumes/Networks** | Account is a container-jailed `custom` user without wildcard `allowed_containers: ['*']` | Request unrestricted Docker access from a `superadmin` in **Users & Roles** (`Alt + 8`). |
