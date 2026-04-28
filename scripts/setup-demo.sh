#!/bin/bash
set -e

echo "🚀 Starting A2A Agents"
echo ""

# Check for Gemini API key (different SDKs use different env var names)
if [ -z "$GOOGLE_API_KEY" ] && [ -z "$GEMINI_API_KEY" ] && [ -z "$GOOGLE_GENAI_API_KEY" ]; then
  echo "❌ ERROR: Gemini API key not found!"
  echo ""
  echo "The agents use Gemini LLM (gemini-2.0-flash) and require an API key."
  echo ""
  echo "To fix:"
  echo "  1. Get a free API key from: https://aistudio.google.com/apikey"
  echo "  2. Export it: export GOOGLE_API_KEY=\"your-key-here\""
  echo "  3. Then run: yarn start"
  echo ""
  exit 1
fi

# Normalize API key env var for TypeScript ADK (expects GOOGLE_GENAI_API_KEY or GEMINI_API_KEY)
if [ -n "$GOOGLE_API_KEY" ] && [ -z "$GOOGLE_GENAI_API_KEY" ]; then
  export GOOGLE_GENAI_API_KEY="$GOOGLE_API_KEY"
fi
if [ -n "$GEMINI_API_KEY" ] && [ -z "$GOOGLE_GENAI_API_KEY" ]; then
  export GOOGLE_GENAI_API_KEY="$GEMINI_API_KEY"
fi

echo "✅ Gemini API key found (using ${LLM_MODEL:-gemini-2.0-flash})"
echo ""

# Load agent mesh configuration (dynamic discovery)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -f "$SCRIPT_DIR/agents.env" ]; then
  source "$SCRIPT_DIR/agents.env"
  export AGENT_URLS
  export LLM_MODEL
  echo "📡 Agent mesh configuration loaded from agents.env"
  echo "   Agents: $AGENT_URLS"
  echo "   Model:  ${LLM_MODEL:-gemini-2.0-flash}"
  echo ""
else
  echo "⚠️  No agents.env found, using default agent URLs"
  export AGENT_URLS="http://localhost:8001,http://localhost:8002"
fi

# Start Trajectory Agent (TypeScript) on port 8001
echo "Starting Trajectory Agent (TypeScript) on port 8001..."
cd agents/trajectory-agent-ts
yarn start > /tmp/trajectory-agent.log 2>&1 &
TRAJECTORY_PID=$!
echo "  ✅ PID: $TRAJECTORY_PID"
cd ../..

sleep 2

# Start Resource Agent (TypeScript) on port 8002
echo "Starting Resource Agent (TypeScript) on port 8002..."
cd agents/resource-agent-ts
yarn start > /tmp/resource-agent.log 2>&1 &
RESOURCE_PID=$!
echo "  ✅ PID: $RESOURCE_PID"
cd ../..

sleep 2

# Start Coordinator Agent (Python) on port 8003
echo "Starting Coordinator Agent (Python) on port 8003..."
cd agents/coordinator-agent-py
source venv/bin/activate
# Use 'adk web' - RemoteA2aAgent handles outbound A2A calls to other agents
adk web --port 8003 coordinator_agent > /tmp/coordinator-agent.log 2>&1 &
COORDINATOR_PID=$!
echo "  ✅ PID: $COORDINATOR_PID"
deactivate
cd ../..

echo ""
echo "⏳ Waiting for agents to initialize..."
sleep 8

# Health checks
echo ""
echo "🏥 Health checks..."
HEALTH_OK=true

if curl -s http://localhost:8001/health > /dev/null 2>&1; then
  echo "  ✅ Trajectory Agent (port 8001)"
else
  echo "  ❌ Trajectory Agent (port 8001) - check /tmp/trajectory-agent.log"
  HEALTH_OK=false
fi

if curl -s http://localhost:8002/health > /dev/null 2>&1; then
  echo "  ✅ Resource Agent (port 8002)"
else
  echo "  ❌ Resource Agent (port 8002) - check /tmp/resource-agent.log"
  HEALTH_OK=false
fi

# Python ADK server serves on 127.0.0.1 not 0.0.0.0
if curl -s http://127.0.0.1:8003/docs > /dev/null 2>&1; then
  echo "  ✅ Coordinator Agent (port 8003)"
else
  echo "  ❌ Coordinator Agent (port 8003) - check /tmp/coordinator-agent.log"
  HEALTH_OK=false
fi

if [ "$HEALTH_OK" = false ]; then
echo ""
  echo "⚠️  Some agents failed to start. Check logs in /tmp/"
  exit 1
fi

echo ""
echo "✨ All agents started successfully!"
echo ""

echo "🌐 Agent Endpoints:"
echo "   Trajectory Agent (TypeScript): http://localhost:8001"
echo "   Resource Agent (TypeScript): http://localhost:8002"
echo "   Coordinator Agent (Python): http://localhost:8003"
echo ""
echo "💡 Use the ADK Web UI to interact with the Coordinator:"
echo "   http://localhost:8003"
echo ""
echo "🎯 Next steps:"
echo "   yarn demo    # Get instructions and open Web UI to interact with agents"
echo "   yarn stop    # Stop all agents"
echo ""
