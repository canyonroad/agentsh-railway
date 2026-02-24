#!/bin/bash
set -e

echo "Starting agentsh Railway demo..."

# Create workspace directory
mkdir -p /workspace

# Start agentsh server in background
echo "Starting agentsh server..."
agentsh server --config /etc/agentsh/config.yaml &
AGENTSH_PID=$!

# Wait for agentsh to be ready (up to 30 seconds)
echo "Waiting for agentsh server to be ready..."
for i in $(seq 1 30); do
  if curl -sf http://127.0.0.1:18080/health > /dev/null 2>&1; then
    echo "agentsh server ready (took ${i}s)"
    break
  fi
  if ! kill -0 $AGENTSH_PID 2>/dev/null; then
    echo "WARNING: agentsh server exited, continuing without it"
    break
  fi
  sleep 1
done

# Install shell shim now that server is running
echo "Installing agentsh shell shim..."
agentsh shim install-shell \
  --root / \
  --shim /usr/bin/agentsh-shell-shim \
  --bash \
  --i-understand-this-modifies-the-host 2>&1 || echo "Shell shim install failed"

# Pre-create the agentsh session so concurrent requests don't race
echo "Pre-creating agentsh demo session..."
curl -sf -X POST http://127.0.0.1:18080/api/v1/sessions \
  -H "Content-Type: application/json" \
  -d '{"id":"demo","workspace":"/workspace"}' 2>&1 || echo "Session creation failed (may already exist)"

# Warm up the session with a simple command
agentsh exec --root=/workspace demo -- /bin/bash -c "echo ready" 2>&1 || echo "Warmup command failed"
echo "Session ready"

# Start the Node.js web server (foreground - this is the main process)
echo "Starting web server on port ${PORT:-3000}..."
exec node /app/dist/index.js
