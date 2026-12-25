import type { BathroomState, BathroomTargetId, KitchenState, KitchenTargetId, MissionDefinition, RoomId } from './types.ts';

export interface RoomZone {
  id: RoomId;
  name: string;
  subtitle: string;
  sectorCode: string;
  accentHex: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorY: number;
  ceilingY: number;
  ambientHex: number;
  floorStyle:
    | 'marble'
    | 'walnut'
    | 'carpet_burgundy'
    | 'carpet_emerald'
    | 'stone'
    | 'garden'
    | 'slate'
    | 'terrazzo'
    | 'kitchen_tile'
    | 'deck_steel';
  hideOnMinimap?: boolean;
}

export interface CorridorZone {
  id: string;
  label: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  ceilingY: number;
  guideHex: number;
  axis: 'x' | 'z';
  exterior?: boolean;
  secret?: boolean;
  mappedRoom: RoomId;
}

export interface AABB {
  id?: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  doorId?: string;
  height?: number;
}

export interface DoorSpec {
  id: string;
  label: string;
  x: number;
  z: number;
  width: number;
  height: number;
  axis: 'x' | 'z'; // wall direction ('x' = spans along X, faces +/-Z)
  defaultOpen: boolean;
  requiresUnlock?: 'archive';
  secret?: boolean;
}

export interface InteractableSpec {
  id: string;
  roomId: RoomId;
  label: string;
  hint: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  kind: 'document' | 'terminal' | 'safe' | 'archive' | 'meeting_bell' | 'sabotage' | 'fountain' | 'desk' | 'seat_cluster' | 'evidence';
}

export interface SeatSpec {
  index: number;
  x: number;
  y: number;
  z: number;
  yaw: number; // facing toward table center
  isChairman?: boolean;
}

export const WORLD_BOUNDS = {
  minX: -30,
  maxX: 30,
  minZ: -31,
  maxZ: 28,
};

/**
 * Compact symmetrical luxury mansion layout (12 named rooms + Archive Vault).
 * Cutaway top-down / isometric diorama proportions for effortless Among Us-style visibility.
 */
export const ROOM_ZONES: RoomZone[] = [
  {
    id: 'grand_hall',
    name: 'Central Hall',
    subtitle: 'Grand Compass Atrium',
    sectorCode: 'HUB',
    accentHex: 0xf0be62,
    minX: -8,
    maxX: 8,
    minZ: -7,
    maxZ: 10,
    floorY: 0,
    ceilingY: 4.2,
    ambientHex: 0xffe4b8,
    floorStyle: 'marble',
  },
  {
    id: 'entrance',
    name: 'Grand Entrance',
    subtitle: 'Reception Foyer',
    sectorCode: 'ENT',
    accentHex: 0xf0be62,
    minX: -8,
    maxX: 8,
    minZ: 10,
    maxZ: 17,
    floorY: 0,
    ceilingY: 4.0,
    ambientHex: 0xffe0ac,
    floorStyle: 'marble',
  },
  {
    id: 'council_room',
    name: 'Ballroom',
    subtitle: 'Grand Council Chamber',
    sectorCode: 'BAL',
    accentHex: 0xf2a65a,
    minX: -8,
    maxX: 8,
    minZ: -22,
    maxZ: -10,
    floorY: 0,
    ceilingY: 4.2,
    ambientHex: 0xffd592,
    floorStyle: 'walnut',
  },
  {
    id: 'private_lounge',
    name: 'Lounge',
    subtitle: 'Fireside Parlour',
    sectorCode: 'LNG',
    accentHex: 0xe67c6e,
    minX: -24,
    maxX: -11,
    minZ: 5,
    maxZ: 17,
    floorY: 0,
    ceilingY: 3.8,
    ambientHex: 0xffc88a,
    floorStyle: 'carpet_burgundy',
  },
  {
    id: 'library',
    name: 'Library',
    subtitle: 'Reading Wing & Stacks',
    sectorCode: 'LIB',
    accentHex: 0x45c491,
    minX: -24,
    maxX: -11,
    minZ: -7,
    maxZ: 5,
    floorY: 0,
    ceilingY: 3.8,
    ambientHex: 0xffe3a8,
    floorStyle: 'carpet_emerald',
  },
  {
    id: 'chairmans_office',
    name: 'Private Study',
    subtitle: 'Executive Study',
    sectorCode: 'STD',
    accentHex: 0xf2c96b,
    minX: -24,
    maxX: -11,
    minZ: -22,
    maxZ: -7,
    floorY: 0,
    ceilingY: 3.8,
    ambientHex: 0xffd796,
    floorStyle: 'walnut',
  },
  {
    id: 'dining_hall',
    name: 'Dining Room',
    subtitle: 'Banquet Hall',
    sectorCode: 'DIN',
    accentHex: 0xf4a872,
    minX: 11,
    maxX: 24,
    minZ: 5,
    maxZ: 17,
    floorY: 0,
    ceilingY: 3.8,
    ambientHex: 0xffe1b0,
    floorStyle: 'terrazzo',
  },
  {
    id: 'kitchen',
    name: 'Kitchen',
    subtitle: 'Estate Culinary Suite',
    sectorCode: 'KTC',
    accentHex: 0xd6d9de,
    minX: 11,
    maxX: 24,
    minZ: -7,
    maxZ: 5,
    floorY: 0,
    ceilingY: 3.8,
    ambientHex: 0xfff3de,
    floorStyle: 'kitchen_tile',
  },
  {
    id: 'operations_room',
    name: 'Bathroom',
    subtitle: 'Luxury Master Bath',
    sectorCode: 'BTH',
    accentHex: 0x7edcf5,
    minX: 11,
    maxX: 24,
    minZ: -22,
    maxZ: -7,
    floorY: 0,
    ceilingY: 3.8,
    ambientHex: 0xdff5ff,
    floorStyle: 'deck_steel',
  },
  {
    id: 'basement_archive',
    name: 'Archive Vault',
    subtitle: 'Classified Core',
    sectorCode: 'VLT',
    accentHex: 0x3ef0c7,
    minX: -11,
    maxX: 0,
    minZ: -29,
    maxZ: -22,
    floorY: 0,
    ceilingY: 3.8,
    ambientHex: 0x9ef0dc,
    floorStyle: 'stone',
  },
  {
    id: 'financial_office',
    name: 'Security Room',
    subtitle: 'Surveillance & Audit',
    sectorCode: 'SEC',
    accentHex: 0x60b6f5,
    minX: 0,
    maxX: 11,
    minZ: -29,
    maxZ: -22,
    floorY: 0,
    ceilingY: 3.8,
    ambientHex: 0xd4ebff,
    floorStyle: 'slate',
  },
  {
    id: 'secret_passage',
    name: 'Secret Passage',
    subtitle: 'Concealed Service Corridor',
    sectorCode: 'SEC-P',
    accentHex: 0xc99c52,
    minX: -27,
    maxX: -24,
    minZ: -26,
    maxZ: 14,
    floorY: 0,
    ceilingY: 3.2,
    ambientHex: 0xd2b37c,
    floorStyle: 'slate',
    hideOnMinimap: true,
  },
  {
    id: 'garden',
    name: 'Garden',
    subtitle: 'Fountain Courtyard',
    sectorCode: 'GDN',
    accentHex: 0x7bd3ff,
    minX: -30,
    maxX: 30,
    minZ: 17,
    maxZ: 28,
    floorY: 0,
    ceilingY: 16,
    ambientHex: 0x9ac3f8,
    floorStyle: 'garden',
  },
];

