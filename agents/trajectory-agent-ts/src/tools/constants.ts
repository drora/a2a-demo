/**
 * Orbital mechanics constants for trajectory calculations
 */

// Gravitational parameter of the Sun (km³/s²)
export const GM_SUN = 1.32712440018e11;

// Orbital radii (km from Sun) - for Hohmann transfer calculations
export const ORBITAL_RADII: Record<string, number> = {
  Mercury: 57.9e6,
  Venus: 108.2e6,
  Earth: 149.6e6,
  Moon: 149.6e6 + 0.384e6,
  Mars: 227.9e6,
  Jupiter: 778.5e6,
  Saturn: 1434.0e6,
};

// Orbital periods in Earth days - for launch window calculations
export const ORBITAL_PERIODS: Record<string, number> = {
  Mercury: 87.97,
  Venus: 224.7,
  Earth: 365.25,
  Moon: 365.25, // Same as Earth (Moon orbits Earth)
  Mars: 686.98,
  Jupiter: 4332.59,
  Saturn: 10759.22,
};

// Known optimal launch windows (approximate conjunction dates for Mars)
// Mars launch windows occur roughly every 26 months (synodic period)
export const MARS_LAUNCH_WINDOWS = [
  '2024-10-15', // October 2024
  '2026-12-20', // December 2026
  '2029-02-25', // February 2029
  '2031-04-30', // April 2031
  '2033-07-05', // July 2033
];

// Interstellar destinations - special handling (not Hohmann transfer)
// Delta-v in km/s for "slow" interstellar missions
export const INTERSTELLAR_DESTINATIONS: Record<string, { delta_v: number; duration_years: number }> = {
  'Alpha Centauri': { delta_v: 600, duration_years: 100 },  // 4.37 light years
  'Proxima Centauri': { delta_v: 550, duration_years: 90 }, // 4.24 light years  
};

