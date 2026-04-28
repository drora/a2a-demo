#!/bin/bash
# Stop all A2A agents

echo "🛑 Stopping A2A agents..."

# Kill processes on specific ports
kill_port() {
    PORT=$1
    PID=$(lsof -ti:$PORT)
    if [ ! -z "$PID" ]; then
        kill -9 $PID 2>/dev/null
        echo "  ✅ Stopped agent on port $PORT (PID: $PID)"
    else
        echo "  ℹ️  No agent running on port $PORT"
    fi
}

kill_port 8001  # Trajectory Agent (TypeScript)
kill_port 8002  # Resource Agent (TypeScript)
kill_port 8003  # Coordinator Agent (Python)

# Also kill any remaining Node/Python processes from agents
pkill -f "adk api_server" 2>/dev/null || true
pkill -f "adk web" 2>/dev/null || true
pkill -f "node dist/agent.js" 2>/dev/null || true

echo ""
echo "✅ All agents stopped"