/** Connecting galleries, grand staircase, and concealed secret passageways */
export const CORRIDOR_ZONES: CorridorZone[] = [
  { id: 'cor_ballroom_stairs', label: 'Grand Staircase', minX: -8, maxX: 8, minZ: -10, maxZ: -7, ceilingY: 4.0, guideHex: 0xd4515c, axis: 'z', mappedRoom: 'grand_hall' },
  { id: 'cor_west_gallery', label: 'West Gallery', minX: -11, maxX: -8, minZ: -22, maxZ: 17, ceilingY: 3.6, guideHex: 0xe0be76, axis: 'z', mappedRoom: 'grand_hall' },
  { id: 'cor_east_gallery', label: 'East Gallery', minX: 8, maxX: 11, minZ: -22, maxZ: 17, ceilingY: 3.6, guideHex: 0xe0be76, axis: 'z', mappedRoom: 'grand_hall' },
  { id: 'cor_secret_west', label: 'West Secret Passage', minX: -27, maxX: -24, minZ: -26, maxZ: 14, ceilingY: 3.2, guideHex: 0xc99c52, axis: 'z', secret: true, mappedRoom: 'secret_passage' },
  { id: 'cor_secret_nw', label: 'NW Secret Link', minX: -24, maxX: -11, minZ: -26, maxZ: -22, ceilingY: 3.2, guideHex: 0xc99c52, axis: 'x', secret: true, mappedRoom: 'secret_passage' },
  { id: 'cor_secret_east', label: 'East Secret Passage', minX: 24, maxX: 27, minZ: -26, maxZ: 14, ceilingY: 3.2, guideHex: 0xc99c52, axis: 'z', secret: true, mappedRoom: 'secret_passage' },
  { id: 'cor_secret_ne', label: 'NE Secret Link', minX: 11, maxX: 24, minZ: -26, maxZ: -22, ceilingY: 3.2, guideHex: 0xc99c52, axis: 'x', secret: true, mappedRoom: 'secret_passage' },
];

export const ROOM_BY_ID: Record<RoomId, RoomZone> = Object.fromEntries(
  ROOM_ZONES.map((r) => [r.id, r])
) as Record<RoomId, RoomZone>;

export function getRoomAt(x: number, z: number): RoomId {
  for (const r of ROOM_ZONES) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      return r.id;
    }
  }
  for (const c of CORRIDOR_ZONES) {
    if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) {
      return c.mappedRoom;
    }
  }
  return z >= 17 ? 'garden' : 'grand_hall';
}

