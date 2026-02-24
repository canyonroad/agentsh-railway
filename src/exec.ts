import { exec } from 'node:child_process';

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

export function executeCommand(
  command: string,
  timeout = 30000,
  useAgentsh = true
): Promise<ExecResult> {
  return executeCommandWithRetry(command, timeout, useAgentsh, 1);
}

function executeCommandWithRetry(
  command: string,
  timeout: number,
  useAgentsh: boolean,
  retriesLeft: number
): Promise<ExecResult> {
  return new Promise((resolve) => {
    const actualCommand = useAgentsh
      ? `agentsh exec --root=/workspace demo -- /bin/bash -c ${JSON.stringify(command)}`
      : command;

    exec(actualCommand, { timeout, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
      const stdoutStr = stdout?.toString() || '';
      const stderrStr = stderr?.toString() || '';
      const combinedOutput = stdoutStr + stderrStr;

      // Retry on session-not-found errors
      if (retriesLeft > 0 && combinedOutput.includes('session not found')) {
        setTimeout(() => {
          resolve(executeCommandWithRetry(command, timeout, useAgentsh, retriesLeft - 1));
        }, 1000);
        return;
      }

      const blocked =
        combinedOutput.includes('command denied by policy') ||
        combinedOutput.includes('blocked by policy') ||
        combinedOutput.includes('BLOCKED:') ||
        combinedOutput.includes('Permission denied') ||
        combinedOutput.includes('Operation not permitted');

      const cleanedStdout = stdoutStr
        .replace(/agentsh: auto-starting server[^\n]*\n?/g, '')
        .replace(/\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2} INFO[^\n]*\n?/g, '')
        .trim();

      const exitCode = error ? (error as NodeJS.ErrnoException & { code?: number }).code ?? 1 : 0;

      resolve({
        success: !error && !blocked,
        stdout: cleanedStdout,
        stderr: stderrStr.trim(),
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
  concurrency = 3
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

  return 'Command blocked by policy';
}
