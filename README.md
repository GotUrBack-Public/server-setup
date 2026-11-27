# Hexagon Server

A persistent, self-healing server with a web-based control panel for running and monitoring scripts 24/7 on your WSL2 Kali Linux machine.

## Features

- 🌐 **Web Control Panel** - Accessible publicly, protected by HTTP Basic Auth
- 🔐 **Fixed Credentials** - Username: `hexagon@root` | Password: `3110`
- 📜 **Script Management** - Auto-start, monitor, and restart `.js`, `.ts`, `.py`, `.sh` scripts
- 🔄 **Auto-Recovery** - Server restarts on crash; scripts restart on failure
- 🌍 **Network Monitoring** - Detects connection loss, auto-reconnects when online
- 📊 **Real-time Updates** - WebSocket-powered live status dashboard
- 📁 **Logs Directory** - Separate log storage for your scripts (not server logs)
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

## WSL2 Specific Notes

- **Port Forwarding**: Access from Windows via `http://localhost:3000` or `http://<wsl-ip>:3000`
- **Persistence**: The systemd service keeps running even if you close the WSL terminal
- **Windows Integration**: Add to Windows startup by creating a scheduled task that runs `wsl -d kali -u <user> systemctl start hexagon-server`

## Security Notes

- Change default credentials in `config.json` for production use
- The panel uses HTTP Basic Auth - use HTTPS reverse proxy (nginx/Caddy) for public exposure
- Scripts run as your user - they have your permissions
- Logs directory is writable by scripts but not executable

## Requirements

- Node.js 18+
- Linux (tested on Kali/Ubuntu/Debian/WSL2)
- systemd (for production service)
- Python 3 + psutil (for example monitor script)

## License

MIT - Use freely for your projects.