export const DOOR_SPECS: DoorSpec[] = [
  // Main entrance & central spine
  { id: 'door_entrance_garden', label: 'Grand Entrance Doors', x: 0, z: 17, width: 4.4, height: 3.2, axis: 'x', defaultOpen: true },
  { id: 'door_council_main', label: 'Ballroom Grand Arch', x: 0, z: -10, width: 6.4, height: 3.4, axis: 'x', defaultOpen: true },
  { id: 'door_archive_vault', label: 'Archive Vault Door', x: -4.5, z: -22, width: 3.0, height: 3.1, axis: 'x', defaultOpen: true },
  { id: 'door_council_security', label: 'Security Room Door', x: 4.5, z: -22, width: 3.0, height: 3.1, axis: 'x', defaultOpen: true },

  // Central Hall <-> Galleries
  { id: 'door_hall_library', label: 'West Hall South Door', x: -8, z: 5.5, width: 3.4, height: 3.1, axis: 'z', defaultOpen: true },
  { id: 'door_hall_lounge', label: 'West Hall North Door', x: -8, z: -1.0, width: 3.4, height: 3.1, axis: 'z', defaultOpen: true },
  { id: 'door_hall_dining', label: 'East Hall South Door', x: 8, z: 5.5, width: 3.4, height: 3.1, axis: 'z', defaultOpen: true },
  { id: 'door_hall_financial', label: 'East Hall North Door', x: 8, z: -1.0, width: 3.4, height: 3.1, axis: 'z', defaultOpen: true },

  // Ballroom <-> Galleries
  { id: 'door_council_chairman', label: 'Ballroom West Door', x: -8, z: -16, width: 3.2, height: 3.1, axis: 'z', defaultOpen: true },
  { id: 'door_council_ops', label: 'Ballroom East Door', x: 8, z: -16, width: 3.2, height: 3.1, axis: 'z', defaultOpen: true },

  // Wing inter-room doors
  { id: 'door_library_lounge', label: 'Library–Lounge Door', x: -17.5, z: 5, width: 3.2, height: 3.0, axis: 'x', defaultOpen: true },
  { id: 'door_lounge_chairman', label: 'Library–Study Door', x: -17.5, z: -7, width: 3.2, height: 3.0, axis: 'x', defaultOpen: true },
  { id: 'door_dining_financial', label: 'Dining–Kitchen Door', x: 17.5, z: 5, width: 3.2, height: 3.0, axis: 'x', defaultOpen: true },
  { id: 'door_financial_ops', label: 'Kitchen–Bathroom Door', x: 17.5, z: -7, width: 3.2, height: 3.0, axis: 'x', defaultOpen: true },

  // Garden wing terrace exits
  { id: 'door_lounge_garden', label: 'Lounge Garden Exit', x: -17.5, z: 17, width: 3.0, height: 3.0, axis: 'x', defaultOpen: true },
  { id: 'door_dining_garden', label: 'Dining Garden Exit', x: 17.5, z: 17, width: 3.0, height: 3.0, axis: 'x', defaultOpen: true },

  // Concealed Secret Passage Doors (West & East wings + NW/NE Vault/Security links)
  { id: 'door_secret_lounge', label: 'Lounge Panel', x: -24, z: 11, width: 2.6, height: 2.8, axis: 'z', defaultOpen: true, secret: true },
  { id: 'door_secret_library', label: 'Bookcase Passage', x: -24, z: -1, width: 2.6, height: 2.8, axis: 'z', defaultOpen: true, secret: true },
  { id: 'door_secret_study_w', label: 'Study West Panel', x: -24, z: -15, width: 2.6, height: 2.8, axis: 'z', defaultOpen: true, secret: true },
  { id: 'door_secret_study_n', label: 'Study North Panel', x: -17.5, z: -22, width: 2.6, height: 2.8, axis: 'x', defaultOpen: true, secret: true },
  { id: 'door_secret_vault', label: 'Vault Secret Hatch', x: -11, z: -24.2, width: 2.4, height: 2.8, axis: 'z', defaultOpen: true, secret: true },
  { id: 'door_secret_dining', label: 'Dining Service Panel', x: 24, z: 11, width: 2.6, height: 2.8, axis: 'z', defaultOpen: true, secret: true },
  { id: 'door_secret_kitchen', label: 'Pantry Secret Door', x: 24, z: -1, width: 2.6, height: 2.8, axis: 'z', defaultOpen: true, secret: true },
  { id: 'door_secret_lab_e', label: 'Bathroom Service Hatch', x: 24, z: -15, width: 2.6, height: 2.8, axis: 'z', defaultOpen: true, secret: true },
  { id: 'door_secret_lab_n', label: 'Bathroom North Hatch', x: 17.5, z: -22, width: 2.6, height: 2.8, axis: 'x', defaultOpen: true, secret: true },
  { id: 'door_secret_security', label: 'Security Bypass Hatch', x: 11, z: -24.2, width: 2.4, height: 2.8, axis: 'z', defaultOpen: true, secret: true },
];

/** Ten executive seating positions surrounding the oval Ballroom table at (0, -16) */
export const COUNCIL_SEATS: SeatSpec[] = (() => {
  const cx = 0;
  const cz = -16;
  const rx = 4.35;
  const rz = 2.95;
  const seats: SeatSpec[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i / 10) * Math.PI * 2;
    const x = cx + Math.cos(angle) * rx;
    const z = cz + Math.sin(angle) * rz;
    const yaw = Math.atan2(cx - x, cz - z);
    seats.push({
      index: i,
      x: Number(x.toFixed(2)),
      y: 0,
      z: Number(z.toFixed(2)),
      yaw: Number(yaw.toFixed(3)),
      isChairman: i === 0,
    });
  }
  return seats;
})();

/** Spawn positions in Grand Entrance foyer facing North toward Central Hall */
export const SPAWN_POINTS: Array<{ x: number; z: number; yaw: number }> = [
  { x: -3.6, z: 14.8, yaw: Math.PI },
  { x: -1.8, z: 15.0, yaw: Math.PI },
  { x: 0.0, z: 15.2, yaw: Math.PI },
  { x: 1.8, z: 15.0, yaw: Math.PI },
  { x: 3.6, z: 14.8, yaw: Math.PI },
  { x: -3.6, z: 12.2, yaw: Math.PI },
  { x: -1.8, z: 12.0, yaw: Math.PI },
  { x: 0.0, z: 11.8, yaw: Math.PI },
  { x: 1.8, z: 12.0, yaw: Math.PI },
  { x: 3.6, z: 12.2, yaw: Math.PI },
];

export const INTERACTABLES: InteractableSpec[] = [
  { id: 'council_bell', roomId: 'council_room', label: 'Ballroom Gavel', hint: 'Call a Circle Meeting', x: 0, y: 1.0, z: -16, radius: 3.8, kind: 'meeting_bell' },
  { id: 'chairmans_safe', roomId: 'chairmans_office', label: 'Study Wall Safe', hint: 'Inspect confidential documents', x: -21.8, y: 1.2, z: -19.2, radius: 2.8, kind: 'safe' },
  { id: 'chairmans_desk', roomId: 'chairmans_office', label: 'Study Executive Desk', hint: 'Review executive directives', x: -17.5, y: 1.0, z: -14.8, radius: 3.0, kind: 'desk' },
  { id: 'library_archive_desk', roomId: 'library', label: 'Reading Table', hint: 'Examine archival records', x: -17.5, y: 1.1, z: -1.0, radius: 2.9, kind: 'document' },
  { id: 'library_secret_stack', roomId: 'library', label: 'Bookcase B-4', hint: 'Search hidden compartments', x: -22.2, y: 1.4, z: 2.2, radius: 2.8, kind: 'evidence' },
  { id: 'financial_terminal', roomId: 'financial_office', label: 'Security Monitor Desk', hint: 'Verify financial continuity', x: 5.5, y: 1.1, z: -26.4, radius: 3.0, kind: 'terminal' },
  { id: 'financial_cabinet', roomId: 'financial_office', label: 'Audit Vault Cabinet', hint: 'Inspect transaction records', x: 9.2, y: 1.2, z: -27.2, radius: 2.8, kind: 'document' },
  { id: 'ops_dashboard', roomId: 'operations_room', label: 'Concealed Service Panel', hint: 'Access hidden estate systems', x: 19.35, y: 1.25, z: -21.1, radius: 2.35, kind: 'terminal' },
  { id: 'ops_sabotage_relay', roomId: 'operations_room', label: 'Bathroom Utility Relay', hint: 'Adjust concealed routing controls', x: 23.1, y: 1.15, z: -12.0, radius: 2.25, kind: 'sabotage' },
  { id: 'lounge_dossier_table', roomId: 'private_lounge', label: 'Lounge Coffee Table', hint: 'Private parlour rendezvous', x: -17.5, y: 0.7, z: 11.2, radius: 3.0, kind: 'seat_cluster' },
  { id: 'dining_credenza', roomId: 'dining_hall', label: 'Banquet Credenza', hint: 'Inspect council invitation list', x: 22.0, y: 1.0, z: 14.2, radius: 2.8, kind: 'document' },
  { id: 'archive_vault_core', roomId: 'basement_archive', label: 'Master Archive Core', hint: 'Access restricted Circle records', x: -5.5, y: 1.2, z: -26.8, radius: 3.2, kind: 'archive' },
  { id: 'archive_exposure_uplink', roomId: 'basement_archive', label: 'Encrypted Uplink Node', hint: 'Initiate final transmission', x: -8.6, y: 1.2, z: -27.2, radius: 2.9, kind: 'archive' },
  { id: 'archive_lockdown_panel', roomId: 'basement_archive', label: 'Security Seal Panel', hint: 'Reinforce archive protection', x: -2.4, y: 1.2, z: -27.2, radius: 2.9, kind: 'safe' },
  { id: 'reception_logbook', roomId: 'entrance', label: 'Concierge Desk', hint: 'View guest arrival ledger', x: 5.2, y: 1.0, z: 13.6, radius: 2.8, kind: 'desk' },
];

