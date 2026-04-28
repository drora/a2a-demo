/**
 * Calculate Resources Tool
 * 
 * Calculates mission resource requirements including fuel, life support mass, and total mass.
 * Can negotiate with Trajectory Agent via A2A if constraints are violated.
 */

import fetch from 'node-fetch';
import { TrajectoryData, ResourceManifest, NegotiationDetails } from './types';
import {
  FUEL_EFFICIENCY,
  LIFE_SUPPORT_PER_DAY,
  MAX_FUEL_CAPACITY,
  MIN_PAYLOAD,
  MAX_PAYLOAD,
  MIN_CREW,
  MAX_CREW,
} from './constants';

function validateInputs(trajectory: any, crew_size: number, payload: number): string | null {
  if (!trajectory) return "Trajectory is required";
  if (typeof trajectory.delta_v !== 'number' || trajectory.delta_v <= 0) {
    return "Trajectory must have valid delta_v (positive number)";
  }
  if (typeof trajectory.duration !== 'number' || trajectory.duration <= 0) {
    return "Trajectory must have valid duration (positive number)";
  }
  if (!trajectory.destination) return "Trajectory must have destination";
  if (crew_size < MIN_CREW || crew_size > MAX_CREW) {
    return `Crew size must be between ${MIN_CREW} and ${MAX_CREW}`;
  }
  if (payload < MIN_PAYLOAD || payload > MAX_PAYLOAD) {
    return `Payload must be between ${MIN_PAYLOAD}kg and ${MAX_PAYLOAD}kg`;
  }
  return null;
}

/**
 * Calculate resources for a mission
 */
