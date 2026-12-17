# Zero Trust VPN (WireGuard Mesh & Peers)

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `network` (Aliases: `vpn`, `wireguard`)
- **Keyboard Shortcut:** `Alt+9` / `Ctrl+9` (or Spotlight `Cmd/Ctrl + K` → *Zero Trust VPN*)
- **Category:** `04-web-network-security` — Edge Proxy, TLS, Firewall & VPN

---

## 1. Overview & Access Control

The **Zero Trust VPN** (`Zero Trust Network`) module manages a self-hosted kernel-space **WireGuard** server (`wg0`, subnet `10.8.0.1/24`, UDP port `51820`) directly from NexusControl. Operators use it to establish encrypted management tunnels into the VPS, access private services without exposing ports publicly, or route remote mobile/laptop traffic through the VPS with NAT masquerading.

Key architectural characteristics verified in the live engine:
- **Zero-Touch Server Initialization:** On the first peer creation, NexusControl automatically enables Linux IPv4 forwarding, generates a Curve25519 server keypair, writes `/etc/wireguard/wg0.conf` (`0600`) with dynamic `iptables`/`ip6tables` NAT `MASQUERADE` `PostUp`/`PostDown` rules, and brings up `wg0`.
- **Sequential IP Allocation (`10.8.0.2` – `10.8.0.254`):** Automatically assigns the next unused `/32` IP across both `/etc/wireguard/wg0.conf` and SQLite `vpn_peers` (`253` peer slots).
- **Split-Tunnel & Full-Tunnel Profiles:** Supports **Split Tunnel** (`AllowedIPs = 10.8.0.0/24`, recommended for private admin access) and **Full Tunnel** (`AllowedIPs = 0.0.0.0/0`, routing all client internet traffic through the VPS).
- **Zero-Downtime Hot Sync:** Adding or revoking peers reloads WireGuard live using `wg syncconf wg0 <(wg-quick strip wg0)` so active VPN sessions for other clients are never dropped.
- **Instant Mobile & Desktop Onboarding:** Generates both a scannable **QR Code** (for WireGuard iOS/Android) and a downloadable `<username>-wg0.conf` profile (for macOS/Windows/Linux clients).

### Runtime Prerequisites
- `wireguard-tools` (`wg`, `wg-quick`) and kernel WireGuard support (built into Linux kernel `>= 5.6`, standard on Ubuntu 22.04/24.04, Debian 11/12, and AlmaLinux/RHEL 9).
- UDP port **`51820`** open in your host firewall (**Firewall & Shield**, `Alt+F` → Open Port preset `51820 (WireGuard)`) and cloud provider security group.
- Host `iptables` (for `PostUp`/`PostDown` forwarding & NAT masquerade rules) and `net.ipv4.ip_forward = 1` (enabled automatically at runtime by NexusControl).

| Property | Value |
| --- | --- |
| **Primary Purpose** | Provision, distribute (QR + `.conf`), and hot-revoke WireGuard Zero Trust VPN client peers on `wg0` (`10.8.0.0/24`) |
| **Allowed Roles (RBAC)** | **`superadmin` only** (plus `custom` accounts explicitly granted `network`) |
| **Granular Policy (FGAC)** | `granular_policies.modules.network` (enforced via `requireRole(['superadmin'], 'network')` on `/api/wireguard`) |
| **Read vs. Write Permissions** | Only `superadmin` (or a `custom` user explicitly granted `network`) can view status, list peers, download configs/QR codes, provision peers, or revoke peers. `operator` and `viewer` accounts cannot see the tab and receive HTTP `403 Forbidden`. |
| **License Tier & Behavior** | Ungated across all license tiers and trial states; governed strictly by JWT authentication and SuperAdmin/FGAC checks. |
| **OS Compatibility** | **Debian/Ubuntu:** `apt install wireguard-tools iptables`. **AlmaLinux/RHEL 9:** `dnf install epel-release && dnf install wireguard-tools iptables`. Uses native Node.js `x25519` keygen as a fallback if `wg` is temporarily absent, though kernel tunnel activation requires `wireguard-tools`. |

---

## 2. Interface Layout (Section-by-Section)

