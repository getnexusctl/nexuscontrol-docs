# Web Apps Hub (1-Click App Installer)

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `apphub` (Aliases: `hub`, `marketplace`, `installer`)
- **Keyboard Shortcut:** `Alt+H` (or Spotlight `Cmd/Ctrl + K` → *Web Apps Hub*)
- **Category:** `03-deployments` — Applications & CI/CD

---

## 1. Overview & Access Control

The **Web Apps Hub** is NexusControl's zero-config, 1-click container application orchestrator. From a curated 6-application catalog, operators can deploy self-hosted web applications (WordPress, Ghost, Uptime Kuma, Nextcloud, n8n Automation, and Vaultwarden) in a single form submission without writing `docker run` commands, SQL grants, or Nginx virtual host files manually.

Behind the scenes, each installation orchestrates an atomic multi-step provisioning pipeline:
1. Validates the domain and checks for collisions across both `installed_apps` and existing Nginx virtual hosts.
2. Provisions an isolated database and least-privilege credentials (for database-backed apps) and automatically establishes Docker-to-host database bridge connectivity (including UFW/`firewalld` bridge rules and bind-address safety checks).
3. Allocates an available localhost port (`8080–9999`) via `portInspector`.
4. Creates persistent host storage under `/opt/NexusControl/appdata/<domain>/` (overrideable via `APPHUB_DATA_DIR`).
5. Launches a detached Docker container (`--restart unless-stopped`) bound strictly to `127.0.0.1:<hostPort>:<internalPort>`.
6. Wires an app-grade Nginx reverse proxy virtual host (`proxy_request_buffering off`, WebSocket + SSE support, `512M` upload cap or `10G` for Nextcloud).
7. Optionally issues a Let's Encrypt TLS certificate via Certbot when **Enable Auto-SSL** is toggled on.
8. Starts a background readiness monitor (`3s` interval, up to `120s`) that verifies the container is running and responds over HTTP before transitioning the app from `booting` to `running` (or `unhealthy`).

If any provisioning step fails before completion, NexusControl executes a **reverse-order (LIFO) rollback** to purge partial containers, Nginx configs, databases/users, data directories, and SQLite records.

| Property | Value |
| --- | --- |
| **Primary Purpose** | 1-click containerized deployment, readiness tracking, log inspection, and full teardown of curated self-hosted web applications |
| **Allowed Roles (RBAC)** | `superadmin`, `operator`, `viewer`, `custom` |
| **Granular Policy (FGAC)** | `granular_policies.modules.apphub` (grants navigation visibility and module-level access for `custom` accounts) |
| **Read vs. Write Permissions** | `viewer` (and any authenticated user) can browse the catalog (`GET /api/apphub/catalog`) and view installed app cards (`GET /api/apps` / `GET /api/apphub/installed`). Deploying (`POST /install`), inspecting container logs (`GET /:id/logs`), and uninstalling (`DELETE /installed/:id`) strictly require `superadmin`, `operator`, or a `custom` user granted the `apphub` module (`403 Forbidden` otherwise). Note: action buttons are still rendered in the UI for `viewer` roles, with enforcement performed server-side. |
| **License Tier & Behavior** | Ungated across all license tiers and trial states; governed strictly by JWT authentication and RBAC/FGAC middleware. |
| **OS Compatibility** | **Debian/Ubuntu:** `ufw` bridge rules, `/etc/mysql/mariadb.conf.d/99-nexuscontrol-docker.cnf`, `systemd` (`mariadb`/`mysql`, `nginx`, `docker`). **AlmaLinux/RHEL:** `firewall-cmd` rich rules, `/etc/my.cnf.d/99-nexuscontrol-docker.cnf`, `systemd`. **Prerequisites:** Running Docker Engine, Nginx, and (for MySQL-backed apps) local MySQL/MariaDB with TCP networking enabled (`skip-networking=OFF`). |

---

## 2. Interface Layout (Section-by-Section)

