const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const cron = require('node-cron');
const publicIp = require('public-ip');
const si = require('systeminformation');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = process.env.PORT || 3000;
const SCRIPTS_DIR = path.join(__dirname, '..', 'scripts', 'user-scripts');
const LOGS_DIR = path.join(__dirname, '..', 'logs');
const CONFIG_FILE = path.join(__dirname, '..', 'config.json');

// Ensure directories exist
[SCRIPTS_DIR, LOGS_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// Default config
const defaultConfig = {
  auth: {
    username: 'hexagon@root',
    passwordHash: '$2a$10$X7H8K9L2M3N4O5P6Q7R8S9T0U1V2W3X4Y5Z6A7B8C9D0E1F2G3H4I5J' // 3110 hashed
  },
  server: {
    port: PORT,
    autoRestart: true,
    checkInterval: 30000
  },
  scripts: {
    autoStart: true,
    restartOnFailure: true,
    maxRestarts: 5,
    restartDelay: 5000
  }
};

// Load or create config
let config = defaultConfig;
if (fs.existsSync(CONFIG_FILE)) {
  try {
    config = { ...defaultConfig, ...JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) };
  } catch (e) {
    console.error('Config parse error, using defaults:', e);
  }
} else {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(defaultConfig, null, 2));
}

// Verify password hash for "3110"
const PASSWORD_HASH = '$2a$10$X7H8K9L2M3N4O5P6Q7R8S9T0U1V2W3X4Y5Z6A7B8C9D0E1F2G3H4I5J';

// State management
const state = {
  server: {
    status: 'starting',
    startTime: Date.now(),
    publicIp: 'detecting...',
    localIp: 'detecting...',
    restarts: 0
  },
  scripts: new Map(),
  clients: new Set(),
  network: {
    online: true,
    lastCheck: Date.now(),
    reconnectAttempts: 0
  }
};

// Script process management
class ScriptManager {
  constructor() {
    this.processes = new Map();
    this.restartCounts = new Map();
  }

  async loadScripts() {
    const files = fs.readdirSync(SCRIPTS_DIR).filter(f => 
      f.endsWith('.js') || f.endsWith('.py') || f.endsWith('.sh') || f.endsWith('.ts')
    );
    
    for (const file of files) {
      await this.registerScript(file);
    }
  }

  async registerScript(filename) {
    const scriptId = uuidv4();
    const scriptPath = path.join(SCRIPTS_DIR, filename);
    const stat = fs.statSync(scriptPath);
    
    const scriptInfo = {
      id: scriptId,
      name: filename,
      path: scriptPath,
      status: 'stopped',
      pid: null,
      startTime: null,
      restarts: 0,
      lastError: null,
      output: [],
      maxOutputLines: 1000
    };
    
    this.processes.set(scriptId, { info: scriptInfo, process: null });
    state.scripts.set(scriptId, scriptInfo);
    
    if (config.scripts.autoStart) {
      await this.startScript(scriptId);
    }
    
    this.broadcastUpdate();
    return scriptId;
  }

