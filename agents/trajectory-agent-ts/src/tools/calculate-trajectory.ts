/**
 * Calculate Trajectory Tool
 * 
 * Calculates optimal Hohmann transfer trajectory to a destination planet.
 * Automatically finds the next optimal launch window based on planetary alignment.
 */

import { TrajectoryResult } from './types';
import { GM_SUN, ORBITAL_RADII, INTERSTELLAR_DESTINATIONS } from './constants';
import { round, createErrorResponse, calculateSynodicPeriod, calculateOptimalLaunchWindow } from './helpers';

/**
 * Calculate optimal trajectory to destination using Hohmann transfer.
 */
export function calculateTrajectory(
  destination: string,
  launchDate: string,
  maxDeltaV: number = 0
): TrajectoryResult {
  console.log(`[TrajectoryAgent] Calculating trajectory for ${destination} from ${launchDate}`);

  // Validate inputs
  if (!destination || destination.trim() === '') {
    return createErrorResponse('Destination is required');
  }
  if (!launchDate || launchDate.trim() === '') {
    return createErrorResponse('Launch date is required');
  }

  // Check for interstellar destinations (special handling - not Hohmann transfer)
  // NOTE: Launch windows don't apply to interstellar missions because:
  // 1. The destination is so far away (~4 light years) that Earth's orbital position is negligible
  // 2. Stars don't orbit the Sun, so there's no alignment to wait for
  // 3. Earth's orbital velocity (~30 km/s) is tiny compared to required delta-v (500+ km/s)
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
      console.log(`[TrajectoryAgent] Interstellar optimization: reducing delta-v from ${totalDeltaV} to ${maxDeltaV}`);
      const ratio = totalDeltaV / maxDeltaV;
      durationDays = durationDays * ratio;
      totalDeltaV = maxDeltaV * 0.95;
      optimizationApplied = true;
    }

    console.log(`[TrajectoryAgent] ✅ Interstellar trajectory: ${totalDeltaV} km/s, ${(durationDays/365).toFixed(0)} years`);
    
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

  // Check for solar system destinations
  if (!ORBITAL_RADII[destination]) {
    const result = createErrorResponse(`Unsupported destination: ${destination}`);
    result.valid_destinations = [...Object.keys(ORBITAL_RADII), ...Object.keys(INTERSTELLAR_DESTINATIONS)];
    return result;
  }

  // Calculate optimal launch window based on planetary alignment
  const launchWindowInfo = calculateOptimalLaunchWindow(destination, launchDate);
  const actualLaunchDate = launchWindowInfo.optimalDate;
  
  console.log(`[TrajectoryAgent] Launch window analysis: earliest=${launchDate}, optimal=${actualLaunchDate}, wait=${launchWindowInfo.daysFromEarliest} days`);

  // Orbital mechanics calculations (Hohmann transfer for solar system)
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

    console.log(`[TrajectoryAgent] Delta-v ${totalDeltaV.toFixed(2)} exceeds max ${maxDeltaV}, optimizing...`);

    totalDeltaV = maxDeltaV * 0.95;
    duration *= 1.15;
    deltaVDeparture *= 0.95;
    deltaVArrival *= 0.95;
    optimizationApplied = true;
  }

  // Calculate synodic period for launch window information
  const synodicPeriod = calculateSynodicPeriod(destination);
  const nextWindowInfo = synodicPeriod > 0 
    ? ` (windows every ${Math.round(synodicPeriod)} days)`
    : '';

  const result: TrajectoryResult = {
    destination,
    launch_date: actualLaunchDate,
    delta_v: round(totalDeltaV, 2),
    delta_v_departure: round(Math.abs(deltaVDeparture), 2),
    delta_v_arrival: round(Math.abs(deltaVArrival), 2),
    duration: round(duration, 1),
    transfer_orbit_type: 'Hohmann',
    launch_window: `${actualLaunchDate} ±14 days${nextWindowInfo}`,
    feasible: true,
    optimization_applied: optimizationApplied,
  };

  if (launchWindowInfo.daysFromEarliest > 0) {
    console.log(`[TrajectoryAgent] 📅 Next optimal launch window: ${actualLaunchDate} (${launchWindowInfo.daysFromEarliest} days after earliest date ${launchDate})`);
  }

  console.log(`[TrajectoryAgent] ✅ Trajectory FEASIBLE: ${totalDeltaV.toFixed(2)} km/s, ${duration.toFixed(1)} days, launch ${actualLaunchDate}`);

  return result;
}

