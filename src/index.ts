import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { readFileSync } from 'node:fs';
import { getHtmlTemplate } from './html.js';
import { executeCommand } from './exec.js';
import {
  handleDemoAllowed,
  handleDemoBlocked,
  handleDemoCloudMetadata,
  handleDemoSSRF,
  handleDemoDevTools,
  handleDemoFilesystem,
  handleDemoCommands,
  handleDemoPrivilegeEscalation,
  handleDemoMultiContext,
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
  console.log(`[execute] cmd="${body.command}" success=${result.success} blocked=${result.blocked} exit=${result.exitCode} stdout=${JSON.stringify(result.stdout.slice(0, 100))} stderr=${JSON.stringify(result.stderr.slice(0, 100))}`);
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
app.get('/demo/multi-context', async (c) => c.json(await handleDemoMultiContext()));
app.get('/demo/status', async (c) => c.json(await handleDemoStatus()));
app.get('/demo/dlp', async (c) => c.json(await handleDemoDLP()));
app.get('/demo/network', async (c) => c.json(await handleDemoNetwork()));

app.get('/debug/log', (c) => {
  try {
    const log = readFileSync('/var/log/agentsh/server.log', 'utf-8');
    const lines = log.split('\n');
    const tail = lines.slice(-100).join('\n');
    return c.text(tail);
  } catch (e) {
    return c.text(`Error reading log: ${(e as Error).message}`, 500);
  }
});

// 404
app.notFound((c) => c.json({ error: 'Not found' }, 404));

// Start server
const port = parseInt(process.env.PORT || '3000', 10);
console.log(`Starting agentsh Railway demo on port ${port}`);

serve({
  fetch: app.fetch,
  port,
});