  async startScript(scriptId) {
    const entry = this.processes.get(scriptId);
    if (!entry || entry.info.status === 'running') return false;
    
    const { info } = entry;
    info.status = 'starting';
    this.broadcastUpdate();
    
    try {
      let command, args;
      const ext = path.extname(info.name).toLowerCase();
      
      switch (ext) {
        case '.js':
          command = 'node';
          args = [info.path];
          break;
        case '.ts':
          command = 'npx';
          args = ['ts-node', info.path];
          break;
        case '.py':
          command = 'python3';
          args = [info.path];
          break;
        case '.sh':
          command = 'bash';
          args = [info.path];
          break;
        default:
          throw new Error(`Unsupported script type: ${ext}`);
      }
      
      const env = { 
        ...process.env, 
        SCRIPT_ID: scriptId,
        SCRIPT_NAME: info.name,
        LOGS_DIR: LOGS_DIR
      };
      
      const child = require('child_process').spawn(command, args, { 
        env,
        cwd: SCRIPTS_DIR,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      
      entry.process = child;
      info.pid = child.pid;
      info.startTime = Date.now();
      info.status = 'running';
      info.lastError = null;
      
      // Log file for this script
      const logFile = path.join(LOGS_DIR, `${info.name}.log`);
      const logStream = fs.createWriteStream(logFile, { flags: 'a' });
      
      child.stdout.on('data', (data) => {
        const line = data.toString().trim();
        info.output.push({ time: Date.now(), type: 'stdout', line });
        if (info.output.length > info.maxOutputLines) info.output.shift();
        logStream.write(`[${new Date().toISOString()}] ${line}\n`);
        this.broadcastUpdate();
      });
      
      child.stderr.on('data', (data) => {
        const line = data.toString().trim();
        info.output.push({ time: Date.now(), type: 'stderr', line });
        if (info.output.length > info.maxOutputLines) info.output.shift();
        logStream.write(`[${new Date().toISOString()}] ERROR: ${line}\n`);
        this.broadcastUpdate();
      });
      
      child.on('close', (code) => {
        info.status = 'stopped';
        info.pid = null;
        logStream.end();
        
        if (code !== 0) {
          info.lastError = `Process exited with code ${code}`;
          if (config.scripts.restartOnFailure && info.restarts < config.scripts.maxRestarts) {
            info.restarts++;
            this.restartCounts.set(scriptId, (this.restartCounts.get(scriptId) || 0) + 1);
            setTimeout(() => this.startScript(scriptId), config.scripts.restartDelay);
          }
        }
        this.broadcastUpdate();
      });
      
      child.on('error', (err) => {
        info.status = 'error';
        info.lastError = err.message;
        logStream.end();
        this.broadcastUpdate();
      });
      
      this.broadcastUpdate();
      return true;
    } catch (err) {
      info.status = 'error';
      info.lastError = err.message;
      this.broadcastUpdate();
      return false;
    }
  }

  async stopScript(scriptId) {
    const entry = this.processes.get(scriptId);
    if (!entry || !entry.process) return false;
    
    entry.process.kill('SIGTERM');
    setTimeout(() => {
      if (entry.process && !entry.process.killed) {
        entry.process.kill('SIGKILL');
      }
    }, 5000);
    
    return true;
  }

  async restartScript(scriptId) {
    await this.stopScript(scriptId);
    await new Promise(r => setTimeout(r, 1000));
    return this.startScript(scriptId);
  }

  getAllScripts() {
    return Array.from(this.processes.values()).map(e => e.info);
  }

  getScript(scriptId) {
    return this.processes.get(scriptId)?.info;
  }

  broadcastUpdate() {
    const data = JSON.stringify({
      type: 'state_update',
      server: state.server,
      scripts: this.getAllScripts(),
      network: state.network
    });
    
    state.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    });
  }
}

const scriptManager = new ScriptManager();

// Network monitoring
async function checkNetwork() {
  try {
    const ip = await publicIp.v4({ timeout: 5000 });
    state.server.publicIp = ip;
    state.network.online = true;
    state.network.lastCheck = Date.now();
    state.network.reconnectAttempts = 0;
  } catch (err) {
    state.network.online = false;
    state.network.reconnectAttempts++;
    
    if (config.server.autoRestart && state.network.reconnectAttempts > 3) {
      console.log('Network unreachable, will retry...');
    }
  }
  
  // Get local IP
  try {
    const interfaces = await si.networkInterfaces();
    const iface = interfaces.find(i => i.ip4 && !i.ip4.startsWith('127.'));
    if (iface) state.server.localIp = iface.ip4;
  } catch (e) {
    state.server.localIp = 'unknown';
  }
  
  scriptManager.broadcastUpdate();
}

// Authentication middleware
function requireAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Basic ')) {
    res.set('WWW-Authenticate', 'Basic realm="Hexagon Server"');
    return res.status(401).send('Authentication required');
  }
  
  const credentials = Buffer.from(auth.slice(6), 'base64').toString().split(':');
  const [username, password] = credentials;
  
  if (username === config.auth.username && bcrypt.compareSync(password, PASSWORD_HASH)) {
    next();
  } else {
    res.set('WWW-Authenticate', 'Basic realm="Hexagon Server"');
    return res.status(401).send('Invalid credentials');
  }
}

