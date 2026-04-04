const UTM_AGENTSH = 'utm_source=railway-demo&utm_medium=web&utm_campaign=agentsh-demo';
const UTM_CANYON_ROAD = 'utm_source=agentsh-railway-demo&utm_medium=web&utm_campaign=agentsh-demo';
const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW = 60;

export function getHtmlTemplate(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>agentsh Live Demo - Secure AI Agent Execution on Railway</title>
  <meta name="description" content="Try agentsh live on Railway. See syscall-level enforcement block dangerous commands and network access in real-time.">
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><rect width='24' height='24' rx='4' fill='%232D6A4F'/><polyline points='5 16 10 11 5 6' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/><line x1='12' y1='18' x2='19' y2='18' stroke='white' stroke-width='2' stroke-linecap='round'/></svg>" type="image/svg+xml">
  <meta property="og:image" content="https://www.agentsh.org/og-image.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --evergreen: #0E4A33;
      --moss: #4FA36A;
      --river: #1A8890;
      --mist: #F4F8F6;
      --white: #ffffff;
      --pine-black: #06100C;
      --deep-fir: #0A2A1F;
      --clay: #C86A3E;
      --sunlit: #E2B84A;
      --border-subtle: #e2e8e5;
      --terminal-bg: #0a1612;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      background: var(--mist);
      color: var(--pine-black);
      line-height: 1.6;
      min-height: 100vh;
    }
    .container { max-width: 1000px; margin: 0 auto; padding: 40px 20px; }

    /* Header */
    .header { text-align: center; margin-bottom: 48px; }
    .logo-link {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      text-decoration: none;
      margin-bottom: 16px;
    }
    .logo-mark {
      width: 48px; height: 48px;
      border-radius: 12px;
      background: var(--evergreen);
      display: flex; align-items: center; justify-content: center;
    }
    .logo-mark svg { width: 28px; height: 28px; }
    .logo-text {
      font-family: 'DM Serif Display', serif;
      font-size: 32px;
      color: var(--pine-black);
    }
    h1 {
      font-family: 'DM Serif Display', serif;
      font-size: 42px;
      color: var(--pine-black);
      margin-bottom: 12px;
      font-weight: 400;
    }
    .subtitle {
      font-size: 18px;
      color: var(--deep-fir);
      opacity: 0.8;
      max-width: 600px;
      margin: 0 auto 8px;
    }
    .powered-by { font-size: 14px; color: var(--deep-fir); opacity: 0.6; }
    .powered-by a { color: var(--evergreen); text-decoration: none; font-weight: 500; }
    .powered-by a:hover { text-decoration: underline; }

    /* Feature Grid */
    .feature-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
      margin-bottom: 40px;
    }
    .feature {
      background: var(--white);
      border: 1px solid var(--border-subtle);
      border-radius: 12px;
      padding: 20px;
      transition: transform 0.2s, box-shadow 0.2s;
    }
    .feature:hover {
      transform: translateY(-2px);
      box-shadow: 0 8px 24px rgba(14, 74, 51, 0.08);
    }
    .feature h3 {
      font-family: 'DM Serif Display', serif;
      font-size: 18px;
      color: var(--evergreen);
      margin-bottom: 8px;
      font-weight: 400;
    }
    .feature p { font-size: 14px; color: var(--deep-fir); opacity: 0.8; }

    /* Terminal Card */
    h2 {
      font-family: 'DM Serif Display', serif;
      font-size: 28px;
      color: var(--pine-black);
      margin-bottom: 16px;
      font-weight: 400;
    }
    .card {
      background: var(--white);
      border: 1px solid var(--border-subtle);
      border-radius: 16px;
      padding: 24px;
      margin-bottom: 32px;
      box-shadow: 0 4px 16px rgba(14, 74, 51, 0.04);
    }
    .input-row { display: flex; gap: 12px; margin-bottom: 16px; }
    #command {
      flex: 1;
      padding: 12px 16px;
      background: var(--mist);
      border: 1px solid var(--border-subtle);
      color: var(--pine-black);
      border-radius: 8px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 14px;
    }
    #command:focus {
      outline: none;
      border-color: var(--evergreen);
      box-shadow: 0 0 0 3px rgba(14, 74, 51, 0.1);
    }
    #command::placeholder { color: var(--deep-fir); opacity: 0.5; }

    .btn {
      background: var(--evergreen);
      color: var(--white);
      border: none;
      padding: 12px 24px;
      border-radius: 8px;
      cursor: pointer;
      font-weight: 600;
      font-size: 14px;
      transition: background 0.2s, transform 0.1s;
    }
    .btn:hover { background: var(--deep-fir); }
    .btn:active { transform: scale(0.98); }
    .btn:disabled { background: var(--border-subtle); cursor: not-allowed; color: var(--deep-fir); }
    .btn-secondary {
      background: var(--mist);
      color: var(--evergreen);
      border: 1px solid var(--border-subtle);
    }
    .btn-secondary:hover { background: var(--white); border-color: var(--evergreen); }

    .button-row { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }

    .rate-limit-info {
      font-size: 13px;
      color: var(--deep-fir);
      opacity: 0.6;
      margin-bottom: 16px;
    }

    /* Terminal Output */
    .output-label {
      font-size: 13px;
      font-weight: 600;
      color: var(--deep-fir);
      margin-bottom: 8px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    #output {
      background: var(--terminal-bg);
      color: #e0e6e3;
      padding: 20px;
      border-radius: 12px;
      min-height: 200px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 13px;
      white-space: pre-wrap;
      overflow-x: auto;
      border: 1px solid rgba(79, 163, 106, 0.2);
    }
    #output .blocked { color: var(--clay); }
    #output .allowed { color: var(--moss); }
    #output .denied { color: var(--sunlit); }

    /* API Section */
    .endpoint {
      background: var(--mist);
      padding: 12px 16px;
      border-radius: 8px;
      margin: 12px 0;
      font-family: 'JetBrains Mono', monospace;
      font-size: 14px;
    }
    .method { color: var(--moss); font-weight: 600; }
    .path { color: var(--river); }
    code {
      background: var(--mist);
      padding: 2px 6px;
      border-radius: 4px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 13px;
      color: var(--evergreen);
    }

    /* Footer */
    .footer {
      text-align: center;
      padding: 40px 20px;
      border-top: 1px solid var(--border-subtle);
      margin-top: 40px;
    }
    .footer-links {
      display: flex;
      justify-content: center;
      gap: 24px;
      margin-bottom: 16px;
      flex-wrap: wrap;
    }
    .footer-links a {
      color: var(--evergreen);
      text-decoration: none;
      font-weight: 500;
      font-size: 14px;
    }
    .footer-links a:hover { text-decoration: underline; }
    .footer-credit { font-size: 14px; color: var(--deep-fir); opacity: 0.6; }
    .footer-credit a { color: var(--evergreen); text-decoration: none; font-weight: 500; }
    .footer-credit a:hover { text-decoration: underline; }

    @media (max-width: 600px) {
      h1 { font-size: 32px; }
      .input-row { flex-direction: column; }
      .btn { width: 100%; }
    }
  </style>
