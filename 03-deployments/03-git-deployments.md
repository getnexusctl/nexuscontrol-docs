# Git Deployments (GitHub/GitLab CI/CD, Docker/Compose & Webhooks)

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `git-deployments` (Aliases: `git`, `github`)
- **Keyboard Shortcut:** `Alt+G` (or Spotlight `Cmd/Ctrl + K` → *Git Deployments*, *New GitHub App*, or *GitHub Credentials*)
- **Category:** `03-deployments` — Applications & CI/CD

---

## 1. Overview & Access Control

**Git Deployments** is NexusControl's full-featured Git-to-production CI/CD platform. It deploys applications directly from public or private Git repositories (GitHub, GitLab, or custom Git remotes) as well as container registries across **four deployment modes**:

1. **Native Runtime (`native`):** Zero-downtime atomic release symlink swaps (`/opt/NexusControl/apps/git/<slug>/releases/<deploymentId>` → `current`), managed `systemd` units (`nexus-git-<slug>.service`), Node.js/Python/Go/Static auto-detection, built-in zero-dependency SPA/static server (`backend/staticServer.js`), and automatic rollback if post-deploy HTTP health checks fail.
2. **Dockerfile (`dockerfile`):** Clones the Git repository, builds the configured `Dockerfile`, runs an isolated container bound strictly to `127.0.0.1:<assignedPort>:<containerPort>`, health-checks it, and atomically swaps traffic.
3. **Docker Compose (`compose`):** Deploys multi-service stacks from a Git repository using a **non-destructive sibling override** (`docker-compose.nexus.override.yml`) that injects `shared/.env` across all services, passes build args via `${KEY}` interpolation, optionally overrides web service port bindings (`ports: !override`), force-recreates containers on deploy/rollback, and provides per-service status badges and stack log filtering.
4. **Docker Image (`registry`):** Pulls pre-built images directly from Docker Hub, GHCR, or private container registries using encrypted transient `DOCKER_CONFIG` authentication and supports Registry Push Webhooks.

Supporting subsystems include AES-256-GCM encrypted credentials (Ed25519 SSH Deploy Keys, Personal Access Tokens, Container Registries), **Smart Stack Auto-Detection** with an explicit **Review → Import** environment template workflow, collision-proof host port allocation, **1-Click Domain + Let's Encrypt SSL** wiring, live 6-stage **SSE** build consoles, an integrated **Troubleshooting Doctor** (Native + Docker), HMAC-SHA256 / token **Webhooks** with a persistent delivery ledger, and a transparent **Safe App Deletion Pipeline**.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Automated Git & container CI/CD pipelines, encrypted repository/registry auth, push-to-deploy webhooks, 1-click rollbacks, and safe resource teardown |
| **Allowed Roles (RBAC)** | `superadmin`, `operator`, `custom` *(hidden from `viewer`)* |
| **Granular Policy (FGAC)** | `granular_policies.modules.process` (shared router gate on `/api/git`) |
| **Read vs. Write Permissions** | `superadmin`, `operator`, and `custom` users granted `process` can create, edit, deploy, roll back, wire domains/webhooks, and delete Git apps as well as manage Docker registries. Creating (`POST /api/git/credentials`) and deleting (`DELETE /api/git/credentials/:id`) SSH Deploy Keys and Git PATs are **strictly `superadmin`-only**. `viewer` users receive HTTP `403 Forbidden` across `/api/git/*`. Incoming webhook endpoints (`/api/webhooks/git/:appId` and `/api/webhooks/docker/:appId`) are public (bypassing panel JWT and `ALLOWED_IPS`) and authenticated via constant-time HMAC-SHA256 or secret token checks. |
| **License Tier & Behavior** | Ungated across all license tiers and trial states; governed by JWT + RBAC/FGAC (and webhook cryptographic verification). |
| **OS Compatibility** | **Debian/Ubuntu & AlmaLinux/RHEL:** Uses native `git`, `ssh-keygen`, `systemd` (`systemctl`, `journalctl`), `nginx`, `certbot`, and (for Docker/Compose/Registry modes) Docker Engine + Compose v2. Built-in `NODE_ENV` build-env hygiene strips inherited `NODE_ENV=production` during `install_cmd`/`build_cmd` so `devDependencies` (like Vite/TypeScript) install cleanly on all hosts. |

---

## 2. Interface Layout (Section-by-Section)

