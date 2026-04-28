"""
Tests for Coordinator Agent mission validation and planning
Ensures mission parameter validation works correctly
"""
import unittest
import sys
import os

# Add parent directory to path for imports
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from tools.plan_mission import MissionCoordinator, plan_mission


class TestMissionCoordinator(unittest.TestCase):
    """Test suite for mission coordination and validation."""
    
    def setUp(self):
        """Set up test fixtures."""
        self.coordinator = MissionCoordinator()
    
    def test_valid_mars_mission(self):
        """Test valid Mars mission with standard parameters."""
        result = self.coordinator.plan_mission(
            mission_id="MARS-001",
            destination="Mars",
            crew_size=4,
            payload=5000.0
        )
        
        self.assertNotIn("error", result)
        self.assertEqual(result["mission_id"], "MARS-001")
        self.assertEqual(result["destination"], "Mars")
        self.assertEqual(result["crew_size"], 4)
        self.assertEqual(result["payload_kg"], 5000.0)
        self.assertEqual(result["status"], "REQUIREMENTS_VALIDATED")
    
    def test_valid_moon_mission(self):
        """Test valid Moon mission with minimal crew."""
        result = self.coordinator.plan_mission(
            mission_id="MOON-001",
            destination="Moon",
            crew_size=2,
            payload=1000.0
        )
        
        self.assertNotIn("error", result)
        self.assertEqual(result["destination"], "Moon")
        self.assertEqual(result["crew_size"], 2)
    
    def test_custom_departure_date(self):
        """Test mission with custom departure date."""
        result = self.coordinator.plan_mission(
            mission_id="JUPITER-001",
            destination="Jupiter",
            crew_size=10,
            payload=15000.0,
            departure_date="2027-03-15"
        )
        
        self.assertNotIn("error", result)
        self.assertEqual(result["launch_date"], "2027-03-15")
    
    def test_empty_mission_id(self):
        """Test rejection of empty mission ID."""
        result = self.coordinator.plan_mission(
            mission_id="",
            destination="Mars",
            crew_size=4,
            payload=5000.0
        )
        
        self.assertIn("error", result)
        self.assertEqual(result["error"], "Mission ID is required")
        self.assertFalse(result["feasible"])
    
    def test_empty_destination(self):
        """Test rejection of empty destination."""
        result = self.coordinator.plan_mission(
            mission_id="TEST-001",
            destination="",
            crew_size=4,
            payload=5000.0
        )
        
        self.assertIn("error", result)
        self.assertEqual(result["error"], "Destination is required")
    
    def test_crew_size_too_small(self):
        """Test rejection of crew size below minimum."""
        result = self.coordinator.plan_mission(
            mission_id="TEST-001",
            destination="Mars",
            crew_size=0,
            payload=5000.0
        )
        
        self.assertIn("error", result)
        self.assertIn("Crew size must be between", result["error"])
        self.assertIn("got: 0", result["error"])
    
    def test_crew_size_too_large(self):
        """Test rejection of crew size above maximum."""
        result = self.coordinator.plan_mission(
            mission_id="TEST-001",
            destination="Mars",
            crew_size=150,
            payload=5000.0
        )
        
        self.assertIn("error", result)
        self.assertIn("Crew size must be between", result["error"])
        self.assertIn("got: 150", result["error"])
    
    def test_payload_too_low_for_crew(self):
        """Test smart payload validation - too low for crew size."""
        # For 4 crew: min = 500 + (4 * 100) = 900kg
        result = self.coordinator.plan_mission(
            mission_id="TEST-001",
            destination="Mars",
            crew_size=4,
            payload=100.0  # Too low for 4 crew
        )
        
        self.assertIn("error", result)
        self.assertIn("Payload too low", result["error"])
        self.assertIn("900", result["error"])  # Minimum payload for 4 crew
    
    def test_payload_too_high_for_crew(self):
        """Test smart payload validation - too high for crew size."""
        # For 4 crew: max = 500 + (4 * 10000) = 40500kg
        result = self.coordinator.plan_mission(
            mission_id="TEST-001",
            destination="Mars",
            crew_size=4,
            payload=50000.0  # Too high for 4 crew
        )
        
        self.assertIn("error", result)
        self.assertIn("Payload too high", result["error"])
        self.assertIn("40500", result["error"])  # Maximum payload for 4 crew
    
    def test_payload_at_minimum_boundary(self):
        """Test payload at exact minimum boundary."""
        # For 2 crew: min = 500 + (2 * 100) = 700kg
        result = self.coordinator.plan_mission(
            mission_id="TEST-001",
            destination="Mars",
            crew_size=2,
            payload=700.0  # Exactly at minimum
        )
        
        self.assertNotIn("error", result)
        self.assertEqual(result["status"], "REQUIREMENTS_VALIDATED")
    
    def test_payload_at_maximum_boundary(self):
        """Test payload at exact maximum boundary."""
        # For 2 crew: max = 500 + (2 * 10000) = 20500kg
        result = self.coordinator.plan_mission(
            mission_id="TEST-001",
            destination="Mars",
            crew_size=2,
            payload=20500.0  # Exactly at maximum
        )
        
        self.assertNotIn("error", result)
        self.assertEqual(result["status"], "REQUIREMENTS_VALIDATED")
    
    def test_crew_size_affects_payload_range(self):
        """Test that different crew sizes have different payload ranges."""
        # 1 crew: 600 - 10500 kg
        result_1 = self.coordinator.plan_mission(
            mission_id="TEST-1", destination="Mars", crew_size=1, payload=600.0
        )
        self.assertNotIn("error", result_1)
        
        # 10 crew: 1500 - 100500 kg
        result_10 = self.coordinator.plan_mission(
            mission_id="TEST-10", destination="Mars", crew_size=10, payload=1500.0
        )
        self.assertNotIn("error", result_10)
        
        # 100 crew: 10500 - 1000500 kg
        result_100 = self.coordinator.plan_mission(
            mission_id="TEST-100", destination="Mars", crew_size=100, payload=10500.0
        )
        self.assertNotIn("error", result_100)
    
    def test_plan_mission_function(self):
        """Test the standalone plan_mission function."""
        result = plan_mission(
            mission_id="FUNC-001",
            destination="Venus",
            crew_size=6,
            payload=8000.0,
            departure_date="2026-06-01"
        )
        
        self.assertNotIn("error", result)
        self.assertEqual(result["mission_id"], "FUNC-001")
        self.assertEqual(result["destination"], "Venus")


