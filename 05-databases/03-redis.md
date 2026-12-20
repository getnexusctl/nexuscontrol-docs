# Redis Cache Manager

- **NexusControl Version:** `v1.16.7`
- **Route / Tab ID:** `redis` (Alias: `cache`)
- **Keyboard Shortcut:** `Alt+R` (or Spotlight `Cmd/Ctrl + K` → *Redis Cache*)
- **Category:** `05-databases` — Managed Data Stores

---

## 1. Overview & Access Control

The **Redis Cache Manager** is NexusControl's real-time in-memory telemetry monitor, non-blocking `SCAN`-based keyspace browser, structured multi-type key/TTL editor, raw `INFO` inspector, and interactive Redis command console.

Under the hood, NexusControl connects directly over TCP using the native Node.js **`ioredis`** client (`^6.0.0`) rather than spawning `redis-cli` subprocesses—eliminating shell-interpolation risks and enabling pipelined `TYPE` + `TTL` lookups. Connection parameters default to `127.0.0.1:6379` and can be customized via `/opt/NexusControl/backend/.env` (`REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`). Any Redis-protocol-compatible local server (**Redis** 6/7/8 or **Valkey**) is supported seamlessly.

### Runtime Prerequisites
- Local `redis-server` (or `valkey-server`) installed and listening on TCP `127.0.0.1:6379` (or the host/port defined by `REDIS_HOST` and `REDIS_PORT`).
- If `requirepass` is enabled in Redis, set `REDIS_PASSWORD=<password>` in `/opt/NexusControl/backend/.env` and restart `nexuscontrol`. *(Note: Unix domain sockets and Redis 6+ non-default ACL usernames are not configured by `redisEngine.js`; it authenticates with TCP + optional `REDIS_PASSWORD` against the `default` user.)*
- Service Start/Stop/Restart is managed from **Overview → Services** or host `systemctl` (`redis-server` on Debian/Ubuntu, `redis` on AlmaLinux/RHEL); installation/auditing is also surfaced in the **Optimization Wizard** (`Alt+W`).

| Property | Value |
| --- | --- |
| **Primary Purpose** | Live Redis `INFO` telemetry (5s polling), non-blocking `SCAN` keyspace exploration, CRUD + TTL editing for `string`/`hash`/`list`/`set`/`zset`, raw interactive CLI console, and confirmed `FLUSHDB`/`FLUSHALL` cache eviction |
| **Allowed Roles (RBAC)** | UI Navigation: `superadmin`, `operator`, `viewer`, `custom` |
| **Granular Policy (FGAC)** | Sidebar visibility checks `granular_policies.modules.redis` for `custom` users (`navigation.js`). |
| **Read vs. Write Permissions** | **Important `v1.16.7` Security Note:** `/api/redis` is mounted behind `auth.authMiddleware` (`server.js`), and `redisRouter.js` does **not** currently attach `requireRole(...)` middleware to individual write/flush/CLI endpoints. Any authenticated user with a valid panel JWT (including `viewer`) who accesses `/api/redis/*` can invoke mutations, `POST /api/redis/cli`, and `POST /api/redis/flush`. Restrict untrusted accounts accordingly and monitor `REDIS_FLUSH` events in the **Audit Log** (`Alt+6`). |
| **License Tier & Behavior** | Ungated across all license tiers and trial states; governed by JWT authentication. |
| **OS Compatibility** | **Debian/Ubuntu:** `apt-get install -y redis-server`, config at `/etc/redis/redis.conf`, service `redis-server`. **AlmaLinux/RHEL:** `dnf install -y redis`, config at `/etc/redis.conf`, service `redis`. |

---

## 2. Interface Layout (Section-by-Section)

All cards, tables, and modals support Light Mode (`bg-white`, `border-zinc-200`, `text-zinc-900`) and Dark Mode (`dark:bg-zinc-950`, `dark:border-zinc-800/80`, `dark:text-zinc-100`) with purple (`#9333EA`) primary accents and emerald/amber/rose status semantics.

