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
