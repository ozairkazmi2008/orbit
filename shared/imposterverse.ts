import {
  getNearestInteractable,
  getRoomAtPosition as getMapRoomAtPosition,
  getZoneLabelAtPosition,
  resolveCircleMovement,
} from '../src/map/collision.ts';
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  ORBIT_STATION_MAP,
  ORBITER_COLORS,
  VENT_NETWORK,
} from '../src/map/orbitStationMap.ts';
import type {
  DoorRuntimeState,
  OrbiterColor,
  RoomDef,
  TaskKind,
  VentNode,
} from '../src/map/types.ts';

export {
  getNearestInteractable,
  getZoneLabelAtPosition,
  MAP_HEIGHT,
  MAP_WIDTH,
  ORBIT_STATION_MAP,
  ORBITER_COLORS,
  resolveCircleMovement,
  VENT_NETWORK,
};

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

export type SabotageType = 'reactor' | 'oxygen' | 'electrical' | 'comms' | 'navigation';

export type RoomId =
  | 'cafeteria'
  | 'upper_engine'
  | 'reactor'
  | 'lower_engine'
  | 'medbay'
  | 'security'
  | 'electrical'
  | 'storage'
  | 'admin'
  | 'comms'
  | 'shields'
  | 'weapons'
  | 'o2'
  | 'navigation';

export type TaskId =
  | 'task_cafe_galley'
  | 'task_cafe_trash'
  | 'task_weapons_turret'
  | 'task_o2_filter'
  | 'task_nav_helm'
  | 'task_shields_cap'
  | 'task_comms_dish'
  | 'task_admin_swipe'
  | 'task_storage_fuel'
  | 'task_elec_wiring'
  | 'task_leng_tune'
  | 'task_reactor_core'
  | 'task_ueng_tune'
  | 'task_med_scan';

export interface SuitColorOption {
  id: string;
  name: string;
  bodyHex: string;
  shadeHex: string;
  visorHex: string;
}

export const SUIT_COLORS: SuitColorOption[] = ORBITER_COLORS.map((c) => ({
  id: c.id,
  name: c.name,
  bodyHex: c.body,
  shadeHex: c.shadow,
  visorHex: c.visor,
}));

export function getOrbiterColor(suitColorId: string): OrbiterColor {
  const exact = ORBITER_COLORS.find((c) => c.id === suitColorId);
  if (exact) return exact;
  // Support legacy suit IDs gracefully if any exist
  const legacyMap: Record<string, string> = {
    teal: 'cyan',
    ivory: 'titanium',
    moss: 'emerald',
    ochre: 'coral',
    gold: 'amber',
  };
  const mappedId = legacyMap[suitColorId];
  return ORBITER_COLORS.find((c) => c.id === mappedId) || ORBITER_COLORS[0];
}

export interface TaskDefinition {
  id: TaskId;
  name: string;
  roomId: RoomId;
  roomName: string;
  kind: TaskKind;
  instruction: string;
  x: number;
  y: number;
  radius: number;
}

export interface SabotageNodeDef {
  type: SabotageType;
  propId: string;
  label: string;
  alertTitle: string;
  description: string;
  actionLabel: string;
  roomId: RoomId;
  roomName: string;
  x: number;
  y: number;
  criticalSeconds: number | null;
}

export const PLAYER_RADIUS = 17;
export const PLAYER_SPAWN_X = ORBIT_STATION_MAP.spawns[0].position.x;
export const PLAYER_SPAWN_Y = ORBIT_STATION_MAP.spawns[0].position.y;

const briefingProp = ORBIT_STATION_MAP.props.find((p) => p.id === 'p_cafe_briefing');
export const EMERGENCY_BUTTON_POS = briefingProp
  ? {
      x: briefingProp.bounds.x + briefingProp.bounds.w / 2,
      y: briefingProp.bounds.y + briefingProp.bounds.h / 2,
    }
  : { x: 1950, y: 760 };

