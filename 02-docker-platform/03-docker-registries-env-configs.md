# Docker Dashboard — Registries, Environment Profiles & Configurations

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `docker` (Sub-tabs: `registries`, `environments`, `configs`)
- **Keyboard Shortcut:** `Alt + 4` / `Ctrl + 4`, or **Spotlight (`Cmd/Ctrl + K`)**: *"Docker → Registries"*, *"Docker → Environments (Env Profiles)"*, *"Docker → Configs (Templates)"*
- **Category:** `02-docker-platform`

---

## 1. Overview & Access Control

This guide covers the three centralized secret-management and blueprint modules inside the **Docker Dashboard**: **Container Registries**, **Reusable Environment Profiles**, and **Reusable Configurations**. Together, they eliminate plaintext credentials on disk, allow sharing encrypted variable sets across containers/stacks/managed builds, and store reusable YAML/Dockerfile/env templates with theme-synced Monaco syntax highlighting.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Encrypted private Docker registry authentication (`--password-stdin`), reusable AES-256-GCM encrypted environment variable profiles, and a library of reusable Compose/Env/Dockerfile/Snippet templates |
| **Allowed Roles (RBAC)** | **`superadmin`**, **`operator`**, and **`custom`** (with `granular_policies.modules.docker === true`). **`viewer`** is blocked (`403 Forbidden`) at the `/api/docker` router mount. |
| **Granular Policy (FGAC) Enforcement** | • **Container-jailed `custom` users** (where `allowed_containers` does not include `'*'`):<br>  — May list masked metadata (`GET /api/docker/registries`, `GET /api/docker/environments`, `GET /api/docker/configs`, `GET /api/docker/configs/:id`).<br>  — **Blocked (`403 Forbidden` + `SECURITY_VIOLATION`)** by `requireUnrestrictedDocker` from reading decrypted profile secrets (`GET /api/docker/environments/:id`), testing registry logins (`POST /api/docker/registries/:id/test`), or creating/updating/deleting any registry, environment profile, or configuration template. |
| **License Tier & Behavior** | Available across Trial, Pro, Agency, and Enterprise tiers, governed strictly by JWT auth and RBAC/FGAC. |
| **OS Compatibility** | Identical across Debian/Ubuntu and AlmaLinux/RHEL hosts; uses native Node.js 22 `node:crypto` (AES-256-GCM) and `node:sqlite` (`metrics.db`). |

---

## 2. Interface Layout (Section-by-Section)

### 2.1 Registries Tab (`DockerRegistriesTab.jsx`)
- **Header Toolbar:** Title **`Container Registries`** with AES-256-GCM & stdin-only security note, **`Refresh`**, and **`Add Registry`** button.
- **2-Column Registry Card Grid (`grid-cols-1 lg:grid-cols-2`):**
  - Displays each saved registry's display name, optional amber **`Default`** star badge (`is_default`), monospace metadata (`<server_url> • User: <username> • Secret: ••••••••`), and inline authentication test result banner (emerald checkmark on success, rose error banner on failure).
  - **Card Action Bar:** **`Test Login`** (`ShieldCheck` icon / spinner while testing), **`Edit`**, and **Delete (`Trash2`)**.
- **Add / Edit Private Registry Modal (`max-w-lg`):**
  - **5 Quick-Fill Provider Presets:** **`Docker Hub`** (`docker.io`), **`GHCR`** (`ghcr.io`), **`GitLab`** (`registry.gitlab.com`), **`AWS ECR`** (`<account-id>.dkr.ecr.<region>.amazonaws.com`), and **`Custom`**.
  - Form inputs: **`Display Name *`**, **`Server URL *`**, **`Username *`**, **`Password / PAT *`** (masked `<input type="password">`; optional when editing—leave blank to preserve the existing encrypted secret), and **`Set as default Docker registry`** checkbox.

### 2.2 Environment Profiles Tab (`DockerEnvironmentsTab.jsx`)
- **Header Toolbar:** Title **`Reusable Environment Profiles`**, **`Refresh`**, and **`New Profile`** button.
- **2-Column Profile Card Grid (`grid-cols-1 lg:grid-cols-2`):**
  - Each card shows profile name, emerald variable count pill (`N vars`), description, and up to 6 key name chips (keys marked as secret display an amber padlock icon; values are never shown on cards; `+N more` indicator when > 6 vars).
  - **Card Action Bar:** **`Edit Variables`** (fetches decrypted variables for authorized users) and **Delete (`Trash2`)**.
