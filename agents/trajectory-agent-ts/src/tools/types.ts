/**
 * Shared types for trajectory calculations
 */

export interface TrajectoryResult {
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