### 2.1 Top Hero Banner & Sub-Tab Switcher
- **Hero Header:** Displays the `Zero-Config Cloud App Orchestrator` pill badge, `Web Apps Hub (1-Click Installer)` heading, and concise subtitle describing automated Docker, Nginx, and database wiring.
- **Quick Metrics Pill:** Displays live counts for `Running: <N>`, an optional pulsing sky-blue `Initializing: <N>` counter whenever any app is currently in `booting` state, and `Total: <N>`.
- **Refresh Button:** Icon-only refresh button (`title="Refresh Status"`) that re-fetches both `/api/apphub/catalog` and `/api/apps` with a spinning indicator.
- **Error Banner:** When a fetch or teardown error occurs, an inline rose alert bar renders above the workspace.
- **Sub-Tab Navigation Bar:** Two full-width/inline pill buttons switch between:
  1. **`App Marketplace (<N>)`** — Curated 6-app catalog with search and category filters.
  2. **`My Installed Apps (<N>)`** — Active deployments grid with live container telemetry, health diagnostics, logs, and teardown controls.

### 2.2 Sub-Tab 1 — App Marketplace
- **Search & Category Filter Bar:**
  - Full-text search input (`Search WordPress, Nextcloud, Uptime Kuma, CMS...`) matching app name, description, and category in real time.
  - Dynamic category filter pills: `All`, `CMS`, `Publishing`, `Monitoring`, `Productivity`, `Automation`, and `Security`.
- **Responsive Catalog Grid:** `1` column on mobile, `2` columns on `md`, `3` columns on `lg`.
- **Catalog Cards (`AppCard`):** Each card displays:
  - App SVG icon container (`w-12 h-12`).
  - Category pill (`CMS`, `Publishing`, `Monitoring`, `Productivity`, `Automation`, `Security`).
  - Database requirement pill: `MySQL` (amber), `Postgres` (blue), or `Standalone` (emerald).
  - `Active` badge (emerald with pulsing dot) if at least one instance of that app is already installed.
  - App title, description, default internal port label (`Port :<defaultPort>`), and **`1-Click Deploy`** action button.
- **Empty Search State:** Displays *"No matching applications"* with a **`Reset Filters`** button.

#### Curated Application Catalog (`APP_CATALOG`)
| App ID | Name | Category | Docker Image | Internal Port | Required DB | Persistent Host Volume (`/opt/NexusControl/appdata/<domain>/...`) | Auto-Injected Environment Variables |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `wordpress` | **WordPress** | `CMS` | `wordpress:latest` | `80` | `mysql` | `html` → `/var/www/html` | `WORDPRESS_DB_HOST`, `WORDPRESS_DB_NAME`, `WORDPRESS_DB_USER`, `WORDPRESS_DB_PASSWORD`, `WORDPRESS_TABLE_PREFIX=wp_` |
| `ghost` | **Ghost** | `Publishing` | `ghost:latest` | `2368` | `mysql` | `content` → `/var/lib/ghost/content` | `url=http://<domain>`, `NODE_ENV=production`, `database__client=mysql`, `database__connection__host`, `database__connection__port`, `database__connection__user`, `database__connection__password`, `database__connection__database` |
| `uptime-kuma` | **Uptime Kuma** | `Monitoring` | `louislam/uptime-kuma:1` | `3001` | `none` (`Standalone`) | `data` → `/app/data` | *(None)* |
| `nextcloud` | **Nextcloud** | `Productivity` | `nextcloud:latest` | `80` | `mysql` | `html` → `/var/www/html` | `MYSQL_HOST`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`, `NEXTCLOUD_ADMIN_USER`, `NEXTCLOUD_ADMIN_PASSWORD`, `NEXTCLOUD_TRUSTED_DOMAINS=<domain>` |
| `n8n` | **n8n Automation** | `Automation` | `n8nio/n8n:latest` | `5678` | `none` (`Standalone`) | `data` → `/home/node/.n8n` | `N8N_HOST=<domain>`, `N8N_PORT=5678`, `N8N_PROTOCOL=http`, `WEBHOOK_URL=http://<domain>/` |
| `vaultwarden` | **Vaultwarden** | `Security` | `vaultwarden/server:latest` | `80` | `none` (`Standalone`) | `data` → `/data` | `DOMAIN=http://<domain>`, `SIGNUPS_ALLOWED=true` |

