/**
 * SVG Trajectory Diagram Generator
 * 
 * Generates beautiful visualizations of space mission trajectories:
 * 
 * STANDARD (Hohmann Transfer):
 * - Earth's orbit and launch position
 * - Destination orbit with position at LAUNCH and ARRIVAL
 * - The transfer ellipse (spacecraft path)
 * - Planet movement during transit
 * 
 * OPTIMIZED (Gravity-Assist Transfer):
 * - All standard elements PLUS:
 * - Ghost of original Hohmann (faded red - "too expensive")
 * - Gravity assist body orbit and position (e.g., Venus)
 * - Multi-segment gravity assist path with visible flyby loop
 * - Before/after delta-v comparison in info panel
 */

// Orbital radii (km from Sun) - needed for scaling
const ORBITAL_RADII: Record<string, number> = {
  Mercury: 57.9e6,
  Venus: 108.2e6,
  Earth: 149.6e6,
  Moon: 149.6e6 + 0.384e6,
  Mars: 227.9e6,
  Jupiter: 778.5e6,
  Saturn: 1434.0e6,
};

// Orbital periods in Earth days - for calculating planet movement
const ORBITAL_PERIODS: Record<string, number> = {
  Mercury: 87.97,
  Venus: 224.7,
  Earth: 365.25,
  Moon: 365.25,
  Mars: 686.98,
  Jupiter: 4332.59,
  Saturn: 10759.22,
};

// Planet colors for visualization
const PLANET_COLORS: Record<string, string> = {
  Mercury: '#b5b5b5',
  Venus: '#e6c229',
  Earth: '#4a90d9',
  Moon: '#c4c4c4',
  Mars: '#e07a3d',
  Jupiter: '#d4a574',
  Saturn: '#f4d59e',
};

// Gravity assist body for each destination
const GRAVITY_ASSIST_BODY: Record<string, string> = {
  Mars: 'Venus',
  Jupiter: 'Venus',
  Saturn: 'Venus',
  Mercury: 'Venus',
};

export interface TrajectorySvgParams {
  destination: string;
  deltaV: number;
  duration: number;
  launchDate: string;
  optimized?: boolean;
  originalDeltaV?: number;
  originalDuration?: number;
}

/**
 * Generate an SVG diagram showing the trajectory.
 * 
 * Standard mode: Hohmann transfer ellipse
 * Optimized mode: Gravity-assist trajectory with flyby loop + ghost of original Hohmann
 */
