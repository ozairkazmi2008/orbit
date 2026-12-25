import * as THREE from 'three';
import { BICYCLE_ROAD_SPEC } from '../../../shared/mafiaNight/bicyclePath';

export interface BicycleRig {
  root: THREE.Group;
  frameRoot: THREE.Group;
  steerGroup: THREE.Group;
  riderGroup: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  crankGroup: THREE.Group;
  leftPedal: THREE.Group;
  rightPedal: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftThigh: THREE.Group;
  leftShin: THREE.Group;
  leftFoot: THREE.Group;
  rightThigh: THREE.Group;
  rightShin: THREE.Group;
  rightFoot: THREE.Group;
  updateAnimation: (
    distanceMeters: number,
    steerAngle: number,
    leanAngle: number,
    elapsedSec: number
  ) => void;
  setRiderVisible: (visible: boolean) => void;
  setRiderLabel: (riderName: string | null, isSelf?: boolean) => void;
  dispose: () => void;
}

const WHEEL_R = BICYCLE_ROAD_SPEC.wheelRadius;
const FRONT_AXLE_Z = 0.54;
const REAR_AXLE_Z = -0.54;
const CRANK_Y = 0.32;
const CRANK_Z = -0.09;
const CRANK_R = 0.14;
const HIP_Y = 0.90;
const HIP_Z = -0.23;
const THIGH_LEN = 0.41;
const SHIN_LEN = 0.40;

const _vFrom = new THREE.Vector3();
const _vTo = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

/**
 * Builds a detailed, multi-part 3D vintage-luxury bicycle and articulated cyclist
 * styled to match Blackwood Manor's obsidian, burgundy, and brushed-brass palette.
 * Root pivot sits at bottom-center (Y = 0 on the road surface), +Z forward.
 */
