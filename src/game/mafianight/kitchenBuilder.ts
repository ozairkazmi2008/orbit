import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  DEFAULT_KITCHEN_STATE,
  KITCHEN_INTERACTABLES,
} from '../../../shared/mafiaNight/mansionLayout';
import type { KitchenState, KitchenTargetId } from '../../../shared/mafiaNight/types';
import type { ProceduralTextures } from './textures';

export interface KitchenBuildResult {
  group: THREE.Group;
  state: KitchenState;
  setState: (next: Partial<KitchenState>) => void;
  toggleTarget: (targetId: KitchenTargetId) => { targetId: KitchenTargetId; active: boolean };
  setHighlight: (targetId: KitchenTargetId | null, pos?: { x: number; z: number }) => void;
  animate: (time: number, dt: number) => void;
  dispose: () => void;
}

function makeControlPanelTexture(
  label: string,
  accent: string,
  detail: string
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0d1118';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 120);
  ctx.fillStyle = accent;
  ctx.font = '700 38px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 48);
  ctx.fillStyle = '#b4c0cf';
  ctx.font = '600 18px sans-serif';
  ctx.fillText(detail, 128, 92);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildKitchenSuite(
  textures: ProceduralTextures,
  isSoftwareGl: boolean
): KitchenBuildResult {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  let disposed = false;

  const tGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const tMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };
  const tTex = <T extends THREE.Texture>(t: T): T => {
    disposables.push(t);
    return t;
  };

  const state: KitchenState = { ...DEFAULT_KITCHEN_STATE };

  // ==================== SHARED CULINARY MATERIALS ====================
  const unitBox = tGeo(new THREE.BoxGeometry(1, 1, 1));
  const unitCyl = tGeo(new THREE.CylinderGeometry(1, 1, 1, 14));

  const cabWalnutMat = tMat(
    new THREE.MeshStandardMaterial({ map: textures.walnutWood, color: 0x6b4b38, roughness: 0.48, metalness: 0.08 })
  );
  const cabCharcoalMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0x242932, roughness: 0.42, metalness: 0.22 })
  );
  const cabSageDoorMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0x313842, roughness: 0.36, metalness: 0.24 })
  );
  const marbleMat = tMat(
    new THREE.MeshStandardMaterial({ map: textures.kitchenMarble, color: 0xd6d1c8, roughness: 0.34, metalness: 0.05 })
  );
  const darkGraniteMat = tMat(
    new THREE.MeshStandardMaterial({ map: textures.noirMarble, roughness: 0.26, metalness: 0.14 })
  );
  const backsplashMat = tMat(
    new THREE.MeshStandardMaterial({ map: textures.kitchenBacksplash, color: 0xcfcac1, roughness: 0.36, metalness: 0.06 })
  );
  const steelMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.34, metalness: 0.82 })
  );
  const darkSteelMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0x3a404a, roughness: 0.34, metalness: 0.78 })
  );
  const chromeMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0xe3e8ef, roughness: 0.12, metalness: 0.94 })
  );
  const brassMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0xdca952, roughness: 0.25, metalness: 0.86 })
  );
  const blackGlassMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.12, metalness: 0.45 })
  );
  const clearGlassMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8ecf5,
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
      metalness: 0.18,
    })
  );
  const woodBoardMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0x9c6b43, roughness: 0.62, metalness: 0.04 })
  );
  const herbMat = tMat(new THREE.MeshStandardMaterial({ color: 0x3c7d44, roughness: 0.8 }));
  const ceramicWhiteMat = tMat(new THREE.MeshStandardMaterial({ color: 0xf0ece3, roughness: 0.28 }));
  const toastMat = tMat(new THREE.MeshStandardMaterial({ color: 0xc98842, roughness: 0.78 }));

  const addBox = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    castShadow = false
  ) => {
    const m = new THREE.Mesh(unitBox, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    m.castShadow = castShadow && !isSoftwareGl;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const addCyl = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    mat: THREE.Material,
    castShadow = false
  ) => {
    const m = new THREE.Mesh(unitCyl, mat);
    m.scale.set(r, h, r);
    m.position.set(x, y, z);
    m.castShadow = castShadow && !isSoftwareGl;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // ==================== 1. SUBWAY TILE BACKSPLASHES ====================
  // Strictly placed along solid wall sections (never obstructing doors!)
  addBox(group, 13.35, 1.62, -6.77, 4.15, 1.32, 0.03, backsplashMat);
  addBox(group, 21.65, 1.62, -6.77, 4.15, 1.32, 0.03, backsplashMat);
  addBox(group, 23.77, 1.62, -4.55, 0.03, 1.32, 2.6, backsplashMat);
  addBox(group, 20.98, 1.62, 4.77, 2.75, 1.32, 0.03, backsplashMat);

  // ==================== 2. HINGED MODULAR CABINET SYSTEM ====================
  const cabinetDoorPivots: Array<{ pivot: THREE.Group; openAngle: number }> = [];

  const createHingedDoor = (
    parent: THREE.Object3D,
    hingeX: number,
    hingeY: number,
    hingeZ: number,
    width: number,
    height: number,
    depth: number,
    dirX: 1 | -1,
    openAngle: number,
    facingAxis: 'z' | 'x',
    mat: THREE.Material,
    isGlass = false
  ) => {
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, hingeY, hingeZ);
    parent.add(pivot);

    if (facingAxis === 'z') {
      const cx = dirX * width * 0.5;
      const frontSign = hingeZ < 0 ? 1 : -1;
      if (isGlass) {
        addBox(pivot, cx, 0, 0, width - 0.02, height, depth, cabCharcoalMat, true);
        addBox(pivot, cx, 0, frontSign * depth * 0.35, width - 0.14, height - 0.14, 0.015, clearGlassMat);
      } else {
        addBox(pivot, cx, 0, 0, width - 0.015, height, depth, mat, true);
        addBox(pivot, cx, 0, frontSign * depth * 0.45, width - 0.1, height - 0.1, 0.015, cabCharcoalMat);
      }
      // Vertical brass handle near swing edge
      const hx = dirX * (width - 0.07);
      addBox(pivot, hx, 0, frontSign * depth * 0.65, 0.02, Math.min(0.24, height * 0.36), 0.025, brassMat);
    } else {
      const cz = dirX * width * 0.5;
      addBox(pivot, 0, 0, cz, depth, height, width - 0.015, mat, true);
      addBox(pivot, -depth * 0.45, 0, cz, 0.015, height - 0.1, width - 0.1, cabCharcoalMat);
      addBox(pivot, -depth * 0.65, 0, dirX * (width - 0.07), 0.025, Math.min(0.24, height * 0.36), 0.02, brassMat);
    }

    cabinetDoorPivots.push({ pivot, openAngle });
  };

  // ==================== 3. NW COUNTER: WATER PURIFIER + SINK/TAP + DISHWASHER ====================
  // Base cabinet carcass (X: 11.25..15.45, Z: -6.78..-5.84) — recessed at sink bay & lifted 5mm off floor
  addBox(group, 13.35, 0.055, -6.32, 4.18, 0.09, 0.86, cabCharcoalMat);
  addBox(group, 11.95, 0.5, -6.35, 1.36, 0.8, 0.84, cabWalnutMat, true); // left bay
  addBox(group, 13.1, 0.42, -6.35, 0.92, 0.64, 0.84, cabWalnutMat, true); // lower sink apron
  addBox(group, 13.75, 0.5, -6.35, 0.36, 0.8, 0.84, cabWalnutMat, true); // divider beside dishwasher
  addBox(group, 15.08, 0.5, -6.35, 0.68, 0.8, 0.84, cabWalnutMat, true); // right bay
  // Left & Right base hinged doors under sink & corner
  createHingedDoor(group, 11.35, 0.48, -5.9, 0.62, 0.74, 0.035, 1, -Math.PI * 0.42, 'z', cabSageDoorMat);
  createHingedDoor(group, 12.55, 0.48, -5.9, 0.56, 0.74, 0.035, 1, -Math.PI * 0.42, 'z', cabSageDoorMat);
  createHingedDoor(group, 13.66, 0.48, -5.9, 0.56, 0.74, 0.035, -1, Math.PI * 0.42, 'z', cabSageDoorMat);
  createHingedDoor(group, 15.4, 0.48, -5.9, 0.68, 0.74, 0.035, -1, Math.PI * 0.42, 'z', cabSageDoorMat);

  // NW Marble Countertop split cleanly around sink recess (y: 0.90..0.96, zero overlap!)
  addBox(group, 11.945, 0.93, -6.3, 1.39, 0.06, 0.96, marbleMat);
  addBox(group, 14.51, 0.93, -6.3, 1.9, 0.06, 0.96, marbleMat);
  addBox(group, 13.1, 0.93, -6.67, 0.92, 0.06, 0.22, marbleMat);
  addBox(group, 13.1, 0.93, -5.925, 0.92, 0.06, 0.21, marbleMat);

  // NW Upper Modular Wall Cabinets (y: 2.20..3.06)
  addBox(group, 13.35, 2.62, -6.54, 4.12, 0.86, 0.44, cabCharcoalMat, true);
  for (let i = 0; i < 4; i++) {
    const ux = 11.34 + i * 1.01;
    const isLeft = i % 2 === 0;
    createHingedDoor(
      group,
      isLeft ? ux : ux + 0.98,
      2.62,
      -6.3,
      0.98,
      0.8,
      0.035,
      isLeft ? 1 : -1,
      isLeft ? -Math.PI * 0.4 : Math.PI * 0.4,
      'z',
      cabWalnutMat,
      i === 1 || i === 2
    );
  }
  const underCabLedMat = tMat(
    new THREE.MeshBasicMaterial({ color: 0xd8b274 })
  );
  const nwUnderLed = addBox(group, 13.35, 2.18, -6.48, 3.9, 0.02, 0.06, underCabLedMat);

  // --- APPLIANCE 1: KITCHEN SINK & WORKING WATER TAP (x: 13.1, z: -6.28) ---
  addBox(group, 13.1, 0.78, -6.3, 0.86, 0.04, 0.5, darkSteelMat); // deep recessed basin floor
  addBox(group, 13.1, 0.87, -6.545, 0.88, 0.19, 0.03, steelMat);
  addBox(group, 13.1, 0.87, -6.045, 0.88, 0.19, 0.03, steelMat);
  addBox(group, 12.675, 0.87, -6.295, 0.03, 0.19, 0.48, steelMat);
  addBox(group, 13.525, 0.87, -6.295, 0.03, 0.19, 0.48, steelMat);
  addCyl(group, 13.1, 0.806, -6.32, 0.045, 0.01, chromeMat); // drain

  // Chrome Gooseneck Faucet + Animated Lever
  addCyl(group, 13.1, 0.98, -6.62, 0.032, 0.04, chromeMat);
  addCyl(group, 13.1, 1.14, -6.62, 0.018, 0.3, chromeMat);
  const faucetArc = new THREE.Mesh(
    tGeo(new THREE.TorusGeometry(0.11, 0.017, 10, 18, Math.PI)),
    chromeMat
  );
  faucetArc.rotation.y = Math.PI / 2;
  faucetArc.position.set(13.1, 1.29, -6.51);
  group.add(faucetArc);
  addCyl(group, 13.1, 1.26, -6.4, 0.022, 0.06, chromeMat); // aerator nozzle

  const tapLeverPivot = new THREE.Group();
  tapLeverPivot.position.set(13.24, 1.0, -6.62);
  addCyl(tapLeverPivot, 0, 0, 0, 0.022, 0.05, chromeMat);
  addBox(tapLeverPivot, 0.04, 0.02, 0, 0.09, 0.015, 0.018, chromeMat);
  group.add(tapLeverPivot);

  const waterStreamMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0x9be7ff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.72,
      roughness: 0.05,
    })
  );
  const waterStream = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.013, 0.018, 0.35, 10)), waterStreamMat);
  waterStream.position.set(13.1, 1.07, -6.4);
  waterStream.visible = false;
  group.add(waterStream);

  const waterRipple = new THREE.Mesh(
    tGeo(new THREE.RingGeometry(0.025, 0.14, 18)),
    waterStreamMat
  );
  waterRipple.rotation.x = -Math.PI / 2;
  waterRipple.position.set(13.1, 0.903, -6.4);
  waterRipple.visible = false;
  group.add(waterRipple);

  // --- APPLIANCE 2: BUILT-IN DISHWASHER (x: 14.35, z: -6.30) ---
  addBox(group, 14.35, 0.49, -6.28, 0.78, 0.78, 0.86, steelMat, true);
  addBox(group, 14.35, 0.84, -5.84, 0.76, 0.08, 0.03, blackGlassMat);
  addBox(group, 14.35, 0.77, -5.82, 0.56, 0.024, 0.035, chromeMat);
  const dishwasherDisplayMat = tMat(
    new THREE.MeshBasicMaterial({ map: tTex(makeControlPanelTexture('ECO', '#3ef0c7', 'DISHWASHER')) })
  );
  const dwScreen = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(0.24, 0.055)), dishwasherDisplayMat);
  dwScreen.position.set(14.35, 0.84, -5.816);
  group.add(dwScreen);
  const dwLedMat = tMat(new THREE.MeshBasicMaterial({ color: 0x3ef0c7 }));
  const dwLed = addBox(group, 14.62, 0.84, -5.815, 0.025, 0.025, 0.015, dwLedMat);
  dwLed.visible = false;

  // --- APPLIANCE 3: RO+UV WATER PURIFIER (x: 11.75, z: -6.48) ---
  addBox(group, 11.75, 1.34, -6.54, 0.42, 0.52, 0.34, ceramicWhiteMat, true);
  addBox(group, 11.75, 1.34, -6.36, 0.38, 0.46, 0.04, blackGlassMat);
  addBox(group, 11.75, 1.26, -6.34, 0.24, 0.22, 0.02, clearGlassMat);
  addCyl(group, 11.75, 1.15, -6.32, 0.012, 0.07, chromeMat);
  addCyl(group, 11.75, 1.01, -6.32, 0.04, 0.1, clearGlassMat); // glass tumbler below spout
  const purifierLedMat = tMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  const purifierLed = addBox(group, 11.75, 1.48, -6.33, 0.16, 0.022, 0.015, purifierLedMat);
  const purifierStream = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.008, 0.01, 0.12, 8)), waterStreamMat);
  purifierStream.position.set(11.75, 1.07, -6.32);
  purifierStream.visible = false;
  group.add(purifierStream);

  // ==================== 4. NE COOKING SUITE: MICROWAVE + GAS STOVE + CHIMNEY + KETTLE ====================
  // Base L-Cabinet Run (X: 19.55..23.75, Z: -6.78..-5.84 & X: 22.88..23.75, Z: -5.84..-3.2)
  addBox(group, 20.1, 0.055, -6.32, 1.04, 0.09, 0.86, cabCharcoalMat);
  addBox(group, 23.15, 0.055, -6.32, 1.14, 0.09, 0.86, cabCharcoalMat);
  addBox(group, 20.1, 0.5, -6.34, 1.05, 0.8, 0.84, cabWalnutMat, true);
  addBox(group, 23.15, 0.5, -6.34, 1.15, 0.8, 0.84, cabWalnutMat, true);
  addBox(group, 23.32, 0.5, -4.52, 0.84, 0.8, 2.6, cabWalnutMat, true);
  addBox(group, 23.32, 0.055, -4.52, 0.8, 0.09, 2.55, cabCharcoalMat);

  // Side L-counter hinged doors (swinging cleanly outward toward -X)
  createHingedDoor(group, 22.89, 0.48, -5.55, 0.72, 0.74, 0.035, 1, -Math.PI * 0.42, 'x', cabSageDoorMat);
  createHingedDoor(group, 22.89, 0.48, -4.05, 0.72, 0.74, 0.035, -1, Math.PI * 0.42, 'x', cabSageDoorMat);

  // Marble Countertop around Gas Stove (flush corner join with zero Z-fighting!)
  addBox(group, 20.12, 0.93, -6.3, 1.14, 0.06, 0.96, marbleMat);
  addBox(group, 22.98, 0.93, -6.3, 1.56, 0.06, 0.96, marbleMat);
  addBox(group, 23.32, 0.93, -4.505, 0.92, 0.06, 2.63, marbleMat);

  // NE Upper Cabinets flanking the Chimney
  addBox(group, 20.1, 2.62, -6.54, 1.04, 0.86, 0.44, cabCharcoalMat, true);
  createHingedDoor(group, 19.6, 2.62, -6.3, 0.98, 0.8, 0.035, 1, -Math.PI * 0.4, 'z', cabWalnutMat);
  addBox(group, 23.22, 2.62, -6.54, 1.04, 0.86, 0.44, cabCharcoalMat, true);
  createHingedDoor(group, 23.72, 2.62, -6.3, 0.98, 0.8, 0.035, -1, Math.PI * 0.4, 'z', cabWalnutMat);
  const neUnderLed = addBox(group, 20.1, 2.18, -6.48, 0.95, 0.02, 0.06, underCabLedMat);
  const neUnderLedR = addBox(group, 23.22, 2.18, -6.48, 0.95, 0.02, 0.06, underCabLedMat);

  // --- APPLIANCE 4: GAS STOVE WITH 4 INTERACTIVE BURNERS (x: 21.55, z: -6.30) ---
  addBox(group, 21.55, 0.485, -6.3, 1.18, 0.95, 0.88, darkSteelMat, true);
  addBox(group, 21.55, 0.44, -5.84, 1.02, 0.54, 0.03, blackGlassMat); // oven door
  addBox(group, 21.55, 0.66, -5.81, 0.82, 0.025, 0.04, chromeMat); // oven handle
  addBox(group, 21.55, 0.96, -6.3, 1.16, 0.04, 0.86, blackGlassMat); // hob top
  // 4 rotary brass burner knobs
  for (let i = 0; i < 4; i++) {
    addCyl(group, 21.18 + i * 0.24, 0.82, -5.83, 0.032, 0.035, brassMat);
  }
  const burnerOffsets: Array<[number, number]> = [
    [-0.3, -0.18],
    [0.3, -0.18],
    [-0.3, 0.18],
    [0.3, 0.18],
  ];
  const flameRingMat = tMat(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92 })
  );
  const flameCoreMat = tMat(
    new THREE.MeshBasicMaterial({ color: 0xffa43b, transparent: true, opacity: 0.85 })
  );
  const burnerFlames: THREE.Mesh[] = [];
  for (const [bx, bz] of burnerOffsets) {
    const px = 21.55 + bx;
    const pz = -6.3 + bz;
    addCyl(group, px, 0.99, pz, 0.11, 0.02, darkSteelMat);
    addBox(group, px, 1.005, pz, 0.34, 0.018, 0.03, darkSteelMat);
    addBox(group, px, 1.005, pz, 0.03, 0.018, 0.34, darkSteelMat);

    const flame = new THREE.Mesh(tGeo(new THREE.TorusGeometry(0.11, 0.018, 8, 18)), flameRingMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(px, 1.015, pz);
    flame.visible = false;
    group.add(flame);
    burnerFlames.push(flame);

    const tip = new THREE.Mesh(tGeo(new THREE.ConeGeometry(0.055, 0.055, 10)), flameCoreMat);
    tip.position.set(px, 1.03, pz);
    tip.visible = false;
    group.add(tip);
    burnerFlames.push(tip);
  }
  // Procedural stainless stockpot on front-left burner (also complemented by GLB pots!)
  addCyl(group, 21.25, 1.12, -6.12, 0.16, 0.21, steelMat, true);
  addCyl(group, 21.25, 1.23, -6.12, 0.165, 0.025, blackGlassMat);
  addCyl(group, 21.25, 1.255, -6.12, 0.03, 0.025, brassMat);

  // --- APPLIANCE 5: KITCHEN CHIMNEY / EXHAUST HOOD (x: 21.55, y: 2.08..3.25, z: -6.38) ---
  addBox(group, 21.55, 2.74, -6.48, 0.42, 0.92, 0.36, steelMat, true); // vertical duct
  const hoodCanopy = new THREE.Mesh(
    tGeo(new THREE.CylinderGeometry(0.28, 0.72, 0.24, 4)),
    steelMat
  );
  hoodCanopy.rotation.y = Math.PI / 4;
  hoodCanopy.scale.set(1.25, 1, 0.92);
  hoodCanopy.position.set(21.55, 2.18, -6.32);
  group.add(hoodCanopy);
  addBox(group, 21.55, 2.06, -6.28, 1.22, 0.035, 0.72, clearGlassMat);
  const hoodLedMat = tMat(new THREE.MeshBasicMaterial({ color: 0xd8b274 }));
  const hoodLed = addBox(group, 21.55, 2.05, -6.52, 0.88, 0.02, 0.06, hoodLedMat);

  // --- APPLIANCE 6: MICROWAVE OVEN (x: 20.10, z: -6.35) ---
  addBox(group, 20.1, 1.15, -6.36, 0.68, 0.38, 0.44, darkSteelMat, true);
  addBox(group, 19.98, 1.15, -6.13, 0.4, 0.3, 0.025, blackGlassMat);
  const mwGlowMat = tMat(new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.55 }));
  const mwCavityGlow = addBox(group, 19.98, 1.15, -6.145, 0.34, 0.24, 0.02, mwGlowMat);
  mwCavityGlow.visible = false;
  const mwPanelTex = tTex(makeControlPanelTexture('01:30', '#5ce1ff', 'MICROWAVE'));
  const mwDisplay = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(0.18, 0.26)),
    tMat(new THREE.MeshBasicMaterial({ map: mwPanelTex }))
  );
  mwDisplay.position.set(20.32, 1.15, -6.128);
  group.add(mwDisplay);

  // --- APPLIANCE 7: ELECTRIC KETTLE (x: 23.02, z: -6.32) ---
  addCyl(group, 23.02, 0.975, -6.32, 0.12, 0.03, darkSteelMat);
  const kettleRingMat = tMat(new THREE.MeshBasicMaterial({ color: 0xff5e42 }));
  const kettleRing = new THREE.Mesh(tGeo(new THREE.TorusGeometry(0.122, 0.01, 6, 18)), kettleRingMat);
  kettleRing.rotation.x = Math.PI / 2;
  kettleRing.position.set(23.02, 0.99, -6.32);
  kettleRing.visible = false;
  group.add(kettleRing);
  addCyl(group, 23.02, 1.12, -6.32, 0.1, 0.26, cabCharcoalMat, true);
  addCyl(group, 23.02, 1.26, -6.32, 0.088, 0.03, steelMat);
  addBox(group, 23.14, 1.13, -6.32, 0.05, 0.16, 0.025, brassMat); // handle
  // Rising steam wisps when boiling
  const steamMat = tMat(new THREE.MeshBasicMaterial({ color: 0xe6f4ff, transparent: true, opacity: 0.45 }));
  const steamPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const puff = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.055, 8, 8)), steamMat);
    puff.position.set(22.92, 1.32 + i * 0.14, -6.32);
    puff.visible = false;
    group.add(puff);
    steamPuffs.push(puff);
  }

  // ==================== 5. SE REFRIGERATOR & BREAKFAST STATION ====================
  // --- APPLIANCE 8: DOUBLE-DOOR REFRIGERATOR WITH OPEN/CLOSE FEATURE (x: 23.20, z: 2.30, facing West) ---
  const fridgeGroup = new THREE.Group();
  fridgeGroup.position.set(23.2, 0, 2.3);
  group.add(fridgeGroup);
  // Recessed black toe-kick lifted 8mm above floor to prevent any floor Z-fighting
  addBox(fridgeGroup, -0.02, 0.044, 0, 0.86, 0.072, 1.38, cabCharcoalMat);
  // Non-overlapping stainless outer shell (back + top + bottom deck + left/right walls)
  addBox(fridgeGroup, 0.39, 1.12, 0, 0.1, 2.08, 1.44, darkSteelMat, true); // back panel (x: 0.34..0.44)
  addBox(fridgeGroup, -0.05, 1.12, -0.68, 0.78, 2.08, 0.08, steelMat, true); // north wall (z: -0.72..-0.64)
  addBox(fridgeGroup, -0.05, 1.12, 0.68, 0.78, 2.08, 0.08, steelMat, true); // south wall (z: +0.64..+0.72)
  addBox(fridgeGroup, -0.05, 2.11, 0, 0.78, 0.1, 1.28, steelMat, true); // top cap (y: 2.06..2.16)
  addBox(fridgeGroup, -0.05, 0.13, 0, 0.78, 0.1, 1.28, steelMat, true); // bottom deck (y: 0.08..0.18)
  // Interior illuminated shelf chamber strictly inside cavity
  addBox(fridgeGroup, 0.32, 1.12, 0, 0.04, 1.88, 1.28, ceramicWhiteMat);
  for (const sy of [0.56, 0.96, 1.36, 1.74]) {
    addBox(fridgeGroup, -0.03, sy, 0, 0.62, 0.02, 1.24, clearGlassMat);
  }
  // Stocked bottles & cartons seated squarely on shelves
  addCyl(fridgeGroup, 0.04, 1.09, -0.35, 0.055, 0.24, ceramicWhiteMat);
  addCyl(fridgeGroup, 0.04, 1.08, -0.18, 0.05, 0.22, tMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3 })));
  addBox(fridgeGroup, 0.05, 1.47, 0.24, 0.16, 0.2, 0.24, tMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4 })));
  addCyl(fridgeGroup, 0.04, 0.68, 0.3, 0.06, 0.22, herbMat);
  const fridgeInteriorGlowMat = tMat(
    new THREE.MeshBasicMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.0 })
  );
  const fridgeInteriorLight = addBox(fridgeGroup, 0.06, 2.035, 0, 0.08, 0.03, 0.96, fridgeInteriorGlowMat);

  // Left & Right Hinged French Doors (hinges cleanly in front of carcass at x=-0.49, z=±0.70)
  const fridgeDoorLeft = new THREE.Group();
  fridgeDoorLeft.position.set(-0.49, 1.12, -0.7);
  addBox(fridgeDoorLeft, 0, 0, 0.35, 0.06, 1.86, 0.66, steelMat, true);
  addBox(fridgeDoorLeft, -0.055, 0.06, 0.56, 0.026, 0.62, 0.03, brassMat); // bar handle
  addBox(fridgeDoorLeft, -0.038, 0.18, 0.32, 0.016, 0.36, 0.26, cabCharcoalMat); // recessed dispenser bezel
  const fridgeDispenserTex = tTex(makeControlPanelTexture('2°C', '#62dcff', 'ICE & WATER'));
  const fDisp = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(0.22, 0.32)),
    tMat(new THREE.MeshBasicMaterial({ map: fridgeDispenserTex }))
  );
  fDisp.rotation.y = -Math.PI / 2;
  fDisp.position.set(-0.049, 0.18, 0.32);
  fridgeDoorLeft.add(fDisp);
  fridgeGroup.add(fridgeDoorLeft);

  const fridgeDoorRight = new THREE.Group();
  fridgeDoorRight.position.set(-0.49, 1.12, 0.7);
  addBox(fridgeDoorRight, 0, 0, -0.35, 0.06, 1.86, 0.66, steelMat, true);
  addBox(fridgeDoorRight, -0.055, 0.06, -0.56, 0.026, 0.62, 0.03, brassMat);
  fridgeGroup.add(fridgeDoorRight);

  // --- SE BREAKFAST STATION & APPLIANCE 9: TOASTER (x: 20.35, z: 4.30) ---
  addBox(group, 21.0, 0.055, 4.32, 2.75, 0.09, 0.84, cabCharcoalMat);
  addBox(group, 21.0, 0.5, 4.34, 2.76, 0.8, 0.84, cabWalnutMat, true);
  addBox(group, 21.0, 0.93, 4.3, 2.84, 0.06, 0.92, marbleMat);
  createHingedDoor(group, 19.68, 0.48, 3.9, 0.64, 0.74, 0.035, 1, Math.PI * 0.42, 'z', cabSageDoorMat);
  createHingedDoor(group, 20.98, 0.48, 3.9, 0.64, 0.74, 0.035, -1, -Math.PI * 0.42, 'z', cabSageDoorMat);

  // Toaster body (x: 20.35, y: 0.96, z: 4.28)
  addBox(group, 20.35, 1.07, 4.28, 0.36, 0.22, 0.24, steelMat, true);
  addBox(group, 20.35, 1.182, 4.24, 0.26, 0.01, 0.04, blackGlassMat);
  addBox(group, 20.35, 1.182, 4.32, 0.26, 0.01, 0.04, blackGlassMat);
  const toastSlices = new THREE.Group();
  toastSlices.position.set(20.35, 1.2, 4.28);
  addBox(toastSlices, 0, 0, -0.04, 0.2, 0.12, 0.024, toastMat);
  addBox(toastSlices, 0, 0, 0.04, 0.2, 0.12, 0.024, toastMat);
  group.add(toastSlices);
  const toasterLever = addBox(group, 20.54, 1.12, 4.28, 0.05, 0.025, 0.04, brassMat);
  const toasterLedMat = tMat(new THREE.MeshBasicMaterial({ color: 0xff6b35 }));
  const toasterLed = addBox(group, 20.35, 1.04, 4.155, 0.04, 0.02, 0.015, toasterLedMat);
  toasterLed.visible = false;

  // Espresso & Mug station beside toaster (x: 21.65, z: 4.30)
  addBox(group, 21.65, 1.18, 4.36, 0.42, 0.44, 0.36, cabCharcoalMat, true);
  addBox(group, 21.65, 1.14, 4.17, 0.3, 0.32, 0.04, steelMat);
  addCyl(group, 21.58, 1.01, 4.12, 0.04, 0.09, ceramicWhiteMat);
  addCyl(group, 21.74, 1.01, 4.12, 0.04, 0.09, ceramicWhiteMat);

  // ==================== 6. SW TALL MODULAR PANTRY & GLASS CHINA CABINET ====================
  addBox(group, 12.8, 0.055, 4.32, 3.1, 0.09, 0.84, cabCharcoalMat);
  addBox(group, 12.8, 0.5, 4.34, 3.1, 0.8, 0.84, cabWalnutMat, true);
  addBox(group, 12.8, 0.93, 4.3, 3.16, 0.06, 0.92, marbleMat);
  // Lower hinged pantry doors (x: 11.25..14.35, z: 3.90)
  createHingedDoor(group, 11.3, 0.48, 3.9, 0.72, 0.74, 0.035, 1, Math.PI * 0.42, 'z', cabSageDoorMat);
  createHingedDoor(group, 12.78, 0.48, 3.9, 0.72, 0.74, 0.035, -1, -Math.PI * 0.42, 'z', cabSageDoorMat);
  createHingedDoor(group, 12.84, 0.48, 3.9, 0.72, 0.74, 0.035, 1, Math.PI * 0.42, 'z', cabSageDoorMat);
  createHingedDoor(group, 14.32, 0.48, 3.9, 0.72, 0.74, 0.035, -1, -Math.PI * 0.42, 'z', cabSageDoorMat);

  // Upper Glass Crockery Display Cabinet (y: 1.85..2.98)
  addBox(group, 12.8, 2.42, 4.5, 3.04, 1.12, 0.46, cabCharcoalMat, true);
  addBox(group, 12.8, 2.35, 4.46, 2.86, 0.03, 0.36, cabWalnutMat);
  addCyl(group, 12.1, 2.44, 4.46, 0.14, 0.05, ceramicWhiteMat);
  addCyl(group, 12.5, 2.44, 4.46, 0.14, 0.08, brassMat);
  addCyl(group, 13.3, 2.48, 4.46, 0.07, 0.24, tMat(new THREE.MeshStandardMaterial({ color: 0x2f6336, roughness: 0.3 })));
  createHingedDoor(group, 11.34, 2.42, 4.26, 0.72, 1.04, 0.035, 1, Math.PI * 0.4, 'z', cabWalnutMat, true);
  createHingedDoor(group, 12.78, 2.42, 4.26, 0.72, 1.04, 0.035, -1, -Math.PI * 0.4, 'z', cabWalnutMat, true);
  createHingedDoor(group, 12.84, 2.42, 4.26, 0.72, 1.04, 0.035, 1, Math.PI * 0.4, 'z', cabWalnutMat, true);
  createHingedDoor(group, 14.28, 2.42, 4.26, 0.72, 1.04, 0.035, -1, -Math.PI * 0.4, 'z', cabWalnutMat, true);

  // Decorative Herb Planter & Culinary Art on West Wall
  addCyl(group, 11.65, 1.06, 4.25, 0.12, 0.2, ceramicWhiteMat);
  const herbLeaf = new THREE.Mesh(tGeo(new THREE.DodecahedronGeometry(0.16, 0)), herbMat);
  herbLeaf.position.set(11.65, 1.24, 4.25);
  group.add(herbLeaf);

  // ==================== 7. CENTER CARRARA WATERFALL ISLAND + BARSTOOLS ====================
  addBox(group, 17.5, 0.055, -1.0, 3.92, 0.09, 1.46, cabCharcoalMat);
  addBox(group, 17.5, 0.49, -1.0, 4.02, 0.78, 1.56, cabCharcoalMat, true);
  addBox(group, 17.5, 0.49, -1.795, 3.8, 0.74, 0.03, cabWalnutMat);
  addBox(group, 17.5, 0.49, -0.205, 3.8, 0.74, 0.03, cabWalnutMat);
  // Overhanging Carrara Marble Waterfall Top + Brass Fillet (zero overlap)
  addBox(group, 17.5, 0.89, -1.0, 4.08, 0.02, 1.66, brassMat);
  addBox(group, 17.5, 0.94, -1.0, 4.2, 0.08, 1.78, marbleMat, true);
  addBox(group, 15.42, 0.455, -1.0, 0.06, 0.89, 1.78, marbleMat, true);
  addBox(group, 19.58, 0.455, -1.0, 0.06, 0.89, 1.78, marbleMat, true);

  // Luxury Brass & Leather Barstools neatly along south island overhang (inside col_kitchen_island footprint!)
  for (const sx of [16.3, 17.5, 18.7]) {
    addCyl(group, sx, 0.34, -0.14, 0.035, 0.66, brassMat);
    addCyl(group, sx, 0.032, -0.14, 0.18, 0.04, darkSteelMat);
    addCyl(group, sx, 0.69, -0.14, 0.21, 0.08, cabCharcoalMat, true);
  }

  // Island Culinary Prep Props (Cutting board, Knife block, Bowl)
  addBox(group, 16.4, 0.995, -1.02, 0.64, 0.03, 0.42, woodBoardMat);
  addBox(group, 16.0, 1.11, -1.35, 0.18, 0.24, 0.16, woodBoardMat, true);
  addBox(group, 16.0, 1.24, -1.35, 0.02, 0.12, 0.06, steelMat);
  addCyl(group, 18.5, 1.03, -0.95, 0.22, 0.1, ceramicWhiteMat);

  // ==================== 8. KITCHEN WALL LIGHT SWITCH & CEILING PENDANTS ====================
  // Tactile Brass & Obsidian Wall Light Switch right inside West Entrance (x: 11.24, y: 1.38, z: -3.15)
  addBox(group, 11.24, 1.38, -3.15, 0.03, 0.22, 0.16, brassMat);
  addBox(group, 11.255, 1.38, -3.15, 0.02, 0.16, 0.1, cabCharcoalMat);
  const switchRocker = addBox(group, 11.27, 1.38, -3.15, 0.025, 0.07, 0.04, ceramicWhiteMat);
  const switchLedMat = tMat(new THREE.MeshBasicMaterial({ color: 0xf6d17c }));
  const switchLed = addBox(group, 11.268, 1.44, -3.15, 0.015, 0.015, 0.03, switchLedMat);

  // Suspended Island Linear Brass Pendant Fixture (y: 2.75..3.52 — above player height!)
  const pendantMat = tMat(new THREE.MeshBasicMaterial({ color: 0xdfb97a }));
  addBox(group, 17.5, 3.55, -1.0, 2.8, 0.06, 0.16, cabCharcoalMat);
  for (const px of [16.3, 17.5, 18.7]) {
    addCyl(group, px, 3.16, -1.0, 0.012, 0.76, brassMat);
    addCyl(group, px, 2.76, -1.0, 0.13, 0.16, brassMat);
    const bulb = new THREE.Mesh(tGeo(new THREE.SphereGeometry(0.11, 10, 10)), pendantMat);
    bulb.position.set(px, 2.66, -1.0);
    group.add(bulb);
  }

  // Dedicated Kitchen PointLight (non-shadow-casting for smooth mobile FPS!)
  const kitchenPointLight = new THREE.PointLight(0xffcf94, 4.8, 13, 1.8);
  kitchenPointLight.position.set(17.5, 3.35, -1.0);
  group.add(kitchenPointLight);

  // Subtle ambient floor wash pool (toggled smoothly with lights!)
  const lightPoolMat = tMat(
    new THREE.MeshBasicMaterial({
      map: textures.lightPool,
      color: 0xffcc88,
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
  );
  const lightPool = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(12.2, 11.2)), lightPoolMat);
  lightPool.rotation.x = -Math.PI / 2;
  lightPool.position.set(17.5, 0.062, -1.0);
  lightPool.renderOrder = 8;
  group.add(lightPool);

  // ==================== 9. FOCUSED FLOOR HIGHLIGHT RING ====================
  const focusRingMat = tMat(
    new THREE.MeshBasicMaterial({
      color: 0xf6d17c,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    })
  );
  const focusRing = new THREE.Mesh(tGeo(new THREE.RingGeometry(0.45, 0.62, 24)), focusRingMat);
  focusRing.rotation.x = -Math.PI / 2;
  focusRing.position.set(17.5, 0.085, -1.0);
  focusRing.renderOrder = 33;
  focusRing.visible = false;
  group.add(focusRing);

  // ==================== 10. ASYNC LOAD VETTED CULINARY PROPS FROM Jeunchi/THEKITCHEN ====================
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('/assets/draco/');
  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);

  const groundGlbProp = (
    source: THREE.Object3D | undefined,
    targetX: number,
    surfaceY: number,
    targetZ: number,
    targetMaxDim: number,
    rotY = 0
  ) => {
    if (!source) return;
    const obj = source.clone(true);
    obj.position.set(0, 0, 0);
    obj.rotation.set(0, rotY, 0);
    obj.scale.set(1, 1, 1);
    obj.updateMatrixWorld(true);

    const rawBox = new THREE.Box3().setFromObject(obj);
    if (rawBox.isEmpty()) return;
    const size = rawBox.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 1e-4);
    const s = targetMaxDim / maxDim;
    obj.scale.setScalar(s);
    obj.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(obj);
    const center = scaledBox.getCenter(new THREE.Vector3());
    obj.position.set(
      targetX - center.x,
      surfaceY - scaledBox.min.y,
      targetZ - center.z
    );

    obj.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = !isSoftwareGl;
        mesh.receiveShadow = true;
        if (mesh.geometry) disposables.push(mesh.geometry);
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => disposables.push(m));
        } else if (mesh.material) {
          disposables.push(mesh.material);
        }
      }
    });
    group.add(obj);
  };

  gltfLoader.load(
    '/assets/kitchen/kitchen.glb',
    (gltf) => {
      if (disposed) return;
      const root = gltf.scene;
      // Place curated culinary props from THEKITCHEN cleanly onto island, stove & corner
      groundGlbProp(root.getObjectByName('Pan'), 21.85, 1.018, -6.12, 0.48, Math.PI * 0.15);
      groundGlbProp(root.getObjectByName('Plate-01'), 17.25, 0.986, -0.72, 0.34, 0);
      groundGlbProp(root.getObjectByName('Plate-02'), 17.95, 0.986, -0.72, 0.34, 0.4);
      groundGlbProp(root.getObjectByName('Fork'), 17.0, 0.986, -0.72, 0.24, Math.PI * 0.5);
      groundGlbProp(root.getObjectByName('Spoon'), 18.2, 0.986, -0.72, 0.24, Math.PI * 0.5);
      groundGlbProp(root.getObjectByName('Strawberry'), 18.42, 1.084, -0.92, 0.16, 0.3);
      groundGlbProp(root.getObjectByName('Mango'), 18.58, 1.084, -0.98, 0.19, -0.4);
      groundGlbProp(root.getObjectByName('Ham'), 16.4, 1.014, -1.02, 0.28, 0.2);
      groundGlbProp(root.getObjectByName('Trash'), 11.45, 0.006, -5.22, 0.66, 0);
      dracoLoader.dispose();
    },
    undefined,
    () => {
      dracoLoader.dispose();
    }
  );

  // ==================== 11. ANIMATION & INTERACTIVE STATE ====================
  let fridgeProgress = 0;
  let cabinetProgress = 0;
  let tapProgress = 0;
  let toastProgress = 0;
  let lightLevel = 1;
  let highlightTarget: KitchenTargetId | null = null;

  const setState = (next: Partial<KitchenState>) => {
    Object.assign(state, next);
  };

  const toggleTarget = (targetId: KitchenTargetId): { targetId: KitchenTargetId; active: boolean } => {
    switch (targetId) {
      case 'kitchen_lights':
        state.lightsOn = !state.lightsOn;
        return { targetId, active: state.lightsOn };
      case 'kitchen_fridge':
        state.fridgeOpen = !state.fridgeOpen;
        return { targetId, active: state.fridgeOpen };
      case 'kitchen_cabinets':
        state.cabinetsOpen = !state.cabinetsOpen;
        return { targetId, active: state.cabinetsOpen };
      case 'kitchen_tap':
        state.tapOn = !state.tapOn;
        return { targetId, active: state.tapOn };
      case 'kitchen_stove':
        state.stoveOn = !state.stoveOn;
        return { targetId, active: state.stoveOn };
      case 'kitchen_microwave':
        state.microwaveOn = !state.microwaveOn;
        return { targetId, active: state.microwaveOn };
      case 'kitchen_kettle':
        state.kettleOn = !state.kettleOn;
        return { targetId, active: state.kettleOn };
      case 'kitchen_toaster':
        state.toasterOn = !state.toasterOn;
        return { targetId, active: state.toasterOn };
      case 'kitchen_dishwasher':
        state.dishwasherOn = !state.dishwasherOn;
        return { targetId, active: state.dishwasherOn };
      case 'kitchen_purifier':
        state.purifierOn = !state.purifierOn;
        return { targetId, active: state.purifierOn };
    }
  };

  const setHighlight = (targetId: KitchenTargetId | null, pos?: { x: number; z: number }) => {
    highlightTarget = targetId;
    if (!targetId) {
      focusRing.visible = false;
      return;
    }
    if (pos) {
      focusRing.position.set(pos.x, 0.085, pos.z);
      focusRing.visible = true;
      return;
    }
    const spec = KITCHEN_INTERACTABLES.find((k) => k.id === targetId);
    if (spec) {
      focusRing.position.set(spec.x, 0.085, spec.z);
      focusRing.visible = true;
    }
  };

  const animate = (time: number, dt: number) => {
    // Smooth hinged door damping
    fridgeProgress = THREE.MathUtils.damp(fridgeProgress, state.fridgeOpen ? 1 : 0, 8.5, dt);
    fridgeDoorLeft.rotation.y = -fridgeProgress * Math.PI * 0.5;
    fridgeDoorRight.rotation.y = fridgeProgress * Math.PI * 0.5;
    fridgeInteriorGlowMat.opacity = fridgeProgress * 0.85;
    fridgeInteriorLight.visible = fridgeProgress > 0.04;

    cabinetProgress = THREE.MathUtils.damp(cabinetProgress, state.cabinetsOpen ? 1 : 0, 8.0, dt);
    for (const d of cabinetDoorPivots) {
      d.pivot.rotation.y = cabinetProgress * d.openAngle;
    }

    // Water tap lever & animated stream
    tapProgress = THREE.MathUtils.damp(tapProgress, state.tapOn ? 1 : 0, 12, dt);
    tapLeverPivot.rotation.z = -tapProgress * 0.52;
    const waterActive = tapProgress > 0.08;
    waterStream.visible = waterActive;
    waterRipple.visible = waterActive;
    if (waterActive) {
      const pulse = 0.88 + Math.sin(time * 22) * 0.14;
      waterStream.scale.set(tapProgress * pulse, tapProgress, tapProgress * pulse);
      const rip = 0.45 + ((time * 1.9) % 1) * 0.8;
      waterRipple.scale.setScalar(rip);
      waterStreamMat.opacity = Math.min(0.75, tapProgress * 0.72);
    }

    // Gas stove burners flicker + chimney hood task light boost
    for (let i = 0; i < burnerFlames.length; i++) {
      const m = burnerFlames[i];
      m.visible = state.stoveOn;
      if (state.stoveOn) {
        const f = 0.9 + Math.sin(time * 19 + i * 1.7) * 0.14;
        m.scale.set(f, f, f);
      }
    }

    // Microwave glow & pulse
    mwCavityGlow.visible = state.microwaveOn;
    if (state.microwaveOn) {
      mwGlowMat.opacity = 0.45 + Math.sin(time * 8) * 0.14;
    }

    // Electric kettle ring & rising steam
    kettleRing.visible = state.kettleOn;
    for (let i = 0; i < steamPuffs.length; i++) {
      const puff = steamPuffs[i];
      puff.visible = state.kettleOn;
      if (state.kettleOn) {
        const cycle = (time * 0.85 + i * 0.33) % 1;
        puff.position.y = 1.3 + cycle * 0.52;
        puff.scale.setScalar(0.6 + cycle * 1.15);
      }
    }

    // Toaster lever & popping toast slices
    toastProgress = THREE.MathUtils.damp(toastProgress, state.toasterOn ? 1 : 0, 14, dt);
    toasterLever.position.y = 1.13 - toastProgress * 0.08;
    toastSlices.position.y = 1.21 - toastProgress * 0.085;
    toasterLed.visible = state.toasterOn;

    // Dishwasher wash LED & Purifier dispensing stream
    dwLed.visible = state.dishwasherOn;
    if (state.dishwasherOn) {
      dwLedMat.color.setHex(Math.sin(time * 4) > 0 ? 0x3ef0c7 : 0x1e7a66);
    }
    purifierStream.visible = state.purifierOn;
    purifierLedMat.color.setHex(state.purifierOn ? 0x62e8ff : 0x1d70a2);

    // Kitchen ceiling, pendant, under-cabinet LEDs & light pool
    lightLevel = THREE.MathUtils.damp(lightLevel, state.lightsOn ? 1 : 0, 10, dt);
    kitchenPointLight.intensity = 0.35 + lightLevel * 4.45;
    lightPoolMat.opacity = lightLevel * 0.07;
    lightPool.visible = lightLevel > 0.01;
    pendantMat.color.setHex(state.lightsOn ? 0xdfb97a : 0x3b4048);
    underCabLedMat.color.setHex(state.lightsOn ? 0xd8b274 : 0x2c3038);
    hoodLedMat.color.setHex(state.lightsOn || state.stoveOn ? 0xd8b274 : 0x2c3038);
    nwUnderLed.visible = state.lightsOn;
    neUnderLed.visible = state.lightsOn;
    neUnderLedR.visible = state.lightsOn;
    hoodLed.visible = state.lightsOn || state.stoveOn;
    switchRocker.rotation.z = state.lightsOn ? 0.22 : -0.22;
    switchLedMat.color.setHex(state.lightsOn ? 0xf6d17c : 0x4d5866);

    if (highlightTarget && focusRing.visible) {
      focusRingMat.opacity = 0.65 + Math.sin(time * 5.2) * 0.22;
      focusRing.scale.setScalar(1.0 + Math.sin(time * 4.2) * 0.06);
    }
  };

  return {
    group,
    state,
    setState,
    toggleTarget,
    setHighlight,
    animate,
    dispose: () => {
      disposed = true;
      dracoLoader.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
