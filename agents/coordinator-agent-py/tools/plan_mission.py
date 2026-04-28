"""
Plan Mission Tool

Validates and plans a space mission with smart payload calculations.
"""

from typing import Dict, Any


class MissionCoordinator:
    """Core mission coordination and validation logic."""
    
    # Mission constraints
    MIN_CREW = 1
    MAX_CREW = 100
    MIN_PAYLOAD_PER_CREW = 100.0  # kg per crew member (minimum supplies)
    MAX_PAYLOAD_PER_CREW = 10000.0  # kg per crew member (maximum capacity)
    BASE_PAYLOAD = 500.0  # kg (base equipment)
    
    def __init__(self):
        pass
    
    def _create_error_response(self, message: str) -> Dict[str, Any]:
        """Create standardized error response."""
        return {
            "feasible": False,
            "error": message
        }
    
    def _validate_mission_params(
        self,
        mission_id: str,
        destination: str,
        crew_size: int,
        payload: float
    ) -> str | None:
        """Validate mission parameters with smart payload calculations."""
        
        # Validate mission ID
        if not mission_id or not mission_id.strip():
            return "Mission ID is required"
        
        # Validate destination
        if not destination or not destination.strip():
            return "Destination is required"
        
        # Validate crew size
        if crew_size < self.MIN_CREW or crew_size > self.MAX_CREW:
            return f"Crew size must be between {self.MIN_CREW} and {self.MAX_CREW} (got: {crew_size})"
        
        # Calculate minimum and maximum payload based on crew size
        min_payload = self.BASE_PAYLOAD + (crew_size * self.MIN_PAYLOAD_PER_CREW)
        max_payload = self.BASE_PAYLOAD + (crew_size * self.MAX_PAYLOAD_PER_CREW)
        
        # Validate payload against calculated constraints
        if payload < min_payload:
            return (
                f"Payload too low: {payload:.0f}kg. "
                f"Minimum required for {crew_size} crew: {min_payload:.0f}kg "
                f"(base: {self.BASE_PAYLOAD:.0f}kg + {self.MIN_PAYLOAD_PER_CREW:.0f}kg/crew)"
            )
        
        if payload > max_payload:
            return (
                f"Payload too high: {payload:.0f}kg. "
                f"Maximum allowed for {crew_size} crew: {max_payload:.0f}kg "
                f"(base: {self.BASE_PAYLOAD:.0f}kg + {self.MAX_PAYLOAD_PER_CREW:.0f}kg/crew)"
            )
        
        return None  # Validation passed
    
    def plan_mission(
        self,
        mission_id: str,
        destination: str,
        crew_size: int,
        payload: float,
        departure_date: str = "2026-01-01"
    ) -> Dict[str, Any]:
        """
        Validate mission parameters and return requirements for trajectory/resource calculation.
        
        Args:
            mission_id: Unique mission identifier
            destination: Target destination (Mars, Moon, etc.)
            crew_size: Number of crew members (1-100)
            payload: Payload mass in kg (validated based on crew)
            departure_date: Planned departure date (YYYY-MM-DD)
        
        Returns:
            Mission requirements dict if valid, error dict if invalid
        """
        print(f"🎯 Planning mission {mission_id} to {destination} "
              f"(Crew: {crew_size}, Payload: {payload:.0f}kg, Departure: {departure_date})")
        
        # Perform validation
        validation_error = self._validate_mission_params(
            mission_id, destination, crew_size, payload
        )
        
        if validation_error:
            print(f"❌ Validation failed: {validation_error}")
            return self._create_error_response(validation_error)
        
        print("✅ Validation passed - returning mission requirements")
        
        # Return mission requirements for the LLM to orchestrate
        return {
            "mission_id": mission_id,
            "destination": destination,
            "crew_size": crew_size,
            "payload_kg": payload,
            "launch_date": departure_date,
            "status": "REQUIREMENTS_VALIDATED",
            "next_step": "Calculate trajectory and resources using the trajectory_agent and resource_agent"
        }


# Create singleton coordinator
_coordinator = MissionCoordinator()


def plan_mission(
    mission_id: str,
    destination: str,
    crew_size: int,
    payload: float,
    departure_date: str = "2026-01-01"
) -> Dict[str, Any]:
    """
    Validate and plan a space mission.
    
    Args:
        mission_id: Unique mission identifier (e.g., MARS-001)
        destination: Target destination (Mercury, Venus, Earth, Moon, Mars, Jupiter, Saturn)
        crew_size: Number of crew members (1-100)
        payload: Payload mass in kg (varies by crew size)
        departure_date: Planned departure date in YYYY-MM-DD format
    
    Returns:
        Validated mission requirements or error details
    """
    return _coordinator.plan_mission(
        mission_id, destination, crew_size, payload, departure_date
    )

