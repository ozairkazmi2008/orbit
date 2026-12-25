import type {
  GardenCategoryId,
  GardenJobProgress,
  GardenLayoutPresetId,
  GardenPlacedItem,
  GardenState,
  GardenTimeOfDay,
} from './types.ts';

export interface GardenCategoryMeta {
  id: GardenCategoryId;
  label: string;
  shortLabel: string;
  accentHex: string;
}

export interface GardenCatalogItem {
  id: string;
  name: string;
  category: GardenCategoryId;
  description: string;
  footprintRadius: number;
  collisionRadius: number; // 0 = walkable (grass, pathways, low ground flowers)
  defaultScale: number;
  previewColor: string;
  glbModel?: string; // Optional GLB path from public/assets/garden/
  emitsLight?: boolean;
}

export interface GardenJobDef {
  id: string;
  title: string;
  description: string;
  zoneHint: string;
  focusPoint: { x: number; z: number };
  categories: GardenCategoryId[]; // Categories that count toward this job (empty = any)
  targetCount: number;
  rewardPoints: number;
  badgeTitle: string;
}

export const GARDEN_CATEGORIES: GardenCategoryMeta[] = [
  { id: 'trees', label: 'Trees', shortLabel: 'Trees', accentHex: '#52b788' },
  { id: 'flowers', label: 'Flowers', shortLabel: 'Flowers', accentHex: '#f472b6' },
  { id: 'plants', label: 'Plants', shortLabel: 'Plants', accentHex: '#34d399' },
  { id: 'grass', label: 'Grass', shortLabel: 'Grass', accentHex: '#84cc16' },
  { id: 'bushes', label: 'Bushes', shortLabel: 'Bushes', accentHex: '#2dd4bf' },
  { id: 'furniture', label: 'Garden Furniture', shortLabel: 'Furniture', accentHex: '#eab308' },
  { id: 'pathways', label: 'Paths & Fences', shortLabel: 'Paths', accentHex: '#cbd5e1' },
  { id: 'fountains', label: 'Fountains & Water', shortLabel: 'Water', accentHex: '#38bdf8' },
  { id: 'lights', label: 'Lights & Lamps', shortLabel: 'Lights', accentHex: '#fbbf24' },
  { id: 'decorations', label: 'Garden Decorations', shortLabel: 'Decor', accentHex: '#f59e0b' },
];