### 2.1 Header Banner & Server Telemetry Grid
- **Header Block:** Emerald `Shield` icon badge, **`Zero Trust Network`** heading with **`WireGuard 10.8.0.1/24`** monospace pill, subtitle, **`Refresh`** button, and primary emerald-to-teal **`Provision New Peer`** button.
- **4-Card Metadata Strip (`1` col mobile, `2` cols `sm`, `4` cols `lg+`):**
  1. **`Interface Status`:** Shows `ACTIVE (wg0)` pulsing indicator, configured server CIDR (`10.8.0.1/24`), and `Port: 51820 UDP • Kernel Fast Path`.
  2. **`IPv4 Forwarding`:** Shows **`ENABLED (sysctl 1)`** (emerald) or **`DISABLED`** (amber), `Mesh Routing`, and `Zero-Downtime Hot Sync (wg syncconf)`.
  3. **`Connected Peers`:** Shows `<N> Assigned`, subnet range `10.8.0.2 .. 254`, and `<253 - N> IP slots remaining`.
  4. **`Server Public Key`:** Displays the 44-character base64 Curve25519 server public key with a 1-click **`Copy`** button.

### 2.2 Provisioned Client Peers Table
- **Empty State:** Displays *"No VPN Peers Provisioned"* with a **`Provision First Peer`** CTA button.
- **Responsive Table (`overflow-x-auto`):** Five columns listing all registered peers sorted newest-first:
  - **`User / Client Label`:** User icon tile, client label (`username`), optional `Linked User` pill if associated with a `user_id`, and truncated 8-character peer UUID (`ID: <uuid>...`).
  - **`Assigned IP`:** Emerald monospace pill (`10.8.0.x/32`).
  - **`Public Key`:** Truncated Curve25519 public key with full hover tooltip and inline **Copy Full Public Key** icon.
  - **`Created`:** Localized creation date and time (`HH:MM`).
  - **`Actions`:**
    - **`Show Config`** (`Eye` icon; icon-only on small screens) — Opens the **WireGuard Peer Configuration** modal with QR code and raw `.conf`.
    - **Download `.conf`** (`Download` icon) — Downloads `<username>-wg0.conf` directly.
    - **Revoke & Drop** (`Trash2` rose icon) — Opens the **Revoke VPN Peer** confirmation modal.

> **Live Handshake & Byte Transfer Inspection:** The Peers table displays persisted peer assignments from SQLite (`vpn_peers`). To inspect live kernel handshake timestamps, remote client endpoints, and RX/TX transfer counters on demand, run `sudo wg show wg0` in **Terminal** (`Alt+3`).

### 2.3 Modals
1. **Provision WireGuard Peer Modal (`isCreateModalOpen`):**
   - **`Client Identifier / Username *`:** Text input (`e.g. dev-laptop, alex-phone, admin-workstation`); notes automatic sequential assignment inside `10.8.0.x/24`.
   - **`Tunnel Routing Mode`:** Two-option segmented toggle:
     - **`Split Tunnel (10.8.0.0/24)`** *(default, recommended)* — Routes only VPS dashboard and internal `10.8.0.0/24` mesh traffic through WireGuard; preserves normal device internet speeds.
     - **`Full Tunnel (0.0.0.0/0)`** — Routes 100% of device internet traffic through the VPS using NAT masquerading.
   - Footer: **`Cancel`** and **`Provision Peer`** (on success, immediately opens the **WireGuard Peer Configuration** modal for instant onboarding).
2. **WireGuard Peer Configuration Modal (`isConfigModalOpen`):**
   - **Top 2-Column Onboarding Card:**
     - Left: Scannable white-framed **QR Code** (`192×192px`, generated via `qrcode.toDataURL`) labeled *Scan directly with WireGuard Mobile*.
     - Right: `Client Address` (`10.8.0.x/32`), `Client Public Key`, and **`Download <username>.conf`** button.
   - **Bottom Section:** **`Raw WireGuard Client Profile (.conf)`** monospace `<pre>` block with a **`Copy Config`** button.
3. **Revoke VPN Peer Confirmation Modal (`peerToRevoke`):**
   - Warns that revocation permanently removes the peer from `/etc/wireguard/wg0.conf` and drops it immediately from the active `wg0` interface.
   - Footer: **`Cancel`** and rose **`Revoke & Drop`**.

---