### 2.1 Top Header Banner & Quick Controls
- **Identity & Status:** `GitBranch` icon badge, **`Git Deployments`** heading, emerald **`Atomic Symlink + Auto-Rollback`** pill badge, and concise description.
- **Action Buttons:**
  - **`Refresh`** — Reloads `GET /api/git/apps` (and per-service Compose statuses).
  - **`GitHub Settings & Guide`** — Opens `GitHubSettingsModal` (SSH Deploy Keys, PATs, Docker Registries, and built-in Setup & Troubleshooting Guide).
  - **`New GitHub App`** — Launches the 3-step `NewGitAppModal` deployment wizard.

### 2.2 Applications Grid & Empty State
- **Empty State:** Displays *"No GitHub Apps Configured Yet"* with **`Read Setup Guide`** and **`Create First App`** buttons.
- **Application Cards (`1` column mobile, `2` columns `lg+`):** Each card displays:
  - **Header Badges:** App name, deployment status pill (`live` emerald, `building` sky, `failed` rose, `rolled_back` amber, `created` zinc), deploy mode badge (`Native`, `Dockerfile`, `Docker Image`, or `Docker Compose`), runtime pill (for native apps, e.g., `NODE`, `PYTHON`, `GO`, `STATIC`), and right-aligned assigned host port badge (`:<assigned_port>`).
  - **Source & Domain Row:** Repository URL + branch badge (or `image_ref` pill for `registry` mode), plus clickable `https://<domain>` badge when a custom domain is bound.
  - **Per-Service Compose Pills (Compose apps only):** Live per-service badges (`<service>: healthy | running | starting | exited`) fetched from `GET /api/git/apps/:id/compose/services`.
  - **Latest Deployment Box:** Short commit SHA (`7` chars), commit message, and inline rose Troubleshooting Doctor code badge (e.g., `OOM_KILLED`, `MISSING_DEPENDENCY`) if the last run failed.
  - **Quick Action Bar:** **`Deploy Now`**, **`Logs`** (opens Console tab), **`Rollback`** (opens History tab), **`Webhooks`** (with emerald live dot when `auto_deploy` is active), **`Env / Settings`** (opens wizard in edit mode on Step 2), and right-aligned **Delete** trash icon (`DeleteGitAppModal`).

### 2.3 GitHub Authentication & Deployment Guide (`GitHubSettingsModal`)
Four horizontally scrollable tabs inside a mobile-safe (`min-w-0 max-w-full`) modal:
1. **`SSH Deploy Keys (<N>)`:**
   - Form with **Deploy Key Label**, **Provider** (`GitHub`, `GitLab`, `Custom`), and **`Generate Ed25519 Deploy Key`** (`superadmin` only).
   - Saved key cards show name, provider pill, `SHA256:...` fingerprint, **`Copy Public Key`** button, **Delete** button, and a mobile-safe wrapped `<pre>` (`break-all whitespace-pre-wrap overflow-x-auto`) displaying the `ssh-ed25519 ...` public key so long keys never cause horizontal page scroll on `375px` screens.
2. **`Personal Access Tokens (<N>)`:**
   - Form with **Token Name**, **Provider**, optional **Username** (defaults to `x-access-token`), password-masked token input (`github_pat_...` / `ghp_...`), and **`Save Encrypted PAT`** (`superadmin` only).
   - Saved tokens show only a masked preview (`masked_token`) and delete control.
3. **`Docker Registries (<N>)`:**
   - **Host Docker Engine Status** banner showing daemon version and Compose v2 availability (`GET /api/git/docker/status`).
   - Form with quick presets (`Docker Hub` → `docker.io`, `GHCR` → `ghcr.io`, `Custom`), **Registry Label**, **Registry URL**, **Username**, **Password / PAT**, **`Test Connection`** (`POST /api/git/registries/test`), and **`Save Encrypted Registry`**.
4. **`Setup & Troubleshooting Guide`:** Built-in reference covering Ed25519 deploy keys, Fine-Grained PAT scopes, `staticServer.js` vs. backend `$PORT` start commands, Smart Scan Review → Import env detection, and Compose/Docker tips.

