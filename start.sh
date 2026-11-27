#!/bin/bash
# Quick start script for Hexagon Server

set -euo pipefail

cd "$(dirname "$0")"

echo "╔══════════════════════════════════════════════════════════╗"
echo "║           Starting Hexagon Server...                    ║"
echo "╚══════════════════════════════════════════════════════════╝"

# Check if dependencies installed
if [[ ! -d "node_modules" ]]; then
    echo "📦 Installing dependencies..."
    npm ci --production
fi

# Create directories
mkdir -p scripts/user-scripts logs

# Start server
echo "🚀 Starting server on port 3000..."
echo "🌐 Web Panel: http://localhost:3000"
echo "🔐 Login: hexagon@root / 3110"
echo ""
echo "Press Ctrl+C to stop"
echo ""

exec node src/server.js