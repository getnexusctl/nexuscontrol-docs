---
layout: home

hero:
  name: NexusControl Documentation
  text: Single-Host Linux VPS Control Plane
  tagline: Code-verified technical guides covering live host telemetry, production Docker, CI/CD deployments, Nginx & TLS, Zero Trust VPN, managed databases, backups, and system governance.
  image:
    light: /logo-light.svg
    dark: /logo-dark.svg
    alt: NexusControl Logo
  actions:
    - theme: brand
      text: Get Started
      link: /00-getting-started/01-installation-and-auth
    - theme: alt
      text: Overview & Telemetry
      link: /01-core-monitoring/01-overview

features:
  - title: Docker Platform
    details: Manage containers, Compose stacks, Dockerfile builds, registries, environment profiles, live activity streams, cron automation, and daemon.json settings.
    link: /02-docker-platform/01-docker-core
  - title: Deployments & CI/CD
    details: Launch 1-click apps from the Web Apps Hub, run PaaS processes under systemd, and automate GitHub/GitLab webhook deployments with Docker or Compose.
    link: /03-deployments/01-web-apps-hub
  - title: Web, Network & Security
    details: Configure Nginx reverse proxies, Let's Encrypt TLS certificates, UFW/firewalld and Fail2ban rules, and encrypted WireGuard Zero Trust VPN meshes.
    link: /04-web-network-security/01-domains-and-proxy
  - title: Managed Databases
    details: Provision, inspect, tune, and back up PostgreSQL, MySQL/MariaDB, and Redis instances with built-in credential governance and query tooling.
    link: /05-databases/01-postgresql
  - title: Storage & Automation
    details: Edit server files in a full Monaco code editor, schedule local/S3/Google Drive backups, and orchestrate crontab jobs and systemd timers.
    link: /06-storage-automation/01-file-manager
  - title: Terminal & Administration
    details: Access a root PTY web terminal, enforce RBAC/FGAC and 2FA, route Discord/Telegram/SMTP alerts, run heuristic optimization, and manage OTA updates.
    link: /07-terminal-admin/01-web-terminal
---