export function createInitialDoorsState(): Record<string, DoorRuntimeState> {
  const state: Record<string, DoorRuntimeState> = {};
  for (const d of ORBIT_STATION_MAP.doors) {
    state[d.id] = { isOpen: d.defaultOpen, openProgress: d.defaultOpen ? 1 : 0 };
  }
  return state;
}

export function getRoomAtPosition(x: number, y: number): RoomDef | null {
  return getMapRoomAtPosition({ x, y }, ORBIT_STATION_MAP);
}

const roomNameById = new Map(ORBIT_STATION_MAP.rooms.map((r) => [r.id, r.name]));

export const STATION_TASKS: TaskDefinition[] = ORBIT_STATION_MAP.tasks.map((t) => ({
  id: t.id as TaskId,
  name: t.title,
  roomId: t.roomId as RoomId,
  roomName: roomNameById.get(t.roomId) || t.roomId,
  kind: t.kind,
  instruction: t.shortInstruction,
  x: t.position.x,
  y: t.position.y,
  radius: t.radius,
}));

function propCenter(propId: string, fallbackX: number, fallbackY: number): { x: number; y: number } {
  const p = ORBIT_STATION_MAP.props.find((item) => item.id === propId);
  if (!p) return { x: fallbackX, y: fallbackY };
  return {
    x: Math.round(p.bounds.x + p.bounds.w / 2),
    y: Math.round(p.bounds.y + p.bounds.h / 2),
  };
}

export const SABOTAGE_NODES: Record<SabotageType, SabotageNodeDef> = {
  reactor: {
    type: 'reactor',
    propId: 'p_react_repair',
    label: 'Reactor Meltdown',
    alertTitle: 'CRITICAL REACTOR MELTDOWN',
    description: '45s critical timer! Stabilize the Core Stabilizer in Reactor.',
    actionLabel: 'Stabilize Reactor Core',
    roomId: 'reactor',
    roomName: 'Reactor',
    ...propCenter('p_react_repair', 200, 1140),
    criticalSeconds: 45,
  },
  oxygen: {
    type: 'oxygen',
    propId: 'p_hydro_o2_l',
    label: 'O2 Depletion',
    alertTitle: 'CRITICAL O2 DEPLETION',
    description: '45s critical timer! Purge the O2 Scrubbers in O2 before oxygen fails.',
    actionLabel: 'Purge O2 Scrubbers',
    roomId: 'o2',
    roomName: 'O2',
    ...propCenter('p_hydro_o2_l', 2575, 755),
    criticalSeconds: 45,
  },
  electrical: {
    type: 'electrical',
    propId: 'p_elec_breaker',
    label: 'Electrical Blackout',
    alertTitle: 'ELECTRICAL BLACKOUT',
    description: 'Crew vision reduced across the ship. Reset breakers in Electrical.',
    actionLabel: 'Reset Electrical Grid',
    roomId: 'electrical',
    roomName: 'Electrical',
    ...propCenter('p_elec_breaker', 1125, 1345),
    criticalSeconds: null,
  },
  comms: {
    type: 'comms',
    propId: 'p_comms_desk',
    label: 'Comms Disruption',
    alertTitle: 'COMMUNICATIONS JAMMED',
    description: 'Task telemetry and Security feeds offline. Restore relay in Communications.',
    actionLabel: 'Restore Comms Relay',
    roomId: 'comms',
    roomName: 'Communications',
    ...propCenter('p_comms_desk', 2540, 1955),
    criticalSeconds: null,
  },
  navigation: {
    type: 'navigation',
    propId: 'p_nav_helm',
    label: 'Navigation Malfunction',
    alertTitle: 'NAVIGATION SIGNAL LOST',
    description: 'Ship radar scrambled. Recalibrate the Navigation Helm in Navigation.',
    actionLabel: 'Recalibrate Navigation Helm',
    roomId: 'navigation',
    roomName: 'Navigation',
    ...propCenter('p_nav_helm', 3785, 1040),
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
  maxPlayers: 0,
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
  vx: number;
  vy: number;
  facing: number;
  inVentId: string | null;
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
  doorsOpen: Record<string, boolean>;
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

export type { VentNode };
