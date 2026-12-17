# NexusControl Documentation Hub (`v1.16.7`)

Welcome to the official, code-verified user and operator documentation for **NexusControl `v1.16.7`** — the single-host, zero-bloat Linux VPS control plane powered by Node.js 22, native SQLite (`node:sqlite`), React 18, and Tailwind CSS.

Every guide in this repository is audited directly against the live source code in `/opt/NexusControl` and follows the locked 6-section structure defined in [`_TEMPLATE.md`](./_TEMPLATE.md):

1. **Overview & Access Control** (Purpose, RBAC/FGAC permissions, License Tier)
2. **Interface Layout (Section-by-Section)** (Cards, badges, metrics, responsive/mobile behavior)
3. **Functions, Controls & Tools Reference** (Every button, filter, toggle, modal, and action)
4. **Common Workflows (Step-by-Step)** (Practical operator playbooks)
5. **Technical Reference (API, Streams & System Internals)** (REST, SSE/WebSocket, SQLite, Linux commands)
6. **Safety Guardrails & Troubleshooting** (Built-in protections and failure recovery)

---

## Documentation Progress Tracker

**Progress:** `27 / 27` guides completed (100% Complete).

### `00-getting-started/` — Onboarding & Shell Navigation
- [x] **1. Installation, Login & Multi-Step Authentication** ([`00-getting-started/01-installation-and-auth.md`](./00-getting-started/01-installation-and-auth.md)) — *`install.sh`, `AuthGate` (Password → TOTP 2FA → Email OTP), IP whitelisting*
- [x] **2. Navigation, Themes & Spotlight Command Palette** ([`00-getting-started/02-navigation-and-spotlight.md`](./00-getting-started/02-navigation-and-spotlight.md)) — *Adaptive Sidebar, `TopHeader`, Light/Dark/System themes, `Cmd/Ctrl + K` Spotlight, keyboard shortcuts*

### `01-core-monitoring/` — Host Telemetry & Compliance
- [x] **3. Overview (Live Telemetry, Processes, Services, Security & Journal)** ([`01-core-monitoring/01-overview.md`](./01-core-monitoring/01-overview.md)) — *Tab: `overview` (`Alt+1` / `Ctrl+1`, alias: `telemetry`)*
- [x] **4. Audit Log (SHA-256 Hash-Chained Compliance Ledger)** ([`01-core-monitoring/02-audit-log.md`](./01-core-monitoring/02-audit-log.md)) — *Tab: `audit` (`Alt+6` / `Ctrl+6`)*

### `02-docker-platform/` — Production Docker Dashboard
- [x] **5. Docker Dashboard — Core (Overview, Containers, Live Logs & Exec Shell)** ([`02-docker-platform/01-docker-core.md`](./02-docker-platform/01-docker-core.md)) — *Tab: `docker` (`Alt+4` / `Ctrl+4`); sub-tabs: `overview`, `containers`*
- [x] **6. Docker Dashboard — Stacks, Images, Dockerfile Builder, Volumes & Networks** ([`02-docker-platform/02-docker-workloads.md`](./02-docker-platform/02-docker-workloads.md)) — *Sub-tabs: `stacks`, `images` (+ `DockerfileBuilderModal`), `volumes`, `networks`*
- [x] **7. Docker Dashboard — Registries, Environment Profiles & Configurations** ([`02-docker-platform/03-docker-registries-env-configs.md`](./02-docker-platform/03-docker-registries-env-configs.md)) — *Sub-tabs: `registries`, `environments`, `configs`*
- [x] **8. Docker Dashboard — Activity Stream, Automation Schedules & Daemon Settings** ([`02-docker-platform/04-docker-activity-schedules-settings.md`](./02-docker-platform/04-docker-activity-schedules-settings.md)) — *Sub-tabs: `activity`, `schedules`, `settings` (`/etc/docker/daemon.json`)*

### `03-deployments/` — Applications & CI/CD
- [x] **9. Web Apps Hub (1-Click App Installer)** ([`03-deployments/01-web-apps-hub.md`](./03-deployments/01-web-apps-hub.md)) — *Tab: `apphub` (`Alt+H`, aliases: `hub`, `marketplace`, `installer`)*
- [x] **10. App Manager (PaaS Processes & Systemd Runtime)** ([`03-deployments/02-app-manager.md`](./03-deployments/02-app-manager.md)) — *Tab: `process` (`Alt+P`, aliases: `apps`, `applications`, `paas`)*
- [x] **11. Git Deployments (GitHub/GitLab CI/CD, Docker/Compose & Webhooks)** ([`03-deployments/03-git-deployments.md`](./03-deployments/03-git-deployments.md)) — *Tab: `git-deployments` (`Alt+G`, aliases: `git`, `github`)*

