/**
 * Interior decorative GLB props enhancement across existing house rooms.
 * Preserves ALL existing walls, doors, floors, colliders, bicycle path, and room dimensions.
 * Each GLB is loaded ONCE, cached, and cloned per placement (sharing GPU geometry & materials)
 * to keep mobile & PC frame rates smooth.
 *
 * Extracted 3D GLB Asset Attribution (via https://github.com/ErfanMo77/gltf-research-scenes):
 * - The Grey & White Room (potted_plant, round_side_table, wine_decanter, framed_painting): Wig42 (CC-BY 3.0)
 * - The White Room (table_lamp, books_stack, fruit_bowl): Jay-Artist (CC-BY 3.0)
 * - The Breakfast Room (tea_service): Wig42 (CC-BY 3.0)
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

interface PropPlacement {
  url: string;
  x: number;
  y: number;
  z: number;
  rotY?: number;
  scale?: number;
  castShadow?: boolean;
}

export interface InteriorPropsResult {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Curated grounded placements verified against existing furniture tops & room wall clearances:
 * - Entrance consoles: top y=1.09 at (-5.2, 15.2) & (5.2, 13.6)
 * - Central Hall alcoves: clear of compass rose emblem (r=4.4 around 0, 1.5) & bicycle loop
 * - Lounge coffee table: top y=0.605 at (-17.5, 11.2)
 * - Library reading table: top y=0.90 at (-17.5, -1.0)
 * - Study desk: top y=0.93 at (-17.5, -14.8)
 * - Dining banquet table: top y=0.89 at (17.5, 11.0); credenza top y=1.04 at (22.0, 14.4)
 * - Kitchen island marble top: y=0.98 at (17.5, -1.0); SE breakfast counter top: y=0.95 at (20.9, 4.35)
 * - Security Room desk top: y=1.07 at (5.5, -26.8)
 */
const PLACEMENTS: PropPlacement[] = [
  // Grand Entrance
  { url: '/assets/interior/potted_plant.glb', x: -6.7, y: 0, z: 11.2, rotY: 0.4, scale: 1.05, castShadow: true },
  { url: '/assets/interior/potted_plant.glb', x: 6.7, y: 0, z: 11.2, rotY: -0.5, scale: 1.05, castShadow: true },
  { url: '/assets/interior/table_lamp.glb', x: -5.85, y: 1.09, z: 15.15, scale: 0.92 },
  { url: '/assets/interior/framed_painting.glb', x: -5.6, y: 1.62, z: 16.72, rotY: 0, scale: 1.45 },
  { url: '/assets/interior/framed_painting.glb', x: 5.6, y: 1.62, z: 16.72, rotY: 0, scale: 1.45 },

  // Central Hall corner alcoves (outside compass rose & bicycle route)
  { url: '/assets/interior/round_side_table.glb', x: -6.4, y: 0, z: 1.8, scale: 0.92, castShadow: true },
  { url: '/assets/interior/table_lamp.glb', x: -6.4, y: 0.58, z: 1.8, scale: 0.95 },
  { url: '/assets/interior/round_side_table.glb', x: 6.4, y: 0, z: 1.8, scale: 0.92, castShadow: true },
  { url: '/assets/interior/wine_decanter.glb', x: 6.4, y: 0.58, z: 1.8, rotY: 0.6, scale: 1.0 },

  // Lounge (coffee table + corner side table + wall art)
  { url: '/assets/interior/tea_service.glb', x: -17.95, y: 0.605, z: 11.15, rotY: 0.25, scale: 0.92 },
  { url: '/assets/interior/wine_decanter.glb', x: -16.85, y: 0.605, z: 11.3, rotY: -0.4, scale: 1.02 },
  { url: '/assets/interior/round_side_table.glb', x: -21.2, y: 0, z: 14.3, scale: 0.88, castShadow: true },
  { url: '/assets/interior/table_lamp.glb', x: -21.2, y: 0.56, z: 14.3, scale: 0.96 },
  { url: '/assets/interior/framed_painting.glb', x: -13.6, y: 1.72, z: 16.72, rotY: 0, scale: 1.65 },

  // Library (reading table + stacked books + cozy corner lamp)
  { url: '/assets/interior/books_stack.glb', x: -22.25, y: 0.0, z: -3.2, rotY: 0.15, scale: 1.05 },
  { url: '/assets/interior/table_lamp.glb', x: -17.5, y: 0.90, z: -1.0, scale: 0.95 },
  { url: '/assets/interior/tea_service.glb', x: -16.85, y: 0.90, z: -0.65, rotY: 1.2, scale: 0.8 },
  { url: '/assets/interior/potted_plant.glb', x: -22.4, y: 0, z: -4.2, rotY: 0.9, scale: 1.02, castShadow: true },

  // Private Study (executive desk + side table + painting)
  { url: '/assets/interior/table_lamp.glb', x: -18.9, y: 0.93, z: -14.85, scale: 0.98 },
  { url: '/assets/interior/wine_decanter.glb', x: -16.2, y: 0.93, z: -14.65, rotY: -0.5, scale: 1.05 },
  { url: '/assets/interior/books_stack.glb', x: -13.3, y: 0, z: -19.8, rotY: -0.3, scale: 1.05 },
  { url: '/assets/interior/framed_painting.glb', x: -13.6, y: 1.72, z: -7.28, rotY: 0, scale: 1.55 },

  // Dining Room (banquet table + credenza + corner foliage)
  { url: '/assets/interior/fruit_bowl.glb', x: 16.4, y: 0.89, z: 11.0, scale: 1.22 },
  { url: '/assets/interior/wine_decanter.glb', x: 18.65, y: 0.89, z: 10.95, rotY: 0.8, scale: 1.15 },
  { url: '/assets/interior/tea_service.glb', x: 22.0, y: 1.04, z: 14.35, rotY: -Math.PI / 2, scale: 0.95 },
  { url: '/assets/interior/potted_plant.glb', x: 22.5, y: 0, z: 6.8, rotY: -1.1, scale: 1.08, castShadow: true },
  { url: '/assets/interior/framed_painting.glb', x: 13.6, y: 1.72, z: 16.72, rotY: 0, scale: 1.65 },

  // Kitchen (subtle countertop realism without blocking interactive appliances)
  { url: '/assets/interior/fruit_bowl.glb', x: 17.5, y: 0.97, z: -0.95, scale: 1.18 },
  { url: '/assets/interior/tea_service.glb', x: 21.65, y: 0.95, z: 4.35, rotY: Math.PI, scale: 0.82 },

  // Security Room (subtle lived-in desk accents)
  { url: '/assets/interior/table_lamp.glb', x: 3.9, y: 1.07, z: -26.8, scale: 0.88 },
  { url: '/assets/interior/books_stack.glb', x: 7.2, y: 1.07, z: -26.75, rotY: Math.PI / 2, scale: 0.72 },
];

