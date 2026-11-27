#!/bin/bash
set -euo pipefail

# Hexagon Server - Quick Setup Script
# Run without sudo for development setup

echo "╔══════════════════════════════════════════════════════════╗"
echo "║         Hexagon Server - Development Setup              ║"
echo "╚══════════════════════════════════════════════════════════╝"

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_DIR"

echo "📁 Project directory: $PROJECT_DIR"

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js not found. Please install Node.js 18+ first."
    echo "   On Kali/Ubuntu/Debian: curl -fsSL https://deb.nodesource.com/setup_20.x | sudo bash - && sudo apt-get install -y nodejs"
    exit 1
fi

NODE_VERSION=$(node --version | sed 's/v//' | cut -d. -f1)
if [[ $NODE_VERSION -lt 18 ]]; then
    echo "❌ Node.js 18+ required. Current: $(node --version)"
    exit 1
fi

echo "✅ Node.js $(node --version) detected"

# Create directories
echo "📁 Creating directories..."
mkdir -p scripts/user-scripts logs

# Install dependencies
echo "📦 Installing dependencies..."
npm ci

# Create example scripts
echo "📝 Creating example scripts..."

cat > scripts/user-scripts/example.js << 'EOF'
// Example Node.js script - runs continuously
console.log('[Example] Starting at', new Date().toISOString());

let counter = 0;
setInterval(() => {
    counter++;
    console.log(`[Example] Heartbeat #${counter} - Server time: ${new Date().toISOString()}`);
}, 10000);

// Handle graceful shutdown
process.on('SIGTERM', () => {
    console.log('[Example] Received SIGTERM, shutting down...');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('[Example] Received SIGINT, shutting down...');
    process.exit(0);
});

console.log('[Example] Running... (logs to logs/example.js.log)');
EOF

cat > scripts/user-scripts/monitor.py << 'EOF'
#!/usr/bin/env python3
# Example Python script - system monitor
import time
import psutil
import json
from datetime import datetime

print(f"[Monitor] Starting at {datetime.now().isoformat()}")

try:
    while True:
        cpu = psutil.cpu_percent(interval=1)
        mem = psutil.virtual_memory()
        disk = psutil.disk_usage('/')
        
        stats = {
            "timestamp": datetime.now().isoformat(),
            "cpu_percent": cpu,
            "memory_percent": mem.percent,
            "memory_used_gb": round(mem.used / (1024**3), 2),
            "memory_total_gb": round(mem.total / (1024**3), 2),
            "disk_percent": disk.percent,
            "disk_free_gb": round(disk.free / (1024**3), 2)
        }
        
        print(f"[Monitor] {json.dumps(stats)}")
        time.sleep(30)
        
except KeyboardInterrupt:
    print("[Monitor] Stopped by user")
except Exception as e:
    print(f"[Monitor] Error: {e}")
    raise
EOF

cat > scripts/user-scripts/network-check.sh << 'EOF'
#!/bin/bash
# Example Bash script - network connectivity check

echo "[Network-Check] Starting at $(date -Iseconds)"

check_connectivity() {
    local targets=("8.8.8.8" "1.1.1.1" "github.com" "google.com")
    local results=()
    
    for target in "${targets[@]}"; do
        if ping -c 1 -W 2 "$target" >/dev/null 2>&1; then
            results+=("$target: ✅")
        else
            results+=("$target: ❌")
        fi
    done
    
    echo "[Network-Check] $(date -Iseconds) - ${results[*]}"
}

# Initial check
check_connectivity

# Periodic checks every 60 seconds
while true; do
    sleep 60
    check_connectivity
done
EOF

chmod +x scripts/user-scripts/*.sh scripts/user-scripts/*.py

echo ""
echo "╔══════════════════════════════════════════════════════════╗"
echo "║              Setup Complete! ✅                         ║"
echo "╚══════════════════════════════════════════════════════════╝"
echo ""
echo "🚀 To start the server (development):"
echo "   npm run dev"
echo ""
echo "🚀 To start the server (production):"
echo "   npm start"
echo ""
echo "🌐 Web Panel: http://localhost:3000"
echo "🔐 Login: hexagon@root / 3110"
echo ""
echo "📁 Add your scripts to: $PROJECT_DIR/scripts/user-scripts/"
echo "   Supported: .js, .ts, .py, .sh"
echo ""
echo "📋 For production deployment (systemd service):"
echo "   sudo bash scripts/install-service.sh"
echo ""
echo "💡 Example scripts created in scripts/user-scripts/"
echo "   - example.js (Node.js heartbeat)"
echo "   - monitor.py (Python system monitor - needs: pip install psutil)"
echo "   - network-check.sh (Bash connectivity checker)"