### `04-web-network-security/` — Edge Proxy, TLS, Firewall & VPN
- [x] **12. Domains & Proxy (Nginx Virtual Hosts)** ([`04-web-network-security/01-domains-and-proxy.md`](./04-web-network-security/01-domains-and-proxy.md)) — *Tab: `vhosts` (`Alt+5` / `Ctrl+5`, alias: `domains`)*
- [x] **13. SSL & Certificates (Let's Encrypt / Certbot)** ([`04-web-network-security/02-ssl-certificates.md`](./04-web-network-security/02-ssl-certificates.md)) — *Tab: `ssl` (`Alt+S`, aliases: `certificates`, `letsencrypt`)*
- [x] **14. Firewall & Shield (UFW / firewalld & Fail2ban)** ([`04-web-network-security/03-firewall-and-shield.md`](./04-web-network-security/03-firewall-and-shield.md)) — *Tab: `security` (`Alt+F`, aliases: `firewall`, `fail2ban`, `intrusion`)*
- [x] **15. Zero Trust VPN (WireGuard Mesh & Peers)** ([`04-web-network-security/04-zero-trust-vpn.md`](./04-web-network-security/04-zero-trust-vpn.md)) — *Tab: `network` (`Alt+9` / `Ctrl+9`, aliases: `vpn`, `wireguard`)*

### `05-databases/` — Managed Data Stores
- [x] **16. PostgreSQL Manager** ([`05-databases/01-postgresql.md`](./05-databases/01-postgresql.md)) — *Tab: `database` (`Alt+D`, alias: `postgres`)*
- [x] **17. MySQL / MariaDB Manager** ([`05-databases/02-mysql-mariadb.md`](./05-databases/02-mysql-mariadb.md)) — *Tab: `mysql` (`Alt+M`, alias: `mariadb`)*
- [x] **18. Redis Cache Manager** ([`05-databases/03-redis.md`](./05-databases/03-redis.md)) — *Tab: `redis` (`Alt+R`, alias: `cache`)*

### `06-storage-automation/` — Files, Backups & Task Scheduling
- [x] **19. Files (Enterprise File Manager & Monaco Code Editor)** ([`06-storage-automation/01-file-manager.md`](./06-storage-automation/01-file-manager.md)) — *Tab: `files` (`Alt+2` / `Ctrl+2`)*
- [x] **20. Backups & Cloud Sync (Local, S3 & Google Drive)** ([`06-storage-automation/02-backups-and-cloud-sync.md`](./06-storage-automation/02-backups-and-cloud-sync.md)) — *Tab: `backups` (`Alt+7` / `Ctrl+7`)*
- [x] **21. Cron & Tasks (Crontab & Systemd Timers)** ([`06-storage-automation/03-cron-and-tasks.md`](./06-storage-automation/03-cron-and-tasks.md)) — *Tab: `cron` (`Alt+C`, aliases: `tasks`, `crontab`)*

### `07-terminal-admin/` — Shell, Governance & System Maintenance
- [x] **22. Terminal (Root PTY & Mobile VirtualTouchBar)** ([`07-terminal-admin/01-web-terminal.md`](./07-terminal-admin/01-web-terminal.md)) — *Tab: `terminal` (`Alt+3` / `Ctrl+3`)*
- [x] **23. Users & Roles (RBAC, FGAC & 2FA Management)** ([`07-terminal-admin/02-users-and-roles.md`](./07-terminal-admin/02-users-and-roles.md)) — *Tab: `users` (`Alt+8` / `Ctrl+8`)*
- [x] **24. Notifications & Alerts (Discord, Telegram & SMTP)** ([`07-terminal-admin/03-notifications-and-alerts.md`](./07-terminal-admin/03-notifications-and-alerts.md)) — *Tab: `alerts` (`Alt+0` / `Ctrl+0`)*
- [x] **25. Optimization Wizard (Heuristic Audit & Deep Purge)** ([`07-terminal-admin/04-optimization-wizard.md`](./07-terminal-admin/04-optimization-wizard.md)) — *Tab: `wizard` (`Alt+W`, alias: `optimizer`)*
- [x] **26. System Settings, Self-Updater & VPS Stabilization** ([`07-terminal-admin/05-system-settings.md`](./07-terminal-admin/05-system-settings.md)) — *Tab: `updates` (`Alt+U`, alias: `settings`; OS packages, detached OTA Self-Updater & SuperAdmin VPS OOM Stabilization)*
- [x] **27. License & Billing (Ed25519 Activation & Server Migration)** ([`07-terminal-admin/06-license-and-billing.md`](./07-terminal-admin/06-license-and-billing.md)) — *Tab: `license` (`Alt+L`, alias: `billing`)*

---

## Global Conventions Used in These Guides

- **Keyboard Shortcuts:** Letter shortcuts use `Alt + <Key>` so they never hijack browser/OS defaults (`Ctrl+C`, `Ctrl+F`, etc.). Number shortcuts (`0`–`9`) accept either `Alt + <Num>` or `Ctrl + <Num>`. Pressing `Cmd + K` (macOS) or `Ctrl + K` (Windows/Linux) opens **NexusControl Spotlight** from anywhere outside text inputs or Monaco/terminal editors.
- **Role Labels:**
  - `superadmin` — Full host and administrative access (including Terminal, Users, WireGuard VPN, Alerts, Optimization Wizard, and VPS Stabilization).
  - `operator` — Day-to-day infrastructure operations (Overview actions, Docker, Git Deployments, Domains/SSL, Databases, Files, Backups, Cron).
  - `viewer` — Strictly read-only observability across permitted views; mutating endpoints return HTTP `403`.
  - `custom` — Fine-Grained Access Control (FGAC) governed by `granular_policies` (`modules`, `allowed_containers`, `allowed_directories`).
- **Placeholder Addresses:** All example IPs (`203.0.113.42`, `10.0.0.10`), hostnames (`prod-eu-01.example.com`), and tokens are sanitized documentation placeholders.
# nexuscontrol-docs
# nexuscontrol-docs
