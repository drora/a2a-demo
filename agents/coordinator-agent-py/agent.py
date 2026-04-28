"""
Coordinator Agent - Deterministic Mission Planning with SequentialAgent
Source: https://google.github.io/adk-docs/agents/workflow-agents/sequential-agents/

Architecture:
  root_agent (LlmAgent Router)
  ├── mission_planner (SequentialAgent) - deterministic pipeline
  │   ├── validate_step       → output_key="mission_params"
  │   ├── trajectory_step     → output_key="trajectory_data"
  │   ├── resource_check_step → output_key="resource_check"   (CHECK_ONLY)
  │   ├── negotiate_step      → output_key="negotiation_result" (optimize if infeasible)
  │   ├── resource_final_step → output_key="resource_data"
  │   └── briefing_step       → final mission briefing
  └── visualization_step   → trajectory diagram

Data flows between pipeline steps via output_key / {state_var} in instructions.
SequentialAgent guarantees ALL steps execute in order - no LLM decides whether to continue.

DYNAMIC AGENT DISCOVERY: Agent URLs are read from the AGENT_URLS environment variable.
The coordinator fetches agent cards at startup via /.well-known/agent-card.json.
"""
from google.adk.agents import LlmAgent
from google.adk.agents.sequential_agent import SequentialAgent
from google.adk.tools import FunctionTool
from a2a.types import AgentCard, AgentCapabilities, AgentSkill
import os
import json
import uuid
import urllib.request
import urllib.error
import time

from tools import plan_mission


def _call_a2a(agent_url: str, message: str) -> str:
    """
    Send a message to a remote A2A agent via JSON-RPC and return the response text.

    This is used as the backbone for FunctionTools that call remote agents,
    ensuring deterministic A2A communication within the SequentialAgent pipeline.
    """
    request_data = {
        "jsonrpc": "2.0",
        "id": str(uuid.uuid4()),
        "method": "message/send",
        "params": {
            "message": {
                "kind": "message",
                "contextId": f"ctx-{uuid.uuid4()}",
                "messageId": f"msg-{uuid.uuid4()}",
                "role": "user",
                "parts": [{"kind": "text", "text": message}]
            }
        }
    }

    req = urllib.request.Request(
        agent_url,
        data=json.dumps(request_data).encode('utf-8'),
        headers={"Content-Type": "application/json"}
    )

    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            result = json.loads(response.read().decode('utf-8'))

        # Extract text from A2A JSON-RPC response
        parts = result.get("result", {}).get("parts", [])
        texts = [p.get("text", "") for p in parts if p.get("kind") == "text"]
        return " ".join(texts) if texts else "No response from agent"

    except Exception as e:
        return f"Error calling agent at {agent_url}: {e}"


def get_agent_urls() -> list[str]:
    """
    Get list of agent URLs from environment variable.

    Format: AGENT_URLS="http://localhost:8001,http://localhost:8002"
    """
    urls_str = os.getenv("AGENT_URLS", "")
    if not urls_str:
        print("⚠️  AGENT_URLS not set. No remote agents will be discovered.")
        print("   Set it like: export AGENT_URLS=\"http://localhost:8001,http://localhost:8002\"")
        return []

    urls = [url.strip() for url in urls_str.split(",") if url.strip()]
    return urls