## 3. Functions, Controls & Tools Reference

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| `Refresh` | Header Banner | Re-fetches `GET /api/wireguard/status` and `GET /api/wireguard/peers` | `superadmin` / `custom` (`network`) | None |
| `Copy` (Server Public Key) | Server Metadata Grid | Copies the server's Curve25519 public key to clipboard | `superadmin` / `custom` (`network`) | None |
| `Provision New Peer` / `Provision First Peer` | Header / Empty State | Opens the **Provision WireGuard Peer** modal | `superadmin` / `custom` (`network`) | Modal form |
| `Split Tunnel` / `Full Tunnel` toggle | Provision Peer Modal | Sets `full_tunnel` (`AllowedIPs = 10.8.0.0/24` vs. `0.0.0.0/0`) | `superadmin` / `custom` (`network`) | None |
| `Provision Peer` | Provision Peer Modal | Auto-initializes `wg0.conf` if missing, generates Curve25519 keypair, allocates next `10.8.0.x` IP, hot-syncs `wg0`, saves to `vpn_peers`, and opens QR/config modal (`POST /api/wireguard/peers`) | `superadmin` / `custom` (`network`) | Audit: `VPN_PEER_CREATED` |
| `Copy Full Public Key` (`Copy`) | Peer Table Row | Copies the peer's public key to clipboard | `superadmin` / `custom` (`network`) | None |
| `Show Config` (`Eye`) | Peer Table Row | Loads `GET /api/wireguard/peers/:id/config` and opens QR + `.conf` modal | `superadmin` / `custom` (`network`) | None |
| `Download .conf` (`Download`) | Peer Row / Config Modal | Downloads `<username>-wg0.conf` (`GET /api/wireguard/peers/:id/config?download=true&token=<jwt>`) | `superadmin` / `custom` (`network`) | None |
| `Copy Config` | Config Modal | Copies raw `.conf` text to clipboard | `superadmin` / `custom` (`network`) | None |
| `Revoke` (`Trash2`) → `Revoke & Drop` | Peer Row / Revoke Modal | Strips `[Peer]` block from `/etc/wireguard/wg0.conf`, hot-syncs `wg0` (`wg syncconf`), deletes SQLite record (`DELETE /api/wireguard/peers/:id`) | `superadmin` / `custom` (`network`) | Destructive modal; Audit: `VPN_PEER_REVOKED` |

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Prepare `wg0` on a Fresh VPS & Enable Boot Persistence
1. Open **Firewall & Shield** (`Alt+F`), click **`Open Port`**, select the **`51820 (WireGuard)`** preset (`51820/UDP`), and click **`Open Port`** (also allow UDP `51820` in your cloud provider firewall).
2. Confirm `wireguard-tools` is installed via **Terminal** (`Alt+3`):
   - Ubuntu/Debian: `sudo apt update && sudo apt install -y wireguard-tools iptables`
   - AlmaLinux/RHEL: `sudo dnf install -y epel-release && sudo dnf install -y wireguard-tools iptables`
3. Open **Zero Trust VPN** (`Alt+9` / `Ctrl+9`) and provision your first peer (Workflow 2) — NexusControl automatically creates `/etc/wireguard/wg0.conf` (`0600`), enables `net.ipv4.ip_forward = 1`, and brings `wg0` online.
4. *(Recommended for Reboot Persistence)* In **Terminal** (`Alt+3`), enable the systemd service and persist IP forwarding across reboots:
   ```bash
   echo "net.ipv4.ip_forward=1" | sudo tee /etc/sysctl.d/99-wireguard.conf
   sudo sysctl --system
   sudo systemctl enable wg-quick@wg0
   ```

### Workflow 2: Provision a Peer & Onboard a Phone or Laptop
1. On **Zero Trust VPN** (`Alt+9` / `Ctrl+9`), click **`Provision New Peer`**.
2. Enter a clear **Client Identifier / Username** (e.g., `ops-iphone` or `admin-laptop`).
3. Choose **Tunnel Routing Mode**:
   - Select **`Split Tunnel (10.8.0.0/24)`** if you only want encrypted access to the server (`10.8.0.1`) and internal mesh services.
   - Select **`Full Tunnel (0.0.0.0/0)`** if you want all device traffic routed out through your VPS.
4. Click **`Provision Peer`**. The **WireGuard Peer Configuration** modal opens automatically:
   - **Mobile (iOS / Android):** Open the official WireGuard app → **`+`** → **Create from QR code**, scan the QR code, and toggle the tunnel On.
   - **Desktop (macOS / Windows / Linux):** Click **`Download <username>.conf`** and import the `.conf` file into the WireGuard client (or place it in `/etc/wireguard/` on Linux).
5. Verify connectivity by pinging `10.8.0.1` from the client device or running `sudo wg show wg0` in **Terminal** (`Alt+3`) to observe a live handshake timestamp.

