/**
 * Optimize Delta-V Tool
 * 
 * Optimizes a trajectory to meet a specific delta-v constraint.
 * Use when fuel is limited.
 */

import { TrajectoryResult } from './types';
import { INTERSTELLAR_DESTINATIONS } from './constants';
import { createErrorResponse, calculateOptimalLaunchWindow } from './helpers';
import { calculateTrajectory } from './calculate-trajectory';

/**
 * Optimize trajectory to meet delta-v constraint.
 */
export function optimizeForDeltaV(destination: string, maxDeltaV: number): TrajectoryResult {
  console.log(
    `[TrajectoryAgent] Optimizing trajectory for ${destination} to meet max_delta_v: ${maxDeltaV.toFixed(2)}`
  );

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

  // Use today's date to find the next optimal launch window
  const today = new Date().toISOString().split('T')[0];
  const launchWindowInfo = calculateOptimalLaunchWindow(destination, today);
  const optimalLaunchDate = launchWindowInfo.optimalDate;

  // Calculate baseline trajectory with optimal launch date
  const baseline = calculateTrajectory(destination, optimalLaunchDate, 0);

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

  // Use calculateTrajectory with constraints and optimal launch date
  const result = calculateTrajectory(destination, optimalLaunchDate, maxDeltaV);

  // Ensure optimization_applied is set correctly
  if (result.feasible && result.delta_v <= maxDeltaV) {
    result.optimization_applied = true;
  }

  return result;
}

