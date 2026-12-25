import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  GARDEN_CATALOG_BY_ID,
  GARDEN_EDITABLE_BOUNDS,
  GARDEN_EXCLUSION_ZONES,
  type GardenCatalogItem,
} from '../../../shared/mafiaNight/gardenCatalog';
import type { GardenPlacedItem, GardenTimeOfDay } from '../../../shared/mafiaNight/types';
import type { ProceduralTextures } from './textures';

interface GardenInstanceEntry {
  item: GardenPlacedItem;
  root: THREE.Group;
  hitMesh: THREE.Mesh;
  spawnAnim: number; // 0..1 spring scale progress
  swayPhase: number;
  swayTarget?: THREE.Object3D;
  waterJet?: THREE.Mesh;
  lightPools: THREE.Mesh[];
  emissiveMeshes: THREE.Mesh[];
}

export interface GardenSceneController {
  group: THREE.Group;
  groundPlane: THREE.Mesh;
  getHitMeshes: () => THREE.Object3D[];
  syncItems: (items: GardenPlacedItem[], lighting: GardenTimeOfDay) => void;
  setLighting: (lighting: GardenTimeOfDay) => void;
  setEditMode: (enabled: boolean) => void;
  setPreview: (
    catalogId: string | null,
    x: number,
    z: number,
    rotY: number,
    valid: boolean,
    scale?: number
  ) => void;
  setSelectedId: (id: string | null) => void;
  setHoveredId: (id: string | null) => void;
  animate: (time: number, dt: number) => void;
  dispose: () => void;
}