export function buildInteriorProps(isSoftwareGl: boolean): InteriorPropsResult {
  const group = new THREE.Group();
  const loader = new GLTFLoader();
  const templateScenes = new Map<string, THREE.Object3D>();
  let disposed = false;

  const byUrl = new Map<string, PropPlacement[]>();
  for (const p of PLACEMENTS) {
    const arr = byUrl.get(p.url);
    if (arr) arr.push(p);
    else byUrl.set(p.url, [p]);
  }

  for (const [url, list] of byUrl.entries()) {
    loader.load(
      url,
      (gltf) => {
        if (disposed) {
          disposeTemplate(gltf.scene);
          return;
        }
        const tpl = gltf.scene;
        tpl.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            const sm = mat as THREE.MeshStandardMaterial;
            if (!sm) continue;
            if (sm.map) sm.map.colorSpace = THREE.SRGBColorSpace;
            sm.needsUpdate = true;
          }
        });
        templateScenes.set(url, tpl);

        for (const p of list) {
          const inst = tpl.clone(true);
          inst.scale.setScalar(p.scale ?? 1);
          inst.rotation.y = p.rotY ?? 0;
          inst.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            mesh.castShadow = Boolean(p.castShadow) && !isSoftwareGl;
            mesh.receiveShadow = true;
          });
          inst.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(inst);
          const shiftY = Number.isFinite(box.min.y) ? p.y - box.min.y : 0;
          inst.position.set(p.x, shiftY, p.z);
          group.add(inst);
        }
      },
      undefined,
      () => {
        // Non-fatal: continue gracefully if asset fails to fetch
      }
    );
  }

  return {
    group,
    dispose: () => {
      disposed = true;
      for (const tpl of templateScenes.values()) {
        disposeTemplate(tpl);
      }
      templateScenes.clear();
    },
  };
}

function disposeTemplate(root: THREE.Object3D): void {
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