export interface KitchenInteractableSpec {
  id: KitchenTargetId;
  label: string;
  onHint: string;
  offHint: string;
  x: number;
  z: number;
  radius: number;
}

export const DEFAULT_KITCHEN_STATE: KitchenState = {
  lightsOn: true,
  fridgeOpen: false,
  cabinetsOpen: false,
  tapOn: false,
  stoveOn: false,
  microwaveOn: false,
  kettleOn: false,
  toasterOn: false,
  dishwasherOn: false,
  purifierOn: false,
};

export const KITCHEN_INTERACTABLES: KitchenInteractableSpec[] = [
  {
    id: 'kitchen_lights',
    label: 'Kitchen Light Switch',
    onHint: 'Turn Kitchen Lights Off',
    offHint: 'Turn Kitchen Lights On',
    x: 11.45,
    z: -3.15,
    radius: 2.35,
  },
  {
    id: 'kitchen_purifier',
    label: 'RO Water Purifier',
    onHint: 'Stop Water Purifier',
    offHint: 'Dispense Purified Water',
    x: 11.75,
    z: -5.65,
    radius: 1.85,
  },
  {
    id: 'kitchen_tap',
    label: 'Kitchen Sink Tap',
    onHint: 'Turn Off Water Tap',
    offHint: 'Turn On Water Tap',
    x: 13.05,
    z: -5.65,
    radius: 1.95,
  },
  {
    id: 'kitchen_dishwasher',
    label: 'Dishwasher',
    onHint: 'Stop Dishwasher Cycle',
    offHint: 'Start Dishwasher Cycle',
    x: 14.35,
    z: -5.65,
    radius: 1.85,
  },
  {
    id: 'kitchen_microwave',
    label: 'Microwave Oven',
    onHint: 'Stop Microwave',
    offHint: 'Start Microwave Oven',
    x: 20.1,
    z: -5.65,
    radius: 1.85,
  },
  {
    id: 'kitchen_stove',
    label: 'Gas Stove & Chimney',
    onHint: 'Turn Off Stove Burners',
    offHint: 'Ignite Gas Burners',
    x: 21.55,
    z: -5.65,
    radius: 2.0,
  },
  {
    id: 'kitchen_kettle',
    label: 'Electric Kettle',
    onHint: 'Turn Off Kettle',
    offHint: 'Boil Electric Kettle',
    x: 23.0,
    z: -5.65,
    radius: 1.85,
  },
  {
    id: 'kitchen_cabinets',
    label: 'Modular Pantry Cabinets',
    onHint: 'Close Kitchen Cabinets',
    offHint: 'Open Kitchen Cabinets',
    x: 12.85,
    z: 3.75,
    radius: 2.45,
  },
  {
    id: 'kitchen_cabinets',
    label: 'Upper & Side Cabinets',
    onHint: 'Close Kitchen Cabinets',
    offHint: 'Open Kitchen Cabinets',
    x: 22.75,
    z: -4.25,
    radius: 1.95,
  },
  {
    id: 'kitchen_fridge',
    label: 'Double-Door Refrigerator',
    onHint: 'Close Refrigerator',
    offHint: 'Open Refrigerator',
    x: 22.45,
    z: 2.3,
    radius: 2.35,
  },
  {
    id: 'kitchen_toaster',
    label: '2-Slice Toaster',
    onHint: 'Pop Toast Up',
    offHint: 'Toast Bread',
    x: 20.35,
    z: 3.75,
    radius: 1.9,
  },
];

export interface BathroomInteractableSpec {
  id: BathroomTargetId;
  label: string;
  onHint: string;
  offHint: string;
  x: number;
  z: number;
  radius: number;
}

export const DEFAULT_BATHROOM_STATE: BathroomState = {
  lightsOn: true,
  tubWaterOn: false,
  showerWaterOn: false,
  sinkTapOn: false,
  tubOccupantId: null,
  showerOccupantId: null,
  toiletFlushedAt: 0,
};