### 2.3 Sub-Tab 2 — My Installed Apps (`InstalledAppsGrid`)
- **Empty State:** Shows *"No Applications Deployed Yet"* with a **`Browse Marketplace`** button that switches back to `App Marketplace`.
- **Responsive Installed Grid:** `1` column on mobile, `2` columns on `md`, `3` columns on `xl`.
- **Live Polling:** While any installed app has `status === 'booting'`, `AppHubView` silently polls `GET /api/apps` every `3s` until all apps settle into `running` or `unhealthy`.
- **Installed App Cards:** Each card contains:
  - **Header & Status Pill:** App icon, app name, `Deployed <date>` timestamp, and live status badge:
    - `RUNNING` (emerald with solid dot) — Container running and HTTP readiness passed.
    - `Initializing...` (pulsing sky-blue spinner) — Container launched; background readiness monitor (`3s` checks up to `120s`) waiting for HTTP `< 500`.
    - `UNHEALTHY` (rose) — Readiness probe timed out or container exited/crashed.
    - `<STATE>` / `OFFLINE` (amber) — Container exists in another Docker state (e.g., `exited`, `paused`) or is not running.
  - **Unhealthy Diagnostic Callout:** Appears automatically when `status === 'unhealthy'`, showing `healthDetail` (or `lastError`) and an **`Inspect Container Logs →`** button.
  - **Linked Domain Bar:** Shows `https://<domain>` (if `sslEnabled`) or `http://<domain>` with a clickable external link icon.
  - **Live Telemetry Tiles:** 2-column mini-grid showing real-time **CPU** (`<N>%`) and **Memory** (`<usage>`) merged from `dockerEngine.getCachedContainerMetrics()`.
  - **Metadata Summary:** Lists `Host Port` (`127.0.0.1:<hostPort> → :<internalPort>`), `DB` (`<dbType>: <dbName>` or `Standalone`), and `Container` (12-character container ID).
  - **Footer Action Bar:**
    - **`Open Application`** (primary button; shows `Initializing...` and is disabled while `booting` or non-running).
    - **`Logs`** button (opens `AppLogsModal`).
    - **`Uninstall`** trash icon button (opens `UninstallModal`).

> **Operational Tip:** For advanced container lifecycle actions not shown on the Web Apps Hub card (such as Restart, Pause/Unpause, Interactive Exec Shell, Environment Inspection, or Pull & Recreate), manage the container (`nexus_app_<appId>_<hex>`) directly from the **Docker Dashboard** (`Alt+4`).

