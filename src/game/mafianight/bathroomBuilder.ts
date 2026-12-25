/**
 * Modern Residential Bathroom Suite (replaces Science Lab inside exact operations_room bounds:
 * X: 11..24, Z: -22..-7, floorY: 0, ceilingY: 3.8).
 *
 * Does NOT modify floor geometry, floor texture, walls, doors, or room dimensions.
 *
 * Extracted 3D GLB Asset Attribution (via https://github.com/ErfanMo77/gltf-research-scenes):
 * - Contemporary Bathroom (bathtub, vanity_mirror, shelves_soap, pendant_light, bath_art): Mareck (CC0)
 * - Victorian Style House (toilet): MrChimp2313 (CC0)
 * - Salle de bain (soap_dispenser, towel_rack, pedal_bin): nacimus (CC-BY 3.0)
 * - The Grey & White Room (potted_plant): Wig42 (CC-BY 3.0)
 * Custom PBR elements modeled directly here: walk-in glass shower enclosure, rainfall showerhead
 * & mixer valve, two walnut/charcoal linen storage cabinets, wall light switches, and concealed
 * estate utility panels for Circle/Resistance objectives.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  BATHROOM_INTERACTABLES,
  DEFAULT_BATHROOM_STATE,
} from '../../../shared/mafiaNight/mansionLayout';
import type { BathroomState, BathroomTargetId } from '../../../shared/mafiaNight/types';
import type { ProceduralTextures } from './textures';

export interface BathroomBuildResult {
  group: THREE.Group;
  state: BathroomState;
  setState: (next: Partial<BathroomState>) => void;
  toggleTarget: (targetId: BathroomTargetId) => { targetId: BathroomTargetId; active: boolean };
  setHighlight: (targetId: BathroomTargetId | null, pos?: { x: number; z: number }) => void;
  animate: (time: number, dt: number) => void;
  dispose: () => void;
}

export const BATHROOM_POSES = {
  tubSit: { x: 21.5, y: 0.22, z: -20.1, yaw: Math.PI / 2 },
  tubExit: { x: 21.5, y: 0, z: -18.25, yaw: Math.PI },
  showerStand: { x: 12.65, y: 0, z: -19.85, yaw: Math.PI },
  showerExit: { x: 16.05, y: 0, z: -18.5, yaw: Math.PI / 2 },
};

function makePanelTexture(title: string, subtitle: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0c1219';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 120);
  ctx.fillStyle = accent;
  ctx.font = '700 28px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 128, 48);
  ctx.fillStyle = '#b4c5d6';
  ctx.font = '600 16px sans-serif';
  ctx.fillText(subtitle, 128, 90);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function disposeObjectSubtree(root: THREE.Object3D): void {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry && !seenGeos.has(mesh.geometry)) {
      seenGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!m || seenMats.has(m)) continue;
      seenMats.add(m);
      const sm = m as THREE.MeshStandardMaterial;
      sm.map?.dispose();
      sm.normalMap?.dispose();
      sm.roughnessMap?.dispose();
      sm.metalnessMap?.dispose();
      sm.emissiveMap?.dispose();
      m.dispose();
    }
  });
}

export function buildBathroomSuite(
  textures: ProceduralTextures,
  isSoftwareGl: boolean
): BathroomBuildResult {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const loadedRoots: THREE.Object3D[] = [];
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

  const state: BathroomState = { ...DEFAULT_BATHROOM_STATE };

  // ==================== SHARED PBR BATHROOM MATERIALS ====================
  const unitBox = tGeo(new THREE.BoxGeometry(1, 1, 1));
  const unitCyl = tGeo(new THREE.CylinderGeometry(1, 1, 1, 16));

  const chromeMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0xe4e9f0, roughness: 0.14, metalness: 0.94 })
  );
  const brushedNickelMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0xb6bec8, roughness: 0.28, metalness: 0.85 })
  );
  const goldTrimMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0xd4a454, roughness: 0.26, metalness: 0.84 })
  );
  const walnutMat = tMat(
    new THREE.MeshStandardMaterial({ map: textures.walnutWood, color: 0x6c4c38, roughness: 0.46, metalness: 0.08 })
  );
  const charcoalCabMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0x242a33, roughness: 0.42, metalness: 0.2 })
  );
  const stoneTrimMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0xd8d6d0, roughness: 0.34, metalness: 0.04 })
  );
  const marbleWallMat = tMat(
    new THREE.MeshStandardMaterial({ map: textures.kitchenMarble, color: 0xdad8d2, roughness: 0.32, metalness: 0.06 })
  );
  const trayStoneMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0xc2c6cc, roughness: 0.48, metalness: 0.05 })
  );
  const showerGlassMat = tMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdcf2fa,
      transparent: true,
      opacity: isSoftwareGl ? 0.28 : 0.24,
      roughness: 0.06,
      metalness: 0.1,
      ior: 1.52,
      clearcoat: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const waterMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0x7fd8f5,
      emissive: 0x165e7a,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.72,
      roughness: 0.08,
      metalness: 0.14,
      depthWrite: false,
    })
  );
  const streamMat = tMat(
    new THREE.MeshBasicMaterial({
      color: 0xc8f0ff,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    })
  );
  const steamMat = tMat(
    new THREE.MeshBasicMaterial({
      color: 0xeaf6ff,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    })
  );
  const ledStripMat = tMat(
    new THREE.MeshBasicMaterial({ color: 0xffe6ba })
  );
  const pendantBulbMat = tMat(
    new THREE.MeshBasicMaterial({ color: 0xffefc9 })
  );
  const switchPlateMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.35, metalness: 0.4 })
  );
  const switchLedMat = tMat(
    new THREE.MeshBasicMaterial({ color: 0x9ce7ff })
  );
  const ceramicWhiteMat = tMat(
    new THREE.MeshStandardMaterial({ color: 0xeeece6, roughness: 0.24, metalness: 0.05 })
  );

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

  // ==================== 1. LOAD REAL GITHUB GLB MODELS ====================
  const loader = new GLTFLoader();

  const mountGlb = (
    url: string,
    opts: {
      x: number;
      y: number;
      z: number;
      rotY?: number;
      scale?: number;
      groundY?: number;
      castShadow?: boolean;
      skipNames?: RegExp;
    }
  ) => {
    loader.load(
      url,
      (gltf) => {
        if (disposed) {
          disposeObjectSubtree(gltf.scene);
          return;
        }
        const root = gltf.scene;
        const s = opts.scale ?? 1;
        root.scale.setScalar(s);
        root.rotation.y = opts.rotY ?? 0;

        root.traverse((obj) => {
          if (opts.skipNames && opts.skipNames.test(obj.name)) {
            obj.visible = false;
            return;
          }
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = Boolean(opts.castShadow) && !isSoftwareGl;
          mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            const sm = mat as THREE.MeshStandardMaterial;
            if (!sm) continue;
            if (sm.map) sm.map.colorSpace = THREE.SRGBColorSpace;
            // Make mirror meshes crisp & reflective under RoomEnvironment
            if (/mirror/i.test(obj.name) || /mirror/i.test(sm.name || '')) {
              sm.color.setHex(0xdce7ef);
              sm.metalness = 0.96;
              sm.roughness = 0.06;
            }
            sm.needsUpdate = true;
          }
        });

        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const groundY = opts.groundY ?? opts.y;
        const shiftY = Number.isFinite(box.min.y) ? groundY - box.min.y : 0;
        root.position.set(opts.x, shiftY, opts.z);

        group.add(root);
        loadedRoots.push(root);
      },
      undefined,
      () => {
        // Non-fatal: keep scene stable if a single GLB fails to load
      }
    );
  };

  // Modern freestanding bathtub (NE corner, long axis along X, facing south)
  mountGlb('/assets/bathroom/bathtub.glb', {
    x: 21.5,
    y: 0,
    z: -20.1,
    rotY: Math.PI,
    scale: 1.38,
    groundY: 0,
    castShadow: true,
  });

  // Double vanity with twin marble basins, chrome faucets, mirror & small decor pots (SW wall, facing north)
  mountGlb('/assets/bathroom/vanity_mirror.glb', {
    x: 13.4,
    y: 0.24,
    z: -7.66,
    rotY: Math.PI,
    scale: 1.22,
    groundY: 0.24,
    castShadow: true,
    skipNames: /Camera/i,
  });

  // Soap dispenser sitting cleanly on west edge of the vanity counter (countertop ~0.91m)
  mountGlb('/assets/bathroom/soap_dispenser.glb', {
    x: 12.22,
    y: 0.91,
    z: -7.68,
    rotY: 0.35,
    scale: 1.0,
    groundY: 0.91,
  });

  // Modern toilet against East wall facing West (+X tank against wall)
  mountGlb('/assets/bathroom/toilet.glb', {
    x: 23.22,
    y: 0,
    z: -9.6,
    rotY: 0,
    scale: 1.12,
    groundY: 0,
    castShadow: true,
  });

  // Pedal waste bin beside toilet
  mountGlb('/assets/bathroom/pedal_bin.glb', {
    x: 23.26,
    y: 0,
    z: -8.52,
    rotY: Math.PI / 2,
    scale: 0.95,
    groundY: 0,
    castShadow: true,
  });

  // Wall-mounted towel rack with plush towels along East wall near bathtub
  mountGlb('/assets/bathroom/towel_rack.glb', {
    x: 23.62,
    y: 1.1,
    z: -18.0,
    rotY: Math.PI,
    scale: 1.0,
    groundY: 1.05,
  });

  // Twin metal bathroom shelves with gold soap/lotion bottles along West wall above cabinet
  mountGlb('/assets/bathroom/shelves_soap.glb', {
    x: 11.34,
    y: 1.54,
    z: -11.2,
    rotY: Math.PI / 2,
    scale: 0.95,
    groundY: 1.54,
  });

  // Framed botanical bathroom artwork above bathtub on North wall
  mountGlb('/assets/bathroom/bath_art.glb', {
    x: 21.5,
    y: 1.65,
    z: -21.72,
    rotY: 0,
    scale: 2.65,
    groundY: 1.62,
  });

  // Two contemporary pendant light fixtures (vanity & bathtub spa zones)
  mountGlb('/assets/bathroom/pendant_light.glb', {
    x: 13.4,
    y: 2.86,
    z: -8.0,
    scale: 1.0,
    groundY: 2.82,
  });
  mountGlb('/assets/bathroom/pendant_light.glb', {
    x: 21.5,
    y: 2.86,
    z: -20.1,
    scale: 1.0,
    groundY: 2.82,
  });

  // Decorative potted plant near bathtub & towel rack corner (from repository living-room scene)
  mountGlb('/assets/interior/potted_plant.glb', {
    x: 23.08,
    y: 0,
    z: -18.18,
    rotY: -0.6,
    scale: 1.08,
    groundY: 0,
    castShadow: true,
  });

  // Small extra soap/lotion dispenser inside walk-in shower corner shelf
  mountGlb('/assets/bathroom/soap_dispenser.glb', {
    x: 11.55,
    y: 1.16,
    z: -21.42,
    rotY: 0.8,
    scale: 0.92,
    groundY: 1.16,
  });

  // ==================== 2. CUSTOM PBR WALK-IN GLASS SHOWER (NW CORNER) ====================
  // Occupies X: 11.24..15.20, Z: -21.76..-17.68 (open entry along East X=15.16, Z=-19.35..-17.68)
  // Low stone shower curb/tray (sits cleanly above existing deck_steel floor at y=0 without replacing it)
  addBox(group, 13.2, 0.04, -19.72, 3.88, 0.08, 4.02, trayStoneMat);
  // Subtle linear brushed-steel floor drain strip
  addBox(group, 12.6, 0.084, -21.15, 1.85, 0.008, 0.14, brushedNickelMat);
  // Marble accent wet-wall panels inside the shower alcove (North & West interior faces only)
  addBox(group, 13.2, 1.48, -21.75, 3.88, 2.88, 0.04, marbleWallMat);
  addBox(group, 11.26, 1.48, -19.72, 0.04, 2.88, 4.02, marbleWallMat);

  // Corner shower soap ledge on West wall
  addBox(group, 11.52, 1.12, -21.38, 0.46, 0.06, 0.56, stoneTrimMat, true);
  addBox(group, 11.52, 1.09, -21.38, 0.48, 0.02, 0.58, chromeMat);

  // Frameless glass partition panels (South glass & East glass, leaving clear walk-in entry)
  const southGlass = addBox(group, 12.62, 1.24, -17.68, 2.76, 2.34, 0.03, showerGlassMat);
  southGlass.renderOrder = 10;
  const eastGlass = addBox(group, 15.16, 1.24, -20.55, 0.03, 2.34, 2.4, showerGlassMat);
  eastGlass.renderOrder = 10;
  // Sleek chrome top stabiliser rails & vertical U-channels
  addBox(group, 12.62, 2.42, -17.68, 2.8, 0.045, 0.06, chromeMat);
  addBox(group, 11.26, 1.24, -17.68, 0.06, 2.38, 0.07, chromeMat);
  addBox(group, 14.0, 1.24, -17.68, 0.055, 2.38, 0.07, chromeMat);
  addBox(group, 15.16, 2.42, -20.55, 0.06, 0.045, 2.42, chromeMat);
  addBox(group, 15.16, 1.24, -21.74, 0.07, 2.38, 0.06, chromeMat);
  addBox(group, 15.16, 1.24, -19.35, 0.06, 2.38, 0.055, chromeMat);
  // Subtle chrome door edge threshold rail on floor along East opening
  addBox(group, 15.16, 0.045, -18.52, 0.08, 0.07, 1.66, brushedNickelMat);

  // Overhead chrome rainfall showerhead + wall riser pipe + handheld wand + mixer valve
  addCyl(group, 12.6, 1.66, -21.66, 0.025, 1.56, chromeMat);
  addBox(group, 12.6, 2.42, -21.46, 0.045, 0.04, 0.42, chromeMat);
  addCyl(group, 12.6, 2.36, -21.25, 0.22, 0.032, chromeMat, true);
  // Thermostatic mixer valve plate & dial handles
  addBox(group, 12.6, 1.18, -21.7, 0.34, 0.14, 0.04, chromeMat);
  const showerKnob = addCyl(group, 12.5, 1.18, -21.65, 0.032, 0.06, brushedNickelMat);
  showerKnob.rotation.x = Math.PI / 2;
  const showerTempKnob = addCyl(group, 12.7, 1.18, -21.65, 0.032, 0.06, goldTrimMat);
  showerTempKnob.rotation.x = Math.PI / 2;
  // Handheld wand docked beside riser
  addCyl(group, 12.86, 1.38, -21.64, 0.018, 0.22, chromeMat);
  addCyl(group, 12.86, 1.5, -21.6, 0.038, 0.03, chromeMat);

  // Animated shower spray streaks (cone + 6 thin falling columns) & wet floor ripple
  const showerSprayGroup = new THREE.Group();
  showerSprayGroup.position.set(12.6, 2.33, -21.25);
  showerSprayGroup.visible = false;
  const sprayCone = new THREE.Mesh(
    tGeo(new THREE.CylinderGeometry(0.18, 0.46, 2.25, 12, 1, true)),
    tMat(
      new THREE.MeshBasicMaterial({
        color: 0xcdf2ff,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
  );
  sprayCone.position.y = -1.12;
  showerSprayGroup.add(sprayCone);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const drop = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.01, 0.014, 2.15, 6)), streamMat);
    drop.position.set(Math.cos(a) * 0.16, -1.1, Math.sin(a) * 0.16);
    showerSprayGroup.add(drop);
  }
  group.add(showerSprayGroup);

  const showerRipple = new THREE.Mesh(
    tGeo(new THREE.RingGeometry(0.14, 0.42, 20)),
    tMat(
      new THREE.MeshBasicMaterial({
        color: 0xccf2ff,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
  );
  showerRipple.rotation.x = -Math.PI / 2;
  showerRipple.position.set(12.6, 0.092, -21.25);
  showerRipple.visible = false;
  group.add(showerRipple);

  // ==================== 3. BATHTUB WATER FILL, GOOSENECK SPOUT & STEAM ====================
  // Marble accent wall panel behind bathtub
  addBox(group, 21.5, 1.38, -21.75, 3.6, 2.68, 0.035, marbleWallMat);

  // Freestanding chrome floor tub filler aligned with 'bathroom_tub_water' interactable
  addCyl(group, 20.16, 0.03, -19.72, 0.11, 0.06, chromeMat);
  addCyl(group, 20.16, 0.46, -19.72, 0.032, 0.86, chromeMat, true);
  addBox(group, 20.34, 0.86, -19.72, 0.36, 0.045, 0.045, chromeMat);
  const tubLever = addBox(group, 20.16, 0.91, -19.65, 0.03, 0.025, 0.11, goldTrimMat);

  // Falling tub water stream
  const tubStream = new THREE.Mesh(
    tGeo(new THREE.CylinderGeometry(0.022, 0.028, 0.62, 10)),
    streamMat
  );
  tubStream.position.set(20.5, 0.56, -19.72);
  tubStream.visible = false;
  group.add(tubStream);

  // Translucent rising bath water plane sitting snugly inside bathtub.glb cavity
  const tubWaterGeo = tGeo(new THREE.PlaneGeometry(1.92, 0.78));
  tubWaterGeo.rotateX(-Math.PI / 2);
  const tubWaterPlane = new THREE.Mesh(tubWaterGeo, waterMat);
  tubWaterPlane.position.set(21.5, 0.36, -20.1);
  tubWaterPlane.visible = false;
  group.add(tubWaterPlane);

  // Soft rising steam puffs for warm bath / hot shower ambiance
  const steamGeo = tGeo(new THREE.SphereGeometry(0.24, 10, 8));
  const tubSteamPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(steamGeo, steamMat);
    p.position.set(20.95 + i * 0.55, 0.85, -20.1 + (i % 2 === 0 ? -0.1 : 0.1));
    p.visible = false;
    group.add(p);
    tubSteamPuffs.push(p);
  }
  const showerSteamPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(steamGeo, steamMat);
    p.position.set(12.2 + i * 0.4, 1.45, -20.6 + (i % 2 === 0 ? -0.25 : 0.25));
    p.visible = false;
    group.add(p);
    showerSteamPuffs.push(p);
  }

  // ==================== 4. DOUBLE VANITY UNDER-GLOW, WALL ACCENT & WATER STREAMS ====================
  // Subtle marble splashback behind vanity & warm backlit halo strip beneath floating cabinet
  addBox(group, 13.4, 1.18, -7.25, 3.05, 1.0, 0.03, marbleWallMat);
  const vanityUnderLed = addBox(group, 13.4, 0.21, -7.52, 2.75, 0.025, 0.05, ledStripMat);

  // Animated twin sink faucet water streams aligned with vanity_mirror.glb spouts
  const sinkStreamGeo = tGeo(new THREE.CylinderGeometry(0.012, 0.016, 0.28, 8));
  const sinkStreamLeft = new THREE.Mesh(sinkStreamGeo, streamMat);
  sinkStreamLeft.position.set(12.83, 1.03, -7.66);
  sinkStreamLeft.visible = false;
  group.add(sinkStreamLeft);
  const sinkStreamRight = new THREE.Mesh(sinkStreamGeo, streamMat);
  sinkStreamRight.position.set(14.05, 1.03, -7.66);
  sinkStreamRight.visible = false;
  group.add(sinkStreamRight);

  // Toilet flush swirl indicator ring inside toilet bowl area
  const flushRing = new THREE.Mesh(
    tGeo(new THREE.RingGeometry(0.05, 0.14, 16)),
    tMat(
      new THREE.MeshBasicMaterial({
        color: 0x8be2ff,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
  );
  flushRing.rotation.x = -Math.PI / 2;
  flushRing.position.set(23.02, 0.48, -9.6);
  flushRing.visible = false;
  group.add(flushRing);

  // ==================== 5. CUSTOM STORAGE CABINETS (WEST & SOUTH-EAST) ====================
  // West low linen cabinet beneath shelves_soap.glb (aligned with col_bath_storage_west)
  addBox(group, 11.58, 0.65, -11.2, 0.68, 1.3, 1.54, charcoalCabMat, true);
  addBox(group, 11.58, 1.32, -11.2, 0.72, 0.06, 1.58, stoneTrimMat);
  // Slatted walnut double doors & brass handles
  addBox(group, 11.93, 0.65, -11.56, 0.03, 1.12, 0.68, walnutMat);
  addBox(group, 11.93, 0.65, -10.84, 0.03, 1.12, 0.68, walnutMat);
  addBox(group, 11.96, 0.68, -11.28, 0.025, 0.24, 0.025, goldTrimMat);
  addBox(group, 11.96, 0.68, -11.12, 0.025, 0.24, 0.025, goldTrimMat);

  // South-East tall slatted linen storage cabinet (aligned with col_bath_storage_south)
  addBox(group, 20.55, 1.02, -7.6, 1.52, 2.04, 0.62, charcoalCabMat, true);
  addBox(group, 20.55, 2.06, -7.6, 1.56, 0.05, 0.66, walnutMat);
  addBox(group, 20.17, 1.02, -7.92, 0.68, 1.88, 0.035, walnutMat);
  addBox(group, 20.93, 1.02, -7.92, 0.68, 1.88, 0.035, walnutMat);
  addBox(group, 20.47, 1.04, -7.95, 0.025, 0.36, 0.025, goldTrimMat);
  addBox(group, 20.63, 1.04, -7.95, 0.025, 0.36, 0.025, goldTrimMat);
  // Crisp folded cream bath towels resting atop cabinet
  addBox(group, 20.22, 2.13, -7.6, 0.42, 0.09, 0.32, ceramicWhiteMat);
  addBox(group, 20.22, 2.22, -7.6, 0.38, 0.08, 0.28, trayStoneMat);

  // ==================== 6. CONCEALED ESTATE PANELS (CIRCLE / RESISTANCE OBJECTIVES) ====================
  // Aligned with ops_dashboard (19.35, -21.1) and ops_sabotage_relay (23.1, -12.0)
  const serviceTex = tTex(makePanelTexture('ESTATE CTRL', 'CONCEALED PANEL', '#63d8ff'));
  addBox(group, 19.35, 1.25, -21.66, 0.78, 0.64, 0.14, charcoalCabMat, true);
  const serviceScreen = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(0.64, 0.32)),
    tMat(new THREE.MeshBasicMaterial({ map: serviceTex }))
  );
  serviceScreen.position.set(19.35, 1.28, -21.58);
  group.add(serviceScreen);

  const relayTex = tTex(makePanelTexture('RELAY 04', 'UTILITY ROUTING', '#f0be62'));
  addBox(group, 23.66, 1.15, -12.0, 0.14, 0.62, 0.76, charcoalCabMat, true);
  const relayScreen = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(0.62, 0.31)),
    tMat(new THREE.MeshBasicMaterial({ map: relayTex }))
  );
  relayScreen.rotation.y = -Math.PI / 2;
  relayScreen.position.set(23.58, 1.18, -12.0);
  group.add(relayScreen);

  // ==================== 7. WALL LIGHT SWITCHES, PENDANT GLOW & LIGHTING ====================
  const switchRockers: THREE.Mesh[] = [];
  const addLightSwitch = (x: number, y: number, z: number, rotY: number) => {
    const sg = new THREE.Group();
    sg.position.set(x, y, z);
    sg.rotation.y = rotY;
    addBox(sg, 0, 0, 0, 0.18, 0.24, 0.04, switchPlateMat);
    const rocker = addBox(sg, 0, 0.01, 0.025, 0.075, 0.11, 0.025, ceramicWhiteMat);
    addBox(sg, 0, -0.075, 0.024, 0.09, 0.018, 0.012, switchLedMat);
    group.add(sg);
    switchRockers.push(rocker);
  };
  addLightSwitch(11.24, 1.38, -12.85, Math.PI / 2);
  addLightSwitch(15.55, 1.38, -7.24, Math.PI);

  // Warm spa pendant bulb spheres aligned with pendant_light.glb fixtures
  const bulbGeo = tGeo(new THREE.SphereGeometry(0.065, 10, 8));
  const pendantBulbVanity = new THREE.Mesh(bulbGeo, pendantBulbMat);
  pendantBulbVanity.position.set(13.4, 2.86, -8.0);
  group.add(pendantBulbVanity);
  const pendantBulbTub = new THREE.Mesh(bulbGeo, pendantBulbMat);
  pendantBulbTub.position.set(21.5, 2.86, -20.1);
  group.add(pendantBulbTub);

  // Single non-shadow-casting warm-spa PointLight (mobile-friendly, replaces old Lab cyan light)
  const bathroomLight = new THREE.PointLight(0xeef6ff, 11.5, 19, 1.55);
  bathroomLight.position.set(17.4, 3.25, -14.8);
  group.add(bathroomLight);

  // Soft floor light pool tinted softly warm-cool spa white (toggled with lights)
  const lightPoolGeo = tGeo(new THREE.PlaneGeometry(11.6, 12.6));
  lightPoolGeo.rotateX(-Math.PI / 2);
  const lightPoolMat = tMat(
    new THREE.MeshBasicMaterial({
      color: 0xdcf1ff,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const lightPool = new THREE.Mesh(lightPoolGeo, lightPoolMat);
  lightPool.position.set(17.5, 0.025, -14.5);
  lightPool.renderOrder = 2;
  group.add(lightPool);

  // ==================== 8. INTERACTION FOCUS RING ====================
  const focusRingGeo = tGeo(new THREE.RingGeometry(0.55, 0.72, 24));
  focusRingGeo.rotateX(-Math.PI / 2);
  const focusRingMat = tMat(
    new THREE.MeshBasicMaterial({
      color: 0x8be6ff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    })
  );
  const focusRing = new THREE.Mesh(focusRingGeo, focusRingMat);
  focusRing.position.set(17.5, 0.09, -14.5);
  focusRing.renderOrder = 32;
  focusRing.visible = false;
  group.add(focusRing);

  // ==================== 9. STATE & ANIMATION ====================
  let highlightTarget: BathroomTargetId | null = null;
  let lightLevel = state.lightsOn ? 1 : 0;
  let tubWaterLevel = state.tubWaterOn ? 0.52 : 0;
  let showerProgress = state.showerWaterOn ? 1 : 0;
  let sinkProgress = state.sinkTapOn ? 1 : 0;
  let flushAnimProgress = 0;
  let lastFlushedAt = state.toiletFlushedAt;

  const setState = (next: Partial<BathroomState>) => {
    if (
      typeof next.toiletFlushedAt === 'number' &&
      next.toiletFlushedAt > lastFlushedAt
    ) {
      lastFlushedAt = next.toiletFlushedAt;
      flushAnimProgress = 1;
    }
    Object.assign(state, next);
  };

  const toggleTarget = (targetId: BathroomTargetId): { targetId: BathroomTargetId; active: boolean } => {
    switch (targetId) {
      case 'bathroom_lights':
        state.lightsOn = !state.lightsOn;
        return { targetId, active: state.lightsOn };
      case 'bathroom_tub_water':
        state.tubWaterOn = !state.tubWaterOn;
        return { targetId, active: state.tubWaterOn };
      case 'bathroom_shower_water':
        state.showerWaterOn = !state.showerWaterOn;
        return { targetId, active: state.showerWaterOn };
      case 'bathroom_sink':
        state.sinkTapOn = !state.sinkTapOn;
        return { targetId, active: state.sinkTapOn };
      case 'bathroom_toilet':
        state.toiletFlushedAt = Date.now();
        lastFlushedAt = state.toiletFlushedAt;
        flushAnimProgress = 1;
        return { targetId, active: true };
      case 'bathroom_tub': {
        const entering = !state.tubOccupantId;
        state.tubOccupantId = entering ? 'solo' : null;
        if (entering) state.tubWaterOn = true;
        return { targetId, active: entering };
      }
      case 'bathroom_shower': {
        const entering = !state.showerOccupantId;
        state.showerOccupantId = entering ? 'solo' : null;
        if (entering) state.showerWaterOn = true;
        return { targetId, active: entering };
      }
    }
  };

  const setHighlight = (targetId: BathroomTargetId | null, pos?: { x: number; z: number }) => {
    highlightTarget = targetId;
    if (!targetId) {
      focusRing.visible = false;
      return;
    }
    if (pos) {
      focusRing.position.set(pos.x, 0.09, pos.z);
      focusRing.visible = true;
      return;
    }
    const spec = BATHROOM_INTERACTABLES.find((b) => b.id === targetId);
    if (spec) {
      focusRing.position.set(spec.x, 0.09, spec.z);
      focusRing.visible = true;
    }
  };

  const animate = (time: number, dt: number) => {
    // Lights smooth dimming
    lightLevel = THREE.MathUtils.damp(lightLevel, state.lightsOn ? 1 : 0, 9.5, dt);
    bathroomLight.intensity = 0.7 + lightLevel * 10.8;
    lightPoolMat.opacity = lightLevel * 0.09;
    lightPool.visible = lightLevel > 0.01;
    pendantBulbMat.color.setHex(state.lightsOn ? 0xffefc9 : 0x3b424c);
    ledStripMat.color.setHex(state.lightsOn ? 0xffe6ba : 0x2c313a);
    vanityUnderLed.visible = state.lightsOn;
    switchLedMat.color.setHex(state.lightsOn ? 0x9ce7ff : 0x455260);
    for (const r of switchRockers) {
      r.rotation.x = state.lightsOn ? -0.22 : 0.22;
    }

    // Bathtub fill & stream
    const tubTarget = state.tubWaterOn ? 1 : state.tubOccupantId ? 0.85 : 0;
    tubWaterLevel = THREE.MathUtils.damp(tubWaterLevel, tubTarget, 2.2, dt);
    tubLever.rotation.x = THREE.MathUtils.damp(tubLever.rotation.x, state.tubWaterOn ? -0.42 : 0, 10, dt);
    tubStream.visible = state.tubWaterOn;
    if (state.tubWaterOn) {
      const pulse = 0.88 + Math.sin(time * 22) * 0.14;
      tubStream.scale.set(pulse, 1, pulse);
    }
    tubWaterPlane.visible = tubWaterLevel > 0.04;
    if (tubWaterPlane.visible) {
      tubWaterPlane.position.y = 0.28 + tubWaterLevel * 0.34 + Math.sin(time * 3.1) * 0.008;
      waterMat.opacity = 0.35 + tubWaterLevel * 0.4;
    }
    const tubSteamOn = state.tubWaterOn || Boolean(state.tubOccupantId);
    for (let i = 0; i < tubSteamPuffs.length; i++) {
      const puff = tubSteamPuffs[i];
      puff.visible = tubSteamOn;
      if (tubSteamOn) {
        const cycle = (time * 0.42 + i * 0.33) % 1;
        puff.position.y = 0.68 + cycle * 0.72;
        puff.scale.setScalar(0.75 + cycle * 1.1);
      }
    }

    // Shower spray, ripple & warm steam
    showerProgress = THREE.MathUtils.damp(showerProgress, state.showerWaterOn ? 1 : 0, 11, dt);
    const showerActive = showerProgress > 0.06;
    showerSprayGroup.visible = showerActive;
    showerRipple.visible = showerActive;
    if (showerActive) {
      showerSprayGroup.scale.set(0.95 + Math.sin(time * 18) * 0.06, showerProgress, 0.95 + Math.cos(time * 18) * 0.06);
      showerSprayGroup.rotation.y = time * 1.6;
      const rip = 0.55 + ((time * 2.1) % 1) * 0.95;
      showerRipple.scale.setScalar(rip);
    }
    for (let i = 0; i < showerSteamPuffs.length; i++) {
      const puff = showerSteamPuffs[i];
      puff.visible = showerActive;
      if (showerActive) {
        const cycle = (time * 0.38 + i * 0.33) % 1;
        puff.position.y = 1.15 + cycle * 0.95;
        puff.scale.setScalar(0.85 + cycle * 1.15);
      }
    }

    // Vanity twin faucet streams
    sinkProgress = THREE.MathUtils.damp(sinkProgress, state.sinkTapOn ? 1 : 0, 12, dt);
    const sinkActive = sinkProgress > 0.08;
    sinkStreamLeft.visible = sinkActive;
    sinkStreamRight.visible = sinkActive;
    if (sinkActive) {
      const p = 0.88 + Math.sin(time * 24) * 0.14;
      sinkStreamLeft.scale.set(p * sinkProgress, sinkProgress, p * sinkProgress);
      sinkStreamRight.scale.set(p * sinkProgress, sinkProgress, p * sinkProgress);
    }

    // Toilet flush swirl pulse
    if (flushAnimProgress > 0.01) {
      flushAnimProgress = Math.max(0, flushAnimProgress - dt * 0.7);
      flushRing.visible = true;
      const s = 0.65 + (1 - flushAnimProgress) * 1.25;
      flushRing.scale.setScalar(s);
      (flushRing.material as THREE.MeshBasicMaterial).opacity = flushAnimProgress * 0.75;
    } else {
      flushRing.visible = false;
    }

    // Highlight ring pulse
    if (highlightTarget && focusRing.visible) {
      focusRingMat.opacity = 0.62 + Math.sin(time * 5.0) * 0.22;
      focusRing.scale.setScalar(1.0 + Math.sin(time * 4.0) * 0.06);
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
      for (const r of loadedRoots) disposeObjectSubtree(r);
      loadedRoots.length = 0;
      for (const d of disposables) d.dispose();
    },
  };
}
