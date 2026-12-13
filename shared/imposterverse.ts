export type GameRole = 'imposter' | 'crewmate' | 'detective' | 'doctor';

export type RoomVisibility = 'private' | 'public';

export type GamePhase =
  | 'lobby'
  | 'role_reveal'
  | 'playing'
  | 'meeting'
  | 'voting'
  | 'revote'
  | 'vote_result'
  | 'results';

export type SabotageType = 'power' | 'comms' | 'nav' | 'reactor';

export type RoomId =
  | 'command'
  | 'reactor'
  | 'energy'
  | 'medbay'
  | 'lab'
  | 'comms'
  | 'nav'
  | 'observation';

export type TaskId =
  | 'restore_power'
  | 'connect_energy'
  | 'calibrate_nav'
  | 'repair_comms'
  | 'lab_samples'
  | 'align_reactor'
  | 'sync_security'
  | 'data_transfer';

export interface SuitColorOption {
  id: string;
  name: string;
  bodyHex: string;
  shadeHex: string;
  visorHex: string;
}

export const SUIT_COLORS: SuitColorOption[] = [
  { id: 'crimson', name: 'Crimson Ember', bodyHex: '#E14D5F', shadeHex: '#A82F40', visorHex: '#FFE5D6' },
  { id: 'amber', name: 'Solar Amber', bodyHex: '#F59E0B', shadeHex: '#B45309', visorHex: '#FEF3C7' },
  { id: 'teal', name: 'Orbital Teal', bodyHex: '#14B8A6', shadeHex: '#0F766E', visorHex: '#CCFBF1' },
  { id: 'cobalt', name: 'Nebula Cobalt', bodyHex: '#3B82F6', shadeHex: '#1D4ED8', visorHex: '#DBEAFE' },
  { id: 'ivory', name: 'Lunar Ivory', bodyHex: '#E2E8F0', shadeHex: '#94A3B8', visorHex: '#F8FAFC' },
  { id: 'moss', name: 'Verdant Moss', bodyHex: '#22C55E', shadeHex: '#15803D', visorHex: '#DCFCE7' },
  { id: 'rose', name: 'Rose Quartz', bodyHex: '#EC4899', shadeHex: '#9D174D', visorHex: '#FCE7F3' },
  { id: 'ochre', name: 'Copper Ochre', bodyHex: '#EA580C', shadeHex: '#9A3412', visorHex: '#FFEDD5' },
  { id: 'violet', name: 'Starlight Indigo', bodyHex: '#818CF8', shadeHex: '#4338CA', visorHex: '#E0E7FF' },
  { id: 'gold', name: 'Helios Gold', bodyHex: '#EAB308', shadeHex: '#A16207', visorHex: '#FEF9C3' },
];

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StationRoomDef {
  id: RoomId;
  name: string;
  shortName: string;
  bounds: Rect;
  accentHex: string;
  description: string;
}

export interface TaskDefinition {
  id: TaskId;
  name: string;
  roomId: RoomId;
  roomName: string;
  instruction: string;
  x: number;
  y: number;
}

export interface SabotageNodeDef {
  type: SabotageType;
  label: string;
  alertTitle: string;
  description: string;
  roomId: RoomId;
  roomName: string;
  x: number;
  y: number;
  criticalSeconds: number | null;
}

export const MAP_WIDTH = 1200;
export const MAP_HEIGHT = 760;
export const PLAYER_RADIUS = 16;
export const PLAYER_SPAWN_X = 600;
export const PLAYER_SPAWN_Y = 175;
export const EMERGENCY_BUTTON_POS = { x: 600, y: 125 };

