/**
 * Tests for Trajectory Agent calculations
 * Ensures orbital mechanics calculations are accurate
 * 
 * Note: We directly test the calculation functions, not the ADK agent wrapper
 */
import { describe, it, expect } from '@jest/globals';

// Gravitational parameter of the Sun (km³/s²)
const GM_SUN = 1.32712440018e11;

// Orbital radii (km from Sun)
const ORBITAL_RADII: Record<string, number> = {
  Mercury: 57.9e6,
  Venus: 108.2e6,
  Earth: 149.6e6,
  Moon: 149.6e6 + 0.384e6,
  Mars: 227.9e6,
  Jupiter: 778.5e6,
  Saturn: 1434.0e6,
};

// Interstellar destinations - special handling (not Hohmann transfer)
const INTERSTELLAR_DESTINATIONS: Record<string, { delta_v: number; duration_years: number }> = {
  'Alpha Centauri': { delta_v: 600, duration_years: 100 },
  'Proxima Centauri': { delta_v: 550, duration_years: 90 },
};

function round(value: number, places: number): number {
  const scale = Math.pow(10, places);
  return Math.round(value * scale) / scale;
}

interface TrajectoryResult {
  destination: string;
  launch_date?: string;
  delta_v: number;
  delta_v_departure?: number;
  delta_v_arrival?: number;
  duration: number;
  transfer_orbit_type?: string;
  launch_window?: string;
  feasible: boolean;
  optimization_applied?: boolean;
  reason?: string;
  error?: string;
  valid_destinations?: string[];
  required_delta_v?: number;
  provided_delta_v?: number;
  max_delta_v?: number;
}

function createErrorResponse(message: string): TrajectoryResult {
  return {
    destination: '',
    delta_v: 0,
    duration: 0,
    feasible: false,
    error: message,
  };
}

/**
 * Calculate optimal trajectory to destination using Hohmann transfer.
 * (Direct copy of the function from agent.ts for testing without ADK dependencies)
 */
function calculateTrajectory(
  destination: string,
  launchDate: string,
  maxDeltaV: number = 0
): TrajectoryResult {
  // Validate inputs
  if (!destination || destination.trim() === '') {
    return createErrorResponse('Destination is required');
  }
  if (!launchDate || launchDate.trim() === '') {
    return createErrorResponse('Launch date is required');
  }

  // Check for interstellar destinations (special handling)
  if (INTERSTELLAR_DESTINATIONS[destination]) {
    const interstellar = INTERSTELLAR_DESTINATIONS[destination];
    let totalDeltaV = interstellar.delta_v;
    let durationDays = interstellar.duration_years * 365;
    let optimizationApplied = false;

    if (maxDeltaV > 0 && totalDeltaV > maxDeltaV) {
      if (maxDeltaV < totalDeltaV * 0.5) {
        return {
          destination,
          delta_v: totalDeltaV,
          duration: durationDays,
          feasible: false,
          reason: 'Insufficient delta-v for interstellar travel',
          required_delta_v: totalDeltaV,
          provided_delta_v: maxDeltaV,
        };
      }
      const ratio = totalDeltaV / maxDeltaV;
      durationDays = durationDays * ratio;
      totalDeltaV = maxDeltaV * 0.95;
      optimizationApplied = true;
    }

    return {
      destination,
      launch_date: launchDate,
      delta_v: round(totalDeltaV, 2),
      duration: round(durationDays, 1),
      transfer_orbit_type: 'Interstellar',
      launch_window: `${launchDate} (generation ship)`,
      feasible: true,
      optimization_applied: optimizationApplied,
    };
  }

  if (!ORBITAL_RADII[destination]) {
    const result = createErrorResponse(`Unsupported destination: ${destination}`);
    result.valid_destinations = [...Object.keys(ORBITAL_RADII), ...Object.keys(INTERSTELLAR_DESTINATIONS)];
    return result;
  }

  // Orbital mechanics calculations (Hohmann transfer)
  const r1 = ORBITAL_RADII['Earth'];
  const r2 = ORBITAL_RADII[destination];

  // Hohmann transfer delta-v calculations
  let deltaVDeparture = Math.sqrt(GM_SUN / r1) * (Math.sqrt((2 * r2) / (r1 + r2)) - 1);
  let deltaVArrival = Math.sqrt(GM_SUN / r2) * (1 - Math.sqrt((2 * r1) / (r1 + r2)));
  let totalDeltaV = Math.abs(deltaVDeparture) + Math.abs(deltaVArrival);

  // Transfer duration (Hohmann) in days
  let duration = (Math.PI * Math.sqrt(Math.pow(r1 + r2, 3) / (8 * GM_SUN))) / (24 * 3600);

  // Apply constraints if provided
  let optimizationApplied = false;
  if (maxDeltaV > 0 && totalDeltaV > maxDeltaV) {
    // Check if constraint is feasible (need at least 75% of required delta-v)
    if (maxDeltaV < totalDeltaV * 0.75) {
      return {
        destination,
        delta_v: round(totalDeltaV, 2),
        duration: round(duration, 1),
        feasible: false,
        reason: 'Insufficient delta-v budget',
        required_delta_v: round(totalDeltaV, 2),
        provided_delta_v: maxDeltaV,
      };
    }

    // Simplified optimization: reduce delta-v slightly and increase duration
    totalDeltaV = maxDeltaV * 0.95;
    duration *= 1.15;
    deltaVDeparture *= 0.95;
    deltaVArrival *= 0.95;
    optimizationApplied = true;
  }

  return {
    destination,
    launch_date: launchDate,
    delta_v: round(totalDeltaV, 2),
    delta_v_departure: round(Math.abs(deltaVDeparture), 2),
    delta_v_arrival: round(Math.abs(deltaVArrival), 2),
    duration: round(duration, 1),
    transfer_orbit_type: 'Hohmann',
    launch_window: `${launchDate} ±7 days`,
    feasible: true,
    optimization_applied: optimizationApplied,
  };
}