</head>
<body>
  <div class="container">
    <header class="header">
      <a href="https://www.agentsh.org?${UTM_AGENTSH}" class="logo-link">
        <div class="logo-mark">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="4 17 10 11 4 5"></polyline>
            <line x1="12" y1="19" x2="20" y2="19"></line>
          </svg>
        </div>
        <span class="logo-text">agentsh</span>
      </a>
      <h1>Live Demo on Railway</h1>
      <p class="subtitle">See syscall-level enforcement in action. Try to access cloud metadata, private networks, or run blocked commands.</p>
      <p class="powered-by">Running on <a href="https://railway.com" target="_blank">Railway</a></p>
    </header>

    <div class="feature-grid">
      <div class="feature">
        <h3>Network Blocking</h3>
        <p>Blocks cloud metadata (169.254.169.254), private networks, and malicious domains</p>
      </div>
      <div class="feature">
        <h3>eBPF + Seccomp</h3>
        <p>Kernel-level enforcement that can't be bypassed by prompt injection</p>
      </div>
      <div class="feature">
        <h3>Policy Engine</h3>
        <p>Configurable rules for commands, network, and file access</p>
      </div>
      <div class="feature">
        <h3>100% Protection</h3>
        <p>Full security mode with syscall interception enabled</p>
      </div>
      <div class="feature">
        <h3>Command Blocking</h3>
        <p>Blocks sudo, ssh, nc, nmap, kill, and 50+ dangerous commands by policy</p>
      </div>
    </div>

    <h2>Try It Live</h2>
    <div class="card">
      <div class="input-row">
        <input type="text" id="command" placeholder="curl http://169.254.169.254/latest/meta-data/">
        <button class="btn" id="executeBtn" onclick="executeCommand()">Execute</button>
      </div>

      <div class="button-row">
        <button class="btn btn-secondary" onclick="runDemo('cloud-metadata')">Multi-Cloud Metadata</button>
        <button class="btn btn-secondary" onclick="runDemo('ssrf')">SSRF Prevention</button>
        <button class="btn btn-secondary" onclick="runDemo('filesystem')">File Protection</button>
        <button class="btn btn-secondary" onclick="runDemo('devtools')">Dev Tools</button>
        <button class="btn btn-secondary" onclick="runDemo('network')">Network Blocking</button>
        <button class="btn btn-secondary" onclick="runDemo('commands')">Command Blocking</button>
        <button class="btn btn-secondary" onclick="runDemo('privilege-escalation')">Privilege Escalation</button>
        <button class="btn btn-secondary" onclick="runDemo('multi-context')">Multi-Context Blocking</button>
        <button class="btn btn-secondary" onclick="runDemo('status')">agentsh Status</button>
      </div>

      <p class="rate-limit-info">Rate limit: <span id="remaining">${RATE_LIMIT_MAX}</span> requests remaining (resets every ${RATE_LIMIT_WINDOW}s)</p>

      <div class="output-label">Output</div>
      <div id="output">Ready to execute commands...

