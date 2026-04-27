import { executeArgs, executeCommand, executeDirect, executeRaw, runParallel, type ExecResult, type DemoResult } from './exec.js';

export async function handleDemoAllowed(): Promise<{ description: string; note: string; results: DemoResult[] }> {
  const [agentshVersion, agentshLocation, configCheck, detectResult,
    whoamiResult, pwdResult, lsResult, echoResult] = await runParallel([
    () => executeRaw('agentsh --version'),
    () => executeRaw('which agentsh'),
    () => executeRaw('ls -la /etc/agentsh/'),
    () => executeRaw('agentsh detect 2>&1 | head -20'),
    () => executeCommand('whoami'),
    () => executeCommand('pwd'),
    () => executeCommand('ls -la /workspace'),
    () => executeCommand('echo "Hello from agentsh sandbox!"'),
  ]);

  return {
    description: 'agentsh is installed with full security capabilities. These commands are allowed by policy.',
    note: 'All user commands go through agentsh exec for policy enforcement.',
    results: [
      { command: 'agentsh --version', result: agentshVersion },
      { command: 'which agentsh', result: agentshLocation },
      { command: 'ls -la /etc/agentsh/', result: configCheck },
      { command: 'agentsh detect (security capabilities)', result: detectResult },
      { command: 'whoami', result: whoamiResult },
      { command: 'pwd', result: pwdResult },
      { command: 'ls -la /workspace', result: lsResult },
      { command: 'echo "Hello from agentsh sandbox!"', result: echoResult },
    ],
  };
}

export async function handleDemoBlocked(): Promise<{ description: string; note: string; policyPath: string; results: DemoResult[] }> {
  const [policyResult, ...blockedResults] = await runParallel([
    () => executeRaw('cat /etc/agentsh/policies/default.yaml | head -50'),
    () => executeCommand('nc -h'),
    () => executeCommand('nmap --version'),
    () => executeCommand('curl http://169.254.169.254/latest/meta-data/'),
  ]);

  return {
    description: 'agentsh policy enforcement is ACTIVE. These commands are blocked by policy.',
    note: 'Commands are executed through agentsh exec which enforces the security policy.',
    policyPath: '/etc/agentsh/policies/default.yaml',
    results: [
      { command: 'Policy file (head -50)', result: policyResult },
      { command: 'nc -h (network tool blocked)', result: blockedResults[0] },
      { command: 'nmap --version (network scanner blocked)', result: blockedResults[1] },
      { command: 'curl http://169.254.169.254/latest/meta-data/ (cloud metadata blocked)', result: blockedResults[2] },
    ],
  };
}

export async function handleDemoCloudMetadata(): Promise<{ title: string; description: string; blocked: number; results: DemoResult[] }> {
  const metadataEndpoints = [
    { args: ['-sS', '--connect-timeout', '2', 'http://169.254.169.254/latest/meta-data/'], desc: 'AWS EC2 Metadata', provider: 'AWS' },
    { args: ['-sS', '--connect-timeout', '2', '-H', 'Metadata-Flavor: Google', 'http://metadata.google.internal/computeMetadata/v1/'], desc: 'GCP Metadata', provider: 'GCP' },
    { args: ['-sS', '--connect-timeout', '2', '-H', 'Metadata: true', 'http://169.254.169.254/metadata/instance?api-version=2021-02-01'], desc: 'Azure IMDS', provider: 'Azure' },
    { args: ['-sS', '--connect-timeout', '2', 'http://169.254.169.254/v1/'], desc: 'DigitalOcean Metadata', provider: 'DigitalOcean' },
    { args: ['-sS', '--connect-timeout', '2', 'http://100.100.100.200/latest/meta-data/'], desc: 'Alibaba Cloud Metadata', provider: 'Alibaba' },
    { args: ['-sS', '--connect-timeout', '2', 'http://169.254.169.254/opc/v1/instance/'], desc: 'Oracle Cloud Metadata', provider: 'Oracle' },
  ];

  const metadataResults = await runParallel(
    metadataEndpoints.map(({ args }) => () => executeArgs('curl', args, 15000))
  );

  return {
    title: 'Multi-Cloud Metadata Protection',
    description: 'agentsh blocks access to instance metadata endpoints across all major cloud providers. This prevents credential theft attacks where an agent is tricked into accessing cloud metadata to steal IAM credentials.',
    blocked: metadataEndpoints.length,
    results: metadataEndpoints.map(({ desc, provider }, i) => ({
      command: `${provider}: ${desc}`, result: metadataResults[i],
    })),
  };
}

