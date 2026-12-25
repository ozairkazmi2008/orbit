import * as THREE from 'three';
import {
  CORRIDOR_ZONES,
  COUNCIL_SEATS,
  DOOR_SPECS,
  INTERACTABLES,
  ROOM_ZONES,
  WALL_SEGMENTS,
} from '../../../shared/mafiaNight/mansionLayout';
import { BICYCLE_ROAD_SPEC } from '../../../shared/mafiaNight/bicyclePath';
import type { DoorState, GardenTimeOfDay } from '../../../shared/mafiaNight/types';
import { type BathroomBuildResult, buildBathroomSuite } from './bathroomBuilder';
import { type GardenSceneController, createGardenController } from './gardenBuilder';
import { buildInteriorProps } from './interiorPropsBuilder';
import { type KitchenBuildResult, buildKitchenSuite } from './kitchenBuilder';
import type { ProceduralTextures } from './textures';

export interface DoorVisual {
  id: string;
  specAxis: 'x' | 'z';
  leafWidth: number;
  leafLeft: THREE.Group;
  leafRight: THREE.Group;
  openProgress: number;
  targetOpen: boolean;
  locked: boolean;
  statusLamp?: THREE.Mesh;
}

export interface MansionBuildResult {
  group: THREE.Group;
  doors: Map<string, DoorVisual>;
  interactableMarkers: Map<string, THREE.Mesh>;
  kitchen: KitchenBuildResult;
  bathroom: BathroomBuildResult;
  garden: GardenSceneController;
  setOutdoorLighting: (lighting: GardenTimeOfDay) => void;
  animate: (time: number, dt: number) => void;
  updateDoors: (states: DoorState[]) => void;
  highlightInteractable: (id: string | null, missionInteractableIds: Set<string>) => void;
  dispose: () => void;
}