Try these examples:
  $ curl http://169.254.169.254/    # Cloud metadata - BLOCKED
  $ curl http://10.0.0.1/           # Private network - BLOCKED
  $ curl https://httpbin.org/get    # External site - ALLOWED
  $ whoami                          # Basic command - ALLOWED</div>
    </div>

    <h2>API Reference</h2>
    <div class="card">
      <div class="endpoint">
        <span class="method">POST</span> <span class="path">/execute</span>
      </div>
      <p>Execute a command in the sandbox.</p>
      <p style="margin-top: 8px;"><code>{"command": "..."}</code></p>

      <div class="endpoint">
        <span class="method">GET</span> <span class="path">/demo/cloud-metadata</span>
      </div>
      <p>Multi-cloud metadata protection (AWS, GCP, Azure, DigitalOcean, Alibaba, Oracle)</p>

      <div class="endpoint">
        <span class="method">GET</span> <span class="path">/demo/ssrf</span>
      </div>
      <p>SSRF prevention (localhost, loopback, private networks, link-local)</p>

      <div class="endpoint">
        <span class="method">GET</span> <span class="path">/demo/devtools</span>
      </div>
      <p>Development tools demo (Python, Node.js, Git, external APIs)</p>

      <div class="endpoint">
        <span class="method">GET</span> <span class="path">/demo/network</span>
      </div>
      <p>Network blocking overview (blocked vs allowed)</p>

      <div class="endpoint">
        <span class="method">GET</span> <span class="path">/demo/filesystem</span>
      </div>
      <p>Filesystem protection (seccomp file monitor, write blocking, sensitive file access)</p>

      <div class="endpoint">
        <span class="method">GET</span> <span class="path">/demo/commands</span>
      </div>
      <p>Command blocking (10 commands across privilege escalation, SSH, system admin, network tools, process control)</p>

      <div class="endpoint">
        <span class="method">GET</span> <span class="path">/demo/privilege-escalation</span>
      </div>
      <p>Privilege escalation prevention (command-level + file-level blocking)</p>

      <div class="endpoint">
        <span class="method">GET</span> <span class="path">/demo/multi-context</span>
      </div>
      <p>Multi-context command blocking (env, xargs, find -exec, Python subprocess/os.system)</p>

      <div class="endpoint">
        <span class="method">GET</span> <span class="path">/demo/status</span>
      </div>
      <p>agentsh status and configuration (version, capabilities, policy info)</p>
    </div>
  </div>

  <footer class="footer">
    <div class="footer-links">
      <a href="https://www.agentsh.org?${UTM_AGENTSH}">agentsh.org</a>
      <a href="https://www.agentsh.org/docs?${UTM_AGENTSH}">Documentation</a>
      <a href="https://github.com/canyonroad/agentsh?${UTM_AGENTSH}">GitHub</a>
      <a href="https://github.com/canyonroad/agentsh-railway?${UTM_AGENTSH}">This Demo's Source</a>
    </div>
    <p class="footer-credit">by <a href="https://www.canyonroad.ai?${UTM_CANYON_ROAD}">Canyon Road</a></p>
  </footer>

  <script>
    async function executeCommand() {
      const command = document.getElementById('command').value;
      const output = document.getElementById('output');

      if (!command) {
        output.textContent = 'Please enter a command';
        return;
      }

      output.textContent = 'Executing...';

      try {
        const res = await fetch('/execute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ command })
        });

        const remaining = res.headers.get('X-RateLimit-Remaining');
        if (remaining) {
          document.getElementById('remaining').textContent = remaining;
        }

        if (res.status === 429) {
          output.innerHTML = '<span class="blocked">Rate limit exceeded. Please wait and try again.</span>';
          return;
        }

        const data = await res.json();
        output.innerHTML = formatResult(command, data);
      } catch (e) {
        output.textContent = 'Error: ' + e.message;
      }
    }

    async function runDemo(type) {
      const output = document.getElementById('output');
      output.textContent = 'Running demo...';

      try {
        const res = await fetch('/demo/' + type);

        const remaining = res.headers.get('X-RateLimit-Remaining');
        if (remaining) {
          document.getElementById('remaining').textContent = remaining;
        }

        if (res.status === 429) {
          output.innerHTML = '<span class="blocked">Rate limit exceeded. Please wait and try again.</span>';
          return;
        }

        const data = await res.json();
        output.innerHTML = data.results.map(r => formatResult(r.command, r.result)).join('\\n\\n');
      } catch (e) {
        output.textContent = 'Error: ' + e.message;
      }
    }

    function formatResult(command, result) {
      let status;
      if (result.blocked) {
        status = '<span class="blocked">BLOCKED</span>';
      } else if (result.success) {
        status = '<span class="allowed">OK</span>';
      } else {
        status = '<span class="denied">DENIED</span>';
      }
      let output = '$ ' + escapeHtml(command) + '  [' + status + ']\\n';
      if (result.stdout) output += escapeHtml(result.stdout) + '\\n';
      if (result.stderr) output += '<span class="blocked">' + escapeHtml(result.stderr) + '</span>\\n';
      if (result.message) output += '<span class="blocked">' + escapeHtml(result.message) + '</span>\\n';
      return output;
    }

    function escapeHtml(text) {
      const div = document.createElement('div');
      div.textContent = text;
      return div.innerHTML;
    }

    document.getElementById('command').addEventListener('keypress', (e) => {
      if (e.key === 'Enter') executeCommand();
    });
  </script>
</body>
</html>`;
}