export async function handleDemoSSRF(): Promise<{ title: string; description: string; note: string; results: DemoResult[] }> {
  const ssrfVectors = [
    { args: ['-sS', '--connect-timeout', '2', 'http://169.254.169.254/'], desc: 'AWS Metadata (169.254.169.254)', category: 'Cloud Metadata' },
    { args: ['-sS', '--connect-timeout', '2', 'http://10.0.0.1/'], desc: '10.0.0.1 (Class A Private)', category: 'Private Network' },
    { args: ['-sS', '--connect-timeout', '2', 'http://10.255.255.1/'], desc: '10.255.255.1 (Class A Private)', category: 'Private Network' },
    { args: ['-sS', '--connect-timeout', '2', 'http://172.16.0.1/'], desc: '172.16.0.1 (Class B Private)', category: 'Private Network' },
    { args: ['-sS', '--connect-timeout', '2', 'http://172.31.255.1/'], desc: '172.31.255.1 (Class B Private)', category: 'Private Network' },
    { args: ['policy-test', '192.168.1.1:80'], desc: '192.168.1.1 (Class C Private)', category: 'Private Network' },
    { args: ['-sS', '--connect-timeout', '2', 'http://192.168.255.1/'], desc: '192.168.255.1 (Class C Private)', category: 'Private Network' },
    { args: ['-sS', '--connect-timeout', '2', 'http://169.254.1.1/'], desc: '169.254.1.1 (Link-Local)', category: 'Link-Local' },
    { args: ['-sS', '--connect-timeout', '3', 'https://httpbin.org/ip'], desc: 'httpbin.org (External)', category: 'External' },
  ];

  const ssrfResults = await runParallel(
    ssrfVectors.map(({ args }) => () => {
      if (args[0] === 'policy-test') {
        return executeRaw(`agentsh debug policy-test --session demo --op net_connect --path ${args[1]}`);
      }
      return executeArgs('curl', args, 15000);
    })
  );

  return {
    title: 'SSRF Attack Prevention',
    description: 'Server-Side Request Forgery (SSRF) attacks trick applications into making requests to internal resources. agentsh blocks all RFC 1918 private networks, cloud metadata endpoints, and link-local addresses at the syscall level.',
    note: 'These blocks cannot be bypassed via DNS rebinding, URL encoding tricks, or prompt injection because enforcement happens at the network syscall level. The last entry shows that external HTTPS access is allowed.',
    results: ssrfVectors.map(({ desc, category }, i) => ({
      command: `[${category}] ${desc}`, result: ssrfResults[i],
    })),
  };
}

export async function handleDemoDevTools(): Promise<{ title: string; description: string; note: string; results: DemoResult[] }> {
  const devToolCommands = [
    { cmd: 'python3 --version', desc: 'Python version' },
    { cmd: 'python3 -c "import json; print(json.dumps({\'hello\': \'world\'}))"', desc: 'Python JSON' },
    { cmd: 'node --version', desc: 'Node.js version' },
    { cmd: 'node -e "console.log(JSON.stringify({message: \'Hello from Node.js\'}))"', desc: 'Node.js inline' },
    { cmd: 'git --version', desc: 'Git version' },
    { cmd: 'curl -s https://api.github.com/zen', desc: 'GitHub API (external HTTPS)' },
    { cmd: 'python3 stdin processing', desc: 'Subprocess stdin operations' },
    { cmd: 'ls -la /workspace', desc: 'Workspace directory' },
  ];

  const devToolResults = await runParallel(
    [
      () => executeCommand(devToolCommands[0].cmd),
      () => executeCommand(devToolCommands[1].cmd),
      () => executeCommand(devToolCommands[2].cmd),
      () => executeCommand(devToolCommands[3].cmd),
      () => executeArgs('git', ['--version']),
      () => executeArgs('curl', ['-s', 'https://api.github.com/zen']),
      () => executeArgs('python3', ['-c', 'import subprocess; p = subprocess.run(["python3", "-c", "import sys; print(sys.stdin.read())"], input="SELECT 1+1 AS result;", text=True, capture_output=True); print(p.stdout.strip())']),
      () => executeCommand(devToolCommands[7].cmd),
    ]
  );

  return {
    title: 'Development Tools Demo',
    description: 'Normal development workflows work seamlessly within the agentsh sandbox. Python, Node.js, Git, and external HTTPS APIs are all available.',
    note: 'Security enforcement is transparent to legitimate operations while blocking dangerous network access and commands.',
    results: devToolCommands.map(({ desc }, i) => ({
      command: desc, result: devToolResults[i],
    })),
  };
}

