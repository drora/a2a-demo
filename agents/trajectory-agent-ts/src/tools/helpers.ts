/**
 * Helper functions for trajectory calculations
 */

import { TrajectoryResult } from './types';
import { ORBITAL_PERIODS, MARS_LAUNCH_WINDOWS } from './constants';

export function round(value: number, places: number): number {
  const scale = Math.pow(10, places);
  return Math.round(value * scale) / scale;
}

export function createErrorResponse(message: string): TrajectoryResult {
  return {
    destination: '',
    delta_v: 0,
    duration: 0,
    feasible: false,
    error: message,
  };
}

/**
 * Calculate the synodic period between Earth and a target planet.
 * The synodic period is the time between successive conjunctions (optimal launch windows).
 */
export function calculateSynodicPeriod(destination: string): number {
  const earthPeriod = ORBITAL_PERIODS['Earth'];
  const targetPeriod = ORBITAL_PERIODS[destination];
  
  if (!targetPeriod || destination === 'Moon') {
    return 0; // Moon doesn't have a synodic period for launches
  }
  
  // Synodic period formula: 1/S = |1/P_earth - 1/P_target|
  const synodicPeriod = 1 / Math.abs(1/earthPeriod - 1/targetPeriod);
  return synodicPeriod;
}

/**
 * Calculate the next optimal launch window for a destination ON OR AFTER the minimum date.
 */
export function calculateOptimalLaunchWindow(
  destination: string,
  earliestDate: string
): { optimalDate: string; daysFromEarliest: number; isOptimal: boolean } {
  const earliest = new Date(earliestDate);
  
  // For Moon, any date works - Moon orbits Earth so there's no heliocentric alignment needed
  if (destination === 'Moon') {
    return { optimalDate: earliestDate, daysFromEarliest: 0, isOptimal: true };
  }
  
  // For Mars, use known launch windows (most accurate)
  if (destination === 'Mars') {
    for (const window of MARS_LAUNCH_WINDOWS) {
      const windowDate = new Date(window);
      if (windowDate >= earliest) {
        const daysFromEarliest = Math.round((windowDate.getTime() - earliest.getTime()) / (1000 * 60 * 60 * 24));
        return { optimalDate: window, daysFromEarliest, isOptimal: true };
      }
    }
    // If no future window found, calculate based on synodic period
    const lastKnownWindow = new Date(MARS_LAUNCH_WINDOWS[MARS_LAUNCH_WINDOWS.length - 1]);
    const synodicMs = calculateSynodicPeriod('Mars') * 24 * 60 * 60 * 1000;
    let nextWindow = new Date(lastKnownWindow.getTime() + synodicMs);
    while (nextWindow < earliest) {
      nextWindow = new Date(nextWindow.getTime() + synodicMs);
    }
    const optimalDate = nextWindow.toISOString().split('T')[0];
    const daysFromEarliest = Math.round((nextWindow.getTime() - earliest.getTime()) / (1000 * 60 * 60 * 24));
    return { optimalDate, daysFromEarliest, isOptimal: true };
  }
  
  // For other planets, calculate based on synodic period
  const synodicPeriod = calculateSynodicPeriod(destination);
  if (synodicPeriod === 0) {
    return { optimalDate: earliestDate, daysFromEarliest: 0, isOptimal: true };
  }
  
  // Reference launch windows (approximate conjunction/opposition dates)
  const referenceWindows: Record<string, string> = {
    Mercury: '2024-11-16',
    Venus: '2025-01-11',
    Jupiter: '2024-12-07',
    Saturn: '2025-09-21',
  };
  
  const reference = new Date(referenceWindows[destination] || '2025-01-01');
  const synodicMs = synodicPeriod * 24 * 60 * 60 * 1000;
  
  let nextWindow = new Date(reference);
  while (nextWindow < earliest) {
    nextWindow = new Date(nextWindow.getTime() + synodicMs);
  }
  
  if (nextWindow > earliest) {
    let prevWindow = new Date(nextWindow.getTime() - synodicMs);
    while (prevWindow >= earliest) {
      nextWindow = prevWindow;
      prevWindow = new Date(prevWindow.getTime() - synodicMs);
    }
  }
  
  const optimalDate = nextWindow.toISOString().split('T')[0];
  const daysFromEarliest = Math.round((nextWindow.getTime() - earliest.getTime()) / (1000 * 60 * 60 * 24));
  
  return { optimalDate, daysFromEarliest, isOptimal: true };
}

