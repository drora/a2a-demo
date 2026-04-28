#!/bin/bash
set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

echo -e "${CYAN}╔════════════════════════════════════════════════════════════════════════════╗${NC}"
echo -e "${CYAN}║                                                                            ║${NC}"
echo -e "${CYAN}║              🚀 A2A Space Mission Planning Demo 🚀                          ║${NC}"
echo -e "${CYAN}║                                                                            ║${NC}"
echo -e "${CYAN}║     Multi-Language Agent-to-Agent Communication with Google ADK            ║${NC}"
echo -e "${CYAN}║              Using ADK Web UI + A2A JSON-RPC Protocol                      ║${NC}"
echo -e "${CYAN}║                                                                            ║${NC}"
echo -e "${CYAN}╚════════════════════════════════════════════════════════════════════════════╝${NC}"
echo ""

# Check for API key
if [ -z "$GOOGLE_API_KEY" ] && [ -z "$GEMINI_API_KEY" ]; then
  echo -e "${RED}❌ ERROR: Gemini API key not found!${NC}"
  echo ""
  echo -e "${YELLOW}The agents use Gemini LLM (gemini-2.0-flash) and require an API key.${NC}"
  echo ""
  echo -e "${BLUE}To fix:${NC}"
  echo "  1. Get a free API key from: https://aistudio.google.com/apikey"
  echo "  2. Export it: export GOOGLE_API_KEY=\"your-key-here\""
  echo "  3. Restart agents: yarn stop && yarn start"
  echo "  4. Run demo: yarn demo"
  echo ""
  exit 1
fi

echo -e "${GREEN}✅ Gemini API key detected${NC}"
echo ""

# Check if agents are running
echo -e "${BLUE}Checking if agents are running...${NC}"
AGENTS_OK=true

if ! curl -s http://localhost:8001/health > /dev/null 2>&1; then
  echo -e "  ${RED}❌ Trajectory Agent (port 8001) not running${NC}"
  AGENTS_OK=false
else
  echo -e "  ${GREEN}✅ Trajectory Agent (TypeScript, port 8001)${NC}"
fi

if ! curl -s http://localhost:8002/health > /dev/null 2>&1; then
  echo -e "  ${RED}❌ Resource Agent (port 8002) not running${NC}"
  AGENTS_OK=false
else
  echo -e "  ${GREEN}✅ Resource Agent (TypeScript, port 8002)${NC}"
fi

# Python ADK server serves on 127.0.0.1 not 0.0.0.0
if ! curl -s http://127.0.0.1:8003/docs > /dev/null 2>&1; then
  echo -e "  ${RED}❌ Coordinator Agent (port 8003) not running${NC}"
  AGENTS_OK=false
else
  echo -e "  ${GREEN}✅ Coordinator Agent (Python, port 8003)${NC}"
fi

if [ "$AGENTS_OK" = false ]; then
  echo ""
  echo -e "${RED}⚠️  Some services are not running. Please start them first:${NC}"
  echo -e "   ${YELLOW}yarn start${NC}"
  echo ""
  exit 1
fi

echo ""
echo -e "${GREEN}✅ All agents running!${NC}"
echo ""

# Open Coordinator Agent in browser
echo -e "${BLUE}🌐 Opening Coordinator Agent at http://127.0.0.1:8003...${NC}"
COORDINATOR_URL="http://127.0.0.1:8003"

if command -v open > /dev/null 2>&1; then
  # macOS
  open "$COORDINATOR_URL" 2>/dev/null &
elif command -v xdg-open > /dev/null 2>&1; then
  # Linux
  xdg-open "$COORDINATOR_URL" 2>/dev/null &
elif command -v start > /dev/null 2>&1; then
  # Windows
  start "$COORDINATOR_URL" 2>/dev/null &
else
  echo -e "${YELLOW}⚠️  Please manually open: $COORDINATOR_URL${NC}"
fi

sleep 2
echo ""

echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${CYAN}                     🚀 COORDINATOR AGENT WEB UI                              ${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo -e "${GREEN}The Coordinator Agent Web UI should now be open in your browser.${NC}"
echo -e "${YELLOW}If it didn't open, go to: ${GREEN}http://127.0.0.1:8003${NC}"
echo ""
echo -e "${BLUE}The Coordinator Agent uses RemoteA2aAgent for A2A communication.${NC}"
echo -e "${BLUE}It will orchestrate A2A JSON-RPC calls to:${NC}"
echo "   • Trajectory Agent (TypeScript) on port 8001"
echo "   • Resource Agent (TypeScript) on port 8002"
echo ""

echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${CYAN}                     🎯 TEST SCENARIOS TO TRY                                 ${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""

echo -e "${GREEN}Scenario 1: Valid Mars Mission${NC}"
echo -e "   Message: ${YELLOW}\"Plan mission MARS-001 to Mars with 4 crew and 5000kg payload\"${NC}"
echo "   Expected: ✅ Feasible mission with trajectory and resource calculations"
echo "   Payload range: 900kg - 40,500kg (for 4 crew)"
echo ""

echo -e "${GREEN}Scenario 2: Invalid Crew Size${NC}"
echo -e "   Message: ${YELLOW}\"Plan mission CREW-001 to Mars with 200 crew and 5000kg payload\"${NC}"
echo "   Expected: ❌ Error: 'Crew size must be between 1 and 100'"
echo ""

echo -e "${GREEN}Scenario 3: Payload Too Low${NC}"
echo -e "   Message: ${YELLOW}\"Plan mission PAY-001 to Mars with 4 crew and 100kg payload\"${NC}"
echo "   Expected: ❌ Error: 'Payload must be between 900kg and 40,500kg for 4 crew'"
echo "   (Smart validation based on crew size)"
echo ""

echo -e "${GREEN}Scenario 4: Payload Too High${NC}"
echo -e "   Message: ${YELLOW}\"Plan mission PAY-002 to Mars with 4 crew and 50000kg payload\"${NC}"
echo "   Expected: ❌ Error: 'Payload too high for 4 crew'"
echo ""

echo -e "${GREEN}Scenario 5: Invalid Destination${NC}"
echo -e "   Message: ${YELLOW}\"Plan mission PLUTO-001 to Pluto with 2 crew and 1000kg payload\"${NC}"
echo "   Expected: ❌ Error: 'Invalid destination. Valid: Mercury, Venus, Earth, Moon, Mars, Jupiter, Saturn'"
echo ""

echo -e "${GREEN}Scenario 6: Different Destinations${NC}"
echo "   Try: Moon (very low delta-v), Jupiter (high delta-v), Venus, Mercury"
echo "   See how trajectory and fuel requirements change!"
echo ""

echo -e "${GREEN}Scenario 7: ⭐ INTERSTELLAR - A2A Negotiation Demo ⭐${NC}"
echo -e "   Message: ${YELLOW}\"Plan mission ALPHA-001 to Alpha Centauri with 10 crew and 50000kg payload\"${NC}"
echo "   Expected: 🔥 Triggers A2A NEGOTIATION between Resource ↔ Trajectory agents!"
echo "   Why: Delta-v of 600 km/s requires 60,000kg fuel (exceeds 50,000kg capacity)"
echo "   Watch: Resource Agent will directly call Trajectory Agent to optimize!"
echo ""

echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${CYAN}                     📐 PARAMETER REFERENCE                                   ${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo -e "${YELLOW}Destinations:${NC}"
echo "   Solar System: Mercury, Venus, Earth, Moon, Mars, Jupiter, Saturn"
echo "   Interstellar: Alpha Centauri, Proxima Centauri (triggers A2A negotiation!)"
echo ""
echo -e "${YELLOW}Crew Size:${NC}"
echo "   1 - 100 astronauts"
echo ""
echo -e "${YELLOW}Payload (Smart Validation):${NC}"
echo "   Minimum: 500kg (base) + crew × 100kg (supplies per person)"
echo "   Maximum: 500kg (base) + crew × 10,000kg (max capacity per person)"
echo "   Examples:"
echo "     2 crew  → 700kg - 20,500kg"
echo "     4 crew  → 900kg - 40,500kg"
echo "     10 crew → 1,500kg - 100,500kg"
echo ""

echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${CYAN}                     🔬 WHAT YOU'LL SEE IN THE UI                            ${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo "1. 💭 LLM Reasoning: Watch the Gemini model parse your natural language"
echo "2. 🔧 Tool Calls: See planMission being invoked with extracted parameters"
echo "3. 🌐 A2A Communication:"
echo "   • Coordinator (Python) → Trajectory Agent (TypeScript)"
echo "   • Coordinator (Python) → Resource Agent (TypeScript)"
echo "   • Resource ↔ Trajectory (negotiation if fuel exceeds capacity)"
echo "4. 📊 Results: Complete mission plan with validation status"
echo ""

echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}                     ✨ Ready to explore! Have fun! ✨                        ${NC}"
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo -e "${BLUE}Press Ctrl+C when done to return to terminal${NC}"
echo ""

# Keep script running so user can read
read -p "Press Enter to close this guide..."
