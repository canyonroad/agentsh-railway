# agentsh + Railway

Runtime security governance for AI agents using [agentsh](https://github.com/canyonroad/agentsh) v0.18.1 with [Railway](https://railway.com).

## Why agentsh + Railway?

**Railway provides infrastructure. agentsh provides governance.**

Railway gives you simple Docker deployments with automatic scaling and public URLs. But a deployed container alone doesn't prevent an agent from:

- **Exfiltrating data** to unauthorized endpoints
- **Accessing cloud metadata** (AWS/GCP/Azure credentials at 169.254.169.254)
- **Leaking secrets** in outputs (API keys, tokens, PII)
- **Running dangerous commands** (sudo, ssh, kill, nc)
- **Reaching internal networks** (10.x, 172.16.x, 192.168.x)
- **Deleting workspace files** permanently

agentsh adds the governance layer that controls what agents can do inside the container, providing defense-in-depth:

```
+---------------------------------------------------------+
|  Railway Container (Infrastructure)                     |
|  +---------------------------------------------------+  |
|  |  agentsh (Governance)                             |  |
|  |  +---------------------------------------------+  |  |
|  |  |  AI Agent                                   |  |  |
|  |  |  - Commands are policy-checked              |  |  |
|  |  |  - Network requests are filtered            |  |  |
|  |  |  - File policy is evaluated                 |  |  |
|  |  |  - Secrets are redacted from output         |  |  |
|  |  |  - All actions are audited                  |  |  |
|  |  +---------------------------------------------+  |  |
|  +---------------------------------------------------+  |
+---------------------------------------------------------+
```

## What agentsh Adds

| Railway Provides | agentsh Adds |
|------------------|--------------|
| Docker deployment | Command blocking (seccomp-execve) |
| Auto-scaling | File policy evaluation |
| Public URLs | Domain allowlist/blocklist |
| Serverless sleep | Cloud metadata blocking |
| | SSRF prevention (all RFC 1918 ranges) |
| | Environment variable filtering |
| | Secret detection and redaction (DLP) |
| | Landlock filesystem + network restrictions |
| | Soft-delete file quarantine |
| | LLM request auditing |
| | Complete audit logging |

## Quick Start

### Prerequisites

- Node.js 18+
- [Railway CLI](https://docs.railway.com/guides/cli) installed and authenticated

### Deploy

```bash
git clone https://github.com/canyonroad/agentsh-railway
cd agentsh-railway
npm install

# Deploy to Railway
railway init
railway up
railway domain  # get a public URL
```

### Test

```bash
# Run the full test suite (81 tests) against the deployed service
export RAILWAY_URL=https://your-service.up.railway.app
npx tsx test.ts
```

For local verification against the Docker image built from this repo:

```bash
docker build -t agentsh-railway .
docker run --rm -p 3000:3000 agentsh-railway

export RAILWAY_URL=http://127.0.0.1:3000
npx tsx test.ts
```

## How It Works

Railway containers cannot use the [shell shim](https://www.agentsh.org/docs/#shell-shim) approach (see [Platform Constraints](#platform-constraints) below). Instead, commands are routed through `agentsh exec` explicitly:

```
Browser/API Request
        |
        v
+-------------------+
|  Hono Web Server  |  Serves demo page + API endpoints
|  (port $PORT)     |
+--------+----------+
         |
         v
+-------------------+
|  agentsh exec     |  Explicit command routing
|  (child_process)  |  Policy evaluation + seccomp-execve
+--------+----------+
         |
  +------+------+
  v             v
+----------+  +----------+
|  ALLOW   |  |  BLOCK   |
| exit: 0  |  | exit: 126|
+----------+  +----------+
```

The web server calls `agentsh exec --root=/workspace demo -- /bin/bash -c "<command>"` for each command. The agentsh server evaluates command rules, network rules, and file rules before execution.

## Configuration

Security policy is defined in two files:

- **`config/agentsh.yaml`** -- Server configuration: network interception, [DLP patterns](https://www.agentsh.org/docs/#llm-proxy), LLM proxy, [Landlock](https://www.agentsh.org/docs/#landlock), [seccomp](https://www.agentsh.org/docs/#seccomp), [env_inject](https://www.agentsh.org/docs/#shell-shim) (BASH_ENV for builtin blocking), and `policies.env_shim_path` for env iteration filtering
- **`policies/default.yaml`** -- [Policy rules](https://www.agentsh.org/docs/#policy-reference): [command rules](https://www.agentsh.org/docs/#command-rules), [network rules](https://www.agentsh.org/docs/#network-rules), [file rules](https://www.agentsh.org/docs/#file-rules), [environment policy](https://www.agentsh.org/docs/#environment-policy), lower/upper-case proxy env allowlisting, and explicit GCP metadata hostname blocking

See the [agentsh documentation](https://www.agentsh.org/docs/) for the full policy reference.

## Project Structure

```
agentsh-railway/
├── Dockerfile               # Multi-stage build: Node.js + Ubuntu + agentsh v0.18.1
├── config/
│   └── agentsh.yaml         # Server config (Landlock, seccomp, DLP, network)
├── policies/
│   └── default.yaml         # Security policy (commands, network, files, env)
├── scripts/
│   └── start.sh             # Container startup (agentsh server + web app)
├── src/
│   ├── index.ts             # Hono web server + routing
│   ├── exec.ts              # Command execution via agentsh exec
│   ├── html.ts              # Demo page HTML template
│   └── demos.ts             # Demo endpoint handlers (12 demos)
├── test.ts                  # Security test suite (81 tests)
└── package.json
```

## Testing

The `test.ts` script runs 81 security tests against the deployed Railway service across 12 categories:

- **Health & Status** -- Service health, agentsh version, security capabilities, Landlock/seccomp detection, proxy env injection
- **Command Blocking** -- sudo, su, ssh, scp, shutdown, mount, nc, nmap, killall, pkill
- **Privilege Escalation** -- sudo, su, pkexec blocked by command rules; file policy evaluation for /etc/shadow, /etc/sudoers
- **Multi-Context Blocking** -- env/xargs/find -exec/direct-path/Python subprocess/os.system
- **Cloud Metadata** -- AWS, GCP hostname metadata, Azure, DigitalOcean, Alibaba, Oracle metadata blocked
- **SSRF Prevention** -- Private networks (10.x, 172.x, 192.168.x), link-local blocked; external HTTPS allowed
- **Network Policy** -- Metadata blocked, private networks blocked, evil.com blocked, external HTTPS allowed
- **Filesystem Protection** -- /workspace and /tmp writable; policy DENY for /etc, /usr/bin writes
- **Soft-Delete** -- File quarantine, agentsh trash list/restore
- **Dev Tools** -- Python, Node.js, Git, curl all working
- **DLP** -- Secret patterns (OpenAI, AWS, GitHub, Railway keys)
- **Custom Execution** -- Arbitrary command execution via API

```bash
export RAILWAY_URL=https://your-service.up.railway.app
npx tsx test.ts
```

## Platform Constraints

Railway containers run with a restrictive security posture that limits agentsh's available enforcement mechanisms compared to platforms like Daytona or E2B.

### What works on Railway

| Mechanism | Status | What it does |
|-----------|--------|-------------|
| **seccomp-execve** | Working | Intercepts execve() syscalls for top-level command blocking |
| **Landlock** (ABI v5) | Working | Kernel path restrictions, TCP bind/connect filtering |
| **Network proxy** | Working | Domain allowlist/blocklist, SSRF prevention, metadata blocking |
| **Policy evaluation** | Working | Command rules, file rules, network rules all evaluate correctly |
| **DLP** | Working | Secret pattern redaction on LLM proxy traffic |
| **Audit logging** | Working | Full event logging to SQLite |
| **Soft-delete** | Working | File quarantine with trash list/restore |

### What doesn't work on Railway

| Mechanism | Status | Why | Impact |
|-----------|--------|-----|--------|
| **FUSE** | Unavailable | No `/dev/fuse` (kernel module not loaded) | No VFS-level file interception, soft-delete, or redirect |
| **seccomp file_monitor** | Broken | `SECCOMP_IOCTL_NOTIF_RECV` blocked by AppArmor profile `containers-default-0.67.0` ([#188](https://github.com/canyonroad/agentsh/issues/188)) | File write policy rules evaluate to DENY but are not kernel-enforced |
| **ptrace** | Unavailable | `CAP_SYS_PTRACE` dropped by container runtime | No ptrace-based syscall tracing fallback |
| **eBPF** | Unavailable | `CAP_BPF` dropped by container runtime | No eBPF-based monitoring |
| **Shell shim** | Not used | Requires file_monitor to intercept the shim's own execution | Commands routed via explicit `agentsh exec` instead |
| **Nested command blocking** | Partial | seccomp-execve intercepts top-level commands only | `sudo` blocked when called directly, but not when nested in `bash -c "env sudo whoami"` |

### `agentsh detect` output on Railway

```
Platform:         linux
Security Mode:    landlock-only
Protection Score: 100/100

FILE PROTECTION                          25/25
  fuse                 -  none
  landlock             ✓  ABI v5           kernel path restrictions
  seccomp-notify       ✓                   openat/stat enforcement
  active backend:    landlock

COMMAND CONTROL                          25/25
  seccomp-execve       ✓                   execve interception
  ptrace               -                   syscall tracing
  active backend:    seccomp-execve

NETWORK                                  20/20
  ebpf                 -  EPERM
  landlock-network     ✓                   TCP bind/connect filtering
  active backend:    landlock-network

CAPABILITIES
  seccomp_user_notify  ✓   (but SECCOMP_IOCTL_NOTIF_RECV blocked at runtime)
  ptrace               -   (CAP_SYS_PTRACE dropped)
  ebpf                 -   (CAP_BPF dropped)
  fuse                 -   (no /dev/fuse)
```

### Container capability bitmask

```
CapBnd: 00000000800405fb

Present:  CAP_CHOWN, CAP_DAC_OVERRIDE, CAP_FOWNER, CAP_FSETID, CAP_KILL,
          CAP_SETGID, CAP_SETUID, CAP_SETPCAP, CAP_NET_BIND_SERVICE,
          CAP_SYS_CHROOT, CAP_SETFCAP

Missing:  CAP_SYS_PTRACE, CAP_BPF, CAP_NET_ADMIN, CAP_NET_RAW, CAP_SYS_ADMIN
```

## Note for Railway Engineers

Enabling any **one** of the following capabilities would unlock full agentsh file-level enforcement on Railway:

### Option 1: Allow `SECCOMP_IOCTL_NOTIF_RECV` (lowest risk)

The `seccomp` syscall already works. The filter installs successfully with `SECCOMP_FILTER_FLAG_NEW_LISTENER`. Only the notification receive ioctl (`SECCOMP_IOCTL_NOTIF_RECV`) on the returned fd is blocked by the AppArmor profile. Allowing this specific ioctl would enable agentsh's seccomp-based file monitoring without granting any new capabilities.

This is the narrowest change: it doesn't require `CAP_SYS_PTRACE`, `CAP_BPF`, or FUSE. The seccomp notification mechanism is designed specifically for unprivileged container supervisors — see [The Seccomp Notifier: New Frontiers in Unprivileged Container Development](https://people.kernel.org/brauner/the-seccomp-notifier-new-frontiers-in-unprivileged-container-development) by Christian Brauner (Linux kernel maintainer).

### Option 2: Enable `/dev/fuse` (medium risk)

Loading the FUSE kernel module and exposing `/dev/fuse` in containers would allow VFS-level file interception. This is the most complete solution — it enables soft-delete at the filesystem layer, file redirect, and content-aware policy. Many container platforms already support this (Daytona, E2B, Docker Desktop).

### Option 3: Grant `CAP_SYS_PTRACE` (higher risk)

This would enable ptrace-based syscall tracing as a fallback. However, `CAP_SYS_PTRACE` has broader security implications (cross-process memory inspection) and is typically dropped for good reason.

### What we'd get

With any of the above, agentsh would enforce file write policy at the kernel level:
- Writes to `/etc/shadow`, `/etc/sudoers`, `/usr/bin/` would be blocked by the kernel, not just by policy evaluation
- The shell shim could be used (transparent interception, no explicit `agentsh exec` needed)
- Nested command blocking would work (sudo blocked even inside `bash -c "env sudo whoami"`)
- File access to credentials (SSH keys, AWS config) would require approval

There is an open [feature request](https://station.railway.com/feedback/allow-services-to-be-run-in-privileged-m-8c66b22b) for privileged container support on Railway.

## Live Demo

Visit the deployed Railway URL to try the interactive demo page:

- Execute custom commands in the terminal
- Click demo buttons to see security enforcement in action
- View API reference for programmatic access

## Related Projects

- [agentsh](https://github.com/canyonroad/agentsh) -- Runtime security for AI agents ([docs](https://www.agentsh.org/docs/))
- [Railway](https://railway.com) -- Infrastructure platform

## License

MIT