export const STATION_ROOMS: StationRoomDef[] = [
  {
    id: 'command',
    name: 'Command Centre',
    shortName: 'Command',
    bounds: { x: 430, y: 40, w: 340, h: 190 },
    accentHex: '#F59E0B',
    description: 'Central deck housing the Emergency Console and security uplink.',
  },
  {
    id: 'reactor',
    name: 'Reactor Room',
    shortName: 'Reactor',
    bounds: { x: 40, y: 130, w: 220, h: 240 },
    accentHex: '#EF4444',
    description: 'Primary plasma core powering Orbit Station 01.',
  },
  {
    id: 'medbay',
    name: 'Medical Bay',
    shortName: 'MedBay',
    bounds: { x: 310, y: 280, w: 230, h: 170 },
    accentHex: '#14B8A6',
    description: 'Bio-telemetry diagnostics and protective field unit.',
  },
  {
    id: 'energy',
    name: 'Energy Room',
    shortName: 'Energy',
    bounds: { x: 40, y: 450, w: 240, h: 250 },
    accentHex: '#F97316',
    description: 'High-voltage routing grid and backup power buses.',
  },
  {
    id: 'lab',
    name: 'Laboratory',
    shortName: 'Laboratory',
    bounds: { x: 430, y: 500, w: 340, h: 210 },
    accentHex: '#3B82F6',
    description: 'Xenobiology containment racks and sample analyzers.',
  },
  {
    id: 'observation',
    name: 'Observation Deck',
    shortName: 'Observation',
    bounds: { x: 890, y: 50, w: 260, h: 190 },
    accentHex: '#E14D5F',
    description: 'Panoramic viewport overlooking the orbital horizon.',
  },
  {
    id: 'nav',
    name: 'Navigation Room',
    shortName: 'Navigation',
    bounds: { x: 920, y: 290, w: 240, h: 180 },
    accentHex: '#38BDF8',
    description: 'Orbital thruster vectors and trajectory lock.',
  },
  {
    id: 'comms',
    name: 'Communications Room',
    shortName: 'Comms',
    bounds: { x: 860, y: 520, w: 290, h: 190 },
    accentHex: '#EC4899',
    description: 'Deep-space relay dishes and encrypted telemetry.',
  },
];

// Walkable corridors linking all 8 rooms cleanly
export const STATION_CORRIDORS: Rect[] = [
  // Reactor <-> Command upper corridor
  { x: 250, y: 140, w: 190, h: 65 },
  // Reactor <-> Energy vertical corridor
  { x: 110, y: 360, w: 70, h: 100 },
  // Reactor <-> MedBay bridge
  { x: 250, y: 310, w: 70, h: 60 },
  // Command <-> MedBay central spine
  { x: 460, y: 220, w: 70, h: 70 },
  // Command <-> Observation upper-right hall
  { x: 760, y: 110, w: 140, h: 65 },
  // Command <-> Center Junction -> Lab
  { x: 615, y: 220, w: 75, h: 290 },
  // MedBay <-> Lab vertical connector
  { x: 455, y: 440, w: 75, h: 70 },
  // Energy <-> Lab lower-left hall
  { x: 270, y: 560, w: 170, h: 65 },
  // Observation <-> Navigation vertical hall
  { x: 990, y: 230, w: 70, h: 70 },
  // Center Junction <-> Navigation mid-right bridge
  { x: 680, y: 345, w: 250, h: 65 },
  // Lab <-> Comms lower-right hall
  { x: 760, y: 565, w: 110, h: 65 },
  // Navigation <-> Comms vertical hall
  { x: 990, y: 460, w: 70, h: 70 },
];

export const ALL_WALKABLE_RECTS: Rect[] = [
  ...STATION_ROOMS.map((r) => r.bounds),
  ...STATION_CORRIDORS,
];

export function isPointWalkable(x: number, y: number, margin = PLAYER_RADIUS): boolean {
  if (x < margin || y < margin || x > MAP_WIDTH - margin || y > MAP_HEIGHT - margin) {
    return false;
  }
  return ALL_WALKABLE_RECTS.some(
    (r) =>
      x >= r.x + margin &&
      x <= r.x + r.w - margin &&
      y >= r.y + margin &&
      y <= r.y + r.h - margin
  );
}

export function resolveStationMovement(
  curX: number,
  curY: number,
  targetX: number,
  targetY: number,
  margin = PLAYER_RADIUS
): { x: number; y: number } {
  const clampedX = Math.max(margin, Math.min(MAP_WIDTH - margin, targetX));
  const clampedY = Math.max(margin, Math.min(MAP_HEIGHT - margin, targetY));

  if (isPointWalkable(clampedX, clampedY, margin)) {
    return { x: clampedX, y: clampedY };
  }
  if (isPointWalkable(clampedX, curY, margin)) {
    return { x: clampedX, y: curY };
  }
  if (isPointWalkable(curX, clampedY, margin)) {
    return { x: curX, y: clampedY };
  }
  return { x: curX, y: curY };
}

export function getRoomAtPosition(x: number, y: number): StationRoomDef | null {
  for (const room of STATION_ROOMS) {
    const b = room.bounds;
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      return room;
    }
  }
  return null;
}