export const BATHROOM_INTERACTABLES: BathroomInteractableSpec[] = [
  {
    id: 'bathroom_lights',
    label: 'Bathroom Light Switch',
    onHint: 'Turn Bathroom Lights Off',
    offHint: 'Turn Bathroom Lights On',
    x: 11.45,
    z: -12.85,
    radius: 2.25,
  },
  {
    id: 'bathroom_lights',
    label: 'Bathroom Light Switch',
    onHint: 'Turn Bathroom Lights Off',
    offHint: 'Turn Bathroom Lights On',
    x: 15.55,
    z: -7.55,
    radius: 1.85,
  },
  {
    id: 'bathroom_shower',
    label: 'Walk-In Shower',
    onHint: 'Step Out of Shower',
    offHint: 'Enter Shower',
    x: 14.95,
    z: -18.35,
    radius: 2.35,
  },
  {
    id: 'bathroom_shower_water',
    label: 'Shower Valve',
    onHint: 'Turn Off Shower Water',
    offHint: 'Turn On Shower Water',
    x: 12.65,
    z: -20.55,
    radius: 2.1,
  },
  {
    id: 'bathroom_tub',
    label: 'Modern Bathtub',
    onHint: 'Get Out of Bathtub',
    offHint: 'Take a Bath',
    x: 21.5,
    z: -18.6,
    radius: 2.45,
  },
  {
    id: 'bathroom_tub_water',
    label: 'Bathtub Spout',
    onHint: 'Turn Off Bath Water',
    offHint: 'Fill Bathtub',
    x: 20.1,
    z: -19.25,
    radius: 1.85,
  },
  {
    id: 'bathroom_sink',
    label: 'Double Vanity Washbasin',
    onHint: 'Turn Off Washbasin Tap',
    offHint: 'Turn On Washbasin Tap',
    x: 13.4,
    z: -8.65,
    radius: 2.35,
  },
  {
    id: 'bathroom_toilet',
    label: 'Modern Toilet',
    onHint: 'Flush Toilet',
    offHint: 'Flush Toilet',
    x: 22.45,
    z: -9.6,
    radius: 2.15,
  },
];

export interface WallSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  height: number;
  thickness?: number;
  openings?: Array<{ at: number; width: number; height: number; doorId?: string; secret?: boolean }>;
  exterior?: boolean;
  secretWall?: boolean;
}

const WALL_T = 0.42;

/**
 * Single source of truth for ALL walls used by BOTH Three.js 3D cutaway geometry AND
 * server/client collision AABB generation.
 */
