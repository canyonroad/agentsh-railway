import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { exec } from 'node:child_process';
import { getHtmlTemplate } from './html.js';
import { executeCommand, executeRaw } from './exec.js';
import {
  handleDemoAllowed,
  handleDemoBlocked,
  handleDemoCloudMetadata,
  handleDemoSSRF,
  handleDemoDevTools,
  handleDemoFilesystem,
  handleDemoCommands,
  handleDemoPrivilegeEscalation,
  handleDemoStatus,
  handleDemoDLP,
  handleDemoNetwork,
} from './demos.js';

const app = new Hono();

// In-memory rate limiting
const RATE_LIMIT_WINDOW = 60_000; // 60 seconds
const RATE_LIMIT_MAX = 30;
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function getClientIP(headers: Headers): string {
  return (
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headers.get('x-real-ip') ||
    'unknown'
  );
}

function checkRateLimit(ip: string): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW });
    return { allowed: true, remaining: RATE_LIMIT_MAX - 1 };
  }

  if (entry.count >= RATE_LIMIT_MAX) {
    return { allowed: false, remaining: 0 };
  }

  entry.count++;
  return { allowed: true, remaining: RATE_LIMIT_MAX - entry.count };
}

// Clean up stale rate limit entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of rateLimitMap) {
    if (now > entry.resetAt) {
      rateLimitMap.delete(ip);
    }
  }
}, 5 * 60_000);

// CORS middleware
app.use('*', async (c, next) => {
  await next();
  c.header('Access-Control-Allow-Origin', '*');
  c.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  c.header('Access-Control-Allow-Headers', 'Content-Type');
});

app.options('*', (c) => c.body(null, 204));

// Rate limit middleware (skip health endpoint)
app.use('*', async (c, next) => {
  if (c.req.path === '/health') {
    await next();
    return;
  }

  const ip = getClientIP(c.req.raw.headers);
  const rateLimit = checkRateLimit(ip);

  c.header('X-RateLimit-Remaining', String(rateLimit.remaining));
  c.header('X-RateLimit-Limit', String(RATE_LIMIT_MAX));

  if (!rateLimit.allowed) {
    return c.json({ error: 'Rate limit exceeded', retryAfter: RATE_LIMIT_WINDOW / 1000 }, 429);
  }

  await next();
});

// Routes
app.get('/', (c) => {
  return c.html(getHtmlTemplate());
});

app.get('/health', (c) => {
  return c.json({ status: 'ok' });
});

app.post('/execute', async (c) => {
  const body = await c.req.json<{ command?: string; timeout?: number }>();

  if (!body.command) {
    return c.json({ error: 'Missing command' }, 400);
  }

  const result = await executeCommand(body.command, body.timeout || 30000);
  return c.json(result);
});

// Demo endpoints
app.get('/demo/allowed', async (c) => c.json(await handleDemoAllowed()));
app.get('/demo/blocked', async (c) => c.json(await handleDemoBlocked()));
app.get('/demo/cloud-metadata', async (c) => c.json(await handleDemoCloudMetadata()));
app.get('/demo/ssrf', async (c) => c.json(await handleDemoSSRF()));
app.get('/demo/devtools', async (c) => c.json(await handleDemoDevTools()));
app.get('/demo/filesystem', async (c) => c.json(await handleDemoFilesystem()));
app.get('/demo/commands', async (c) => c.json(await handleDemoCommands()));
app.get('/demo/privilege-escalation', async (c) => c.json(await handleDemoPrivilegeEscalation()));
app.get('/demo/status', async (c) => c.json(await handleDemoStatus()));
app.get('/demo/dlp', async (c) => c.json(await handleDemoDLP()));
app.get('/demo/network', async (c) => c.json(await handleDemoNetwork()));

// 404
app.notFound((c) => c.json({ error: 'Not found' }, 404));

// Debug endpoint - raw agentsh exec output (NO output cleaning)
app.get('/debug', async (c) => {
  const cmd = c.req.query('cmd') || 'whoami';
  const bashCmd = `agentsh exec --root=/workspace demo -- /bin/bash -c ${JSON.stringify(cmd)} 2>&1`;
  const directCmd = `agentsh exec --root=/workspace demo -- ${cmd} 2>&1`;

  const rawExec = (command: string): Promise<{stdout: string; stderr: string; exitCode: number; command: string}> =>
    new Promise((resolve) => {
      exec(command, { timeout: 30000, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
        resolve({
          command,
          stdout: stdout?.toString() || '',
          stderr: stderr?.toString() || '',
          exitCode: error ? (error as any).code ?? 1 : 0,
        });
      });
    });

  // Run sequentially: direct first (creates session), then bash
  const direct = await rawExec(directCmd);
  const bash = await rawExec(bashCmd);
  const noSandbox = await rawExec(`${cmd} 2>&1`);

  return c.json({ direct, bash_wrapped: bash, no_sandbox: noSandbox });
});

// Start server
const port = parseInt(process.env.PORT || '3000', 10);
console.log(`Starting agentsh Railway demo on port ${port}`);

serve({
  fetch: app.fetch,
  port,
});
