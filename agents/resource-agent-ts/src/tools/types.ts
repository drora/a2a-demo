/**
 * Shared types for resource calculations
 */

export interface TrajectoryData {
  destination: string;
  launch_date?: string;
  delta_v: number;
  duration: number;
  feasible?: boolean;
}

export interface NegotiationDetails {
  /** Why negotiation was triggered */
  reason: string;
  /** Original delta-v before optimization */
  original_delta_v: number;
  /** Optimized delta-v after A2A negotiation */
  optimized_delta_v: number;
  /** Original fuel requirement (kg) */
  original_fuel: number;
  /** Optimized fuel requirement (kg) */
  optimized_fuel: number;
  /** Fuel capacity limit that triggered negotiation (kg) */
  fuel_capacity: number;
  /** Change in mission duration (days) */
  original_duration: number;
  optimized_duration: number;
  /** Human-readable summary of the negotiation */
  summary: string;
}

export interface ResourceManifest {
  feasible: boolean;
  fuel_required: number;
  life_support_mass: number;
  total_mass: number;
  crew_size: number;
  payload: number;
  constraints_met: boolean;
  /** Whether A2A negotiation was needed (fuel > capacity) */
  negotiation_needed?: boolean;
  /** Max delta-v that would fit within fuel capacity (only when negotiation_needed) */
  max_delta_v_for_feasibility?: number;
  negotiation_performed?: boolean;
  negotiation?: NegotiationDetails;
  optimized_trajectory?: TrajectoryData;
  error?: string;
}