export function createGardenController(
  textures: ProceduralTextures,
  isSoftwareGl: boolean
): GardenSceneController {
  const group = new THREE.Group();
  const itemsGroup = new THREE.Group();
  const previewGroup = new THREE.Group();
  previewGroup.visible = false;
  group.add(itemsGroup, previewGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const tGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const tMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // ==================== SHARED MATERIALS & PRIMITIVES ====================
  const barkMat = tMat(new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.88 }));
  const palmTrunkMat = tMat(new THREE.MeshStandardMaterial({ color: 0x6f5138, roughness: 0.84 }));
  const foliageRichMat = tMat(new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.78 }));
  const foliageMidMat = tMat(new THREE.MeshStandardMaterial({ color: 0x3b8c40, roughness: 0.74 }));
  const foliageDeepMat = tMat(new THREE.MeshStandardMaterial({ color: 0x1e5628, roughness: 0.82 }));
  const cherryPetalMat = tMat(new THREE.MeshStandardMaterial({ color: 0xf48fb1, roughness: 0.68 }));
  const cherryCoreMat = tMat(new THREE.MeshStandardMaterial({ color: 0xf8bbd0, roughness: 0.72 }));
  const turfMat = tMat(new THREE.MeshStandardMaterial({ map: textures.grassLawn, color: 0x63c155, roughness: 0.88 }));
  const grassBladeMat = tMat(new THREE.MeshStandardMaterial({ color: 0x4ca63e, roughness: 0.8, side: THREE.DoubleSide }));
  const soilMat = tMat(new THREE.MeshStandardMaterial({ color: 0x3e2a1d, roughness: 0.94 }));
  const woodTeakMat = tMat(new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.56 }));
  const woodDarkMat = tMat(new THREE.MeshStandardMaterial({ color: 0x4d301c, roughness: 0.62 }));
  const ironMat = tMat(new THREE.MeshStandardMaterial({ color: 0x252b34, roughness: 0.36, metalness: 0.78 }));
  const brassMat = tMat(new THREE.MeshStandardMaterial({ color: 0xdca952, roughness: 0.28, metalness: 0.84 }));
  const limestoneMat = tMat(new THREE.MeshStandardMaterial({ color: 0xcbc6ba, roughness: 0.74, metalness: 0.06 }));
  const cobbleMat = tMat(new THREE.MeshStandardMaterial({ map: textures.stonePath, color: 0xb6b0a5, roughness: 0.84 }));
  const riverStoneMat = tMat(new THREE.MeshStandardMaterial({ color: 0x6e6a65, roughness: 0.86 }));
  const terracottaMat = tMat(new THREE.MeshStandardMaterial({ color: 0xb85b35, roughness: 0.72 }));
  const marbleWhiteMat = tMat(new THREE.MeshStandardMaterial({ map: textures.kitchenMarble, roughness: 0.32, metalness: 0.08 }));
  const roseMat = tMat(new THREE.MeshStandardMaterial({ color: 0xd82848, roughness: 0.58 }));
  const tulipGoldMat = tMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.54 }));
  const tulipCoralMat = tMat(new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.54 }));
  const lavenderMat = tMat(new THREE.MeshStandardMaterial({ color: 0x9333ea, roughness: 0.66 }));
  const hydrangeaMat = tMat(new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.64 }));
  const marigoldMat = tMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 }));
  const waterMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      roughness: 0.14,
      transparent: true,
      opacity: 0.86,
    })
  );
  const waterJetMat = tMat(
    new THREE.MeshBasicMaterial({ color: 0xbbeeff, transparent: true, opacity: 0.78 })
  );

  // Hitbox shared material & cylinder
  const hitBoxGeo = tGeo(new THREE.CylinderGeometry(1, 1, 1.8, 10));
  const hitBoxMat = tMat(new THREE.MeshBasicMaterial({ visible: false }));

  // Shared light pool plane geo & material template
  const poolGeo = tGeo(new THREE.PlaneGeometry(1, 1));
  poolGeo.rotateX(-Math.PI / 2);

  // Dedicated invisible ground plane for Garden Makeover raycasting (X: -29..29, Z: 17.2..27.5)
  const groundW = GARDEN_EDITABLE_BOUNDS.maxX - GARDEN_EDITABLE_BOUNDS.minX + 1;
  const groundD = GARDEN_EDITABLE_BOUNDS.maxZ - GARDEN_EDITABLE_BOUNDS.minZ + 0.8;
  const groundGeo = tGeo(new THREE.PlaneGeometry(groundW, groundD));
  groundGeo.rotateX(-Math.PI / 2);
  const groundPlane = new THREE.Mesh(groundGeo, hitBoxMat);
  groundPlane.position.set(
    (GARDEN_EDITABLE_BOUNDS.minX + GARDEN_EDITABLE_BOUNDS.maxX) * 0.5,
    0.04,
    (GARDEN_EDITABLE_BOUNDS.minZ + GARDEN_EDITABLE_BOUNDS.maxZ) * 0.5
  );
  group.add(groundPlane);

  // Visual edit grid + build boundary + doorway exclusion zones (shown ONLY in edit mode)
  const gridHelper = new THREE.GridHelper(58, 58, 0x3ef0c7, 0x3ef0c7);
  gridHelper.position.set(0, 0.046, 22.2);
  gridHelper.scale.set(1, 1, 0.19);
  (gridHelper.material as THREE.Material).transparent = true;
  (gridHelper.material as THREE.Material).opacity = 0.16;
  gridHelper.visible = false;
  group.add(gridHelper);

  const editOverlayGroup = new THREE.Group();
  editOverlayGroup.visible = false;
  const bMinX = GARDEN_EDITABLE_BOUNDS.minX;
  const bMaxX = GARDEN_EDITABLE_BOUNDS.maxX;
  const bMinZ = GARDEN_EDITABLE_BOUNDS.minZ;
  const bMaxZ = GARDEN_EDITABLE_BOUNDS.maxZ;
  const borderPts = [
    new THREE.Vector3(bMinX, 0.07, bMinZ),
    new THREE.Vector3(bMaxX, 0.07, bMinZ),
    new THREE.Vector3(bMaxX, 0.07, bMaxZ),
    new THREE.Vector3(bMinX, 0.07, bMaxZ),
    new THREE.Vector3(bMinX, 0.07, bMinZ),
  ];
  const borderLineGeo = tGeo(new THREE.BufferGeometry().setFromPoints(borderPts));
  const borderLineMat = tMat(new THREE.LineBasicMaterial({ color: 0x3ef0c7, transparent: true, opacity: 0.72 }));
  editOverlayGroup.add(new THREE.Line(borderLineGeo, borderLineMat));

  const exclMat = tMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  for (const ex of GARDEN_EXCLUSION_ZONES) {
    const w = ex.maxX - ex.minX;
    const d = ex.maxZ - ex.minZ;
    const mesh = new THREE.Mesh(tGeo(new THREE.PlaneGeometry(w, d)).rotateX(-Math.PI / 2), exclMat);
    mesh.position.set((ex.minX + ex.maxX) * 0.5, 0.056, (ex.minZ + ex.maxZ) * 0.5);
    editOverlayGroup.add(mesh);
  }
  group.add(editOverlayGroup);

  // ==================== OPTIONAL REAL GLB LOADER (CROP MODELS FROM REFERENCE) ====================
  const gltfLoader = new GLTFLoader();
  const glbTemplates = new Map<string, THREE.Object3D>();
  const glbPending = new Map<string, Promise<THREE.Object3D | null>>();

  const loadGlbTemplate = (path: string): Promise<THREE.Object3D | null> => {
    if (glbTemplates.has(path)) return Promise.resolve(glbTemplates.get(path)!);
    const existing = glbPending.get(path);
    if (existing) return existing;
    const promise = new Promise<THREE.Object3D | null>((resolve) => {
      gltfLoader.load(
        path,
        (gltf) => {
          const model = gltf.scene;
          // Normalize GLB to bottom-center pivot at y=0 and ~0.95m height
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const maxDim = Math.max(0.01, size.x, size.y, size.z);
          const targetScale = 0.95 / maxDim;
          model.scale.setScalar(targetScale);
          model.position.set(-center.x * targetScale, -box.min.y * targetScale, -center.z * targetScale);
          model.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.castShadow = !isSoftwareGl;
              mesh.receiveShadow = true;
            }
          });
          const wrapper = new THREE.Group();
          wrapper.add(model);
          glbTemplates.set(path, wrapper);
          resolve(wrapper);
        },
        undefined,
        () => resolve(null)
      );
    });
    glbPending.set(path, promise);
    return promise;
  };

  // Preload reference GLBs cleanly in background
  void loadGlbTemplate('/assets/garden/tomato.glb');
  void loadGlbTemplate('/assets/garden/strawberry.glb');
  void loadGlbTemplate('/assets/garden/corn.glb');

  // Shared geometries for foliage/props
  const boxGeo = tGeo(new THREE.BoxGeometry(1, 1, 1));
  const cylGeo = tGeo(new THREE.CylinderGeometry(1, 1, 1, 12));
  const coneGeo = tGeo(new THREE.ConeGeometry(1, 1, 10));
  const sphereGeo = tGeo(new THREE.IcosahedronGeometry(1, 1));
  const dodecaGeo = tGeo(new THREE.DodecahedronGeometry(1, 0));

  const addPart = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    castShadow = true
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = castShadow && !isSoftwareGl;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // ==================== BUILD PROCEDURAL COMPOSITE 3D ASSET PER CATALOG ID ====================
  const buildCatalogVisual = (
    catalogId: string,
    isGhost = false
  ): {
    visual: THREE.Group;
    swayTarget?: THREE.Object3D;
    waterJet?: THREE.Mesh;
    lightPools: THREE.Mesh[];
    emissiveMeshes: THREE.Mesh[];
  } => {
    const visual = new THREE.Group();
    const spec: GardenCatalogItem | undefined = GARDEN_CATALOG_BY_ID[catalogId];
    const lightPools: THREE.Mesh[] = [];
    const emissiveMeshes: THREE.Mesh[] = [];
    let swayTarget: THREE.Object3D | undefined;
    let waterJet: THREE.Mesh | undefined;

    const addWarmPool = (x: number, z: number, rad: number, color = 0xffc668) => {
      if (isGhost) return;
      const pMat = new THREE.MeshBasicMaterial({
        map: textures.lightPool,
        color,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
      const pm = new THREE.Mesh(poolGeo, pMat);
      pm.scale.set(rad * 2, 1, rad * 2);
      pm.position.set(x, 0.06, z);
      pm.renderOrder = 10;
      visual.add(pm);
      lightPools.push(pm);
    };

    switch (catalogId) {
      case 'tree_oak': {
        addPart(visual, cylGeo, barkMat, 0, 0.95, 0, 0.22, 1.9, 0.22);
        addPart(visual, cylGeo, barkMat, 0, 0.14, 0, 0.34, 0.28, 0.34);
        const canopy = new THREE.Group();
        canopy.position.set(0, 2.2, 0);
        addPart(canopy, dodecaGeo, foliageRichMat, 0, 0.2, 0, 1.15, 0.92, 1.15);
        addPart(canopy, dodecaGeo, foliageMidMat, -0.58, -0.05, 0.42, 0.72, 0.65, 0.72);
        addPart(canopy, dodecaGeo, foliageDeepMat, 0.62, -0.1, -0.35, 0.68, 0.62, 0.68);
        addPart(canopy, dodecaGeo, foliageMidMat, 0.1, 0.72, 0.1, 0.75, 0.6, 0.75);
        visual.add(canopy);
        swayTarget = canopy;
        break;
      }
      case 'tree_cypress': {
        addPart(visual, cylGeo, barkMat, 0, 0.45, 0, 0.14, 0.9, 0.14);
        const canopy = new THREE.Group();
        canopy.position.set(0, 0.85, 0);
        addPart(canopy, coneGeo, foliageDeepMat, 0, 0.85, 0, 0.65, 1.7, 0.65);
        addPart(canopy, coneGeo, foliageRichMat, 0, 1.65, 0, 0.52, 1.5, 0.52);
        addPart(canopy, coneGeo, foliageMidMat, 0, 2.35, 0, 0.34, 1.1, 0.34);
        visual.add(canopy);
        swayTarget = canopy;
        break;
      }
      case 'tree_cherry': {
        addPart(visual, cylGeo, barkMat, 0, 0.85, 0, 0.18, 1.7, 0.18);
        const canopy = new THREE.Group();
        canopy.position.set(0, 2.0, 0);
        addPart(canopy, dodecaGeo, cherryPetalMat, 0, 0.25, 0, 1.1, 0.78, 1.1);
        addPart(canopy, dodecaGeo, cherryCoreMat, -0.55, 0.05, 0.42, 0.68, 0.56, 0.68);
        addPart(canopy, dodecaGeo, cherryPetalMat, 0.58, 0.1, -0.35, 0.66, 0.54, 0.66);
        addPart(canopy, dodecaGeo, cherryCoreMat, 0.05, 0.65, 0, 0.68, 0.5, 0.68);
        visual.add(canopy);
        swayTarget = canopy;
        break;
      }
      case 'tree_palm': {
        for (let i = 0; i < 4; i++) {
          const seg = addPart(visual, cylGeo, palmTrunkMat, i * 0.05, 0.4 + i * 0.58, 0, 0.16 - i * 0.02, 0.64, 0.16 - i * 0.02);
          seg.rotation.z = -0.08;
        }
        const fronds = new THREE.Group();
        fronds.position.set(0.18, 2.55, 0);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const fg = new THREE.Group();
          fg.rotation.y = a;
          const leaf = addPart(fg, coneGeo, i % 2 === 0 ? foliageRichMat : foliageMidMat, 0.58, -0.06, 0, 0.24, 1.15, 0.12);
          leaf.rotation.z = -Math.PI * 0.36;
          fronds.add(fg);
        }
        visual.add(fronds);
        swayTarget = fronds;
        break;
      }
      case 'tree_pine': {
        addPart(visual, cylGeo, barkMat, 0, 0.45, 0, 0.18, 0.9, 0.18);
        const canopy = new THREE.Group();
        canopy.position.set(0, 0.72, 0);
        addPart(canopy, coneGeo, foliageDeepMat, 0, 0.62, 0, 1.24, 1.28, 1.24);
        addPart(canopy, coneGeo, foliageRichMat, 0, 1.38, 0, 0.98, 1.18, 0.98);
        addPart(canopy, coneGeo, foliageDeepMat, 0, 2.08, 0, 0.72, 1.05, 0.72);
        addPart(canopy, coneGeo, foliageMidMat, 0, 2.68, 0, 0.46, 0.85, 0.46);
        visual.add(canopy);
        swayTarget = canopy;
        break;
      }
      case 'tree_decorative': {
        addPart(visual, cylGeo, terracottaMat, 0, 0.22, 0, 0.3, 0.44, 0.3);
        addPart(visual, cylGeo, soilMat, 0, 0.42, 0, 0.26, 0.05, 0.26, false);
        addPart(visual, cylGeo, barkMat, 0, 0.86, 0, 0.08, 0.92, 0.08);
        const canopy = new THREE.Group();
        canopy.position.set(0, 1.35, 0);
        addPart(canopy, sphereGeo, foliageRichMat, 0, 0.06, 0, 0.48, 0.44, 0.48);
        addPart(canopy, sphereGeo, foliageMidMat, -0.32, -0.1, 0.16, 0.28, 0.26, 0.28);
        addPart(canopy, sphereGeo, foliageMidMat, 0.3, 0.02, -0.18, 0.26, 0.24, 0.26);
        addPart(canopy, sphereGeo, marigoldMat, 0.16, 0.22, 0.26, 0.075, 0.07, 0.075, false);
        addPart(canopy, sphereGeo, cherryPetalMat, -0.2, 0.18, -0.22, 0.075, 0.07, 0.075, false);
        visual.add(canopy);
        swayTarget = canopy;
        break;
      }
      case 'flower_rose_bed':
      case 'flower_tulip_bed': {
        const bloomMat = catalogId === 'flower_rose_bed' ? roseMat : tulipGoldMat;
        const altMat = catalogId === 'flower_rose_bed' ? marigoldMat : tulipCoralMat;
        addPart(visual, boxGeo, woodDarkMat, 0, 0.11, 0, 1.5, 0.22, 0.96);
        addPart(visual, boxGeo, soilMat, 0, 0.2, 0, 1.34, 0.08, 0.8, false);
        const cluster = new THREE.Group();
        for (let ix = -2; ix <= 2; ix++) {
          for (let iz = -1; iz <= 1; iz++) {
            const px = ix * 0.24;
            const pz = iz * 0.22;
            addPart(cluster, cylGeo, foliageRichMat, px, 0.31, pz, 0.035, 0.18, 0.035, false);
            addPart(cluster, sphereGeo, (ix + iz) % 2 === 0 ? bloomMat : altMat, px, 0.44, pz, 0.095, 0.095, 0.095, false);
          }
        }
        visual.add(cluster);
        swayTarget = cluster;
        break;
      }
      case 'flower_lavender': {
        addPart(visual, boxGeo, limestoneMat, 0, 0.08, 0, 1.36, 0.16, 0.62);
        addPart(visual, boxGeo, soilMat, 0, 0.14, 0, 1.22, 0.08, 0.48, false);
        const spikes = new THREE.Group();
        for (let i = -3; i <= 3; i++) {
          const sx = i * 0.17;
          addPart(spikes, cylGeo, foliageMidMat, sx, 0.28, (i % 2) * 0.08, 0.025, 0.24, 0.025, false);
          addPart(spikes, coneGeo, lavenderMat, sx, 0.45, (i % 2) * 0.08, 0.055, 0.22, 0.055, false);
        }
        visual.add(spikes);
        swayTarget = spikes;
        break;
      }
      case 'flower_sunflower': {
        addPart(visual, cylGeo, soilMat, 0, 0.05, 0, 0.46, 0.1, 0.46, false);
        const sunGrp = new THREE.Group();
        const coords: Array<[number, number, number]> = [
          [0, 0, 0.95],
          [-0.22, 0.18, 0.78],
          [0.24, -0.14, 0.84],
          [-0.16, -0.22, 0.72],
        ];
        for (const [sx, sz, h] of coords) {
          addPart(sunGrp, cylGeo, foliageRichMat, sx, h * 0.5, sz, 0.03, h, 0.03, false);
          addPart(sunGrp, cylGeo, tulipGoldMat, sx, h + 0.02, sz, 0.16, 0.05, 0.16, false);
          addPart(sunGrp, cylGeo, woodDarkMat, sx, h + 0.045, sz, 0.08, 0.055, 0.08, false);
        }
        visual.add(sunGrp);
        swayTarget = sunGrp;
        break;
      }
      case 'plant_fern': {
        const fern = new THREE.Group();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const fg = new THREE.Group();
          fg.rotation.y = a;
          const frond = addPart(fg, coneGeo, i % 2 === 0 ? foliageMidMat : foliageRichMat, 0.26, 0.24, 0, 0.12, 0.65, 0.06, false);
          frond.rotation.z = -Math.PI * 0.34;
          fern.add(fg);
        }
        visual.add(fern);
        swayTarget = fern;
        break;
      }
      case 'plant_potted_palm': {
        addPart(visual, cylGeo, terracottaMat, 0, 0.26, 0, 0.26, 0.52, 0.26);
        addPart(visual, cylGeo, brassMat, 0, 0.52, 0, 0.29, 0.05, 0.29, false);
        const fronds = new THREE.Group();
        fronds.position.set(0, 0.55, 0);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const fg = new THREE.Group();
          fg.rotation.y = a;
          const leaf = addPart(fg, coneGeo, foliageRichMat, 0.28, 0.34, 0, 0.12, 0.72, 0.06, true);
          leaf.rotation.z = -Math.PI * 0.28;
          fronds.add(fg);
        }
        visual.add(fronds);
        swayTarget = fronds;
        break;
      }
      case 'plant_tomato':
      case 'plant_strawberry':
      case 'plant_corn': {
        // Low raised cedar planter base + async real GLB crop mesh from reference repo!
        addPart(visual, boxGeo, woodTeakMat, 0, 0.1, 0, 0.96, 0.2, 0.96);
        addPart(visual, boxGeo, soilMat, 0, 0.18, 0, 0.84, 0.06, 0.84, false);
        const cropHolder = new THREE.Group();
        cropHolder.position.set(0, 0.2, 0);
        // Clean immediate placeholder sprouts while GLB completes async load
        const tempMesh = addPart(
          cropHolder,
          dodecaGeo,
          catalogId === 'plant_corn' ? tulipGoldMat : foliageMidMat,
          0,
          0.35,
          0,
          0.26,
          0.38,
          0.26
        );
        visual.add(cropHolder);
        swayTarget = cropHolder;
        if (spec?.glbModel && !isGhost) {
          void loadGlbTemplate(spec.glbModel).then((tpl) => {
            if (!tpl) return;
            cropHolder.remove(tempMesh);
            const clone = tpl.clone(true);
            cropHolder.add(clone);
          });
        }
        break;
      }
      case 'grass_emerald_turf': {
        addPart(visual, cylGeo, turfMat, 0, 0.025, 0, 1.0, 0.05, 1.0, false);
        break;
      }
      case 'grass_meadow_tuft': {
        const tufts = new THREE.Group();
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          const r = (i % 3) * 0.16;
          const b = addPart(
            tufts,
            coneGeo,
            i % 2 === 0 ? grassBladeMat : foliageMidMat,
            Math.cos(a) * r,
            0.22,
            Math.sin(a) * r,
            0.06,
            0.44,
            0.06,
            false
          );
          b.rotation.z = (Math.random() - 0.5) * 0.35;
          b.rotation.x = (Math.random() - 0.5) * 0.35;
        }
        visual.add(tufts);
        swayTarget = tufts;
        break;
      }
      case 'grass_clover_ring': {
        addPart(visual, cylGeo, foliageMidMat, 0, 0.03, 0, 0.68, 0.06, 0.68, false);
        addPart(visual, cylGeo, grassBladeMat, 0.2, 0.045, -0.15, 0.35, 0.06, 0.35, false);
        addPart(visual, cylGeo, foliageRichMat, -0.22, 0.045, 0.18, 0.3, 0.06, 0.3, false);
        break;
      }
      case 'bush_boxwood': {
        addPart(visual, boxGeo, foliageDeepMat, 0, 0.42, 0, 1.65, 0.84, 0.78);
        addPart(visual, boxGeo, foliageRichMat, 0, 0.84, 0, 1.56, 0.1, 0.7, false);
        break;
      }
      case 'bush_hydrangea': {
        const hg = new THREE.Group();
        addPart(hg, dodecaGeo, foliageRichMat, 0, 0.44, 0, 0.68, 0.54, 0.68);
        const bloomCoords: Array<[number, number, number]> = [
          [0, 0.78, 0],
          [-0.36, 0.56, 0.28],
          [0.36, 0.58, -0.24],
          [-0.25, 0.62, -0.34],
          [0.28, 0.52, 0.32],
        ];
        for (const [bx, by, bz] of bloomCoords) {
          addPart(hg, sphereGeo, hydrangeaMat, bx, by, bz, 0.19, 0.17, 0.19, false);
        }
        visual.add(hg);
        swayTarget = hg;
        break;
      }
      case 'bush_topiary': {
        addPart(visual, cylGeo, terracottaMat, 0, 0.24, 0, 0.26, 0.48, 0.26);
        addPart(visual, cylGeo, brassMat, 0, 0.48, 0, 0.28, 0.04, 0.28, false);
        addPart(visual, cylGeo, barkMat, 0, 0.9, 0, 0.06, 0.9, 0.06);
        addPart(visual, sphereGeo, foliageRichMat, 0, 0.82, 0, 0.36, 0.32, 0.36);
        addPart(visual, sphereGeo, foliageMidMat, 0, 1.32, 0, 0.26, 0.24, 0.26);
        addPart(visual, coneGeo, foliageRichMat, 0, 1.68, 0, 0.18, 0.28, 0.18);
        break;
      }
      case 'furn_bench_wood': {
        addPart(visual, boxGeo, ironMat, -0.78, 0.22, 0, 0.08, 0.44, 0.56);
        addPart(visual, boxGeo, ironMat, 0.78, 0.22, 0, 0.08, 0.44, 0.56);
        addPart(visual, boxGeo, woodTeakMat, 0, 0.44, 0.04, 1.78, 0.08, 0.52);
        addPart(visual, boxGeo, woodTeakMat, 0, 0.8, -0.22, 1.78, 0.44, 0.08);
        addPart(visual, boxGeo, woodDarkMat, -0.82, 0.62, 0, 0.08, 0.08, 0.56);
        addPart(visual, boxGeo, woodDarkMat, 0.82, 0.62, 0, 0.08, 0.08, 0.56);
        break;
      }
      case 'furn_bench_iron': {
        addPart(visual, boxGeo, ironMat, -0.78, 0.24, 0, 0.08, 0.48, 0.54);
        addPart(visual, boxGeo, ironMat, 0.78, 0.24, 0, 0.08, 0.48, 0.54);
        addPart(visual, boxGeo, ironMat, 0, 0.44, 0.04, 1.76, 0.07, 0.5);
        addPart(visual, boxGeo, brassMat, 0, 0.82, -0.22, 1.76, 0.06, 0.06, false);
        addPart(visual, boxGeo, ironMat, 0, 0.7, -0.22, 1.74, 0.34, 0.06);
        break;
      }
      case 'furn_bistro_set': {
        addPart(visual, cylGeo, ironMat, 0, 0.38, 0, 0.08, 0.76, 0.08);
        addPart(visual, cylGeo, ironMat, 0, 0.04, 0, 0.34, 0.08, 0.34);
        addPart(visual, cylGeo, marbleWhiteMat, 0, 0.76, 0, 0.52, 0.06, 0.52);
        addPart(visual, cylGeo, brassMat, 0, 0.75, 0, 0.54, 0.04, 0.54, false);
        for (const sx of [-0.76, 0.76]) {
          addPart(visual, cylGeo, ironMat, sx, 0.22, 0, 0.22, 0.44, 0.22);
          addPart(visual, boxGeo, woodTeakMat, sx, 0.44, 0, 0.38, 0.05, 0.38);
          addPart(visual, boxGeo, ironMat, sx + Math.sign(sx) * 0.16, 0.72, 0, 0.05, 0.48, 0.36);
        }
        break;
      }
      case 'furn_pergola_arch': {
        for (const sx of [-1.05, 1.05]) {
          addPart(visual, boxGeo, limestoneMat, sx, 0.18, 0, 0.32, 0.36, 0.32);
          addPart(visual, boxGeo, woodDarkMat, sx, 1.35, 0, 0.18, 2.3, 0.18);
          addPart(visual, dodecaGeo, foliageRichMat, sx, 1.15, 0.08, 0.24, 0.42, 0.24, false);
        }
        addPart(visual, boxGeo, woodTeakMat, 0, 2.48, 0, 2.5, 0.16, 0.52);
        addPart(visual, boxGeo, foliageMidMat, 0, 2.6, 0, 2.25, 0.14, 0.42, false);
        addPart(visual, sphereGeo, roseMat, -0.5, 2.64, 0.14, 0.1, 0.1, 0.1, false);
        addPart(visual, sphereGeo, roseMat, 0.45, 2.64, -0.14, 0.1, 0.1, 0.1, false);
        break;
      }
      case 'furn_outdoor_table': {
        for (const sx of [-0.68, 0.68]) {
          for (const sz of [-0.36, 0.36]) {
            addPart(visual, boxGeo, ironMat, sx, 0.36, sz, 0.07, 0.72, 0.07);
          }
        }
        addPart(visual, boxGeo, woodDarkMat, 0, 0.68, 0, 1.48, 0.05, 0.84);
        addPart(visual, boxGeo, woodTeakMat, 0, 0.74, 0, 1.62, 0.07, 0.94);
        addPart(visual, boxGeo, brassMat, 0, 0.77, 0, 1.64, 0.015, 0.96, false);
        break;
      }
      case 'furn_garden_chair': {
        for (const sx of [-0.24, 0.24]) {
          for (const sz of [-0.22, 0.22]) {
            addPart(visual, boxGeo, ironMat, sx, 0.22, sz, 0.045, 0.44, 0.045);
          }
        }
        addPart(visual, boxGeo, woodTeakMat, 0, 0.45, 0, 0.56, 0.06, 0.52);
        addPart(visual, boxGeo, woodTeakMat, 0, 0.76, -0.23, 0.56, 0.44, 0.055);
        addPart(visual, boxGeo, woodDarkMat, -0.26, 0.6, 0, 0.05, 0.05, 0.5);
        addPart(visual, boxGeo, woodDarkMat, 0.26, 0.6, 0, 0.05, 0.05, 0.5);
        break;
      }
      case 'furn_umbrella': {
        const canopyMat = tMat(new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: 0.82 }));
        addPart(visual, cylGeo, riverStoneMat, 0, 0.08, 0, 0.42, 0.16, 0.42);
        addPart(visual, cylGeo, ironMat, 0, 1.25, 0, 0.055, 2.38, 0.055);
        addPart(visual, coneGeo, canopyMat, 0, 2.38, 0, 1.55, 0.62, 1.55);
        addPart(visual, cylGeo, brassMat, 0, 2.71, 0, 0.09, 0.12, 0.09, false);
        break;
      }
      case 'furn_gazebo': {
        const roofMat = tMat(new THREE.MeshStandardMaterial({ color: 0x3b444f, roughness: 0.58, metalness: 0.22 }));
        addPart(visual, cylGeo, limestoneMat, 0, 0.08, 0, 2.05, 0.16, 2.05, false);
        for (const [cx, cz] of [[-1.38, -1.38], [1.38, -1.38], [-1.38, 1.38], [1.38, 1.38]]) {
          addPart(visual, boxGeo, limestoneMat, cx, 0.34, cz, 0.28, 0.44, 0.28);
          addPart(visual, cylGeo, woodTeakMat, cx, 1.52, cz, 0.11, 2.2, 0.11);
        }
        addPart(visual, boxGeo, woodDarkMat, 0, 2.66, -1.38, 2.94, 0.16, 0.18);
        addPart(visual, boxGeo, woodDarkMat, 0, 2.66, 1.38, 2.94, 0.16, 0.18);
        addPart(visual, boxGeo, woodDarkMat, -1.38, 2.66, 0, 0.18, 0.16, 2.94);
        addPart(visual, boxGeo, woodDarkMat, 1.38, 2.66, 0, 0.18, 0.16, 2.94);
        const roof = addPart(visual, coneGeo, roofMat, 0, 3.36, 0, 2.38, 1.34, 2.38);
        roof.rotation.y = Math.PI / 4;
        addPart(visual, sphereGeo, brassMat, 0, 4.08, 0, 0.12, 0.12, 0.12, false);
        break;
      }
      case 'path_cobble_tile': {
        addPart(visual, boxGeo, limestoneMat, 0, 0.035, 0, 1.9, 0.07, 1.9, false);
        addPart(visual, boxGeo, cobbleMat, 0, 0.055, 0, 1.72, 0.05, 1.72, false);
        break;
      }
      case 'path_stepping_stones': {
        const stones: Array<[number, number, number, number]> = [
          [-0.45, -0.35, 0.52, 0.44],
          [0.32, -0.18, 0.58, 0.46],
          [-0.25, 0.36, 0.48, 0.42],
          [0.44, 0.42, 0.44, 0.38],
        ];
        for (const [sx, sz, w, d] of stones) {
          addPart(visual, cylGeo, limestoneMat, sx, 0.04, sz, w * 0.55, 0.07, d * 0.55, false);
        }
        break;
      }
      case 'path_stone_border': {
        addPart(visual, boxGeo, limestoneMat, 0, 0.09, 0, 1.85, 0.18, 0.24, false);
        addPart(visual, boxGeo, marbleWhiteMat, 0, 0.19, 0, 1.88, 0.04, 0.26, false);
        break;
      }
      case 'deco_garden_fence': {
        const picketMat = tMat(new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.68 }));
        addPart(visual, boxGeo, woodDarkMat, -0.95, 0.46, 0, 0.12, 0.92, 0.12);
        addPart(visual, boxGeo, woodDarkMat, 0.95, 0.46, 0, 0.12, 0.92, 0.12);
        addPart(visual, boxGeo, brassMat, -0.95, 0.95, 0, 0.14, 0.06, 0.14, false);
        addPart(visual, boxGeo, brassMat, 0.95, 0.95, 0, 0.14, 0.06, 0.14, false);
        addPart(visual, boxGeo, picketMat, 0, 0.28, 0, 1.82, 0.07, 0.06);
        addPart(visual, boxGeo, picketMat, 0, 0.68, 0, 1.82, 0.07, 0.06);
        for (let i = -3; i <= 3; i++) {
          const px = i * 0.23;
          addPart(visual, boxGeo, picketMat, px, 0.46, 0.03, 0.11, 0.84, 0.04);
        }
        break;
      }
      case 'fountain_tiered': {
        addPart(visual, cylGeo, limestoneMat, 0, 0.16, 0, 1.05, 0.32, 1.05);
        addPart(visual, cylGeo, waterMat, 0, 0.24, 0, 0.88, 0.14, 0.88, false);
        addPart(visual, cylGeo, limestoneMat, 0, 0.62, 0, 0.22, 0.72, 0.22);
        addPart(visual, cylGeo, limestoneMat, 0, 0.96, 0, 0.54, 0.14, 0.54);
        addPart(visual, cylGeo, waterMat, 0, 1.04, 0, 0.44, 0.06, 0.44, false);
        addPart(visual, cylGeo, brassMat, 0, 1.24, 0, 0.09, 0.34, 0.09);
        waterJet = addPart(visual, coneGeo, waterJetMat, 0, 1.56, 0, 0.18, 0.48, 0.18, false);
        addWarmPool(0, 0, 2.2, 0x38bdf8);
        break;
      }
      case 'fountain_lotus': {
        addPart(visual, cylGeo, riverStoneMat, 0, 0.22, 0, 0.8, 0.44, 0.8);
        addPart(visual, cylGeo, waterMat, 0, 0.38, 0, 0.66, 0.1, 0.66, false);
        addPart(visual, cylGeo, foliageRichMat, -0.22, 0.44, 0.14, 0.16, 0.03, 0.16, false);
        addPart(visual, sphereGeo, cherryPetalMat, -0.22, 0.48, 0.14, 0.08, 0.06, 0.08, false);
        addPart(visual, cylGeo, foliageRichMat, 0.2, 0.44, -0.18, 0.14, 0.03, 0.14, false);
        waterJet = addPart(visual, coneGeo, waterJetMat, 0, 0.6, 0, 0.12, 0.32, 0.12, false);
        addWarmPool(0, 0, 1.8, 0x38bdf8);
        break;
      }
      case 'fountain_spout': {
        addPart(visual, cylGeo, limestoneMat, 0, 0.14, 0, 0.78, 0.28, 0.78);
        addPart(visual, cylGeo, waterMat, 0, 0.22, 0, 0.64, 0.1, 0.64, false);
        addPart(visual, cylGeo, terracottaMat, 0, 0.62, -0.16, 0.24, 0.62, 0.24);
        waterJet = addPart(visual, coneGeo, waterJetMat, 0, 0.56, 0.1, 0.12, 0.44, 0.12, false);
        addWarmPool(0, 0, 1.7, 0x38bdf8);
        break;
      }
      case 'fountain_water_feature': {
        const slateMat = tMat(new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.66, metalness: 0.14 }));
        addPart(visual, boxGeo, slateMat, 0, 0.12, 0.16, 1.68, 0.24, 1.24);
        addPart(visual, boxGeo, waterMat, 0, 0.2, 0.18, 1.44, 0.1, 1.0, false);
        addPart(visual, boxGeo, slateMat, 0, 0.55, -0.34, 1.26, 0.86, 0.28);
        addPart(visual, boxGeo, slateMat, 0, 0.92, -0.44, 0.74, 0.68, 0.2);
        waterJet = addPart(visual, boxGeo, waterJetMat, 0, 0.6, -0.14, 0.56, 0.78, 0.08, false);
        addWarmPool(0, 0.15, 2.3, 0x22d3ee);
        break;
      }
      case 'light_lantern_post': {
        addPart(visual, cylGeo, ironMat, 0, 0.16, 0, 0.18, 0.32, 0.18);
        addPart(visual, cylGeo, ironMat, 0, 1.15, 0, 0.06, 2.0, 0.06);
        addPart(visual, cylGeo, brassMat, 0, 2.15, 0, 0.14, 0.08, 0.14, false);
        const lanternMat = tMat(
          new THREE.MeshStandardMaterial({
            color: 0xffe4a0,
            emissive: 0xffb347,
            emissiveIntensity: 1.6,
            roughness: 0.2,
          })
        );
        const globe = addPart(visual, sphereGeo, lanternMat, 0, 2.34, 0, 0.18, 0.22, 0.18, false);
        emissiveMeshes.push(globe);
        addPart(visual, coneGeo, ironMat, 0, 2.58, 0, 0.24, 0.16, 0.24);
        addWarmPool(0, 0, 3.6, 0xffbe60);
        break;
      }
      case 'light_bollard': {
        addPart(visual, cylGeo, ironMat, 0, 0.28, 0, 0.09, 0.56, 0.09);
        const lensMat = tMat(
          new THREE.MeshStandardMaterial({
            color: 0xffe8b0,
            emissive: 0xffae42,
            emissiveIntensity: 1.5,
            roughness: 0.22,
          })
        );
        const lens = addPart(visual, cylGeo, lensMat, 0, 0.62, 0, 0.085, 0.14, 0.085, false);
        emissiveMeshes.push(lens);
        addPart(visual, coneGeo, brassMat, 0, 0.74, 0, 0.12, 0.1, 0.12);
        addWarmPool(0, 0, 2.3, 0xffbe60);
        break;
      }
      case 'light_string_arch': {
        addPart(visual, cylGeo, woodDarkMat, -0.95, 1.1, 0, 0.07, 2.2, 0.07);
        addPart(visual, cylGeo, woodDarkMat, 0.95, 1.1, 0, 0.07, 2.2, 0.07);
        addPart(visual, boxGeo, ironMat, 0, 2.16, 0, 1.92, 0.03, 0.03, false);
        const bulbMat = tMat(
          new THREE.MeshStandardMaterial({
            color: 0xfff0b5,
            emissive: 0xffbe55,
            emissiveIntensity: 1.8,
            roughness: 0.18,
          })
        );
        for (let i = -2; i <= 2; i++) {
          const droop = Math.cos(i * 0.48) * 0.12;
          const bulb = addPart(visual, sphereGeo, bulbMat, i * 0.36, 1.96 + droop, 0, 0.07, 0.09, 0.07, false);
          emissiveMeshes.push(bulb);
        }
        addWarmPool(0, 0, 3.8, 0xffc870);
        break;
      }
      case 'deco_boulders': {
        addPart(visual, dodecaGeo, riverStoneMat, -0.18, 0.24, 0.06, 0.44, 0.32, 0.38);
        addPart(visual, dodecaGeo, limestoneMat, 0.34, 0.16, -0.14, 0.3, 0.22, 0.28);
        addPart(visual, dodecaGeo, riverStoneMat, 0.14, 0.12, 0.32, 0.22, 0.16, 0.22);
        addPart(visual, cylGeo, foliageMidMat, -0.35, 0.05, -0.25, 0.22, 0.06, 0.22, false);
        break;
      }
      case 'deco_flower_pot': {
        addPart(visual, cylGeo, terracottaMat, 0, 0.24, 0, 0.26, 0.48, 0.26);
        addPart(visual, cylGeo, soilMat, 0, 0.46, 0, 0.22, 0.06, 0.22, false);
        addPart(visual, dodecaGeo, foliageRichMat, 0, 0.56, 0, 0.28, 0.18, 0.28, false);
        addPart(visual, sphereGeo, marigoldMat, -0.12, 0.68, 0.08, 0.09, 0.08, 0.09, false);
        addPart(visual, sphereGeo, tulipGoldMat, 0.12, 0.7, -0.06, 0.09, 0.08, 0.09, false);
        addPart(visual, sphereGeo, marigoldMat, 0.02, 0.74, 0.12, 0.08, 0.08, 0.08, false);
        break;
      }
      case 'deco_statue': {
        addPart(visual, boxGeo, limestoneMat, 0, 0.12, 0, 0.74, 0.24, 0.74);
        addPart(visual, boxGeo, marbleWhiteMat, 0, 0.58, 0, 0.5, 0.72, 0.5);
        addPart(visual, boxGeo, limestoneMat, 0, 0.96, 0, 0.6, 0.1, 0.6);
        addPart(visual, cylGeo, marbleWhiteMat, 0, 1.14, 0, 0.16, 0.26, 0.16);
        addPart(visual, boxGeo, marbleWhiteMat, 0, 1.38, 0, 0.46, 0.32, 0.24);
        addPart(visual, sphereGeo, marbleWhiteMat, 0, 1.7, 0, 0.17, 0.2, 0.17);
        break;
      }
      case 'deco_birdbath': {
        addPart(visual, cylGeo, limestoneMat, 0, 0.08, 0, 0.32, 0.16, 0.32);
        addPart(visual, cylGeo, limestoneMat, 0, 0.48, 0, 0.13, 0.72, 0.13);
        addPart(visual, cylGeo, limestoneMat, 0, 0.88, 0, 0.44, 0.12, 0.44);
        addPart(visual, cylGeo, waterMat, 0, 0.93, 0, 0.36, 0.04, 0.36, false);
        break;
      }
      case 'deco_sundial':
      default: {
        addPart(visual, boxGeo, limestoneMat, 0, 0.1, 0, 0.56, 0.2, 0.56);
        addPart(visual, cylGeo, marbleWhiteMat, 0, 0.52, 0, 0.16, 0.7, 0.16);
        addPart(visual, cylGeo, brassMat, 0, 0.92, 0, 0.28, 0.06, 0.28);
        const gnomon = addPart(visual, coneGeo, brassMat, 0, 1.04, 0, 0.06, 0.22, 0.16);
        gnomon.rotation.x = 0.4;
        break;
      }
    }

    if (isGhost) {
      visual.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = false;
          m.receiveShadow = false;
        }
      });
    }

    return { visual, swayTarget, waterJet, lightPools, emissiveMeshes };
  };

  // ==================== GHOST PREVIEW & SELECTION RINGS ====================
  let previewCatalogId: string | null = null;
  let previewVisualGroup: THREE.Group | null = null;
  const previewRingMat = tMat(
    new THREE.MeshBasicMaterial({
      color: 0x3ef0c7,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const previewRingGeo = tGeo(new THREE.RingGeometry(0.75, 0.96, 28));
  previewRingGeo.rotateX(-Math.PI / 2);
  const previewRing = new THREE.Mesh(previewRingGeo, previewRingMat);
  previewRing.position.y = 0.065;
  previewRing.renderOrder = 30;
  previewGroup.add(previewRing);

  const selectRingMat = tMat(
    new THREE.MeshBasicMaterial({
      color: 0xf0be62,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const selectRing = new THREE.Mesh(tGeo(new THREE.RingGeometry(0.85, 1.06, 28)).rotateX(-Math.PI / 2), selectRingMat);
  selectRing.position.y = 0.068;
  selectRing.visible = false;
  selectRing.renderOrder = 31;
  group.add(selectRing);

  const hoverRingMat = tMat(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const hoverRing = new THREE.Mesh(tGeo(new THREE.RingGeometry(0.78, 0.94, 24)).rotateX(-Math.PI / 2), hoverRingMat);
  hoverRing.position.y = 0.066;
  hoverRing.visible = false;
  hoverRing.renderOrder = 29;
  group.add(hoverRing);

  // ==================== SYNCED PLACED GARDEN INSTANCES ====================
  const entries = new Map<string, GardenInstanceEntry>();
  let currentLighting: GardenTimeOfDay = 'dusk';
  let selectedId: string | null = null;
  let hoveredId: string | null = null;

  const applyLightingToEntry = (entry: GardenInstanceEntry, lighting: GardenTimeOfDay) => {
    const poolMult = lighting === 'night' ? 1.55 : lighting === 'dusk' ? 1.1 : 0.35;
    const emissiveMult = lighting === 'night' ? 2.1 : lighting === 'dusk' ? 1.4 : 0.55;
    for (const lp of entry.lightPools) {
      const m = lp.material as THREE.MeshBasicMaterial;
      m.opacity = Math.min(0.68, 0.34 * poolMult);
    }
    for (const em of entry.emissiveMeshes) {
      const m = em.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = emissiveMult;
    }
  };

  const disposeEntry = (entry: GardenInstanceEntry) => {
    itemsGroup.remove(entry.root);
    for (const lp of entry.lightPools) {
      (lp.material as THREE.Material).dispose();
    }
  };

  const syncItems = (items: GardenPlacedItem[], lighting: GardenTimeOfDay) => {
    currentLighting = lighting;
    const nextIds = new Set(items.map((i) => i.id));
    for (const [id, existing] of entries.entries()) {
      if (!nextIds.has(id)) {
        disposeEntry(existing);
        entries.delete(id);
      }
    }

    for (const item of items) {
      const existing = entries.get(item.id);
      if (existing && existing.item.catalogId === item.catalogId) {
        existing.item = { ...item };
        existing.root.position.set(item.x, 0, item.z);
        existing.root.rotation.y = item.rotY;
        const s = item.scale || 1;
        existing.root.scale.setScalar(s);
        applyLightingToEntry(existing, lighting);
      } else {
        if (existing) {
          disposeEntry(existing);
          entries.delete(item.id);
        }
        const built = buildCatalogVisual(item.catalogId, false);
        const root = new THREE.Group();
        root.position.set(item.x, 0, item.z);
        root.rotation.y = item.rotY;
        root.add(built.visual);

        const spec = GARDEN_CATALOG_BY_ID[item.catalogId];
        const hitRad = Math.max(0.65, spec?.footprintRadius ?? 0.8);
        const hitMesh = new THREE.Mesh(hitBoxGeo, hitBoxMat);
        hitMesh.scale.set(hitRad, 1, hitRad);
        hitMesh.position.y = 0.9;
        hitMesh.userData.gardenItemId = item.id;
        root.add(hitMesh);

        itemsGroup.add(root);
        const entry: GardenInstanceEntry = {
          item: { ...item },
          root,
          hitMesh,
          spawnAnim: item.updatedAt > 1000 ? 0.15 : 1,
          swayPhase: (item.x * 0.37 + item.z * 0.53) % (Math.PI * 2),
          swayTarget: built.swayTarget,
          waterJet: built.waterJet,
          lightPools: built.lightPools,
          emissiveMeshes: built.emissiveMeshes,
        };
        applyLightingToEntry(entry, lighting);
        entries.set(item.id, entry);
      }
    }
  };

  const setLighting = (lighting: GardenTimeOfDay) => {
    currentLighting = lighting;
    for (const entry of entries.values()) {
      applyLightingToEntry(entry, lighting);
    }
  };

  const setEditMode = (enabled: boolean) => {
    gridHelper.visible = enabled;
    editOverlayGroup.visible = enabled;
    if (!enabled) {
      previewGroup.visible = false;
      selectRing.visible = false;
      hoverRing.visible = false;
      selectedId = null;
      hoveredId = null;
    }
  };

  const setPreview = (
    catalogId: string | null,
    x: number,
    z: number,
    rotY: number,
    valid: boolean,
    scale = 1
  ) => {
    if (!catalogId) {
      previewGroup.visible = false;
      return;
    }
    if (previewCatalogId !== catalogId) {
      if (previewVisualGroup) {
        previewGroup.remove(previewVisualGroup);
      }
      const built = buildCatalogVisual(catalogId, true);
      built.visual.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          if (Array.isArray(m.material)) return;
          const cloned = m.material.clone();
          cloned.transparent = true;
          cloned.opacity = 0.62;
          cloned.depthWrite = false;
          m.material = cloned;
        }
      });
      previewVisualGroup = built.visual;
      previewGroup.add(previewVisualGroup);
      previewCatalogId = catalogId;
    }
    const spec = GARDEN_CATALOG_BY_ID[catalogId];
    const safeScale = Math.max(0.5, Math.min(1.8, scale));
    const rad = Math.max(0.65, spec?.footprintRadius ?? 0.9) * safeScale;
    previewRing.scale.set(rad, 1, rad);
    previewRingMat.color.setHex(valid ? 0x3ef0c7 : 0xf43f5e);
    if (previewVisualGroup) {
      previewVisualGroup.rotation.y = rotY;
      previewVisualGroup.scale.setScalar(safeScale);
    }
    previewGroup.position.set(x, 0, z);
    previewGroup.visible = true;
  };

  const setSelectedId = (id: string | null) => {
    selectedId = id;
    if (!id || !entries.has(id)) {
      selectRing.visible = false;
      return;
    }
    const e = entries.get(id)!;
    const rad = Math.max(0.7, GARDEN_CATALOG_BY_ID[e.item.catalogId]?.footprintRadius ?? 0.9) * (e.item.scale || 1);
    selectRing.scale.set(rad, 1, rad);
    selectRing.position.set(e.item.x, 0.068, e.item.z);
    selectRing.visible = true;
  };

  const setHoveredId = (id: string | null) => {
    hoveredId = id;
    if (!id || id === selectedId || !entries.has(id)) {
      hoverRing.visible = false;
      return;
    }
    const e = entries.get(id)!;
    const rad = Math.max(0.68, GARDEN_CATALOG_BY_ID[e.item.catalogId]?.footprintRadius ?? 0.85) * (e.item.scale || 1);
    hoverRing.scale.set(rad, 1, rad);
    hoverRing.position.set(e.item.x, 0.066, e.item.z);
    hoverRing.visible = true;
  };

  const animate = (time: number, dt: number) => {
    if (selectRing.visible) {
      selectRing.rotation.y = time * 0.85;
      if (selectedId && entries.has(selectedId)) {
        const e = entries.get(selectedId)!;
        selectRing.position.set(e.item.x, 0.068, e.item.z);
      } else {
        selectRing.visible = false;
      }
    }
    if (hoverRing.visible && hoveredId && entries.has(hoveredId)) {
      const e = entries.get(hoveredId)!;
      hoverRing.position.set(e.item.x, 0.066, e.item.z);
    }

    for (const e of entries.values()) {
      if (e.spawnAnim < 1) {
        e.spawnAnim = Math.min(1, e.spawnAnim + dt * 4.2);
        const overshoot = 1 + Math.sin(e.spawnAnim * Math.PI) * 0.14;
        const targetS = e.item.scale || 1;
        e.root.scale.setScalar(targetS * e.spawnAnim * overshoot);
        if (e.spawnAnim >= 1) {
          e.root.scale.setScalar(targetS);
        }
      }
      if (e.swayTarget) {
        const sway = Math.sin(time * 1.45 + e.swayPhase) * 0.032;
        e.swayTarget.rotation.z = sway;
      }
      if (e.waterJet) {
        e.waterJet.scale.y = 0.88 + Math.sin(time * 5.2 + e.swayPhase) * 0.14;
        e.waterJet.rotation.y = time * 1.6;
      }
    }
  };

  return {
    group,
    groundPlane,
    getHitMeshes: () => {
      const out: THREE.Object3D[] = [];
      for (const e of entries.values()) out.push(e.hitMesh);
      return out;
    },
    syncItems,
    setLighting,
    setEditMode,
    setPreview,
    setSelectedId,
    setHoveredId,
    animate,
    dispose: () => {
      for (const e of entries.values()) disposeEntry(e);
      entries.clear();
      for (const d of disposables) d.dispose();
    },
  };
}
