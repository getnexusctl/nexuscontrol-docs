# <Screen or Module Title>

> **Documentation Standard:** Every guide in `/opt/NexusControl_Documentations` MUST follow this exact 6-section structure and be 100% verified against the live source code in `/opt/NexusControl`. Never invent UI labels, endpoints, flags, or behaviors, and never include real credentials, tokens, or host IP addresses (use RFC 5737/RFC 1918 placeholders such as `203.0.113.42` or `10.0.0.10`).

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `<tab-id>` (Aliases: `<alias-1>`, `<alias-2>`)
- **Keyboard Shortcut:** `<Alt+Key / Ctrl+Key>` (or Spotlight `Cmd/Ctrl + K`)
- **Category:** `<Category Name>`

---

## 1. Overview & Access Control

Summarize what this screen or module does, when operators use it, and who can access it.

| Property | Value |
| --- | --- |
| **Primary Purpose** | Concise summary of operational responsibilities |
| **Allowed Roles (RBAC)** | `superadmin` / `operator` / `viewer` / `custom` |
| **Granular Policy (FGAC)** | e.g., `granular_policies.modules.<key>`, `allowed_containers`, `allowed_directories` |
| **Read vs. Write Permissions** | Specify which roles are read-only vs. allowed to run mutating actions |
| **License Tier & Behavior** | Specify whether ungated, standard license write-gated, or tier/feature-gated (`pro`, `agency`, `enterprise`) |
| **OS Compatibility** | Debian/Ubuntu (`apt`, `ufw`, `systemd`) vs. AlmaLinux/RHEL (`dnf`, `firewalld`, `systemd`) and non-systemd fallbacks |

---

## 2. Interface Layout (Section-by-Section)

Walk through every visual zone from top to bottom as rendered in the UI:

### 2.1 <Top / Header Section>
- Exact UI headings, badges, status indicators, and summary metrics.
- Light Mode & Dark Mode visual semantics (status color thresholds, severity badges).
- Responsive / mobile behavior (column stacking, hidden labels, collapsible panels).

### 2.2 <Primary Workspace / Cards / Tabs>
- Describe each card, sub-tab, table column, drawer, or modal.

---

## 3. Functions, Controls & Tools Reference

Provide a complete reference table of every interactive button, filter, toggle, dropdown, modal, and quick action on the screen.

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| `<Button / Control Label>` | `<Section>` | Exact behavior and UI feedback | `<Roles>` | Modal? Audit event name? |

---

## 4. Common Workflows (Step-by-Step)

Document 2–4 realistic, end-to-end operator workflows with exact UI clicks and expected outcomes.

### Workflow 1: <Task Title>
1. Step one with exact UI button/label names.
2. Step two...
3. Expected verification outcome.

---

## 5. Technical Reference (API, Streams & System Internals)

List every backend endpoint, SSE/WebSocket stream, polling interval, SQLite table, OS file, and CLI binary used by this screen.

### 5.1 REST Endpoints & Real-Time Streams
| Method / Protocol | Endpoint | Auth / Role Middleware | Polling / Push Interval | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/...` | `authMiddleware` | e.g., `5s` | Description |

### 5.2 Data Storage & OS Commands
- **SQLite Tables / Files:** Exact table names and file paths (e.g., `/opt/NexusControl/backend/metrics.db`).
- **Linux Interfaces & Commands:** Exact `/proc/*` files or `execFile` / `spawn` CLI invocations verified in source.
- **Audit Log Events:** Exact `auditLogger.logEvent` action names recorded to the SHA-256 hash-chained ledger.

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- List backend protections (PID/self-protection locks, path sandboxing, allowlist validation, rollback mechanisms, confirmation modals).

### 6.2 Common Issues & Resolutions
| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| `<Observed UI error or state>` | Root cause verified in backend/frontend code | Actionable fix |