export const WALL_SEGMENTS: WallSegment[] = [
  // ================= CENTRAL SPINE =================
  // Entrance South (Z=17, X:-8..8) with main double doors at X=0 (at=8)
  { x1: -8, z1: 17, x2: 8, z2: 17, height: 3.4, exterior: true, openings: [{ at: 8, width: 4.4, height: 3.2, doorId: 'door_entrance_garden' }] },
  // Entrance North (Z=10, X:-8..8) wide open archway into Central Hall
  { x1: -8, z1: 10, x2: 8, z2: 10, height: 3.1, openings: [{ at: 8, width: 7.0, height: 3.1 }] },
  // Entrance West/East walls opening to Galleries at Z=13.5 (at=3.5)
  { x1: -8, z1: 10, x2: -8, z2: 17, height: 3.2, openings: [{ at: 3.5, width: 3.2, height: 3.0 }] },
  { x1: 8, z1: 10, x2: 8, z2: 17, height: 3.2, openings: [{ at: 3.5, width: 3.2, height: 3.0 }] },

  // Central Hall North (Z=-7, X:-8..8) wide staircase opening
  { x1: -8, z1: -7, x2: 8, z2: -7, height: 3.2, openings: [{ at: 8, width: 6.4, height: 3.2 }] },
  // Central Hall West/East walls opening to Galleries at Z=-1 (at=6) and Z=5.5 (at=12.5)
  {
    x1: -8, z1: -7, x2: -8, z2: 10, height: 3.2,
    openings: [
      { at: 6.0, width: 3.4, height: 3.1, doorId: 'door_hall_lounge' },
      { at: 12.5, width: 3.4, height: 3.1, doorId: 'door_hall_library' },
    ],
  },
  {
    x1: 8, z1: -7, x2: 8, z2: 10, height: 3.2,
    openings: [
      { at: 6.0, width: 3.4, height: 3.1, doorId: 'door_hall_financial' },
      { at: 12.5, width: 3.4, height: 3.1, doorId: 'door_hall_dining' },
    ],
  },

  // Grand Staircase side balustrades (X=-8, X=8, Z:-10..-7)
  { x1: -8, z1: -10, x2: -8, z2: -7, height: 2.2 },
  { x1: 8, z1: -10, x2: 8, z2: -7, height: 2.2 },

  // Ballroom South (Z=-10, X:-8..8) opening to Grand Staircase
  { x1: -8, z1: -10, x2: 8, z2: -10, height: 3.4, openings: [{ at: 8, width: 6.4, height: 3.4, doorId: 'door_council_main' }] },
  // Ballroom North (Z=-22, X:-8..8) opening to Archive Vault (X=-4.5) & Security Room (X=4.5)
  {
    x1: -8, z1: -22, x2: 8, z2: -22, height: 3.4,
    openings: [
      { at: 3.5, width: 3.0, height: 3.1, doorId: 'door_archive_vault' },
      { at: 12.5, width: 3.0, height: 3.1, doorId: 'door_council_security' },
    ],
  },
  // Ballroom West/East walls opening to Galleries at Z=-16 (at=6)
  { x1: -8, z1: -22, x2: -8, z2: -10, height: 3.4, openings: [{ at: 6, width: 3.2, height: 3.1, doorId: 'door_council_chairman' }] },
  { x1: 8, z1: -22, x2: 8, z2: -10, height: 3.4, openings: [{ at: 6, width: 3.2, height: 3.1, doorId: 'door_council_ops' }] },

  // ================= NORTH ROOMS (ARCHIVE VAULT & SECURITY ROOM) =================
  { x1: -11, z1: -29, x2: 11, z2: -29, height: 3.4, exterior: true },
  { x1: 0, z1: -29, x2: 0, z2: -22, height: 3.2, openings: [{ at: 3.5, width: 2.8, height: 3.0 }] },
  { x1: -11, z1: -29, x2: -11, z2: -22, height: 3.2, openings: [{ at: 4.8, width: 2.4, height: 2.8, doorId: 'door_secret_vault', secret: true }] },
  { x1: 11, z1: -29, x2: 11, z2: -22, height: 3.2, openings: [{ at: 4.8, width: 2.4, height: 2.8, doorId: 'door_secret_security', secret: true }] },

  // ================= WEST WING (LOUNGE, LIBRARY, PRIVATE STUDY) =================
  // Inner East wall along West Gallery (X=-11, Z:-22..17)
  { x1: -11, z1: 5, x2: -11, z2: 17, height: 3.2, openings: [{ at: 6, width: 3.2, height: 3.0 }] }, // Lounge
  { x1: -11, z1: -7, x2: -11, z2: 5, height: 3.2, openings: [{ at: 6, width: 3.2, height: 3.0 }] }, // Library
  { x1: -11, z1: -22, x2: -11, z2: -7, height: 3.2, openings: [{ at: 7, width: 3.2, height: 3.0 }] }, // Private Study

  // Outer West wall with concealed Secret Passage doors (X=-24, Z:-22..17)
  { x1: -24, z1: 5, x2: -24, z2: 17, height: 3.2, exterior: true, openings: [{ at: 6, width: 2.6, height: 2.8, doorId: 'door_secret_lounge', secret: true }] },
  { x1: -24, z1: -7, x2: -24, z2: 5, height: 3.2, exterior: true, openings: [{ at: 6, width: 2.6, height: 2.8, doorId: 'door_secret_library', secret: true }] },
  { x1: -24, z1: -22, x2: -24, z2: -7, height: 3.2, exterior: true, openings: [{ at: 7, width: 2.6, height: 2.8, doorId: 'door_secret_study_w', secret: true }] },

  // West Wing horizontal dividers
  { x1: -24, z1: 17, x2: -11, z2: 17, height: 3.2, exterior: true, openings: [{ at: 6.5, width: 3.0, height: 3.0, doorId: 'door_lounge_garden' }] },
  { x1: -24, z1: 5, x2: -11, z2: 5, height: 3.1, openings: [{ at: 6.5, width: 3.2, height: 3.0, doorId: 'door_library_lounge' }] },
  { x1: -24, z1: -7, x2: -11, z2: -7, height: 3.1, openings: [{ at: 6.5, width: 3.2, height: 3.0, doorId: 'door_lounge_chairman' }] },
  { x1: -24, z1: -22, x2: -11, z2: -22, height: 3.2, exterior: true, openings: [{ at: 6.5, width: 2.6, height: 2.8, doorId: 'door_secret_study_n', secret: true }] },

  // ================= EAST WING (DINING ROOM, KITCHEN, BATHROOM) =================
  // Inner West wall along East Gallery (X=11, Z:-22..17)
  { x1: 11, z1: 5, x2: 11, z2: 17, height: 3.2, openings: [{ at: 6, width: 3.2, height: 3.0 }] }, // Dining Room
  { x1: 11, z1: -7, x2: 11, z2: 5, height: 3.2, openings: [{ at: 6, width: 3.2, height: 3.0 }] }, // Kitchen
  { x1: 11, z1: -22, x2: 11, z2: -7, height: 3.2, openings: [{ at: 7, width: 3.2, height: 3.0 }] }, // Bathroom

  // Outer East wall with concealed Secret Passage doors (X=24, Z:-22..17)
  { x1: 24, z1: 5, x2: 24, z2: 17, height: 3.2, exterior: true, openings: [{ at: 6, width: 2.6, height: 2.8, doorId: 'door_secret_dining', secret: true }] },
  { x1: 24, z1: -7, x2: 24, z2: 5, height: 3.2, exterior: true, openings: [{ at: 6, width: 2.6, height: 2.8, doorId: 'door_secret_kitchen', secret: true }] },
  { x1: 24, z1: -22, x2: 24, z2: -7, height: 3.2, exterior: true, openings: [{ at: 7, width: 2.6, height: 2.8, doorId: 'door_secret_lab_e', secret: true }] },

  // East Wing horizontal dividers
  { x1: 11, z1: 17, x2: 24, z2: 17, height: 3.2, exterior: true, openings: [{ at: 6.5, width: 3.0, height: 3.0, doorId: 'door_dining_garden' }] },
  { x1: 11, z1: 5, x2: 24, z2: 5, height: 3.1, openings: [{ at: 6.5, width: 3.2, height: 3.0, doorId: 'door_dining_financial' }] },
  { x1: 11, z1: -7, x2: 24, z2: -7, height: 3.1, openings: [{ at: 6.5, width: 3.2, height: 3.0, doorId: 'door_financial_ops' }] },
  { x1: 11, z1: -22, x2: 24, z2: -22, height: 3.2, exterior: true, openings: [{ at: 6.5, width: 2.6, height: 2.8, doorId: 'door_secret_lab_n', secret: true }] },

  // ================= SECRET PASSAGEWAY OUTER PERIMETER =================
  { x1: -27, z1: -26, x2: -27, z2: 14, height: 2.4, exterior: true, secretWall: true },
  { x1: -27, z1: 14, x2: -24, z2: 14, height: 2.4, exterior: true, secretWall: true },
  { x1: -27, z1: -26, x2: -11, z2: -26, height: 2.4, exterior: true, secretWall: true },
  { x1: 27, z1: -26, x2: 27, z2: 14, height: 2.4, exterior: true, secretWall: true },
  { x1: 24, z1: 14, x2: 27, z2: 14, height: 2.4, exterior: true, secretWall: true },
  { x1: 11, z1: -26, x2: 27, z2: -26, height: 2.4, exterior: true, secretWall: true },

  // ================= GARDEN COURTYARD PERIMETER =================
  { x1: -30, z1: 27.6, x2: 30, z2: 27.6, height: 1.4, exterior: true },
  { x1: -29.6, z1: 17, x2: -29.6, z2: 27.6, height: 1.4, exterior: true },
  { x1: 29.6, z1: 17, x2: 29.6, z2: 27.6, height: 1.4, exterior: true },
  { x1: -29.6, z1: 17, x2: -24, z2: 17, height: 1.4, exterior: true },
  { x1: 24, z1: 17, x2: 29.6, z2: 17, height: 1.4, exterior: true },
];