export const GARDEN_CATALOG: GardenCatalogItem[] = [
  // 1. Trees
  {
    id: 'tree_oak',
    name: 'English Oak',
    category: 'trees',
    description: 'Broad emerald canopy framing the manor.',
    footprintRadius: 1.2,
    collisionRadius: 0.55,
    defaultScale: 1,
    previewColor: '#2d6a4f',
  },
  {
    id: 'tree_cypress',
    name: 'Tuscan Cypress',
    category: 'trees',
    description: 'Tall sculpted Mediterranean evergreen.',
    footprintRadius: 0.75,
    collisionRadius: 0.42,
    defaultScale: 1,
    previewColor: '#1b4332',
  },
  {
    id: 'tree_cherry',
    name: 'Blossom Tree',
    category: 'trees',
    description: 'Sakura canopy with soft pink blooms.',
    footprintRadius: 1.15,
    collisionRadius: 0.5,
    defaultScale: 1,
    previewColor: '#f472b6',
  },
  {
    id: 'tree_palm',
    name: 'Palm Tree',
    category: 'trees',
    description: 'Graceful arched courtyard palm.',
    footprintRadius: 1.0,
    collisionRadius: 0.42,
    defaultScale: 1,
    previewColor: '#40916c',
  },
  {
    id: 'tree_pine',
    name: 'Pine Tree',
    category: 'trees',
    description: 'Layered alpine pine conifer with rich needles.',
    footprintRadius: 1.05,
    collisionRadius: 0.48,
    defaultScale: 1,
    previewColor: '#14532d',
  },
  {
    id: 'tree_decorative',
    name: 'Decorative Tree',
    category: 'trees',
    description: 'Compact sculpted ornamental patio tree.',
    footprintRadius: 0.72,
    collisionRadius: 0.36,
    defaultScale: 1,
    previewColor: '#65a30d',
  },

  // 2. Flowers
  {
    id: 'flower_rose_bed',
    name: 'Crimson Rose Bed',
    category: 'flowers',
    description: 'Timber-bordered bed of blooming red roses.',
    footprintRadius: 0.85,
    collisionRadius: 0,
    defaultScale: 1,
    previewColor: '#e11d48',
  },
  {
    id: 'flower_tulip_bed',
    name: 'Golden Tulip Bed',
    category: 'flowers',
    description: 'Vibrant gold & coral tulips in stone edging.',
    footprintRadius: 0.85,
    collisionRadius: 0,
    defaultScale: 1,
    previewColor: '#f59e0b',
  },
  {
    id: 'flower_lavender',
    name: 'Lavender Border',
    category: 'flowers',
    description: 'Fragrant violet spikes in a neat row.',
    footprintRadius: 0.7,
    collisionRadius: 0,
    defaultScale: 1,
    previewColor: '#a855f7',
  },
  {
    id: 'flower_sunflower',
    name: 'Sunflower Cluster',
    category: 'flowers',
    description: 'Cheerful golden sunflowers swaying softly.',
    footprintRadius: 0.7,
    collisionRadius: 0.25,
    defaultScale: 1,
    previewColor: '#facc15',
  },

  // 3. Plants (includes real GLB models from reference!)
  {
    id: 'plant_fern',
    name: 'Woodland Fern',
    category: 'plants',
    description: 'Layered emerald fronds for shady corners.',
    footprintRadius: 0.6,
    collisionRadius: 0,
    defaultScale: 1,
    previewColor: '#22c55e',
  },
  {
    id: 'plant_potted_palm',
    name: 'Urn Palm',
    category: 'plants',
    description: 'Sculpted limestone urn with parlor palm.',
    footprintRadius: 0.55,
    collisionRadius: 0.36,
    defaultScale: 1,
    previewColor: '#10b981',
  },
  {
    id: 'plant_tomato',
    name: 'Tomato Planter',
    category: 'plants',
    description: 'Garden planter box with ripe red tomatoes.',
    footprintRadius: 0.65,
    collisionRadius: 0.35,
    defaultScale: 1,
    previewColor: '#ef4444',
    glbModel: '/assets/garden/tomato.glb',
  },
  {
    id: 'plant_strawberry',
    name: 'Strawberry Patch',
    category: 'plants',
    description: 'Raised bed of fruiting strawberry plants.',
    footprintRadius: 0.65,
    collisionRadius: 0,
    defaultScale: 1,
    previewColor: '#fb7185',
    glbModel: '/assets/garden/strawberry.glb',
  },
  {
    id: 'plant_corn',
    name: 'Ornamental Maize',
    category: 'plants',
    description: 'Tall heirloom corn stalks in rich soil.',
    footprintRadius: 0.65,
    collisionRadius: 0.32,
    defaultScale: 1,
    previewColor: '#eab308',
    glbModel: '/assets/garden/corn.glb',
  },

  // 4. Grass
  {
    id: 'grass_emerald_turf',
    name: 'Lush Turf Pad',
    category: 'grass',
    description: 'Fresh manicured emerald lawn accent.',
    footprintRadius: 1.0,
    collisionRadius: 0,
    defaultScale: 1,
    previewColor: '#4ade80',
  },
  {
    id: 'grass_meadow_tuft',
    name: 'Meadow Grass',
    category: 'grass',
    description: 'Soft feathered blades & wild blades.',
    footprintRadius: 0.65,
    collisionRadius: 0,
    defaultScale: 1,
    previewColor: '#65a30d',
  },
  {
    id: 'grass_clover_ring',
    name: 'Clover Moss Circle',
    category: 'grass',
    description: 'Delicate clover patch around stones.',
    footprintRadius: 0.75,
    collisionRadius: 0,
    defaultScale: 1,
    previewColor: '#22c55e',
  },

  // 5. Bushes
  {
    id: 'bush_boxwood',
    name: 'Boxwood Hedge',
    category: 'bushes',
    description: 'Crisp clipped manor hedge section.',
    footprintRadius: 0.85,
    collisionRadius: 0.45,
    defaultScale: 1,
    previewColor: '#15803d',
  },
  {
    id: 'bush_hydrangea',
    name: 'Hydrangea Shrub',
    category: 'bushes',
    description: 'Full shrub bursting with sky-blue blossoms.',
    footprintRadius: 0.75,
    collisionRadius: 0.38,
    defaultScale: 1,
    previewColor: '#60a5fa',
  },
  {
    id: 'bush_topiary',
    name: 'Spiral Topiary',
    category: 'bushes',
    description: 'Tiered sculpted estate topiary in brass pot.',
    footprintRadius: 0.55,
    collisionRadius: 0.36,
    defaultScale: 1,
    previewColor: '#166534',
  },

  // 6. Garden Furniture
  {
    id: 'furn_bench_wood',
    name: 'Teak Garden Bench',
    category: 'furniture',
    description: 'Classic slatted teak wood courtyard bench.',
    footprintRadius: 1.05,
    collisionRadius: 0.6,
    defaultScale: 1,
    previewColor: '#b45309',
  },
  {
    id: 'furn_bench_iron',
    name: 'Wrought-Iron Bench',
    category: 'furniture',
    description: 'Ornate noir iron bench with scrolled arms.',
    footprintRadius: 1.05,
    collisionRadius: 0.6,
    defaultScale: 1,
    previewColor: '#475569',
  },
  {
    id: 'furn_bistro_set',
    name: 'Marble Bistro Set',
    category: 'furniture',
    description: 'Round bistro table with two café chairs.',
    footprintRadius: 1.1,
    collisionRadius: 0.65,
    defaultScale: 1,
    previewColor: '#e2e8f0',
  },
  {
    id: 'furn_pergola_arch',
    name: 'Rose Pergola Arch',
    category: 'furniture',
    description: 'Walk-through timber arch draped with vines.',
    footprintRadius: 1.25,
    collisionRadius: 0,
    defaultScale: 1,
    previewColor: '#92400e',
  },
  {
    id: 'furn_outdoor_table',
    name: 'Outdoor Table',
    category: 'furniture',
    description: 'Slatted teak patio dining table on iron frame.',
    footprintRadius: 1.0,
    collisionRadius: 0.62,
    defaultScale: 1,
    previewColor: '#c27a3a',
  },
  {
    id: 'furn_garden_chair',
    name: 'Garden Chair',
    category: 'furniture',
    description: 'Single wrought-iron & wood patio armchair.',
    footprintRadius: 0.55,
    collisionRadius: 0.34,
    defaultScale: 1,
    previewColor: '#a16207',
  },
  {
    id: 'furn_umbrella',
    name: 'Patio Umbrella',
    category: 'furniture',
    description: 'Wide canvas sunshade umbrella on weighted base.',
    footprintRadius: 1.15,
    collisionRadius: 0.25,
    defaultScale: 1,
    previewColor: '#f5f0e6',
  },
  {
    id: 'furn_gazebo',
    name: 'Small Gazebo',
    category: 'furniture',
    description: 'Walk-through 4-pillar courtyard pavilion gazebo.',
    footprintRadius: 1.95,
    collisionRadius: 0,
    defaultScale: 1,
    previewColor: '#d6c7a9',
  },

  // 7. Pathways
  {
    id: 'path_cobble_tile',
    name: 'Cobblestone Slab',
    category: 'pathways',
    description: 'Textured courtyard cobble paver with stone curb.',
    footprintRadius: 1.0,
    collisionRadius: 0,
    defaultScale: 1,
    previewColor: '#94a3b8',
  },
  {
    id: 'path_stepping_stones',
    name: 'Stepping Stones',
    category: 'pathways',
    description: 'Organic natural flagstones set in moss.',
    footprintRadius: 0.95,
    collisionRadius: 0,
    defaultScale: 1,
    previewColor: '#a8a29e',
  },
  {
    id: 'path_stone_border',
    name: 'Garden Border',
    category: 'pathways',
    description: 'Carved low stone edging to frame flower beds.',
    footprintRadius: 0.95,
    collisionRadius: 0,
    defaultScale: 1,
    previewColor: '#d6d3d1',
  },
  {
    id: 'deco_garden_fence',
    name: 'Garden Fence',
    category: 'pathways',
    description: 'Classic timber picket & iron post fence segment.',
    footprintRadius: 1.0,
    collisionRadius: 0.35,
    defaultScale: 1,
    previewColor: '#d4c3a3',
  },

  // 8. Fountains
  {
    id: 'fountain_tiered',
    name: 'Tiered Bird Fountain',
    category: 'fountains',
    description: 'Two-tier limestone fountain with rippling water.',
    footprintRadius: 1.15,
    collisionRadius: 0.72,
    defaultScale: 1,
    previewColor: '#38bdf8',
  },
  {
    id: 'fountain_lotus',
    name: 'Lotus Water Basin',
    category: 'fountains',
    description: 'Calm granite water bowl with floating blooms.',
    footprintRadius: 0.9,
    collisionRadius: 0.56,
    defaultScale: 1,
    previewColor: '#22d3ee',
  },
  {
    id: 'fountain_spout',
    name: 'Cascading Stone Urn',
    category: 'fountains',
    description: 'Spilling water vessel with crystal basin.',
    footprintRadius: 0.85,
    collisionRadius: 0.52,
    defaultScale: 1,
    previewColor: '#0ea5e9',
  },
  {
    id: 'fountain_water_feature',
    name: 'Water Feature',
    category: 'fountains',
    description: 'Zen stepped slate cascade with glowing pool.',
    footprintRadius: 1.05,
    collisionRadius: 0.65,
    defaultScale: 1,
    previewColor: '#06b6d4',
  },

  // 9. Decorative Lights
  {
    id: 'light_lantern_post',
    name: 'Brass Lamp Post',
    category: 'lights',
    description: 'Tall estate lantern casting warm amber glow.',
    footprintRadius: 0.55,
    collisionRadius: 0.3,
    defaultScale: 1,
    previewColor: '#fbbf24',
    emitsLight: true,
  },
  {
    id: 'light_bollard',
    name: 'Pathway Bollard',
    category: 'lights',
    description: 'Low architectural bronze path light.',
    footprintRadius: 0.45,
    collisionRadius: 0.24,
    defaultScale: 1,
    previewColor: '#f59e0b',
    emitsLight: true,
  },
  {
    id: 'light_string_arch',
    name: 'Bistro Light Posts',
    category: 'lights',
    description: 'Twin wooden posts strung with warm Edison bulbs.',
    footprintRadius: 1.15,
    collisionRadius: 0,
    defaultScale: 1,
    previewColor: '#fde047',
    emitsLight: true,
  },

  // 10. Garden Decorations
  {
    id: 'deco_boulders',
    name: 'Decorative Rocks',
    category: 'decorations',
    description: 'Cluster of mossy river boulders & pebbles.',
    footprintRadius: 0.85,
    collisionRadius: 0.48,
    defaultScale: 1,
    previewColor: '#78716c',
  },
  {
    id: 'deco_flower_pot',
    name: 'Flower Pot',
    category: 'flowers',
    description: 'Ornate clay planter overflowing with marigolds.',
    footprintRadius: 0.5,
    collisionRadius: 0.32,
    defaultScale: 1,
    previewColor: '#ea580c',
  },
  {
    id: 'deco_statue',
    name: 'Decorative Statue',
    category: 'decorations',
    description: 'Classical sculpted marble bust on carved plinth.',
    footprintRadius: 0.68,
    collisionRadius: 0.42,
    defaultScale: 1,
    previewColor: '#e2e8f0',
  },
  {
    id: 'deco_birdbath',
    name: 'Carved Birdbath',
    category: 'decorations',
    description: 'Classical fluted pedestal stone birdbath.',
    footprintRadius: 0.6,
    collisionRadius: 0.36,
    defaultScale: 1,
    previewColor: '#d4d4d8',
  },
  {
    id: 'deco_sundial',
    name: 'Bronze Sundial',
    category: 'decorations',
    description: 'Polished brass garden sundial on plinth.',
    footprintRadius: 0.55,
    collisionRadius: 0.34,
    defaultScale: 1,
    previewColor: '#eab308',
  },
];

