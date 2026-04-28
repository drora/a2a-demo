# Google ADK A2A Space Mission Planning Demo

> **Interplanetary Mission Planning System** demonstrating true Agent-to-Agent (A2A) communication using Google ADK principles across Python and TypeScript.

## 🎯 Overview

This demo showcases three specialized agents collaborating to plan space missions using the A2A protocol. **ALL agents use ONLY Google ADK** - no custom frameworks or mocks!

1. **Coordinator Agent** (Python) - Uses `SequentialAgent` + `LlmAgent` + `FunctionTool` from `google-adk`
2. **Trajectory Agent** (TypeScript) - Uses `LlmAgent` + `FunctionTool` from `@google/adk`
3. **Resource Agent** (TypeScript) - Uses `LlmAgent` + `FunctionTool` from `@google/adk`

### Key A2A Features

1. **True Agent Negotiation**: When the Resource Agent determines insufficient fuel is available, it directly calls the Trajectory Agent to optimize the trajectory for lower delta-v requirements - no central orchestration needed!

2. **Dynamic Agent Discovery**: The Coordinator discovers available agents at startup via the A2A protocol (`/.well-known/agent.json`). Add new agents to the mesh by simply updating the `AGENT_URLS` environment variable - no code changes required!

3. **Trajectory Visualization**: Request SVG diagrams of Hohmann transfer orbits showing Earth, destination planet positions, and the transfer arc.

### ADK Web UI

The demo integrates with the native **ADK Developer UI** for interactive agent testing and debugging:
- Real-time event monitoring
- Tool execution & inspection  
- Agent tracing & debugging
- Visual agent interaction