export function generateTrajectorySvg(params: TrajectorySvgParams): string {
  const { destination, deltaV, duration, launchDate, optimized, originalDeltaV, originalDuration } = params;
  
  const earthRadius = ORBITAL_RADII['Earth'];
  const destRadius = ORBITAL_RADII[destination] || earthRadius;
  const destPeriod = ORBITAL_PERIODS[destination] || 365.25;
  
  // SVG dimensions
  const width = 600;
  const height = 600;
  const centerX = width / 2;
  const centerY = height / 2;
  const padding = 60;
  
  // Use logarithmic scaling for outer planets to keep diagram readable
  const maxRadius = Math.max(earthRadius, destRadius);
  const useLogScale = maxRadius > 400e6; // Jupiter and beyond
  
  const scaleRadius = (r: number): number => {
    if (useLogScale) {
      const logMin = Math.log10(50e6);
      const logMax = Math.log10(maxRadius * 1.2);
      const logR = Math.log10(Math.max(r, 50e6));
      return ((logR - logMin) / (logMax - logMin)) * (width / 2 - padding);
    } else {
      return (r / (maxRadius * 1.2)) * (width / 2 - padding);
    }
  };
  
  const earthOrbitR = scaleRadius(earthRadius);
  const destOrbitR = scaleRadius(destRadius);
  const destColor = PLANET_COLORS[destination] || '#888888';
  
  // Hohmann transfer ellipse parameters (used for standard AND ghost)
  const transferA = (earthOrbitR + destOrbitR) / 2;
  const transferC = Math.abs(destOrbitR - earthOrbitR) / 2;
  const transferB = Math.sqrt(transferA * transferA - transferC * transferC);
  
  // Position Earth at launch (left side) and destination at arrival
  const isOuterPlanet = destRadius > earthRadius;
  const earthAngle = Math.PI;
  const destArrivalAngle = isOuterPlanet ? 0 : Math.PI;
  
  // Calculate where the target planet is at LAUNCH time
  const angularTravel = (duration / destPeriod) * 2 * Math.PI;
  const destLaunchAngle = isOuterPlanet 
    ? destArrivalAngle + angularTravel
    : destArrivalAngle - angularTravel;
  
  // Calculate positions
  const earthX = centerX + earthOrbitR * Math.cos(earthAngle);
  const earthY = centerY + earthOrbitR * Math.sin(earthAngle);
  const destArrivalX = centerX + destOrbitR * Math.cos(destArrivalAngle);
  const destArrivalY = centerY + destOrbitR * Math.sin(destArrivalAngle);
  const destLaunchX = centerX + destOrbitR * Math.cos(destLaunchAngle);
  const destLaunchY = centerY + destOrbitR * Math.sin(destLaunchAngle);
  
  // Transfer ellipse center (offset from Sun)
  const ellipseCenterX = isOuterPlanet ? centerX + transferC : centerX - transferC;
  
  // Create arc path for planet's movement during transit
  const createArcPath = (startAngle: number, endAngle: number, radius: number): string => {
    const startX = centerX + radius * Math.cos(startAngle);
    const startY = centerY + radius * Math.sin(startAngle);
    const endX = centerX + radius * Math.cos(endAngle);
    const endY = centerY + radius * Math.sin(endAngle);
    const largeArcFlag = Math.abs(endAngle - startAngle) > Math.PI ? 1 : 0;
    const sweepFlag = isOuterPlanet ? 0 : 1;
    return `M ${startX.toFixed(1)} ${startY.toFixed(1)} A ${radius.toFixed(1)} ${radius.toFixed(1)} 0 ${largeArcFlag} ${sweepFlag} ${endX.toFixed(1)} ${endY.toFixed(1)}`;
  };
  
  const planetMovementArc = createArcPath(destLaunchAngle, destArrivalAngle, destOrbitR);
  
  // Generate random but consistent stars
  const generateStars = (): string => {
    const stars: string[] = [];
    let seed = destination.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const pseudoRandom = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    
    for (let i = 0; i < 50; i++) {
      const x = pseudoRandom() * width;
      const y = pseudoRandom() * height;
      const r = pseudoRandom() * 1.5 + 0.5;
      const opacity = pseudoRandom() * 0.5 + 0.3;
      stars.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="white" opacity="${opacity.toFixed(2)}"/>`);
    }
    return stars.join('\n  ');
  };

  // ================================================================
  // GRAVITY ASSIST ELEMENTS (only when optimized)
  // ================================================================
  const showGravityAssist = optimized && isOuterPlanet && GRAVITY_ASSIST_BODY[destination];
  
  let assistBody = '';
  let assistOrbitR = 0;
  let assistColor = '';
  let assistX = 0;
  let assistY = 0;
  let flybyR = 0;
  let approachX = 0, approachY = 0;
  let exitX = 0, exitY = 0;

  // Gravity assist path segments (built as SVG path strings)
  let gravityAssistOrbitSvg = '';
  let ghostHohmannSvg = '';
  let gravityAssistPathSvg = '';
  let assistBodyMarkerSvg = '';
  let assistDefsSvg = '';

  if (showGravityAssist) {
    assistBody = GRAVITY_ASSIST_BODY[destination];
    const assistRadius = ORBITAL_RADII[assistBody] || 108.2e6;
    assistOrbitR = scaleRadius(assistRadius);
    assistColor = PLANET_COLORS[assistBody] || '#e6c229';

    // Place assist body at bottom of its orbit (π/2 in SVG = straight down)
    const assistAngle = Math.PI / 2;
    assistX = centerX + assistOrbitR * Math.cos(assistAngle);
    assistY = centerY + assistOrbitR * Math.sin(assistAngle);

    // Flyby loop radius (visual size of the slingshot loop)
    flybyR = Math.max(18, Math.min(28, assistOrbitR * 0.25));

    // Compute approach/exit angles from ACTUAL planet positions
    // Approach: spacecraft arrives from Earth's direction
    const toEarthAngle = Math.atan2(earthY - assistY, earthX - assistX);
    // Exit: spacecraft departs toward destination
    const toDestAngle = Math.atan2(destArrivalY - assistY, destArrivalX - assistX);

    // Place approach/exit on flyby circle aligned with real directions
    approachX = assistX + flybyR * Math.cos(toEarthAngle);
    approachY = assistY + flybyR * Math.sin(toEarthAngle);
    exitX = assistX + flybyR * Math.cos(toDestAngle);
    exitY = assistY + flybyR * Math.sin(toDestAngle);

    // Additional SVG defs for gravity assist
    assistDefsSvg = `
    <!-- Arrow marker for gravity assist path -->
    <marker id="assistArrow" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
      <polygon points="0 0, 10 3.5, 0 7" fill="#00ddff"/>
    </marker>
    <!-- Glow filter for flyby point -->
    <filter id="flybyGlow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="4" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>`;

    // Ghost of original Hohmann transfer (faded red dashed - "direct route, too expensive")
    ghostHohmannSvg = `
  <!-- Ghost: Original Direct Hohmann Transfer (rejected - too expensive) -->
  <ellipse cx="${ellipseCenterX.toFixed(1)}" cy="${centerY}" 
           rx="${transferA.toFixed(1)}" ry="${transferB.toFixed(1)}"
           fill="none" stroke="#ff4444" stroke-width="1.5" 
           stroke-dasharray="8,6" opacity="0.3"
           transform="rotate(0, ${ellipseCenterX.toFixed(1)}, ${centerY})"/>
  <text x="${ellipseCenterX.toFixed(1)}" y="${(centerY - transferB - 8).toFixed(1)}" 
        text-anchor="middle" fill="#ff4444" font-size="9" 
        font-family="Arial, sans-serif" opacity="0.5">Direct: Δv ${(originalDeltaV || deltaV).toFixed(1)} km/s</text>`;

    // Gravity assist body orbit
    gravityAssistOrbitSvg = `
  <!-- ${assistBody} orbit -->
  <circle cx="${centerX}" cy="${centerY}" r="${assistOrbitR.toFixed(1)}" 
          fill="none" stroke="${assistColor}" stroke-width="1" stroke-dasharray="3,4" opacity="0.4"/>`;

    // Bezier control points: Earth → approach
    // CP1: extend from Earth in the direction of Venus
    const toVenusAngle = Math.atan2(assistY - earthY, assistX - earthX);
    const e2aCp1x = earthX + 35 * Math.cos(toVenusAngle);
    const e2aCp1y = earthY + 35 * Math.sin(toVenusAngle);
    // CP2: near approach, pulling from Earth's direction
    const e2aCp2x = approachX + 25 * Math.cos(toEarthAngle);
    const e2aCp2y = approachY + 25 * Math.sin(toEarthAngle);

    // Bezier control points: exit → destination
    // CP1: extend from exit in the exit direction (away from Venus)
    const e2dCp1x = exitX + 65 * Math.cos(toDestAngle);
    const e2dCp1y = exitY + 65 * Math.sin(toDestAngle);
    // CP2: near destination, approaching from exit side
    const e2dCp2x = destArrivalX - 45;
    const e2dCp2y = destArrivalY + 20;

    // Build the gravity assist path as three segments
    gravityAssistPathSvg = `
  <!-- GRAVITY ASSIST TRAJECTORY -->
  <!-- Leg 1: Earth → ${assistBody} approach (inward arc) -->
  <path d="M ${earthX.toFixed(1)} ${earthY.toFixed(1)} C ${e2aCp1x.toFixed(1)} ${e2aCp1y.toFixed(1)}, ${e2aCp2x.toFixed(1)} ${e2aCp2y.toFixed(1)}, ${approachX.toFixed(1)} ${approachY.toFixed(1)}"
        fill="none" stroke="#00ff88" stroke-width="2.5" opacity="0.9"/>
  
  <!-- Leg 2: Flyby slingshot around ${assistBody} — sweep=0 curves on the OUTSIDE (away from Sun) -->
  <path d="M ${approachX.toFixed(1)} ${approachY.toFixed(1)} A ${flybyR.toFixed(1)} ${flybyR.toFixed(1)} 0 1 0 ${exitX.toFixed(1)} ${exitY.toFixed(1)}"
        fill="none" stroke="#00ddff" stroke-width="3" filter="url(#flybyGlow)"/>
  
  <!-- Leg 3: ${assistBody} departure → ${destination} (outward arc) -->
  <path d="M ${exitX.toFixed(1)} ${exitY.toFixed(1)} C ${e2dCp1x.toFixed(1)} ${e2dCp1y.toFixed(1)}, ${e2dCp2x.toFixed(1)} ${e2dCp2y.toFixed(1)}, ${destArrivalX.toFixed(1)} ${destArrivalY.toFixed(1)}"
        fill="none" stroke="#00ff88" stroke-width="2.5" opacity="0.9" marker-end="url(#assistArrow)"/>
  
  <!-- Direction dots along path -->
  <circle cx="${((earthX + approachX) / 2).toFixed(1)}" cy="${((earthY + approachY) / 2 + 5).toFixed(1)}" r="3" fill="#00ff88" opacity="0.7"/>
  <circle cx="${((exitX + destArrivalX) * 0.4 + destArrivalX * 0.2).toFixed(1)}" cy="${((exitY + destArrivalY) / 2 - 10).toFixed(1)}" r="3" fill="#00ff88" opacity="0.7"/>`;

    // Gravity assist body marker
    assistBodyMarkerSvg = `
  <!-- ${assistBody} at flyby position -->
  <circle cx="${assistX.toFixed(1)}" cy="${assistY.toFixed(1)}" r="7" fill="${assistColor}" filter="url(#flybyGlow)"/>
  <circle cx="${assistX.toFixed(1)}" cy="${assistY.toFixed(1)}" r="11" fill="none" stroke="${assistColor}" stroke-width="1.5" opacity="0.5"/>
  <circle cx="${assistX.toFixed(1)}" cy="${assistY.toFixed(1)}" r="16" fill="none" stroke="#00ddff" stroke-width="1" stroke-dasharray="3,3" opacity="0.4"/>
  <text x="${assistX.toFixed(1)}" y="${(assistY + 26).toFixed(1)}" text-anchor="middle" fill="${assistColor}" font-size="10" font-family="Arial, sans-serif" font-weight="bold">${assistBody}</text>
  <text x="${assistX.toFixed(1)}" y="${(assistY + 38).toFixed(1)}" text-anchor="middle" fill="#00ddff" font-size="9" font-family="Arial, sans-serif" font-weight="bold">⚡ FLYBY</text>`;
  }

  // ================================================================
  // STANDARD HOHMANN TRANSFER (when not optimized)
  // ================================================================
  const standardHohmannSvg = !showGravityAssist ? `
  <!-- Hohmann transfer ellipse -->
  <ellipse cx="${ellipseCenterX.toFixed(1)}" cy="${centerY}" 
           rx="${transferA.toFixed(1)}" ry="${transferB.toFixed(1)}"
           fill="none" stroke="#00ff88" stroke-width="2.5" 
           stroke-dasharray="${isOuterPlanet ? `${(Math.PI * transferA).toFixed(0)},${(Math.PI * transferA).toFixed(0)}` : 'none'}"
           transform="rotate(0, ${ellipseCenterX.toFixed(1)}, ${centerY})"/>` : '';

  // ================================================================
  // INFO PANEL
  // ================================================================
  let infoPanelSvg: string;

  if (showGravityAssist) {
    const origDv = originalDeltaV || deltaV;
    const reduction = ((1 - deltaV / origDv) * 100).toFixed(0);
    const origDur = originalDuration || duration;
    const increase = ((duration / origDur - 1) * 100).toFixed(0);
    const panelH = 155;
    infoPanelSvg = `
  <rect x="10" y="10" width="220" height="${panelH}" rx="8" fill="#000000" fill-opacity="0.8" stroke="#00ddff" stroke-width="1" stroke-opacity="0.4"/>
  <text x="20" y="32" fill="#00ddff" font-size="13" font-family="Arial, sans-serif" font-weight="bold">GRAVITY-ASSIST TRANSFER</text>
  <text x="20" y="50" fill="#ffffff" font-size="11" font-family="Arial, sans-serif">Destination: ${destination}</text>
  <text x="20" y="66" fill="#ffffff" font-size="11" font-family="Arial, sans-serif">Via: ${assistBody} flyby</text>
  <line x1="20" y1="74" x2="210" y2="74" stroke="#333" stroke-width="1"/>
  <text x="20" y="88" fill="#ff6666" font-size="10" font-family="Arial, sans-serif">Direct Δv: ${origDv.toFixed(2)} km/s</text>
  <text x="20" y="103" fill="#00ff88" font-size="11" font-family="Arial, sans-serif" font-weight="bold">Optimized Δv: ${deltaV.toFixed(2)} km/s (-${reduction}%)</text>
  <text x="20" y="119" fill="#ffffff" font-size="11" font-family="Arial, sans-serif">Duration: ${duration.toFixed(1)} days (+${increase}%)</text>
  <text x="20" y="135" fill="#ffffff" font-size="11" font-family="Arial, sans-serif">Launch: ${launchDate}</text>
  <text x="20" y="151" fill="#00ff88" font-size="10" font-family="Arial, sans-serif">✓ FEASIBLE (optimized)</text>`;
  } else {
    infoPanelSvg = `
  <rect x="10" y="10" width="200" height="110" rx="8" fill="#000000" fill-opacity="0.7" stroke="#333" stroke-width="1"/>
  <text x="20" y="32" fill="#00ff88" font-size="14" font-family="Arial, sans-serif" font-weight="bold">HOHMANN TRANSFER</text>
  <text x="20" y="52" fill="#ffffff" font-size="11" font-family="Arial, sans-serif">Destination: ${destination}</text>
  <text x="20" y="68" fill="#ffffff" font-size="11" font-family="Arial, sans-serif">Δv Total: ${deltaV.toFixed(2)} km/s</text>
  <text x="20" y="84" fill="#ffffff" font-size="11" font-family="Arial, sans-serif">Duration: ${duration.toFixed(1)} days</text>
  <text x="20" y="100" fill="#ffffff" font-size="11" font-family="Arial, sans-serif">Launch: ${launchDate}</text>
  <text x="20" y="116" fill="#00ff88" font-size="10" font-family="Arial, sans-serif">✓ FEASIBLE</text>`;
  }

  // ================================================================
  // LEGEND
  // ================================================================
  let legendSvg: string;

  if (showGravityAssist) {
    legendSvg = `
  <rect x="${width - 185}" y="10" width="175" height="140" rx="8" fill="#000000" fill-opacity="0.7" stroke="#333" stroke-width="1"/>
  <text x="${width - 170}" y="28" fill="#888" font-size="9" font-family="Arial, sans-serif" font-weight="bold">LEGEND</text>
  <line x1="${width - 170}" y1="42" x2="${width - 140}" y2="42" stroke="#4a90d9" stroke-width="2" stroke-dasharray="5,5"/>
  <text x="${width - 135}" y="46" fill="#4a90d9" font-size="10" font-family="Arial, sans-serif">Earth Orbit</text>
  <line x1="${width - 170}" y1="58" x2="${width - 140}" y2="58" stroke="${assistColor}" stroke-width="1" stroke-dasharray="3,4" opacity="0.6"/>
  <text x="${width - 135}" y="62" fill="${assistColor}" font-size="10" font-family="Arial, sans-serif">${assistBody} Orbit</text>
  <line x1="${width - 170}" y1="74" x2="${width - 140}" y2="74" stroke="${destColor}" stroke-width="2" stroke-dasharray="5,5"/>
  <text x="${width - 135}" y="78" fill="${destColor}" font-size="10" font-family="Arial, sans-serif">${destination} Orbit</text>
  <line x1="${width - 170}" y1="90" x2="${width - 140}" y2="90" stroke="#ff4444" stroke-width="1.5" stroke-dasharray="8,6" opacity="0.4"/>
  <text x="${width - 135}" y="94" fill="#ff4444" font-size="10" font-family="Arial, sans-serif" opacity="0.6">Direct (rejected)</text>
  <line x1="${width - 170}" y1="106" x2="${width - 140}" y2="106" stroke="#00ff88" stroke-width="2.5"/>
  <text x="${width - 135}" y="110" fill="#00ff88" font-size="10" font-family="Arial, sans-serif">Gravity Assist Path</text>
  <line x1="${width - 170}" y1="122" x2="${width - 140}" y2="122" stroke="#00ddff" stroke-width="3"/>
  <text x="${width - 135}" y="126" fill="#00ddff" font-size="10" font-family="Arial, sans-serif">Flyby Slingshot</text>
  <circle cx="${width - 155}" cy="138" r="4" fill="${destColor}" opacity="0.4"/>
  <text x="${width - 135}" y="142" fill="${destColor}" font-size="10" font-family="Arial, sans-serif" opacity="0.7">Position at Launch</text>`;
  } else {
    legendSvg = `
  <rect x="${width - 170}" y="10" width="160" height="105" rx="8" fill="#000000" fill-opacity="0.7" stroke="#333" stroke-width="1"/>
  <text x="${width - 155}" y="28" fill="#888" font-size="9" font-family="Arial, sans-serif" font-weight="bold">LEGEND</text>
  <line x1="${width - 155}" y1="42" x2="${width - 125}" y2="42" stroke="#4a90d9" stroke-width="2" stroke-dasharray="5,5"/>
  <text x="${width - 120}" y="46" fill="#4a90d9" font-size="10" font-family="Arial, sans-serif">Earth Orbit</text>
  <line x1="${width - 155}" y1="58" x2="${width - 125}" y2="58" stroke="${destColor}" stroke-width="2" stroke-dasharray="5,5"/>
  <text x="${width - 120}" y="62" fill="${destColor}" font-size="10" font-family="Arial, sans-serif">${destination} Orbit</text>
  <line x1="${width - 155}" y1="74" x2="${width - 125}" y2="74" stroke="#00ff88" stroke-width="2.5"/>
  <text x="${width - 120}" y="78" fill="#00ff88" font-size="10" font-family="Arial, sans-serif">Spacecraft Path</text>
  <line x1="${width - 155}" y1="90" x2="${width - 125}" y2="90" stroke="${destColor}" stroke-width="2" stroke-dasharray="6,3" opacity="0.5"/>
  <text x="${width - 120}" y="94" fill="${destColor}" font-size="10" font-family="Arial, sans-serif" opacity="0.7">${destination} Movement</text>
  <circle cx="${width - 140}" cy="106" r="4" fill="${destColor}" opacity="0.4"/>
  <text x="${width - 120}" y="110" fill="${destColor}" font-size="10" font-family="Arial, sans-serif" opacity="0.7">Position at Launch</text>`;
  }

  // ================================================================
  // ASSEMBLE FULL SVG
  // ================================================================
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <!-- Gradient for space background -->
    <radialGradient id="spaceGradient" cx="50%" cy="50%" r="70%">
      <stop offset="0%" style="stop-color:#1a1a2e"/>
      <stop offset="100%" style="stop-color:#0d0d1a"/>
    </radialGradient>
    <!-- Glow effect for Sun -->
    <radialGradient id="sunGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" style="stop-color:#ffdd00"/>
      <stop offset="60%" style="stop-color:#ff8800"/>
      <stop offset="100%" style="stop-color:#ff4400;stop-opacity:0"/>
    </radialGradient>
    <!-- Arrow marker for planet movement -->
    <marker id="planetArrow" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
      <polygon points="0 0, 8 3, 0 6" fill="${destColor}"/>
    </marker>${assistDefsSvg}
  </defs>
  
  <!-- Background -->
  <rect width="100%" height="100%" fill="url(#spaceGradient)"/>
  
  <!-- Stars (decorative) -->
  ${generateStars()}
  
  <!-- Earth's orbit -->
  <circle cx="${centerX}" cy="${centerY}" r="${earthOrbitR.toFixed(1)}" 
          fill="none" stroke="#4a90d9" stroke-width="1.5" stroke-dasharray="5,5" opacity="0.6"/>
  ${gravityAssistOrbitSvg}
  <!-- Destination orbit -->
  <circle cx="${centerX}" cy="${centerY}" r="${destOrbitR.toFixed(1)}" 
          fill="none" stroke="${destColor}" stroke-width="1.5" stroke-dasharray="5,5" opacity="0.6"/>
  
  ${ghostHohmannSvg}
  ${standardHohmannSvg}
  ${gravityAssistPathSvg}
  
  <!-- Sun -->
  <circle cx="${centerX}" cy="${centerY}" r="25" fill="url(#sunGlow)"/>
  <circle cx="${centerX}" cy="${centerY}" r="12" fill="#ffdd00"/>
  <text x="${centerX}" y="${centerY + 40}" text-anchor="middle" fill="#ffdd00" font-size="12" font-family="Arial, sans-serif">☀ Sun</text>
  
  <!-- Earth at launch position -->
  <circle cx="${earthX.toFixed(1)}" cy="${earthY.toFixed(1)}" r="10" fill="#4a90d9"/>
  <circle cx="${earthX.toFixed(1)}" cy="${earthY.toFixed(1)}" r="14" fill="none" stroke="#4a90d9" stroke-width="2" opacity="0.5"/>
  <text x="${earthX.toFixed(1)}" y="${(earthY - 20).toFixed(1)}" text-anchor="middle" fill="#4a90d9" font-size="11" font-family="Arial, sans-serif" font-weight="bold">🌍 Earth</text>
  <text x="${earthX.toFixed(1)}" y="${(earthY - 8).toFixed(1)}" text-anchor="middle" fill="#88bbff" font-size="9" font-family="Arial, sans-serif">LAUNCH</text>
  
  ${assistBodyMarkerSvg}
  
  <!-- Planet movement arc (shows path during transit) -->
  <path d="${planetMovementArc}" fill="none" stroke="${destColor}" stroke-width="3" stroke-dasharray="8,4" opacity="0.5" marker-end="url(#planetArrow)"/>
  
  <!-- Destination at LAUNCH position (faded - where planet is when we leave) -->
  <circle cx="${destLaunchX.toFixed(1)}" cy="${destLaunchY.toFixed(1)}" r="${destination === 'Moon' ? 5 : 7}" fill="${destColor}" opacity="0.4"/>
  <circle cx="${destLaunchX.toFixed(1)}" cy="${destLaunchY.toFixed(1)}" r="${destination === 'Moon' ? 8 : 11}" fill="none" stroke="${destColor}" stroke-width="1.5" stroke-dasharray="3,3" opacity="0.3"/>
  <text x="${destLaunchX.toFixed(1)}" y="${(destLaunchY + 20).toFixed(1)}" text-anchor="middle" fill="${destColor}" font-size="9" font-family="Arial, sans-serif" opacity="0.6">at launch</text>
  
  <!-- Destination at ARRIVAL position (solid - where we meet) -->
  <circle cx="${destArrivalX.toFixed(1)}" cy="${destArrivalY.toFixed(1)}" r="${destination === 'Moon' ? 6 : 10}" fill="${destColor}"/>
  <circle cx="${destArrivalX.toFixed(1)}" cy="${destArrivalY.toFixed(1)}" r="${destination === 'Moon' ? 10 : 14}" fill="none" stroke="${destColor}" stroke-width="2" opacity="0.5"/>
  <text x="${destArrivalX.toFixed(1)}" y="${(destArrivalY - 20).toFixed(1)}" text-anchor="middle" fill="${destColor}" font-size="11" font-family="Arial, sans-serif" font-weight="bold">${destination}</text>
  <text x="${destArrivalX.toFixed(1)}" y="${(destArrivalY - 8).toFixed(1)}" text-anchor="middle" fill="#ffaa88" font-size="9" font-family="Arial, sans-serif">ARRIVAL</text>
  
  ${infoPanelSvg}
  ${legendSvg}
</svg>`;
}