- **New / Edit Environment Profile Modal (`max-w-2xl`):**
  - **`Profile Name *`** (unique, max 80 chars) and **`Description`**.
  - **Variables Header:** **`Reveal Secrets` / `Mask Secrets`** toggle and **`Add Row`** button.
  - **Key-Value Repeater:** Monospace `KEY` input, `value` input (renders as `type="password"` when `Secret` is checked and `Reveal Secrets` is off), **`Secret`** checkbox, and row delete button.
- **Cross-Module Selectors:** Saved profiles appear automatically inside **`Import Env Profile...`** in **Run Container**, **Stacks Editor (`.env` tab)**, and the **`Environment Profile (Encrypted Secrets)`** selector in **Dockerfile Builder**.

### 2.3 Configurations Tab (`DockerConfigsTab.jsx`)
- **Filter & Action Toolbar:**
  - Kind filter pills (`overflow-x-auto` on mobile): **`All Kinds`**, **`Compose`**, **`Env`**, **`Dockerfile`**, **`Snippet`**.
  - **`Refresh`** and **`New Config`** button.
- **2-Column Template Card Grid (`grid-cols-1 lg:grid-cols-2`):**
  - Displays template name, uppercase kind badge (`Compose`, `Env`, `Dockerfile`, `Snippet`), and description.
  - **Card Action Bar (`flex-wrap`):** **`Deploy as Stack`** (emerald button shown on `compose` templates—jumps directly to **Docker → Stacks** and opens the Create Stack modal pre-filled with the YAML), **`Edit`**, **`Copy`** (copies raw content to clipboard with `1.8s` checkmark), and **Delete (`Trash2`)**.
- **New / Edit Configuration Modal (`max-w-4xl`):**
  - 3-column metadata row (`1 col` mobile → `3 cols` `sm+`): **`Name *`** (unique, max 100 chars), **`Kind`** (`Compose (YAML)`, `Environment (.env)`, `Dockerfile`, `Snippet`), and **`Description`**.
  - **Monaco Code Editor (`DockerCodeEditor.jsx`, `380px` height):** Automatically maps `compose → yaml`, `env → ini`, `dockerfile → dockerfile`, and `snippet → plaintext`, synced to `nexus-dark` / `light`.

---

## 3. Functions, Controls & Tools Reference

### 3.1 Form Validation & Masking Rules (`backend/dockerManager.js`)

| Module | Field | Validation / Masking Rule |
| --- | --- | --- |
| **Registries** | `name` | Required, max `80` chars |
| **Registries** | `server_url` | Strips `http(s)://` and trailing `/`; validated against `/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,254}$/` (no `..`) |
| **Registries** | `username` / `password` | Username required (max `128` chars); password/PAT required on create, optional on edit; stored encrypted as `enc:v1:...`; `GET /api/docker/registries` returns `hasPassword: true` and **never** plaintext or ciphertext |
| **Registries** | `is_default` | Setting `is_default: true` automatically clears `is_default = 0` on all other rows in `docker_registries` |
| **Env Profiles** | `name` | Required, unique, max `80` chars |
| **Env Profiles** | `vars[]` | Each `key` must match `/^[A-Za-z_][A-Za-z0-9_]*$/`; duplicates are deduplicated (first wins); `isSecret` is automatically set to `true` if the key matches `/(SECRET\|PASSWORD\|PASSWD\|TOKEN\|API_KEY\|PRIVATE_KEY\|JWT\|AUTH)/i` |
| **Env Profiles** | List vs. Detail Masking | `GET /api/docker/environments` replaces secret values with `'••••••••'`; `GET /api/docker/environments/:id` decrypts values and requires `requireUnrestrictedDocker` |
| **Configs** | `name` / `kind` / `content` | Name required, unique, max `100` chars; `kind` allowlist: `compose`, `env`, `dockerfile`, `snippet`; `content` must be non-empty string |

### 3.2 Stdin-Only `docker login` & Ephemeral Auth Cleanup
- When you click **`Test Login`** (`POST /api/docker/registries/:id/test`), `testRegistryLogin()` decrypts the stored secret in memory, creates a temporary `0700` directory (`os.tmpdir()/nexus-reg-login-*`), passes `DOCKER_CONFIG=<tmpDir>` to `spawn('docker', ['login', serverUrl, '-u', username, '--password-stdin'])`, writes `${password}\n` **exclusively over `stdin`**, enforces a **`15s` timeout** (`SIGKILL`), and removes `<tmpDir>` unconditionally in a `finally` block.
- Because credentials are never written to `/root/.docker/config.json` permanently, there is no separate logout button needed—deleting a registry removes its encrypted SQLite record immediately with zero leftover auth files on disk.

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Connecting a Private GitHub Container Registry (`ghcr.io`) & Testing Login
1. Generate a GitHub Personal Access Token (classic) with `read:packages` scope (and `write:packages` if pushing).
2. Open **Docker → Registries** and click **`Add Registry`**.
3. Click the **`GHCR`** preset button (auto-fills `Server URL` as `ghcr.io`).
4. Enter **`Display Name`** (e.g., `Production GHCR`), your GitHub **`Username`**, and paste your `<GHCR_PAT>` into **`Password / PAT`**. Optionally check **`Set as default Docker registry`**.
5. Click **`Save Registry`** (encrypted immediately via AES-256-GCM).
6. Click **`Test Login`** on the new card and confirm the emerald banner reports authentication success.