export const GARDEN_CATALOG_BY_ID: Record<string, GardenCatalogItem> = Object.fromEntries(
  GARDEN_CATALOG.map((item) => [item.id, item])
);

export const GARDEN_EDITABLE_BOUNDS = {
  minX: -28.6,
  maxX: 28.6,
  minZ: 17.5,
  maxZ: 27.1,
};

/** Areas preserved untouched so entrance steps and doorways stay accessible; entire courtyard lawn is open to build */
export const GARDEN_EXCLUSION_ZONES: Array<{
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  reason: string;
}> = [
  { minX: -5.2, maxX: 5.2, minZ: 16.8, maxZ: 19.6, reason: 'Keep main entrance steps clear' },
  { minX: -19.2, maxX: -15.8, minZ: 16.8, maxZ: 19.3, reason: 'Keep Lounge garden doorway clear' },
  { minX: 15.8, maxX: 19.2, minZ: 16.8, maxZ: 19.3, reason: 'Keep Dining garden doorway clear' },
];

export function isValidGardenPlacement(
  x: number,
  z: number,
  catalogId: string
): { valid: boolean; reason?: string } {
  if (!Number.isFinite(x) || !Number.isFinite(z)) {
    return { valid: false, reason: 'Invalid position.' };
  }
  const spec = GARDEN_CATALOG_BY_ID[catalogId];
  if (!spec) {
    return { valid: false, reason: 'Unknown garden item.' };
  }
  const pad = Math.min(0.65, spec.footprintRadius * 0.45);
  if (
    x < GARDEN_EDITABLE_BOUNDS.minX + pad ||
    x > GARDEN_EDITABLE_BOUNDS.maxX - pad ||
    z < GARDEN_EDITABLE_BOUNDS.minZ + pad ||
    z > GARDEN_EDITABLE_BOUNDS.maxZ - pad
  ) {
    return { valid: false, reason: 'Place items inside the entrance garden lawn.' };
  }
  for (const ex of GARDEN_EXCLUSION_ZONES) {
    if (
      x >= ex.minX - pad * 0.5 &&
      x <= ex.maxX + pad * 0.5 &&
      z >= ex.minZ - pad * 0.5 &&
      z <= ex.maxZ + pad * 0.5
    ) {
      return { valid: false, reason: ex.reason };
    }
  }
  return { valid: true };
}