export const STATION_TASKS: TaskDefinition[] = [
  {
    id: 'restore_power',
    name: 'Restore Power',
    roomId: 'energy',
    roomName: 'Energy Room',
    instruction: 'Flip all 4 circuit breakers online to stabilize the station grid.',
    x: 105,
    y: 515,
  },
  {
    id: 'connect_energy',
    name: 'Connect Energy Lines',
    roomId: 'energy',
    roomName: 'Energy Room',
    instruction: 'Link matching color-coded plasma conduits across the junction box.',
    x: 215,
    y: 635,
  },
  {
    id: 'calibrate_nav',
    name: 'Calibrate Navigation',
    roomId: 'nav',
    roomName: 'Navigation Room',
    instruction: 'Lock the orbital thruster reticle onto the station target ring.',
    x: 1050,
    y: 375,
  },
  {
    id: 'repair_comms',
    name: 'Repair Communications',
    roomId: 'comms',
    roomName: 'Communications Room',
    instruction: 'Align the dual transceiver sliders inside the clean signal window.',
    x: 1015,
    y: 615,
  },
  {
    id: 'lab_samples',
    name: 'Organize Laboratory Samples',
    roomId: 'lab',
    roomName: 'Laboratory',
    instruction: 'Place the 4 numbered bio-vials into their matching containment racks.',
    x: 595,
    y: 625,
  },
  {
    id: 'align_reactor',
    name: 'Align Reactor Controls',
    roomId: 'reactor',
    roomName: 'Reactor Room',
    instruction: 'Balance all 3 magnetic stabilizer rods inside the safe green band.',
    x: 145,
    y: 245,
  },
  {
    id: 'sync_security',
    name: 'Synchronize Security Systems',
    roomId: 'command',
    roomName: 'Command Centre',
    instruction: 'Confirm the 4-symbol telemetry verification sequence.',
    x: 495,
    y: 115,
  },
  {
    id: 'data_transfer',
    name: 'Complete Data Transfer',
    roomId: 'observation',
    roomName: 'Observation Deck',
    instruction: 'Hold to stream encrypted orbital telemetry packets to 100%.',
    x: 1030,
    y: 135,
  },
];

export const SABOTAGE_NODES: Record<SabotageType, SabotageNodeDef> = {
  reactor: {
    type: 'reactor',
    label: 'Reactor Emergency',
    alertTitle: 'CRITICAL REACTOR OVERLOAD',
    description: 'Stabilize the core in Reactor Room before the countdown reaches zero!',
    roomId: 'reactor',
    roomName: 'Reactor Room',
    x: 145,
    y: 245,
    criticalSeconds: 45,
  },
  power: {
    type: 'power',
    label: 'Power Disruption',
    alertTitle: 'STATION POWER DISRUPTION',
    description: 'Visibility reduced across decks. Restore breakers in Energy Room.',
    roomId: 'energy',
    roomName: 'Energy Room',
    x: 105,
    y: 515,
    criticalSeconds: null,
  },
  comms: {
    type: 'comms',
    label: 'Communications Disruption',
    alertTitle: 'COMMUNICATIONS JAMMED',
    description: 'Task telemetry masked. Realign relays in Communications Room.',
    roomId: 'comms',
    roomName: 'Communications Room',
    x: 1015,
    y: 615,
    criticalSeconds: null,
  },
  nav: {
    type: 'nav',
    label: 'Navigation Disruption',
    alertTitle: 'NAVIGATION DRIFT DETECTED',
    description: 'Station radar scrambled. Recalibrate lock in Navigation Room.',
    roomId: 'nav',
    roomName: 'Navigation Room',
    x: 1050,
    y: 375,
    criticalSeconds: null,
  },
};

export interface RoomSettings {
  maxPlayers: number;
  revealRolesOnEject: boolean;
  killCooldownSec: number;
  discussionSec: number;
  votingSec: number;
  emergencyCooldownSec: number;
  maxMeetingsPerPlayer: number;
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  maxPlayers: 8,
  revealRolesOnEject: true,
  killCooldownSec: 22,
  discussionSec: 20,
  votingSec: 35,
  emergencyCooldownSec: 25,
  maxMeetingsPerPlayer: 2,
};