class TestPayloadCalculations(unittest.TestCase):
    """Test payload constraint calculations."""
    
    def setUp(self):
        self.coordinator = MissionCoordinator()
    
    def test_payload_formula(self):
        """Verify payload min/max formula is correct."""
        # Formula: min = 500 + (crew * 100), max = 500 + (crew * 10000)
        for crew in [1, 4, 10, 50, 100]:
            expected_min = 500 + (crew * 100)
            expected_max = 500 + (crew * 10000)
            
            # Test at minimum
            result_min = self.coordinator.plan_mission(
                f"TEST-MIN-{crew}", "Mars", crew, expected_min
            )
            self.assertNotIn("error", result_min, 
                f"Crew {crew}: {expected_min}kg should be valid minimum")
            
            # Test below minimum
            result_below = self.coordinator.plan_mission(
                f"TEST-BELOW-{crew}", "Mars", crew, expected_min - 1
            )
            self.assertIn("error", result_below,
                f"Crew {crew}: {expected_min - 1}kg should be below minimum")
            
            # Test at maximum
            result_max = self.coordinator.plan_mission(
                f"TEST-MAX-{crew}", "Mars", crew, expected_max
            )
            self.assertNotIn("error", result_max,
                f"Crew {crew}: {expected_max}kg should be valid maximum")
            
            # Test above maximum
            result_above = self.coordinator.plan_mission(
                f"TEST-ABOVE-{crew}", "Mars", crew, expected_max + 1
            )
            self.assertIn("error", result_above,
                f"Crew {crew}: {expected_max + 1}kg should be above maximum")


if __name__ == "__main__":
    unittest.main()