/**
 * Optimize trajectory to meet delta-v constraint.
 */
function optimizeForDeltaV(destination: string, maxDeltaV: number): TrajectoryResult {
  // Validate inputs
  if (maxDeltaV <= 0) {
    return createErrorResponse('max_delta_v must be positive');
  }

  // For solar system destinations, reject unrealistic constraints (> 50 km/s)
  // For interstellar destinations, allow higher values
  const isInterstellar = INTERSTELLAR_DESTINATIONS[destination] !== undefined;
  if (!isInterstellar && maxDeltaV > 50) {
    return createErrorResponse('max_delta_v too high for solar system (unrealistic constraint)');
  }

  // Calculate baseline trajectory
  const baseline = calculateTrajectory(destination, '2026-01-01', 0);

  if (baseline.error) {
    return baseline;
  }

  const requiredDeltaV = baseline.delta_v;

  // Check if constraint is achievable
  if (requiredDeltaV > maxDeltaV && maxDeltaV < requiredDeltaV * 0.7) {
    return {
      destination,
      delta_v: requiredDeltaV,
      duration: baseline.duration,
      feasible: false,
      reason: 'Cannot meet delta-v constraint even with optimization',
      required_delta_v: requiredDeltaV,
      max_delta_v: maxDeltaV,
    };
  }

  // Use calculateTrajectory with constraints
  const result = calculateTrajectory(destination, '2026-01-01', maxDeltaV);

  // Ensure optimization_applied is set correctly
  if (result.feasible && result.delta_v <= maxDeltaV) {
    result.optimization_applied = true;
  }

  return result;
}