### Workflow 2: Creating a Reusable Production Env Profile & Attaching It to a Workload
1. Open **Docker → Environments** and click **`New Profile`**.
2. Enter **`Profile Name`** (e.g., `Shared-Postgres-Prod`) and a short **`Description`**.
3. Add variables such as `DB_HOST`, `DB_PORT`, `DB_USER`, and `DB_PASSWORD` (notice that keys containing `PASSWORD`/`SECRET`/`TOKEN`/`KEY` are automatically flagged as secret on save; you can also check **`Secret`** manually).
4. Click **`Save Profile`**.
5. Attach it anywhere in Docker:
   - **Run Container:** Open `Run Container` → select `Shared-Postgres-Prod` from **`Import Env Profile...`** to merge its variables into the form.
   - **Compose Stack:** Open `Stacks` → `Create Stack` / `Edit` → select `Shared-Postgres-Prod` from **`Import Env Profile...`** to append formatted lines into `.env`.
   - **Dockerfile Builder:** Expand **`Run / Recreate Container After Build`** → select `Shared-Postgres-Prod` in **`Environment Profile (Encrypted Secrets)`** so secrets are injected via a transient `0600` `--env-file` at launch time.

### Workflow 3: Authoring a Reusable Compose Template & Deploying It in 1 Click
1. Open **Docker → Configs** and click **`New Config`**.
2. Enter **`Name`** (e.g., `Redis + Monitoring Stack`), set **`Kind`** to **`Compose (YAML)`**, and write your YAML inside the Monaco editor (`yaml` highlighting synced to your active Light/Dark theme).
3. Click **`Save Configuration`**.
4. Whenever you want to spin up a new instance of that stack, click **`Deploy as Stack`** on the template card—NexusControl switches to the **Stacks** tab with the Create Stack modal already populated.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints (`backend/dockerRouter.js`)

| Module | Method | Endpoint | Gate | Purpose |
| --- | --- | --- | --- | --- |
| **Registries** | `GET` | `/api/docker/registries` | `docker` | Lists saved registries (`hasPassword`, never plaintext) ordered by `is_default DESC, created_at DESC` |
| **Registries** | `POST` / `PUT` / `DELETE` | `/api/docker/registries` & `/:id` | `requireUnrestrictedDocker` | Create (`201`), update, or delete encrypted registry records |
| **Registries** | `POST` | `/api/docker/registries/:id/test` | `requireUnrestrictedDocker` | Runs `docker login --password-stdin` inside a transient `0700` `DOCKER_CONFIG` dir (`15s` timeout) |
| **Environments** | `GET` | `/api/docker/environments` | `docker` | Lists profiles with secret values masked as `'••••••••'` |
| **Environments** | `GET` | `/api/docker/environments/:id` | `requireUnrestrictedDocker` | Returns decrypted `vars[]` for editing or workload import |
| **Environments** | `POST` / `PUT` / `DELETE` | `/api/docker/environments` & `/:id` | `requireUnrestrictedDocker` | Create (`201`), update, or delete encrypted profiles |
| **Configs** | `GET` | `/api/docker/configs[?kind=compose\|env\|dockerfile\|snippet]` | `docker` | Lists saved configuration templates, optionally filtered by `kind` |
| **Configs** | `GET` | `/api/docker/configs/:id` | `docker` | Fetches a single configuration template by UUID |
| **Configs** | `POST` / `PUT` / `DELETE` | `/api/docker/configs` & `/:id` | `requireUnrestrictedDocker` | Create (`201`), update, or delete saved templates |

### 5.2 SQLite Schemas, AES-256-GCM Encryption & Audit Events