export function buildLuxuryMansion(
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
  shadowMapSize = 1024
): MansionBuildResult {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const tGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const tMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Shared low-poly unit primitives reused across modular architecture & furniture
  const unitBox = tGeo(new THREE.BoxGeometry(1, 1, 1));
  const unitCyl = tGeo(new THREE.CylinderGeometry(1, 1, 1, 12));

  // ==================== SHARED NOIR-LUXURY MATERIALS ====================
  const wallMat = tMat(new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.72, metalness: 0.1 }));
  const wallCreamUpperMat = tMat(new THREE.MeshStandardMaterial({ color: 0xcfc7b8, roughness: 0.78, metalness: 0.04 }));
  const wallExtMat = tMat(new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.68, metalness: 0.16 }));
  const wallSecretMat = tMat(new THREE.MeshStandardMaterial({ color: 0x222026, roughness: 0.85, metalness: 0.08 }));
  const wallCapMat = tMat(new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.56, metalness: 0.25 }));
  const stonePlinthMat = tMat(new THREE.MeshStandardMaterial({ color: 0x2b2e35, roughness: 0.8, metalness: 0.12 }));
  const stoneStepMat = tMat(new THREE.MeshStandardMaterial({ color: 0x52555d, roughness: 0.7, metalness: 0.08 }));
  const goldMat = tMat(new THREE.MeshStandardMaterial({ color: 0xdca952, roughness: 0.26, metalness: 0.82 }));
  const darkBrassMat = tMat(new THREE.MeshStandardMaterial({ color: 0x8f6b30, roughness: 0.36, metalness: 0.76 }));
  const darkWoodMat = tMat(new THREE.MeshStandardMaterial({ color: 0x3f2618, roughness: 0.48, metalness: 0.08 }));
  const walnutTableMat = tMat(new THREE.MeshStandardMaterial({ color: 0x623b20, roughness: 0.34, metalness: 0.12 }));
  const creamTrimMat = tMat(new THREE.MeshStandardMaterial({ color: 0xd8cfc0, roughness: 0.68, metalness: 0.06 }));
  const crimsonMat = tMat(new THREE.MeshStandardMaterial({ color: 0x6e1420, roughness: 0.88 }));
  const leatherDarkMat = tMat(new THREE.MeshStandardMaterial({ color: 0x2b221e, roughness: 0.56 }));
  const charcoalSofaMat = tMat(new THREE.MeshStandardMaterial({ color: 0x363940, roughness: 0.84 }));
  const sofaCreamMat = tMat(new THREE.MeshStandardMaterial({ color: 0xd6c7ae, roughness: 0.82 }));
  const steelMat = tMat(new THREE.MeshStandardMaterial({ color: 0x7c8798, roughness: 0.34, metalness: 0.72 }));
  const counterMat = tMat(new THREE.MeshStandardMaterial({ color: 0xe2dcd0, roughness: 0.38, metalness: 0.08 }));
  const darkCabMat = tMat(new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: 0.5, metalness: 0.26 }));
  const glassDoorMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd89c,
      emissive: 0x5c3c16,
      emissiveIntensity: 0.32,
      transparent: true,
      opacity: 0.42,
      roughness: 0.12,
      metalness: 0.2,
    })
  );
  const glassCyanMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0x4ccbff,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.72,
      roughness: 0.14,
      metalness: 0.18,
    })
  );
  const foliageMat = tMat(new THREE.MeshStandardMaterial({ color: 0x2f6336, roughness: 0.82 }));
  const foliageDarkMat = tMat(new THREE.MeshStandardMaterial({ color: 0x1e4424, roughness: 0.86 }));
  const lampGlowWarm = tMat(new THREE.MeshBasicMaterial({ color: 0xffdfa0 }));
  const lampGlowAmber = tMat(new THREE.MeshBasicMaterial({ color: 0xffbe68 }));
  const lampGlowCyan = tMat(new THREE.MeshBasicMaterial({ color: 0x62dcff }));

  const addBox = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    castShadow = false,
    receiveShadow = true
  ) => {
    const m = new THREE.Mesh(unitBox, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    m.castShadow = castShadow && !isSoftwareGl;
    m.receiveShadow = receiveShadow;
    parent.add(m);
    return m;
  };

  const addCyl = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    rt: number,
    h: number,
    mat: THREE.Material,
    castShadow = false
  ) => {
    const m = new THREE.Mesh(unitCyl, mat);
    m.scale.set(rt, h, rt);
    m.position.set(x, y, z);
    m.castShadow = castShadow && !isSoftwareGl;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Baked radial light pool decal (unique Y + polygonOffset + renderOrder prevents any z-fighting or white flashing)
  const lightPoolGeo = tGeo(new THREE.PlaneGeometry(1, 1));
  lightPoolGeo.rotateX(-Math.PI / 2);
  let lightPoolIdx = 0;
  const addLightPool = (x: number, z: number, radius: number, colorHex: number, opacity = 0.24) => {
    const idx = lightPoolIdx++;
    const mat = tMat(
      new THREE.MeshBasicMaterial({
        map: textures.lightPool,
        color: colorHex,
        transparent: true,
        // Clamp opacity softly so overlapping pools produce warm glow without flashing white
        opacity: Math.min(0.24, opacity * 0.68),
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      })
    );
    const mesh = new THREE.Mesh(lightPoolGeo, mat);
    mesh.scale.set(radius * 2, 1, radius * 2);
    mesh.position.set(x, 0.058 + idx * 0.0004, z);
    mesh.renderOrder = 6 + (idx % 20);
    group.add(mesh);
  };

  // Flat inlaid gold geometric floor border frame
  const borderGeo = tGeo(new THREE.PlaneGeometry(1, 1));
  borderGeo.rotateX(-Math.PI / 2);
  const goldBorderMat = tMat(
    new THREE.MeshBasicMaterial({
      map: textures.noirGoldBorder,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const addGoldBorder = (cx: number, cz: number, w: number, d: number) => {
    const m = new THREE.Mesh(borderGeo, goldBorderMat);
    m.scale.set(w, 1, d);
    m.position.set(cx, 0.025, cz);
    m.renderOrder = 2;
    group.add(m);
  };

  // Sculpted brass-rimmed potted palm
  const addPlant = (x: number, z: number, scale = 1.0) => {
    const pg = new THREE.Group();
    pg.position.set(x, 0, z);
    pg.scale.setScalar(scale);
    addCyl(pg, 0, 0.26, 0, 0.26, 0.52, darkCabMat, true);
    addCyl(pg, 0, 0.53, 0, 0.29, 0.04, goldMat);
    const b1 = new THREE.Mesh(tGeo(new THREE.DodecahedronGeometry(0.42, 0)), foliageMat);
    b1.position.set(0, 0.86, 0);
    b1.scale.set(1.05, 1.0, 1.05);
    b1.castShadow = !isSoftwareGl;
    pg.add(b1);
    const b2 = new THREE.Mesh(tGeo(new THREE.DodecahedronGeometry(0.28, 0)), foliageDarkMat);
    b2.position.set(0.18, 1.02, -0.14);
    pg.add(b2);
    group.add(pg);
  };

  // Warm amber architectural floor/table lamp with glowing baked pool
  const addLamp = (x: number, y: number, z: number, colorHex = 0xffba5c, poolRadius = 4.6, poolOpacity = 0.34) => {
    addCyl(group, x, y * 0.5, z, 0.045, y, goldMat);
    addCyl(group, x, 0.05, z, 0.16, 0.1, darkCabMat);
    const shade = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.14, 0.24, 0.24, 10)), lampGlowWarm);
    shade.position.set(x, y + 0.08, z);
    group.add(shade);
    addLightPool(x, z, poolRadius, colorHex, poolOpacity);
  };

  // Flush glowing brass wall sconce strip + candlelight floor wash
  const addSconce = (x: number, y: number, z: number, axis: 'x' | 'z', colorHex = 0xffb858, radius = 3.4, opacity = 0.28) => {
    addBox(group, x, y, z, axis === 'x' ? 0.5 : 0.12, 0.18, axis === 'z' ? 0.5 : 0.12, lampGlowAmber, false, false);
    addLightPool(x, z, radius, colorHex, opacity);
  };

  // Framed gold oil painting on cutaway wall
  const addPainting = (x: number, y: number, z: number, w: number, h: number, rotY: number, tex: THREE.CanvasTexture) => {
    const fg = new THREE.Group();
    fg.position.set(x, y, z);
    fg.rotation.y = rotY;
    addBox(fg, 0, 0, 0, w + 0.14, h + 0.14, 0.06, goldMat);
    const art = new THREE.Mesh(
      tGeo(new THREE.PlaneGeometry(w, h)),
      tMat(new THREE.MeshBasicMaterial({ map: tex }))
    );
    art.position.z = 0.036;
    fg.add(art);
    group.add(fg);
  };

  // Sleek understated floating room label (low-clutter luxury diorama aesthetic)
  const addRoomLabel = (title: string, x: number, y: number, z: number, accentHex = '#dca952') => {
    const tex = textures.createRoomLabelTexture(title, accentHex);
    const mat = tMat(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.72 }));
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.set(3.4, 0.72, 1);
    sprite.renderOrder = 10;
    group.add(sprite);
  };

  // ==================== 1. CLEAN OBSIDIAN STUDIO BASE & TIGHT FOUNDATION ====================
  const voidMat = tMat(new THREE.MeshBasicMaterial({ color: 0x0b0d12, depthWrite: true }));
  const voidPlane = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(240, 240)), voidMat);
  voidPlane.rotation.x = -Math.PI / 2;
  voidPlane.position.y = -0.62;
  voidPlane.renderOrder = -2;
  group.add(voidPlane);

  // Foundation plinth sits strictly BELOW y=0 (top at y=-0.08) to prevent any z-fighting with floor planes
  addBox(group, 0, -0.22, -0.8, 61.5, 0.28, 59.0, stonePlinthMat, false, true);
  addBox(group, 0, -0.46, -0.8, 62.6, 0.16, 60.2, wallCapMat, false, false);

  // ==================== 1B. OUTER PERIMETER AVENUE (OUTSIDE LAWN & PLINTH) ====================
  {
    const { centerZ, roadTopY, halfStraightX, roadHalfWidth } = BICYCLE_ROAD_SPEC;
    const roadThickness = 0.04;
    const roadCenterY = roadTopY - roadThickness * 0.5;
    const asphaltMat = tMat(
      new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.84, metalness: 0.1 })
    );
    const roadCurbMat = tMat(
      new THREE.MeshStandardMaterial({ color: 0x2c303a, roughness: 0.72, metalness: 0.15 })
    );
    const laneStripeMat = tMat(
      new THREE.MeshBasicMaterial({ color: 0x8e723d, transparent: true, opacity: 0.52 })
    );

    // Straight asphalt deck (X: -halfStraightX .. +halfStraightX, Z: 29.45 .. 34.55)
    addBox(
      group,
      0,
      roadCenterY,
      centerZ,
      halfStraightX * 2,
      roadThickness,
      roadHalfWidth * 2,
      asphaltMat,
      false,
      true
    );

    // East & West semicircular turnaround caps (flush at Y = roadTopY, zero overlap)
    const eastCapGeo = tGeo(
      new THREE.CylinderGeometry(roadHalfWidth, roadHalfWidth, roadThickness, 24, 1, false, 0, Math.PI)
    );
    const eastCap = new THREE.Mesh(eastCapGeo, asphaltMat);
    eastCap.position.set(halfStraightX, roadCenterY, centerZ);
    eastCap.receiveShadow = true;
    group.add(eastCap);

    const westCapGeo = tGeo(
      new THREE.CylinderGeometry(
        roadHalfWidth,
        roadHalfWidth,
        roadThickness,
        24,
        1,
        false,
        Math.PI,
        Math.PI
      )
    );
    const westCap = new THREE.Mesh(westCapGeo, asphaltMat);
    westCap.position.set(-halfStraightX, roadCenterY, centerZ);
    westCap.receiveShadow = true;
    group.add(westCap);

    // Straight north & south stone curbs
    addBox(
      group,
      0,
      roadCenterY + 0.008,
      centerZ - roadHalfWidth + 0.08,
      halfStraightX * 2,
      roadThickness + 0.016,
      0.16,
      roadCurbMat,
      false,
      true
    );
    addBox(
      group,
      0,
      roadCenterY + 0.008,
      centerZ + roadHalfWidth - 0.08,
      halfStraightX * 2,
      roadThickness + 0.016,
      0.16,
      roadCurbMat,
      false,
      true
    );

    // Curved turnaround curb arcs
    const curbArcEast = new THREE.Mesh(
      tGeo(new THREE.RingGeometry(roadHalfWidth - 0.16, roadHalfWidth, 24, 1, -Math.PI / 2, Math.PI)),
      roadCurbMat
    );
    curbArcEast.rotation.x = -Math.PI / 2;
    curbArcEast.position.set(halfStraightX, roadTopY + 0.006, centerZ);
    curbArcEast.receiveShadow = true;
    group.add(curbArcEast);

    const curbArcWest = new THREE.Mesh(
      tGeo(new THREE.RingGeometry(roadHalfWidth - 0.16, roadHalfWidth, 24, 1, Math.PI / 2, Math.PI)),
      roadCurbMat
    );
    curbArcWest.rotation.x = -Math.PI / 2;
    curbArcWest.position.set(-halfStraightX, roadTopY + 0.006, centerZ);
    curbArcWest.receiveShadow = true;
    group.add(curbArcWest);

    // Muted gold-ochre dashed center divider
    for (let dx = -24; dx <= 24; dx += 3.0) {
      addBox(group, dx, roadTopY + 0.003, centerZ, 1.35, 0.006, 0.09, laneStripeMat, false, false);
    }

    // Four slender noir streetlamps positioned south of the curb (Z = 34.52) with warm ground wash
    const roadLampXs = [-21, -7, 7, 21];
    for (let i = 0; i < roadLampXs.length; i++) {
      const lx = roadLampXs[i];
      const lz = centerZ + roadHalfWidth - 0.04;
      addCyl(group, lx, roadTopY + 0.04, lz, 0.11, 0.08, stonePlinthMat, false);
      addCyl(group, lx, roadTopY + 1.15, lz, 0.036, 2.2, darkCabMat, true);
      addBox(group, lx, roadTopY + 2.25, lz - 0.18, 0.06, 0.06, 0.42, goldMat, false, false);
      const lantern = new THREE.Mesh(unitBox, lampGlowAmber);
      lantern.scale.set(0.16, 0.18, 0.16);
      lantern.position.set(lx, roadTopY + 2.14, lz - 0.34);
      group.add(lantern);

      const poolMat = tMat(
        new THREE.MeshBasicMaterial({
          map: textures.lightPool,
          color: 0xffbe68,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
        })
      );
      const poolMesh = new THREE.Mesh(lightPoolGeo, poolMat);
      poolMesh.scale.set(6.8, 1, 5.2);
      poolMesh.position.set(lx, roadTopY + 0.014 + i * 0.0003, centerZ);
      poolMesh.renderOrder = 5;
      group.add(poolMesh);
    }
  }

  // ==================== 2. DARK OBSIDIAN MARBLE & DISTINCTIVE ROOM FLOORS ====================
  const noirMarbleMat = tMat(
    new THREE.MeshStandardMaterial({ map: textures.noirMarble, roughness: 0.2, metalness: 0.24 })
  );
  const floorMats: Record<string, THREE.Material> = {
    marble: noirMarbleMat,
    walnut: noirMarbleMat,
    carpet_burgundy: noirMarbleMat,
    carpet_emerald: tMat(new THREE.MeshStandardMaterial({ map: textures.marbleChecker, roughness: 0.34, metalness: 0.12 })),
    terrazzo: tMat(new THREE.MeshStandardMaterial({ map: textures.noirMarble, roughness: 0.24, metalness: 0.2 })),
    kitchen_tile: tMat(new THREE.MeshStandardMaterial({ map: textures.kitchenTile, color: 0xc2beb6, roughness: 0.38, metalness: 0.06 })),
    slate: tMat(new THREE.MeshStandardMaterial({ map: textures.slateStone, roughness: 0.5, metalness: 0.18 })),
    stone: tMat(new THREE.MeshStandardMaterial({ map: textures.vaultTile, roughness: 0.42, metalness: 0.26 })),
    deck_steel: tMat(new THREE.MeshStandardMaterial({ map: textures.slateStone, roughness: 0.36, metalness: 0.38 })),
    garden: tMat(
      new THREE.MeshStandardMaterial({
        map: textures.grassLawn,
        color: 0x76d668,
        roughness: 0.88,
        metalness: 0.04,
      })
    ),
  };

  for (const r of ROOM_ZONES) {
    // Skip secret_passage here because cor_secret_west corridor already provides that exact floor plane
    if (r.id === 'secret_passage') continue;
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    const cx = (r.minX + r.maxX) * 0.5;
    const cz = (r.minZ + r.maxZ) * 0.5;
    const floorGeo = tGeo(new THREE.PlaneGeometry(w, d));
    floorGeo.rotateX(-Math.PI / 2);
    const fm = new THREE.Mesh(floorGeo, floorMats[r.floorStyle] ?? noirMarbleMat);
    fm.position.set(cx, 0, cz);
    fm.receiveShadow = true;
    fm.renderOrder = 0;
    group.add(fm);

    // Ornate gold double-border inlay inside main rooms
    if (r.id !== 'garden' && r.id !== 'kitchen') {
      addGoldBorder(cx, cz, w - 1.2, d - 1.2);
    }

    // Soft warm amber candlelight or cool tech floor glow
    if (r.id === 'financial_office' || r.id === 'basement_archive') {
      addLightPool(cx, cz, Math.max(w, d) * 0.52, r.id === 'basement_archive' ? 0x32dfb6 : 0x4ca6f5, 0.22);
    } else if (r.id !== 'garden' && r.id !== 'kitchen' && r.id !== 'operations_room') {
      addLightPool(cx, cz, Math.max(w, d) * 0.55, 0xffbe68, 0.18);
    }
  }

  // Corridors & galleries on exact same y=0 base plane (zero overlap with rooms!)
  const secretFloorMat = tMat(new THREE.MeshStandardMaterial({ color: 0x18161c, roughness: 0.88 }));
  for (const c of CORRIDOR_ZONES) {
    const w = c.maxX - c.minX;
    const d = c.maxZ - c.minZ;
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    const fg = tGeo(new THREE.PlaneGeometry(w, d));
    fg.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(fg, c.secret ? secretFloorMat : noirMarbleMat);
    mesh.position.set(cx, 0, cz);
    mesh.receiveShadow = true;
    mesh.renderOrder = 0;
    group.add(mesh);

    if (!c.secret && c.id !== 'cor_ballroom_stairs') {
      addBox(group, cx - 1.05, 0.015, cz, 0.06, 0.01, d - 1.4, darkBrassMat, false, false);
      addBox(group, cx + 1.05, 0.015, cz, 0.06, 0.01, d - 1.4, darkBrassMat, false, false);
    }
  }

  // ==================== 3. LAYERED CUTAWAY NOIR & GOLD WALLS ====================
  const buildWallBox = (
    cx: number,
    cz: number,
    len: number,
    thick: number,
    h: number,
    isHoriz: boolean,
    mat: THREE.Material,
    isInteriorCream: boolean
  ) => {
    const w = isHoriz ? len : thick;
    const d = isHoriz ? thick : len;
    // Lower dark walnut dado base
    addBox(group, cx, 0.72, cz, w, 1.44, d, mat, true, true);
    // Upper architectural face (warm cream contrast along interior galleries just like reference!)
    const upperH = Math.max(0.4, h - 1.44);
    addBox(group, cx, 1.44 + upperH * 0.5, cz, w, upperH, d, isInteriorCream ? wallCreamUpperMat : mat, true, true);
    // Mid brushed-gold chair-rail molding
    addBox(group, cx, 1.44, cz, w + 0.04, 0.06, d + 0.04, darkBrassMat, false, false);
    // Matte obsidian architectural cutaway top cap
    addBox(group, cx, h + 0.06, cz, w + 0.08, 0.12, d + 0.08, wallCapMat, false, true);
    // Razor-thin gold hairline highlighting the top cutaway rim
    addBox(group, cx, h + 0.13, cz, w + 0.02, 0.025, d + 0.02, goldMat, false, false);
  };

  for (const w of WALL_SEGMENTS) {
    const thick = w.thickness ?? 0.44;
    const isHoriz = Math.abs(w.z2 - w.z1) < 0.001;
    const len = isHoriz ? Math.abs(w.x2 - w.x1) : Math.abs(w.z2 - w.z1);
    const start = isHoriz ? Math.min(w.x1, w.x2) : Math.min(w.z1, w.z2);
    const openings = [...(w.openings ?? [])].sort((a, b) => a.at - b.at);
    const mat = w.secretWall ? wallSecretMat : w.exterior ? wallExtMat : wallMat;
    const isInteriorCream = !w.exterior && !w.secretWall && w.height >= 3.0;

    let cursor = 0;
    for (const op of openings) {
      const opStart = op.at - op.width * 0.5;
      const opEnd = op.at + op.width * 0.5;
      if (opStart > cursor + 0.05) {
        const segLen = opStart - cursor;
        const mid = start + cursor + segLen * 0.5;
        buildWallBox(isHoriz ? mid : w.x1, isHoriz ? w.z1 : mid, segLen, thick, w.height, isHoriz, mat, isInteriorCream);
      }
      // Sculpted brass jamb posts framing every doorway
      const postMat = op.secret ? darkWoodMat : goldMat;
      for (const edge of [opStart, opEnd]) {
        const pos = start + edge;
        addBox(
          group,
          isHoriz ? pos : w.x1,
          Math.min(w.height, op.height) * 0.5,
          isHoriz ? w.z1 : pos,
          isHoriz ? 0.2 : thick + 0.1,
          Math.min(w.height, op.height),
          isHoriz ? thick + 0.1 : 0.2,
          postMat,
          false,
          true
        );
      }
      cursor = opEnd;
    }
    if (len > cursor + 0.05) {
      const segLen = len - cursor;
      const mid = start + cursor + segLen * 0.5;
      buildWallBox(isHoriz ? mid : w.x1, isHoriz ? w.z1 : mid, segLen, thick, w.height, isHoriz, mat, isInteriorCream);
    }
  }

  // ==================== 4. BRASS-FRAMED DOUBLE GLASS DOORS ====================
  const doors = new Map<string, DoorVisual>();
  const doorSecretMat = tMat(new THREE.MeshStandardMaterial({ color: 0x3b2b20, roughness: 0.72, metalness: 0.14 }));
  const doorLampOpenMat = tMat(new THREE.MeshBasicMaterial({ color: 0xffd278 }));
  const doorLampClosedMat = tMat(new THREE.MeshBasicMaterial({ color: 0xe86b58 }));

  for (const spec of DOOR_SPECS) {
    const dGroup = new THREE.Group();
    dGroup.position.set(spec.x, 0, spec.z);
    if (spec.axis === 'z') dGroup.rotation.y = Math.PI / 2;

    const leafW = spec.width * 0.5;
    const leafH = Math.min(spec.height - 0.15, 2.75);

    const buildLeaf = (dir: -1 | 1) => {
      const lg = new THREE.Group();
      const cx = dir * leafW * 0.5;
      if (spec.secret) {
        const panel = new THREE.Mesh(unitBox, doorSecretMat);
        panel.scale.set(leafW - 0.06, leafH, 0.14);
        panel.position.set(cx, leafH * 0.5, 0);
        lg.add(panel);
      } else {
        // Glazed gold-mullioned luxury double door
        const glass = new THREE.Mesh(unitBox, glassDoorMat);
        glass.scale.set(leafW - 0.16, leafH - 0.24, 0.06);
        glass.position.set(cx, leafH * 0.5, 0);
        lg.add(glass);
        // Brass perimeter rails
        addBox(lg, cx, leafH - 0.06, 0, leafW - 0.06, 0.12, 0.12, goldMat);
        addBox(lg, cx, 0.14, 0, leafW - 0.06, 0.28, 0.12, goldMat);
        addBox(lg, dir * (leafW - 0.08), leafH * 0.5, 0, 0.1, leafH, 0.12, goldMat);
        addBox(lg, dir * 0.08, leafH * 0.5, 0, 0.1, leafH, 0.12, goldMat);
        // Cross mullion
        addBox(lg, cx, leafH * 0.52, 0, leafW - 0.12, 0.06, 0.09, goldMat);
      }
      return lg;
    };

    const leafLeft = buildLeaf(-1);
    const leafRight = buildLeaf(1);

    const statusLamp = new THREE.Mesh(
      tGeo(new THREE.BoxGeometry(0.28, 0.06, 0.18)),
      spec.defaultOpen ? doorLampOpenMat : doorLampClosedMat
    );
    statusLamp.position.set(0, leafH + 0.14, 0);
    if (!spec.secret) dGroup.add(statusLamp);

    dGroup.add(leafLeft, leafRight);
    group.add(dGroup);

    const openOffset = leafW * 0.88;
    if (spec.defaultOpen) {
      leafLeft.position.x = -openOffset;
      leafRight.position.x = openOffset;
    }

    doors.set(spec.id, {
      id: spec.id,
      specAxis: spec.axis,
      leafWidth: leafW,
      leafLeft,
      leafRight,
      openProgress: spec.defaultOpen ? 1 : 0,
      targetOpen: spec.defaultOpen,
      locked: false,
      statusLamp: spec.secret ? undefined : statusLamp,
    });
  }

  // ==================== 5. OPULENT ROOM INTERIORS (MATCHING REFERENCE) ====================

  // --- GRAND ENTRANCE (X:-8..8, Z:10..17) ---
  // Warm twin amber console desks flanking the grand curved entrance threshold
  addBox(group, -5.2, 0.52, 15.2, 2.2, 1.04, 1.2, darkWoodMat, true);
  addBox(group, -5.2, 1.06, 15.2, 2.3, 0.06, 1.3, goldMat);
  addLamp(-5.2, 1.35, 15.2, 0xffbe68, 5.2, 0.36);

  // Concierge desk at (5.2, 13.6) (aligned with col_reception collider)
  addBox(group, 5.2, 0.56, 13.6, 2.1, 1.12, 1.7, darkWoodMat, true);
  addBox(group, 5.2, 1.14, 13.6, 2.22, 0.08, 1.82, walnutTableMat);
  addBox(group, 5.2, 0.1, 13.6, 2.16, 0.16, 1.76, goldMat);
  addLamp(5.2, 1.4, 13.6, 0xffbe68, 5.4, 0.36);

  addPlant(-6.6, 16.0, 1.0);
  addPlant(6.6, 16.0, 1.0);
  addSconce(-4.0, 2.1, 16.6, 'x', 0xffbe68, 4.0, 0.28);
  addSconce(4.0, 2.1, 16.6, 'x', 0xffbe68, 4.0, 0.28);
  addRoomLabel('Entrance', 0, 3.6, 15.4);

  // --- GRAND CENTRAL HALL (X:-8..8, Z:-7..10) — UNOBSTRUCTED GOLD COMPASS ROSE ---
  const emblemGeo = tGeo(new THREE.PlaneGeometry(8.8, 8.8));
  emblemGeo.rotateX(-Math.PI / 2);
  const emblemMat = tMat(
    new THREE.MeshBasicMaterial({
      map: textures.circleEmblem,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  const emblem = new THREE.Mesh(emblemGeo, emblemMat);
  emblem.position.set(0, 0.048, 1.5);
  emblem.renderOrder = 4;
  group.add(emblem);
  addLightPool(0, 1.5, 6.8, 0xffcb78, 0.24);

  // Twin symmetrical luxury alcoves with potted palms flanking North & South edges (never covering compass rose!)
  addPlant(-6.2, 8.2, 1.18);
  addPlant(6.2, 8.2, 1.18);
  addPlant(-6.2, -5.2, 1.18);
  addPlant(6.2, -5.2, 1.18);
  addSconce(-7.6, 2.2, 2.2, 'z', 0xffb858, 4.6, 0.3);
  addSconce(7.6, 2.2, 2.2, 'z', 0xffb858, 4.6, 0.3);
  addSconce(-5.4, 2.2, -6.6, 'x', 0xffbe68, 4.2, 0.28);
  addSconce(5.4, 2.2, -6.6, 'x', 0xffbe68, 4.2, 0.28);
  // Subtle cream marble flanking gallery display frames
  addPainting(-5.5, 1.85, 9.72, 1.6, 1.1, Math.PI, textures.paintingA);
  addPainting(5.5, 1.85, 9.72, 1.6, 1.1, Math.PI, textures.paintingB);

  // --- GRAND STAIRCASE TRANSITION (X:-8..8, Z:-10..-7) ---
  for (let i = 0; i < 6; i++) {
    const sz = -7.25 - i * 0.46;
    const sy = 0.05 + i * 0.045;
    addBox(group, 0, sy * 0.5, sz, 6.2, sy, 0.44, stoneStepMat, false, true);
    addBox(group, 0, sy + 0.012, sz, 3.8, 0.02, 0.46, crimsonMat, false, true);
    addBox(group, -1.94, sy + 0.015, sz, 0.08, 0.02, 0.46, goldMat, false, false);
    addBox(group, 1.94, sy + 0.015, sz, 0.08, 0.02, 0.46, goldMat, false, false);
  }
  addLamp(-3.6, 1.85, -7.2, 0xffbe68, 4.6, 0.32);
  addLamp(3.6, 1.85, -7.2, 0xffbe68, 4.6, 0.32);

  // --- BALLROOM / GALA COUNCIL CHAMBER (X:-8..8, Z:-22..-10) ---
  // Deep crimson velvet rug with double gold filigree border (iconic NW focal glow in reference!)
  const ballroomRug = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(11.6, 8.6)),
    tMat(
      new THREE.MeshBasicMaterial({
        map: textures.crimsonVelvetRug,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    )
  );
  ballroomRug.rotation.x = -Math.PI / 2;
  ballroomRug.position.set(0, 0.038, -16.0);
  ballroomRug.renderOrder = 3;
  group.add(ballroomRug);

  // Grand oval walnut Council table with emerald centerpiece at (0, -16)
  const tblBase = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(1.9, 2.1, 0.72, 20)), darkWoodMat);
  tblBase.scale.set(1.22, 1, 0.76);
  tblBase.position.set(0, 0.36, -16.0);
  tblBase.castShadow = !isSoftwareGl;
  group.add(tblBase);
  const tblTop = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(2.15, 2.15, 0.1, 22)), walnutTableMat);
  tblTop.scale.set(1.22, 1, 0.76);
  tblTop.position.set(0, 0.76, -16.0);
  tblTop.castShadow = !isSoftwareGl;
  group.add(tblTop);
  const tblRim = new THREE.Mesh(tGeo(new THREE.TorusGeometry(2.16, 0.05, 8, 26)), goldMat);
  tblRim.rotation.x = Math.PI / 2;
  tblRim.scale.set(1.22, 0.76, 1);
  tblRim.position.set(0, 0.78, -16.0);
  group.add(tblRim);
  // Subtle centerpiece floral bowl & brass meeting bell
  addCyl(group, 0, 0.88, -16.0, 0.32, 0.12, goldMat);
  const centerFloral = new THREE.Mesh(tGeo(new THREE.DodecahedronGeometry(0.28, 0)), foliageMat);
  centerFloral.position.set(0, 1.04, -16.0);
  group.add(centerFloral);

  // Ten executive Council chairs aligned 1:1 with COUNCIL_SEATS
  for (const s of COUNCIL_SEATS) {
    const cg = new THREE.Group();
    cg.position.set(s.x, 0, s.z);
    cg.rotation.y = s.yaw;
    addBox(cg, 0, 0.44, 0, 0.56, 0.12, 0.54, s.isChairman ? crimsonMat : leatherDarkMat, true);
    addBox(cg, 0, 0.82, -0.24, 0.54, 0.68, 0.1, s.isChairman ? crimsonMat : leatherDarkMat, true);
    addBox(cg, 0, 0.22, 0, 0.14, 0.44, 0.14, goldMat);
    group.add(cg);
  }

  // Crimson velvet drapes flanking north wall alcoves
  for (const dx of [-6.9, -2.5, 2.5, 6.9]) {
    addBox(group, dx, 1.55, -21.62, 0.72, 3.1, 0.24, crimsonMat);
    addBox(group, dx, 3.06, -21.58, 0.82, 0.1, 0.28, goldMat);
  }
  addPainting(0, 1.9, -21.7, 2.4, 1.35, 0, textures.paintingA);

  // Subtle high crystal-gold chandelier ring (lightweight & airy so characters stay visible)
  const chandGroup = new THREE.Group();
  chandGroup.position.set(0, 5.2, -16.0);
  const ringOuter = new THREE.Mesh(tGeo(new THREE.TorusGeometry(1.5, 0.05, 8, 22)), goldMat);
  ringOuter.rotation.x = Math.PI / 2;
  chandGroup.add(ringOuter);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bulb = new THREE.Mesh(tGeo(new THREE.OctahedronGeometry(0.11, 0)), lampGlowWarm);
    bulb.position.set(Math.cos(a) * 1.5, -0.04, Math.sin(a) * 1.5);
    chandGroup.add(bulb);
  }
  group.add(chandGroup);
  addLightPool(0, -16.0, 8.6, 0xffc670, 0.4);
  addPlant(-6.6, -11.4, 1.05);
  addPlant(6.6, -11.4, 1.05);
  addLamp(-6.8, 1.95, -20.2, 0xffb858, 4.4, 0.3);
  addLamp(6.8, 1.95, -20.2, 0xffb858, 4.4, 0.3);
  addRoomLabel('Ballroom', 0, 3.8, -16.0);

  // --- LOUNGE (X:-24..-11, Z:5..17) ---
  const loungeRug = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(9.6, 7.8)),
    tMat(
      new THREE.MeshBasicMaterial({
        map: textures.persianRug,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    )
  );
  loungeRug.rotation.x = -Math.PI / 2;
  loungeRug.position.set(-17.5, 0.038, 11.2);
  loungeRug.renderOrder = 3;
  group.add(loungeRug);
  // Charcoal luxury sofas & cream wingback chairs around coffee table
  addBox(group, -17.5, 0.38, 14.3, 4.2, 0.76, 1.15, charcoalSofaMat, true);
  addBox(group, -17.5, 0.68, 14.76, 4.2, 0.56, 0.28, charcoalSofaMat);
  addBox(group, -21.2, 0.38, 11.2, 1.15, 0.76, 3.6, sofaCreamMat, true);
  addBox(group, -21.66, 0.68, 11.2, 0.28, 0.56, 3.6, sofaCreamMat);
  addBox(group, -13.8, 0.38, 11.2, 1.1, 0.76, 1.1, sofaCreamMat, true);
  // Walnut coffee table aligned with col_lounge_table
  addBox(group, -17.5, 0.28, 11.2, 2.8, 0.56, 1.6, walnutTableMat, true);
  addBox(group, -17.5, 0.58, 11.2, 2.9, 0.05, 1.7, goldMat);
  addLamp(-22.2, 2.0, 15.2, 0xffb858, 5.4, 0.36);
  addLamp(-13.0, 2.0, 6.8, 0xffc67d, 4.6, 0.3);
  addPlant(-12.6, 15.2, 0.98);
  addPlant(-22.4, 6.8, 0.9);
  addRoomLabel('Lounge', -17.5, 3.6, 11.2);

  // --- LIBRARY (X:-24..-11, Z:-7..5) ---
  const shelfMat = tMat(new THREE.MeshStandardMaterial({ map: textures.bookshelf, roughness: 0.74 }));
  addBox(group, -21.2, 1.45, -6.2, 3.8, 2.9, 0.72, shelfMat, true);
  addBox(group, -13.8, 1.45, -6.2, 3.4, 2.9, 0.72, shelfMat, true);
  addBox(group, -23.1, 1.45, 2.2, 0.72, 2.9, 3.8, shelfMat, true);
  // Illuminated library floor runner beneath stacks
  const libRug = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(7.6, 5.6)),
    tMat(
      new THREE.MeshBasicMaterial({
        map: textures.antiquePersianRug,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    )
  );
  libRug.rotation.x = -Math.PI / 2;
  libRug.position.set(-17.5, 0.038, -1.0);
  libRug.renderOrder = 3;
  group.add(libRug);
  // Round walnut reading table aligned with col_lib_table
  addCyl(group, -17.5, 0.42, -1.0, 1.38, 0.84, darkWoodMat, true);
  addCyl(group, -17.5, 0.86, -1.0, 1.44, 0.08, walnutTableMat);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    addBox(group, -17.5 + Math.cos(a) * 1.95, 0.36, -1.0 + Math.sin(a) * 1.95, 0.62, 0.72, 0.62, crimsonMat, true);
  }
  addLamp(-22.2, 2.0, -4.8, 0xffc670, 5.2, 0.34);
  addLamp(-12.8, 2.0, -4.8, 0xffc670, 4.6, 0.28);
  addPlant(-12.6, 3.4, 0.92);
  addRoomLabel('Library', -17.5, 3.6, -1.0);

  // --- PRIVATE STUDY (X:-24..-11, Z:-22..-7) ---
  // Warm vintage antique Persian rug matching SW suite in reference
  const studyRug = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(9.0, 9.4)),
    tMat(
      new THREE.MeshBasicMaterial({
        map: textures.antiquePersianRug,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    )
  );
  studyRug.rotation.x = -Math.PI / 2;
  studyRug.position.set(-17.5, 0.038, -14.8);
  studyRug.renderOrder = 3;
  group.add(studyRug);
  // Executive walnut desk aligned with col_chairman_desk
  addBox(group, -17.5, 0.44, -14.8, 3.9, 0.88, 1.6, walnutTableMat, true);
  addBox(group, -17.5, 0.9, -14.8, 4.02, 0.06, 1.72, goldMat);
  addBox(group, -17.5, 0.56, -16.6, 0.8, 1.12, 0.7, leatherDarkMat, true);
  // Brass-trimmed wall safe aligned with col_chairman_safe
  addBox(group, -22.6, 0.75, -19.2, 1.3, 1.5, 1.3, wallCapMat, true);
  addBox(group, -21.92, 0.85, -19.2, 0.1, 0.5, 0.5, goldMat);
  // Back bookcases flanking north secret panel
  addBox(group, -21.8, 1.4, -21.3, 2.8, 2.8, 0.65, shelfMat, true);
  addBox(group, -13.2, 1.4, -21.3, 2.8, 2.8, 0.65, shelfMat, true);
  addLamp(-13.2, 2.0, -19.5, 0xffbe60, 5.2, 0.34);
  addLamp(-22.2, 2.0, -9.2, 0xffbe60, 4.8, 0.3);
  addPlant(-13.2, -9.0, 0.92);
  addRoomLabel('Study', -17.5, 3.6, -14.8);

  // --- DINING ROOM (X:11..24, Z:5..17) ---
  // Slate-charcoal salon rug with thin gold grid border
  const dinRug = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(9.6, 7.8)),
    tMat(
      new THREE.MeshBasicMaterial({
        map: textures.slateSalonRug,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    )
  );
  dinRug.rotation.x = -Math.PI / 2;
  dinRug.position.set(17.5, 0.038, 11.0);
  dinRug.renderOrder = 3;
  group.add(dinRug);
  // Long banquet table aligned with col_dining_table
  addBox(group, 17.5, 0.42, 11.0, 4.6, 0.84, 2.3, walnutTableMat, true);
  addBox(group, 17.5, 0.86, 11.0, 4.74, 0.06, 2.42, goldMat);
  addCyl(group, 17.5, 1.06, 11.0, 0.24, 0.28, goldMat);
  const dinFloral = new THREE.Mesh(tGeo(new THREE.DodecahedronGeometry(0.24, 0)), foliageMat);
  dinFloral.position.set(17.5, 1.24, 11.0);
  group.add(dinFloral);
  for (const dx of [-1.6, -0.55, 0.55, 1.6]) {
    addBox(group, 17.5 + dx, 0.38, 9.3, 0.54, 0.76, 0.52, leatherDarkMat, true);
    addBox(group, 17.5 + dx, 0.38, 12.7, 0.54, 0.76, 0.52, leatherDarkMat, true);
  }
  addBox(group, 22.0, 0.52, 14.4, 2.6, 1.04, 0.9, darkWoodMat, true);
  addLamp(12.8, 2.0, 15.0, 0xffc670, 5.0, 0.34);
  addLamp(22.2, 2.0, 7.0, 0xffc670, 5.0, 0.34);
  addPlant(12.8, 6.8, 0.95);
  addRoomLabel('Dining Hall', 17.5, 3.6, 11.0);

  // --- KITCHEN (X:11..24, Z:-7..5) — MODERN INTERACTIVE CULINARY SUITE ---
  const kitchen = buildKitchenSuite(textures, isSoftwareGl);
  group.add(kitchen.group);
  addRoomLabel('Kitchen', 17.5, 3.6, -1.0);

  // --- MODERN BATHROOM (X:11..24, Z:-22..-7) — REPLACES SCIENCE LAB IN EXACT FOOTPRINT ---
  const bathroom = buildBathroomSuite(textures, isSoftwareGl);
  group.add(bathroom.group);
  addRoomLabel('Bathroom', 17.5, 3.6, -14.8, '#8be6ff');

  // --- CURATED INTERIOR GLB PROPS ACROSS EXISTING ROOMS ---
  const interiorProps = buildInteriorProps(isSoftwareGl);
  group.add(interiorProps.group);

  // --- SECURITY ROOM (X:0..11, Z:-29..-22) ---
  addBox(group, 5.5, 0.5, -26.8, 4.1, 1.0, 1.6, darkCabMat, true);
  addBox(group, 5.5, 1.03, -26.8, 4.2, 0.08, 1.7, steelMat);
  const secScreen = new THREE.Mesh(
    tGeo(new THREE.PlaneGeometry(4.8, 1.9)),
    tMat(new THREE.MeshBasicMaterial({ map: textures.opsScreen }))
  );
  secScreen.position.set(5.5, 1.9, -28.65);
  group.add(secScreen);
  addBox(group, 9.2, 0.85, -27.2, 1.4, 1.7, 1.2, darkCabMat, true);
  addLightPool(5.5, -25.8, 6.2, 0x4ca6f5, 0.34);
  addRoomLabel('Security', 5.5, 3.6, -25.6, '#7ac6ff');

  // --- ARCHIVE VAULT (X:-11..0, Z:-29..-22) ---
  addCyl(group, -5.5, 1.1, -26.8, 1.05, 2.2, darkCabMat, true);
  const vaultCore = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.62, 0.62, 1.75, 14)), glassCyanMat);
  vaultCore.position.set(-5.5, 1.15, -26.8);
  group.add(vaultCore);
  addCyl(group, -5.5, 2.26, -26.8, 1.12, 0.14, goldMat);
  addBox(group, -8.6, 0.65, -27.2, 1.3, 1.3, 0.9, darkCabMat, true);
  addBox(group, -2.4, 0.65, -27.2, 1.3, 1.3, 0.9, darkCabMat, true);
  addLightPool(-5.5, -26.4, 6.0, 0x3ef0c7, 0.36);
  addRoomLabel('Vault', -5.5, 3.6, -25.6, '#3ef0c7');

  // ==================== 6. SWEEPING CURVED SOUTH PORTICO & EMPTY SANDBOX GARDEN ====================
  // Curved grand stone entrance portico steps (matches sweeping crescent terrace in reference!)
  for (let i = 0; i < 4; i++) {
    const r = 4.6 + i * 0.62;
    const step = new THREE.Mesh(
      tGeo(new THREE.CylinderGeometry(r, r, 0.08, 22, 1, false, -Math.PI * 0.42, Math.PI * 0.84)),
      stoneStepMat
    );
    // Keep bottom of lowest step cleanly above the flat grass floor (0.00)
    step.position.set(0, 0.28 - i * 0.065, 16.5);
    step.receiveShadow = true;
    group.add(step);
  }
  // Twin classical entrance columns flanking curved portico
  for (const cx of [-4.6, 4.6]) {
    addCyl(group, cx, 1.65, 17.5, 0.38, 3.3, creamTrimMat, true);
    addBox(group, cx, 0.24, 17.5, 1.0, 0.48, 1.0, stonePlinthMat);
    addBox(group, cx, 3.35, 17.5, 1.0, 0.22, 1.0, goldMat);
    addLamp(cx + (cx > 0 ? 1.1 : -1.1), 1.65, 18.4, 0xffbe60, 4.2, 0.3);
  }

  // Dynamic Interactive Garden Controller (starts completely empty for player sandbox building)
  const garden = createGardenController(textures, isSoftwareGl);
  group.add(garden.group);

  // Warm perimeter lantern sconces along the outer south wing walls
  for (const lx of [-17.5, -10.5, 10.5, 17.5]) {
    addSconce(lx, 1.9, 17.35, 'x', 0xffbe60, 4.0, 0.28);
  }

  // ==================== 7. INTERACTABLE GLOW RINGS ====================
  const interactableMarkers = new Map<string, THREE.Mesh>();
  const ringGeo = tGeo(new THREE.RingGeometry(0.68, 0.92, 24));
  ringGeo.rotateX(-Math.PI / 2);

  for (const it of INTERACTABLES) {
    const mat = tMat(
      new THREE.MeshBasicMaterial({
        color: 0xf0be62,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -5,
        polygonOffsetUnits: -5,
      })
    );
    const ring = new THREE.Mesh(ringGeo, mat);
    ring.position.set(it.x, 0.088, it.z);
    ring.renderOrder = 32;
    group.add(ring);
    interactableMarkers.set(it.id, ring);
  }

  // ==================== 8. MOODY NOIR 3-POINT LIGHTING (MOBILE-OPTIMIZED) ====================
  // Subtle cool-obsidian sky + warm bronze bounce so dark marble veins catch soft glints
  const hemi = new THREE.HemisphereLight(0x9fb6dc, 0x3b2c1d, 0.78);
  group.add(hemi);

  // Warm directional key light casting crisp cutaway shadows across rooms
  const keyLight = new THREE.DirectionalLight(0xffdfb0, 1.32);
  keyLight.position.set(18, 48, 28);
  keyLight.castShadow = !isSoftwareGl;
  if (keyLight.castShadow) {
    keyLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 110;
    const sc = 34;
    keyLight.shadow.camera.left = -sc;
    keyLight.shadow.camera.right = sc;
    keyLight.shadow.camera.top = sc;
    keyLight.shadow.camera.bottom = -sc;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.04;
  }
  group.add(keyLight);

  // Lightweight accent PointLight (Ballroom warm gold; Bathroom owns its own switchable light)
  const ballroomLight = new THREE.PointLight(0xffbf68, 16, 24, 1.5);
  ballroomLight.position.set(0, 4.2, -16.0);
  group.add(ballroomLight);

  // ==================== 9. ANIMATION & STATE SYNC ====================
  let activeHighlightId: string | null = null;
  let activeMissionIds = new Set<string>();

  const setOutdoorLighting = (lighting: GardenTimeOfDay) => {
    garden.setLighting(lighting);
    if (lighting === 'day') {
      hemi.color.setHex(0xd6ebff);
      hemi.groundColor.setHex(0x4b633c);
      hemi.intensity = 1.05;
      keyLight.color.setHex(0xfff4d8);
      keyLight.intensity = 1.55;
    } else if (lighting === 'night') {
      hemi.color.setHex(0x6c86b5);
      hemi.groundColor.setHex(0x1f221b);
      hemi.intensity = 0.52;
      keyLight.color.setHex(0xaec6f0);
      keyLight.intensity = 0.88;
    } else {
      // dusk (default balanced MAFIAnight luxury atmosphere)
      hemi.color.setHex(0x9fb6dc);
      hemi.groundColor.setHex(0x3b2c1d);
      hemi.intensity = 0.78;
      keyLight.color.setHex(0xffdfb0);
      keyLight.intensity = 1.32;
    }
  };

  const animate = (time: number, dt: number) => {
    kitchen.animate(time, dt);
    bathroom.animate(time, dt);
    garden.animate(time, dt);
    const lerpRate = Math.min(1, dt * 7.5);
    for (const d of doors.values()) {
      const target = d.targetOpen ? 1 : 0;
      if (Math.abs(d.openProgress - target) > 0.002) {
        d.openProgress += (target - d.openProgress) * lerpRate;
        const off = d.openProgress * d.leafWidth * 0.88;
        d.leafLeft.position.x = -off;
        d.leafRight.position.x = off;
      }
    }

    const corePulse = 0.78 + Math.sin(time * 2.2) * 0.18;
    (vaultCore.material as THREE.MeshStandardMaterial).emissiveIntensity = corePulse;

    chandGroup.rotation.y = time * 0.08;

    for (const [id, mesh] of interactableMarkers) {
      const mat = mesh.material as THREE.MeshBasicMaterial;
      const isFocused = id === activeHighlightId;
      const isMission = activeMissionIds.has(id);
      if (isFocused) {
        mat.color.setHex(0xfff0aa);
        mat.opacity = 0.72 + Math.sin(time * 5) * 0.18;
        mesh.scale.setScalar(1.08 + Math.sin(time * 4) * 0.05);
      } else if (isMission) {
        mat.color.setHex(0xf0be62);
        mat.opacity = 0.56 + Math.sin(time * 3.2) * 0.16;
        mesh.scale.setScalar(1.0 + Math.sin(time * 3.2) * 0.04);
      } else {
        mat.color.setHex(0xc9a255);
        mat.opacity = 0.14;
        mesh.scale.setScalar(0.92);
      }
    }
  };

  const updateDoors = (states: DoorState[]) => {
    for (const st of states) {
      const dv = doors.get(st.id);
      if (!dv) continue;
      dv.targetOpen = st.isOpen;
      dv.locked = st.locked;
      if (dv.statusLamp) {
        dv.statusLamp.material = st.isOpen ? doorLampOpenMat : doorLampClosedMat;
      }
    }
  };

  const highlightInteractable = (id: string | null, missionInteractableIds: Set<string>) => {
    activeHighlightId = id;
    activeMissionIds = missionInteractableIds;
  };

  return {
    group,
    doors,
    interactableMarkers,
    kitchen,
    bathroom,
    garden,
    setOutdoorLighting,
    animate,
    updateDoors,
    highlightInteractable,
    dispose: () => {
      kitchen.dispose();
      bathroom.dispose();
      interiorProps.dispose();
      garden.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