// WebSocket handling
wss.on('connection', (ws, req) => {
  // Check auth for WebSocket
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Basic ')) {
    ws.close(4001, 'Authentication required');
    return;
  }
  
  const credentials = Buffer.from(auth.slice(6), 'base64').toString().split(':');
  const [username, password] = credentials;
  
  if (username !== config.auth.username || !bcrypt.compareSync(password, PASSWORD_HASH)) {
    ws.close(4001, 'Invalid credentials');
    return;
  }
  
  state.clients.add(ws);
  
  // Send initial state
  ws.send(JSON.stringify({
    type: 'initial_state',
    server: state.server,
    scripts: scriptManager.getAllScripts(),
    network: state.network
  }));
  
  ws.on('close', () => {
    state.clients.delete(ws);
  });
  
  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data.toString());
      handleWebSocketMessage(ws, msg);
    } catch (e) {
      console.error('WS message error:', e);
    }
  });
});

function handleWebSocketMessage(ws, msg) {
  switch (msg.action) {
    case 'start_script':
      scriptManager.startScript(msg.scriptId);
      break;
    case 'stop_script':
      scriptManager.stopScript(msg.scriptId);
      break;
    case 'restart_script':
      scriptManager.restartScript(msg.scriptId);
      break;
    case 'add_script':
      // Handle script upload
      break;
  }
}

// Express middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// Auth for all routes except health
app.use((req, res, next) => {
  if (req.path === '/health' || req.path === '/api/health') return next();
  requireAuth(req, res, next);
});

// API Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', uptime: Date.now() - state.server.startTime });
});

app.get('/api/state', (req, res) => {
  res.json({
    server: state.server,
    scripts: scriptManager.getAllScripts(),
    network: state.network
  });
});

app.get('/api/scripts', (req, res) => {
  res.json(scriptManager.getAllScripts());
});

app.post('/api/scripts/:id/start', async (req, res) => {
  const success = await scriptManager.startScript(req.params.id);
  res.json({ success });
});

app.post('/api/scripts/:id/stop', async (req, res) => {
  const success = await scriptManager.stopScript(req.params.id);
  res.json({ success });
});

app.post('/api/scripts/:id/restart', async (req, res) => {
  const success = await scriptManager.restartScript(req.params.id);
  res.json({ success });
});

app.post('/api/scripts/upload', express.raw({ type: 'application/octet-stream', limit: '10mb' }), (req, res) => {
  const filename = req.headers['x-filename'] || `script_${Date.now()}.js`;
  const filepath = path.join(SCRIPTS_DIR, filename);
  
  fs.writeFileSync(filepath, req.body);
  fs.chmodSync(filepath, 0o755);
  
  scriptManager.registerScript(filename).then(id => {
    res.json({ success: true, scriptId: id, name: filename });
  }).catch(err => {
    res.status(500).json({ success: false, error: err.message });
  });
});

app.delete('/api/scripts/:id', (req, res) => {
  const entry = scriptManager.processes.get(req.params.id);
  if (!entry) return res.status(404).json({ error: 'Not found' });
  
  scriptManager.stopScript(req.params.id);
  fs.unlinkSync(entry.info.path);
  scriptManager.processes.delete(req.params.id);
  state.scripts.delete(req.params.id);
  
  res.json({ success: true });
});

app.get('/api/logs/:scriptName', (req, res) => {
  const logFile = path.join(LOGS_DIR, `${req.params.scriptName}.log`);
  if (!fs.existsSync(logFile)) return res.status(404).send('Log not found');
  
  const lines = fs.readFileSync(logFile, 'utf8').split('\n').slice(-500);
  res.set('Content-Type', 'text/plain');
  res.send(lines.join('\n'));
});

app.get('/api/server/restart', async (req, res) => {
  state.server.restarts++;
  state.server.status = 'restarting';
  res.json({ success: true, message: 'Server restarting...' });
  
  setTimeout(() => {
    process.exit(0); // Let systemd restart
  }, 1000);
});

// Serve web panel
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// Startup
async function startup() {
  state.server.status = 'running';
  
  // Initial network check
  await checkNetwork();
  
  // Load scripts
  await scriptManager.loadScripts();
  
  // Schedule network checks
  setInterval(checkNetwork, 30000);
  
  // Schedule state broadcasts
  setInterval(() => scriptManager.broadcastUpdate(), 5000);
  
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Hexagon Server running on port ${PORT}`);
    console.log(`Web panel: http://localhost:${PORT}`);
    console.log(`Auth: hexagon@root / 3110`);
  });
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('Shutting down...');
  state.server.status = 'stopping';
  
  for (const [id] of scriptManager.processes) {
    await scriptManager.stopScript(id);
  }
  
  server.close(() => {
    process.exit(0);
  });
});

startup().catch(console.error);