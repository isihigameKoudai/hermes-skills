---
name: hermes-remote-backend
description: "Use when Hermes runs on a remote VPS backend, not locally."
version: 1.0.0
author: Hermes Agent
license: MIT
metadata:
  hermes:
    tags: [hermes, remote, vps, ssh-backend, desktop, file-delivery, gateway, split-runtime]
---

# Hermes Remote Backend (VPS + remote desktop)

Operating Hermes with the **agent/gateway on a VPS** and a **desktop client (or SSH) on another machine**. This is the user's stable setup: Hermes runs on a VPS; the desktop app on a Mac connects remotely (typically over Tailscale).

The generic `hermes-agent` skill covers config/theming/spawning across all surfaces. This skill covers the *split-brain* concerns unique to a remote backend: where tools actually execute, and why file delivery sometimes fails.

## When to Use

- The user asks about a VPS-hosted Hermes + remote desktop/SSH topology, or "can the backend touch my local files?".
- A delivered file fails to download with `Couldn't fetch ... from the gateway`.
- You need to reason about *where* terminal/file tools execute in a remote setup.
- The user is installing or verifying a plugin that has both a Python backend and a Desktop widget (see the "Installing plugins" section).

## Mental model: two kinds of "connected" — do not conflate

| Concept | What it does | Where tools run |
|---|---|---|
| **Desktop → remote backend connection** | The Electron app streams the agent UI over a WebSocket (`/api/ws`) to the VPS gateway. UI only. | **On the backend (VPS).** Mac files are untouched. |
| **Tool execution location** | Set by `terminal.backend` on the machine running the agent. | Backend setting decides. |
| **Bot Screen (GUI streaming)** | Desktop-only: each bot gets an Xfce desktop on a **headless Linux gateway**, streamed over TigerVNC into the Desktop app with human takeover. | On the backend. This is *watching the bot's screen* — unrelated to remote-brain/remote-hands. |
| **TUI remote-attach** | Does **not** exist. `hermes --tui` always bootstraps a local runtime against local `~/.hermes`. | N/A |

Connecting the desktop to a remote backend does **not** give the agent access to local Mac files. `read_file`/`write_file`/`terminal`/`patch`/`search_files` all execute on whatever `terminal.backend` resolves to.

## "Remote brain, local hands" (split-runtime) is NOT implemented

The user repeatedly wants: VPS keeps skills/memory/reasoning, but terminal/file/browser tools run on the local Mac. This is **"split-runtime"** and it is **not yet natively supported**:

- GitHub issue [#18715](https://github.com/NousResearch/hermes-agent/issues/18715) "Support remote Hermes agent with local tool execution".
- PR #21223 only *documented* server-side execution; the actual split-runtime PR [#63966](https://github.com/NousResearch/hermes-agent/pull/63966) is still open.

Do not claim it's supported. Do not promise a config that makes it work natively.

### TUI remote-attach is also not shipped

The user also wants to *use VPS skills/memory from the terminal TUI* on the Mac. Same family of gap: there is **no** `hermes --tui --gateway <url>` and no user-facing `HERMES_TUI_GATEWAY_URL`. That env var is **internal dashboard wiring only** — the dashboard's Chat tab spawns an embedded TUI child and injects the var so it attaches to the dashboard's own loopback `/api/ws`. Pointing it at `hermes gateway` / the api_server returns 404 (the api_server deliberately does not serve `/api/ws`; it's the model-backend surface).

The TUI gateway **wire protocol exists** (`tui_gateway/ws.py`, WebSocket JSON-RPC — prompt.submit, session.*, approvals, streaming, reconnect) but the shipped client has no remote transport, so it's a thin-client feature request (open, awaiting maintainer decision), not a config you can set today.

**Current working answers for "use VPS brain from a terminal":**
- `ssh` into the VPS and run `hermes --tui` there under tmux — works, but file/terminal tools then act on the **VPS filesystem**, not the Mac. (This is the reverse of the "remote brain, local hands" wish — it's "remote brain, remote hands".)
- **Desktop app remote-gateway connection** (Settings → Gateways → remote/SSH/Cloud) already works and keeps skills/memory/sessions on the VPS. If terminal-TUI isn't strictly required, this is the shipped path.

Before answering "can I use the VPS brain from here", check the three notions above — remote-gateway UI, split-runtime, Bot Screen — the user conflates them.

### Workaround: SSH terminal backend in *reverse* direction

`terminal.backend: ssh` is designed as "agent local, commands remote", but pointing it *back* at the Mac gives VPS-brain + Mac-hands:

```yaml
terminal:
  backend: ssh
  ssh_host: <Mac Tailscale IP>
  ssh_user: <mac username>
  ssh_port: 22
  ssh_key: /root/.ssh/id_ed25519
  cwd: /Users/<macuser>/workspace   # path ON the Mac
  persistent_shell: true
```

Requirements: Mac **Remote Login** enabled (System Settings → General → Sharing → Remote Login), passwordless SSH key auth, and reachability (use **Tailscale**/WireGuard, not public exposure). Env-var form also works: `TERMINAL_SSH_HOST`, `TERMINAL_SSH_USER`.

**Caveat:** the SSH backend treats the remote as a sandbox and pushes `~/.hermes/` state (credentials, skills, cache) into it during the session ("Remote-to-Host State Sync on Teardown"). In reverse direction this can copy VPS credentials onto the Mac — verify with a read-only command first, and mind what you expose.

**Verify, don't assume:** `terminal` definitely routes over SSH; confirm `read_file`/`write_file`/`patch` follow the same backend with a `pwd` + small-file write test before trusting it for a real job.

## Installing plugins that have a backend + desktop widget (split-runtime)

Most plugins ship two halves: a Python backend under `<HERMES_HOME>/plugins/<name>/` (loaded by the gateway at process start) and a Desktop widget under `<HERMES_HOME>/desktop-plugins/<name>/plugin.js` (read by Electron on the app machine). A plugin's `./install.sh` installs **both halves onto the machine it runs on** — it has no notion of the split.

In split-runtime (VPS gateway + Mac desktop):
- Run the installer **on the VPS** (via SSH) — that lands the backend beside the gateway, which is correct. But it also strands the widget on the VPS.
- Then **scp the widget half to the Mac**, because Electron reads it there, not from the VPS:
  `mkdir -p ~/.hermes/desktop-plugins/<name> && scp hermes@<vps>:/home/hermes/.hermes/desktop-plugins/<name>/plugin.js ~/.hermes/desktop-plugins/<name>/plugin.js`
  (copy `version.json` too if the plugin writes one — it drives the widget's update self-check).
- Restart **both halves independently**. Restarting the desktop app reloads only the widget; the Python backend mounts at gateway process start, so the VPS gateway must be restarted separately (systemd / however it's managed). A Mac app restart alone does NOT restart the VPS gateway.
- Verify on the gateway, never the sandbox: `ssh hermes@<vps> 'hermes plugins doctor <name> && hermes <plugin-subcommand>'`. The sandbox has no `hermes` CLI and its `plugins/`/`desktop-plugins/` are NOT bind-mounted (only attachments/skills/images/cache are), so you can neither run the plugin commands nor inspect the installed plugin from there — confirm install state over SSH instead.

## Backend version stale after update — `hermes --version` ≠ running gateway

**Symptom:** `hermes --version` reports the new version and `Up to date`, but the Desktop app's status bar still shows the old `バックエンド`, and Settings warns 「アップデート後、このバックエンドは古いコードのままです…」.

**Mechanism:** these read two different things. `hermes --version` reads the *installed checkout*; the Desktop app's `バックエンド` (and `/api/status`) reads the *running gateway process*. After `hermes update` advances the checkout, the running gateway keeps serving old code until it is actually restarted — so "Up to date" proves nothing about the process. The Desktop app's `クライアント` (Electron package) and `バックエンド` versions update on separate clocks, so they can legitimately differ too.

**Correct update → restart sequence (system-scope gateway):**

1. **Update as the `hermes` user, never under `sudo`.** `sudo hermes update` runs hermes with uid 0, which refuses to touch the uid-1000-owned checkout — `refusing to update /home/hermes/.hermes/hermes-agent: owned by uid 1000, not the current uid 0`. Run `ssh hermes@<vps> 'hermes update'` and let it finish (it also re-syncs plugins/skills across every profile and reinstalls default plugins — the "Already up to date!" line marks completion).
2. **Restart the gateway as root, but with `HERMES_HOME` passed explicitly.** `sudo` resets `$HOME` to `/root`, so `sudo hermes gateway restart --system` resolves the wrong data root and errors (`no dependency environment is committed`, ownership refusal). The fix hermes itself prints in the update footer is the correct command:
   ```bash
   ssh -t hermes@<vps> 'sudo env HERMES_HOME=/home/hermes/.hermes hermes gateway restart --system'
   ```
3. **The dashboard is a separate system unit** (`hermes-dashboard.service`) that also needs its own root restart after an update:
   `ssh -t hermes@<vps> 'sudo systemctl restart hermes-dashboard.service'`.
4. **Verify the fleet, not just `--version`:** `hermes gateway status` prints a `Fleet version check` — a line like `default (pid N) @ <hash> — STALE (pre-update code)` means the process still serves old code; the warning clears and Main PID changes once the restart lands.

**Trust the update footer.** `hermes update` prints the exact restart command for the current topology (it detects the supervisor scope, the data root, and whether the unit file is outdated). Read that footer and follow it rather than reconstructing the restart from memory — a wrong-scope restart silently keeps serving old code.

**When a restart does NOT advance the version:** the live gateway is under a supervisor scope that `hermes gateway restart` is not hitting. Find the real PID (`hermes gateway status`) and check its parent (`ps -o pid,ppid,user,lstart,cmd -p <pid>`), then restart THAT scope — see "Duplicate gateway services" below. The process whose PPID is 1 is the live one; `sudo systemctl restart hermes-gateway` for the system scope (needs a tty — `sudo` over SSH fails without one).

**`sudo hermes ...` breaks because `sudo` rewrites `$HOME` to `/root`** — hermes then resolves the wrong data root and hits `refusing to update /home/hermes/.hermes/hermes-agent: owned by uid 1000, not the current uid 0`. Correct order: finish the update as the *hermes* user first (`hermes update` — never under sudo), then restart/refresh the system unit as root with the data root pinned:

```bash
sudo env HERMES_HOME=/home/hermes/.hermes hermes gateway restart --system
```

`hermes gateway restart --system` both refreshes the unit definition and restarts; `sudo systemctl restart hermes-dashboard.service` restarts the Web dashboard. The dashboard unit may also want `sudo env HERMES_HOME=/home/hermes/.hermes hermes gateway install --system` to add `RestartPreventExitStatus=78` (else exit-78 crash-loops instead of parking).

## Duplicate gateway services (user + system) → exit-75 restart loop

If `hermes gateway status` warns `Both user and system gateway services are installed (user + system)`, one scope is almost certainly in an unbounded restart loop: the unit starts, sees the other scope's gateway already serving `default`, prints `already serves profile 'default' — nothing to start`, and exits 75 (EX_TEMPFAIL). The generated systemd unit sets `RestartForceExitStatus=75`, so it relaunches ~5s later, refuses again, forever (`restart counter` climbs without bound, burning CPU each cycle).

- Diagnose who owns the REAL gateway first: `ps -o pid,ppid,user,lstart,cmd -p <pid>`. PPID 1 (init) = system scope; that process is the live one and must survive. The refused unit is the one to remove.
- The 75 loop is the same thing that grows `gateway-exit-diag.log` without bound — each refused start appends a diagnostic line. Fixing the log's rotation (see the contributing skill) is defense; removing the duplicate supervisor is the root-cause fix.
- Resolve from the user scope (no sudo): `hermes gateway stop; systemctl --user disable hermes-gateway.service; systemctl --user reset-failed hermes-gateway.service` then `hermes gateway uninstall`. The user-scope uninstall leaves the system unit (the live one) untouched.
- `sudo` over SSH fails with `A terminal is required to authenticate`, so `--system` service commands need a real tty — do user-scope remediation first, and only touch the system unit from an interactive host session.
- Verify the loop actually stopped: `hermes gateway status` shows the unit `inactive (dead)`/`disabled`, and `ps -p <pid>` still shows the real gateway `Ssl` (running), not `R`.

## Gateway/cron liveness — the `gateway_running: false` false negative

The cron tool can report `gateway_running: false` even while the scheduler is healthy: it keys off the user-scope service, so after the user unit is stopped/uninstalled (with the gateway still running under the system scope) it keeps warning. Do not trust that flag alone — confirm liveness by watching an existing recurring job's `last_run_at` advance past its due time. If it advances, the scheduler is firing and new jobs will too.

## Gateway file delivery — the non-media download bug

**Symptom:** clicking a delivered file link shows
`Couldn't fetch {filename} from the gateway (missing, unreadable, or too large).`

**Root cause (verified, GitHub [#89713](https://github.com/NousResearch/hermes-agent/issues/89713)):** when the gateway has `auth_required: true`, non-media files (`.zip` `.docx` `.pdf` `.csv` `.xlsx` …) fail to download. The Electron app sends `X-Hermes-Session-Token`, but `gated_auth_middleware` ignores that header (only checks `Authorization` bearer / cookies) → 401 → this generic error. Media files (image/audio/video) use a different fetch path and work fine.

**The message is misleading — "missing/unreadable/too large" is a 401, not the file's fault.** Always verify the file is actually intact before blaming it:

```bash
find / -name '<filename>' 2>/dev/null
stat -c '%s bytes' <path>
unzip -l <path>          # for zips
```

Fixes, in order:
1. **Immediate (no code change):** the file exists on the backend. `scp <user>@<vps_ip>:<path> ~/Downloads/` from the Mac. Confirm the host-visible path — inside the terminal backend the file may be at `/workspace/...`; the host may differ, so `find` on the host if the scp 404s.
2. **Auth 401 — already fixed upstream (merged).** The gated-download 401 (the `X-Hermes-Session-Token` header being ignored when `auth_required: true`) is fixed in `main`; `hermes update` on the host resolves it. Do **not** hand-patch `gated_auth_middleware` — that fix is already merged, so a manual patch would now be dead code. Check the current tree before assuming this class of bug is still open.
3. **Remaining open gap — container→host path translation.** In a Docker-sandbox topology, files the agent writes *inside* the sandbox (`/workspace/...`) sit at a different path than the gateway host resolves, so preview / `MEDIA:` / download can still 404 even after the auth fix lands. **This hits *media* too** — an image generated into `/workspace/...` and delivered as `MEDIA:` fails with the same message (verified), so "media works fine" holds only for host-resident files, never sandbox-path ones. Resolve with the sandbox↔host mapping table below: write under `/workspace`, then `scp` from the host-visible path, and/or hand the user a direct URL from a file host (uguu.se, see Pitfalls).
4. **Stopgap:** `auth_required: false` — only if the gateway is NOT internet-exposed (Tailscale-only is fine).

## SSH tunnel half-dead — Desktop connects via LaunchAgent port-forward, then ECONNREFUSED

When the Desktop app reaches the VPS backend over a local SSH port-forward (e.g. a macOS LaunchAgent running `ssh -N -L 9119:127.0.0.1:9119 hermes@<vps>`), the app fails with `connect ECONNREFUSED 127.0.0.1:9119` / `Hermes backend did not become ready` when the tunnel is **half-dead**: the `ssh` process is still alive, but its local port is no longer LISTENing. `ps` showing the process proves nothing — check the port, not the process.

Diagnose in this order:
1. `launchctl list | grep <label>` → exit code `0` is healthy, `255` (or anything nonzero) means the agent failed.
2. `lsof -i :<port>` → must show LISTEN; empty = the forward is gone.
3. The agent's stderr log (`/tmp/hermes-tunnel.err` or the plist's `StandardErrorPath`) → `Connection reset by peer` / `Broken pipe` / `channel X: open failed: connect failed` = the SSH link died and the port-forward vanished with it.

Root cause is usually the **LaunchAgent startup**, not SSH or the network: a manual `ssh -N -L … -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -o ExitOnForwardFailure=yes` LISTENs fine, while the bare LaunchAgent goes half-dead. Fix the plist so it self-heals instead:
- absolute `/usr/bin/ssh` path (LaunchAgent's minimal PATH can miss `ssh`),
- `ServerAliveInterval=30` + `ServerAliveCountMax=3` (detect and drop a dead link instead of hanging a zombie forward),
- `ExitOnForwardFailure=yes` (exit the moment the forward can't bind, instead of staying alive with no port — this is the half-dead killer),
- `StrictHostKeyChecking=accept-new` (non-interactive first connect).

Reset a half-dead tunnel: `launchctl unload ~/Library/LaunchAgents/<label>.plist` → `pkill -f 'ssh.*<port>'` → `launchctl load …` → confirm exit `0` + `lsof` LISTEN. Before blaming the tunnel, also confirm the VPS side is actually LISTENing on that port (`ss -tlnp | grep <port>`); frequent resets on the VPS side point to fail2ban / MaxStartups / link quality, not the plist.

## Pitfalls

- **The terminal backend is a Docker sandbox *inside* the VPS; the gateway/agent runs on the VPS *host*, outside it.** From the sandbox you can find/diagnose files but cannot run `hermes update` or patch the host gateway — that must happen on the host. Don't claim you applied a fix you only verified from the sandbox.
- **The Docker sandbox does NOT inherit `~/.hermes/.env`** (verified: only ~16 env vars, none of the host's API keys). To pass a secret to `terminal`/`execute_code`, either list it in `terminal.docker_forward_env` (resolves from `.env`, value never enters config) or declare `required_environment_variables:` in the skill frontmatter (auto-merged). The forward is applied at container creation, so a gateway restart + new session is needed after adding a key.
- **Re-sending `MEDIA:` won't dodge the download bug** — it hits the same 401 for non-media files. Give the `scp` path instead.
- **A `@folder:` reference to a Mac path never reaches the sandbox.** The desktop app expands it locally; when the path is outside the configured allowed workspace you get only a `path is outside the allowed workspace` context warning with no file contents. Don't stall or ask immediately — previous sessions often left a working mirror of the same material on the VPS (`/workspace/`, `/root/`, or a project subdir). `ls` those first; if you find the mirror, say plainly you worked from the VPS mirror and list which files, then ask the user to flag anything missing.
- **The sandbox's writable state does not survive a rebuild.** A fresh sandbox can come up with none of the CLIs, credentials, or files earlier sessions installed or wrote — including GitHub auth and repo trees you were mid-way through. `ls` the tree before building on it; if it is gone, re-create it rather than referencing it. GitHub CLI recovery procedure: `github-auth`.
- **Keep working trees under `/workspace`, never `/tmp`.** `/tmp` is cleared independently of the session, so a clone or scratch tree created there can vanish *between tool calls mid-task* while `/workspace` survives. When a path under `/tmp` comes back `No such file or directory`, do not re-diagnose the task — re-clone into `/workspace/<name>` and continue; the pushed remote is the durable copy.
- **A `git bundle` made from a SHALLOW clone is incomplete** — the shallow boundary's parent objects are omitted, so `git bundle verify` / `git clone <bundle>` fail with `did not send all necessary objects` (`Could not read <sha>`). To hand a sandbox branch to an authed machine (the Mac has `gh`) for push: either `git fetch --unshallow` before `git bundle create`, or (lighter) `git fetch <bundle> '<branch>'` into an existing full clone and push `FETCH_HEAD` — the full clone already has the shared ancestors, so only your new commits need to be in the bundle. `git clone` the bundle itself is the path that breaks.
- The user's standing preference (see memory): when file delivery silently fails, resolve the **concrete path** (find + scp), never a "copy from chat" workaround.

## Verified sandbox↔host mapping (this user's VPS)

The sandbox directory name is **dynamic** — `default_ws_<hash>`, where `<hash>` is regenerated whenever the sandbox is (re)created. Never hardcode it. Read the real mount source and quote the host path from that output:

```bash
grep ' /workspace ' /proc/self/mountinfo
# → .../sandboxes/docker/default_ws_7944f2aec449f719-19a3328f69d1/workspace
```

| Inside sandbox | On the VPS host |
|---|---|
| `/workspace` | `/home/hermes/.hermes/sandboxes/docker/default_ws_<hash>/workspace` |
| `/root` | `/home/hermes/.hermes/sandboxes/docker/default_ws_<hash>/home` |

A host path built from the older `.../sandboxes/docker/default/workspace/...` form does not exist. `scp` then fails with `No such file or directory`, which reads like the *file* is missing and sends you hunting for it — the parent directory is what is wrong. Resolve the mapping first, then hand over the `scp` line.

- Attached images/files the desktop app hands you are quoted as **host** paths (e.g. `/home/hermes/.hermes/images/x.png`). Inside the sandbox that file is under `/root/...` per the table, so `vision_analyze`/`read_file` must get the `/root/...` form or they 404 — when a quoted path comes back 'not found', rewrite the leading `/home/hermes/` to `/root/` and retry.

- SSH key auth for the `hermes` user is configured, but as of 2026-12 it is DOWN (`Permission denied (publickey)`) — `scp hermes@<vps-ip>:...` from the Mac fails. Re-verify before relying on scp; if down, transfer via a file host (tmpfiles.org / gofile.io below) or, for a git repo, push through the Mac's own authenticated `gh`.
- From inside the sandbox you CANNOT reach `/home/hermes/.ssh` (no mount, no docker.sock), so adding SSH keys / editing host `authorized_keys` must happen from an existing host session (root console or a working SSH user).
- **Skills tree is `ro` in the sandbox.** `/root/.hermes/skills` is a read-only bind mount of the host's `/home/hermes/.hermes/skills/` (verify: `grep -E '/root|/skills' /proc/self/mountinfo`). The agent reads skills but cannot write them from the sandbox; `skill_manage` writes happen host-side.
- **`~/.hermes/scripts/` is NOT mounted into the sandbox, and cron `script:` only accepts a bare filename relative to it.** An absolute path (e.g. pointing at a `/workspace` file) is REJECTED at create time with `Script path must be relative to .../scripts/`, and a sandbox write to `/root/.hermes/scripts/` lands elsewhere → the create fails (`Script file not found`). So a cron job is NOT a channel for running arbitrary host-side commands — you cannot route around the scripts/ placement requirement. To place a host script: write it to `/workspace/` (rw), then have the user `cp` it over SSH. Full recipe: `references/skill-sharing-and-backup.md`.
- **No `hermes` CLI, no docker.sock, no SSH keys inside the sandbox** — cannot run `hermes …` against the host backend or reach `/home/hermes/.ssh`. Host-side work needs the user's SSH session. This includes host config changes: `config.yaml` is not mounted and there is no self-service path, so hand the user the exact one-liner to run from the Mac, e.g. `ssh hermes@<vps-ip> 'hermes config set delegation.max_concurrent_children 10 && hermes config set checkpoints.enabled true'` (verify with `hermes config get <key>`).
- When `MEDIA:`/gateway download fails, fall back to a file host — but **choose the host by file type, and verify the link serves the file rather than a wrapper**:
  - **Images → uguu.se**, which returns a direct file URL rather than a page: `curl -s -F "files[]=@x.png" "https://uguu.se/upload?output=text"` → e.g. `https://h.uguu.se/xxxx.png`; confirm with `curl -sIL` (expect `200` + `image/png`). Links expire in ~3 h. **uguu rejects non-image types** — a `.zip` comes back `Filetype not allowed`, so do not send one there.
  - **Non-media (`.zip`, `.docx`, `.pdf`) → gofile.io**: `curl -s -F "file=@x.zip" https://upload.gofile.io/uploadfile` returns JSON carrying `downloadPage`, `md5`, `size`, `mimetype`. Compare that `md5` against a local `md5sum` before handing the URL over — the API does the integrity check for you. Hand over `downloadPage`: verified to render the filename and size to an anonymous guest session, with the download happening through that page (the `/api/contents/<code>` endpoint answers `error-token` without a token, so never quote an API URL). Files are deleted after ~10 days with no download, so still pair it with the scp path.
  - **A `200` proves nothing — download it and compare.** tmpfiles.org serves `text/html` for both its page URL and the bare `/dl/<id>/<name>` URL; the real file sits behind a tokenized link embedded in that page (`/dl/<expiry-token>/<id>/<name>`). Fetch the page and `grep -oE 'href="[^"]*"'` to recover it. It also rejects unknown extensions (`Invalid file extension`), so rename `.bundle` → `.tar` first. No md5 is returned — compare size/bytes after download. For non-media, `curl -sL -o /tmp/x <url>` and compare `md5sum`/size against the original.
  - Also unusable at last check: 0x0.st (uploads disabled), x0.at (404), catbox ("Invalid uploader" without a userhash), litterbox (WAF 500), transfer.sh and bashupload (no URL returned).
- To answer "what did past sessions change in my skills", read the curator audit trail under `/root/.hermes/skills/` — see `references/skill-change-history.md` for the three sources (ledger / usage telemetry / backups) and the backfill caveats.

### Read-only skills mount + cron script placement

- `/root/.hermes/skills` is a **read-only (`ro`) bind mount** of the real `/home/hermes/.hermes/skills` (verify with `grep '/root' /proc/self/mountinfo`). From the sandbox you can read skills but NOT write them — `git init`/edits to skills must happen on the host (via a cron job or the user's SSH), never from the sandbox terminal.
- The sandbox's `/root/.hermes/scripts` is NOT bind-mounted — it is a different tree from the host's `~/.hermes/scripts/`. A `write_file` under `/root/.hermes/scripts/` does NOT reach where cron looks.
- Cron **scripts run on the host** (the gateway/scheduler side). `cronjob` `script:` resolves under the cron process's `$HERMES_HOME/scripts/` (= `/home/hermes/.hermes/scripts/`), and `action='create'` FAILS if that file doesn't already exist there.
- To place a host file from the sandbox: `write_file` it under `/workspace` (rw mount → the `default_ws_<hash>` host path resolved above), then have the user copy it into place: `ssh hermes@<vps-ip> 'mkdir -p ~/.hermes/scripts && cp /home/hermes/.hermes/sandboxes/docker/default/workspace/<file> ~/.hermes/scripts/ && chmod +x ~/.hermes/scripts/<file>'`.
- `no_agent: true` cron jobs make **zero LLM/API calls** (verified: `API calls: 0`) — use them for pure-shell recurring work (e.g. a `git init && git commit` autocommit of the skills tree) to avoid Nous Portal credit spend. A proven self-initialising autocommit script is in `templates/git-autocommit-skills.sh`; create it with `deliver: local` so no notification fires, and keep the script silent (empty stdout) when nothing changed.
- Reading the host-owned `.git` from the sandbox (as root) fails with `fatal: detected dubious ownership in repository` — inspect it with `git -c safe.directory='*' log` (or `-C <dir> -c safe.directory='*'`). The skills repo lives at the real `/home/hermes/.hermes/skills/.git`, visible read-only under `/root/.hermes/skills/.git`. The git owner is the host user, not sandbox root — hence the ownership guard.