### Workflow 3: Immediately Revoke a Lost or Compromised Device
1. Open **Zero Trust VPN** (`Alt+9` / `Ctrl+9`) and locate the compromised peer row in **Provisioned Client Peers**.
2. Click the rose **Trash** icon on the right side of the row.
3. Confirm the peer label and assigned IP (`10.8.0.x`) in the **Revoke VPN Peer** modal and click **`Revoke & Drop`**.
4. NexusControl strips the peer's `[Peer]` block from `/etc/wireguard/wg0.conf`, executes `wg syncconf wg0 <(wg-quick strip wg0)` to terminate its kernel session immediately without disconnecting other peers, deletes the row from `vpn_peers`, and logs `VPN_PEER_REVOKED` to the SHA-256 audit ledger.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints
All WireGuard endpoints are mounted under `/api/wireguard` behind `auth.authMiddleware` and `auth.requireRole(['superadmin'], 'network')`.

| Method | Endpoint | Auth / Role Middleware | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/wireguard/status` | `authMiddleware` + `requireRole(['superadmin'], 'network')` | Parses `/etc/wireguard/wg0.conf`, checks `wg show wg0`, verifies IPv4 forwarding, and returns `{ configured, active, publicKey, address, listenPort, peerCount, ipForwarding }` |
| `GET` | `/api/wireguard/peers` | `authMiddleware` + `requireRole(['superadmin'], 'network')` | Returns all peers from `vpn_peers` (`id`, `user_id`, `username`, `public_key`, `internal_ip`, `created_at` — omits `client_config`) |
| `POST` | `/api/wireguard/peers` | `authMiddleware` + `requireRole(['superadmin'], 'network')` | Accepts `{ username, user_id?, full_tunnel? }`, initializes `wg0.conf` if needed, generates Curve25519 keys, allocates `10.8.0.x`, hot-syncs `wg0`, returns `{ peer }` including `clientConfig` and `qrCodeDataUrl` (`201 Created`) |
| `GET` | `/api/wireguard/peers/:id/config` | `authMiddleware` + `requireRole(['superadmin'], 'network')` | Returns `{ config }` with `clientConfig` and freshly rendered `qrCodeDataUrl`; when `?download=true`, streams `text/plain` attachment `<username>-wg0.conf` |
| `DELETE` | `/api/wireguard/peers/:id` | `authMiddleware` + `requireRole(['superadmin'], 'network')` | Strips `[Peer]` block from `wg0.conf`, hot-syncs `wg0`, removes `vpn_peers` row |

### 5.2 Data Storage, Filesystem Config & CLI Commands
- **SQLite Table (`/opt/NexusControl/backend/metrics.db`):**
  - `vpn_peers`: `id` (`TEXT PRIMARY KEY`), `user_id`, `username`, `public_key` (`UNIQUE`), `internal_ip` (`UNIQUE`), `created_at` (`INTEGER`), `client_config` (`TEXT`).
- **Host Server Config (`/etc/wireguard/wg0.conf`, overrideable via `WIREGUARD_CONFIG_PATH`, mode `0600`, dir `0700`):**
  - `Address = 10.8.0.1/24`, `ListenPort = 51820`, `SaveConfig = false`.
  - `PostUp` / `PostDown`: Dynamically injects `iptables -I FORWARD 1 -i wg0 -j ACCEPT`, `iptables -I FORWARD 1 -o wg0 -j ACCEPT`, `iptables -t nat -A POSTROUTING -o $(ip route ls default | awk '{print $5}' | head -n 1) -j MASQUERADE`, and `ip6tables` forwarding rule.
- **Generated Client Profile Template (`.conf`):**
  ```ini
  [Interface]
  PrivateKey = <CLIENT_CURVE25519_PRIVATE_KEY>
  Address = 10.8.0.x/32
  DNS = 1.1.1.1, 8.8.8.8

  [Peer]
  PublicKey = <SERVER_CURVE25519_PUBLIC_KEY>
  Endpoint = <ENDPOINT_HOST>:51820
  AllowedIPs = 10.8.0.0/24   # or 0.0.0.0/0 for Full Tunnel
  PersistentKeepalive = 25
  ```
  - **Endpoint Resolution Order (`getHostEndpoint()`):** `process.env.WIREGUARD_ENDPOINT` → `process.env.PUBLIC_IP` → `curl -sS --max-time 3 ifconfig.me` → fallback `127.0.0.1`.
- **CLI Commands (`backend/wireguardEngine.js`):**
  - Keypair generation: `wg genkey` + `wg pubkey` (passed via `stdin`, never CLI argv; falls back to native Node.js `crypto.generateKeyPairSync('x25519')`).
  - Live interface hot-sync: `bash -c "wg syncconf wg0 <(wg-quick strip wg0)"` (`5s` timeout), falling back to `wg-quick up wg0`.
  - Live interface status check: `wg show wg0`.
  - IPv4 forwarding check/enable: reads/writes `/proc/sys/net/ipv4/ip_forward` (fallback `sysctl -w net.ipv4.ip_forward=1`).
- **Audit Log Events (`auditLogger.logEvent`):**
  - `VPN_PEER_CREATED` — `targetResource: <publicKey>`, payload `{ peerId, userId, username, internalIp, publicKey, fullTunnel }`.
  - `VPN_PEER_REVOKED` — `targetResource: <publicKey>`, payload `{ peerId, username, publicKey }`.

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Strict SuperAdmin-Only Access:** Both navigation and `/api/wireguard/*` routes require `superadmin` (or explicit `custom` FGAC `network` module), preventing `operator` and `viewer` accounts from reading client private keys or provisioning tunnels.
- **Strict File Permissions & Zero-Arg Key Handling:** `/etc/wireguard` is created with `0700` and `/etc/wireguard/wg0.conf` is written with `0600` (root-only). `wg pubkey` receives the private key via `stdin` (`input`), never in process arguments visible via `ps`, and audit logs record only public keys—never private keys.
- **Zero-Downtime Peer Synchronization:** `SaveConfig = false` combined with `wg syncconf wg0 <(wg-quick strip wg0)` ensures adding or revoking a peer never drops existing VPN sessions or overwrites comments in `wg0.conf`.
- **Duplicate & Exhaustion Protection:** `allocateNextIp()` cross-checks both `/etc/wireguard/wg0.conf` and `vpn_peers` (enforcing `UNIQUE` constraints on `internal_ip` and `public_key`) and raises a clear error if all `253` addresses (`10.8.0.2–254`) are exhausted.

### 6.2 Common Issues & Resolutions
| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| Client connects locally, but no handshake occurs (`wg show wg0` shows no `latest handshake`) | UDP port `51820` is blocked by UFW/firewalld or cloud security group, OR `Endpoint` resolved to `127.0.0.1` | Open **`51820/UDP`** in **Firewall & Shield** (`Alt+F`) and your cloud provider firewall. If `.conf` shows `Endpoint = 127.0.0.1:51820`, set `WIREGUARD_ENDPOINT=<your-vps-ip-or-domain>` in `/opt/NexusControl/backend/.env`, restart `nexuscontrol`, and re-provision the peer. |
| Handshake succeeds, `10.8.0.1` is reachable, but Full Tunnel (`0.0.0.0/0`) has no internet access | `net.ipv4.ip_forward` is `0`, `iptables` NAT `MASQUERADE` rule failed, or host firewall drops `FORWARD` packets | Verify `IPv4 Forwarding` card reads `ENABLED (sysctl 1)`. On UFW hosts, ensure `DEFAULT_FORWARD_POLICY="ACCEPT"` in `/etc/default/ufw` (or allow `wg0` forwarding) and confirm `iptables` is installed. |
| Large web pages or SSH sessions stall/hang over WireGuard (small pings work) | Path MTU / MSS fragmentation over PPPoE, cellular, or cloud encapsulations | Add `MTU = 1280` (or `1380`) under `[Interface]` in the client's WireGuard `.conf` profile and reconnect. |
| `wg0` does not come back up after a VPS reboot | `wg-quick@wg0.service` systemd unit is not enabled | Run `sudo systemctl enable wg-quick@wg0` and persist `net.ipv4.ip_forward=1` in `/etc/sysctl.d/99-wireguard.conf` via **Terminal** (`Alt+3`). |
| `wg` / `wg-quick` command missing on host | `wireguard-tools` package is not installed | Install `wireguard-tools` (`apt install -y wireguard-tools` on Ubuntu/Debian or `dnf install -y wireguard-tools` on AlmaLinux/RHEL), then run `sudo wg-quick up wg0`. |
| `WireGuard IP address exhaustion: No available IPs in 10.8.0.0/24 subnet` | All `253` peer slots (`10.8.0.2–254`) are allocated | Revoke unused/stale peer profiles to immediately recycle their IP addresses. |