def fetch_agent_card(base_url: str, max_retries: int = 3, retry_delay: float = 1.0) -> AgentCard | None:
    """
    Fetch agent card from remote agent via A2A protocol.

    Args:
        base_url: Base URL of the remote agent (e.g., http://localhost:8001)
        max_retries: Number of retry attempts
        retry_delay: Delay between retries in seconds

    Returns:
        AgentCard object parsed from the remote agent's /.well-known/agent-card.json
        or None if discovery fails
    """
    card_url = f"{base_url}/.well-known/agent-card.json"

    for attempt in range(max_retries):
        try:
            print(f"🔍 Discovering agent at {card_url}...")

            with urllib.request.urlopen(card_url, timeout=5) as response:
                data = json.loads(response.read().decode('utf-8'))

            agent_name = data.get("name", "unknown")

            # Parse skills from JSON
            skills = []
            for skill_data in data.get("skills", []):
                skills.append(AgentSkill(
                    id=skill_data.get("id", "unknown"),
                    name=skill_data.get("name", "Unknown Skill"),
                    description=skill_data.get("description", ""),
                    tags=skill_data.get("tags", [])
                ))

            # Parse capabilities
            caps_data = data.get("capabilities", {})
            capabilities = AgentCapabilities(
                streaming=caps_data.get("streaming", False),
                pushNotifications=caps_data.get("pushNotifications", False)
            )

            # Create AgentCard
            card = AgentCard(
                name=agent_name,
                description=data.get("description", ""),
                url=data.get("url", base_url),
                version=data.get("version", "1.0.0"),
                capabilities=capabilities,
                defaultInputModes=data.get("defaultInputModes", ["text/plain"]),
                defaultOutputModes=data.get("defaultOutputModes", ["application/json"]),
                skills=skills
            )

            print(f"   ✅ Discovered: {agent_name} ({len(skills)} skills)")
            return card

        except urllib.error.URLError as e:
            if attempt < max_retries - 1:
                print(f"   ⏳ Agent not ready at {base_url}, retrying in {retry_delay}s... ({attempt + 1}/{max_retries})")
                time.sleep(retry_delay)
            else:
                print(f"   ❌ Failed to discover agent at {base_url}: {e}")
                return None
        except json.JSONDecodeError as e:
            print(f"   ❌ Invalid agent card JSON from {base_url}: {e}")
            return None

    return None


def discover_agent_cards() -> dict[str, AgentCard]:
    """
    Discover all agent cards from AGENT_URLS environment variable.

    Returns:
        Dictionary mapping agent name to AgentCard
    """
    urls = get_agent_urls()
    if not urls:
        return {}

    print(f"📡 Discovering {len(urls)} agent(s) from AGENT_URLS...\n")

    cards = {}
    for url in urls:
        card = fetch_agent_card(url)
        if card:
            cards[card.name] = card

    return cards


