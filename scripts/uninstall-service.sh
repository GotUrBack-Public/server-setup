#!/bin/bash
set -euo pipefail

# Hexagon Server - Systemd Service Uninstaller

SERVICE_NAME="hexagon-server"

echo "╔══════════════════════════════════════════════════════════╗"
echo "║     Hexagon Server - Systemd Service Uninstallation     ║"
echo "╚══════════════════════════════════════════════════════════╝"

if [[ $EUID -ne 0 ]]; then
   echo "❌ This script must be run as root (use sudo)"
   exit 1
fi

echo "🛑 Stopping and disabling service..."
systemctl stop "$SERVICE_NAME" 2>/dev/null || true
systemctl disable "$SERVICE_NAME" 2>/dev/null || true

echo "🗑️  Removing service file..."
rm -f "/etc/systemd/system/$SERVICE_NAME.service"
systemctl daemon-reload

echo "✅ Service uninstalled successfully"
echo ""
echo "📁 Project files remain at: /home/$SUDO_USER/hexagon-server"
echo "   Remove manually if desired: rm -rf /home/$SUDO_USER/hexagon-server"