### 2.4 Live Deployment Console, History & Stack Logs (`DeploymentConsoleModal`)
Up to three tabs inside a fixed-height (`85vh`) modal with a header **`Deploy Now`** button:
1. **`Live Deployment Console`:**
   - **6-Stage Progress Stepper:** `Pre-Flight` → `Clone` (or `Pull`) → `Install` → `Build` → `Health Check` → `Live`, color-coded by pending, active spinner, emerald done, or rose failed.
   - **Controls:** Deployment ID prefix, **`Auto-Scroll`** checkbox (scrolls internal viewport cleanly via `scrollTop = scrollHeight` without outer page bounce), **`Copy Logs`** button, and (for `registry` mode) a copyable **Registry Webhook** quick-reference bar.
   - **Monospace Log Viewport:** Batched via `requestAnimationFrame` from SSE (`EventSource`) with automatic syntax coloring for errors (rose), success/LIVE lines (emerald), and auto-rollback/Doctor notices (amber).
   - **Troubleshooting Doctor Card:** Renders automatically on `failed` or `rolled_back` runs with diagnostic code badge, `AUTO-ROLLED BACK` badge (when previous live release was restored), plain-English root cause, numbered remediation suggestions, and 1-click actions (**`Open Env Settings`**, **`Open GitHub Auth Guide`**, **`Retry Deploy`**).
2. **`History & 1-Click Rollback (<N>)`:** Lists historical runs with short SHA, status pill, `ACTIVE` badge, trigger (`manual`, `webhook`, `rollback`), commit message, timestamp, duration (`s`), **`View Logs`**, and **`Rollback`** button for any prior `live` release still on disk.
3. **`Stack Logs` (Docker Compose apps only):** Service filter dropdown (`All Services` or individual Compose services with health state), **`Refresh`**, and monospace container log output (`GET /api/git/apps/:id/compose/logs`).

### 2.5 Webhooks & Auto-Deploy Modal (`WebhookModal`)
- **Master Toggle:** **`Auto-Deploy on GitHub Push`** switch (`PATCH /api/git/apps/:id` with `{ auto_deploy }`).
- **Configuration Card:** Copyable **Payload URL** (`/api/webhooks/git/<appId>` or `/api/webhooks/docker/<appId>?token=<secret>`), `application/json` content type indicator, encryption status (`Configured (AES-256-GCM encrypted)`), **`Generate Secret` / `Rotate Secret`** button, and a one-time emerald callout displaying the newly generated 64-char hex secret once.
- **Collapsible `3-Step GitHub Webhook Setup Guide`.**
- **`Recent Webhook Deliveries (<N>)` Ledger:** Table of the last `20` deliveries showing `Event` (`push`, `ping`, `docker_push`), `Branch / SHA` + reason, color-coded `Status` (`accepted`, `ping`, `ignored`, `rejected`) + HTTP status code, timestamp, and a **`Console`** deep-link button when a deployment was triggered.

### 2.6 Safe App Deletion Modal (`DeleteGitAppModal`)
Fetches a live pre-deletion inventory (`GET /api/git/apps/:id/delete-preview`) on open and splits destruction into three transparent blocks:
1. **`What will be deleted` Inventory Panel:**
   - **Always removed:** App record & history (`<slug>`), reserved host port (`:<port>`), environment variable count (`shared/.env`), file-mount records, scheduled backup job count, active deployments to cancel, and app/build containers (or `systemd` service `nexus-git-<slug>.service`).
   - **Selected optional cleanup (`X of 5 enabled`):** Live preview of exact Docker volumes, app networks, filesystem/Nginx/unit config paths, and local/S3 backup archives matched by the checkboxes below.
2. **5 Granular Cleanup Checkboxes:**
   - ☑ **Permanently delete all volumes associated with this resource** *(default: ON)*
   - ☑ **Permanently delete all non-predefined networks associated with this resource** *(default: ON; predefined/shared networks protected)*
   - ☑ **Permanently delete all configuration files from the server** *(default: ON; deletes `/opt/NexusControl/apps/git/<slug>`, preview folders, systemd unit, and Nginx vHost)*
   - ☐ **Run Docker Cleanup (remove unused images and builder cache)** *(default: OFF)*
   - ☐ **Permanently delete all database and storage backups of this resource, on the server and on S3** *(default: OFF; highlighted rose when enabled)*
3. **Exact Application Name Confirmation Gate:** Input requiring the operator to type the exact case-sensitive application name before **`Permanently Delete Application`** unlocks (enforced on both client and server).

---

## 3. Functions, Controls & Tools Reference

