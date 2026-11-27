# Hexagon Server

A persistent, self-healing server with a web-based control panel for running and monitoring scripts 24/7 on your WSL2 Kali Linux machine. **Includes automatic public tunneling via Cloudflare for internet access from anywhere.**

## Features

- 🌐 **Web Control Panel** - Accessible publicly, protected by HTTP Basic Auth
- 🔐 **Fixed Credentials** - Username: `hexagon@root` | Password: `3110`
- 📜 **Script Management** - Auto-start, monitor, and restart `.js`, `.ts`, `.py`, `.sh` scripts
- 🔄 **Auto-Recovery** - Server restarts on crash; scripts restart on failure
- 🌍 **Network Monitoring** - Detects connection loss, auto-reconnects when online
- 📊 **Real-time Updates** - WebSocket-powered live status dashboard
- 📁 **Logs Directory** - Separate log storage for your scripts (not server logs)
- ☁️ **Public Tunnel** - Automatic Cloudflare Tunnel (`*.trycloudflare.com`) for internet access
- ⚙️ **Systemd Integration** - Runs as a system service, survives reboots
- 📦 **Git-Deployable** - Clone, run setup, and go

## Quick Start

### 1. Clone Repository
```bash
git clone <your-repo-url> hexagon-server
cd hexagon-server
```

### 2. Run Setup (Development)
```bash
bash scripts/setup.sh
npm run dev
```

### 3. Access Web Panel
Open `http://localhost:3000` in your browser
- **Username:** `hexagon@root`
- **Password:** `3110`

### 4. Production Install (Systemd Service)
```bash
sudo bash scripts/install-service.sh
```
This installs the server as a system service that:
- Starts automatically on boot
- Restarts on crash
- Survives WSL2 restarts
- Runs as your user (not root)
- **Auto-installs Cloudflare Tunnel** for public internet access

## Public Tunnel (Internet Access from Anywhere)

The server automatically creates a **Cloudflare Tunnel** on startup, giving you a public HTTPS URL like `https://random-name.trycloudflare.com` that works from anywhere on the internet.

### How it works:
1. Server starts → Cloudflare Tunnel client (`cloudflared`) starts automatically
2. Tunnel connects to Cloudflare's edge network
3. You get a public `*.trycloudflare.com` URL
4. Access your web panel from **any device, anywhere** - no port forwarding needed!

### In the Web Panel:
- **Header badge** shows tunnel status (Connected/Starting/Stopped)
- **Public Tunnel card** displays the live URL with "Copy" and "Open" buttons
- **Start/Stop buttons** to control the tunnel manually
- Works over HTTPS automatically

### Tunnel Providers:
| Provider | Account Required | Custom Domain | Notes |
|----------|------------------|---------------|-------|
| **Cloudflare** (default) | No (quick tunnel) | Yes (with token) | Free, auto-installs |
| **Ngrok** | Yes (auth token) | Yes | Requires `ngrokAuthToken` in config |
| **None** | - | - | Disable tunnel |

### Configuration (`config.json`):
```json
{
  "tunnel": {
    "enabled": true,
    "provider": "cloudflare",
    "ngrokAuthToken": "",
    "cloudflareToken": "",
    "subdomain": ""
  }
}
```

- `provider`: `"cloudflare"` | `"ngrok"` | `"none"`
- `cloudflareToken`: For named tunnels with custom domains (get from Cloudflare Zero Trust dashboard)
- `ngrokAuthToken`: Your ngrok authtoken (from dashboard.ngrok.com)
- `subdomain`: Custom subdomain (requires token for Cloudflare, paid plan for ngrok)

## Directory Structure

```
hexagon-server/
├── src/
│   └── server.js          # Main server application
├── scripts/
│   ├── user-scripts/      # 👉 PUT YOUR SCRIPTS HERE
│   ├── install/           # Systemd service files
│   ├── install-service.sh # Production installer
│   ├── uninstall-service.sh
│   └── setup.sh           # Development setup
├── logs/                  # Script logs (auto-created)
├── public/
│   └── index.html         # Web panel UI
├── config.json            # Server configuration
├── package.json
└── README.md
```

## Adding Your Scripts

Place scripts in `scripts/user-scripts/` with these extensions:
- `.js` - Node.js (run with `node`)
- `.ts` - TypeScript (run with `ts-node`)
- `.py` - Python 3 (run with `python3`)
- `.sh` - Bash (run with `bash`)

Scripts **auto-start** when the server starts and **auto-restart** on failure (max 5 retries by default).

### Example Scripts

The setup creates examples:
- `example.js` - Simple heartbeat logger
- `monitor.py` - System stats (CPU, RAM, Disk) - requires `pip install psutil`
- `network-check.sh` - Connectivity monitor

## Web Panel Features

| Section | Description |
|---------|-------------|
| **Server Info** | Status, uptime, public/local IP, restart count |
| **Network Monitor** | Connection status, last check, reconnect attempts |
| **Public Tunnel** | Tunnel URL, status, provider, start/stop controls |
| **Scripts Table** | Name, status (running/stopped/error), PID, uptime, restarts |
| **Actions** | Start, Stop, Restart, View Logs, Delete per script |
| **Upload** | Drag & drop or click to upload new scripts |
| **Logs Modal** | View last 500 lines of script output |

## Configuration

Edit `config.json` to customize:
```json
{
  "server": {
    "port": 3000,
    "autoRestart": true,
    "checkInterval": 30000
  },
  "scripts": {
    "autoStart": true,
    "restartOnFailure": true,
    "maxRestarts": 5,
    "restartDelay": 5000
  },
  "tunnel": {
    "enabled": true,
    "provider": "cloudflare",
    "ngrokAuthToken": "",
    "cloudflareToken": "",
    "subdomain": ""
  }
}
```

## Systemd Service Management

```bash
# Check status
sudo systemctl status hexagon-server

# View live logs
sudo journalctl -u hexagon-server -f

# Restart service
sudo systemctl restart hexagon-server

# Stop service
sudo systemctl stop hexagon-server

# Disable auto-start
sudo systemctl disable hexagon-server

# Uninstall completely
sudo bash scripts/uninstall-service.sh
```

## Network Auto-Recovery

The server:
1. Checks public IP every 30 seconds
2. Detects when connection is lost
3. Tracks reconnect attempts
4. Automatically resumes normal operation when internet returns
5. Scripts continue running during offline periods (if they don't require internet)
6. **Tunnel auto-reconnects** when network comes back

## WSL2 Specific Notes

- **Port Forwarding**: Access from Windows via `http://localhost:3000` or `http://<wsl-ip>:3000`
- **Persistence**: The systemd service keeps running even if you close the WSL terminal
- **Windows Integration**: Add to Windows startup by creating a scheduled task that runs `wsl -d kali -u <user> systemctl start hexagon-server`
- **Public Access**: The Cloudflare Tunnel works from anywhere - phone, other computers, etc.

## Security Notes

- Change default credentials in `config.json` for production use
- The panel uses HTTP Basic Auth - tunnel provides HTTPS automatically
- Scripts run as your user - they have your permissions
- Logs directory is writable by scripts but not executable
- Tunnel only exposes port 3000 (web panel), not other services

## Requirements

- Node.js 18+
- Linux (tested on Kali/Ubuntu/Debian/WSL2)
- systemd (for production service)
- Python 3 + psutil (for example monitor script)
- Internet connection (for tunnel)

## License

MIT - Use freely for your projects.