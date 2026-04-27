# agentsh Railway Demo
# Secure AI agent execution demo on Railway

# =============================================================================
# Stage 1: Build TypeScript
# =============================================================================
FROM node:22-slim AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

# =============================================================================
# Stage 2: Runtime
# =============================================================================
FROM ubuntu:22.04

ARG AGENTSH_REPO=canyonroad/agentsh
ARG AGENTSH_TAG=v0.18.3
ARG DEB_ARCH=amd64

# Prevent interactive prompts during install
ENV DEBIAN_FRONTEND=noninteractive

# Install system dependencies + tools that agentsh will block (for demo)
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        curl \
        ca-certificates \
        bash \
        libseccomp2 \
        fuse3 \
        python3 \
        git \
        sudo \
        openssh-client \
        netcat-openbsd \
        nmap \
        procps \
        psmisc \
    && rm -rf /var/lib/apt/lists/*

# Install Node.js 22
RUN curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && \
    apt-get install -y --no-install-recommends nodejs && \
    rm -rf /var/lib/apt/lists/*

# Download and install agentsh
RUN set -eux; \
    version="${AGENTSH_TAG#v}"; \
    deb="agentsh_${version}_linux_${DEB_ARCH}.deb"; \
    url="https://github.com/${AGENTSH_REPO}/releases/download/${AGENTSH_TAG}/${deb}"; \
    echo "Downloading agentsh ${AGENTSH_TAG}: ${url}"; \
    curl -fsSL -L "${url}" -o /tmp/agentsh.deb; \
    dpkg -i /tmp/agentsh.deb; \
    rm -f /tmp/agentsh.deb; \
    agentsh --version

# Create agentsh directories
RUN mkdir -p /etc/agentsh/policies \
    /var/lib/agentsh/quarantine \
    /var/lib/agentsh/sessions \
    /var/log/agentsh \
    /workspace && \
    chmod 755 /etc/agentsh /etc/agentsh/policies && \
    chmod 755 /var/lib/agentsh /var/lib/agentsh/quarantine /var/lib/agentsh/sessions && \
    chmod 755 /var/log/agentsh /workspace

# Copy agentsh configuration
COPY config/agentsh.yaml /etc/agentsh/config.yaml
COPY policies/default.yaml /etc/agentsh/policies/default.yaml

# Set ownership
RUN chown -R root:root /var/lib/agentsh /var/log/agentsh /etc/agentsh

# Enable FUSE user_allow_other (for FUSE filesystem overlay)
RUN echo "user_allow_other" >> /etc/fuse.conf 2>/dev/null || true

# Environment for shell shim
# AGENTSH_SHIM_FORCE=1 ensures the shim routes through agentsh even without a TTY
# (Railway runs commands via HTTP API with no TTY attached)
ENV AGENTSH_SERVER=http://127.0.0.1:18080
ENV AGENTSH_SHIM_FORCE=1

# Copy built Node.js app
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

# Copy startup script
COPY scripts/start.sh /app/start.sh
RUN chmod +x /app/start.sh

# Increase agentsh exec HTTP client timeout
ENV AGENTSH_CLIENT_TIMEOUT=5m

# Railway uses PORT env variable
EXPOSE 3000

CMD ["/app/start.sh"]