See [ADK Web UI Setup](#-adk-web-ui) for details.

## 🏗️ Architecture

The Coordinator uses ADK's **SequentialAgent** for deterministic mission planning. No LLM decides whether to continue - all steps always execute in order.

```mermaid
graph TD
    UI[User] --> Router[Coordinator LlmAgent Router]
    Router -->|"plan/trip/mission"| Pipeline[mission_planner SequentialAgent]
    Router -->|"show/visualize"| VizStep[visualization_step LlmAgent]

    subgraph pipeline ["Deterministic Pipeline (all steps guaranteed)"]
        direction TB
        Step1["1. validate_step<br/>plan_mission tool"] -->|"output_key: mission_params"| Step2["2. trajectory_step<br/>call_trajectory_agent tool"]
        Step2 -->|"output_key: trajectory_data"| Step3["3. resource_step<br/>call_resource_agent tool"]
        Step3 -->|"output_key: resource_data"| Step4["4. briefing_step<br/>combined summary"]
    end

    Pipeline --> Step1
    Step2 -.->|"FunctionTool → A2A JSON-RPC"| TA[Trajectory Agent<br/>TypeScript :8001]
    Step3 -.->|"FunctionTool → A2A JSON-RPC"| RA[Resource Agent<br/>TypeScript :8002]
    VizStep -.->|"FunctionTool → A2A JSON-RPC"| TA
    RA -.->|Negotiate Delta-V| TA
```

### Mission Planning Flow (Deterministic)

1. **validate_step** - Validates mission parameters via `plan_mission` tool → stores `mission_params` in state
2. **trajectory_step** - Reads `{mission_params}`, calls **Trajectory Agent** via `call_trajectory_agent` FunctionTool (A2A JSON-RPC) → stores `trajectory_data`
3. **resource_step** - Reads `{mission_params}` + `{trajectory_data}`, calls **Resource Agent** via `call_resource_agent` FunctionTool (A2A JSON-RPC) → stores `resource_data`
4. **briefing_step** - Reads all state, produces combined mission briefing

Data flows between steps via ADK's `output_key` / `{state_var}` mechanism. The `SequentialAgent` guarantees all 4 steps execute - unlike an LLM-based orchestrator which might skip steps.

**Why FunctionTools instead of RemoteA2aAgent?** When an `LlmAgent` transfers to a `RemoteA2aAgent`, the response is not captured by `output_key` - the state variable stays empty, breaking downstream steps. By wrapping A2A calls in `FunctionTool`, the LLM calls the tool, the tool makes the HTTP request, and the response is reliably captured in state.

## 📦 Project Structure

```
a2a-demo/
├── agents/
│   ├── coordinator-agent-py/   # Python Agent (Coordinator)
│   │   ├── agent.py            # SequentialAgent pipeline (deterministic orchestration)
│   │   ├── tools/              # Tool implementations
│   │   │   └── plan_mission.py # Mission validation logic
│   │   ├── venv/               # Python virtual environment
│   │   └── requirements.txt
│   ├── trajectory-agent-ts/    # TypeScript Agent (Trajectory)
│   │   ├── src/
│   │   │   ├── agent.ts        # ADK agent setup
│   │   │   └── tools/          # Tool implementations
│   │   │       ├── calculate-trajectory.ts
│   │   │       ├── optimize-delta-v.ts
│   │   │       ├── get-trajectory-visualization.ts
│   │   │       └── trajectory-svg.ts  # SVG diagram generation
│   │   ├── agent-card.json     # A2A agent capabilities
│   │   └── package.json
│   └── resource-agent-ts/      # TypeScript Agent (Resources)
│       ├── src/
│       │   ├── agent.ts        # ADK agent setup
│       │   └── tools/          # Tool implementations
│       │       └── calculate-resources.ts
│       ├── agent-card.json     # A2A agent capabilities
│       └── package.json
├── packages/
│   └── wix-common-adk-a2a-server-ts/  # Shared A2A server library
│       ├── src/index.ts        # A2aServer class & serveA2a helper
│       └── package.json
├── scripts/
│   ├── agents.env              # Agent mesh configuration (AGENT_URLS)
│   ├── setup-demo.sh           # Start all agents
│   ├── teardown-demo.sh        # Stop all agents
│   └── demo.sh                 # Interactive demo guide
├── package.json                # Root scripts
└── README.md
```

### Dynamic Agent Discovery

The Coordinator Agent discovers remote agents at startup by fetching their agent cards:

```bash
# Configure which agents to discover (scripts/agents.env)
AGENT_URLS="http://localhost:8001,http://localhost:8002"
```

At startup, the coordinator:
1. Reads `AGENT_URLS` environment variable
2. Fetches `/.well-known/agent-card.json` from each URL
3. Registers A2A `FunctionTool` wrappers for each discovered agent
4. Wires them into a `SequentialAgent` pipeline for deterministic orchestration

**To add a new agent to the mesh:**
1. Start your new agent (must serve `/.well-known/agent-card.json`)
2. Add its URL to `scripts/agents.env`
3. Restart the coordinator

No code changes required!

### Shared A2A Server Library

The `wix-common-adk-a2a-server-ts` package provides a reusable A2A protocol server for TypeScript ADK agents:

```typescript
import { LlmAgent, FunctionTool, InMemoryRunner } from '@google/adk';
import { serveA2a } from 'wix-common-adk-a2a-server-ts';

const agent = new LlmAgent({ name: 'my_agent', /* ... */ });

serveA2a(agent, {
  appName: 'my_agent',
  port: 8001,
  InMemoryRunner,
});
```

This fills the gap until Google ships native A2A server support for TypeScript ADK.

## 🚀 Quick Start

### Prerequisites

- **Python 3.11+** with pip
- **Node.js 18+** with yarn
- **Gemini API Key** from [AI Studio](https://aistudio.google.com/apikey)

### Installation

```bash
# Clone and enter the project
cd a2a-demo

# Export your Gemini API key
export GOOGLE_API_KEY="your-key-here"

# Setup Coordinator Agent (Python)
cd agents/coordinator-agent-py
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
deactivate
cd ../..

# Setup Trajectory Agent (TypeScript)
cd agents/trajectory-agent-ts
yarn install
yarn build
cd ../..

# Setup Resource Agent (TypeScript)
cd agents/resource-agent-ts
yarn install
yarn build
cd ../..
```

### Running the Demo

#### 🚀 Quick Start

```bash
yarn start    # Start all 3 agents
yarn demo     # Open ADK Web UI with guided scenarios
yarn stop     # Stop all agents
```

The demo script will:
- Check all agents are running
- Show you test scenarios (valid/invalid missions)
- Open the ADK Web UI at http://localhost:8003
- Guide you through testing the agents interactively

#### 📋 Available Commands

| Command | Description |
|---------|-------------|
| `yarn start` | Start all 3 agents |
| `yarn demo` | Open ADK Web UI with guided test scenarios |
| `yarn stop` | Stop all agents |
| `yarn test` | Run all unit tests |

---

### 🔒 Mission Parameter Validation

All agents enforce strict validation to ensure mission feasibility:

#### Coordinator Agent (Python) - Smart Payload Validation

The Coordinator Agent implements **intelligent payload validation** based on crew size:

**Validation Rules:**
- **Mission ID**: Required, non-empty string
- **Destination**: Required, non-empty string (passed to Trajectory Agent for validation)
- **Crew Size**: 1-100 crew members
- **Payload**: Dynamically calculated based on crew:
  - **Minimum**: `500kg (base) + (crew × 100kg)` - minimum supplies per crew
  - **Maximum**: `500kg (base) + (crew × 10,000kg)` - maximum capacity per crew

**Examples:**
- **4 crew**: Payload must be between **900kg** and **40,500kg**
- **10 crew**: Payload must be between **1,500kg** and **100,500kg**
- **1 crew**: Payload must be between **600kg** and **10,500kg**

This ensures payloads are realistic for the mission's crew requirements!

#### Trajectory Agent (TypeScript)
- **Destination**: Must exist in orbital database (Mercury, Venus, Earth, Moon, Mars, Jupiter, Saturn, Alpha Centauri, Proxima Centauri)
- **Earliest Launch Date**: Optional (format: YYYY-MM-DD) - finds optimal launch window on or after this date
- **Launch Windows**: Automatically calculates optimal launch windows based on planetary alignment (synodic periods)
- **Max Delta-V Constraint**: If provided, must be positive
- **Delta-V Calculation**: Uses real orbital mechanics (Hohmann transfer)
- **Visualization**: Generates SVG diagrams showing transfer orbits

#### Resource Agent (TypeScript)
- **Trajectory**: Must have valid `delta_v` (>0), `duration` (>0), and `destination`
- **Crew Size**: 1-100 crew members
- **Payload**: 100-100,000 kg
- **Fuel Capacity**: Maximum 50,000 kg (triggers A2A optimization if exceeded)
- **Life Support**: 2kg per crew per day (calculated from trajectory duration)

#### Example Validation Errors

```bash
# Invalid: Payload too low for crew size
Error: "Payload too low: 100kg. Minimum required for 4 crew: 900kg (base: 500kg + 100kg/crew)"

# Invalid: Crew size out of range
Error: "Crew size must be between 1 and 100 (got: 200)"

# Invalid: Payload too high for crew size
Error: "Payload too high: 50000kg. Maximum allowed for 4 crew: 40500kg (base: 500kg + 10000kg/crew)"

# Valid: Within constraints
✅ Mission feasible! (900kg ≤ 5000kg ≤ 40500kg)
```

---

## 🌐 ADK Web UI

The demo includes integration with the official **Google ADK Developer UI** for interactive agent testing and debugging.

### Quick Start

1. **Start all agents**:
   ```bash
   yarn start
   ```

2. **Access the UI**: Open `http://localhost:8003`

### Features

- **Interactive Agent Testing**: Execute tools directly from the UI
- **Real-time Event Monitoring**: Watch A2A communication in action
- **Tool Execution & Inspection**: See tool parameters and responses
- **Agent Tracing & Debugging**: Visual debugging of agent interactions
- **Live Sessions**: Create and manage agent sessions

### Architecture

```
ADK Web UI (embedded in Coordinator Agent)
    ↓
Coordinator Agent (Python, port 8003) ← User Entry Point
    ↓
├─→ Trajectory Agent (TypeScript, 8001) [Express + ADK]
└─→ Resource Agent (TypeScript, 8002) [Express + ADK]
         ↓
         └─→ Trajectory Agent (A2A negotiation)
```

### Resources

- [ADK Web UI Documentation](https://github.com/google/adk-web)
- [ADK Documentation](https://google.github.io/adk-docs/)
- [ADK Samples](https://github.com/google/adk-samples/)

---

## 📊 Example Output

### Mars Mission

```json
{
  "mission_id": "MARS-001",
  "destination": "Mars",
  "crew_size": 4,
  "payload_kg": 5000.0,
  "trajectory": {
    "destination": "Mars",
    "delta_v": 5.59,
    "duration": 258.8,
    "transfer_orbit_type": "Hohmann",
    "feasible": true
  },
  "resources": {
    "feasible": true,
    "fuel_required": 559,
    "life_support_mass": 2070,
    "total_mass": 7629,
    "constraints_met": true
  },
  "status": "APPROVED"
}
```

### A2A Communication Logs

Check coordinator logs to see agent communication:

```bash
tail -f /tmp/coordinator-agent.log

# Output:
# 🎯 Planning mission MARS-001 to Mars
#    Crew: 4, Payload: 5000.0kg
#
# [A2A] Calling Trajectory Agent (TypeScript)...
# ✅ Trajectory calculated: 5.59 km/s, 258.8 days
#
# [A2A] Calling Resource Agent (TypeScript)...
# ✅ Resources calculated: FEASIBLE
#
# ✨ Mission planning complete!
```

## 🔧 API Reference

### Using the ADK Web Developer UI 🌐

The easiest way to interact with the agents is through the **Google ADK Developer UI**:

```bash
yarn demo
```

This opens the Coordinator Agent at **http://localhost:8003** with all capabilities:
- Trajectory Agent (TypeScript, Port 8001)
- Resource Agent (TypeScript, Port 8002)

The web UI provides:
- 🎨 Visual interface for agent interaction
- 📊 Real-time agent status monitoring
- 🔍 Tool discovery and execution
- 📝 Request/response inspection
- 🔗 Multi-agent orchestration visualization

**Tip**: Use the Coordinator Agent in the UI to plan complete missions with natural language!

### A2A API Calls (True Agent-to-Agent Protocol)

All agents communicate via A2A JSON-RPC protocol - this is **true A2A**, not MCP-style direct tool calls!

### Trajectory Agent (TypeScript - Port 8001)

#### Agent Card
```bash
curl http://localhost:8001/.well-known/agent-card.json
```

#### A2A JSON-RPC Request - Calculate Trajectory
```bash
curl -X POST http://localhost:8001 \
  -H 'Content-Type: application/json' \
  -d '{
    "jsonrpc": "2.0",
    "id": "1",
    "method": "message/send",
    "params": {
      "message": {
        "kind": "message",
        "contextId": "ctx-1",
        "messageId": "msg-1",
        "role": "user",
        "parts": [{"kind": "text", "text": "Calculate trajectory to Mars departing 2026-01-01"}]
      }
    }
  }'
```

### Resource Agent (TypeScript - Port 8002)

#### A2A JSON-RPC Request - Calculate Resources
```bash
curl -X POST http://localhost:8002 \
  -H 'Content-Type: application/json' \
  -d '{
    "jsonrpc": "2.0",
    "id": "2",
    "method": "message/send",
    "params": {
      "message": {
        "kind": "message",
        "contextId": "ctx-2",
        "messageId": "msg-2",
        "role": "user",
        "parts": [{"kind": "text", "text": "Calculate resources for Mars with delta_v: 5.59, duration: 259 days, 4 crew, 5000kg payload"}]
      }
    }
  }'
```

### Coordinator Agent (Python - Port 8003)

#### A2A Request - Plan Mission (via ADK Web UI)
Use the ADK Web UI at http://localhost:8003 and type:
```
Plan mission MARS-001 to Mars with 4 crew and 5000kg payload, departing January 2026
```

> **Note**: Agents communicate via A2A JSON-RPC protocol. Each agent's LLM routes requests to appropriate tools. This is fundamentally different from MCP which exposes direct tool endpoints.

## 🧪 Testing

### Run All Tests

```bash
yarn test
```

### Individual Agent Tests

```bash
# Coordinator Agent (Python)
yarn test:coordinator

# Trajectory Agent (TypeScript)
yarn test:trajectory

# Resource Agent (TypeScript)
yarn test:resource
```

### Health Checks

```bash
# Trajectory Agent (TypeScript)
curl http://localhost:8001/health

# Resource Agent (TypeScript)
curl http://localhost:8002/health

# Coordinator Agent (Python)
curl http://localhost:8003/docs
```

## 🎓 Key ADK Concepts Demonstrated

### 1. **SequentialAgent Pipeline**
- Deterministic orchestration using ADK's `SequentialAgent` workflow agent
- No LLM decides whether to continue - all steps guaranteed to execute
- Data flows between steps via `output_key` / `{state_var}` state mechanism

### 2. **A2A Protocol via FunctionTools**
- Remote agents are called via `FunctionTool` wrappers that make direct A2A JSON-RPC HTTP requests
- Each tool sends a precise message and returns the response text, which `output_key` reliably captures
- This avoids the `RemoteA2aAgent` + agent transfer pattern where `output_key` fails to capture the response
- Compatible with Google ADK's A2A specification

### 3. **Multi-Language Support**
- **Python** for mission coordination and validation (with A2A `FunctionTool` wrappers)
- **TypeScript** for trajectory calculations and resource management

### 4. **Agent Registry**
- Each agent exposes `/.well-known/agent-card.json` endpoint describing capabilities
- Standard A2A discovery mechanism

### 5. **A2A Communication (NOT MCP!)**
- Agents expose JSON-RPC endpoint for natural language requests
- LLM routes requests to appropriate tools - no direct tool endpoints
- True agent-to-agent communication across language boundaries

### 6. **Negotiation Pattern**
- Resource Agent detects constraint violation
- Autonomously requests Trajectory Agent to optimize
- Iterative refinement until constraints met

### 7. **Local Deployment**
- All agents run locally on different ports
- No cloud dependencies required for demo
- Production-ready architecture (each agent can be containerized/deployed independently)

## 📚 Implementation Details

### Coordinator Agent (Python)

- **Core Logic**: Mission parameter validation with smart payload calculations
- **Orchestration**: `SequentialAgent` pipeline for deterministic multi-step planning
- **Pipeline Steps**: validate → trajectory (A2A) → resource (A2A) → briefing
- **A2A Communication**: `FunctionTool` wrappers (`call_trajectory_agent`, `call_resource_agent`, `visualize_trajectory`) that make direct JSON-RPC HTTP calls
- **Dynamic Discovery**: Fetches agent cards from `AGENT_URLS` at startup
- **Server**: Google ADK Web UI via `adk web --port 8003`
- **Dependencies**: `google-adk>=1.0.0`, `a2a-sdk`

### Trajectory Agent (TypeScript)

- **Core Logic**: Hohmann transfer orbit calculations with launch window optimization
- **Launch Windows**: Calculates optimal launch dates based on planetary synodic periods
- **Optimization**: Supports delta-v constraints for trajectory optimization
- **Visualization**: Generates SVG diagrams of transfer orbits
- **Server**: Uses `wix-common-adk-a2a-server-ts` for A2A protocol
- **Dependencies**: `@google/adk@0.2.0`, `wix-common-adk-a2a-server-ts`, `zod`

### Resource Agent (TypeScript)

- **Core Logic**: Fuel, life support, and mass budget calculations
- **A2A Client**: Direct HTTP calls to Trajectory Agent when negotiation needed
- **Server**: Uses `wix-common-adk-a2a-server-ts` for A2A protocol
- **Dependencies**: `@google/adk@0.2.0`, `wix-common-adk-a2a-server-ts`, `node-fetch`, `zod`

## 🛠️ Troubleshooting

### Port Already in Use

```bash
yarn stop  # Kill all agents
```

### Agent Not Starting

Check logs:
```bash
cat /tmp/coordinator-agent.log
cat /tmp/trajectory-agent.log
cat /tmp/resource-agent.log
```

### Python Virtual Environment Issues

```bash
cd agents/coordinator-agent-py
rm -rf venv
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

### TypeScript Build Issues

```bash
cd agents/trajectory-agent-ts
yarn install
yarn build

cd ../resource-agent-ts
yarn install
yarn build
```

## 🌟 Future Enhancements

- [x] Add Google ADK Developer UI integration
- [x] Multi-language agent support (Python, TypeScript)
- [x] Dynamic agent discovery via A2A protocol
- [x] Trajectory visualization (SVG diagrams)
- [x] Launch window optimization (synodic periods)
- [x] Deterministic orchestration with SequentialAgent pipeline
- [ ] Implement session management and memory
- [ ] Add authentication between agents
- [ ] Deploy to cloud with Docker/Kubernetes
- [ ] Implement agent telemetry and monitoring

## 📄 License

MIT

## 🤝 Contributing

This is a demo project for educational purposes. Contributions welcome!

---

**Built with Google ADK principles** | **A2A Protocol** | **Multi-Language Agents**