/** Static furniture collision AABBs aligned 1:1 with the 3D scene furniture */
export const FURNITURE_COLLIDERS: AABB[] = [
  // Entrance concierge desk at (5.2, 13.6)
  { id: 'col_reception', minX: 4.1, maxX: 6.3, minZ: 12.6, maxZ: 14.6 },
  // Ballroom oval table at (0, -16)
  { id: 'col_council_table', minX: -2.65, maxX: 2.65, minZ: -17.65, maxZ: -14.35 },
  // Lounge coffee table at (-17.5, 11.2)
  { id: 'col_lounge_table', minX: -19.0, maxX: -16.0, minZ: 10.3, maxZ: 12.1 },
  // Library reading table at (-17.5, -1.0)
  { id: 'col_lib_table', minX: -19.1, maxX: -15.9, minZ: -2.2, maxZ: 0.2 },
  // Private Study desk at (-17.5, -14.8)
  { id: 'col_chairman_desk', minX: -19.6, maxX: -15.4, minZ: -15.7, maxZ: -13.9 },
  // Private Study wall safe at (-22.6, -19.2)
  { id: 'col_chairman_safe', minX: -23.4, maxX: -21.8, minZ: -20.0, maxZ: -18.4 },
  // Dining Room banquet table at (17.5, 11.0)
  { id: 'col_dining_table', minX: 15.1, maxX: 19.9, minZ: 9.7, maxZ: 12.3 },
  // Kitchen center island + barstools at (17.5, -1.0)
  { id: 'col_kitchen_island', minX: 15.4, maxX: 19.6, minZ: -1.9, maxZ: 0.08 },
  // Kitchen NW sink/purifier/dishwasher counter run
  { id: 'col_kitchen_nw', minX: 11.22, maxX: 15.5, minZ: -6.82, maxZ: -5.8 },
  // Kitchen NE stove/microwave/kettle L-counter run
  { id: 'col_kitchen_ne', minX: 19.5, maxX: 23.82, minZ: -6.82, maxZ: -5.8 },
  { id: 'col_kitchen_ne_side', minX: 22.84, maxX: 23.82, minZ: -5.85, maxZ: -3.2 },
  // Kitchen SE refrigerator & breakfast counter run
  { id: 'col_kitchen_fridge', minX: 22.64, maxX: 23.72, minZ: 1.54, maxZ: 3.06 },
  { id: 'col_kitchen_se', minX: 19.55, maxX: 22.45, minZ: 3.85, maxZ: 4.82 },
  // Kitchen SW modular pantry & crockery cabinet run
  { id: 'col_kitchen_sw', minX: 11.22, maxX: 14.45, minZ: 3.85, maxZ: 4.82 },
  // Bathroom fixtures inside operations_room (clear walkways to all 4 doors & shower entrance)
  { id: 'col_bath_tub', minX: 20.1, maxX: 22.9, minZ: -20.95, maxZ: -19.25 },
  { id: 'col_bath_shower_south', minX: 11.2, maxX: 14.05, minZ: -17.85, maxZ: -17.52 },
  { id: 'col_bath_shower_east', minX: 14.98, maxX: 15.32, minZ: -21.8, maxZ: -19.35 },
  { id: 'col_bath_vanity', minX: 11.8, maxX: 15.0, minZ: -8.12, maxZ: -7.15 },
  { id: 'col_bath_storage_west', minX: 11.2, maxX: 11.98, minZ: -12.0, maxZ: -10.35 },
  { id: 'col_bath_storage_south', minX: 19.75, maxX: 21.35, minZ: -8.02, maxZ: -7.15 },
  { id: 'col_bath_toilet', minX: 22.75, maxX: 23.78, minZ: -10.12, maxZ: -9.08 },
  // Security Room monitor desk at (5.5, -26.8)
  { id: 'col_fin_desk', minX: 3.3, maxX: 7.7, minZ: -27.8, maxZ: -25.8 },
  // Archive Vault core pillar at (-5.5, -26.8)
  { id: 'col_archive_core', minX: -6.8, maxX: -4.2, minZ: -28.0, maxZ: -25.6 },
];

export function buildStaticWallColliders(): AABB[] {
  const out: AABB[] = [];
  for (const w of WALL_SEGMENTS) {
    const t = (w.thickness ?? WALL_T) * 0.5;
    const isHorizontal = Math.abs(w.z2 - w.z1) < 0.001;
    const len = isHorizontal ? Math.abs(w.x2 - w.x1) : Math.abs(w.z2 - w.z1);
    const start = isHorizontal ? Math.min(w.x1, w.x2) : Math.min(w.z1, w.z2);
    const openings = [...(w.openings ?? [])].sort((a, b) => a.at - b.at);

    let cursor = 0;
    for (const op of openings) {
      const opStart = op.at - op.width * 0.5;
      const opEnd = op.at + op.width * 0.5;
      if (opStart > cursor + 0.05) {
        if (isHorizontal) {
          out.push({ minX: start + cursor, maxX: start + opStart, minZ: w.z1 - t, maxZ: w.z1 + t });
        } else {
          out.push({ minX: w.x1 - t, maxX: w.x1 + t, minZ: start + cursor, maxZ: start + opStart });
        }
      }
      if (op.doorId) {
        if (isHorizontal) {
          out.push({ minX: start + opStart, maxX: start + opEnd, minZ: w.z1 - t * 0.7, maxZ: w.z1 + t * 0.7, doorId: op.doorId });
        } else {
          out.push({ minX: w.x1 - t * 0.7, maxX: w.x1 + t * 0.7, minZ: start + opStart, maxZ: start + opEnd, doorId: op.doorId });
        }
      }
      cursor = opEnd;
    }
    if (len > cursor + 0.05) {
      if (isHorizontal) {
        out.push({ minX: start + cursor, maxX: start + len, minZ: w.z1 - t, maxZ: w.z1 + t });
      } else {
        out.push({ minX: w.x1 - t, maxX: w.x1 + t, minZ: start + cursor, maxZ: start + len });
      }
    }
  }
  return out;
}

export const STATIC_WALL_COLLIDERS: AABB[] = buildStaticWallColliders();

export interface CircleObstacle {
  x: number;
  z: number;
  radius: number;
}

