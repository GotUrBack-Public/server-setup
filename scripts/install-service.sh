#!/bin/bash
set -euo pipefail

# Hexagon Server - Systemd Service Installer
# Run with: sudo bash scripts/install-service.sh

SERVICE_NAME="hexagon-server"
SERVICE_FILE="scripts/install/hexagon-server.service"
INSTALL_DIR="/home/$SUDO_USER/hexagon-server"
CURRENT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

echo "╔══════════════════════════════════════════════════════════╗"
echo "║     Hexagon Server - Systemd Service Installation       ║"
echo "╚══════════════════════════════════════════════════════════╝"

# Check if running as root
if [[ $EUID -ne 0 ]]; then
   echo "❌ This script must be run as root (use sudo)"
   exit 1
fi

# Check if SUDO_USER is set
if [[ -z "${SUDO_USER:-}" ]]; then
   echo "❌ SUDO_USER not set. Run with sudo from a user session."
   exit 1
fi

USER_HOME="/home/$SUDO_USER"
TARGET_DIR="$USER_HOME/hexagon-server"

echo "📋 Installation Details:"
echo "   User: $SUDO_USER"
echo "   Target: $TARGET_DIR"
echo "   Source: $CURRENT_DIR"
echo ""

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js not found. Installing..."
    apt-get update && apt-get install -y nodejs npm
fi

NODE_VERSION=$(node --version | sed 's/v//' | cut -d. -f1)
if [[ $NODE_VERSION -lt 18 ]]; then
    echo "❌ Node.js 18+ required. Current: $(node --version)"
    echo "   Installing Node.js 20..."
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
    apt-get install -y nodejs
fi

echo "✅ Node.js $(node --version) detected"

# Install cloudflared for public tunnel
echo "☁️  Installing cloudflared (for public tunnel)..."
if ! command -v cloudflared &> /dev/null; then
    ARCH=$(dpkg --print-architecture)
    case $ARCH in
        amd64) CF_ARCH="amd64" ;;
        arm64) CF_ARCH="arm64" ;;
        *) CF_ARCH="amd64" ;;
    esac
    curl -fsSL "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${CF_ARCH}.deb" -o /tmp/cloudflared.deb
    dpkg -i /tmp/cloudflared.deb
    apt-get install -f -y
    rm /tmp/cloudflared.deb
    echo "✅ cloudflared installed"
else
    echo "✅ cloudflared already installed"
fi

# Create target directory and copy files
echo "📁 Setting up project directory..."
mkdir -p "$TARGET_DIR"
rsync -av --exclude='.git' --exclude='node_modules' --exclude='logs' "$CURRENT_DIR/" "$TARGET_DIR/"
chown -R "$SUDO_USER:$SUDO_USER" "$TARGET_DIR"

# Create required directories
sudo -u "$SUDO_USER" mkdir -p "$TARGET_DIR/scripts/user-scripts" "$TARGET_DIR/logs"

# Install dependencies
echo "📦 Installing dependencies..."
cd "$TARGET_DIR"
sudo -u "$SUDO_USER" npm ci --production

# Install systemd service
echo "⚙️  Installing systemd service..."
sed "s/%i/$SUDO_USER/g" "$CURRENT_DIR/$SERVICE_FILE" > "/etc/systemd/system/$SERVICE_NAME.service"

# Reload systemd
systemctl daemon-reload

# Enable and start service
echo "🚀 Enabling and starting service..."
systemctl enable "$SERVICE_NAME"
systemctl restart "$SERVICE_NAME"

# Wait a moment and check status
sleep 3
systemctl status "$SERVICE_NAME" --no-pager

echo ""
echo "╔══════════════════════════════════════════════════════════╗"
echo "║              Installation Complete! ✅                  ║"
echo "╚══════════════════════════════════════════════════════════╝"
echo ""
echo "🌐 Local Web Panel: http://$(hostname -I | awk '{print $1}'):3000"
echo "🔐 Login: hexagon@root / 3110"
echo ""
echo "☁️  Public Tunnel: Cloudflare Tunnel (auto-starts)"
echo "   The server will generate a public *.trycloudflare.com URL"
echo "   View it in the web panel under 'Public Tunnel' section"
echo ""
echo "📋 Useful Commands:"
echo "   sudo systemctl status $SERVICE_NAME    # Check status"
echo "   sudo journalctl -u $SERVICE_NAME -f    # View live logs"
echo "   sudo systemctl restart $SERVICE_NAME   # Restart server"
echo "   sudo systemctl stop $SERVICE_NAME      # Stop server"
echo ""
echo "📁 Scripts directory: $TARGET_DIR/scripts/user-scripts"
echo "📁 Logs directory: $TARGET_DIR/logs"
echo "⚙️  Config file: $TARGET_DIR/config.json"
echo ""
echo "💡 Add your scripts (.js, .ts, .py, .sh) to the scripts folder"
echo "   They will auto-start and be monitored by the server."
echo ""
echo "🔧 To customize tunnel (optional): edit $TARGET_DIR/config.json"
echo "   - Change provider: 'cloudflare' | 'ngrok' | 'none'"
echo "   - Add ngrok auth token for ngrok"
echo "   - Set custom subdomain"