- **SQLite Tables (`/opt/NexusControl/backend/metrics.db`):**
  - `docker_registries`: `id` (`TEXT PK`), `name`, `registry_url`, `username`, `secret_enc` (`TEXT NOT NULL`), `is_default` (`INTEGER DEFAULT 0`), `created_at`, `updated_at`.
  - `docker_env_profiles`: `id` (`TEXT PK`), `name` (`UNIQUE`), `description`, `vars_encrypted` (`TEXT NOT NULL`), `created_at`, `updated_at`.
  - `docker_configs`: `id` (`TEXT PK`), `name` (`UNIQUE`), `kind` (`DEFAULT 'compose'`), `description`, `content`, `created_at`, `updated_at`.
- **AES-256-GCM Encryption at Rest (`backend/backupCrypto.js`):**
  - Key derivation: `crypto.createHash('sha256').update(BACKUP_ENCRYPTION_KEY).digest()` (32 bytes, using `BACKUP_ENCRYPTION_KEY` from `/opt/NexusControl/backend/.env`).
  - Ciphertext format: **`enc:v1:<12-byte-iv-hex>:<16-byte-authTag-hex>:<ciphertext-hex>`**.
- **Transient `--env-file` Injection (`backend/dockerManager.js`):**
  - When a managed Dockerfile build launches a container with an attached Environment Profile, `finalizeDockerBuildRun()` decrypts the profile into `os.tmpdir()/nexus-build-env-<hex>.env` (`mode: 0o600`), passes `--env-file <tmpFile>` to `docker run -d`, and deletes `<tmpFile>` unconditionally in `finally`.
- **SHA-256 Audit Ledger Events:**
  - `DOCKER_REGISTRY_CREATE`, `DOCKER_REGISTRY_UPDATE`, `DOCKER_REGISTRY_DELETE`
  - `DOCKER_ENV_PROFILE_CREATE`, `DOCKER_ENV_PROFILE_UPDATE`, `DOCKER_ENV_PROFILE_DELETE`
  - `DOCKER_CONFIG_CREATE`, `DOCKER_CONFIG_UPDATE`, `DOCKER_CONFIG_DELETE`
  - `SECURITY_VIOLATION` (`DOCKER_JAIL_HOST_MUTATION_BLOCKED` on restricted `custom` policy attempts)

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Zero Secret Leakage in `ps` / CLI Argv / List APIs:** Registry passwords are never passed with `-p <password>` in process arguments (strictly piped via `--password-stdin`) and never returned in `GET /api/docker/registries`. Secret env profile values are masked on list responses and encrypted in SQLite.
- **Transient `DOCKER_CONFIG` Isolation:** Registry login tests execute inside an isolated `0700` temp directory deleted in `finally`, preventing accidental writes to `/root/.docker/config.json`.
- **Disaster Recovery Key Dependency:** Both `docker_registries.secret_enc` and `docker_env_profiles.vars_encrypted` depend on `BACKUP_ENCRYPTION_KEY` in `/opt/NexusControl/backend/.env`—always keep an off-server backup of that key.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **`Test Login` fails with `unauthorized` / `401` / `denied`** | Expired Personal Access Token (PAT), wrong username, missing `read:packages` scope (GHCR), or expired 12-hour AWS ECR authorization token | Generate a fresh PAT/token with package read permissions, click **`Edit`** on the registry card, paste the new token into **Password / PAT**, save, and click **`Test Login`** again. |
| **`Test Login` fails with `timed out after 15s`** | Registry hostname is unreachable from the VPS or blocked by outbound firewall/DNS | Verify connectivity from the host (`curl -I https://<server_url>/v2/`) and confirm the **Server URL** does not contain typos or extra paths. |
| **`400 Bad Request`: `Invalid environment variable key`** | An environment variable key starts with a digit, contains hyphens/spaces, or includes invalid characters | Rename keys to match `/^[A-Za-z_][A-Za-z0-9_]*$/` (e.g., use `API_URL` instead of `api-url`). |
| **Environment Profile shows `0 vars` or fails to decrypt after a server migration** | `BACKUP_ENCRYPTION_KEY` in `/opt/NexusControl/backend/.env` differs from the key that originally encrypted `metrics.db` | Restore the original `BACKUP_ENCRYPTION_KEY` into `backend/.env` and restart `nexuscontrol`, or re-enter the profile values and re-save under the new key. |
| **`403 Forbidden` when editing an Env Profile, testing a Registry, or saving a Config** | Logged-in user is a `viewer` (blocked from Docker) or a container-jailed `custom` user blocked by `requireUnrestrictedDocker` | Ask a `superadmin` to grant unrestricted Docker access (`allowed_containers: ['*']`) or `operator` role in **Users & Roles** (`Alt + 8`). |