export async function calculateResources(
  trajectory: TrajectoryData,
  crew_size: number,
  payload: number,
  negotiation_attempted: boolean = false,
  skipNegotiation: boolean = false
): Promise<ResourceManifest> {
  console.log(`[ResourceAgent] Calculating resources (delta_v: ${trajectory.delta_v}, duration: ${trajectory.duration}${skipNegotiation ? ', CHECK_ONLY' : ''})`);
  
  const validationError = validateInputs(trajectory, crew_size, payload);
  if (validationError) {
    return { feasible: false, fuel_required: 0, life_support_mass: 0, total_mass: 0,
             crew_size, payload, constraints_met: false, error: validationError };
  }
  
  const fuelRequired = trajectory.delta_v * FUEL_EFFICIENCY;
  const lifeSupportMass = crew_size * trajectory.duration * LIFE_SUPPORT_PER_DAY;
  const totalMass = fuelRequired + lifeSupportMass + payload;
  
  let feasible = true;
  let constraintsMet = true;
  let optimizedTrajectory: TrajectoryData | undefined;
  
  if (fuelRequired > MAX_FUEL_CAPACITY) {
    feasible = false;
    constraintsMet = false;
    console.warn(`[ResourceAgent] Fuel (${Math.round(fuelRequired)}kg) exceeds capacity (${MAX_FUEL_CAPACITY}kg)`);
    
    // CHECK_ONLY mode: return infeasibility assessment without A2A negotiation
    if (skipNegotiation) {
      const maxDeltaV = Math.round((MAX_FUEL_CAPACITY / FUEL_EFFICIENCY) * 0.95 * 100) / 100;
      console.log(`[ResourceAgent] CHECK_ONLY: returning infeasible (max Δv for feasibility: ${maxDeltaV} km/s)`);
      return {
        feasible: false,
        fuel_required: Math.round(fuelRequired),
        life_support_mass: Math.round(lifeSupportMass),
        total_mass: Math.round(totalMass),
        crew_size,
        payload,
        constraints_met: false,
        negotiation_needed: true,
        max_delta_v_for_feasibility: maxDeltaV,
      };
    }
    
    if (!negotiation_attempted) {
      console.log(`[A2A] Negotiating with Trajectory Agent via JSON-RPC A2A protocol...`);
      try {
        // TRUE A2A: Call Trajectory Agent using JSON-RPC format
        const maxDeltaV = (MAX_FUEL_CAPACITY / FUEL_EFFICIENCY * 0.95).toFixed(2);
        const requestId = `negotiation-${Date.now()}`;
        const a2aRequest = {
          jsonrpc: "2.0",
          id: requestId,
          method: "message/send",
          params: {
            message: {
              kind: "message",
              contextId: `negotiation-ctx-${Date.now()}`,
              messageId: requestId,
              role: "user",
              parts: [
                { 
                  kind: "text", 
                  text: `Please optimize the trajectory to ${trajectory.destination} with a maximum delta-v constraint of ${maxDeltaV} km/s. I need to reduce fuel requirements.`
                }
              ]
            }
          }
        };
        
        console.log(`[A2A] Sending JSON-RPC to Trajectory Agent: "${a2aRequest.params.message.parts[0].text}"`);
        
        const response = await fetch('http://localhost:8001', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(a2aRequest)
        });
        
        const a2aResponse = await response.json() as any;
        console.log(`[A2A] Trajectory Agent response:`, JSON.stringify(a2aResponse).substring(0, 500));
        
        // Parse the JSON-RPC response - try multiple strategies
        if (a2aResponse?.result?.parts) {
          for (const part of a2aResponse.result.parts) {
            if (optimizedTrajectory) break;

            // Strategy 1: Structured data part
            if (part.kind === 'data' && part.data) {
              if (part.data.delta_v !== undefined) {
                optimizedTrajectory = part.data as TrajectoryData;
                console.log(`[A2A] Parsed from data part`);
              }
            }

            if (part.kind === 'text' && part.text) {
              const text = part.text;

              // Strategy 2: JSON inside markdown code fence ```json { ... } ```
              const codeBlockMatch = text.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
              if (codeBlockMatch) {
                try {
                  const parsed = JSON.parse(codeBlockMatch[1]);
                  if (parsed.delta_v !== undefined) {
                    optimizedTrajectory = parsed as TrajectoryData;
                    console.log(`[A2A] Parsed from code block`);
                  } else if (parsed.calculateTrajectory_response?.delta_v !== undefined) {
                    optimizedTrajectory = parsed.calculateTrajectory_response as TrajectoryData;
                    console.log(`[A2A] Parsed from nested code block`);
                  }
                } catch (e) { /* not valid JSON in code block */ }
              }

              // Strategy 3: Raw JSON object with delta_v
              if (!optimizedTrajectory) {
                // Match a flat JSON object containing delta_v (no nested braces)
                const jsonMatch = text.match(/\{[^{}]*"delta_v"\s*:\s*[\d.]+[^{}]*\}/);
                if (jsonMatch) {
                  try {
                    optimizedTrajectory = JSON.parse(jsonMatch[0]) as TrajectoryData;
                    console.log(`[A2A] Parsed from inline JSON`);
                  } catch (e) { /* not valid JSON */ }
                }
              }

              // Strategy 4: Extract key values from prose text
              if (!optimizedTrajectory) {
                const deltaVMatch = text.match(/(?:delta[_\s-]?v|Δv)[^:]*?:\s*([\d.]+)/i) 
                                 || text.match(/(?:delta[_\s-]?v|Δv)\s+(?:of\s+|is\s+|=\s*)?([\d.]+)/i);
                const durationMatch = text.match(/duration[^:]*?:\s*([\d.]+)/i)
                                   || text.match(/duration\s+(?:of\s+|is\s+)?([\d.]+)/i);
                const feasibleMatch = text.match(/feasib\w*[:\s]*(true|false|yes|no)/i);
                
                if (deltaVMatch) {
                  optimizedTrajectory = {
                    destination: trajectory.destination,
                    delta_v: parseFloat(deltaVMatch[1]),
                    duration: durationMatch ? parseFloat(durationMatch[1]) : trajectory.duration * 1.15,
                    feasible: feasibleMatch ? /true|yes/i.test(feasibleMatch[1]) : true,
                  };
                  console.log(`[A2A] Parsed from prose: delta_v=${optimizedTrajectory.delta_v}`);
                }
              }
            }
          }
        }
        
        if (optimizedTrajectory && optimizedTrajectory.delta_v) {
          // Recalculate with optimized trajectory
          const optFuel = optimizedTrajectory.delta_v * FUEL_EFFICIENCY;
          const optDuration = optimizedTrajectory.duration || trajectory.duration * 1.15;
          const optLifeSupport = crew_size * optDuration * LIFE_SUPPORT_PER_DAY;
          const optTotalMass = optFuel + optLifeSupport + payload;
          const optFeasible = optFuel <= MAX_FUEL_CAPACITY;

          const negotiation: NegotiationDetails = {
            reason: `Fuel requirement ${Math.round(fuelRequired)}kg exceeds capacity ${MAX_FUEL_CAPACITY}kg`,
            original_delta_v: trajectory.delta_v,
            optimized_delta_v: optimizedTrajectory.delta_v,
            original_fuel: Math.round(fuelRequired),
            optimized_fuel: Math.round(optFuel),
            fuel_capacity: MAX_FUEL_CAPACITY,
            original_duration: trajectory.duration,
            optimized_duration: Math.round(optDuration * 10) / 10,
            summary: `Δv reduced from ${trajectory.delta_v} to ${optimizedTrajectory.delta_v} km/s via A2A negotiation. ` +
                     `Fuel reduced from ${Math.round(fuelRequired)}kg to ${Math.round(optFuel)}kg (capacity: ${MAX_FUEL_CAPACITY}kg). ` +
                     `Duration increased from ${trajectory.duration} to ${Math.round(optDuration * 10) / 10} days. ` +
                     (optFeasible ? `Mission is now FEASIBLE.` : `Still exceeds fuel capacity.`),
          };

          console.log(`[A2A] ✅ Negotiation complete:`);
          console.log(`[A2A]    Δv: ${trajectory.delta_v} → ${optimizedTrajectory.delta_v} km/s`);
          console.log(`[A2A]    Fuel: ${Math.round(fuelRequired)}kg → ${Math.round(optFuel)}kg (capacity: ${MAX_FUEL_CAPACITY}kg)`);
          console.log(`[A2A]    Duration: ${trajectory.duration} → ${Math.round(optDuration * 10) / 10} days`);
          console.log(`[A2A]    Feasible: ${optFeasible}`);

          return {
            feasible: optFeasible,
            fuel_required: Math.round(optFuel),
            life_support_mass: Math.round(optLifeSupport),
            total_mass: Math.round(optTotalMass),
            crew_size,
            payload,
            constraints_met: optFeasible,
            negotiation_performed: true,
            negotiation,
            optimized_trajectory: optimizedTrajectory,
          };
        } else {
          console.warn(`[A2A] Could not parse optimized trajectory from response`);
          return { feasible: false, fuel_required: Math.round(fuelRequired), life_support_mass: Math.round(lifeSupportMass),
                   total_mass: Math.round(totalMass), crew_size, payload, constraints_met: false,
                   error: `A2A negotiation: Could not parse trajectory response` };
        }
      } catch (error) {
        console.error('[A2A] ❌ Negotiation failed:', error);
        return { feasible: false, fuel_required: fuelRequired, life_support_mass: lifeSupportMass,
                 total_mass: totalMass, crew_size, payload, constraints_met: false,
                 error: `Negotiation failed: ${error instanceof Error ? error.message : String(error)}` };
      }
    }
  }
  
  console.log(`[ResourceAgent] ✅ ${feasible ? 'FEASIBLE' : 'NOT FEASIBLE'}, fuel: ${fuelRequired}kg`);
  return { feasible, fuel_required: Math.round(fuelRequired), life_support_mass: Math.round(lifeSupportMass),
           total_mass: Math.round(totalMass), crew_size, payload, constraints_met: constraintsMet,
           negotiation_performed: negotiation_attempted, optimized_trajectory: optimizedTrajectory };
}