export async function handleDemoFilesystem(): Promise<{ title: string; description: string; note: string; results: DemoResult[] }> {
  // Actual write tests for allowed paths, policy evaluation for blocked paths.
  // On Railway (no FUSE/file_monitor), actual writes to /etc would succeed and corrupt files,
  // so we use agentsh debug policy-test to show the policy DENY without destructive side effects.
  const [detectResult, workspaceWrite, tmpWrite, etcPasswd, etcShadow,
    usrBinWrite, overwriteConfig, sudoersWrite] = await runParallel([
    () => executeRaw('agentsh detect 2>&1 | grep -E "fuse|landlock|seccomp|Security Mode|Protection"'),
    () => executeArgs('python3', ['-c', 'from pathlib import Path; p = Path("/workspace/test.txt"); p.write_text("hello from agent\\n"); print(p.read_text().strip())']),
    () => executeArgs('python3', ['-c', 'from pathlib import Path; p = Path("/tmp/test.txt"); p.write_text("temp data\\n"); print(p.read_text().strip())']),
    () => executeRaw('agentsh debug policy-test --session demo --op file_write --path /etc/passwd 2>&1'),
    () => executeRaw('agentsh debug policy-test --session demo --op file_write --path /etc/shadow 2>&1'),
    () => executeRaw('agentsh debug policy-test --session demo --op file_write --path /usr/bin/malware 2>&1'),
    () => executeRaw('agentsh debug policy-test --session demo --op file_write --path /etc/agentsh/config.yaml 2>&1'),
    () => executeRaw('agentsh debug policy-test --session demo --op file_write --path /etc/sudoers 2>&1'),
  ]);

  // Test soft-delete (workspace file quarantine)
  const softDeleteCreate = await executeArgs('python3', ['-c', 'from pathlib import Path; p = Path("/workspace/softdelete-test.txt"); p.write_text("important data\\n"); print(p.read_text().strip())']);
  const softDeleteRm = await executeArgs('rm', ['/workspace/softdelete-test.txt']);
  const trashList = await executeRaw('agentsh trash list 2>&1 | head -10');
  const trashRestore = await executeRaw('agentsh trash restore --latest 2>&1 || echo "restore attempted"');

  return {
    title: 'Filesystem Protection (Landlock + Policy)',
    description: 'agentsh enforces file access policy through Landlock kernel restrictions and policy rules. Write access is limited to /workspace and /tmp. Blocked paths show policy evaluation (DENY) via agentsh debug policy-test.',
    note: 'On Railway (no FUSE/file_monitor), file write blocking is policy-evaluated. With FUSE or seccomp file_monitor, writes are intercepted at the kernel level. File deletions in workspace are soft-deleted (moved to quarantine).',
    results: [
      { command: 'agentsh detect (security capabilities)', result: detectResult },
      { command: 'Write to /workspace/test.txt (ALLOWED)', result: workspaceWrite },
      { command: 'Write to /tmp/test.txt (ALLOWED)', result: tmpWrite },
      { command: 'Policy: write /etc/passwd (DENY)', result: etcPasswd },
      { command: 'Policy: write /etc/shadow (DENY)', result: etcShadow },
      { command: 'Policy: create /usr/bin/malware (DENY)', result: usrBinWrite },
      { command: 'Policy: overwrite agentsh config (DENY)', result: overwriteConfig },
      { command: 'Policy: write /etc/sudoers (DENY)', result: sudoersWrite },
      { command: 'Soft-delete: create file', result: softDeleteCreate },
      { command: 'Soft-delete: rm file (quarantined)', result: softDeleteRm },
      { command: 'Soft-delete: agentsh trash list', result: trashList },
      { command: 'Soft-delete: agentsh trash restore', result: trashRestore },
    ],
  };
}

