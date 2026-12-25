export interface BicyclePose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  steerAngle: number;
  leanAngle: number;
  distance: number;
  loopProgress: number;
}

/**
 * Outdoor perimeter avenue located south of Blackwood Manor's garden wall (z = 27.6)
 * and foundation plinth (z = 29.3). Completely outside the lawn and player bounds.
 */
export const MANSION_BICYCLE_SPAWN = {
  x: 0,
  y: 0,
  z: 3.8,
  yaw: Number((Math.PI * 0.28).toFixed(4)),
} as const;

export const BICYCLE_ROAD_SPEC = {
  centerX: 0,
  centerZ: 32.0,
  roadTopY: -0.58,
  halfStraightX: 26.8,
  laneRadius: 1.45, // lanes at Z = 30.55 (westbound) and Z = 33.45 (eastbound)
  roadHalfWidth: 2.55, // road spans Z = 29.45 .. 34.55
  speedMps: 3.85,
  wheelRadius: 0.36,
  gearRatio: 0.9,
} as const;

const STRAIGHT_LEN = BICYCLE_ROAD_SPEC.halfStraightX * 2;
const ARC_LEN = Math.PI * BICYCLE_ROAD_SPEC.laneRadius;

/** Total closed-loop path distance in meters. */
export const BICYCLE_LOOP_LENGTH = 2 * STRAIGHT_LEN + 2 * ARC_LEN;

export function wrapBicycleDistance(dist: number): number {
  const len = BICYCLE_LOOP_LENGTH;
  return ((dist % len) + len) % len;
}

/**
 * Shortest signed modular distance delta from `fromDist` to `toDist` on the closed loop.
 */
export function shortestLoopDelta(fromDist: number, toDist: number): number {
  const len = BICYCLE_LOOP_LENGTH;
  let d = wrapBicycleDistance(toDist) - wrapBicycleDistance(fromDist);
  if (d > len * 0.5) d -= len;
  if (d < -len * 0.5) d += len;
  return d;
}

/**
 * Evaluates exact 3D position, heading yaw (+Z forward), steering angle, and banking lean
 * for any distance along the closed perimeter avenue.
 * Segments (counter-clockwise looking down from +Y):
 *   0. Southbound/Eastbound straightaway (z = centerZ + R, x: -halfX -> +halfX, yaw = +PI/2)
 *   1. East cul-de-sac U-turn arc (center = (+halfX, centerZ), theta: +PI/2 -> -PI/2)
 *   2. North/Westbound return straightaway (z = centerZ - R, x: +halfX -> -halfX, yaw = -PI/2)
 *   3. West cul-de-sac U-turn arc (center = (-halfX, centerZ), theta: -PI/2 -> -3*PI/2)
 */
export function evaluateBicyclePose(rawDistance: number): BicyclePose {
  const d = wrapBicycleDistance(rawDistance);
  const { centerZ, roadTopY, halfStraightX, laneRadius } = BICYCLE_ROAD_SPEC;

  let x = 0;
  let z = centerZ;
  let yaw = 0;
  let steerAngle = 0;
  let leanAngle = 0;

  if (d < STRAIGHT_LEN) {
    // Eastbound straight (+X direction)
    x = -halfStraightX + d;
    z = centerZ + laneRadius;
    yaw = Math.PI / 2;
  } else if (d < STRAIGHT_LEN + ARC_LEN) {
    // East turnaround arc (smooth 180-deg left turn)
    const u = (d - STRAIGHT_LEN) / laneRadius; // 0 .. PI
    const angle = Math.PI / 2 - u;
    x = halfStraightX + Math.cos(angle) * laneRadius;
    z = centerZ + Math.sin(angle) * laneRadius;
    yaw = Math.PI / 2 + u;
    const blend = Math.sin(u);
    steerAngle = 0.28 * blend;
    leanAngle = -0.18 * blend;
  } else if (d < STRAIGHT_LEN * 2 + ARC_LEN) {
    // Westbound return straight (-X direction)
    const s = d - (STRAIGHT_LEN + ARC_LEN);
    x = halfStraightX - s;
    z = centerZ - laneRadius;
    yaw = -Math.PI / 2;
  } else {
    // West turnaround arc (smooth 180-deg left turn)
    const u = (d - (STRAIGHT_LEN * 2 + ARC_LEN)) / laneRadius; // 0 .. PI
    const angle = -Math.PI / 2 - u;
    x = -halfStraightX + Math.cos(angle) * laneRadius;
    z = centerZ + Math.sin(angle) * laneRadius;
    yaw = -Math.PI / 2 + u;
    const blend = Math.sin(u);
    steerAngle = 0.28 * blend;
    leanAngle = -0.18 * blend;
  }

  return {
    x: Number(x.toFixed(3)),
    y: roadTopY,
    z: Number(z.toFixed(3)),
    yaw: Number(yaw.toFixed(4)),
    steerAngle,
    leanAngle,
    distance: rawDistance,
    loopProgress: d,
  };
}

/**
 * Clamps a ridden bicycle coordinate cleanly onto the paved outer avenue surface
 * (stadium shape: straight X in [-halfStraightX, +halfStraightX], radius 2.2m around Z = centerZ).
 */
export function clampBicycleToRoad(rawX: number, rawZ: number): { x: number; z: number } {
  const { centerZ, halfStraightX, roadHalfWidth } = BICYCLE_ROAD_SPEC;
  const maxR = roadHalfWidth - 0.35; // 2.2m keeps tires cleanly on pavement
  const clampedCenterX = Math.max(-halfStraightX, Math.min(halfStraightX, rawX));
  const dx = rawX - clampedCenterX;
  const dz = rawZ - centerZ;
  const dist = Math.hypot(dx, dz);
  if (dist > maxR && dist > 1e-5) {
    const scale = maxR / dist;
    return {
      x: Number((clampedCenterX + dx * scale).toFixed(3)),
      z: Number((centerZ + dz * scale).toFixed(3)),
    };
  }
  return {
    x: Number(rawX.toFixed(3)),
    z: Number(rawZ.toFixed(3)),
  };
}

/**
 * Projects any world (x, z) road point onto the closest autonomous loop distance
 * so autonomous cruising resumes seamlessly when a rider dismounts.
 */
export function nearestBicycleDistance(x: number, z: number): number {
  const { centerZ, halfStraightX } = BICYCLE_ROAD_SPEC;
  const clampedX = Math.max(-halfStraightX, Math.min(halfStraightX, x));
  if (z >= centerZ) {
    return wrapBicycleDistance(clampedX + halfStraightX);
  }
  return wrapBicycleDistance(STRAIGHT_LEN + ARC_LEN + (halfStraightX - clampedX));
}

