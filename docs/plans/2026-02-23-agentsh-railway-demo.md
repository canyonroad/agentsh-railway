# agentsh Railway Demo Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a demo web app on Railway showcasing agentsh security enforcement, matching the agentsh-cloudflare demo's UI and functionality.

**Architecture:** Single Docker container deployed on Railway. A Node.js web server (Hono) serves the demo HTML page and API endpoints. Commands execute inside the same container via `child_process.exec()` calling `agentsh exec`. A startup script launches the agentsh server first, then the Node.js web app.

**Tech Stack:** Node.js, TypeScript, Hono, Docker (Ubuntu 22.04 base), agentsh, Railway CLI

---

### Task 1: Project Scaffolding

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`

**Step 1: Create package.json**

```json
{
  "name": "agentsh-railway",
  "version": "0.1.0",
  "description": "Railway demo for agentsh - secure AI agent execution",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "tsc",
    "start": "node dist/index.js",
    "dev": "tsx watch src/index.ts"
  },
  "dependencies": {
    "hono": "^4.7.0",
    "@hono/node-server": "^1.14.0"
  },
  "devDependencies": {
    "typescript": "^5.7.0",
    "tsx": "^4.19.0",
    "@types/node": "^22.0.0"
  }
}
```

**Step 2: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": true
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist"]
}
```

**Step 3: Install dependencies**

Run: `npm install`

---

### Task 2: agentsh Configuration

**Files:**
- Create: `config/agentsh.yaml`
- Create: `policies/default.yaml`

**Step 1: Create server config**

Railway-optimized config. Key differences from Cloudflare:
- FUSE enabled (Railway runs full Linux VMs, not Firecracker)
- Landlock enabled
- Audit logging enabled (good for demos)
- Seccomp file monitor enabled
- Allow the web server port through network rules

Copy the config from agentsh-cloudflare with these modifications:
- `fuse.enabled: true` (Railway VMs support FUSE)
- `audit.enabled: true`
- `landlock.allow_write` includes `/app` (Railway convention)

**Step 2: Create security policy**

Copy `policies/default.yaml` from agentsh-cloudflare with these modifications:
- Allow `/app` and `/app/**` workspace paths (Railway convention)
- Keep all command, network, and file blocking rules identical

---

### Task 3: Web Server - Core Execution Layer

**Files:**
- Create: `src/exec.ts`

**Step 1: Create the command execution module**

This module wraps `child_process.exec()` to run commands through `agentsh exec`.

```typescript
import { exec } from 'node:child_process';

export interface ExecResult {
  success: boolean;
  stdout: string;
  stderr: string;
  exitCode: number;
  blocked: boolean;
  message?: string;
}

export function executeCommand(command: string, timeout = 30000, useAgentsh = true): Promise<ExecResult> {
  // Build the actual command
  // If useAgentsh: agentsh exec --root=/workspace demo -- /bin/bash -c "command"
  // If raw: just run the command directly
  // Parse output for blocked indicators
  // Clean agentsh log lines from output
}

export function executeRaw(command: string, timeout = 30000): Promise<ExecResult> {
  return executeCommand(command, timeout, false);
}

// Utility to run multiple commands with concurrency limit
export async function runParallel<T>(tasks: Array<() => Promise<T>>, concurrency = 3): Promise<T[]> { ... }
```

---

### Task 4: Web Server - HTML Template

**Files:**
- Create: `src/html.ts`

**Step 1: Create the HTML template**

Port the Cloudflare HTML template with these changes:
- Title: "Live Demo on Railway"
- Powered by: "Running on Railway"
- Remove Turnstile CAPTCHA (Railway doesn't need it; use simple rate limiting)
- Same agentsh.org branding, colors, fonts
- Same demo buttons and feature grid
- Same terminal output styling
- UTM: `utm_source=railway-demo`
- Footer link: `agentsh-railway` instead of `agentsh-cloudflare`
- Simple in-memory rate limiting display

---

### Task 5: Web Server - Demo Handlers

**Files:**
- Create: `src/demos.ts`

**Step 1: Create demo endpoint handlers**

Port all demo handlers from Cloudflare's index.ts:
- `handleDemoAllowed` - Safe commands (whoami, pwd, ls, echo)
- `handleDemoBlocked` - Policy-blocked commands
- `handleDemoCloudMetadata` - 6 cloud provider metadata blocking
- `handleDemoSSRF` - RFC 1918 + link-local blocking
- `handleDemoDevTools` - Python, Node.js, Git, curl
- `handleDemoFilesystem` - File write protection
- `handleDemoCommands` - Dangerous command blocking
- `handleDemoPrivilegeEscalation` - Multi-layer prevention
- `handleDemoStatus` - agentsh version & capabilities
- `handleDemoDLP` - Secret redaction
- `handleDemoNetwork` - Network blocking overview

Each handler: prepare commands array, run via `runParallel()`, return JSON.

---

### Task 6: Web Server - Main Router

**Files:**
- Create: `src/index.ts`

**Step 1: Create the Hono server**

```typescript
import { Hono } from 'hono';
import { serve } from '@hono/node-server';

const app = new Hono();

// Rate limiting (in-memory, per-IP)
// GET / -> HTML template
// POST /execute -> custom command execution
// GET /demo/:type -> demo handlers
// GET /health -> health check

const port = parseInt(process.env.PORT || '3000');
serve({ fetch: app.fetch, port });
```

---

### Task 7: Dockerfile

**Files:**
- Create: `Dockerfile`

**Step 1: Create multi-stage Dockerfile**

```dockerfile
# Stage 1: Build TypeScript
FROM node:22-slim AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

# Stage 2: Runtime
FROM ubuntu:22.04
# Install Node.js, curl, Python3, Git, agentsh deps
# Download and install agentsh .deb
# Copy config and policies
# Copy built app from builder stage
# Create startup script
# EXPOSE $PORT
# CMD ["/app/start.sh"]
```

---

### Task 8: Startup Script

**Files:**
- Create: `scripts/start.sh`

**Step 1: Create container startup script**

```bash
#!/bin/bash
set -e

# Start agentsh server in background
agentsh server --config /etc/agentsh/config.yaml &

# Wait for agentsh to be ready
for i in $(seq 1 30); do
  if curl -sf http://127.0.0.1:18080/health > /dev/null 2>&1; then
    echo "agentsh server ready"
    break
  fi
  sleep 1
done

# Start the Node.js web server (foreground)
exec node /app/dist/index.js
```

---

### Task 9: Deploy to Railway

**Step 1: Initialize git repo and Railway project**

```bash
git init
railway init  # or railway link
```

**Step 2: Deploy**

```bash
railway up
```

**Step 3: Add public domain**

```bash
railway domain
```

**Step 4: Verify**

Visit the generated URL, test demo buttons, verify agentsh blocking works.

---

## File Structure

```
agentsh-railway/
├── package.json
├── tsconfig.json
├── Dockerfile
├── config/
│   └── agentsh.yaml
├── policies/
│   └── default.yaml
├── scripts/
│   └── start.sh
├── src/
│   ├── index.ts      # Hono server + routing
│   ├── exec.ts        # Command execution via agentsh
│   ├── html.ts        # HTML template
│   └── demos.ts       # Demo endpoint handlers
└── docs/
    └── plans/
        └── 2026-02-23-agentsh-railway-demo.md
```
