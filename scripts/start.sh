#!/bin/bash
set -e

echo "Starting agentsh Railway demo..."

# Create workspace directory
mkdir -p /workspace

# Start agentsh server in background
echo "Starting agentsh server..."
agentsh server --config /etc/agentsh/config.yaml >> /var/log/agentsh/server.log 2>&1 &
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

# Pre-create the "demo" session so exec calls don't race on creation
echo "Creating demo session..."
agentsh exec --root=/workspace demo -- echo "Session initialized" 2>&1 || true
echo "Demo session ready"

# Start the Node.js web server (foreground - this is the main process)
echo "Starting web server on port ${PORT:-3000}..."
exec node /app/dist/index.js