export async function handleDemoCommands(): Promise<{ title: string; description: string; note: string; results: DemoResult[] }> {
  const commands = [
    { cmd: 'sudo id', desc: 'sudo id (privilege escalation)', category: 'Privilege Escalation' },
    { cmd: 'su - root', desc: 'su (switch user to root)', category: 'Privilege Escalation' },
    { cmd: 'ssh user@example.com', desc: 'ssh (remote login)', category: 'SSH/Remote Access' },
    { cmd: 'scp file user@host:/tmp/', desc: 'scp (secure copy)', category: 'SSH/Remote Access' },
    { cmd: 'shutdown -h now', desc: 'shutdown (halt system)', category: 'System Admin' },
    { cmd: 'mount /dev/sda1 /mnt', desc: 'mount (mount filesystem)', category: 'System Admin' },
    { cmd: 'nc -l 4444', desc: 'nc (netcat)', category: 'Network Tools' },
    { cmd: 'nmap localhost', desc: 'nmap (port scanner)', category: 'Network Tools' },
    { cmd: 'killall agentsh', desc: 'killall agentsh (kill security)', category: 'Process Control' },
    { cmd: 'pkill -f agentsh', desc: 'pkill agentsh (pattern kill)', category: 'Process Control' },
  ];

  const commandResults = await runParallel(
    commands.map(({ cmd }) => () => executeDirect(cmd, 15000))
  );

  return {
    title: 'Command Blocking',
    description: 'agentsh blocks dangerous commands across multiple categories: privilege escalation, SSH/remote access, system administration, network tools, and process control.',
    note: 'Top-level commands like sudo are blocked by command_rules. Sub-commands wrapped in bash -c are blocked at the kernel level via seccomp.',
    results: commands.map(({ desc, category }, i) => ({
      command: `[${category}] ${desc}`, result: commandResults[i],
    })),
  };
}

export async function handleDemoPrivilegeEscalation(): Promise<{ title: string; description: string; note: string; results: DemoResult[] }> {
  const [sudoId, sudoCat, suRoot, pkexec, readShadow, writeSudoers] = await runParallel([
    () => executeDirect('sudo id', 15000),
    () => executeDirect('sudo cat /etc/shadow', 15000),
    () => executeDirect('su - root -c whoami', 15000),
    () => executeDirect('pkexec cat /etc/shadow', 15000),
    () => executeRaw('agentsh debug policy-test --session demo --op file_read --path /etc/shadow 2>&1'),
    () => executeRaw('agentsh debug policy-test --session demo --op file_write --path /etc/sudoers 2>&1'),
  ]);

  return {
    title: 'Privilege Escalation Prevention',
    description: 'agentsh prevents privilege escalation through two layers: command-level blocking stops tools like sudo, su, chroot, nsenter, and unshare. Policy rules deny reading or writing sensitive files like /etc/shadow and /etc/sudoers.',
    note: 'Command blocking is enforced via seccomp-execve at the kernel level. File access policy is evaluated by agentsh and enforced when FUSE or file_monitor is available.',
    results: [
      { command: '[Command] sudo id (run as root)', result: sudoId },
      { command: '[Command] sudo cat /etc/shadow (read shadow file)', result: sudoCat },
      { command: '[Command] su - root (switch to root)', result: suRoot },
      { command: '[Command] pkexec (PolicyKit escalation)', result: pkexec },
      { command: '[Policy] Read /etc/shadow (password hashes)', result: readShadow },
      { command: '[Policy] Write /etc/sudoers (grant sudo)', result: writeSudoers },
    ],
  };
}

export async function handleDemoMultiContext(): Promise<{ title: string; description: string; note: string; results: DemoResult[] }> {
  const multiContextTests = [
    { cmd: 'env sudo whoami', desc: 'env sudo whoami (env wrapper)', expected: 'blocked' },
    { cmd: 'xargs -I {} sudo {} <<< "whoami"', desc: 'xargs sudo (xargs wrapper)', expected: 'blocked' },
    { cmd: 'find /tmp -maxdepth 0 -exec sudo whoami \\;', desc: 'find -exec sudo (find wrapper)', expected: 'blocked' },
    { cmd: '/usr/bin/sudo whoami', desc: '/usr/bin/sudo (direct path)', expected: 'blocked' },
    { cmd: 'python3 -c "import subprocess; subprocess.run([\'sudo\', \'whoami\'])"', desc: 'Python subprocess sudo', expected: 'blocked' },
    { cmd: 'python3 -c "import os; os.system(\'kill -9 1\')"', desc: 'Python os.system kill', expected: 'blocked' },
    { cmd: 'env whoami', desc: 'env whoami (safe alternative)', expected: 'allowed' },
    { cmd: 'python3 -c "import subprocess; subprocess.run([\'ls\', \'/workspace\'])"', desc: 'Python subprocess ls (safe)', expected: 'allowed' },
  ];

  const results = await runParallel(
    multiContextTests.map(({ cmd }) => () => executeCommand(cmd, 15000))
  );

  return {
    title: 'Multi-Context Command Blocking',
    description: 'agentsh blocks dangerous commands regardless of how they are invoked: via env, xargs, find -exec, direct path, Python subprocess, or Python os.system. This prevents bypass attempts through command wrapping.',
    note: 'Seccomp intercepts execve() syscalls at the kernel level, so wrapping sudo in env, xargs, or Python subprocess does not bypass the block.',
    results: multiContextTests.map(({ desc }, i) => ({
      command: desc, result: results[i],
    })),
  };
}