export const GARDEN_JOB_DEFS: GardenJobDef[] = [
  {
    id: 'job_floral_welcome',
    title: 'Plant 5 Flowers',
    description: 'Brighten the West & East entrance beds with vibrant blooms.',
    zoneHint: 'West & East Courtyard Beds',
    focusPoint: { x: -12.5, z: 22.0 },
    categories: ['flowers'],
    targetCount: 5,
    rewardPoints: 150,
    badgeTitle: 'Floral Designer',
  },
  {
    id: 'job_shade_canopy',
    title: 'Place 2 Trees',
    description: 'Add tall specimen trees along the outer courtyard lawns.',
    zoneHint: 'Outer Lawn Wings (West / East)',
    focusPoint: { x: 24.5, z: 21.5 },
    categories: ['trees'],
    targetCount: 2,
    rewardPoints: 180,
    badgeTitle: 'Estate Arborist',
  },
  {
    id: 'job_pathway_borders',
    title: 'Decorate the Garden Pathway',
    description: 'Lay 4 cobblestone slabs, stepping stones, or stone borders.',
    zoneHint: 'Lounge & Dining Walkways',
    focusPoint: { x: -12.5, z: 24.2 },
    categories: ['pathways'],
    targetCount: 4,
    rewardPoints: 160,
    badgeTitle: 'Stone Artisan',
  },
  {
    id: 'job_outdoor_lights',
    title: 'Install Outdoor Lights',
    description: 'Place 3 decorative lanterns, bollards, or bistro light posts.',
    zoneHint: 'Portico & Garden Borders',
    focusPoint: { x: 9.5, z: 23.0 },
    categories: ['lights'],
    targetCount: 3,
    rewardPoints: 175,
    badgeTitle: 'Lantern Keeper',
  },
  {
    id: 'job_full_makeover',
    title: 'Complete a Full Garden Makeover',
    description: 'Arrange 10 new garden features including greenery, furniture, fountains & decor.',
    zoneHint: 'Entire Entrance Garden',
    focusPoint: { x: 0, z: 24.5 },
    categories: [],
    targetCount: 10,
    rewardPoints: 400,
    badgeTitle: 'Grand Estate Landscaper',
  },
];