### 2.4 Modals & Dialogs
- **1-Click Deploy Modal (`AppInstallModal`):** Three sequential views inside one modal:
  1. **Configuration Form:**
     - **Target Domain** (required, monospace, e.g., `blog.example.com`) with DNS A-record reminder.
     - **Administrator Email** (optional; used for Let's Encrypt registration if SSL is enabled, and to derive `NEXTCLOUD_ADMIN_USER` for Nextcloud).
     - **Administrator Password** (optional; includes **`Generate Secure`** 16-character generator and **`Show` / `Hide`** toggle; passed to Nextcloud as `NEXTCLOUD_ADMIN_PASSWORD`, falling back to the generated DB password if left blank).
     - **Enable Auto-SSL (`Let's Encrypt`)** toggle switch (`role="switch"`, default `Off`).
     - **Zero-Config Automation** summary callout tailored to whether the app requires MySQL or runs standalone.
  2. **Provisioning Progress View:** Animated 5-step checklist advancing while `POST /api/apphub/install` executes:
     1. *Allocating isolated host port & verifying network routes...*
     2. *Provisioning dedicated database & Docker bridge connectivity...*
     3. *Pulling Docker image & mounting persistent storage...*
     4. *Wiring app-grade Nginx reverse proxy & validating syntax...*
     5. *Starting container & verifying HTTP readiness...*
  3. **Post-Deployment Status View:** Polls `GET /api/apps` every `3s` while `booting`, displaying summary rows (Domain with copy button, Host Port, Database Name, Database User, SSL/HTTPS active or HTTP fallback warning), plus **`Logs`**, **`Close`**, and **`Open Application`** buttons.
- **Container Logs Modal (`AppLogsModal`):** Dark monospace log terminal (`bg-[#0d0d10]`) displaying stdout/stderr from `docker logs --tail <N>`. Includes:
  - Tail selector dropdown (`50 lines`, `100 lines`, `250 lines`).
  - **`Auto ON` / `Auto OFF`** toggle (`3s` polling, automatically enabled when app status is `booting`).
  - **`Copy`**, **Refresh**, and **Close** controls.
  - Inline rose warning banner when `healthDetail` is present.
- **Uninstall Confirmation Modal (`UninstallModal`):** Destructive confirmation dialog warning that teardown permanently stops and removes the Docker container, deletes the Nginx virtual host, and drops the associated database. Requires typing the exact domain name (`Type <domain> to confirm`) before **`Uninstall & Teardown`** unlocks.

---

## 3. Functions, Controls & Tools Reference

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| `App Marketplace` / `My Installed Apps` tabs | Hero Sub-Tab Bar | Switches between the 6-app catalog and deployed instances | Any authenticated user | None |
| Refresh (`RefreshCw`) | Top-right Hero Bar | Re-fetches `/api/apphub/catalog` and `/api/apps` | Any authenticated user | None |
| Search Input | Marketplace Filter Bar | Filters catalog cards client-side by name, description, or category | Any authenticated user | None |
| Category Pills (`All`, `CMS`, `Publishing`, `Monitoring`, `Productivity`, `Automation`, `Security`) | Marketplace Filter Bar | Filters catalog cards by category | Any authenticated user | None |
| `Reset Filters` | Marketplace Empty State | Clears search query and resets category to `All` | Any authenticated user | None |
| `1-Click Deploy` | `AppCard` footer | Opens `AppInstallModal` for the selected catalog app | `superadmin`, `operator`, `custom` (`apphub`) | Modal form |
| `Generate Secure` | `AppInstallModal` | Generates a 16-character alphanumeric + symbol password into the Administrator Password field | `superadmin`, `operator`, `custom` (`apphub`) | None |
| `Show` / `Hide` | `AppInstallModal` | Toggles plaintext visibility of the Administrator Password input | `superadmin`, `operator`, `custom` (`apphub`) | None |
| `Enable Auto-SSL` switch | `AppInstallModal` | Enables optional Let's Encrypt Certbot certificate provisioning after vHost creation | `superadmin`, `operator`, `custom` (`apphub`) | None |
| `Deploy Application` | `AppInstallModal` | Executes `POST /api/apphub/install` provisioning pipeline | `superadmin`, `operator`, `custom` (`apphub`) | Audit: `APP_INSTALL` (`INFO`) |
| `Open Application` | `InstalledAppsGrid` / Post-Deploy Modal | Opens `http://<domain>` or `https://<domain>` in a new browser tab (disabled while `booting` or offline) | Any authenticated user | None |
| `Logs` / `Inspect Container Logs →` | `InstalledAppsGrid` / Post-Deploy Modal | Opens `AppLogsModal` fetching `GET /api/apps/:id/logs?tail=<N>` | `superadmin`, `operator`, `custom` (`apphub`) | None |
| Tail Dropdown (`50`/`100`/`250 lines`) & `Auto ON/OFF` | `AppLogsModal` | Adjusts log line count and toggles `3s` auto-refresh | `superadmin`, `operator`, `custom` (`apphub`) | None |
| `Copy` | `AppLogsModal` / Post-Deploy Modal | Copies container logs or deployed domain to clipboard | Any authenticated user | None |
| `Uninstall` (Trash icon) | `InstalledAppsGrid` card footer | Opens `UninstallModal` | `superadmin`, `operator`, `custom` (`apphub`) | Exact domain confirmation |
| `Uninstall & Teardown` | `UninstallModal` | Executes `DELETE /api/apphub/installed/:id` (removes container, Nginx vHost, DB/user, data dir, SQLite row) | `superadmin`, `operator`, `custom` (`apphub`) | Exact domain match; Audit: `APP_UNINSTALL` (`WARNING`) |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Deploy WordPress with Isolated MySQL & Auto-SSL
1. Create a DNS `A` record pointing `blog.example.com` to your server's public IP (`203.0.113.42`).
2. Open **Web Apps Hub** (`Alt+H`) and stay on the **`App Marketplace`** sub-tab.
3. Click **`1-Click Deploy`** on the **WordPress** card.
4. In the deployment modal:
   - **Target Domain:** `blog.example.com`
   - **Administrator Email:** `admin@example.com`
   - **Administrator Password:** Click **`Generate Secure`** (optional for WordPress; WordPress finalizes its admin user in its first-run web wizard).
   - Toggle **Enable Auto-SSL** to **On**.
5. Click **`Deploy Application`**. NexusControl provisions database `app_wordpr_<hex>`, user `u_wordpr_<hex>`, ensures Docker-to-host MariaDB bridge connectivity, allocates an available port in `8080–9999`, pulls `wordpress:latest`, wires Nginx, and requests a Let's Encrypt certificate via Certbot.
6. Wait for the post-deployment view's `Initializing...` badge to transition to **`RUNNING`** (polled every `3s`, up to `120s`), then click **`Open Application`** to complete WordPress's 1-minute setup screen over HTTPS.

### Workflow 2: Troubleshoot an Unhealthy or Slow-Booting App
1. Switch to the **`My Installed Apps`** sub-tab.
2. Locate the app displaying an **`UNHEALTHY`** badge (or stuck on **`Initializing...`**).
3. Review the inline diagnostic callout directly on the card, which surfaces the readiness error message and the container's state.
4. Click **`Inspect Container Logs →`** (or the **`Logs`** button).
5. In `AppLogsModal`, switch the tail dropdown from `50 lines` to `250 lines` and enable **`Auto ON`** if the container is still initializing database migrations (common on first boot of Nextcloud or Ghost).
6. Click **`Copy`** if you need to share the log tail or escalate an issue, or switch to **Docker Dashboard** (`Alt+4`) to inspect container environment variables or restart the container.

### Workflow 3: Safely Uninstall & Clean Up an Application
1. Before uninstalling, back up any needed files from `/opt/NexusControl/appdata/<domain>/` and/or export its database via **Backups & Cloud Sync** (`Alt+7`) or the **MySQL / MariaDB Manager** (`Alt+M`).
2. On **`My Installed Apps`**, click the **Uninstall** (trash) button on the target app card.
3. Read the teardown warning listing the exact domain and database name (`app_<prefix>_<hex>` or `None`).
4. Type the exact domain name (e.g., `blog.example.com`) into the confirmation input.
5. Click **`Uninstall & Teardown`**. NexusControl cancels any active readiness monitor, force-removes the Docker container, deletes the Nginx virtual host and reloads Nginx, drops the provisioned database and DB user, deletes `/opt/NexusControl/appdata/<domain>`, removes the SQLite `installed_apps` record, and writes an `APP_UNINSTALL` entry to the audit ledger.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints & Polling Intervals
All Web Apps Hub routes are mounted at **both** `/api/apphub` and `/api/apps` behind `auth.authMiddleware`.

| Method / Protocol | Endpoint | Auth / Role Middleware | Polling / Push Interval | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/apphub/catalog` (alias `/api/apps/catalog`) | `authMiddleware` | On view load & manual refresh | Returns the 6 curated `APP_CATALOG` definitions (without `envBuilder` functions) |
| `GET` | `/api/apps` (aliases `/api/apphub`, `/api/apphub/installed`, `/api/apps/installed`) | `authMiddleware` | On load; `3s` auto-poll while any app is `booting` | Returns `installed_apps` records merged with live Docker state, CPU/RAM metrics, and SSL status |
| `GET` | `/api/apps/:id/logs?tail=<50\|100\|250>` (aliases `/api/apphub/:id/logs`, `/api/apphub/installed/:id/logs`) | `authMiddleware` + `requireRole(['superadmin', 'operator'], 'apphub')` | Manual or `3s` when `Auto ON` | Runs `docker logs --tail <N>` for the app's container and returns `status`, `healthDetail`, and `logs` |
| `POST` | `/api/apphub/install` (alias `/api/apps/install`) | `authMiddleware` + `requireRole(['superadmin', 'operator'], 'apphub')` | One-shot synchronous request (`180s` Docker run timeout) | Runs the full 8-step provisioning pipeline and starts background readiness monitoring |
| `DELETE` | `/api/apphub/installed/:id` (alias `/api/apps/installed/:id`) | `authMiddleware` + `requireRole(['superadmin', 'operator'], 'apphub')` | One-shot | Executes the 5-step teardown pipeline (container, vHost, DB/user, data dir, SQLite row) |

### 5.2 Data Storage, Filesystem & OS Commands
- **SQLite Table (`/opt/NexusControl/backend/metrics.db`):**
  - `installed_apps`: `id`, `app_id`, `app_name`, `domain` (`UNIQUE`), `container_id`, `container_name`, `host_port`, `internal_port`, `db_type`, `db_name`, `db_user`, `db_pass`, `admin_email`, `status` (`booting` | `running` | `unhealthy`), `health_detail`, `last_error`, `data_dir`, `created_at`, `updated_at`.
- **Host Filesystem Paths:**
  - Persistent App Volumes: `/opt/NexusControl/appdata/<domain>/<hostSubdir>` (configurable via `APPHUB_DATA_DIR`).
  - Auto-created MariaDB/MySQL Docker Bridge Drop-in (only when needed and host firewall protects the DB port):
    - Debian/Ubuntu: `/etc/mysql/mariadb.conf.d/99-nexuscontrol-docker.cnf`
    - AlmaLinux/RHEL: `/etc/my.cnf.d/99-nexuscontrol-docker.cnf`
  - Nginx Virtual Host: Managed by `vhostEngine.createOrUpdateVHost()` with `type: 'proxy'`, `target: 'http://127.0.0.1:<allocatedPort>'`, `clientMaxBodySize: '10G'` (Nextcloud) or `'512M'` (all other apps), `proxyConnectTimeout: '60s'`, `proxySendTimeout: '300s'`, `proxyReadTimeout: '300s'`, `proxyRequestBuffering: 'off'`, `supportWebSocket: true`, `supportSse: true`.
- **Linux CLI Invocations (All via `execFile` with argument arrays — zero shell interpolation):**
  - Container launch: `docker run -d --name nexus_app_<appId>_<6hex> --restart unless-stopped -p 127.0.0.1:<port>:<internalPort> --add-host host.docker.internal:host-gateway -v <hostSub>:<containerPath> -e <KEY=VAL> <image>`
  - Container readiness & logs: `docker inspect --format '{{.State.Status}}' <container>`, `docker logs --tail <N> <container>`, `docker rm -f <container>`
  - Bridge discovery: `docker network inspect bridge --format '{{json .IPAM.Config}}'`
  - Firewall bridge allowance (scoped strictly to Docker bridge interface/subnet):
    - Debian/Ubuntu: `ufw allow in on docker0 to any port <dbPort> proto tcp`
    - AlmaLinux/RHEL: `firewall-cmd --permanent --add-rich-rule="rule family=\"ipv4\" source address=\"<bridgeSubnet>\" port protocol=\"tcp\" port=\"<dbPort>\" accept"` + `firewall-cmd --reload`
  - Port allocation: `portInspector.findNextAvailablePort(8080, 9999)`
  - HTTP Readiness Probe: Native Node.js `http.get('http://127.0.0.1:<hostPort>/')` (`3s` timeout; HTTP status `< 500` counts as ready; polled every `3s` for up to `120s`).
- **Audit Log Events (`auditLogger.logEvent`):**
  - `APP_INSTALL` (severity: `INFO`) — Records `domain`, `appId`, `appName`, `hostPort`, `dbType`, and `dbName`.
  - `APP_UNINSTALL` (severity: `WARNING`) — Records `domain`, `id`, and `appName`.

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Domain & vHost Collision Prevention:** Rejects malformed domains (`vhostEngine.isValidDomain`), duplicate domains in `installed_apps`, and domains that already have an Nginx virtual host configuration before modifying any system state.
- **Localhost-Only Container Binding:** Every container binds strictly to `127.0.0.1:<allocatedPort>:<internalPort>`, preventing direct bypass of Nginx, TLS, or firewall rules.
- **Firewall-Guarded Database Bridge Reconfiguration:** Before switching a localhost-only MariaDB/MySQL instance (`127.0.0.1`) to `bind-address = 0.0.0.0` for Docker bridge access, NexusControl verifies that an active host firewall (`ufw` or `firewalld`) blocks external public traffic to the database port; if no firewall is active, it refuses to open `0.0.0.0` rather than exposing MySQL to the internet.
- **Pre-Registered LIFO Rollback:** Rollback callbacks are pushed onto `rollbackActions` at each step (including pre-registering `docker rm -f <containerName>` *before* `docker run` executes so zombie `Created` containers are always purged). On any failure, all completed steps are rolled back in reverse order without masking the root error.
- **Non-Fatal Auto-SSL Fallback:** If Certbot is not installed or ACME HTTP-01 validation fails (e.g., DNS not yet propagated), the application remains cleanly deployed over HTTP and returns a clear SSL warning instead of rolling back the entire deployment.
- **Exact-Domain Destructive Confirmation:** `UninstallModal` disables **`Uninstall & Teardown`** until the operator types the exact target domain name.

### 6.2 Common Issues & Resolutions
| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| `Domain "<domain>" is already configured in Nginx virtual hosts.` | An existing Nginx vHost (from **Domains & Proxy** or **Git Deployments**) already uses that domain | Choose a different subdomain or remove the conflicting vHost in **Domains & Proxy** (`Alt+5`) before deploying |
| `MariaDB/MySQL TCP networking is disabled (skip-networking=ON).` | Host MariaDB/MySQL config disables TCP sockets, preventing Docker bridge containers from connecting | Remove or comment out `skip-networking` in `/etc/my.cnf.d/` or `/etc/mysql/`, restart `mariadb`/`mysql`, and re-deploy |
| `MySQL / MariaDB is not installed on this server.` | Deploying WordPress, Ghost, or Nextcloud on a host without a local MySQL/MariaDB server | Install/configure MariaDB/MySQL via **MySQL / MariaDB Manager** (`Alt+M`) or host package manager, then retry |
| App deploys over HTTP with SSL warning (`SSL provisioning skipped...`) | Domain DNS `A` record does not yet point to the VPS IP, port `80` is blocked, or Certbot is not installed | Verify DNS propagation and firewall port `80`/`443`, then issue the certificate anytime from **SSL & Certificates** (`Alt+S`) |
| App remains `Initializing...` and transitions to `UNHEALTHY` after `120s` | Container crashed on startup (e.g., DB auth/connectivity error, OOM kill, or very slow first-run initialization on a small VPS) | Click **`Inspect Container Logs →`** to read the last 40–250 lines of container stdout/stderr; check RAM/swap in **Overview** (`Alt+1`) or **VPS Stabilization** (`Alt+U`) |
| Ghost, n8n, or Vaultwarden links still show `http://` after enabling HTTPS later | Their initial `url` / `WEBHOOK_URL` / `DOMAIN` environment variables are seeded with `http://<domain>` at deploy time | Inspect or recreate the container with `https://<domain>` env vars via **Docker Dashboard** (`Alt+4`) if strict HTTPS canonical URLs are required |
| `403 Forbidden` when clicking `Deploy Application`, `Logs`, or `Uninstall` | Signed in as a `viewer` or a `custom` user without `granular_policies.modules.apphub` | Sign in with an `operator` or `superadmin` account, or grant the `apphub` module in **Users & Roles** (`Alt+8`) |