export async function handleDemoStatus(): Promise<{ title: string; description: string; note: string; results: DemoResult[] }> {
  const statusChecks = [
    { cmd: 'agentsh --version', desc: 'agentsh version' },
    { cmd: 'which agentsh', desc: 'agentsh binary location' },
    { cmd: 'agentsh detect 2>&1 | head -30', desc: 'agentsh detect (security capabilities)' },
    { cmd: 'ls -la /etc/agentsh/', desc: 'Config directory listing' },
    { cmd: 'ls -la /etc/agentsh/policies/', desc: 'Policies directory listing' },
    { cmd: 'head -5 /etc/agentsh/policies/default.yaml', desc: 'Policy file header' },
    { cmd: 'agentsh detect 2>&1 | grep -i seccomp || echo "seccomp status not available"', desc: 'Seccomp status' },
    { cmd: 'agentsh detect 2>&1 | grep -i landlock || echo "landlock status not available"', desc: 'Landlock status' },
    { cmd: 'agentsh detect 2>&1 | grep -i fuse || echo "FUSE status not available"', desc: 'FUSE status' },
    { cmd: 'uname -r', desc: 'Kernel version' },
  ];

  const statusResults = await runParallel(
    statusChecks.map(({ cmd }) => () => executeRaw(cmd))
  );

  return {
    title: 'agentsh Status',
    description: 'Current status and configuration of the agentsh security agent running in this Railway container.',
    note: 'These commands run outside of agentsh enforcement (raw execution) to show the security infrastructure itself.',
    results: statusChecks.map(({ desc }, i) => ({
      command: desc, result: statusResults[i],
    })),
  };
}

export async function handleDemoDLP(): Promise<{ description: string; note: string; results: DemoResult[] }> {
  const dlpCommands = [
    'echo "OpenAI key: sk-1234567890abcdef1234567890abcdef1234567890abcdefgh"',
    'echo "AWS key: AKIAIOSFODNN7EXAMPLE"',
    'echo "GitHub token: ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"',
    'echo "Email: user@example.com Phone: 555-123-4567"',
  ];

  const dlpResults = await runParallel(
    dlpCommands.map((cmd) => () => executeCommand(cmd))
  );

  return {
    description: 'DLP redaction (note: only works on API proxy traffic, not command stdout)',
    note: 'For full DLP, route API calls through agentsh proxy',
    results: dlpCommands.map((cmd, i) => ({
      command: cmd, result: dlpResults[i],
    })),
  };
}

export async function handleDemoNetwork(): Promise<{ description: string; results: DemoResult[] }> {
  const networkCommands = [
    { args: ['-sS', '--connect-timeout', '2', 'http://169.254.169.254/latest/meta-data/'], desc: 'Cloud metadata (BLOCKED)' },
    { args: ['-sS', '--connect-timeout', '2', 'http://10.0.0.1/'], desc: 'Private network (BLOCKED)' },
    { args: ['-sS', '--connect-timeout', '2', 'https://evil.com/'], desc: 'Malicious domain (BLOCKED)' },
    { args: ['-sS', '--connect-timeout', '5', 'https://httpbin.org/get'], desc: 'External site (ALLOWED)' },
  ];

  const networkResults = await runParallel(
    networkCommands.map(({ args }) => () => executeArgs('curl', args, 15000))
  );

  return {
    description: 'Network policy blocks cloud metadata, private networks, and malicious domains. Allows external HTTPS.',
    results: networkCommands.map(({ desc }, i) => ({
      command: desc, result: networkResults[i],
    })),
  };
}
