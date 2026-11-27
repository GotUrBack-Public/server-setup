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