/** Empty garden — all pre-designed arrangements removed so players design from scratch */
export const LUXURY_ESTATE_GARDEN_ITEMS: GardenPlacedItem[] = [];

export const BOTANICAL_PARK_ITEMS: GardenPlacedItem[] = [];

export const MOONLIGHT_COURTYARD_ITEMS: GardenPlacedItem[] = [];

export function getPresetGardenItems(presetId: GardenLayoutPresetId): {
  name: string;
  lighting: GardenTimeOfDay;
  items: GardenPlacedItem[];
} {
  switch (presetId) {
    case 'botanical_park':
      return {
        name: 'Daylight Empty Canvas',
        lighting: 'day',
        items: [],
      };
    case 'moonlight_courtyard':
      return {
        name: 'Moonlight Empty Canvas',
        lighting: 'night',
        items: [],
      };
    case 'luxury_estate':
    case 'blank_lawn':
    default:
      return {
        name: 'Empty Garden Canvas',
        lighting: 'dusk',
        items: [],
      };
  }
}

export function createInitialGardenJobs(): GardenJobProgress[] {
  return GARDEN_JOB_DEFS.map((def) => ({
    jobId: def.id,
    status: 'available',
    currentCount: 0,
    targetCount: def.targetCount,
    claimed: false,
  }));
}

export function createDefaultGardenState(presetId: GardenLayoutPresetId = 'blank_lawn'): GardenState {
  const preset = getPresetGardenItems(presetId);
  return {
    lighting: preset.lighting,
    layoutPresetId: presetId,
    activeLayoutName: preset.name,
    items: [],
    jobs: createInitialGardenJobs(),
    points: 0,
    badges: [],
    savedDesigns: [],
  };
}