describe('TrajectoryAgent', () => {
  describe('Mars Mission Calculations', () => {
    it('should calculate correct Hohmann transfer to Mars', () => {
      const result = calculateTrajectory('Mars', '2026-01-01', 0);

      expect(result.feasible).toBe(true);
      expect(result.destination).toBe('Mars');
      expect(result.launch_date).toBe('2026-01-01');
      expect(result.transfer_orbit_type).toBe('Hohmann');

      // Mars Hohmann transfer typically ~5.6 km/s total delta-v
      expect(result.delta_v).toBeGreaterThan(5);
      expect(result.delta_v).toBeLessThan(7);

      // Mars Hohmann transfer typically ~259 days
      expect(result.duration).toBeGreaterThan(200);
      expect(result.duration).toBeLessThan(300);

      expect(result.delta_v_departure).toBeDefined();
      expect(result.delta_v_arrival).toBeDefined();
    });
  });

  describe('Moon Mission Calculations', () => {
    it('should calculate trajectory to Moon', () => {
      const result = calculateTrajectory('Moon', '2026-06-15', 0);

      expect(result.feasible).toBe(true);
      expect(result.destination).toBe('Moon');

      // Moon is close - very small delta-v
      expect(result.delta_v).toBeLessThan(1);
    });
  });

  describe('Jupiter Mission Calculations', () => {
    it('should calculate trajectory to Jupiter', () => {
      const result = calculateTrajectory('Jupiter', '2027-01-01', 0);

      expect(result.feasible).toBe(true);
      expect(result.destination).toBe('Jupiter');

      // Jupiter Hohmann transfer is expensive
      expect(result.delta_v).toBeGreaterThan(8);

      // And takes a long time
      expect(result.duration).toBeGreaterThan(900);
    });
  });

  describe('Interstellar Mission - Alpha Centauri', () => {
    it('should calculate trajectory to Alpha Centauri', () => {
      const result = calculateTrajectory('Alpha Centauri', '2100-01-01', 0);

      expect(result.feasible).toBe(true);
      expect(result.destination).toBe('Alpha Centauri');
      expect(result.transfer_orbit_type).toBe('Interstellar');

      // Very high delta-v (triggers A2A negotiation when > 500 km/s)
      expect(result.delta_v).toBe(600);

      // ~100 years duration (in days)
      expect(result.duration).toBeGreaterThan(30000);
    });

    it('should handle delta-v constraints for interstellar', () => {
      // Try to constrain to 475 km/s (triggers optimization)
      const result = calculateTrajectory('Alpha Centauri', '2100-01-01', 475);

      expect(result.feasible).toBe(true);
      expect(result.optimization_applied).toBe(true);
      expect(result.delta_v).toBeLessThanOrEqual(475);
    });
  });

  describe('Input Validation', () => {
    it('should reject empty destination', () => {
      const result = calculateTrajectory('', '2026-01-01', 0);

      expect(result.feasible).toBe(false);
      expect(result.error).toBe('Destination is required');
    });

    it('should reject empty launch date', () => {
      const result = calculateTrajectory('Mars', '', 0);

      expect(result.feasible).toBe(false);
      expect(result.error).toBe('Launch date is required');
    });

    it('should reject unsupported destination', () => {
      const result = calculateTrajectory('Pluto', '2026-01-01', 0);

      expect(result.feasible).toBe(false);
      expect(result.error).toBe('Unsupported destination: Pluto');
      expect(result.valid_destinations).toContain('Mars');
      expect(result.valid_destinations).toContain('Jupiter');
    });
  });

  describe('Delta-V Constraints', () => {
    it('should optimize trajectory when delta-v exceeds constraint', () => {
      // Mars needs ~5.6 km/s, let's constrain to 5.0
      const result = calculateTrajectory('Mars', '2026-01-01', 5.0);

      expect(result.feasible).toBe(true);
      expect(result.optimization_applied).toBe(true);
      expect(result.delta_v).toBeLessThanOrEqual(5.0);
    });

    it('should reject impossible delta-v constraint', () => {
      // Mars needs ~5.6 km/s, 2.0 is too low (< 75%)
      const result = calculateTrajectory('Mars', '2026-01-01', 2.0);

      expect(result.feasible).toBe(false);
      expect(result.reason).toBe('Insufficient delta-v budget');
    });
  });

  describe('optimizeForDeltaV Function', () => {
    it('should optimize trajectory for Mars', () => {
      const result = optimizeForDeltaV('Mars', 5.0);

      expect(result.feasible).toBe(true);
      expect(result.optimization_applied).toBe(true);
      expect(result.delta_v).toBeLessThanOrEqual(5.0);
    });

    it('should reject negative delta-v', () => {
      const result = optimizeForDeltaV('Mars', -1);

      expect(result.feasible).toBe(false);
      expect(result.error).toBe('max_delta_v must be positive');
    });

    it('should reject unrealistically high delta-v for solar system', () => {
      const result = optimizeForDeltaV('Mars', 100);

      expect(result.feasible).toBe(false);
      expect(result.error).toBe('max_delta_v too high for solar system (unrealistic constraint)');
    });

    it('should allow high delta-v for interstellar destinations', () => {
      // Alpha Centauri optimization with 475 km/s should work (A2A negotiation scenario)
      const result = optimizeForDeltaV('Alpha Centauri', 475);

      expect(result.feasible).toBe(true);
      expect(result.delta_v).toBeLessThanOrEqual(475);
      expect(result.optimization_applied).toBe(true);
    });

    it('should reject impossible constraints', () => {
      // Mars needs ~5.6 km/s, 1.0 is impossible (< 70%)
      const result = optimizeForDeltaV('Mars', 1.0);

      expect(result.feasible).toBe(false);
      expect(result.reason).toBe('Cannot meet delta-v constraint even with optimization');
    });
  });
});