export interface GamePlayerPublic {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  suitColorId: string;
  ready: boolean;
  connected: boolean;
  alive: boolean;
  x: number;
  y: number;
  meetingsLeft: number;
  tasksCompletedCount: number;
  tasksTotalCount: number;
  /** Only populated once phase === 'results' or when ejected & revealRolesOnEject is true */
  revealedRole?: GameRole;
}

export interface PlayerBodyMarker {
  id: string;
  victimUid: string;
  victimName: string;
  suitColorId: string;
  x: number;
  y: number;
  roomName: string;
  reported: boolean;
}

export interface ActiveSabotageState {
  type: SabotageType;
  startedAt: number;
  expiresAt: number | null;
}

export interface GameChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderAvatar: string;
  suitColorId: string;
  channel: 'meeting' | 'lobby' | 'spectator';
  text: string;
  createdAt: number;
}

export interface RoundVoteSummary {
  round: number;
  reason: string;
  callerName: string;
  /** Map of voterUid -> targetUid or 'skip' */
  votes: Record<string, string>;
  ejectedUid: string | null;
  ejectedName: string | null;
  ejectedRole: GameRole | null;
  wasTie: boolean;
}

export interface DetectiveClue {
  round: number;
  targetUid: string;
  targetName: string;
  isImposter: boolean;
}

export interface PrivatePlayerState {
  myRole: GameRole | null;
  fellowImposters: Array<{ uid: string; displayName: string }>;
  assignedTasks: Array<{ taskId: TaskId; completed: boolean }>;
  killCooldownEndsAt: number;
  sabotageCooldownEndsAt: number;
  detectiveUsedThisRound: boolean;
  detectiveClues: DetectiveClue[];
  doctorUsedThisRound: boolean;
  doctorProtectedUid: string | null;
  doctorLastProtectedUid: string | null;
  doctorPrivateNotices: string[];
  myVote: string | null;
}

export interface MeetingBanner {
  type: 'emergency' | 'report';
  callerUid: string;
  callerName: string;
  victimName?: string;
  roomName?: string;
}

export interface MatchResults {
  winner: 'crew' | 'imposter';
  winReason: string;
  durationSec: number;
  completedTasks: number;
  totalTasks: number;
  votingHistory: RoundVoteSummary[];
  players: Array<{
    uid: string;
    displayName: string;
    username: string;
    avatarUrl: string;
    suitColorId: string;
    role: GameRole;
    alive: boolean;
    tasksCompleted: number;
    tasksTotal: number;
    eliminations: number;
    saves: number;
    investigations: number;
  }>;
}

export interface ClientGameState {
  roomId: string;
  code: string;
  roomName: string;
  visibility: RoomVisibility;
  hostUid: string;
  phase: GamePhase;
  round: number;
  phaseEndsAt: number | null;
  votingUnlockedAt: number | null;
  emergencyCooldownEndsAt: number;
  settings: RoomSettings;
  players: GamePlayerPublic[];
  bodies: PlayerBodyMarker[];
  activeSabotage: ActiveSabotageState | null;
  totalCrewTasks: number;
  completedCrewTasks: number;
  meetingBanner: MeetingBanner | null;
  votedUids: string[];
  lastVoteSummary: RoundVoteSummary | null;
  chatMessages: GameChatMessage[];
  spectatorMessages: GameChatMessage[];
  results: MatchResults | null;
  privateState: PrivatePlayerState;
  serverTime: number;
}

export interface PublicRoomSummary {
  roomId: string;
  roomName: string;
  hostName: string;
  hostAvatar: string;
  playerCount: number;
  maxPlayers: number;
  phase: GamePhase;
  createdAt: number;
}

const PROFANITY_PATTERNS = [
  /\bf+u+c+k+[a-z]*\b/gi,
  /\bs+h+i+t+[a-z]*\b/gi,
  /\bb+i+t+c+h+[a-z]*\b/gi,
  /\ba+s+s+h+o+l+e+[a-z]*\b/gi,
  /\bd+i+c+k+[a-z]*\b/gi,
  /\bs+l+u+t+[a-z]*\b/gi,
  /\bw+h+o+r+e+[a-z]*\b/gi,
  /\bk+y+s+\b/gi,
];

export function filterInGameText(raw: string): string {
  let clean = raw.replace(/\s+/g, ' ').trim().slice(0, 260);
  for (const pattern of PROFANITY_PATTERNS) {
    clean = clean.replace(pattern, (m) => '*'.repeat(Math.min(m.length, 6)));
  }
  return clean;
}