def create_coordinator_agent():
    """
    Create the coordinator with SequentialAgent pipeline for deterministic orchestration.

    The SequentialAgent guarantees all steps run in order.
    Each step's LLM has a single, narrow responsibility.
    Data flows between steps via output_key and {state_var} in instructions.
    """
    llm_model = os.getenv("LLM_MODEL", "gemini-2.0-flash")

    print("🚀 Coordinator Agent starting...")
    print("")

    # Discover agent cards from environment
    cards = discover_agent_cards()

    if not cards:
        print("\n⚠️  No agents discovered! The coordinator will have limited functionality.")
        print("   Make sure remote agents are running and AGENT_URLS is set correctly.\n")
    else:
        print(f"\n✅ Discovered {len(cards)} agent(s): {list(cards.keys())}\n")

    # Get required agent cards
    trajectory_card = cards.get("trajectory_agent")
    resource_card = cards.get("resource_agent")

    if not trajectory_card or not resource_card:
        raise RuntimeError(
            f"Required agents not found. Discovered: {list(cards.keys())}. "
            "Need both 'trajectory_agent' and 'resource_agent'."
        )

    # Get agent URLs for A2A calls
    trajectory_url = trajectory_card.url
    resource_url = resource_card.url

    # ================================================================
    # A2A FUNCTION TOOLS
    # FunctionTools that call remote agents via A2A JSON-RPC.
    # LLMs call FunctionTools reliably - no agent transfer needed.
    # ================================================================

    def call_trajectory_agent(message: str) -> str:
        """Send a request to the Trajectory Agent via A2A protocol.
        Use this to calculate trajectories. Include destination and earliest launch date.
        Example: 'calculate trajectory to Mars from 2027-01-01'

        Args:
            message: The request message to send to the trajectory agent
        """
        print(f"[A2A] → Trajectory Agent: {message}")
        result = _call_a2a(trajectory_url, message)
        print(f"[A2A] ← Trajectory Agent: {result[:200]}...")
        return result

    def call_resource_agent(message: str) -> str:
        """Send a request to the Resource Agent via A2A protocol.
        Use this to calculate mission resources. Include destination, delta_v, duration, crew_size, payload_kg.
        Example: 'calculate resources for Mars: delta_v=5.59 km/s, duration=258.8 days, crew_size=4, payload_kg=2500'

        Args:
            message: The request message to send to the resource agent
        """
        print(f"[A2A] → Resource Agent: {message}")
        result = _call_a2a(resource_url, message)
        print(f"[A2A] ← Resource Agent: {result[:200]}...")
        return result

    def visualize_trajectory(destination: str, optimized: bool = False) -> str:
        """Generate an SVG visualization of the trajectory to a destination.
        Sends a VISUALIZATION request to the Trajectory Agent via A2A.
        Returns a file_path to the saved SVG diagram.

        Args:
            destination: The destination planet (e.g., Mars, Jupiter, Moon)
            optimized: If True, generate gravity-assist trajectory diagram showing
                       Venus flyby slingshot instead of direct Hohmann transfer.
                       Set this to True when the mission underwent delta-v optimization.
        """
        keyword = "VISUALIZATION OPTIMIZED" if optimized else "VISUALIZATION"
        message = f"{keyword}: generate trajectory diagram for {destination}"
        print(f"[A2A] → Trajectory Agent (viz): {message}")
        result = _call_a2a(trajectory_url, message)
        print(f"[A2A] ← Trajectory Agent (viz): {result[:200]}...")
        return result

    # ================================================================
    # SEQUENTIAL PIPELINE STEPS
    # Each step has ONE job. Data flows via output_key → {state_var}.
    # Each step calls a FunctionTool (deterministic, reliable).
    #
    # The pipeline has 6 steps to make the A2A negotiation VISIBLE:
    #   1. validate    → mission_params
    #   2. trajectory  → trajectory_data
    #   3. check       → resource_check  (CHECK_ONLY: feasible or not?)
    #   4. negotiate   → negotiation_result (if infeasible: optimize trajectory)
    #   5. resource    → resource_data  (final resource calculation)
    #   6. briefing    → mission_briefing
    # ================================================================

    # Step 1: Validate mission parameters (local tool)
    validate_step = LlmAgent(
        name="validate_step",
        model=llm_model,
        description="Validates mission parameters using plan_mission tool",
        instruction=(
            "Extract mission parameters from the user's request and call the plan_mission tool.\n"
            "- If no mission_id is provided, generate one (e.g., 'MARS-001' based on destination).\n"
            "- If no departure_date is provided, use '2026-01-01'.\n"
            "- Map 'pilots' or 'astronauts' to crew_size.\n"
            "Return the validated mission parameters."
        ),
        tools=[FunctionTool(plan_mission)],
        output_key="mission_params",
    )

    # Step 2: Calculate trajectory (A2A via FunctionTool)
    trajectory_step = LlmAgent(
        name="trajectory_step",
        model=llm_model,
        description="Gets trajectory calculation from trajectory agent via A2A",
        instruction=(
            "Validated mission: {mission_params}\n\n"
            "Call the call_trajectory_agent tool to calculate the trajectory.\n"
            "Include the destination and departure date from the mission data.\n\n"
            "When presenting results, do NOT say 'Feasible: True'.\n"
            "The trajectory 'feasible' field only means the orbital math works.\n"
            "Instead say 'Trajectory calculated' and list the values.\n"
            "Note: resource feasibility (fuel, life support) will be checked in the next step."
        ),
        tools=[FunctionTool(call_trajectory_agent)],
        output_key="trajectory_data",
    )

    # Step 3: Check resource feasibility (CHECK_ONLY - no A2A negotiation)
    resource_check_step = LlmAgent(
        name="resource_check_step",
        model=llm_model,
        description="Checks resource feasibility without negotiation",
        instruction=(
            "Mission: {mission_params}\n"
            "Trajectory: {trajectory_data}\n\n"
            "Call the call_resource_agent tool with CHECK_ONLY prefix.\n"
            "Your message MUST start with 'CHECK_ONLY: ' followed by the resource request.\n"
            "Include: destination, delta_v, duration, crew_size, payload_kg.\n"
            "Example: 'CHECK_ONLY: calculate resources for Jupiter: delta_v=14.44 km/s, "
            "duration=997.8 days, crew_size=2, payload_kg=1000'\n\n"
            "Report the feasibility result clearly:\n"
            "- If feasible: state that resources are within limits\n"
            "- If NOT feasible: you MUST report:\n"
            "  * fuel_required and that it exceeds capacity\n"
            "  * max_delta_v_for_feasibility (the maximum delta-v that fits fuel capacity)\n"
            "  If max_delta_v_for_feasibility is not in the response, calculate it as: 1200 / 100 * 0.95 = 11.4 km/s"
        ),
        tools=[FunctionTool(call_resource_agent)],
        output_key="resource_check",
    )

    # Step 4: Negotiate trajectory optimization (only if check failed)
    negotiate_step = LlmAgent(
        name="negotiate_step",
        model=llm_model,
        description="Negotiates trajectory optimization if resources exceeded limits",
        instruction=(
            "Resource check: {resource_check}\n"
            "Original trajectory: {trajectory_data}\n"
            "Mission: {mission_params}\n\n"
            "DECISION:\n"
            "If the resource check says feasible or resources are within limits:\n"
            "  → Output EXACTLY: 'No negotiation needed. Resources are within limits.'\n"
            "  → Do NOT call any tools.\n\n"
            "If the resource check says NOT feasible, infeasible, exceeds, or negotiation needed:\n"
            "  → Call call_trajectory_agent to optimize the trajectory.\n"
            "  → Your message MUST say: 'optimize delta-v for [destination] to max [X] km/s'\n"
            "  → Use the max_delta_v_for_feasibility from the resource check.\n"
            "    If that value is missing, use 11.4 km/s as fallback.\n\n"
            "After receiving the optimized trajectory, present the FULL re-calculated trajectory:\n"
            "  Optimized trajectory for [destination]:\n"
            "  * Original Delta-V: [old] km/s → Optimized: [new] km/s\n"
            "  * Original Duration: [old] days → New Duration: [new] days\n"
            "  * Optimization: delta-v constrained to max [X] km/s to fit fuel capacity\n"
            "Include ALL values from the trajectory agent response."
        ),
        tools=[FunctionTool(call_trajectory_agent)],
        output_key="negotiation_result",
    )

    # Step 5: Final resource calculation (with optimized trajectory if negotiated)
    resource_final_step = LlmAgent(
        name="resource_final_step",
        model=llm_model,
        description="Gets final resource calculation with optimized trajectory",
        instruction=(
            "Negotiation result: {negotiation_result}\n"
            "Original trajectory: {trajectory_data}\n"
            "Mission: {mission_params}\n\n"
            "Call the call_resource_agent tool to calculate final resources.\n"
            "If negotiation happened (trajectory was optimized), use the OPTIMIZED values.\n"
            "If no negotiation was needed, use the original trajectory values.\n"
            "Include: destination, delta_v, duration, crew_size, payload_kg.\n\n"
            "When presenting the result, ONLY report the numbers:\n"
            "fuel required, life support mass, total mass, feasibility.\n"
            "Do NOT add commentary about negotiation - the briefing step handles that."
        ),
        tools=[FunctionTool(call_resource_agent)],
        output_key="resource_data",
    )

    # Step 6: Generate final mission briefing (local LLM only)
    briefing_step = LlmAgent(
        name="briefing_step",
        model=llm_model,
        description="Produces the final mission briefing",
        instruction=(
            "Create a complete mission briefing combining all data:\n\n"
            "Mission: {mission_params}\n"
            "Trajectory: {trajectory_data}\n"
            "Resource check: {resource_check}\n"
            "Negotiation: {negotiation_result}\n"
            "Final resources: {resource_data}\n\n"
            "Include ALL of these in your briefing:\n"
            "- Mission ID and destination\n"
            "- Feasibility status\n"
            "- Optimal launch date and window\n"
            "- Delta-v and transfer duration\n"
            "- Crew size and payload\n"
            "- Fuel required, life support mass, total mass\n"
            "- If negotiation happened: describe the full story\n"
            "  (initial failure → optimization → resolution)\n\n"
            "End with: Say \"show trajectory\" for a visualization diagram.\n"
            "Never output SVG or XML content."
        ),
        output_key="mission_briefing",
    )

    # ================================================================
    # DETERMINISTIC PIPELINE (SequentialAgent)
    # Runs ALL 6 steps in order. No LLM decides whether to continue.
    # Steps 3-4 make the A2A negotiation drama VISIBLE in the conversation.
    # ================================================================
    mission_planner = SequentialAgent(
        name="mission_planner",
        description=(
            "Plans a complete space mission by running a deterministic pipeline: "
            "validate → trajectory → resource check → negotiate → final resources → briefing"
        ),
        sub_agents=[
            validate_step,
            trajectory_step,
            resource_check_step,
            negotiate_step,
            resource_final_step,
            briefing_step,
        ],
    )

    # ================================================================
    # VISUALIZATION (separate from pipeline, single FunctionTool call)
    # ================================================================
    visualization_step = LlmAgent(
        name="visualization_step",
        model=llm_model,
        description="Generates trajectory visualization diagrams when user asks to show/visualize/draw",
        instruction=(
            "The user wants a trajectory visualization.\n"
            "Extract the destination from the user's message or conversation history.\n\n"
            "IMPORTANT: Check the conversation history (mission briefing, resource data) for ANY of these:\n"
            "- 'optimization', 'optimized', 'negotiation', 'gravity assist'\n"
            "- 'Δv reduced', 'delta-v optimized', 'after Δv optimization'\n"
            "- 'negotiation_performed', 'fuel reduced via negotiation'\n\n"
            "If the mission trajectory was optimized/negotiated → call visualize_trajectory with optimized=True\n"
            "If it was a standard mission (no optimization) → call visualize_trajectory with optimized=False\n\n"
            "Return the file_path from the result.\n"
            "Never output SVG or XML content."
        ),
        tools=[FunctionTool(visualize_trajectory)],
    )

    # ================================================================
    # ROOT AGENT: Simple router (trivial binary decision)
    # ================================================================
    coordinator = LlmAgent(
        name="coordinator_agent",
        model=llm_model,
        description="Routes user requests to mission planning pipeline or visualization",
        instruction=(
            "You are a space mission coordinator.\n\n"
            "Route the user's request:\n"
            "- If they want to plan a mission, trip, or flight → transfer to mission_planner\n"
            "- If they want to show, visualize, draw, or display a trajectory → transfer to visualization_step\n"
            "- For anything else, respond directly."
        ),
        sub_agents=[mission_planner, visualization_step],
    )

    print("✅ Coordinator agent ready!")
    print(f"   Pipeline: validate → trajectory → check → negotiate → resource → briefing")
    print(f"   Model: {llm_model}\n")
    return coordinator


# ADK expects 'root_agent' at module level
try:
    root_agent = create_coordinator_agent()
except Exception as e:
    print(f"\n❌ Failed to create coordinator agent: {e}")
    print("\n💡 Make sure:")
    print("   1. Remote agents are running first")
    print("   2. AGENT_URLS is set (e.g., export AGENT_URLS=\"http://localhost:8001,http://localhost:8002\")")
    print("   3. Then start the coordinator: adk web --port 8003\n")
    raise


if __name__ == "__main__":
    urls = get_agent_urls()
    print("🌐 Ready to run with: adk web --port 8003")
    print("")
    print("💡 Architecture: SequentialAgent pipeline for deterministic mission planning")
    print("   Each step runs in order: validate → trajectory → check → negotiate → resource → briefing")
    print("")
    print("   Agent URLs:")
    for url in urls:
        print(f"   • {url}")
    if not urls:
        print("   (none configured)")