export function buildCyclistBicycle(
  contactShadowTex: THREE.Texture,
  lightPoolTex: THREE.Texture,
  isSoftwareGl: boolean
): BicycleRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const tGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const tMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials (varied roughness >= 0.25 & metalness for crisp PBR reads)
  const frameMat = tMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x6e1824,
      roughness: 0.26,
      metalness: 0.35,
      clearcoat: 0.85,
      clearcoatRoughness: 0.16,
    })
  );
  const chromeMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0d5dd,
      roughness: 0.22,
      metalness: 0.88,
    })
  );
  const brassMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0xdca952,
      roughness: 0.28,
      metalness: 0.84,
    })
  );
  const tireMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0x191b20,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  const leatherMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b2a1c,
      roughness: 0.56,
      metalness: 0.05,
    })
  );
  const darkMetalMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0x262932,
      roughness: 0.44,
      metalness: 0.65,
    })
  );
  const lampLensMat = tMat(new THREE.MeshBasicMaterial({ color: 0xffe29a }));

  // Cyclist attire materials (distinguished noir evening coat & tailored trousers)
  const skinMat = tMat(new THREE.MeshStandardMaterial({ color: 0xd9a786, roughness: 0.62, metalness: 0.02 }));
  const hairMat = tMat(new THREE.MeshStandardMaterial({ color: 0x221b18, roughness: 0.72, metalness: 0.05 }));
  const coatMat = tMat(new THREE.MeshStandardMaterial({ color: 0x273142, roughness: 0.68, metalness: 0.06 }));
  const scarfMat = tMat(new THREE.MeshStandardMaterial({ color: 0x9b2c3b, roughness: 0.78, metalness: 0.02 }));
  const trouserMat = tMat(new THREE.MeshStandardMaterial({ color: 0x1d1e24, roughness: 0.72, metalness: 0.04 }));
  const shoeMat = tMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x231712,
      roughness: 0.24,
      metalness: 0.08,
      clearcoat: 0.6,
    })
  );
  const helmetCapMat = tMat(new THREE.MeshStandardMaterial({ color: 0x352c26, roughness: 0.74, metalness: 0.05 }));

  const unitCyl = tGeo(new THREE.CylinderGeometry(1, 1, 1, 10));

  const addTubeSegment = (
    parent: THREE.Object3D,
    p1: [number, number, number],
    p2: [number, number, number],
    radius: number,
    mat: THREE.Material,
    cast = true
  ) => {
    _vFrom.set(p1[0], p1[1], p1[2]);
    _vTo.set(p2[0], p2[1], p2[2]);
    _dir.subVectors(_vTo, _vFrom);
    const len = _dir.length();
    if (len < 1e-4) return;
    const mesh = new THREE.Mesh(unitCyl, mat);
    mesh.scale.set(radius, len, radius);
    mesh.position.copy(_vFrom).addScaledVector(_dir, 0.5);
    _dir.normalize();
    _quat.setFromUnitVectors(_up, _dir);
    mesh.quaternion.copy(_quat);
    mesh.castShadow = cast && !isSoftwareGl;
    parent.add(mesh);
    return mesh;
  };

  const root = new THREE.Group();

  // Ground contact shadow + subtle forward headlamp pool (zero extra dynamic light cost)
  const contactShadowMat = tMat(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    })
  );
  const contactShadow = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(1.15, 2.05)), contactShadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.015, 0);
  contactShadow.renderOrder = 4;
  root.add(contactShadow);

  const headBeamMat = tMat(
    new THREE.MeshBasicMaterial({
      map: lightPoolTex,
      color: 0xffd27a,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const headBeam = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(2.1, 3.4)), headBeamMat);
  headBeam.rotation.x = -Math.PI / 2;
  headBeam.position.set(0, 0.018, 1.95);
  headBeam.renderOrder = 5;
  root.add(headBeam);

  // Frame root leans into turns around Z
  const frameRoot = new THREE.Group();
  root.add(frameRoot);

  // ==================== WHEELS (SPOKED, ROTATABLE) ====================
  const tireGeo = tGeo(new THREE.TorusGeometry(WHEEL_R - 0.032, 0.032, 10, 28));
  tireGeo.rotateY(Math.PI / 2); // Align wheel in Y-Z plane so axle is along X
  const rimGeo = tGeo(new THREE.TorusGeometry(WHEEL_R - 0.062, 0.013, 8, 26));
  rimGeo.rotateY(Math.PI / 2);
  const hubGeo = tGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.11, 10));
  hubGeo.rotateZ(Math.PI / 2);
  const spokeGeo = tGeo(new THREE.CylinderGeometry(0.005, 0.005, (WHEEL_R - 0.065) * 2, 5));

  const buildWheel = (withCassette = false): THREE.Group => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = !isSoftwareGl;
    wg.add(tire);

    const rim = new THREE.Mesh(rimGeo, chromeMat);
    wg.add(rim);

    const hub = new THREE.Mesh(hubGeo, brassMat);
    wg.add(hub);

    // 6 diameter rods = 12 visual spokes
    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.Mesh(spokeGeo, chromeMat);
      spoke.rotation.x = (i / 6) * Math.PI;
      wg.add(spoke);
    }

    if (withCassette) {
      const sprocket = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.018, 12)), brassMat);
      sprocket.rotation.z = Math.PI / 2;
      sprocket.position.x = 0.042;
      wg.add(sprocket);
    }
    return wg;
  };

  const rearWheel = buildWheel(true);
  rearWheel.position.set(0, WHEEL_R, REAR_AXLE_Z);
  frameRoot.add(rearWheel);

  // Rear fender arch
  const fenderGeo = tGeo(new THREE.TorusGeometry(WHEEL_R + 0.02, 0.022, 6, 16, Math.PI * 0.95));
  fenderGeo.rotateY(Math.PI / 2);
  const rearFender = new THREE.Mesh(fenderGeo, frameMat);
  rearFender.position.set(0, WHEEL_R, REAR_AXLE_Z);
  rearFender.rotation.x = -Math.PI * 0.12;
  frameRoot.add(rearFender);

  // ==================== DIAMOND FRAME & SADDLE ====================
  const bbPos: [number, number, number] = [0, CRANK_Y, CRANK_Z];
  const seatCluster: [number, number, number] = [0, 0.77, -0.22];
  const headTop: [number, number, number] = [0, 0.84, 0.30];
  const headBot: [number, number, number] = [0, 0.68, 0.36];

  // Main diamond tubes
  addTubeSegment(frameRoot, bbPos, seatCluster, 0.019, frameMat);
  addTubeSegment(frameRoot, seatCluster, headTop, 0.018, frameMat);
  addTubeSegment(frameRoot, bbPos, headBot, 0.021, frameMat);
  addTubeSegment(frameRoot, headBot, headTop, 0.022, frameMat);

  // Rear triangle stays
  for (const sx of [-0.048, 0.048]) {
    addTubeSegment(frameRoot, [sx * 0.55, CRANK_Y, CRANK_Z], [sx, WHEEL_R, REAR_AXLE_Z], 0.011, frameMat);
    addTubeSegment(frameRoot, [sx * 0.45, 0.75, -0.21], [sx, WHEEL_R, REAR_AXLE_Z], 0.01, frameMat);
  }

  // Brass headbadge + chain stays / chain line
  const bbShell = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.1, 10)), brassMat);
  bbShell.rotation.z = Math.PI / 2;
  bbShell.position.set(...bbPos);
  frameRoot.add(bbShell);

  // Chain lines on drive side (+X)
  addTubeSegment(frameRoot, [0.046, CRANK_Y + 0.075, CRANK_Z], [0.044, WHEEL_R + 0.045, REAR_AXLE_Z], 0.006, darkMetalMat, false);
  addTubeSegment(frameRoot, [0.046, CRANK_Y - 0.075, CRANK_Z], [0.044, WHEEL_R - 0.045, REAR_AXLE_Z], 0.006, darkMetalMat, false);

  // Seatpost & Leather Saddle
  addTubeSegment(frameRoot, seatCluster, [0, 0.86, -0.25], 0.014, chromeMat);
  const saddleBody = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.15, 0.048, 0.24)), leatherMat);
  saddleBody.position.set(0, 0.875, -0.24);
  saddleBody.castShadow = !isSoftwareGl;
  frameRoot.add(saddleBody);
  const saddleNose = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.024, 0.055, 0.12, 8)), leatherMat);
  saddleNose.rotation.x = Math.PI / 2;
  saddleNose.position.set(0, 0.875, -0.10);
  frameRoot.add(saddleNose);

  // Rear pannier rack
  addTubeSegment(frameRoot, [-0.08, 0.72, -0.32], [-0.08, 0.72, -0.68], 0.009, darkMetalMat, false);
  addTubeSegment(frameRoot, [0.08, 0.72, -0.32], [0.08, 0.72, -0.68], 0.009, darkMetalMat, false);
  addTubeSegment(frameRoot, [-0.08, 0.72, -0.68], [0.08, 0.72, -0.68], 0.009, darkMetalMat, false);
  addTubeSegment(frameRoot, [-0.08, 0.72, -0.65], [-0.048, WHEEL_R, REAR_AXLE_Z], 0.008, darkMetalMat, false);
  addTubeSegment(frameRoot, [0.08, 0.72, -0.65], [0.048, WHEEL_R, REAR_AXLE_Z], 0.008, darkMetalMat, false);

  // Deployable brass kickstand (down when parked inside the mansion, retracted while riding)
  const kickstand = new THREE.Group();
  addTubeSegment(kickstand, [-0.045, CRANK_Y - 0.02, CRANK_Z - 0.04], [-0.18, 0.015, CRANK_Z - 0.08], 0.009, brassMat, false);
  frameRoot.add(kickstand);

  // ==================== STEERING FORK, HANDLEBARS & FRONT WHEEL ====================
  const steerGroup = new THREE.Group();
  steerGroup.position.set(0, 0.76, 0.33);
  frameRoot.add(steerGroup);

  const forkCrownY = -0.08;
  const forkCrownZ = 0.03;
  const frontAxleLocal: [number, number, number] = [0, WHEEL_R - 0.76, FRONT_AXLE_Z - 0.33];

  for (const sx of [-0.052, 0.052]) {
    addTubeSegment(steerGroup, [sx * 0.65, forkCrownY, forkCrownZ], [sx, frontAxleLocal[1], frontAxleLocal[2]], 0.013, frameMat);
  }

  // Front wheel & fender attached to steering fork
  const frontWheel = buildWheel(false);
  frontWheel.position.set(...frontAxleLocal);
  steerGroup.add(frontWheel);

  const frontFender = new THREE.Mesh(fenderGeo, frameMat);
  frontFender.position.set(...frontAxleLocal);
  frontFender.rotation.x = -Math.PI * 0.08;
  steerGroup.add(frontFender);

  // Stem & Swept Cruiser Handlebars
  addTubeSegment(steerGroup, [0, 0.06, -0.02], [0, 0.21, -0.06], 0.014, chromeMat);
  const barCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.25, 0.19, -0.11),
    new THREE.Vector3(-0.18, 0.22, -0.02),
    new THREE.Vector3(0, 0.22, -0.05),
    new THREE.Vector3(0.18, 0.22, -0.02),
    new THREE.Vector3(0.25, 0.19, -0.11),
  ]);
  const barMesh = new THREE.Mesh(tGeo(new THREE.TubeGeometry(barCurve, 18, 0.013, 8, false)), chromeMat);
  barMesh.castShadow = !isSoftwareGl;
  steerGroup.add(barMesh);

  for (const sx of [-1, 1]) {
    const grip = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.019, 0.019, 0.11, 8)), leatherMat);
    grip.rotation.x = Math.PI * 0.45;
    grip.rotation.z = sx * 0.25;
    grip.position.set(sx * 0.235, 0.195, -0.095);
    steerGroup.add(grip);
  }

  // Vintage brass headlamp + glowing lens
  const lampHousing = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.042, 0.032, 0.085, 10)), brassMat);
  lampHousing.rotation.x = Math.PI / 2;
  lampHousing.position.set(0, 0.01, 0.09);
  steerGroup.add(lampHousing);
  const lampLens = new THREE.Mesh(tGeo(new THREE.CircleGeometry(0.038, 10)), lampLensMat);
  lampLens.position.set(0, 0.01, 0.135);
  steerGroup.add(lampLens);

  // ==================== CRANKSET & HORIZONTAL PEDALS ====================
  const crankGroup = new THREE.Group();
  crankGroup.position.set(...bbPos);
  frameRoot.add(crankGroup);

  const chainring = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.082, 0.082, 0.014, 16)), brassMat);
  chainring.rotation.z = Math.PI / 2;
  chainring.position.x = 0.048;
  crankGroup.add(chainring);

  const buildPedalSide = (side: -1 | 1, dirY: 1 | -1): THREE.Group => {
    const armX = side * 0.072;
    addTubeSegment(crankGroup, [armX, 0, 0], [armX, dirY * CRANK_R, 0], 0.011, chromeMat, false);

    const pedalPivot = new THREE.Group();
    pedalPivot.position.set(side * 0.12, dirY * CRANK_R, 0);
    const body = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.085, 0.022, 0.07)), darkMetalMat);
    pedalPivot.add(body);
    crankGroup.add(pedalPivot);
    return pedalPivot;
  };

  const leftPedal = buildPedalSide(-1, 1);
  const rightPedal = buildPedalSide(1, -1);

  // ==================== ARTICULATED CYCLIST RIDER ====================
  const riderGroup = new THREE.Group();
  riderGroup.visible = false;
  frameRoot.add(riderGroup);

  // Seated pelvis directly atop saddle
  const pelvis = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.145, 0.155, 0.17, 10)), trouserMat);
  pelvis.scale.set(1.05, 1, 0.85);
  pelvis.position.set(0, 0.93, -0.23);
  pelvis.castShadow = !isSoftwareGl;
  riderGroup.add(pelvis);

  // Articulated 2-bone legs (hip -> thigh -> shin -> foot)
  const buildCyclistLeg = (side: -1 | 1) => {
    const thighGroup = new THREE.Group();
    thighGroup.position.set(side * 0.115, HIP_Y, HIP_Z);
    riderGroup.add(thighGroup);

    const thighMesh = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.078, 0.062, THIGH_LEN, 10)), trouserMat);
    thighMesh.position.y = -THIGH_LEN * 0.5;
    thighMesh.castShadow = !isSoftwareGl;
    thighGroup.add(thighMesh);

    const kneeJoint = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.06, 8, 8)), trouserMat);
    kneeJoint.position.y = -THIGH_LEN;
    thighGroup.add(kneeJoint);

    const shinGroup = new THREE.Group();
    shinGroup.position.set(0, -THIGH_LEN, 0);
    thighGroup.add(shinGroup);

    const shinMesh = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.058, 0.044, SHIN_LEN, 10)), trouserMat);
    shinMesh.position.y = -SHIN_LEN * 0.5;
    shinMesh.castShadow = !isSoftwareGl;
    shinGroup.add(shinMesh);

    const footGroup = new THREE.Group();
    footGroup.position.set(0, -SHIN_LEN, 0);
    shinGroup.add(footGroup);

    const shoe = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.092, 0.065, 0.21)), shoeMat);
    shoe.position.set(0, -0.032, 0.045);
    shoe.castShadow = !isSoftwareGl;
    footGroup.add(shoe);

    return { thighGroup, shinGroup, footGroup };
  };

  const leftLegRig = buildCyclistLeg(-1);
  const rightLegRig = buildCyclistLeg(1);

  // Torso leaning naturally forward toward handlebars
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.96, -0.23);
  torsoGroup.rotation.x = 0.34;
  riderGroup.add(torsoGroup);

  const jacket = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.20, 0.155, 0.46, 12)), coatMat);
  jacket.scale.set(1.06, 1, 0.72);
  jacket.position.y = 0.24;
  jacket.castShadow = !isSoftwareGl;
  torsoGroup.add(jacket);

  const scarf = new THREE.Mesh(tGeo(new THREE.TorusGeometry(0.11, 0.035, 8, 14)), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.set(0, 0.47, 0.01);
  torsoGroup.add(scarf);

  const scarfTail = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.075, 0.22, 0.024)), scarfMat);
  scarfTail.position.set(0.05, 0.39, -0.11);
  scarfTail.rotation.x = 0.35;
  torsoGroup.add(scarfTail);

  // Head + flat vintage cycling cap
  const neck = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.052, 0.06, 0.11, 8)), skinMat);
  neck.position.y = 0.52;
  torsoGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.64, 0.01);
  headGroup.rotation.x = -0.28; // Level gaze looking forward along road
  torsoGroup.add(headGroup);

  const headSphere = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.125, 14, 12)), skinMat);
  headSphere.scale.set(0.92, 1.06, 0.98);
  headSphere.castShadow = !isSoftwareGl;
  headGroup.add(headSphere);

  const hairBack = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.128, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)), hairMat);
  hairBack.position.set(0, 0.015, -0.015);
  headGroup.add(hairBack);

  // Classic tailored tweed cap
  const capCrown = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.128, 0.134, 0.065, 12)), helmetCapMat);
  capCrown.scale.set(0.96, 1, 1.12);
  capCrown.position.set(0, 0.095, 0.015);
  headGroup.add(capCrown);
  const capBrim = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.16, 0.018, 0.09)), helmetCapMat);
  capBrim.position.set(0, 0.072, 0.135);
  capBrim.rotation.x = 0.15;
  headGroup.add(capBrim);

  // Arms reaching cleanly forward onto handlebar grips
  const buildCyclistArm = (side: -1 | 1): THREE.Group => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.225, 0.43, 0);
    shoulder.rotation.x = -1.04;
    shoulder.rotation.z = side * -0.04;
    torsoGroup.add(shoulder);

    const sleeve = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.062, 0.046, 0.52, 10)), coatMat);
    sleeve.position.y = -0.26;
    sleeve.castShadow = !isSoftwareGl;
    shoulder.add(sleeve);

    const glove = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.044, 8, 8)), leatherMat);
    glove.position.y = -0.53;
    shoulder.add(glove);

    return shoulder;
  };

  const leftArm = buildCyclistArm(-1);
  const rightArm = buildCyclistArm(1);

  // ==================== KINEMATIC PEDALING + WHEEL UPDATE ====================
  const solveLegIK = (
    thigh: THREE.Group,
    shin: THREE.Group,
    foot: THREE.Group,
    pedalPhase: number
  ) => {
    // Pedal position in bike local Y-Z
    const pedalY = CRANK_Y + CRANK_R * Math.cos(pedalPhase);
    const pedalZ = CRANK_Z + CRANK_R * Math.sin(pedalPhase);

    // Ankle sits cleanly above the pedal platform
    const ankleY = pedalY + 0.062;
    const ankleZ = pedalZ - 0.025;

    const dy = ankleY - HIP_Y; // negative (downward)
    const dz = ankleZ - HIP_Z; // positive (forward)
    const rawDist = Math.hypot(dy, dz);
    const d = THREE.MathUtils.clamp(rawDist, 0.14, THIGH_LEN + SHIN_LEN - 0.008);

    const phi = Math.atan2(dz, -dy);
    const cosA = THREE.MathUtils.clamp(
      (THIGH_LEN * THIGH_LEN + d * d - SHIN_LEN * SHIN_LEN) / (2 * THIGH_LEN * d),
      -1,
      1
    );
    const angleA = Math.acos(cosA);

    const cosB = THREE.MathUtils.clamp(
      (THIGH_LEN * THIGH_LEN + SHIN_LEN * SHIN_LEN - d * d) / (2 * THIGH_LEN * SHIN_LEN),
      -1,
      1
    );
    const kneeInterior = Math.acos(cosB);

    const thighRotX = -(phi + angleA);
    const shinRotX = Math.PI - kneeInterior;
    thigh.rotation.x = thighRotX;
    shin.rotation.x = shinRotX;
    // Keep cyclist's shoe level with the pedal platform
    foot.rotation.x = -(thighRotX + shinRotX);
  };

  const updateAnimation = (
    distanceMeters: number,
    steerAngle: number,
    leanAngle: number,
    elapsedSec: number
  ) => {
    const wheelRot = distanceMeters / WHEEL_R;
    const crankRot = wheelRot * BICYCLE_ROAD_SPEC.gearRatio;

    // Both wheels spin forward proportionally to road travel
    frontWheel.rotation.x = wheelRot;
    rearWheel.rotation.x = wheelRot;

    // Pedals stay horizontal while crank rotates
    crankGroup.rotation.x = crankRot;
    leftPedal.rotation.x = -crankRot;
    rightPedal.rotation.x = -crankRot;

    // Smooth steering & natural banking lean into turns
    steerGroup.rotation.y = steerAngle;
    frameRoot.rotation.z = leanAngle;

    if (riderGroup.visible) {
      // 2-bone analytical leg IK locked to rotating pedals
      solveLegIK(leftLegRig.thighGroup, leftLegRig.shinGroup, leftLegRig.footGroup, crankRot);
      solveLegIK(
        rightLegRig.thighGroup,
        rightLegRig.shinGroup,
        rightLegRig.footGroup,
        crankRot + Math.PI
      );

      // Subtle upper-body pedaling cadence & head look into turns
      const cadenceBob = Math.sin(crankRot * 2) * 0.015;
      torsoGroup.rotation.x = 0.34 + cadenceBob;
      torsoGroup.rotation.z = Math.sin(crankRot) * 0.028;
      headGroup.rotation.y = steerAngle * 0.75 + Math.sin(elapsedSec * 0.8) * 0.04;
      leftArm.rotation.x = -1.04 - steerAngle * 0.14 - cadenceBob;
      rightArm.rotation.x = -1.04 + steerAngle * 0.14 - cadenceBob;
    }
  };

  const setRiderVisible = (visible: boolean) => {
    riderGroup.visible = visible;
    kickstand.visible = !visible;
    headBeamMat.opacity = visible ? 0.26 : 0.07;
  };
  setRiderVisible(false);

  // Optional floating rider nameplate (shown when a player mounts the bicycle)
  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 512;
  labelCanvas.height = 112;
  const labelCtx = labelCanvas.getContext('2d')!;
  const labelTex = new THREE.CanvasTexture(labelCanvas);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  const labelMat = tMat(new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false }));
  const riderSprite = new THREE.Sprite(labelMat);
  riderSprite.scale.set(2.85, 0.62, 1);
  riderSprite.position.set(0, 2.02, -0.08);
  riderSprite.renderOrder = 26;
  riderSprite.visible = false;
  root.add(riderSprite);

  let currentLabelKey = '';
  const setRiderLabel = (riderName: string | null, isSelf = false) => {
    const clean = riderName?.trim() ?? '';
    const key = clean ? `${clean}|${isSelf ? 1 : 0}` : '';
    if (key === currentLabelKey) return;
    currentLabelKey = key;
    if (!clean) {
      riderSprite.visible = false;
      return;
    }
    labelCtx.clearRect(0, 0, 512, 112);
    labelCtx.fillStyle = 'rgba(11, 14, 21, 0.88)';
    labelCtx.beginPath();
    labelCtx.roundRect(40, 10, 432, 92, 12);
    labelCtx.fill();
    labelCtx.strokeStyle = isSelf ? 'rgba(240, 190, 98, 0.92)' : 'rgba(62, 240, 199, 0.78)';
    labelCtx.lineWidth = 3;
    labelCtx.stroke();

    labelCtx.fillStyle = '#f8f3e8';
    labelCtx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
    labelCtx.textAlign = 'center';
    labelCtx.fillText(clean.slice(0, 20), 256, 49);

    labelCtx.fillStyle = isSelf ? '#f0be62' : '#4ef5ce';
    labelCtx.font = '600 21px "Plus Jakarta Sans", system-ui, sans-serif';
    labelCtx.fillText(isSelf ? 'You · Cycling' : 'Riding Bicycle', 256, 85);

    labelTex.needsUpdate = true;
    riderSprite.visible = true;
  };

  return {
    root,
    frameRoot,
    steerGroup,
    riderGroup,
    frontWheel,
    rearWheel,
    crankGroup,
    leftPedal,
    rightPedal,
    torsoGroup,
    headGroup,
    leftArm,
    rightArm,
    leftThigh: leftLegRig.thighGroup,
    leftShin: leftLegRig.shinGroup,
    leftFoot: leftLegRig.footGroup,
    rightThigh: rightLegRig.thighGroup,
    rightShin: rightLegRig.shinGroup,
    rightFoot: rightLegRig.footGroup,
    updateAnimation,
    setRiderVisible,
    setRiderLabel,
    dispose: () => {
      labelTex.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
