# A2A Demo Quick Reference

## ⚡ Key Features

- **100% Google ADK**: All agents use official ADK (`SequentialAgent` + `LlmAgent` + `FunctionTool` for A2A calls)
- **Deterministic Pipeline**: `SequentialAgent` guarantees all steps (validate → trajectory → resource → briefing) always execute
- **Multi-language**: Python (Coordinator), TypeScript (Trajectory & Resource)
- **True A2A**: Resource Agent negotiates with Trajectory Agent via JSON-RPC
- **Dynamic Discovery**: Coordinator discovers agents at startup via `AGENT_URLS`
- **Smart Validation**: Payload requirements based on crew size
- **Launch Windows**: Optimal launch dates based on planetary alignment
- **Trajectory Visualization**: SVG diagrams of Hohmann transfer orbits
- **Interactive Demo**: Test via ADK Web UI with guided scenarios

## 🚀 Quick Start

```bash
# Set your API key
export GOOGLE_API_KEY="your-key-here"

# Setup environments (first time only)
# Python
cd agents/coordinator-agent-py && python3 -m venv venv && source venv/bin/activate && pip install -r requirements.txt && deactivate && cd ../..

# TypeScript Trajectory Agent
cd agents/trajectory-agent-ts && yarn install && yarn build && cd ../..

# TypeScript Resource Agent
cd agents/resource-agent-ts && yarn install && yarn build && cd ../..

# Start all agents
yarn start

# Run interactive demo
yarn demo
```

The demo will:
1. Check agents are running
2. Show you test scenarios (valid/invalid)
3. Open ADK Web UI at http://127.0.0.1:8003
4. Guide you through testing interactively

## 📋 Commands

| Command | Description |
|---------|-------------|
| `yarn start` | Start all 3 agents |
| `yarn demo` | Open ADK Web UI with test scenarios |
| `yarn stop` | Stop all agents |
| `yarn test` | Run unit tests |

## 🎯 Demo Scenarios

### Valid Mission
```
Plan mission MARS-001 to Mars with 4 crew and 5000kg payload
```
✅ Should succeed (payload within 900kg - 40,500kg)

### Trajectory Visualization
After planning a mission, ask:
```
Show me the trajectory
```
🎨 Returns an SVG diagram you can open in a browser

### Invalid Crew
```
Plan mission MARS-002 to Mars with 0 crew and 5000kg payload
```
❌ Error: "Crew size must be between 1 and 100"

### Payload Too Low
```
Plan mission MARS-003 to Mars with 4 crew and 100kg payload
```
❌ Error: "Payload too low (min: 900kg for 4 crew)"

### Payload Too High
```
Plan mission MARS-004 to Mars with 4 crew and 50000kg payload
```
❌ Error: "Payload too high (max: 40,500kg for 4 crew)"

## 🔒 Smart Validation

Payload calculated based on crew:
- **Min**: `500kg + (crew × 100kg)`
- **Max**: `500kg + (crew × 10,000kg)`

Examples:
- 1 crew: 600kg - 10,500kg
- 4 crew: 900kg - 40,500kg
- 10 crew: 1,500kg - 100,500kg

## 🌍 Available Destinations

**Solar System:**
- Mercury, Venus, Earth, Moon, Mars, Jupiter, Saturn

**Interstellar (triggers A2A negotiation!):**
- Alpha Centauri (600 km/s delta-v → 60,000kg fuel!)
- Proxima Centauri

## 💡 What You'll See in the UI

1. **Agent Selection** - Choose Coordinator Agent
2. **Natural Language** - Type mission requests
3. **Deterministic Pipeline** - SequentialAgent runs all 4 steps: validate → trajectory → resource → briefing
4. **Live A2A Calls** - Watch FunctionTool → A2A JSON-RPC communication across languages
5. **Validation Errors** - See server-side validation
6. **A2A Negotiation** - Resource ↔ Trajectory optimization

## 📝 Logs

Agent logs (if needed for debugging):
- `/tmp/coordinator-agent.log` (Python)
- `/tmp/trajectory-agent.log` (TypeScript)
- `/tmp/resource-agent.log` (TypeScript)

## 🔌 Direct Agent Access

| Agent | Language | Port | Health Check |
|-------|----------|------|--------------|
| Coordinator | Python | 8003 | http://127.0.0.1:8003/docs |
| Trajectory | TypeScript | 8001 | http://localhost:8001/health |
| Resource | TypeScript | 8002 | http://localhost:8002/health |

## 🏗️ Architecture

```
User → Coordinator Router (Python:8003)
           │
           ├─→ mission_planner (SequentialAgent - deterministic pipeline)
           │     1. validate_step   → plan_mission FunctionTool (local)
           │     2. trajectory_step → call_trajectory_agent FunctionTool → A2A JSON-RPC → :8001
           │     3. resource_step   → call_resource_agent FunctionTool → A2A JSON-RPC → :8002
           │     4. briefing_step   → combined mission briefing (local LLM)
           │
           └─→ visualization_step → visualize_trajectory FunctionTool → A2A JSON-RPC → :8001
```

## ⚙️ Agent Mesh Configuration

Agents are discovered dynamically from `scripts/agents.env`:

```bash
# Add new agents by appending their URLs
AGENT_URLS="http://localhost:8001,http://localhost:8002"
```

To add a new agent:
1. Start your agent (must serve `/.well-known/agent-card.json`)
2. Add URL to `scripts/agents.env`
3. Restart coordinator

---

**🚀 100% Google ADK - Real agent orchestration via ADK Web UI!**