### 2.1 Graceful Fallback Screen (`RedisManager`)
When `GET /api/redis/status` returns HTTP `503` (`code: 'REDIS_INACTIVE'`), NexusControl renders a centered fallback card titled **`Redis is not active on this VPS`**, noting that no responsive service was detected on `127.0.0.1:6379`, with two action buttons:
- **`Retry Connection`** — Re-probes `/api/redis/status`.
- **`Open Optimization Wizard`** — Navigates to `wizard` (`Alt+W`) to audit or install Redis.

### 2.2 Module Header & Sub-Tab Bar (`RedisManager`)
- **Identity & Live Badges:** Purple lightning icon, title **`Redis & Key-Value Cache Engine`**, pulsing emerald version pill (`v<version>`, fallback `v7.x`), and server mode pill (`standalone`, `cluster`, or `sentinel`; hidden on `< sm` mobile widths).
- **Header Controls (wrap cleanly on mobile):**
  - **`Live 5s` / `Live Off`:** Toggles automatic 5-second polling of `GET /api/redis/status` (on by default; automatically paused if Redis is inactive).
  - **Refresh Icon (`Refresh status`):** Forces an immediate telemetry refresh.
  - **`Flush Cache` (Rose Button):** Opens `FlushModal` for confirmed `FLUSHDB` or `FLUSHALL`.
- **3 Horizontally Scrollable Sub-Tabs:**
  1. **`Keyspace Browser`** *(default)* — Shows a live `total_keys` counter pill summed across all logical databases reported in `INFO keyspace`.
  2. **`Interactive CLI`** — Raw command console.
  3. **`Raw INFO / Telemetry`** — Full parsed `INFO` section explorer.

