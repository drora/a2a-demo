/**
 * Get Trajectory Visualization Tool
 * 
 * Generates an SVG visualization of a Hohmann transfer trajectory
 * and saves it to a local file for easy viewing.
 */

import * as fs from 'fs';
import * as path from 'path';
import { generateTrajectorySvg, TrajectorySvgParams } from './trajectory-svg';
import { calculateTrajectory } from './calculate-trajectory';
import { optimizeForDeltaV } from './optimize-delta-v';

export interface VisualizationResult {
  destination: string;
  file_path: string;
  file_url: string;
  message: string;
}

// Output directory for generated SVG files (relative to project root)
const OUTPUT_DIR = path.resolve(__dirname, '../../../../output');

/**
 * Get a visualization of the trajectory to a destination.
 * Saves the SVG to a local file and returns the file path.
 * 
 * When optimized=true, generates a gravity-assist trajectory diagram showing:
 * - Ghost of original Hohmann transfer (faded red)
 * - Venus flyby slingshot loop
 * - Before/after delta-v comparison
 */
export function getTrajectoryVisualization(
  destination: string,
  earliestLaunchDate?: string,
  optimized?: boolean
): VisualizationResult {
  console.log(`[TrajectoryAgent] Generating ${optimized ? 'OPTIMIZED ' : ''}visualization for ${destination}`);
  
  // Calculate the standard (unconstrained) trajectory
  const launchDate = earliestLaunchDate || new Date().toISOString().split('T')[0];
  const trajectory = calculateTrajectory(destination, launchDate, 0);
  
  if (!trajectory.feasible || trajectory.error) {
    return {
      destination,
      file_path: '',
      file_url: '',
      message: `Cannot generate visualization: ${trajectory.error || trajectory.reason || 'trajectory not feasible'}`,
    };
  }
  
  // Build SVG parameters
  let svgParams: TrajectorySvgParams = {
    destination,
    deltaV: trajectory.delta_v,
    duration: trajectory.duration,
    launchDate: trajectory.launch_date || launchDate,
  };
  
  // For optimized visualization: calculate both original and optimized trajectories
  if (optimized) {
    const originalDeltaV = trajectory.delta_v;
    const originalDuration = trajectory.duration;
    
    // Calculate optimized trajectory (target 75% of original delta-v)
    const maxDv = originalDeltaV * 0.75;
    const optimizedTraj = optimizeForDeltaV(destination, maxDv);
    
    if (optimizedTraj.feasible && optimizedTraj.optimization_applied) {
      console.log(`[TrajectoryAgent] Optimized viz: Δv ${originalDeltaV} → ${optimizedTraj.delta_v} km/s`);
      svgParams = {
        ...svgParams,
        deltaV: optimizedTraj.delta_v,
        duration: optimizedTraj.duration,
        optimized: true,
        originalDeltaV,
        originalDuration,
      };
    } else {
      console.log(`[TrajectoryAgent] Optimization not applicable, showing standard trajectory`);
    }
  }
  
  // Generate the SVG
  const svg = generateTrajectorySvg(svgParams);
  
  // Ensure output directory exists
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }
  
  // Save to file with timestamp to avoid overwrites
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const suffix = optimized ? '-optimized' : '';
  const filename = `trajectory-${destination.toLowerCase()}${suffix}-${timestamp}.svg`;
  const filePath = path.join(OUTPUT_DIR, filename);
  
  fs.writeFileSync(filePath, svg, 'utf8');
  
  // Create file:// URL for easy opening
  const fileUrl = `file://${filePath}`;
  
  console.log(`[TrajectoryAgent] ✅ Visualization saved to ${filePath}`);
  
  return {
    destination,
    file_path: filePath,
    file_url: fileUrl,
    message: `${optimized ? 'Optimized gravity-assist' : 'Hohmann transfer'} trajectory visualization for ${destination} saved! Open this file in your browser: ${filePath}`,
  };
}

