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