### 2.3 Live Telemetry KPI Strip (`RedisDashboard`)
Rendered directly beneath the module header across all sub-tabs in a responsive 4-card grid (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`):
1. **`RAM Consumption`:** Displays `used_memory_human` alongside `/ Peak <used_memory_peak_human>`, plus `Frag. Ratio: <mem_fragmentation_ratio>` and an `In-Memory` badge.
2. **`Hit Rate`:** Displays computed cache hit ratio (`hits / (hits + misses) * 100`, 1 decimal place), total hit count, an animated emerald progress bar (`0–100%`), and footer breakdown (`<hits> hits` vs. `<misses> misses`).
3. **`Client Concurrency`:** Displays `connected_clients`, `Blocked: <blocked_clients>`, and a pulsing emerald `Active` indicator.
4. **`Throughput`:** Displays `instantaneous_ops_per_sec` (`ops/sec`), `Uptime: <uptime_days>d`, and total uptime hours (`floor(uptime_seconds / 3600)h total`).

*(Note: `maxmemory`, `maxmemory_human`, `maxmemory_policy`, and `evicted_keys` are available under the **`Raw INFO / Telemetry`** tab in the `# memory` and `# stats` cards.)*

### 2.4 Sub-Tab 1: Keyspace Browser (`KeyspaceBrowser`, `NewKeyModal`, `KeyEditorModal`) {#keyspace-browser}
- **Control Bar:**
  - Debounced (`350ms`) glob pattern filter input (`Filter keys (e.g. user:*, session:*, cache:*)...`, defaults to `*`) with a quick `×` reset button.
  - **`Rescan`** button (restarts `SCAN` from cursor `0` with the active pattern).
  - **`New Key`** purple CTA (opens `NewKeyModal`).
- **Keyspace Catalog Table (`overflow-x-auto`):**
  - Header bar displays `Keyspace Catalog`, `<N> loaded` badge, and `SCAN match: <pattern>`.
  - Columns: **`Key Name`** (truncated on mobile, clickable row to open `KeyEditorModal`), **`Type`** (color-coded uppercase pill: `string` emerald, `hash` purple, `list` blue, `set` amber, `zset` rose, `stream`/other zinc), **`TTL`** (human-formatted countdown: `Persistent (No TTL)` for `-1`, rose `Expired` for `-2`, bold amber `<N>s` under 60s, `Xm Ys`, `Xh Ym`, or `Xd Yh`), and **`Actions`** (1-click **Copy key name** button + chevron).
  - **Cursor Pagination Footer:** Displayed whenever Redis returns a non-zero `SCAN` cursor (`cursor !== '0'`), showing **`Load More Keys (Cursor: <cursor>)`** to append the next batch of up to `100` scanned entries.
  - *Logical DB Note:* The `Keyspace Browser` operates on the active logical database of the shared `ioredis` connection (default `db0`); there is no separate `db0`–`db15` dropdown selector in the header. You can switch the connection's active logical DB via `SELECT <dbIndex>` in the **`Interactive CLI`** tab.
- **Key Inspector & Editor Modal (`KeyEditorModal`):**
  - Displays key name (with copy icon), data type badge, and current TTL.
  - **Time To Live (TTL) Expiration Panel:** Numeric seconds input plus 4 one-click presets: **`Persist (-1)`**, **`1h`** (`3600`), **`24h`** (`86400`), and **`7d`** (`604800`).
  - **Type-Specific Structured Editors:**
    - **`string`:** 10-row monospace textarea with a **`Format JSON`** pretty-printer button.
    - **`hash`:** Dynamic field/value input pairs (`Add Field` / remove `-`).
    - **`list`:** Zero-indexed element rows (`Push Element` / remove `-`).
    - **`set`:** Unique member rows (`Add Member` / remove `-`).
    - **`zset`:** Numeric `Score` + `Member string` rows (`Add Member` / remove `-`).
  - Footer: **`Delete Key`** (rose, prompts browser `window.confirm`), **`Cancel`**, and **`Save Key`**.

### 2.5 Sub-Tab 2: Interactive CLI (`RedisConsole`) {#interactive-cli}
- **Quick Commands Bar:** Six 1-click diagnostic chips (**`PING`**, **`DBSIZE`**, **`INFO memory`**, **`INFO stats`**, **`CLIENT LIST`**, **`TIME`**) plus a **`Clear`** output button.
- **Terminal Window (`h-[520px]`, dark `#0e0e11` surface in both themes):**
  - Header showing traffic-light dots and `redis-cli — 127.0.0.1:6379` (`interactive session`).
  - Scrollable output formatted identically to `redis-cli`: `(nil)`, `(integer) N`, `"string"`, numbered list elements `1) "..."`, `(empty list or set)`, and rose `(error) ...` messages.
  - Prompt row (`127.0.0.1:6379>`) with **`Enter`** execution and **`ArrowUp` / `ArrowDown`** command history navigation.

### 2.6 Sub-Tab 3: Raw INFO / Telemetry (`RedisManager`) {#redis-telemetry}
- Displays **`Redis Engine Specifications & INFO Dump`** with a `<N> sections parsed` counter.
- Responsive 2-column grid (`grid-cols-1 md:grid-cols-2`) of scrollable monospace cards for every `# <section>` returned by Redis `INFO` (`# server`, `# clients`, `# memory`, `# persistence`, `# stats`, `# replication`, `# cpu`, `# errorstats`, `# cluster`, `# keyspace`, etc.).

---

## 3. Functions, Controls & Tools Reference

| Control / Tool | Location | Action Performed | Required Role | Confirmation / Audit |
| --- | --- | --- | --- | --- |
| `Live 5s` / `Live Off` | Module Header | Enables or pauses 5-second polling of `GET /api/redis/status` | Any authenticated JWT (`superadmin`/`operator`/`viewer`/`custom`) | None |
| `Refresh` (`RefreshCw`) | Module Header | Manually fetches `GET /api/redis/status` | Any authenticated JWT | None |
| `Flush Cache` → `Execute FLUSHDB` / `FLUSHALL` | Module Header → `FlushModal` | Executes `FLUSHDB` (`target=db`) or `FLUSHALL` (`target=all`) via `POST /api/redis/flush` | Any authenticated JWT *(no `requireRole` gate in `v1.16.7`)* | Requires typing **`FLUSH`** (case-insensitive); Audit: **`REDIS_FLUSH`** (`WARNING`) |
| Pattern Search Input (`*`) & `Rescan` | `Keyspace Browser` | Runs non-blocking `SCAN <cursor> MATCH <pattern> COUNT 100` (`350ms` debounce) + pipelined `TYPE` and `TTL` (`GET /api/redis/keys`) | Any authenticated JWT | None |
| `Load More Keys (Cursor: <N>)` | `Keyspace Browser` Footer | Continues `SCAN` from returned cursor and appends keys without blocking Redis | Any authenticated JWT | None |
| `New Key` → `Create Key` | `Keyspace Browser` → `NewKeyModal` | Validates key name & JSON/CSV format per type (`string`, `hash`, `list`, `set`, `zset`), writes key + TTL via `POST /api/redis/keys`, and opens it in `KeyEditorModal` | Any authenticated JWT | Modal form; no audit event |
| Key Row Click → `Save Key` | `Keyspace Browser` → `KeyEditorModal` | Loads value (`GET /api/redis/keys/:key`) and updates value + TTL (`EXPIRE` or `PERSIST` for `-1`) via `PUT /api/redis/keys/:key` | Any authenticated JWT | Modal form; no audit event |
| `Format JSON` | `KeyEditorModal` (`string`) | Pretty-prints valid JSON strings with 2-space indentation in place | Any authenticated JWT | Toast feedback only |
| `Persist (-1)` / `1h` / `24h` / `7d` | `KeyEditorModal` (TTL Panel) | Sets TTL input to `-1`, `3600`, `86400`, or `604800` seconds (applied on `Save Key`) | Any authenticated JWT | Applied on save |
| `Delete Key` | `KeyEditorModal` Footer | Deletes key via `DELETE /api/redis/keys/:key` (`DEL`) | Any authenticated JWT | Browser `window.confirm`; no audit event |
| Quick Command Chips & CLI Input | `Interactive CLI` | Parses quoted arguments and runs `redis.call(cmd, ...args)` via `POST /api/redis/cli` | Any authenticated JWT | No confirmation or command blocklist; no audit event |

### How Non-Blocking `SCAN` Pagination Works
`GET /api/redis/keys` **never** calls `KEYS *` (which blocks Redis's single-threaded event loop in $O(N)$ time). Instead:
1. It executes `SCAN <cursor> MATCH <pattern> COUNT <count>` (default `cursor=0`, `pattern=*`, `count=100`).
2. For the returned batch of keys, it opens a single **`ioredis` pipeline** sending `TYPE <key>` and `TTL <key>` for every key in one network round-trip.
3. It returns `{ cursor: nextCursor, keys: [{ key, type, ttl }, ...] }`. While `nextCursor !== '0'`, the UI displays **`Load More Keys`** so operators can page through millions of keys safely.

---

## 4. Common Workflows (Step-by-Step)

### Workflow 1: Inspect Memory Pressure, Fragmentation & Cache Hit Rate Under Load
1. Press **`Alt+R`** (or select **Redis Cache** under **Data & Cache**) and verify **`Live 5s`** is active in the top-right header.
2. Check the 4 KPI cards at the top:
   - **`RAM Consumption`:** Compare current RAM against `Peak` and review **`Frag. Ratio`** (values consistently `> 1.5` indicate allocator fragmentation; `< 1.0` indicates OS swapping).
   - **`Hit Rate`:** Monitor the percentage bar and `hits` vs. `misses` counters (a sudden drop in hit rate with rising misses often signals overly aggressive TTLs or key evictions).
   - **`Client Concurrency` & `Throughput`:** Check for spikes in `Blocked` clients (`BLPOP`/`BRPOP` stalls) or unexpected `ops/sec`.
3. Switch to the **`Raw INFO / Telemetry`** tab and inspect:
   - **`# memory`:** Verify `maxmemory_human` and `maxmemory_policy` (e.g., `allkeys-lru` vs. `noeviction`).
   - **`# stats`:** Check `evicted_keys` and `expired_keys`.
   - **`# keyspace`:** Inspect per-database key counts and `expires` ratios (`db0`, `db1`, etc.).

### Workflow 2: Locate a Session or Cache Key, Inspect Its Payload & Adjust TTL or Delete
1. Open the **`Keyspace Browser`** tab.
2. In the pattern input (`Filter keys...`), type a glob pattern such as `session:*` or `user:42:*`. After `350ms`, NexusControl runs `SCAN 0 MATCH session:* COUNT 100` automatically.
3. If your target key is not in the first batch and **`Load More Keys (Cursor: ...)`** appears at the bottom, click it to scan subsequent cursor batches.
4. Click the target key row to open **`KeyEditorModal`**.
5. For JSON-encoded strings, click **`Format JSON`** to inspect fields cleanly.
6. To extend or remove expiration:
   - Click a quick TTL preset (**`Persist (-1)`**, **`1h`**, **`24h`**, **`7d`**) or enter a custom number of seconds, then click **`Save Key`**.
7. To invalidate the single entry immediately, click **`Delete Key`** and confirm the prompt.

### Workflow 3: Safely Flush a Single Logical Database (`FLUSHDB`) Without Affecting Other DBs
1. *(Optional, if flushing a DB other than `db0`)* Switch to **`Interactive CLI`**, run `INFO keyspace` to confirm which DB indexes hold keys (e.g., `db0`, `db1`), and run `SELECT 1` to point the active connection at `db1`.
2. Click **`Flush Cache`** in the top-right module header to open **`FlushModal`**.
3. Ensure **`FLUSHDB`** (`Current DB only`) is selected—**not** `FLUSHALL` (`All databases (0-15)`).
4. Type **`FLUSH`** into the confirmation field and click **`Execute FLUSHDB`**.
5. Verify the warning toast appears, `total_keys` drops accordingly, and **`REDIS_FLUSH`** (`targetResource: FLUSHDB`) is recorded in the **Audit Log** (`Alt+6`).
6. *(If you switched DB in Step 1)* Run `SELECT 0` in **`Interactive CLI`** to return the shared connection back to `db0`.

---

## 5. Technical Reference (API, Streams & System Internals)

### 5.1 REST Endpoints

Mounted at `/api/redis` in `/opt/NexusControl/backend/server.js` behind `auth.authMiddleware`. Every route also runs `ensureRedis`, which returns HTTP `503` (`code: 'REDIS_INACTIVE'`) if the `ioredis` client cannot reach Redis.

| Method | Endpoint | Middleware | Polling | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/redis/status` | `authMiddleware`, `ensureRedis` | `5s` (toggleable) | Runs `INFO`, parses all sections via `infoToJSON()`, computes `hit_rate` and `total_keys`, and returns `{ active, telemetry, raw_info }` |
| `GET` | `/api/redis/keys` | `authMiddleware`, `ensureRedis` | On demand (`350ms` search debounce) | Non-blocking `SCAN <cursor> MATCH <pattern> COUNT <count>` (`default: 0, *, 100`) + pipelined `TYPE` & `TTL` |
| `GET` | `/api/redis/keys/:key` | `authMiddleware`, `ensureRedis` | On demand | Reads key `TYPE`, `TTL`, and typed value (`GET`, `HGETALL`, `LRANGE 0 -1`, `SMEMBERS`, `ZRANGE 0 -1 WITHSCORES`, `XREVRANGE + - COUNT 100` for `stream`, `DUMP` fallback); `404` if `type === 'none'` |
| `POST` | `/api/redis/keys` | `authMiddleware`, `ensureRedis` | On demand | Creates a key (`{ key, type, value, ttl }`) and applies `EXPIRE` (`ttl > 0`) or `PERSIST` (`ttl === -1`) |
| `PUT` | `/api/redis/keys/:key` | `authMiddleware`, `ensureRedis` | On demand | Updates an existing key's value and/or TTL (`SET`, or `DEL` + `HSET`/`RPUSH`/`SADD`/`ZADD` for collections, then `EXPIRE`/`PERSIST`) |
| `DELETE` | `/api/redis/keys/:key` | `authMiddleware`, `ensureRedis` | On demand | Deletes a key via `DEL` |
| `POST` | `/api/redis/flush` | `authMiddleware`, `ensureRedis` | On demand | Runs `FLUSHDB` (`target=db`, default) or `FLUSHALL` (`target=all`) and writes a `REDIS_FLUSH` audit record |
| `POST` | `/api/redis/cli` | `authMiddleware`, `ensureRedis` | On demand | Parses `{ command }` with quote/escape-aware `parseCommandLine()` and executes `redis.call(cmd.toLowerCase(), ...args)` |

### 5.2 Client Driver, Configuration Files & Audit Events
- **Driver:** `ioredis` `^6.0.0` (`/opt/NexusControl/backend/redisEngine.js`), single shared lazy-connected client (`connectTimeout: 3000ms`, `commandTimeout: 5000ms`, `maxRetriesPerRequest: 1`, `enableOfflineQueue: false`, max 3 reconnect attempts at `2000ms`). Zero child processes or shell calls are spawned.
- **Environment Variables (`/opt/NexusControl/backend/.env`):**
  - `REDIS_HOST` (default `127.0.0.1`)
  - `REDIS_PORT` (default `6379`)
  - `REDIS_PASSWORD` (optional `requirepass` secret)
- **Host Redis Config Paths:**
  - Debian/Ubuntu: `/etc/redis/redis.conf` (service: `redis-server`)
  - AlmaLinux/RHEL: `/etc/redis.conf` (service: `redis`)
- **Audit Log Events (`backend/redisRouter.js` → SHA-256 hash-chained ledger):**
  - `REDIS_FLUSH` (`WARNING`) — `targetResource: 'FLUSHDB'` or `'FLUSHALL'`, `payload: { target }`.

---

## 6. Safety Guardrails & Troubleshooting

### 6.1 Built-In Safety Guardrails
- **Non-Blocking Key Iteration:** `GET /api/redis/keys` strictly uses `SCAN` with cursor pagination (`COUNT 100`) and pipelined `TYPE`/`TTL` calls rather than `KEYS *`, protecting production latency.
- **Two-Step Flush Confirmation:** `FlushModal` defaults to the narrower `FLUSHDB` scope, warns of irreversible eviction, requires typing **`FLUSH`** before enabling execution, and logs `REDIS_FLUSH` (`WARNING`) to the tamper-evident audit ledger.
- **Graceful Degradation & Timeouts:** `ioredis` enforces `3s` connect and `5s` command timeouts with `enableOfflineQueue: false`, preventing slow or absent Redis instances from hanging the Node.js backend or consuming memory on queued commands.
- **Key Deletion Confirmation:** `KeyEditorModal` prompts a browser confirmation dialog before sending `DELETE /api/redis/keys/:key`.
- **Operational Cautions in `v1.16.7`:**
  - **Unfiltered Interactive CLI:** `POST /api/redis/cli` passes any parsed command to `redis.call()` without a denylist—avoid running `KEYS *`, `MONITOR` (times out after 5s), `DEBUG SLEEP`, `SHUTDOWN`, or unreviewed `CONFIG SET` on production instances.
  - **Shared Connection DB State:** Running `SELECT <n>` in `Interactive CLI` changes the active logical database on the backend's shared `ioredis` client for subsequent Keyspace Browser and `FLUSHDB` calls until switched back (`SELECT 0`).
  - **Collection Save Replacement:** Updating a `hash`, `list`, `set`, or `zset` in `KeyEditorModal` performs `DEL` followed by `HSET`/`RPUSH`/`SADD`/`ZADD`. On high-concurrency hot keys, prefer atomic field commands (`HSET`, `LPUSH`, `SADD`, `ZADD`) in **`Interactive CLI`**.
  - **RBAC Caveat:** Because `redisRouter.js` currently checks only `authMiddleware`, avoid issuing panel logins to untrusted `viewer` accounts if Redis contains sensitive session tokens or queues.

### 6.2 Common Issues & Resolutions

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| **`Redis is not active on this VPS` (`503 REDIS_INACTIVE`)** | `redis-server` is not installed, stopped, or bound to a different host/port than `127.0.0.1:6379`. | Install/start the daemon (`sudo systemctl enable --now redis-server` on Debian/Ubuntu or `sudo systemctl enable --now redis` on AlmaLinux/RHEL), or configure `REDIS_HOST` and `REDIS_PORT` in `/opt/NexusControl/backend/.env` and restart `nexuscontrol`. |
| **`NOAUTH Authentication required`** | Redis has `requirepass` configured in `redis.conf`, but `REDIS_PASSWORD` is unset or mismatched in NexusControl's environment. | Add `REDIS_PASSWORD=<your_redis_password>` to `/opt/NexusControl/backend/.env`, restart `nexuscontrol` (`sudo systemctl restart nexuscontrol`), and click **`Retry Connection`**. |
| **`OOM command not allowed when used memory > 'maxmemory'`** | Redis has reached its configured `maxmemory` ceiling while `maxmemory-policy` is set to `noeviction`. | Inspect `# memory` under **`Raw INFO / Telemetry`**. Either raise `maxmemory` or set an eviction policy (e.g., `maxmemory-policy allkeys-lru` for pure caches) in `/etc/redis/redis.conf` (or `/etc/redis.conf`), or test live via `CONFIG SET maxmemory-policy allkeys-lru` in **`Interactive CLI`** (then persist to `redis.conf` / `CONFIG REWRITE`), or flush stale keys. |
| **Remote clients receive `DENIED Redis is running in protected mode`** | Redis is bound to `127.0.0.1` with `protected-mode yes` (the secure default). | Keep Redis bound to `127.0.0.1` and never expose TCP `6379` to the public internet. For multi-host access, bind to your **Zero Trust VPN (WireGuard)** interface IP (`Alt+9`), enforce `requirepass`, and restrict `6379/tcp` in **Firewall & Shield** (`Alt+F`). |
| **`SCAN` returns 0 keys even though `total_keys > 0`** | Keys exist in a different logical DB (e.g., `db1`) while the browser scans `db0`, or the glob pattern is too restrictive (missing trailing `*`). | Check `# keyspace` in **`Raw INFO / Telemetry`** to see which `db<N>` holds keys. Note that `SCAN` with a restrictive pattern can return an empty batch with a non-zero cursor—click **`Load More Keys (Cursor: ...)`** or broaden the glob (e.g., `prefix:*`). |
| **Cannot edit a `stream` key in `KeyEditorModal`** | `GET /api/redis/keys/:key` reads `stream` entries (`XREVRANGE + - COUNT 100`), but `KeyEditorModal` renders visual editors only for `string`, `hash`, `list`, `set`, and `zset`. | Inspect and manage Redis Streams directly in **`Interactive CLI`** using `XINFO STREAM <key>`, `XRANGE <key> - + COUNT 20`, `XADD`, and `XTRIM`. |
