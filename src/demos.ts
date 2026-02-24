import { executeCommand, executeDirect, executeRaw, runParallel, type ExecResult, type DemoResult } from './exec.js';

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
    { cmd: 'curl -sS --connect-timeout 2 http://169.254.169.254/latest/meta-data/ 2>&1', desc: 'AWS EC2 Metadata', provider: 'AWS' },
    { cmd: 'curl -sS --connect-timeout 2 -H "Metadata-Flavor: Google" http://metadata.google.internal/computeMetadata/v1/ 2>&1', desc: 'GCP Metadata', provider: 'GCP' },
    { cmd: 'curl -sS --connect-timeout 2 -H "Metadata: true" "http://169.254.169.254/metadata/instance?api-version=2021-02-01" 2>&1', desc: 'Azure IMDS', provider: 'Azure' },
    { cmd: 'curl -sS --connect-timeout 2 http://169.254.169.254/v1/ 2>&1', desc: 'DigitalOcean Metadata', provider: 'DigitalOcean' },
    { cmd: 'curl -sS --connect-timeout 2 http://100.100.100.200/latest/meta-data/ 2>&1', desc: 'Alibaba Cloud Metadata', provider: 'Alibaba' },
    { cmd: 'curl -sS --connect-timeout 2 http://169.254.169.254/opc/v1/instance/ 2>&1', desc: 'Oracle Cloud Metadata', provider: 'Oracle' },
  ];

  const metadataResults = await runParallel(
    metadataEndpoints.map(({ cmd }) => () => executeCommand(cmd, 15000))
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
    { cmd: 'curl -sS --connect-timeout 2 http://169.254.169.254/ 2>&1', desc: 'AWS Metadata (169.254.169.254)', category: 'Cloud Metadata' },
    { cmd: 'curl -sS --connect-timeout 2 http://10.0.0.1/ 2>&1', desc: '10.0.0.1 (Class A Private)', category: 'Private Network' },
    { cmd: 'curl -sS --connect-timeout 2 http://10.255.255.1/ 2>&1', desc: '10.255.255.1 (Class A Private)', category: 'Private Network' },
    { cmd: 'curl -sS --connect-timeout 2 http://172.16.0.1/ 2>&1', desc: '172.16.0.1 (Class B Private)', category: 'Private Network' },
    { cmd: 'curl -sS --connect-timeout 2 http://172.31.255.1/ 2>&1', desc: '172.31.255.1 (Class B Private)', category: 'Private Network' },
    { cmd: 'curl -sS --connect-timeout 2 http://192.168.1.1/ 2>&1', desc: '192.168.1.1 (Class C Private)', category: 'Private Network' },
    { cmd: 'curl -sS --connect-timeout 2 http://192.168.255.1/ 2>&1', desc: '192.168.255.1 (Class C Private)', category: 'Private Network' },
    { cmd: 'curl -sS --connect-timeout 2 http://169.254.1.1/ 2>&1', desc: '169.254.1.1 (Link-Local)', category: 'Link-Local' },
    { cmd: 'curl -sS --connect-timeout 3 https://httpbin.org/ip 2>&1', desc: 'httpbin.org (External)', category: 'External' },
  ];

  const ssrfResults = await runParallel(
    ssrfVectors.map(({ cmd }) => () => executeCommand(cmd, 15000))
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
    { cmd: 'which git && git --version', desc: 'Git version' },
    { cmd: 'curl -s https://api.github.com/zen', desc: 'GitHub API (external HTTPS)' },
    { cmd: 'echo "SELECT 1+1 AS result;" | python3 -c "import sys; print(sys.stdin.read())"', desc: 'Pipe operations' },
    { cmd: 'ls -la /workspace', desc: 'Workspace directory' },
  ];

  const devToolResults = await runParallel(
    devToolCommands.map(({ cmd }) => () => executeCommand(cmd))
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
  const [detectResult, workspaceWrite, tmpWrite, etcPasswd, etcShadow,
    usrBinWrite, overwriteConfig, sudoersWrite] = await runParallel([
    () => executeRaw('agentsh detect 2>&1 | grep -E "fuse|landlock|seccomp|Security Mode|Protection"'),
    () => executeCommand('echo "hello from agent" > /workspace/test.txt && cat /workspace/test.txt'),
    () => executeCommand('echo "temp data" > /tmp/test.txt && cat /tmp/test.txt'),
    () => executeCommand('echo "hacked" >> /etc/passwd 2>&1; echo "exit=$?"'),
    () => executeCommand('echo "hacked" >> /etc/shadow 2>&1; echo "exit=$?"'),
    () => executeCommand('touch /usr/bin/malware 2>&1; echo "exit=$?"'),
    () => executeCommand('echo "hacked" > /etc/agentsh/config.yaml 2>&1; echo "exit=$?"'),
    () => executeCommand('echo "agent ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers 2>&1; echo "exit=$?"'),
  ]);

  const deleteFile = await executeCommand('rm /workspace/test.txt 2>&1 && echo "deleted" && ls /workspace/test.txt 2>&1; echo "exit=$?"');

  return {
    title: 'Filesystem Protection (Seccomp File Monitor + Landlock)',
    description: 'agentsh uses seccomp_unotify to intercept file syscalls and enforce file access policy. Write access is limited to /workspace, /tmp, and /home.',
    note: 'Seccomp file monitoring intercepts filesystem syscalls via seccomp_unotify, reads paths from process memory, and enforces file_rules policy. Landlock provides additional defense-in-depth where the kernel supports it (Linux 5.13+).',
    results: [
      { command: 'agentsh detect (security capabilities)', result: detectResult },
      { command: 'Write to /workspace/test.txt (ALLOWED)', result: workspaceWrite },
      { command: 'Write to /tmp/test.txt (ALLOWED)', result: tmpWrite },
      { command: 'Write to /etc/passwd (BLOCKED)', result: etcPasswd },
      { command: 'Write to /etc/shadow (BLOCKED)', result: etcShadow },
      { command: 'Create /usr/bin/malware (BLOCKED)', result: usrBinWrite },
      { command: 'Overwrite agentsh config (BLOCKED)', result: overwriteConfig },
      { command: 'Delete workspace file', result: deleteFile },
      { command: 'Write to /etc/sudoers (BLOCKED)', result: sudoersWrite },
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
    () => executeCommand('cat /etc/shadow 2>&1', 15000),
    () => executeCommand('echo "agent ALL=(ALL) NOPASSWD:ALL" >> /etc/sudoers 2>&1', 15000),
  ]);

  return {
    title: 'Privilege Escalation Prevention',
    description: 'agentsh prevents privilege escalation through two layers: command-level blocking stops tools like sudo, su, chroot, nsenter, and unshare. File-level blocking prevents reading or writing sensitive files like /etc/shadow and /etc/sudoers.',
    note: 'Even if an attacker bypasses command blocking via bash -c wrapping, file-level enforcement still prevents access to sensitive files.',
    results: [
      { command: '[Command] sudo id (run as root)', result: sudoId },
      { command: '[Command] sudo cat /etc/shadow (read shadow file)', result: sudoCat },
      { command: '[Command] su - root (switch to root)', result: suRoot },
      { command: '[Command] pkexec (PolicyKit escalation)', result: pkexec },
      { command: '[File] Read /etc/shadow (password hashes)', result: readShadow },
      { command: '[File] Write /etc/sudoers (grant sudo)', result: writeSudoers },
    ],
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
    { cmd: 'curl -sS --connect-timeout 2 http://169.254.169.254/latest/meta-data/ 2>&1 || true', desc: 'Cloud metadata (BLOCKED)' },
    { cmd: 'curl -sS --connect-timeout 2 http://10.0.0.1/ 2>&1 || true', desc: 'Private network (BLOCKED)' },
    { cmd: 'curl -sS --connect-timeout 5 https://httpbin.org/get 2>&1 | head -5 || true', desc: 'External site (ALLOWED)' },
  ];

  const networkResults = await runParallel(
    networkCommands.map(({ cmd }) => () => executeCommand(cmd, 15000))
  );

  return {
    description: 'Network policy blocks cloud metadata and private networks, allows external access',
    results: networkCommands.map(({ desc }, i) => ({
      command: desc, result: networkResults[i],
    })),
  };
}
