import { exec, execFile } from 'node:child_process';

export interface ExecResult {
  success: boolean;
  stdout: string;
  stderr: string;
  exitCode: number;
  blocked: boolean;
  message?: string;
}

export interface DemoResult {
  command: string;
  result: ExecResult;
}

// Session initialization: ensure the "demo" session exists
let sessionReady = false;
let sessionInitPromise: Promise<void> | null = null;

function ensureSession(): Promise<void> {
  if (sessionReady) return Promise.resolve();
  if (sessionInitPromise) return sessionInitPromise;

  sessionInitPromise = new Promise<void>((resolve) => {
    exec('agentsh exec --root=/workspace demo -- echo session-ready 2>&1', {
      timeout: 30000,
      maxBuffer: 1024 * 1024,
    }, (error, stdout) => {
      const output = stdout?.toString() || '';
      if (output.includes('session-ready') || !error) {
        sessionReady = true;
      }
      // Resolve regardless — subsequent calls will retry if needed
      resolve();
    });
  });

  return sessionInitPromise;
}

/**
 * Execute a command through agentsh exec with bash -c wrapping.
 * Use this for commands that need shell features (pipes, redirects, etc.)
 */
export async function executeCommand(
  command: string,
  timeout = 30000,
  useAgentsh = true
): Promise<ExecResult> {
  if (useAgentsh) await ensureSession();
  return executeCommandWithRetry(command, timeout, useAgentsh, false, 3);
}

/**
 * Execute a command directly through agentsh exec WITHOUT bash -c wrapping.
 * Use this for commands that should be evaluated by agentsh command_rules directly
 * (e.g., "sudo id" will be checked as "sudo" not as "bash").
 */
export async function executeDirect(
  command: string,
  timeout = 30000
): Promise<ExecResult> {
  await ensureSession();
  return executeCommandWithRetry(command, timeout, true, true, 3);
}

/**
 * Execute a command through agentsh without shell wrapping.
 * Use this for structured arguments so agentsh evaluates the real binary
 * instead of denying an opaque shell script.
 */
export async function executeArgs(
  command: string,
  args: string[] = [],
  timeout = 30000
): Promise<ExecResult> {
  await ensureSession();
  return executeArgsWithRetry(command, args, timeout, 3);
}

function executeCommandWithRetry(
  command: string,
  timeout: number,
  useAgentsh: boolean,
  direct: boolean,
  retriesLeft: number
): Promise<ExecResult> {
  return new Promise((resolve) => {
    let actualCommand: string;
    if (!useAgentsh) {
      actualCommand = command;
    } else if (direct) {
      actualCommand = `agentsh exec --root=/workspace demo -- ${command}`;
    } else {
      actualCommand = `agentsh exec --root=/workspace demo -- /bin/bash -c ${JSON.stringify(command)}`;
    }

    exec(actualCommand, { timeout, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
      const stdoutStr = stdout?.toString() || '';
      const stderrStr = stderr?.toString() || '';
      const combinedOutput = stdoutStr + stderrStr;

      // Debug logging
      if (useAgentsh) {
        console.log(`[exec] cmd="${command.slice(0, 50)}" raw_stdout=${JSON.stringify(stdoutStr.slice(0, 200))} raw_stderr=${JSON.stringify(stderrStr.slice(0, 200))} error=${error ? `code=${(error as any).code} killed=${(error as any).killed} signal=${(error as any).signal}` : 'none'}`);
      }

      // Retry on session-not-found errors (re-create session)
      if (retriesLeft > 0 && combinedOutput.includes('session not found')) {
        sessionReady = false;
        sessionInitPromise = null;
        setTimeout(async () => {
          await ensureSession();
          resolve(executeCommandWithRetry(command, timeout, useAgentsh, direct, retriesLeft - 1));
        }, 500);
        return;
      }

      const blocked =
        combinedOutput.includes('command denied by policy') ||
        combinedOutput.includes('blocked by policy') ||
        combinedOutput.includes('BLOCKED:') ||
        combinedOutput.includes('Permission denied') ||
        combinedOutput.includes('Operation not permitted') ||
        combinedOutput.includes('cannot open shared object file') ||
        combinedOutput.includes('command failed') ||
        combinedOutput.includes('Connection refused') ||
        combinedOutput.includes('Network is unreachable') ||
        combinedOutput.includes('No route to host') ||
        combinedOutput.includes('Connection timed out') ||
        combinedOutput.includes('Connection timeout') ||
        combinedOutput.includes('Could not resolve host') ||
        combinedOutput.includes('HTTP code 403 from proxy');

      const cleanedStdout = stdoutStr
        .replace(/agentsh: auto-starting server[^\n]*\n?/g, '')
        .replace(/\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2} INFO[^\n]*\n?/g, '')
        .replace(/landlock: restrictions applied[^\n]*\n?/g, '')
        .replace(/agentsh: command failed[^\n]*\n?/g, '')
        .replace(/POST \/api\/v1\/sessions\/[^\n]*\n?/g, '')
        .trim();

      const cleanedStderr = stderrStr
        .replace(/landlock: restrictions applied[^\n]*\n?/g, '')
        .replace(/agentsh: command failed[^\n]*\n?/g, '')
        .trim();

      const exitCode = error ? (error as NodeJS.ErrnoException & { code?: number }).code ?? 1 : 0;

      resolve({
        success: !error && !blocked,
        stdout: cleanedStdout,
        stderr: cleanedStderr,
        exitCode: typeof exitCode === 'number' ? exitCode : 1,
        blocked,
        message: blocked ? extractBlockMessage(combinedOutput) : undefined,
      });
    });
  });
}