### 3.1 Create / Edit Application Wizard (`NewGitAppModal`)
| Step | Field / Control | Behavior & Validation Rules |
| --- | --- | --- |
| **Step 1: Repo & Auth** | **Deploy Mode** | `Native Runtime`, `Dockerfile`, `Docker Compose`, or `Docker Image` (`registry`) |
| **Step 1** | **App Name** & **Slug** | Slug auto-derived from name; validated strictly against `^[a-z0-9][a-z0-9-]{1,48}$` |
| **Step 1** | **Repository URL** & **Credential** *(non-registry)* | Supports `https://`, `ssh://`, `git@host:org/repo.git`, or local `file:///`; rejects leading `-` and shell metacharacters. Attach saved SSH Deploy Key or PAT, or click **Manage Credentials** |
| **Step 1** | **`Test Connection`** | Runs `POST /api/git/test-connection` (`git ls-remote --symref`), populates live branch dropdown and default branch |
| **Step 1** | **Branch** & **Root Directory** | Validated branch (`^[a-zA-Z0-9._/-]{1,120}$`, no `..` / `.lock`); relative monorepo subfolder (`root_dir`, defaults to `.`, traversal blocked) |
| **Step 1** | **Image Reference** & **Registry Credential** *(registry mode)* | Docker image tag (e.g., `ghcr.io/org/app:latest`) + optional encrypted Docker registry |
| **Step 2: Stack & Env** | **`Auto-Detect Stack`** | Shallow-clones repo (`POST /api/git/inspect-repo`), detects Node/Vite/Next/Python/Go/Static/Dockerfile/Compose, smart-ranks web-facing Compose services (`frontend`/`web`/`app`/`api` before `postgres`/`redis`), and scans env templates up to `64 KiB` per file |
| **Step 2** | **Smart Scan Review → Import** | Never auto-dumps template vars into production; displays detected sources (`.env.example`, `.env.sample`, `.env.template`, `.env.dist`, `.env.local.example`, depth-1 monorepo templates, Compose interpolations, Dockerfile `ENV`/`ARG`) in a review modal with per-row checkboxes and 1-click Web Crypto `32-byte` secret generation before explicit **Import** |
| **Step 2** | **Runtime / Build / Start Commands** *(native)* | `runtime`, `install_cmd` (default `npm ci`), `build_cmd`, `start_cmd` (defaults to `node /opt/NexusControl/backend/staticServer.js` for Vite/SPAs; auto-overwritten for backend servers) |
| **Step 2** | **Dockerfile / Compose / Container Options** *(Docker modes)* | `dockerfile_path`, `compose_file`, `compose_service`, **`Override web service ports` (`compose_override_ports`, default ON)**, `container_port`, persistent `volumes` (`host:container`), and `health_path` (default `/`) |
| **Step 2** | **Environment Variables (`shared/.env`)** | Key/value editor (`PORT` and `HOST` managed automatically by NexusControl) |
| **Step 3: Port & Deploy** | **Assigned Host Port** | Auto-allocated from `8080–9999` via `portInspector`; live `300ms`-debounced collision check against OS sockets, Nginx vHosts, Docker containers, App Hub, and other Git apps (excludes the app's own running service/vHost/Compose project during edits) |
| **Step 3** | **Keep Releases** | Release retention count for native/Compose rollbacks (default `5`) |
| **Step 3** | **Custom Domain + Auto-SSL** | Optional domain wired via `POST /api/git/apps/:id/domain` (`127.0.0.1:<assigned_port>` Nginx proxy with WebSocket/SSE) + optional Let's Encrypt Certbot job (`email` required when SSL checked) |
| **Step 3** | **Auto-Deploy Toggle** & **Submit** | Enables push-to-deploy; buttons: **`Save Only`** / **`Save & Deploy Now`** (or **`Save Changes`** when editing) |

### 3.2 Core Workspace & Webhook Controls
| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| `Generate Ed25519 Deploy Key` / `Save Encrypted PAT` | `GitHubSettingsModal` | Generates Ed25519 keypair via `ssh-keygen` or encrypts PAT (AES-256-GCM) in `git_credentials` | `superadmin` only | Audit: `GIT_CREDENTIAL_CREATE` |
| Delete Credential (`Trash2`) | `GitHubSettingsModal` | Deletes saved SSH key or PAT (`DELETE /api/git/credentials/:id`) | `superadmin` only | Audit: `GIT_CREDENTIAL_DELETE` |
| `Test Connection` / `Save Encrypted Registry` | `GitHubSettingsModal` → Docker Registries | Tests login via transient `DOCKER_CONFIG` or saves encrypted registry in `docker_registries` | `superadmin`, `operator`, `custom` (`process`) | Audit: `DOCKER_REGISTRY_CREATED` / `DELETED` |
| `Deploy Now` | App Card / Console Header | Enqueues 6-stage deployment (`POST /api/git/apps/:id/deploy`, HTTP `202`) and opens live SSE console | `superadmin`, `operator`, `custom` (`process`) | Audit: `GIT_DEPLOY_SUCCESS` / `FAILED` / `AUTO_ROLLBACK` |
| `Rollback` | Console → History Tab | Atomically restores a previous live release (`POST /api/git/apps/:id/rollback`) | `superadmin`, `operator`, `custom` (`process`) | Audit: `GIT_APP_ROLLBACK` |
| `Generate Secret` / `Rotate Secret` | `WebhookModal` | Creates 32-byte hex secret, encrypts with AES-256-GCM, returns plaintext once | `superadmin`, `operator`, `custom` (`process`) | Audit: `GIT_WEBHOOK_SECRET_ROTATE` |
| `Auto-Deploy on GitHub Push` switch | `WebhookModal` | Toggles `auto_deploy` (`PATCH /api/git/apps/:id`) | `superadmin`, `operator`, `custom` (`process`) | Audit: `GIT_APP_UPDATE` |
| `Permanently Delete Application` | `DeleteGitAppModal` | Runs Safe App Deletion Pipeline with 5 granular checkboxes + exact name verification | `superadmin`, `operator`, `custom` (`process`) | Exact app name match; Audit: `GIT_APP_DELETE` |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Generate an Ed25519 SSH Deploy Key for a Private GitHub Repo
1. Open **Git Deployments** (`Alt+G`) and click **`GitHub Settings & Guide`**.
2. On the **`SSH Deploy Keys`** tab, enter a descriptive label (e.g., `prod-web-deploy`), select **GitHub**, and click **`Generate Ed25519 Deploy Key`** *(requires `superadmin`)*.
3. Click **`Copy Public Key`** on the newly generated key card (its `SHA256:...` fingerprint is shown alongside).
4. In GitHub, open **Repository → Settings → Deploy keys → Add deploy key**, paste the `ssh-ed25519 ...` public key, leave **Allow write access** unchecked (read-only is sufficient), and save.

### Workflow 2: Create a Git Deployment & Run a Live 6-Stage Deploy
1. Click **`New GitHub App`** on the Git Deployments header.
2. **Step 1 (`Repo & Auth`):** Choose a **Deploy Mode** (e.g., `Native Runtime` or `Docker Compose`), enter the **App Name** (slug auto-fills), paste the SSH or HTTPS repo URL (e.g., `git@github.com:org/my-app.git`), attach your saved SSH Deploy Key or PAT, and click **`Test Connection`** to verify access and load branches. Select your target branch and click **Next**.
3. **Step 2 (`Stack & Env`):** Click **`Auto-Detect Stack`** to inspect the repository. If template environment variables are detected, click **Review & Import**, select the needed variables, optionally use 1-click secret generation, and confirm **Import**. Verify your build/start commands (leave `node /opt/NexusControl/backend/staticServer.js` for Vite/static SPAs; use your server command binding `$PORT` for APIs/SSR) and click **Next**.
4. **Step 3 (`Port & Deploy`):** Confirm the collision-free **Assigned Host Port**, optionally enter a **Custom Domain** (e.g., `app.example.com`) and enable **Auto-SSL**, and click **`Save & Deploy Now`**.
5. Watch the 6-stage SSE stepper (`Pre-Flight → Clone → Install → Build → Health Check → Live`). If any stage fails, review the **Troubleshooting Doctor** diagnosis card and click **`Open Env Settings`** or **`Retry Deploy`**.

### Workflow 3: Configure Zero-Touch Push-to-Deploy via GitHub Webhooks
1. On your deployed app card, click **`Webhooks`**.
2. Toggle **`Auto-Deploy on GitHub Push`** to **On**.
3. Click **`Generate Secret`** and immediately click **`Copy Secret`** from the emerald one-time callout.
4. Click **`Copy`** next to the **Payload URL** (`https://panel.example.com/api/webhooks/git/<appId>`).
5. In GitHub, go to **Repo → Settings → Webhooks → Add webhook**, paste the **Payload URL**, select `application/json`, paste the **Secret**, select **Just the push event**, check **Active**, and save.
6. Click **`Refresh`** in the **Recent Webhook Deliveries** ledger inside NexusControl and confirm a `ping` delivery with status **`ping (200)`**. Subsequent pushes to the configured branch will appear as **`accepted (202)`** with a **`Console`** shortcut to watch the live build.

### Workflow 4: Safely Tear Down an Application (`DeleteGitAppModal`)
1. Click the red **Trash** icon on the app card to open **`Delete "<App Name>"`**.
2. Wait for **`Inspecting live resources...`** to finish and review both the **Always removed** list (containers/systemd service, `shared/.env`, reserved port, backup schedules, active deployments) and the **Selected optional cleanup** preview.
3. Adjust the 5 cleanup checkboxes as needed (keep **Backups** unchecked if you want to retain local/S3 archives, and leave **Docker Cleanup** unchecked if you want to keep shared build cache).
4. Type the **exact application name** into the confirmation box and click **`Permanently Delete Application`**.
5. Verify the summary toast listing freed containers, volumes, networks, config paths, and freed port.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST, SSE & Public Webhook Endpoints
Authenticated routes are mounted at `/api/git` behind `authMiddleware` + `requireRole(['superadmin', 'operator'], 'process')`. Public webhook receivers are mounted **before** `ipWhitelistMiddleware` and JWT auth.

| Method / Protocol | Endpoint | Auth / Middleware | Purpose |
| --- | --- | --- | --- |
| `GET` / `POST` / `DELETE` | `/api/git/credentials`, `/api/git/credentials/:id` | `GET`: `superadmin`/`operator`; `POST`/`DELETE`: **`superadmin` only** | List sanitized credentials, generate Ed25519 SSH keys / encrypt PATs, delete credentials |
| `POST` | `/api/git/test-connection`, `/api/git/inspect-repo` | `superadmin` / `operator` / `custom` (`process`) | Live `git ls-remote --symref` branch enumeration & shallow-clone stack + env-template detection |
| `GET` | `/api/git/ports/available`, `/api/git/ports/check/:port` | `superadmin` / `operator` / `custom` (`process`) | Collision-proof port allocation (`8080–9999`) & live availability check with self-exclusion |
| `GET` / `POST` | `/api/git/apps` | `superadmin` / `operator` / `custom` (`process`) | List all Git/Docker apps; create new app (`409 Conflict` if port occupied) |
| `GET` / `PATCH` / `PUT` | `/api/git/apps/:id` | `superadmin` / `operator` / `custom` (`process`) | Fetch app + env vars + history; update commands, branch, port, Compose toggles, or env vars |
| `GET` / `DELETE` | `/api/git/apps/:id/delete-preview`, `/api/git/apps/:id` | `superadmin` / `operator` / `custom` (`process`) | Live pre-deletion inventory & granular Safe App Deletion Pipeline |
| `POST` | `/api/git/apps/:id/deploy`, `/stop`, `/restart`, `/rollback` | `superadmin` / `operator` / `custom` (`process`) | Trigger async deployment (`202` + `deploymentId`), stop/restart service/container, 1-click rollback |
| `GET` (SSE) | `/api/git/deployments/:id/stream?token=<jwt>` | `authMiddleware` + `requireRole` (`?token=` supported for `EventSource`) | Replays persisted log file, streams live 6-stage JSON events + `15s` `: keepalive`, terminates with `data: [DONE]` |
| `GET` | `/api/git/deployments/:id/logs` | `superadmin` / `operator` / `custom` (`process`) | Fetches persisted log tail (`?lines=400`) and parsed Troubleshooting Doctor JSON |
| `GET` / `POST` | `/api/git/apps/:id/webhook`, `/webhook/secret` | `superadmin` / `operator` / `custom` (`process`) | Webhook metadata + last `20` deliveries; generate/rotate 32-byte hex HMAC secret |
| `POST` | `/api/git/apps/:id/domain` | `superadmin` / `operator` / `custom` (`process`) | 1-click Nginx reverse proxy vHost (`127.0.0.1:<assigned_port>`) + optional Let's Encrypt SSL job |
| `GET` / `POST` / `DELETE` | `/api/git/docker/status`, `/api/git/registries`, `/registries/test`, `/registries/:id` | `superadmin` / `operator` / `custom` (`process`) | Inspect Docker/Compose daemon; CRUD & transient-auth test for container registries |
| `GET` | `/api/git/apps/:id/compose/services`, `/compose/logs` | `superadmin` / `operator` / `custom` (`process`) | Per-service Compose health status and service/stack log inspection |
| `POST` (Public) | `/api/webhooks/git/:appId` | Rate limit (`60/15m`), `1 MB` raw body, `X-Hub-Signature-256` HMAC-SHA256 (`timingSafeEqual`) | Public GitHub push/ping webhook receiver; logs to `git_webhook_deliveries` |
| `POST` (Public) | `/api/webhooks/docker/:appId` | Rate limit (`60/15m`), `1 MB` raw body, `X-Nexus-Webhook-Token` or `?token=` (`timingSafeEqual`) | Public Docker Hub / GHCR image push webhook receiver for `registry` apps |

### 5.2 SQLite Schema, Filesystem Layout & Audit Events
- **SQLite Tables (`/opt/NexusControl/backend/metrics.db`):**
  - `git_credentials`: `id`, `name`, `provider`, `auth_type` (`pat` | `ssh_key`), `username`, `secret_enc` (AES-256-GCM), `public_key`, `fingerprint`, `created_at`.
  - `git_apps`: `id`, `slug` (`UNIQUE`), `name`, `repo_url`, `branch`, `credential_id`, `runtime`, `root_dir`, `install_cmd`, `build_cmd`, `start_cmd`, `assigned_port` (`UNIQUE`), `health_path`, `domain`, `auto_deploy`, `webhook_secret_enc`, `keep_releases`, `active_release_id`, `status`, `deploy_mode`, `dockerfile_path`, `compose_file`, `compose_service`, `image_ref`, `registry_id`, `container_port`, `volumes_json`, `compose_override_ports`, `created_at`, `updated_at`.
  - `git_deployments`: `id`, `app_id`, `commit_sha`, `commit_msg`, `commit_author`, `branch`, `trigger`, `status`, `release_path`, `started_at`, `finished_at`, `duration_ms`, `failed_stage`, `diagnosis_json`, `log_path`.
  - `git_webhook_deliveries`: `id`, `app_id`, `delivery_id`, `event`, `branch`, `commit_sha`, `status`, `http_status`, `reason`, `deployment_id`, `received_at`.
  - `docker_registries`: `id`, `name`, `registry_url`, `username`, `secret_enc`, `is_default`, `created_at`, `updated_at`.
- **Filesystem Paths & Permissions:**
  - Base App Directory (`GIT_APPS_BASE_DIR`): `/opt/NexusControl/apps/git/<slug>/`
    - `releases/<deploymentId>/` — Immutable release snapshots (with sibling `docker-compose.nexus.override.yml` for Compose apps).
    - `current` — Atomic symlink pointing to the active release.
    - `shared/.env` — Runtime environment variables (`0600`).
    - `logs/<deploymentId>.log` — Persisted deployment logs replayed by SSE.
  - Native Systemd Unit: `/etc/systemd/system/nexus-git-<slug>.service`.
  - Transient SSH Key Injection (never stored permanently on disk or inside `.git/config`): Written at command execution time into an `os.tmpdir()` `0700` directory (`nx-gitssh-*`) as `0600` `deploy_key`, executed via `GIT_SSH_COMMAND='ssh -i "<keyFile>" -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o BatchMode=yes'`, and deleted in `finally`. PATs are injected transiently via `-c http.extraHeader=Authorization: Basic <base64>` and scrubbed from all error output.
  - SSE Leak Prevention: `streamDeploymentLogs()` registers a `15s` keepalive timer (`keepAlive.unref?.()`) and binds `cleanup()` to `req.on('close')` to detach `deploymentBus` listeners and clear timers cleanly.
- **Audit Log Events (`auditLogger.logEvent`):**
  - Credentials & Registries: `GIT_CREDENTIAL_CREATE`, `GIT_CREDENTIAL_DELETE`, `GIT_REPO_TEST`, `GIT_REPO_INSPECT`, `DOCKER_REGISTRY_CREATED`, `DOCKER_REGISTRY_DELETED`.
  - App Lifecycle & Deployments: `GIT_APP_CREATE`, `GIT_APP_UPDATE`, `GIT_APP_STOP`, `GIT_APP_RESTART`, `GIT_APP_ROLLBACK`, `GIT_APP_DOMAIN_BIND`, `GIT_APP_DELETE`, `GIT_DEPLOY_SUCCESS`, `GIT_DEPLOY_FAILED`, `GIT_DEPLOY_AUTO_ROLLBACK`.
  - Webhooks & Security: `GIT_WEBHOOK_SECRET_ROTATE`, `GIT_WEBHOOK_DEPLOY`, `DOCKER_WEBHOOK_TRIGGERED`, `DOCKER_WEBHOOK_REJECTED`, `SECURITY_VIOLATION` (invalid GitHub HMAC signature).

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Strict Filesystem Sandboxing (`isSafeAppPath`):** Safe App Deletion validates `<slug>` against `^[a-z0-9][a-z0-9-]{1,48}$` and verifies via `path.resolve` + prefix checks that deleted directories stay strictly inside `/opt/NexusControl/apps/git/<slug>` (or validated `<slug>-pr-*` / `<slug>-preview-*` siblings). Deletion of `/`, `/opt/NexusControl`, `/etc`, or external paths is structurally impossible.
- **Predefined Docker Network Protection:** Safe App Deletion never removes Docker predefined/shared networks (`bridge`, `host`, `none`, `ingress`, `docker_gwbridge`) or networks not owned by the app's slug/Compose project.
- **Atomic Nginx vHost Teardown:** Removing a bound domain's vHost runs `vhostEngine.deleteVHost()`, which validates with `nginx -t` and restores the backup config if validation fails.
- **Active Deployment Cancellation:** Deleting an app immediately cancels any in-flight deployment process before cleaning up containers, services, and directories.
- **Zero-Leak Credential Handling & Smart Scan Safety:** PATs, SSH private keys, registry passwords, and webhook secrets are encrypted at rest via AES-256-GCM, never written to `.git/config` or `/root/.docker/config.json`, and scrubbed from error strings. Smart Scan strictly reads only template files (`.env.example`, `.env.sample`, `.env.template`, `.env.dist`, `.env.local.example`, capped at `64 KiB`) and never reads live `.env` / `.env.local` / `.env.production` files.
- **Non-Destructive Compose Overrides:** Never mutates the repository's committed `docker-compose.yml`; writes a sibling `docker-compose.nexus.override.yml` using key-only `build.args` (`${KEY}`) resolved at runtime via `--env-file shared/.env` so plaintext secrets are never written into override YAML.

### 6.2 Common Issues & Resolutions
| Symptom / Doctor Code | Likely Cause | Resolution |
| --- | --- | --- |
| `GIT_AUTH_FAILED` (`Permission denied (publickey)` / `Host key verification failed` / `401`/`403`) | Missing/revoked SSH Deploy Key on GitHub, SSH key attached to an HTTPS URL (or vice versa), or under-scoped PAT | For `git@github.com:...` URLs, attach an Ed25519 SSH Deploy Key added under GitHub **Repo → Settings → Deploy keys**. For `https://` URLs, attach a Fine-Grained PAT with **Contents: Read-only** scope. Re-test with **`Test Connection`**. |
| `OOM_KILLED` / `CONTAINER_OOM_KILLED` (Exit Code `137`) | Build (`vite build` / `next build` / `docker build`) or container exceeded VPS RAM + swap | Add `NODE_OPTIONS=--max-old-space-size=1024` in **Env / Settings**, and apply the 4 GB swapfile + `earlyoom` via **System Updates & VPS Stabilization** (`Alt+U`). |
| `MISSING_DEPENDENCY` (Exit Code `127` / `Cannot find module`) | Build tool (`vite`, `tsc`) missing because `NODE_ENV=production` was manually added to `shared/.env`, or wrong `start_cmd` entrypoint | Remove `NODE_ENV=production` from `shared/.env` (NexusControl injects it at runtime while preserving `devDependencies` at build time). For Vite/React/Vue static builds, keep `start_cmd` as `node /opt/NexusControl/backend/staticServer.js`. |
| `PORT_BIND_MISMATCH` / `CONTAINER_PORT_MISMATCH` | App listens on a hardcoded port (e.g., `3000`) instead of `$PORT`, or inside Docker bound to `127.0.0.1` instead of `0.0.0.0` | Native apps must bind `process.env.PORT` (`$PORT`). Docker/Compose apps must bind `0.0.0.0` inside the container and match `container_port` to the app's exposed port. |
| `DOCKER_DAEMON_DOWN` / `IMAGE_PULL_AUTH_FAILED` | Host Docker service is stopped or private image lacks registry credentials | Verify Docker status in **GitHub Settings → Docker Registries** (or **Docker Dashboard**, `Alt+4`), and attach a tested registry credential (`read:packages` for GHCR). |
| Webhook delivery shows `rejected (401)` (`Invalid X-Hub-Signature-256 signature` or `Invalid webhook token`) | Secret in GitHub/Registry does not match the rotated secret in NexusControl, or Content Type was not set to `application/json` | Click **`Rotate Secret`** in **`Webhooks`**, copy the new 64-char secret once, update the GitHub webhook secret (and ensure `application/json` content type), or update `?token=<secret>` for Registry webhooks. |
| Webhook delivery shows `ignored (202)` | `Auto-Deploy` toggle is Off, commit was pushed to a different branch/tag, or a deployment is already in progress (`409` deduplicated cleanly) | Enable **`Auto-Deploy on GitHub Push`** in `WebhookModal` and verify the pushed branch/tag matches the app's configured branch or image tag. |