export function resolveCircleAABBCollision(
  x: number,
  z: number,
  radius: number,
  closedDoorIds: Set<string>,
  extraObstacles?: CircleObstacle[]
): { x: number; z: number } {
  let rx = Math.max(WORLD_BOUNDS.minX + radius, Math.min(WORLD_BOUNDS.maxX - radius, x));
  let rz = Math.max(WORLD_BOUNDS.minZ + radius, Math.min(WORLD_BOUNDS.maxZ - radius, z));

  const boxes = [...STATIC_WALL_COLLIDERS, ...FURNITURE_COLLIDERS];
  for (let pass = 0; pass < 2; pass++) {
    for (const b of boxes) {
      if (b.doorId && !closedDoorIds.has(b.doorId)) continue;
      const closestX = Math.max(b.minX, Math.min(rx, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(rz, b.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          const dl = Math.abs(rx - b.minX);
          const dr = Math.abs(b.maxX - rx);
          const dt = Math.abs(rz - b.minZ);
          const db = Math.abs(b.maxZ - rz);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) rx = b.minX - radius;
          else if (m === dr) rx = b.maxX + radius;
          else if (m === dt) rz = b.minZ - radius;
          else rz = b.maxZ + radius;
        }
      }
    }
    if (extraObstacles && extraObstacles.length > 0) {
      for (const obs of extraObstacles) {
        if (obs.radius <= 0) continue;
        const minDist = radius + obs.radius;
        const dx = rx - obs.x;
        const dz = rz - obs.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            const push = minDist - dist;
            rx += (dx / dist) * push;
            rz += (dz / dist) * push;
          } else {
            rx += minDist;
          }
        }
      }
    }
  }
  return { x: rx, z: rz };
}

/**
 * Distinct faction mission definitions (preserved 1:1 with existing mechanics & interactables).
 */
export const CIRCLE_MISSIONS: MissionDefinition[] = [
  {
    id: 'c_secure_docs',
    code: 'C-01',
    faction: 'circle',
    title: 'Secure the Documents',
    description: 'Locate and seal the confidential directives inside the Private Study wall safe.',
    roomId: 'chairmans_office',
    interactableId: 'chairmans_safe',
    stage: 1,
    durationMs: 2500,
    shared: false,
    type: 'secure',
  },
  {
    id: 'c_financial_continuity',
    code: 'C-02',
    faction: 'circle',
    title: 'Security Continuity',
    description: 'Verify Blackwood surveillance & ledger feeds at the Security Room terminal.',
    roomId: 'financial_office',
    interactableId: 'financial_terminal',
    stage: 1,
    durationMs: 2500,
    shared: false,
    type: 'verify',
  },
  {
    id: 'c_protect_archive',
    code: 'C-03',
    faction: 'circle',
    title: 'Protect the Archive',
    description: 'Inspect the reading table in the Library to confirm archive integrity.',
    roomId: 'library',
    interactableId: 'library_archive_desk',
    stage: 1,
    durationMs: 2500,
    shared: true,
    type: 'secure',
  },
  {
    id: 'c_maintain_control',
    code: 'C-04',
    faction: 'circle',
    title: 'Maintain Control',
    description: 'Inspect the concealed estate control panel inside the Bathroom.',
    roomId: 'operations_room',
    interactableId: 'ops_dashboard',
    stage: 1,
    durationMs: 2500,
    shared: false,
    type: 'verify',
  },
  {
    id: 'c_verify_internal',
    code: 'C-05',
    faction: 'circle',
    title: 'Verify Internal Information',
    description: 'Cross-check the banquet portfolio at the Dining Room credenza.',
    roomId: 'dining_hall',
    interactableId: 'dining_credenza',
    stage: 1,
    durationMs: 2500,
    shared: false,
    type: 'investigate',
  },
  {
    id: 'c_secure_council',
    code: 'C-06',
    faction: 'circle',
    title: 'Secure the Council',
    description: 'Reinforce the security seal panel inside the Archive Vault.',
    roomId: 'basement_archive',
    interactableId: 'archive_lockdown_panel',
    stage: 2,
    durationMs: 3000,
    shared: true,
    type: 'final',
  },
];

export const RESISTANCE_MISSIONS: MissionDefinition[] = [
  {
    id: 'r_collect_evidence',
    code: 'R-01',
    faction: 'resistance',
    title: 'Collect Evidence',
    description: 'Extract hidden records from Bookcase B-4 inside the Library.',
    roomId: 'library',
    interactableId: 'library_secret_stack',
    stage: 1,
    durationMs: 2500,
    shared: true,
    type: 'investigate',
  },
  {
    id: 'r_investigate_archive',
    code: 'R-02',
    faction: 'resistance',
    title: 'Investigate the Archive',
    description: 'Audit security anomalies at the Security Room vault cabinet.',
    roomId: 'financial_office',
    interactableId: 'financial_cabinet',
    stage: 1,
    durationMs: 2500,
    shared: true,
    type: 'investigate',
  },
  {
    id: 'r_disrupt_ops',
    code: 'R-03',
    faction: 'resistance',
    title: 'Disrupt Operations',
    description: 'Interrupt Circle routing controls at the Bathroom Utility Relay.',
    roomId: 'operations_room',
    interactableId: 'ops_sabotage_relay',
    stage: 1,
    durationMs: 2800,
    shared: true,
    type: 'disrupt',
  },
  {
    id: 'r_establish_connections',
    code: 'R-04',
    faction: 'resistance',
    title: 'Establish Connections',
    description: 'Approach an Independent and extend a private recruitment invitation.',
    roomId: 'private_lounge',
    interactableId: 'lounge_dossier_table',
    stage: 1,
    durationMs: 0,
    shared: true,
    type: 'recruit',
  },
  {
    id: 'r_prepare_exposure',
    code: 'R-05',
    faction: 'resistance',
    title: 'Prepare the Exposure',
    description: 'Extract the master dossier from the Archive Vault Core (unlocks after stage 1 progress).',
    roomId: 'basement_archive',
    interactableId: 'archive_vault_core',
    stage: 2,
    durationMs: 3000,
    shared: true,
    type: 'investigate',
  },
  {
    id: 'r_final_operation',
    code: 'R-06',
    faction: 'resistance',
    title: 'Final Operation',
    description: 'Transmit the complete exposure package from the Encrypted Uplink Node.',
    roomId: 'basement_archive',
    interactableId: 'archive_exposure_uplink',
    stage: 3,
    durationMs: 3200,
    shared: true,
    type: 'final',
  },
];