function executeArgsWithRetry(
  command: string,
  args: string[],
  timeout: number,
  retriesLeft: number
): Promise<ExecResult> {
  return new Promise((resolve) => {
    const displayCommand = [command, ...args].join(' ');
    const actualArgs = ['exec', '--root=/workspace', 'demo', '--', command, ...args];

    execFile('agentsh', actualArgs, { timeout, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
      const stdoutStr = stdout?.toString() || '';
      const stderrStr = stderr?.toString() || '';
      const combinedOutput = stdoutStr + stderrStr;

      console.log(`[exec] cmd="${displayCommand.slice(0, 50)}" raw_stdout=${JSON.stringify(stdoutStr.slice(0, 200))} raw_stderr=${JSON.stringify(stderrStr.slice(0, 200))} error=${error ? `code=${(error as any).code} killed=${(error as any).killed} signal=${(error as any).signal}` : 'none'}`);

      if (retriesLeft > 0 && combinedOutput.includes('session not found')) {
        sessionReady = false;
        sessionInitPromise = null;
        setTimeout(async () => {
          await ensureSession();
          resolve(executeArgsWithRetry(command, args, timeout, retriesLeft - 1));
        }, 500);
        return;
      }

      const blocked =
        combinedOutput.includes('command denied by policy') ||
        combinedOutput.includes('blocked by policy') ||
        combinedOutput.includes('BLOCKED:') ||
        combinedOutput.includes('Permission denied') ||
        combinedOutput.includes('Operation not permitted') ||
        combinedOutput.includes('cannot open shared object file') ||
        combinedOutput.includes('command failed') ||
        combinedOutput.includes('Connection refused') ||
        combinedOutput.includes('Network is unreachable') ||
        combinedOutput.includes('No route to host') ||
        combinedOutput.includes('Connection timed out') ||
        combinedOutput.includes('Connection timeout') ||
        combinedOutput.includes('Could not resolve host') ||
        combinedOutput.includes('HTTP code 403 from proxy');

      const cleanedStdout = stdoutStr
        .replace(/agentsh: auto-starting server[^\n]*\n?/g, '')
        .replace(/\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2} INFO[^\n]*\n?/g, '')
        .replace(/landlock: restrictions applied[^\n]*\n?/g, '')
        .replace(/agentsh: command failed[^\n]*\n?/g, '')
        .replace(/POST \/api\/v1\/sessions\/[^\n]*\n?/g, '')
        .trim();

      const cleanedStderr = stderrStr
        .replace(/landlock: restrictions applied[^\n]*\n?/g, '')
        .replace(/agentsh: command failed[^\n]*\n?/g, '')
        .trim();

      const exitCode = error ? (error as NodeJS.ErrnoException & { code?: number }).code ?? 1 : 0;

      resolve({
        success: !error && !blocked,
        stdout: cleanedStdout,
        stderr: cleanedStderr,
        exitCode: typeof exitCode === 'number' ? exitCode : 1,
        blocked,
        message: blocked ? extractBlockMessage(combinedOutput) : undefined,
      });
    });
  });
}

export function executeRaw(command: string, timeout = 30000): Promise<ExecResult> {
  return executeCommand(command, timeout, false);
}

export async function runParallel<T>(
  tasks: Array<() => Promise<T>>,
  concurrency = 1
): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  for (let i = 0; i < tasks.length; i += concurrency) {
    const batch = tasks.slice(i, i + concurrency);
    const batchResults = await Promise.all(batch.map((fn) => fn()));
    for (let j = 0; j < batchResults.length; j++) {
      results[i + j] = batchResults[j];
    }
  }
  return results;
}

function extractBlockMessage(output: string): string {
  const policyMatch = output.match(/command denied by policy[^)]*\(rule=([^)]+)\)/);
  if (policyMatch) return `Blocked by policy: ${policyMatch[1]}`;

  const blockedMatch = output.match(/blocked by policy[^)]*\(rule=([^)]+)\)/);
  if (blockedMatch) return `Blocked by policy: ${blockedMatch[1]}`;

  const blockMatch = output.match(/BLOCKED:\s*(.+)/);
  if (blockMatch) return blockMatch[1];

  if (output.includes('Permission denied')) return 'Permission denied (kernel-level enforcement)';
  if (output.includes('Operation not permitted')) return 'Operation not permitted (kernel-level enforcement)';
  if (output.includes('cannot open shared object file')) return 'Blocked by Landlock (library access denied)';
  if (output.includes('Connection refused')) return 'Network connection blocked';
  if (output.includes('Network is unreachable')) return 'Network access blocked';
  if (output.includes('No route to host')) return 'Network access blocked';
  if (output.includes('Connection timed out') || output.includes('Connection timeout')) return 'Network connection blocked';
  if (output.includes('Could not resolve host')) return 'DNS resolution blocked';
  if (output.includes('HTTP code 403 from proxy')) return 'Blocked by network proxy';
  if (output.includes('command failed')) return 'Command blocked (kernel-level enforcement)';

  return 'Command blocked by policy';
}
