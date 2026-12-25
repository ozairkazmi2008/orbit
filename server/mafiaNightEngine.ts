import crypto from 'node:crypto';
import { CHARACTERS, CHARACTER_BY_ID } from '../shared/mafiaNight/characters.ts';
import {
  GARDEN_CATALOG_BY_ID,
  GARDEN_JOB_DEFS,
  createDefaultGardenState,
  getPresetGardenItems,
  isValidGardenPlacement,
} from '../shared/mafiaNight/gardenCatalog.ts';
import {
  BATHROOM_INTERACTABLES,
  type CircleObstacle,
  CIRCLE_MISSIONS,
  DEFAULT_BATHROOM_STATE,
  DEFAULT_KITCHEN_STATE,
  DOOR_SPECS,
  INTERACTABLES,
  KITCHEN_INTERACTABLES,
  RESISTANCE_MISSIONS,
  SPAWN_POINTS,
  getRoomAt,
  resolveCircleAABBCollision,
} from '../shared/mafiaNight/mansionLayout.ts';
import { MANSION_BICYCLE_SPAWN } from '../shared/mafiaNight/bicyclePath.ts';
import type {
  AnimationState,
  BathroomState,
  BathroomTargetId,
  BicycleSyncState,
  CaptureEventPublicView,
  ChatChannel,
  ChatMessage,
  DoorState,
  Faction,
  FullClientSnapshot,
  GamePhase,
  GardenLayoutPresetId,
  GardenPlacedItem,
  GardenSavedDesign,
  GardenState,
  GardenTimeOfDay,
  KitchenState,
  KitchenTargetId,
  MatchEventLogItem,
  MatchResult,
  MeetingState,
  MissionDefinition,
  MissionStatus,
  NegotiationTopic,
  PlayerMissionState,
  PlayerStatus,
  PlayerTransform,
  PrivateKnowledgeState,
  PublicPlayerState,
  PublicRoomSummary,
  RecruitmentOffer,
  RevealedPlayerResult,
  RoomPublicState,
  RoomSettings,
  RoomVisibility,
} from '../shared/mafiaNight/types.ts';

export const REQUIRED_PLAYERS = 10;
export const CIRCLE_COUNT = 6;
export const RESISTANCE_COUNT = 2;
export const INDEPENDENT_COUNT = 2;

const EMPTY_LOBBY_TTL_MS = 5 * 60_000;
const EMPTY_MATCH_TTL_MS = 10 * 60_000;

export const VICTOR_BLACK_CHARACTER_ID = 'victor_black';
const ELIMINATION_COOLDOWN_MS = 22_000;

export interface InternalPlayer {
  id: string;
  orbitUid?: string;
  avatarUrl?: string;
  token: string;
  name: string;
  characterId: string;
  isChairman: boolean;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  status: PlayerStatus;
  transform: PlayerTransform;
  seatIndex: number | null;
  // SECRET server-only state (NEVER included in PublicPlayerState)
  startingFaction: Faction | null;
  faction: Faction | null;
  isRecruitedIndependent: boolean;
  isDefector: boolean;
  defectionCondition?: 'accepted' | 'conditional' | 'rejected';
  assignedMissionIds: string[];
  missionsCompletedCount: number;
  knownPlayers: Map<
    string,
    {
      faction: Faction;
      reason:
        | 'resistance_partner'
        | 'starting_independent'
        | 'recruited'
        | 'defector_intel'
        | 'investigation'
        | 'confession';
    }
  >;
  captureCooldownUntil: number;
  eliminationCooldownUntil: number;
  lastMoveAt: number;
  lastChatAt: number;
  skippedIntro: boolean;
}

function isVictorBlackPlayer(player: Pick<InternalPlayer, 'isChairman' | 'characterId'>): boolean {
  return player.isChairman || player.characterId === VICTOR_BLACK_CHARACTER_ID;
}

export interface InternalMissionRuntime {
  def: MissionDefinition;
  status: MissionStatus;
  progress: number;
  completedById?: string;
  completedByName?: string;
}

export interface InternalCaptureEvent {
  id: string;
  capturedPlayerId: string;
  capturedPlayerName: string;
  stage: 'awaiting_captive' | 'awaiting_circle' | 'resolved';
  offeredDefection: boolean;
  revealedPartnerId?: string;
  revealedPartnerName?: string;
  circleVotes: Record<string, 'accept' | 'conditional' | 'reject'>;
  expiresAt: number;
}

export interface InternalMeeting {
  id: string;
  initiatorId: string;
  initiatorName: string;
  reason: string;
  startedAt: number;
  discussionEndsAt: number;
  votingEndsAt: number;
  stage: 'discussion' | 'voting' | 'result';
  eligibleVoterIds: string[];
  votes: Record<string, string>; // voterId -> targetId | 'skip'
  accusations: Array<{
    fromId: string;
    fromName: string;
    targetId: string;
    targetName: string;
    note: string;
  }>;
  result?: MeetingState['result'];
  resultShownUntil?: number;
}

export interface InternalRoom {
  code: string;
  name: string;
  visibility: RoomVisibility;
  hostId: string;
  phase: GamePhase;
  createdAt: number;
  emptySince: number | null;
  matchStartedAt: number | null;
  matchEndsAt: number | null;
  players: Map<string, InternalPlayer>;
  doors: Map<string, DoorState>;
  kitchen: KitchenState;
  bathroom: BathroomState;
  garden: GardenState;
  gardenUndoStack: GardenPlacedItem[][];
  gardenRedoStack: GardenPlacedItem[][];
  archiveUnlocked: boolean;
  circleMissions: Map<string, InternalMissionRuntime>;
  resistanceMissions: Map<string, InternalMissionRuntime>;
  resistanceEliminationCharges: number;
  recruitmentOffers: Map<string, RecruitmentOffer>;
  activeCapture: InternalCaptureEvent | null;
  meeting: InternalMeeting | null;
  meetingCooldownUntil: number;
  messages: ChatMessage[];
  publicEvents: MatchEventLogItem[];
  secretTimeline: MatchEventLogItem[];
  result: MatchResult | null;
  settings: RoomSettings;
  roleRevealEndsAt: number | null;
  introEndsAt: number | null;
  bicycleStartedAtMs: number;
  bicycleRiderId: string | null;
  bicycleRiderName: string | null;
  bicycleParkedPose: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    distance: number;
  };
  bicycleRideState: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    speedMps: number;
    steerAngle: number;
    leanAngle: number;
    distance: number;
  } | null;
}

export type GameResult<T = void> =
  | { ok: true; value: T }
  | { ok: false; code: string; message: string };

function randomId(prefix = ''): string {
  return `${prefix}${crypto.randomBytes(6).toString('hex')}`;
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function safeTokenEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

export function sanitizeText(raw: unknown, maxLen: number): string {
  const str = typeof raw === 'string' ? raw : raw == null ? '' : String(raw);
  return str.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export function secureShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createInitialDoors(): Map<string, DoorState> {
  const map = new Map<string, DoorState>();
  for (const d of DOOR_SPECS) {
    map.set(d.id, {
      id: d.id,
      isOpen: true,
      locked: false,
    });
  }
  return map;
}

export function getClosedDoorIds(room: InternalRoom): Set<string> {
  const set = new Set<string>();
  for (const d of room.doors.values()) {
    if (!d.isOpen || d.locked) set.add(d.id);
  }
  return set;
}

export class MafiaNightEngine {
  rooms = new Map<string, InternalRoom>();

  createRoom(
    rawName: unknown,
    visibility: RoomVisibility = 'public',
    persistedDesigns: GardenSavedDesign[] = [],
    persistedActiveGarden?: { lighting: GardenTimeOfDay; activeLayoutName: string; items: GardenPlacedItem[] } | null
  ): InternalRoom {
    let code = generateRoomCode();
    while (this.rooms.has(code)) {
      code = generateRoomCode();
    }
    const name = sanitizeText(rawName, 40) || 'Blackwood Gathering';
    const safeVis: RoomVisibility = visibility === 'private' ? 'private' : 'public';
    const initialGarden = createDefaultGardenState('blank_lawn');
    if (persistedActiveGarden && Array.isArray(persistedActiveGarden.items)) {
      initialGarden.lighting =
        persistedActiveGarden.lighting === 'day' || persistedActiveGarden.lighting === 'night'
          ? persistedActiveGarden.lighting
          : 'dusk';
      initialGarden.activeLayoutName = sanitizeText(persistedActiveGarden.activeLayoutName, 40) || 'Saved Garden';
      initialGarden.items = persistedActiveGarden.items.map((it) => ({ ...it }));
    }
    initialGarden.savedDesigns = persistedDesigns.map((d) => ({
      ...d,
      items: d.items.map((it) => ({ ...it })),
    }));
    const room: InternalRoom = {
      code,
      name,
      visibility: safeVis,
      hostId: '',
      phase: 'lobby',
      createdAt: Date.now(),
      emptySince: Date.now(),
      matchStartedAt: null,
      matchEndsAt: null,
      players: new Map(),
      doors: createInitialDoors(),
      kitchen: { ...DEFAULT_KITCHEN_STATE },
      bathroom: { ...DEFAULT_BATHROOM_STATE },
      garden: initialGarden,
      gardenUndoStack: [],
      gardenRedoStack: [],
      archiveUnlocked: true,
      circleMissions: new Map(),
      resistanceMissions: new Map(),
      resistanceEliminationCharges: 1,
      recruitmentOffers: new Map(),
      activeCapture: null,
      meeting: null,
      meetingCooldownUntil: 0,
      messages: [],
      publicEvents: [],
      secretTimeline: [],
      result: null,
      settings: {
        matchDurationMin: 18,
        meetingDiscussionSec: 60,
        meetingVotingSec: 40,
      },
      roleRevealEndsAt: null,
      introEndsAt: null,
      bicycleStartedAtMs: Date.now(),
      bicycleRiderId: null,
      bicycleRiderName: null,
      bicycleParkedPose: {
        x: MANSION_BICYCLE_SPAWN.x,
        y: MANSION_BICYCLE_SPAWN.y,
        z: MANSION_BICYCLE_SPAWN.z,
        yaw: MANSION_BICYCLE_SPAWN.yaw,
        distance: 0,
      },
      bicycleRideState: null,
    };
    this.rooms.set(code, room);
    return room;
  }

  getRoom(code: string): InternalRoom | undefined {
    return this.rooms.get(code.toUpperCase().trim());
  }

  listLobbyRooms(): PublicRoomSummary[] {
    const out: PublicRoomSummary[] = [];
    for (const r of this.rooms.values()) {
      if (r.visibility !== 'public') continue;
      if (r.players.size === 0 && Date.now() - r.createdAt > 120_000) continue;
      const host = r.players.get(r.hostId);
      out.push({
        code: r.code,
        name: r.name,
        visibility: r.visibility,
        hostName: host?.name ?? 'Host',
        playerCount: r.players.size,
        maxPlayers: 0,
        phase: r.phase,
      });
    }
    return out.slice(0, 30);
  }

  joinRoom(
    roomCode: string,
    rawName: string,
    preferredCharacterId?: string,
    orbitUid?: string,
    avatarUrl?: string
  ): GameResult<{ room: InternalRoom; player: InternalPlayer }> {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room code not found.' };
    if (room.phase !== 'lobby') {
      return { ok: false, code: 'MATCH_IN_PROGRESS', message: 'This gathering is already underway.' };
    }

    const cleanName = sanitizeText(rawName, 24);
    if (cleanName.length < 2) {
      return { ok: false, code: 'INVALID_NAME', message: 'Display name must be at least 2 characters.' };
    }

    // Reconnect/deduplicate if the same authenticated ORBIT user joins the same lobby again
    if (orbitUid) {
      for (const existing of room.players.values()) {
        if (existing.orbitUid === orbitUid) {
          existing.connected = true;
          existing.name = cleanName;
          if (avatarUrl) existing.avatarUrl = avatarUrl;
          if (preferredCharacterId && CHARACTER_BY_ID[preferredCharacterId]) {
            existing.characterId = preferredCharacterId;
          }
          room.emptySince = null;
          return { ok: true, value: { room, player: existing } };
        }
      }
    }

    const takenChars = new Set([...room.players.values()].map((p) => p.characterId));
    const victorTaken = takenChars.has(VICTOR_BLACK_CHARACTER_ID);
    const charId =
      preferredCharacterId &&
      CHARACTER_BY_ID[preferredCharacterId] &&
      !(preferredCharacterId === VICTOR_BLACK_CHARACTER_ID && victorTaken)
        ? preferredCharacterId
        : CHARACTERS.find((c) => !takenChars.has(c.id))?.id ??
          CHARACTERS.find((c) => c.id !== VICTOR_BLACK_CHARACTER_ID)?.id ??
          CHARACTERS[room.players.size % CHARACTERS.length].id;

    const spawn = SPAWN_POINTS[room.players.size % SPAWN_POINTS.length];
    const isHost = room.players.size === 0 || !room.hostId;
    const player: InternalPlayer = {
      id: randomId('p_'),
      orbitUid,
      avatarUrl,
      token: generateSessionToken(),
      name: cleanName,
      characterId: charId,
      isChairman: charId === VICTOR_BLACK_CHARACTER_ID,
      isHost,
      ready: false,
      connected: true,
      status: 'active',
      transform: { x: spawn.x, y: 0, z: spawn.z, yaw: spawn.yaw, anim: 'idle' },
      seatIndex: null,
      startingFaction: null,
      faction: null,
      isRecruitedIndependent: false,
      isDefector: false,
      assignedMissionIds: [],
      missionsCompletedCount: 0,
      knownPlayers: new Map(),
      captureCooldownUntil: 0,
      eliminationCooldownUntil: 0,
      lastMoveAt: 0,
      lastChatAt: 0,
      skippedIntro: false,
    };

    room.players.set(player.id, player);
    if (isHost) room.hostId = player.id;
    room.emptySince = null;
    this.addPublicEvent(room, 'match_start', `${player.name} arrived at the estate.`);
    return { ok: true, value: { room, player } };
  }

  reconnect(roomCode: string, token: string): GameResult<{ room: InternalRoom; player: InternalPlayer }> {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room no longer exists.' };
    for (const p of room.players.values()) {
      if (safeTokenEquals(p.token, token)) {
        p.connected = true;
        if (p.status === 'disconnected') p.status = 'active';
        room.emptySince = null;
        return { ok: true, value: { room, player: p } };
      }
    }
    return { ok: false, code: 'INVALID_SESSION', message: 'Session token expired or invalid.' };
  }

  leaveRoom(room: InternalRoom, playerId: string): void {
    const player = room.players.get(playerId);
    if (!player) return;
    if (room.bicycleRiderId === playerId) {
      this.clearBicycleRider(room);
    }
    this.clearPlayerBathroomOccupancy(room, playerId);
    if (room.phase === 'lobby') {
      room.players.delete(playerId);
      if (room.hostId === playerId) {
        const nextHost = room.players.values().next().value;
        if (nextHost) {
          nextHost.isHost = true;
          room.hostId = nextHost.id;
        } else {
          room.hostId = '';
        }
      }
      if (room.players.size === 0) {
        this.rooms.delete(room.code);
      }
    } else {
      player.connected = false;
      if (player.status === 'active') {
        player.status = 'disconnected';
      }
      const anyConnected = [...room.players.values()].some((pl) => pl.connected);
      if (!anyConnected && !room.emptySince) {
        room.emptySince = Date.now();
      }
    }
  }

  markDisconnected(room: InternalRoom, playerId: string): void {
    const player = room.players.get(playerId);
    if (!player) return;
    if (room.bicycleRiderId === playerId) {
      this.clearBicycleRider(room);
    }
    this.clearPlayerBathroomOccupancy(room, playerId);
    player.connected = false;
    if (room.phase !== 'lobby' && player.status === 'active') {
      player.status = 'disconnected';
    }
    const anyConnected = [...room.players.values()].some((pl) => pl.connected);
    if (!anyConnected && !room.emptySince) {
      room.emptySince = Date.now();
    }
  }

  kickPlayer(room: InternalRoom, callerId: string, targetPlayerId: string): GameResult<{ targetName: string }> {
    if (room.hostId !== callerId) {
      return { ok: false, code: 'NOT_HOST', message: 'Only the host can remove guests.' };
    }
    if (room.phase !== 'lobby') {
      return { ok: false, code: 'WRONG_PHASE', message: 'Guests can only be removed in the lobby.' };
    }
    if (targetPlayerId === callerId) {
      return { ok: false, code: 'INVALID_TARGET', message: 'Host cannot remove themselves.' };
    }
    const target = room.players.get(targetPlayerId);
    if (!target) {
      return { ok: false, code: 'NOT_FOUND', message: 'Guest not found.' };
    }
    room.players.delete(targetPlayerId);
    return { ok: true, value: { targetName: target.name } };
  }

  updateSettings(room: InternalRoom, callerId: string, patch: Partial<RoomSettings>): GameResult {
    if (room.hostId !== callerId) {
      return { ok: false, code: 'NOT_HOST', message: 'Only the host can update gathering settings.' };
    }
    if (room.phase !== 'lobby') {
      return { ok: false, code: 'WRONG_PHASE', message: 'Settings can only be edited in the lobby.' };
    }
    if (typeof patch.matchDurationMin === 'number' && Number.isFinite(patch.matchDurationMin)) {
      room.settings.matchDurationMin = Math.max(8, Math.min(35, Math.round(patch.matchDurationMin)));
    }
    if (typeof patch.meetingDiscussionSec === 'number' && Number.isFinite(patch.meetingDiscussionSec)) {
      room.settings.meetingDiscussionSec = Math.max(20, Math.min(120, Math.round(patch.meetingDiscussionSec)));
    }
    if (typeof patch.meetingVotingSec === 'number' && Number.isFinite(patch.meetingVotingSec)) {
      room.settings.meetingVotingSec = Math.max(15, Math.min(90, Math.round(patch.meetingVotingSec)));
    }
    return { ok: true, value: undefined };
  }

  selectCharacter(room: InternalRoom, playerId: string, characterId: string): GameResult {
    if (room.phase !== 'lobby') return { ok: false, code: 'WRONG_PHASE', message: 'Cannot change character during a match.' };
    if (!CHARACTER_BY_ID[characterId]) return { ok: false, code: 'INVALID_CHARACTER', message: 'Unknown character.' };
    const player = room.players.get(playerId);
    if (!player) return { ok: false, code: 'NOT_FOUND', message: 'Player not found.' };
    if (characterId === VICTOR_BLACK_CHARACTER_ID) {
      const takenByOther = [...room.players.values()].some(
        (other) => other.id !== playerId && other.characterId === VICTOR_BLACK_CHARACTER_ID
      );
      if (takenByOther) {
        return {
          ok: false,
          code: 'CHARACTER_TAKEN',
          message: 'Victor Black (Permanent Chairman) is already assigned to another guest.',
        };
      }
    }
    player.characterId = characterId;
    player.isChairman = characterId === VICTOR_BLACK_CHARACTER_ID;
    return { ok: true, value: undefined };
  }

  setReady(room: InternalRoom, playerId: string, ready: boolean): GameResult {
    if (room.phase !== 'lobby') return { ok: false, code: 'WRONG_PHASE', message: 'Match already started.' };
    const player = room.players.get(playerId);
    if (!player) return { ok: false, code: 'NOT_FOUND', message: 'Player not found.' };
    player.ready = Boolean(ready);
    return { ok: true, value: undefined };
  }

  /**
   * Starts a match immediately with any number of players (no minimum/maximum limits, no ready lock).
   * Victor Black is ALWAYS fixed as Permanent Chairman inside The Circle (never Resistance or Independent).
   */
  startMatch(room: InternalRoom, callerId: string): GameResult {
    if (room.phase !== 'lobby') return { ok: false, code: 'ALREADY_STARTED', message: 'Match already in progress.' };
    if (room.hostId !== callerId) return { ok: false, code: 'NOT_HOST', message: 'Only the host can start the gathering.' };
    if (room.players.size < 1) {
      return { ok: false, code: 'NO_PLAYERS', message: 'At least 1 player is required to enter the estate.' };
    }

    const allPlayers = [...room.players.values()];
    for (const p of allPlayers) {
      p.isChairman = p.characterId === VICTOR_BLACK_CHARACTER_ID;
    }

    const victorPlayer = allPlayers.find((p) => p.isChairman) ?? null;
    const pool = secureShuffle(allPlayers.filter((p) => p !== victorPlayer));
    const total = allPlayers.length;

    let circlePlayers: InternalPlayer[] = [];
    let resistancePlayers: InternalPlayer[] = [];
    let independentPlayers: InternalPlayer[] = [];

    if (total === 1) {
      circlePlayers = victorPlayer ? [victorPlayer] : pool.slice(0, 1);
    } else if (total === 2) {
      if (victorPlayer) {
        circlePlayers = [victorPlayer];
        resistancePlayers = pool.slice(0, 1);
      } else {
        circlePlayers = pool.slice(0, 1);
        resistancePlayers = pool.slice(1, 2);
      }
    } else if (total === 3) {
      if (victorPlayer) {
        circlePlayers = [victorPlayer];
        resistancePlayers = pool.slice(0, 1);
        independentPlayers = pool.slice(1, 2);
      } else {
        circlePlayers = pool.slice(0, 1);
        resistancePlayers = pool.slice(1, 2);
        independentPlayers = pool.slice(2, 3);
      }
    } else {
      const targetResistance =
        total === REQUIRED_PLAYERS ? RESISTANCE_COUNT : Math.max(1, Math.round(total * 0.2));
      const targetIndependent =
        total === REQUIRED_PLAYERS ? INDEPENDENT_COUNT : Math.max(1, Math.round(total * 0.2));
      const targetCircle =
        total === REQUIRED_PLAYERS
          ? CIRCLE_COUNT
          : Math.max(1, total - targetResistance - targetIndependent);
      const extraCircleNeeded = Math.max(0, targetCircle - (victorPlayer ? 1 : 0));
      circlePlayers = victorPlayer
        ? [victorPlayer, ...pool.slice(0, extraCircleNeeded)]
        : pool.slice(0, extraCircleNeeded);
      resistancePlayers = pool.slice(extraCircleNeeded, extraCircleNeeded + targetResistance);
      independentPlayers = pool.slice(extraCircleNeeded + targetResistance);
    }

    room.doors = createInitialDoors();
    room.kitchen = { ...DEFAULT_KITCHEN_STATE };
    room.bathroom = { ...DEFAULT_BATHROOM_STATE };
    room.archiveUnlocked = true;
    room.circleMissions = new Map(
      CIRCLE_MISSIONS.map((def) => [
        def.id,
        { def, status: def.stage === 1 ? 'available' : 'locked', progress: 0 },
      ])
    );
    room.resistanceMissions = new Map(
      RESISTANCE_MISSIONS.map((def) => [
        def.id,
        { def, status: def.stage === 1 ? 'available' : 'locked', progress: 0 },
      ])
    );
    room.resistanceEliminationCharges = 1;
    room.recruitmentOffers = new Map();
    room.activeCapture = null;
    room.meeting = null;
    room.messages = [];
    room.publicEvents = [];
    room.secretTimeline = [];
    room.result = null;
    room.bicycleRiderId = null;
    room.bicycleRiderName = null;
    room.bicycleParkedPose = {
      x: MANSION_BICYCLE_SPAWN.x,
      y: MANSION_BICYCLE_SPAWN.y,
      z: MANSION_BICYCLE_SPAWN.z,
      yaw: MANSION_BICYCLE_SPAWN.yaw,
      distance: 0,
    };
    room.bicycleRideState = null;

    const stageOneCircle = CIRCLE_MISSIONS.filter((m) => m.stage === 1);
    const stageTwoCircle = CIRCLE_MISSIONS.filter((m) => m.stage > 1).map((m) => m.id);

    circlePlayers.forEach((p, idx) => {
      p.startingFaction = 'circle';
      p.faction = 'circle';
      p.isRecruitedIndependent = false;
      p.isDefector = false;
      p.defectionCondition = undefined;
      p.status = 'active';
      p.missionsCompletedCount = 0;
      p.knownPlayers = new Map();
      const primary = stageOneCircle[idx % stageOneCircle.length];
      const secondary = stageOneCircle[(idx + 2) % stageOneCircle.length];
      const sharedSet = new Set([primary.id, secondary.id, ...stageTwoCircle]);
      p.assignedMissionIds = [...sharedSet];
    });

    resistancePlayers.forEach((p) => {
      p.startingFaction = 'resistance';
      p.faction = 'resistance';
      p.isRecruitedIndependent = false;
      p.isDefector = false;
      p.defectionCondition = undefined;
      p.status = 'active';
      p.missionsCompletedCount = 0;
      p.knownPlayers = new Map();
      for (const ally of resistancePlayers) {
        if (ally.id !== p.id) {
          p.knownPlayers.set(ally.id, { faction: 'resistance', reason: 'resistance_partner' });
        }
      }
      for (const ind of independentPlayers) {
        p.knownPlayers.set(ind.id, { faction: 'independent', reason: 'starting_independent' });
      }
      p.assignedMissionIds = RESISTANCE_MISSIONS.map((m) => m.id);
    });

    independentPlayers.forEach((p) => {
      p.startingFaction = 'independent';
      p.faction = 'independent';
      p.isRecruitedIndependent = false;
      p.isDefector = false;
      p.defectionCondition = undefined;
      p.status = 'active';
      p.missionsCompletedCount = 0;
      p.knownPlayers = new Map();
      p.assignedMissionIds = [];
    });

    allPlayers.forEach((p, idx) => {
      const sp = SPAWN_POINTS[idx % SPAWN_POINTS.length];
      p.transform = { x: sp.x, y: 0, z: sp.z, yaw: sp.yaw, anim: 'idle' };
      p.seatIndex = null;
      p.captureCooldownUntil = 0;
      p.eliminationCooldownUntil = 0;
      p.skippedIntro = false;
    });

    const now = Date.now();
    room.phase = 'cinematic_intro';
    room.matchStartedAt = now;
    room.matchEndsAt = now + room.settings.matchDurationMin * 60_000;
    room.introEndsAt = now + 26_000;
    room.roleRevealEndsAt = null;
    room.meetingCooldownUntil = now + 20_000;
    this.addPublicEvent(room, 'match_start', `${total} ${total === 1 ? 'guest' : 'guests'} entered Blackwood Manor. The gathering begins.`);
    this.addSecretEvent(
      room,
      'match_start',
      `Match initialized with ${circlePlayers.length} Circle${victorPlayer ? ' (incl. Victor Black, Permanent Chairman)' : ''}, ${resistancePlayers.length} Resistance, and ${independentPlayers.length} Independents.`
    );
    return { ok: true, value: undefined };
  }

  skipIntro(room: InternalRoom, playerId: string): void {
    const p = room.players.get(playerId);
    if (!p) return;
    p.skippedIntro = true;
    if (room.phase === 'cinematic_intro') {
      const activePlayers = [...room.players.values()].filter((pl) => pl.connected);
      if (activePlayers.length > 0 && activePlayers.every((pl) => pl.skippedIntro)) {
        room.phase = 'role_reveal';
        room.roleRevealEndsAt = Date.now() + 9_000;
      }
    } else if (room.phase === 'role_reveal') {
      room.phase = 'playing';
      room.roleRevealEndsAt = null;
    }
  }

  returnToLobby(room: InternalRoom, callerId: string): GameResult {
    if (room.hostId !== callerId) {
      return { ok: false, code: 'NOT_HOST', message: 'Only the host can return the room to lobby.' };
    }
    room.phase = 'lobby';
    room.result = null;
    room.meeting = null;
    room.activeCapture = null;
    room.matchStartedAt = null;
    room.matchEndsAt = null;
    this.clearBicycleRider(room);
    room.bathroom = { ...DEFAULT_BATHROOM_STATE };
    for (const p of room.players.values()) {
      p.status = p.connected ? 'active' : 'disconnected';
      p.ready = false;
      p.isChairman = p.characterId === VICTOR_BLACK_CHARACTER_ID;
      p.startingFaction = null;
      p.faction = null;
      p.isRecruitedIndependent = false;
      p.isDefector = false;
      p.defectionCondition = undefined;
      p.assignedMissionIds = [];
      p.knownPlayers = new Map();
      p.missionsCompletedCount = 0;
      p.eliminationCooldownUntil = 0;
      p.seatIndex = null;
    }
    return { ok: true, value: undefined };
  }

  updateMove(
    room: InternalRoom,
    playerId: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
    anim: AnimationState
  ): { x: number; y: number; z: number; yaw: number; anim: AnimationState; currentRoom: ReturnType<typeof getRoomAt> } | null {
    const p = room.players.get(playerId);
    if (!p || p.status !== 'active') return null;
    if (room.phase !== 'playing' && room.phase !== 'role_reveal' && room.phase !== 'cinematic_intro') {
      return null;
    }
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(yaw)) return null;

    const now = Date.now();
    const dt = Math.max(0.02, Math.min(0.5, (now - (p.lastMoveAt || now - 50)) / 1000));
    const maxDist = 11.5 * dt + 0.8;
    const dx = x - p.transform.x;
    const dz = z - p.transform.z;
    const dist = Math.hypot(dx, dz);
    let nx = x;
    let nz = z;
    if (dist > maxDist && p.lastMoveAt > 0) {
      const scale = maxDist / dist;
      nx = p.transform.x + dx * scale;
      nz = p.transform.z + dz * scale;
    }

    const resolved = resolveCircleAABBCollision(nx, nz, 0.42, getClosedDoorIds(room), this.getGardenObstacles(room));
    const allowedAnims: AnimationState[] = ['idle', 'walking', 'running', 'turning', 'interacting', 'sitting', 'talking', 'reacting'];
    const safeAnim: AnimationState = allowedAnims.includes(anim) ? anim : 'idle';
    p.transform = {
      x: Number(resolved.x.toFixed(3)),
      y: Math.max(0, Math.min(0.6, Number.isFinite(y) ? y : 0)),
      z: Number(resolved.z.toFixed(3)),
      yaw: Number(yaw.toFixed(3)),
      anim: safeAnim,
    };
    p.lastMoveAt = now;
    return {
      ...p.transform,
      currentRoom: getRoomAt(p.transform.x, p.transform.z),
    };
  }

  private clearBicycleRider(room: InternalRoom): void {
    if (room.bicycleRideState) {
      room.bicycleParkedPose = {
        x: room.bicycleRideState.x,
        y: 0,
        z: room.bicycleRideState.z,
        yaw: room.bicycleRideState.yaw,
        distance: room.bicycleRideState.distance,
      };
    }
    room.bicycleRiderId = null;
    room.bicycleRiderName = null;
    room.bicycleRideState = null;
  }

  mountBicycle(room: InternalRoom, playerId: string): GameResult<BicycleSyncState> {
    if (room.phase !== 'playing' && room.phase !== 'role_reveal') {
      return { ok: false, code: 'WRONG_PHASE', message: 'You can only ride during active exploration.' };
    }
    const p = room.players.get(playerId);
    if (!p || p.status !== 'active') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'You cannot ride the bicycle right now.' };
    }
    if (room.bicycleRiderId && room.bicycleRiderId !== playerId) {
      const currentRider = room.players.get(room.bicycleRiderId);
      if (currentRider && currentRider.status === 'active' && currentRider.connected) {
        return {
          ok: false,
          code: 'BICYCLE_OCCUPIED',
          message: `${room.bicycleRiderName ?? 'Another guest'} is currently riding the bicycle.`,
        };
      }
      this.clearBicycleRider(room);
    }

    const currentBike = this.buildBicycleState(room);
    const distToBike = Math.hypot(p.transform.x - currentBike.x, p.transform.z - currentBike.z);
    if (room.bicycleRiderId !== playerId && distToBike > 4.6) {
      return {
        ok: false,
        code: 'TOO_FAR',
        message: 'Walk closer to the bicycle inside the mansion to ride it.',
      };
    }

    const resolved = resolveCircleAABBCollision(currentBike.x, currentBike.z, 0.48, getClosedDoorIds(room), this.getGardenObstacles(room));
    room.bicycleRiderId = p.id;
    room.bicycleRiderName = p.name;
    room.bicycleRideState = {
      x: Number(resolved.x.toFixed(3)),
      y: 0,
      z: Number(resolved.z.toFixed(3)),
      yaw: currentBike.yaw,
      speedMps: 0,
      steerAngle: 0,
      leanAngle: 0,
      distance: currentBike.distance ?? 0,
    };
    p.transform.anim = 'sitting';
    return { ok: true, value: this.buildBicycleState(room) };
  }

  dismountBicycle(
    room: InternalRoom,
    playerId: string,
    x?: number,
    z?: number,
    yaw?: number
  ): GameResult<BicycleSyncState> {
    const p = room.players.get(playerId);
    if (room.bicycleRiderId !== playerId) {
      return { ok: true, value: this.buildBicycleState(room) };
    }
    const prevBikeX = room.bicycleRideState?.x ?? p?.transform.x ?? room.bicycleParkedPose.x;
    const prevBikeZ = room.bicycleRideState?.z ?? p?.transform.z ?? room.bicycleParkedPose.z;
    const prevBikeYaw = room.bicycleRideState?.yaw ?? room.bicycleParkedPose.yaw;
    this.clearBicycleRider(room);
    if (p && p.status === 'active') {
      const safeX = Number.isFinite(x) ? Number(x) : prevBikeX - Math.cos(prevBikeYaw) * 1.05;
      const safeZ = Number.isFinite(z) ? Number(z) : prevBikeZ + Math.sin(prevBikeYaw) * 1.05;
      const resolved = resolveCircleAABBCollision(safeX, safeZ, 0.42, getClosedDoorIds(room), this.getGardenObstacles(room));
      p.transform = {
        x: Number(resolved.x.toFixed(3)),
        y: 0,
        z: Number(resolved.z.toFixed(3)),
        yaw: Number.isFinite(yaw) ? Number(Number(yaw).toFixed(3)) : prevBikeYaw,
        anim: 'idle',
      };
    }
    return { ok: true, value: this.buildBicycleState(room) };
  }

  updateBicycleControl(
    room: InternalRoom,
    playerId: string,
    data: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      speedMps: number;
      steerAngle: number;
      leanAngle: number;
      distance: number;
    }
  ): BicycleSyncState | null {
    if (room.bicycleRiderId !== playerId) return null;
    if (room.phase !== 'playing' && room.phase !== 'role_reveal') return null;
    const p = room.players.get(playerId);
    if (!p || p.status !== 'active') return null;
    if (
      !Number.isFinite(data.x) ||
      !Number.isFinite(data.z) ||
      !Number.isFinite(data.yaw) ||
      !Number.isFinite(data.speedMps)
    ) {
      return null;
    }

    const resolved = resolveCircleAABBCollision(data.x, data.z, 0.48, getClosedDoorIds(room), this.getGardenObstacles(room));
    const speedMps = Math.max(-6, Math.min(12.5, data.speedMps));
    const steerAngle = Number.isFinite(data.steerAngle)
      ? Math.max(-0.6, Math.min(0.6, data.steerAngle))
      : 0;
    const leanAngle = Number.isFinite(data.leanAngle)
      ? Math.max(-0.5, Math.min(0.5, data.leanAngle))
      : 0;
    const distance = Number.isFinite(data.distance) ? data.distance : 0;

    const cleanX = Number(resolved.x.toFixed(3));
    const cleanZ = Number(resolved.z.toFixed(3));

    room.bicycleRideState = {
      x: cleanX,
      y: 0,
      z: cleanZ,
      yaw: Number(data.yaw.toFixed(4)),
      speedMps: Number(speedMps.toFixed(2)),
      steerAngle: Number(steerAngle.toFixed(3)),
      leanAngle: Number(leanAngle.toFixed(3)),
      distance: Number(distance.toFixed(2)),
    };

    p.transform = {
      x: cleanX,
      y: 0,
      z: cleanZ,
      yaw: Number(data.yaw.toFixed(3)),
      anim: 'sitting',
    };
    p.lastMoveAt = Date.now();
    return this.buildBicycleState(room);
  }

  toggleDoor(room: InternalRoom, playerId: string, doorId: string): GameResult<DoorState> {
    const p = room.players.get(playerId);
    if (!p || p.status !== 'active') return { ok: false, code: 'INVALID_PLAYER', message: 'You cannot interact right now.' };
    const door = room.doors.get(doorId);
    const spec = DOOR_SPECS.find((d) => d.id === doorId);
    if (!door || !spec) return { ok: false, code: 'DOOR_NOT_FOUND', message: 'Door not found.' };
    const dist = Math.hypot(p.transform.x - spec.x, p.transform.z - spec.z);
    if (dist > 5.0) return { ok: false, code: 'TOO_FAR', message: 'Move closer to the door.' };
    if (door.locked) {
      return { ok: false, code: 'LOCKED', message: 'The Basement Archive Vault remains sealed until stage-1 operations advance.' };
    }
    door.isOpen = !door.isOpen;
    return { ok: true, value: { ...door } };
  }

  toggleKitchen(
    room: InternalRoom,
    playerId: string,
    targetId: KitchenTargetId
  ): GameResult<{ kitchen: KitchenState; targetId: KitchenTargetId }> {
    const p = room.players.get(playerId);
    if (!p || p.status !== 'active') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'You cannot interact right now.' };
    }
    const matches = KITCHEN_INTERACTABLES.filter((k) => k.id === targetId);
    if (matches.length === 0) {
      return { ok: false, code: 'KITCHEN_ITEM_NOT_FOUND', message: 'Kitchen appliance not found.' };
    }
    const closeEnough = matches.some(
      (k) => Math.hypot(p.transform.x - k.x, p.transform.z - k.z) <= k.radius + 1.8
    );
    if (!closeEnough) {
      return { ok: false, code: 'TOO_FAR', message: 'Move closer to the kitchen fixture.' };
    }
    switch (targetId) {
      case 'kitchen_lights':
        room.kitchen.lightsOn = !room.kitchen.lightsOn;
        break;
      case 'kitchen_fridge':
        room.kitchen.fridgeOpen = !room.kitchen.fridgeOpen;
        break;
      case 'kitchen_cabinets':
        room.kitchen.cabinetsOpen = !room.kitchen.cabinetsOpen;
        break;
      case 'kitchen_tap':
        room.kitchen.tapOn = !room.kitchen.tapOn;
        break;
      case 'kitchen_stove':
        room.kitchen.stoveOn = !room.kitchen.stoveOn;
        break;
      case 'kitchen_microwave':
        room.kitchen.microwaveOn = !room.kitchen.microwaveOn;
        break;
      case 'kitchen_kettle':
        room.kitchen.kettleOn = !room.kitchen.kettleOn;
        break;
      case 'kitchen_toaster':
        room.kitchen.toasterOn = !room.kitchen.toasterOn;
        break;
      case 'kitchen_dishwasher':
        room.kitchen.dishwasherOn = !room.kitchen.dishwasherOn;
        break;
      case 'kitchen_purifier':
        room.kitchen.purifierOn = !room.kitchen.purifierOn;
        break;
    }
    return { ok: true, value: { kitchen: { ...room.kitchen }, targetId } };
  }

  private clearPlayerBathroomOccupancy(room: InternalRoom, playerId: string): void {
    if (room.bathroom.tubOccupantId === playerId) room.bathroom.tubOccupantId = null;
    if (room.bathroom.showerOccupantId === playerId) room.bathroom.showerOccupantId = null;
  }

  toggleBathroom(
    room: InternalRoom,
    playerId: string,
    targetId: BathroomTargetId
  ): GameResult<{ bathroom: BathroomState; targetId: BathroomTargetId }> {
    const p = room.players.get(playerId);
    if (!p || p.status !== 'active') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'You cannot interact right now.' };
    }
    const matches = BATHROOM_INTERACTABLES.filter((b) => b.id === targetId);
    if (matches.length === 0) {
      return { ok: false, code: 'BATHROOM_ITEM_NOT_FOUND', message: 'Bathroom fixture not found.' };
    }
    const alreadyOccupying =
      (targetId === 'bathroom_tub' || targetId === 'bathroom_tub_water')
        ? room.bathroom.tubOccupantId === playerId
        : (targetId === 'bathroom_shower' || targetId === 'bathroom_shower_water')
          ? room.bathroom.showerOccupantId === playerId
          : false;
    const closeEnough =
      alreadyOccupying ||
      matches.some((b) => Math.hypot(p.transform.x - b.x, p.transform.z - b.z) <= b.radius + 1.8);
    if (!closeEnough) {
      return { ok: false, code: 'TOO_FAR', message: 'Move closer to the bathroom fixture.' };
    }

    switch (targetId) {
      case 'bathroom_lights':
        room.bathroom.lightsOn = !room.bathroom.lightsOn;
        break;
      case 'bathroom_tub_water':
        room.bathroom.tubWaterOn = !room.bathroom.tubWaterOn;
        break;
      case 'bathroom_shower_water':
        room.bathroom.showerWaterOn = !room.bathroom.showerWaterOn;
        break;
      case 'bathroom_sink':
        room.bathroom.sinkTapOn = !room.bathroom.sinkTapOn;
        break;
      case 'bathroom_toilet':
        room.bathroom.toiletFlushedAt = Date.now();
        break;
      case 'bathroom_tub':
        if (room.bathroom.tubOccupantId === playerId) {
          room.bathroom.tubOccupantId = null;
        } else if (room.bathroom.tubOccupantId) {
          return { ok: false, code: 'OCCUPIED', message: 'The bathtub is currently occupied.' };
        } else {
          this.clearPlayerBathroomOccupancy(room, playerId);
          room.bathroom.tubOccupantId = playerId;
          room.bathroom.tubWaterOn = true;
        }
        break;
      case 'bathroom_shower':
        if (room.bathroom.showerOccupantId === playerId) {
          room.bathroom.showerOccupantId = null;
        } else if (room.bathroom.showerOccupantId) {
          return { ok: false, code: 'OCCUPIED', message: 'The shower is currently occupied.' };
        } else {
          this.clearPlayerBathroomOccupancy(room, playerId);
          room.bathroom.showerOccupantId = playerId;
          room.bathroom.showerWaterOn = true;
        }
        break;
    }

    return { ok: true, value: { bathroom: { ...room.bathroom }, targetId } };
  }

  // ==================== GARDEN MAKEOVER MULTIPLAYER ENGINE ====================

  private getGardenObstacles(room: InternalRoom): CircleObstacle[] {
    const out: CircleObstacle[] = [];
    for (const it of room.garden.items) {
      const spec = GARDEN_CATALOG_BY_ID[it.catalogId];
      if (spec && spec.collisionRadius > 0) {
        out.push({ x: it.x, z: it.z, radius: spec.collisionRadius * (it.scale || 1) });
      }
    }
    return out;
  }

  cloneGardenState(garden: GardenState): GardenState {
    return {
      lighting: garden.lighting,
      layoutPresetId: garden.layoutPresetId,
      activeLayoutName: garden.activeLayoutName,
      items: garden.items.map((it) => ({ ...it })),
      jobs: garden.jobs.map((j) => ({ ...j })),
      points: garden.points,
      badges: [...garden.badges],
      savedDesigns: garden.savedDesigns.map((d) => ({
        ...d,
        items: d.items.map((it) => ({ ...it })),
      })),
    };
  }

  private pushGardenUndo(room: InternalRoom): void {
    room.gardenUndoStack.push(room.garden.items.map((it) => ({ ...it })));
    if (room.gardenUndoStack.length > 40) {
      room.gardenUndoStack.shift();
    }
    room.gardenRedoStack = [];
  }

  placeGardenItem(
    room: InternalRoom,
    playerId: string,
    payload: { id?: string; catalogId: string; x: number; z: number; rotY: number; scale?: number }
  ): GameResult<{ garden: GardenState; actorName: string; completedJobs: string[]; canUndo: boolean; canRedo: boolean }> {
    const p = room.players.get(playerId);
    if (!p || p.status === 'eliminated') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Eliminated guests cannot modify the garden.' };
    }
    if (room.garden.items.length >= 220) {
      return { ok: false, code: 'GARDEN_FULL', message: 'Maximum garden decoration limit reached (220 items).' };
    }
    const spec = GARDEN_CATALOG_BY_ID[payload.catalogId];
    if (!spec) {
      return { ok: false, code: 'INVALID_ITEM', message: 'Unknown garden object.' };
    }
    const x = Number(payload.x);
    const z = Number(payload.z);
    const check = isValidGardenPlacement(x, z, payload.catalogId);
    if (!check.valid) {
      return { ok: false, code: 'INVALID_PLACEMENT', message: check.reason || 'Cannot place object there.' };
    }
    const rotY = Number.isFinite(payload.rotY) ? Number(payload.rotY) : 0;
    const scale =
      typeof payload.scale === 'number' && Number.isFinite(payload.scale)
        ? Math.max(0.5, Math.min(1.8, payload.scale))
        : spec.defaultScale || 1;

    this.pushGardenUndo(room);
    const item: GardenPlacedItem = {
      id: randomId('grd_'),
      catalogId: spec.id,
      category: spec.category,
      x: Number(x.toFixed(2)),
      z: Number(z.toFixed(2)),
      rotY: Number(rotY.toFixed(3)),
      scale: Number(scale.toFixed(2)),
      placedBy: p.name,
      updatedAt: Date.now(),
    };
    room.garden.items.push(item);

    const completedJobs: string[] = [];
    for (const jp of room.garden.jobs) {
      if (jp.status === 'completed') continue;
      const def = GARDEN_JOB_DEFS.find((d) => d.id === jp.jobId);
      if (!def) continue;
      if (def.categories.length === 0 || def.categories.includes(spec.category)) {
        if (jp.status === 'available') {
          jp.status = 'active';
          jp.acceptedBy = p.name;
        }
        jp.currentCount = Math.min(def.targetCount, jp.currentCount + 1);
        if (jp.currentCount >= def.targetCount) {
          jp.status = 'completed';
          jp.completedAt = Date.now();
          completedJobs.push(def.title);
        }
      }
    }

    return {
      ok: true,
      value: {
        garden: this.cloneGardenState(room.garden),
        actorName: p.name,
        completedJobs,
        canUndo: room.gardenUndoStack.length > 0,
        canRedo: room.gardenRedoStack.length > 0,
      },
    };
  }

  updateGardenItem(
    room: InternalRoom,
    playerId: string,
    payload: { id: string; x?: number; z?: number; rotY?: number; scale?: number }
  ): GameResult<{ garden: GardenState; actorName: string; canUndo: boolean; canRedo: boolean }> {
    const p = room.players.get(playerId);
    if (!p || p.status === 'eliminated') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Cannot edit garden right now.' };
    }
    const existing = room.garden.items.find((it) => it.id === payload.id);
    if (!existing) {
      return { ok: false, code: 'NOT_FOUND', message: 'Garden item no longer exists.' };
    }
    if (payload.x !== undefined && payload.z !== undefined) {
      const check = isValidGardenPlacement(Number(payload.x), Number(payload.z), existing.catalogId);
      if (!check.valid) {
        return { ok: false, code: 'INVALID_PLACEMENT', message: check.reason || 'Invalid garden spot.' };
      }
    }
    const nextX = payload.x !== undefined ? Number(Number(payload.x).toFixed(2)) : existing.x;
    const nextZ = payload.z !== undefined ? Number(Number(payload.z).toFixed(2)) : existing.z;
    const nextRotY = typeof payload.rotY === 'number' && Number.isFinite(payload.rotY)
      ? Number(payload.rotY.toFixed(3))
      : existing.rotY;
    const nextScale = typeof payload.scale === 'number' && Number.isFinite(payload.scale)
      ? Number(Math.max(0.5, Math.min(1.8, payload.scale)).toFixed(2))
      : existing.scale;

    const changed = nextX !== existing.x || nextZ !== existing.z || nextRotY !== existing.rotY || nextScale !== existing.scale;
    if (changed) {
      this.pushGardenUndo(room);
      existing.x = nextX;
      existing.z = nextZ;
      existing.rotY = nextRotY;
      existing.scale = nextScale;
      existing.updatedAt = Date.now();
    }
    return {
      ok: true,
      value: {
        garden: this.cloneGardenState(room.garden),
        actorName: p.name,
        canUndo: room.gardenUndoStack.length > 0,
        canRedo: room.gardenRedoStack.length > 0,
      },
    };
  }

  removeGardenItem(
    room: InternalRoom,
    playerId: string,
    itemId: string
  ): GameResult<{ garden: GardenState; actorName: string; canUndo: boolean; canRedo: boolean }> {
    const p = room.players.get(playerId);
    if (!p || p.status === 'eliminated') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Cannot remove items right now.' };
    }
    const idx = room.garden.items.findIndex((it) => it.id === itemId);
    if (idx === -1) {
      return { ok: false, code: 'NOT_FOUND', message: 'Garden item already removed.' };
    }
    this.pushGardenUndo(room);
    room.garden.items.splice(idx, 1);
    return {
      ok: true,
      value: {
        garden: this.cloneGardenState(room.garden),
        actorName: p.name,
        canUndo: room.gardenUndoStack.length > 0,
        canRedo: room.gardenRedoStack.length > 0,
      },
    };
  }

  undoGarden(
    room: InternalRoom,
    playerId: string
  ): GameResult<{ garden: GardenState; actorName: string; canUndo: boolean; canRedo: boolean }> {
    const p = room.players.get(playerId);
    if (!p || p.status === 'eliminated') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Cannot undo garden changes right now.' };
    }
    const prev = room.gardenUndoStack.pop();
    if (!prev) {
      return {
        ok: true,
        value: {
          garden: this.cloneGardenState(room.garden),
          actorName: p.name,
          canUndo: false,
          canRedo: room.gardenRedoStack.length > 0,
        },
      };
    }
    room.gardenRedoStack.push(room.garden.items.map((it) => ({ ...it })));
    room.garden.items = prev.map((it) => ({ ...it }));
    return {
      ok: true,
      value: {
        garden: this.cloneGardenState(room.garden),
        actorName: p.name,
        canUndo: room.gardenUndoStack.length > 0,
        canRedo: room.gardenRedoStack.length > 0,
      },
    };
  }

  redoGarden(
    room: InternalRoom,
    playerId: string
  ): GameResult<{ garden: GardenState; actorName: string; canUndo: boolean; canRedo: boolean }> {
    const p = room.players.get(playerId);
    if (!p || p.status === 'eliminated') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Cannot redo garden changes right now.' };
    }
    const next = room.gardenRedoStack.pop();
    if (!next) {
      return {
        ok: true,
        value: {
          garden: this.cloneGardenState(room.garden),
          actorName: p.name,
          canUndo: room.gardenUndoStack.length > 0,
          canRedo: false,
        },
      };
    }
    room.gardenUndoStack.push(room.garden.items.map((it) => ({ ...it })));
    room.garden.items = next.map((it) => ({ ...it }));
    return {
      ok: true,
      value: {
        garden: this.cloneGardenState(room.garden),
        actorName: p.name,
        canUndo: room.gardenUndoStack.length > 0,
        canRedo: room.gardenRedoStack.length > 0,
      },
    };
  }

  clearGarden(
    room: InternalRoom,
    playerId: string
  ): GameResult<{ garden: GardenState; actorName: string; canUndo: boolean; canRedo: boolean }> {
    const p = room.players.get(playerId);
    if (!p || p.status === 'eliminated') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Cannot clear garden right now.' };
    }
    if (room.garden.items.length > 0) {
      this.pushGardenUndo(room);
      room.garden.items = [];
    }
    room.garden.layoutPresetId = 'blank_lawn';
    room.garden.activeLayoutName = 'Empty Garden Canvas';
    return {
      ok: true,
      value: {
        garden: this.cloneGardenState(room.garden),
        actorName: p.name,
        canUndo: room.gardenUndoStack.length > 0,
        canRedo: room.gardenRedoStack.length > 0,
      },
    };
  }

  setGardenLighting(
    room: InternalRoom,
    playerId: string,
    lighting: GardenTimeOfDay
  ): GameResult<{ garden: GardenState; actorName: string }> {
    const p = room.players.get(playerId);
    if (!p || p.status === 'eliminated') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Cannot adjust lighting right now.' };
    }
    const safe: GardenTimeOfDay = lighting === 'day' || lighting === 'night' ? lighting : 'dusk';
    room.garden.lighting = safe;
    return { ok: true, value: { garden: this.cloneGardenState(room.garden), actorName: p.name } };
  }

  applyGardenLayout(
    room: InternalRoom,
    playerId: string,
    presetId: GardenLayoutPresetId
  ): GameResult<{ garden: GardenState; actorName: string; canUndo: boolean; canRedo: boolean }> {
    const p = room.players.get(playerId);
    if (!p || p.status === 'eliminated') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Cannot change garden layout right now.' };
    }
    const safePreset: GardenLayoutPresetId =
      presetId === 'botanical_park' || presetId === 'moonlight_courtyard' || presetId === 'blank_lawn'
        ? presetId
        : 'blank_lawn';
    const preset = getPresetGardenItems(safePreset);
    if (room.garden.items.length > 0) {
      this.pushGardenUndo(room);
    }
    room.garden.layoutPresetId = safePreset;
    room.garden.activeLayoutName = preset.name;
    room.garden.lighting = preset.lighting;
    room.garden.items = preset.items;
    this.addPublicEvent(room, 'match_start', `${p.name} reset the garden to "${preset.name}".`);
    return {
      ok: true,
      value: {
        garden: this.cloneGardenState(room.garden),
        actorName: p.name,
        canUndo: room.gardenUndoStack.length > 0,
        canRedo: room.gardenRedoStack.length > 0,
      },
    };
  }

  saveGardenDesign(
    room: InternalRoom,
    playerId: string,
    rawName: string
  ): GameResult<{ garden: GardenState; savedDesign: GardenSavedDesign; actorName: string }> {
    const p = room.players.get(playerId);
    if (!p || p.status === 'eliminated') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Cannot save garden design right now.' };
    }
    const name = sanitizeText(rawName, 32) || `Garden ${room.garden.savedDesigns.length + 1}`;
    const savedDesign: GardenSavedDesign = {
      id: randomId('gsav_'),
      name,
      savedBy: p.name,
      savedAt: Date.now(),
      lighting: room.garden.lighting,
      items: room.garden.items.map((it) => ({ ...it })),
    };
    room.garden.activeLayoutName = name;
    room.garden.savedDesigns = [savedDesign, ...room.garden.savedDesigns].slice(0, 14);
    return { ok: true, value: { garden: this.cloneGardenState(room.garden), savedDesign, actorName: p.name } };
  }

  loadGardenDesign(
    room: InternalRoom,
    playerId: string,
    designId: string
  ): GameResult<{ garden: GardenState; designName: string; actorName: string; canUndo: boolean; canRedo: boolean }> {
    const p = room.players.get(playerId);
    if (!p || p.status === 'eliminated') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Cannot load garden design right now.' };
    }
    const found = room.garden.savedDesigns.find((d) => d.id === designId);
    if (!found) {
      return { ok: false, code: 'NOT_FOUND', message: 'Saved garden design not found.' };
    }
    this.pushGardenUndo(room);
    room.garden.lighting = found.lighting;
    room.garden.activeLayoutName = found.name;
    room.garden.items = found.items.map((it) => ({ ...it }));
    return {
      ok: true,
      value: {
        garden: this.cloneGardenState(room.garden),
        designName: found.name,
        actorName: p.name,
        canUndo: room.gardenUndoStack.length > 0,
        canRedo: room.gardenRedoStack.length > 0,
      },
    };
  }

  acceptGardenJob(
    room: InternalRoom,
    playerId: string,
    jobId: string
  ): GameResult<{ garden: GardenState; actorName: string }> {
    const p = room.players.get(playerId);
    if (!p || p.status === 'eliminated') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Cannot accept job right now.' };
    }
    const jp = room.garden.jobs.find((j) => j.jobId === jobId);
    if (!jp) return { ok: false, code: 'NOT_FOUND', message: 'Garden job not found.' };
    if (jp.status === 'available') {
      jp.status = 'active';
      jp.acceptedBy = p.name;
    }
    return { ok: true, value: { garden: this.cloneGardenState(room.garden), actorName: p.name } };
  }

  claimGardenJob(
    room: InternalRoom,
    playerId: string,
    jobId: string
  ): GameResult<{ garden: GardenState; actorName: string; jobTitle: string; rewardPoints: number; badgeTitle: string }> {
    const p = room.players.get(playerId);
    if (!p || p.status === 'eliminated') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Cannot claim reward right now.' };
    }
    const jp = room.garden.jobs.find((j) => j.jobId === jobId);
    const def = GARDEN_JOB_DEFS.find((d) => d.id === jobId);
    if (!jp || !def) return { ok: false, code: 'NOT_FOUND', message: 'Garden job not found.' };
    if (jp.status !== 'completed' || jp.claimed) {
      return { ok: false, code: 'NOT_READY', message: 'Complete the garden job tasks before claiming.' };
    }
    jp.claimed = true;
    room.garden.points += def.rewardPoints;
    if (!room.garden.badges.includes(def.badgeTitle)) {
      room.garden.badges.push(def.badgeTitle);
    }
    this.addPublicEvent(room, 'mission', `${p.name} completed garden makeover job "${def.title}" (+${def.rewardPoints} pts).`);
    return {
      ok: true,
      value: {
        garden: this.cloneGardenState(room.garden),
        actorName: p.name,
        jobTitle: def.title,
        rewardPoints: def.rewardPoints,
        badgeTitle: def.badgeTitle,
      },
    };
  }

  completeMission(room: InternalRoom, playerId: string, missionId: string): GameResult<{ mission: PlayerMissionState; archiveJustUnlocked: boolean }> {
    if (room.phase !== 'playing') return { ok: false, code: 'WRONG_PHASE', message: 'Missions can only be completed during active exploration.' };
    const p = room.players.get(playerId);
    if (!p || p.status !== 'active') return { ok: false, code: 'INVALID_PLAYER', message: 'Player cannot perform actions.' };
    if (p.faction === 'independent' || !p.faction) {
      return { ok: false, code: 'NO_MISSIONS', message: 'Independents have no assigned missions.' };
    }

    const pool = p.faction === 'circle' ? room.circleMissions : room.resistanceMissions;
    const runtime = pool.get(missionId);
    if (!runtime) return { ok: false, code: 'MISSION_NOT_FOUND', message: 'Mission not authorized for your faction.' };
    if (p.faction === 'circle' && !p.assignedMissionIds.includes(missionId)) {
      return { ok: false, code: 'NOT_ASSIGNED', message: 'This responsibility is not assigned to you.' };
    }
    if (runtime.status === 'locked') {
      return { ok: false, code: 'MISSION_LOCKED', message: 'Complete earlier stage objectives first.' };
    }
    if (runtime.status === 'completed') {
      return { ok: false, code: 'ALREADY_DONE', message: 'Objective already completed.' };
    }
    if (runtime.def.type === 'recruit') {
      return { ok: false, code: 'USE_RECRUITMENT', message: 'Extend a private recruitment offer to an Independent to progress this objective.' };
    }

    const obj = INTERACTABLES.find((i) => i.id === runtime.def.interactableId);
    if (obj) {
      const dist = Math.hypot(p.transform.x - obj.x, p.transform.z - obj.z);
      if (dist > obj.radius + 2.4) {
        return { ok: false, code: 'TOO_FAR', message: `Move closer to ${obj.label}.` };
      }
    }

    runtime.status = 'completed';
    runtime.progress = 100;
    runtime.completedById = p.id;
    runtime.completedByName = p.name;
    p.missionsCompletedCount += 1;
    this.addSecretEvent(room, 'mission', `${p.name} (${p.faction}) completed "${runtime.def.title}".`);

    if (runtime.def.id === 'r_disrupt_ops') {
      const cOps = room.circleMissions.get('c_maintain_control');
      if (cOps && cOps.status !== 'completed') {
        cOps.status = 'disrupted';
        cOps.progress = Math.max(0, cOps.progress - 50);
      }
    }

    let archiveJustUnlocked = false;
    const circleStage1Done = [...room.circleMissions.values()].filter((m) => m.def.stage === 1 && m.status === 'completed').length;
    const resStage1Done = [...room.resistanceMissions.values()].filter((m) => m.def.stage === 1 && m.status === 'completed').length;

    if (circleStage1Done >= 2) {
      const cFinal = room.circleMissions.get('c_secure_council');
      if (cFinal && cFinal.status === 'locked') cFinal.status = 'available';
    }
    if (resStage1Done >= 2) {
      const rStage2 = room.resistanceMissions.get('r_prepare_exposure');
      if (rStage2 && rStage2.status === 'locked') rStage2.status = 'available';
    }
    if (room.resistanceMissions.get('r_prepare_exposure')?.status === 'completed') {
      const rStage3 = room.resistanceMissions.get('r_final_operation');
      if (rStage3 && rStage3.status === 'locked') rStage3.status = 'available';
    }

    if (!room.archiveUnlocked && (circleStage1Done >= 2 || resStage1Done >= 2)) {
      room.archiveUnlocked = true;
      const vaultDoor = room.doors.get('door_archive_vault');
      if (vaultDoor) vaultDoor.locked = false;
      archiveJustUnlocked = true;
      this.addPublicEvent(room, 'mission', 'The Restricted Basement Archive seal has unlocked.');
    }

    this.checkVictory(room);

    return {
      ok: true,
      value: {
        mission: this.toMissionView(runtime),
        archiveJustUnlocked,
      },
    };
  }

  sendChat(
    room: InternalRoom,
    senderId: string,
    channel: ChatChannel,
    rawText: string,
    recipientId?: string,
    topic?: NegotiationTopic
  ): GameResult<{ message: ChatMessage; recipientIds: string[] }> {
    const sender = room.players.get(senderId);
    if (!sender) return { ok: false, code: 'NOT_FOUND', message: 'Player not found.' };
    if (sender.status === 'eliminated') {
      return { ok: false, code: 'ELIMINATED', message: 'Eliminated guests cannot send messages.' };
    }
    const now = Date.now();
    if (now - sender.lastChatAt < 350) {
      return { ok: false, code: 'RATE_LIMIT', message: 'Please slow down between messages.' };
    }
    const text = sanitizeText(rawText, 360);
    if (!text) return { ok: false, code: 'EMPTY_MESSAGE', message: 'Message cannot be empty.' };
    sender.lastChatAt = now;

    const msg: ChatMessage = {
      id: randomId('m_'),
      channel,
      senderId: sender.id,
      senderName: sender.name,
      text,
      timestamp: now,
      ...(topic ? { topic } : {}),
    };

    let recipientIds: string[] = [];
    if (channel === 'public' || channel === 'meeting') {
      recipientIds = [...room.players.keys()];
    } else if (channel === 'resistance') {
      if (sender.faction !== 'resistance') {
        return { ok: false, code: 'UNAUTHORIZED_CHANNEL', message: 'Access denied to Resistance communications.' };
      }
      recipientIds = [...room.players.values()]
        .filter((p) => p.faction === 'resistance')
        .map((p) => p.id);
    } else if (channel === 'private') {
      if (!recipientId || !room.players.has(recipientId) || recipientId === senderId) {
        return { ok: false, code: 'INVALID_RECIPIENT', message: 'Select a valid player for private negotiation.' };
      }
      msg.recipientId = recipientId;
      recipientIds = [senderId, recipientId];
    } else {
      return { ok: false, code: 'INVALID_CHANNEL', message: 'Invalid channel.' };
    }

    room.messages.push(msg);
    if (room.messages.length > 300) room.messages.shift();
    return { ok: true, value: { message: msg, recipientIds } };
  }

  inviteRecruitment(
    room: InternalRoom,
    fromPlayerId: string,
    targetPlayerId: string,
    rawMessage: string
  ): GameResult<RecruitmentOffer> {
    if (room.phase !== 'playing') return { ok: false, code: 'WRONG_PHASE', message: 'Recruitments happen during active exploration.' };
    const sender = room.players.get(fromPlayerId);
    const target = room.players.get(targetPlayerId);
    if (!sender || !target) return { ok: false, code: 'NOT_FOUND', message: 'Player not found.' };
    if (sender.status !== 'active' || target.status !== 'active') {
      return { ok: false, code: 'INVALID_STATUS', message: 'Both players must be active.' };
    }
    if (isVictorBlackPlayer(sender) || sender.faction !== 'resistance') {
      return { ok: false, code: 'UNAUTHORIZED', message: 'Only Resistance members can extend recruitment offers.' };
    }
    if (isVictorBlackPlayer(target)) {
      return {
        ok: false,
        code: 'CHAIRMAN_PROTECTED',
        message: 'Victor Black is Permanent Chairman and can never become Resistance or Independent.',
      };
    }
    if (target.faction !== 'independent') {
      return { ok: false, code: 'NOT_INDEPENDENT', message: 'Only unrecruited Independents may be recruited.' };
    }
    for (const o of room.recruitmentOffers.values()) {
      if (o.toPlayerId === targetPlayerId && o.status === 'pending') {
        return { ok: false, code: 'ALREADY_PENDING', message: 'A recruitment invitation is already awaiting response.' };
      }
    }

    const offer: RecruitmentOffer = {
      id: randomId('rec_'),
      fromPlayerId: sender.id,
      fromPlayerName: sender.name,
      toPlayerId: target.id,
      toPlayerName: target.name,
      message: sanitizeText(rawMessage || 'Join us to expose The Circle before it is too late.', 240),
      status: 'pending',
      createdAt: Date.now(),
    };
    room.recruitmentOffers.set(offer.id, offer);
    this.addSecretEvent(room, 'recruitment', `${sender.name} quietly invited ${target.name} to join the Resistance.`);
    return { ok: true, value: offer };
  }

  respondRecruitment(
    room: InternalRoom,
    playerId: string,
    offerId: string,
    accept: boolean
  ): GameResult<{ offer: RecruitmentOffer; joinedResistance: boolean }> {
    const offer = room.recruitmentOffers.get(offerId);
    if (!offer || offer.toPlayerId !== playerId || offer.status !== 'pending') {
      return { ok: false, code: 'INVALID_OFFER', message: 'Recruitment offer not found or expired.' };
    }
    const target = room.players.get(playerId);
    if (!target || target.status !== 'active' || target.faction !== 'independent' || isVictorBlackPlayer(target)) {
      return { ok: false, code: 'INVALID_PLAYER', message: 'You are no longer eligible for this offer.' };
    }

    if (accept) {
      offer.status = 'accepted';
      target.faction = 'resistance';
      target.isRecruitedIndependent = true;
      target.eliminationCooldownUntil = 0;
      target.assignedMissionIds = RESISTANCE_MISSIONS.map((m) => m.id);
      for (const p of room.players.values()) {
        if (p.faction === 'resistance') {
          if (p.id !== target.id) {
            p.knownPlayers.set(target.id, { faction: 'resistance', reason: 'recruited' });
            target.knownPlayers.set(p.id, { faction: 'resistance', reason: 'recruited' });
          }
        }
        if (p.startingFaction === 'independent' && p.faction === 'independent') {
          target.knownPlayers.set(p.id, { faction: 'independent', reason: 'starting_independent' });
        }
      }
      const rRecruit = room.resistanceMissions.get('r_establish_connections');
      if (rRecruit && rRecruit.status !== 'completed') {
        rRecruit.status = 'completed';
        rRecruit.progress = 100;
        rRecruit.completedById = offer.fromPlayerId;
        rRecruit.completedByName = offer.fromPlayerName;
      }
      this.addSecretEvent(
        room,
        'recruitment',
        `${target.name} accepted recruitment as a Recruited Independent and gained special elimination power.`
      );
      return { ok: true, value: { offer, joinedResistance: true } };
    } else {
      offer.status = 'refused';
      this.addSecretEvent(room, 'recruitment', `${target.name} privately refused Resistance recruitment.`);
      return { ok: true, value: { offer, joinedResistance: false } };
    }
  }

  /**
   * Authoritative elimination power for Resistance & Recruited Independents:
   * - Resistance can eliminate ordinary members AND other Resistance members.
   * - Recruited Independents gain elimination power and can eliminate ordinary members AND Resistance members.
   * - Victor Black (Permanent Chairman) is PERMANENTLY protected and can NEVER be eliminated by Resistance or Independents.
   */
  eliminatePlayer(
    room: InternalRoom,
    callerId: string,
    targetPlayerId: string
  ): GameResult<{ targetId: string; targetName: string; reason: string }> {
    if (room.phase !== 'playing') {
      return { ok: false, code: 'WRONG_PHASE', message: 'Eliminations can only occur during active exploration.' };
    }
    const caller = room.players.get(callerId);
    const target = room.players.get(targetPlayerId);
    if (!caller || !target || caller.id === target.id) {
      return { ok: false, code: 'INVALID_TARGET', message: 'Select another active guest to eliminate.' };
    }
    if (caller.status !== 'active' || target.status !== 'active') {
      return { ok: false, code: 'INVALID_STATUS', message: 'Both players must be active.' };
    }
    if (isVictorBlackPlayer(caller) || caller.faction !== 'resistance') {
      return {
        ok: false,
        code: 'UNAUTHORIZED',
        message: 'Only Resistance operatives and Recruited Independents hold elimination power.',
      };
    }
    if (isVictorBlackPlayer(target)) {
      return {
        ok: false,
        code: 'CHAIRMAN_PROTECTED',
        message:
          'Victor Black is the Permanent Chairman of the Canada Organisation and Chairman of Circles — he cannot be eliminated by Resistance or Independents.',
      };
    }

    const now = Date.now();
    if (caller.eliminationCooldownUntil > now) {
      const wait = Math.ceil((caller.eliminationCooldownUntil - now) / 1000);
      return { ok: false, code: 'COOLDOWN', message: `Elimination power recharging (${wait}s).` };
    }
    caller.eliminationCooldownUntil = now + ELIMINATION_COOLDOWN_MS;

    if (room.bicycleRiderId === target.id) {
      this.clearBicycleRider(room);
    }
    this.clearPlayerBathroomOccupancy(room, target.id);
    const callerRoleLabel = caller.isRecruitedIndependent ? 'Recruited Independent' : 'Resistance';
    const targetFactionLabel =
      target.faction === 'resistance'
        ? target.isRecruitedIndependent
          ? 'Recruited Independent'
          : 'Resistance'
        : target.faction === 'independent'
          ? 'Independent'
          : 'Circle';

    target.status = 'eliminated';
    target.transform.anim = 'eliminated';
    this.addPublicEvent(room, 'elimination', `${target.name} was eliminated inside Blackwood Manor.`);
    this.addSecretEvent(
      room,
      'elimination',
      `${caller.name} (${callerRoleLabel}) eliminated ${target.name} (${targetFactionLabel}).`
    );
    this.checkVictory(room);

    return {
      ok: true,
      value: {
        targetId: target.id,
        targetName: target.name,
        reason: 'Eliminated inside Blackwood Manor',
      },
    };
  }

  eliminateRefusingIndependent(
    room: InternalRoom,
    callerId: string,
    targetPlayerId: string
  ): GameResult<{ targetName: string }> {
    if (room.phase !== 'playing') return { ok: false, code: 'WRONG_PHASE', message: 'Cannot act outside active play.' };
    const caller = room.players.get(callerId);
    const target = room.players.get(targetPlayerId);
    if (!caller || !target) return { ok: false, code: 'NOT_FOUND', message: 'Player not found.' };
    if (isVictorBlackPlayer(caller) || caller.faction !== 'resistance' || caller.status !== 'active') {
      return { ok: false, code: 'UNAUTHORIZED', message: 'Unauthorized action.' };
    }
    if (isVictorBlackPlayer(target)) {
      return {
        ok: false,
        code: 'CHAIRMAN_PROTECTED',
        message: 'Victor Black is permanently protected from Resistance and Independent elimination.',
      };
    }
    if (room.resistanceEliminationCharges <= 0) {
      return { ok: false, code: 'NO_CHARGES', message: 'No confidential removal charges remain.' };
    }
    const refused = [...room.recruitmentOffers.values()].some(
      (o) => o.toPlayerId === targetPlayerId && o.status === 'refused'
    );
    if (!refused || target.faction !== 'independent' || target.status !== 'active') {
      return { ok: false, code: 'INVALID_TARGET', message: 'Only an active Independent who refused recruitment may be targeted.' };
    }
    room.resistanceEliminationCharges -= 1;
    if (room.bicycleRiderId === targetPlayerId) {
      this.clearBicycleRider(room);
    }
    this.clearPlayerBathroomOccupancy(room, targetPlayerId);
    target.status = 'eliminated';
    target.transform.anim = 'eliminated';
    this.addPublicEvent(room, 'elimination', `${target.name} was quietly escorted from the Blackwood estate.`);
    this.addSecretEvent(room, 'elimination', `Resistance spent elimination charge on refusing Independent ${target.name}.`);
    this.checkVictory(room);
    return { ok: true, value: { targetName: target.name } };
  }

  initiateCapture(
    room: InternalRoom,
    callerId: string,
    targetPlayerId: string
  ): GameResult<{ triggered: boolean; event?: InternalCaptureEvent }> {
    if (room.phase !== 'playing') return { ok: false, code: 'WRONG_PHASE', message: 'Capture events occur during exploration.' };
    const caller = room.players.get(callerId);
    const target = room.players.get(targetPlayerId);
    if (!caller || !target || caller.id === target.id) {
      return { ok: false, code: 'INVALID_TARGET', message: 'Select another active guest.' };
    }
    if (caller.status !== 'active' || target.status !== 'active') {
      return { ok: false, code: 'INVALID_STATUS', message: 'Target must be active.' };
    }
    if (caller.faction !== 'circle') {
      return { ok: false, code: 'UNAUTHORIZED', message: 'Only Circle members can issue a detention order.' };
    }
    const now = Date.now();
    if (caller.captureCooldownUntil > now) {
      const wait = Math.ceil((caller.captureCooldownUntil - now) / 1000);
      return { ok: false, code: 'COOLDOWN', message: `Detention authority recharging (${wait}s).` };
    }
    caller.captureCooldownUntil = now + 90_000;

    if (target.faction !== 'resistance') {
      return { ok: true, value: { triggered: false } };
    }

    if (room.bicycleRiderId === target.id) {
      this.clearBicycleRider(room);
    }
    this.clearPlayerBathroomOccupancy(room, target.id);
    target.status = 'captured';
    const otherRes = [...room.players.values()].find(
      (p) => p.id !== target.id && p.faction === 'resistance' && p.status === 'active'
    );
    const capture: InternalCaptureEvent = {
      id: randomId('cap_'),
      capturedPlayerId: target.id,
      capturedPlayerName: target.name,
      stage: 'awaiting_captive',
      offeredDefection: false,
      revealedPartnerId: otherRes?.id,
      revealedPartnerName: otherRes?.name,
      circleVotes: {},
      expiresAt: now + 45_000,
    };
    room.activeCapture = capture;
    room.phase = 'capture_event';
    this.addPublicEvent(room, 'capture', `${target.name} has been detained for an urgent Circle inquiry.`);
    this.addSecretEvent(room, 'capture', `${caller.name} captured Resistance member ${target.name}.`);
    return { ok: true, value: { triggered: true, event: capture } };
  }

  respondCapture(
    room: InternalRoom,
    playerId: string,
    eventId: string,
    choice: 'loyal' | 'defect'
  ): GameResult<InternalCaptureEvent> {
    const cap = room.activeCapture;
    if (!cap || cap.id !== eventId || cap.stage !== 'awaiting_captive') {
      return { ok: false, code: 'INVALID_EVENT', message: 'No active capture choice awaiting your response.' };
    }
    if (cap.capturedPlayerId !== playerId) {
      return { ok: false, code: 'UNAUTHORIZED', message: 'Only the detained guest may make this decision.' };
    }
    cap.offeredDefection = choice === 'defect';
    cap.stage = 'awaiting_circle';
    cap.expiresAt = Date.now() + 45_000;

    if (cap.offeredDefection && cap.revealedPartnerId) {
      for (const p of room.players.values()) {
        if (p.faction === 'circle' && p.status === 'active') {
          p.knownPlayers.set(cap.revealedPartnerId, {
            faction: 'resistance',
            reason: 'defector_intel',
          });
        }
      }
      this.addSecretEvent(
        room,
        'defection',
        `${cap.capturedPlayerName} offered to defect and privately exposed ${cap.revealedPartnerName ?? 'their partner'} to The Circle.`
      );
    } else {
      this.addSecretEvent(room, 'capture', `${cap.capturedPlayerName} refused to betray the Resistance.`);
    }
    return { ok: true, value: cap };
  }

  voteCaptureDecision(
    room: InternalRoom,
    voterId: string,
    eventId: string,
    decision: 'accept' | 'conditional' | 'reject'
  ): GameResult<{ resolved: boolean; outcome?: 'accept' | 'conditional' | 'reject' }> {
    const cap = room.activeCapture;
    if (!cap || cap.id !== eventId || cap.stage !== 'awaiting_circle') {
      return { ok: false, code: 'INVALID_EVENT', message: 'Capture decision is not open for Circle voting.' };
    }
    const voter = room.players.get(voterId);
    if (!voter || voter.faction !== 'circle' || voter.status !== 'active') {
      return { ok: false, code: 'UNAUTHORIZED', message: 'Only active Circle members may decide the detainee’s fate.' };
    }
    cap.circleVotes[voterId] = decision;
    const eligibleCircle = [...room.players.values()].filter((p) => p.faction === 'circle' && p.status === 'active');
    if (Object.keys(cap.circleVotes).length >= eligibleCircle.length) {
      return { ok: true, value: { resolved: true, outcome: this.finalizeCapture(room) } };
    }
    return { ok: true, value: { resolved: false } };
  }

  finalizeCapture(room: InternalRoom): 'accept' | 'conditional' | 'reject' {
    const cap = room.activeCapture;
    if (!cap) return 'reject';
    const captive = room.players.get(cap.capturedPlayerId);
    const counts = { accept: 0, conditional: 0, reject: 0 };
    for (const v of Object.values(cap.circleVotes)) counts[v] += 1;

    let outcome: 'accept' | 'conditional' | 'reject' = 'reject';
    if (cap.offeredDefection) {
      if (counts.accept >= counts.conditional && counts.accept >= counts.reject && counts.accept > 0) {
        outcome = 'accept';
      } else if (counts.conditional >= counts.reject && counts.conditional > 0) {
        outcome = 'conditional';
      } else {
        outcome = 'reject';
      }
    } else {
      outcome = 'reject';
    }

    if (captive) {
      if (cap.offeredDefection && (outcome === 'accept' || outcome === 'conditional')) {
        captive.faction = 'circle';
        captive.isDefector = true;
        captive.defectionCondition = outcome === 'accept' ? 'accepted' : 'conditional';
        captive.status = 'active';
        captive.assignedMissionIds = ['c_secure_council'];
        this.addPublicEvent(room, 'defection', `${captive.name} was released back into the gathering after the inquiry.`);
        this.addSecretEvent(room, 'defection', `The Circle chose "${outcome}" on ${captive.name}'s defection offer.`);
      } else {
        captive.status = 'eliminated';
        captive.transform.anim = 'eliminated';
        captive.defectionCondition = 'rejected';
        this.addPublicEvent(room, 'elimination', `${captive.name} was escorted out of the Blackwood mansion.`);
        this.addSecretEvent(room, 'elimination', `${captive.name} was removed following the Circle inquiry.`);
      }
    }

    cap.stage = 'resolved';
    room.activeCapture = null;
    if (room.phase === 'capture_event') {
      room.phase = 'playing';
    }
    this.checkVictory(room);
    return outcome;
  }

  callMeeting(room: InternalRoom, callerId: string, rawReason: string): GameResult<InternalMeeting> {
    if (room.phase !== 'playing') {
      return { ok: false, code: 'WRONG_PHASE', message: 'A meeting cannot be called right now.' };
    }
    const caller = room.players.get(callerId);
    if (!caller || caller.status !== 'active') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Only active guests may call a meeting.' };
    }
    const now = Date.now();
    if (now < room.meetingCooldownUntil) {
      const wait = Math.ceil((room.meetingCooldownUntil - now) / 1000);
      return { ok: false, code: 'COOLDOWN', message: `Next council meeting available in ${wait}s.` };
    }

    const eligible = [...room.players.values()].filter((p) => p.status === 'active').map((p) => p.id);
    const meeting: InternalMeeting = {
      id: randomId('mtg_'),
      initiatorId: caller.id,
      initiatorName: caller.name,
      reason: sanitizeText(rawReason || 'Suspicious conduct reported inside the mansion.', 160),
      startedAt: now,
      discussionEndsAt: now + room.settings.meetingDiscussionSec * 1000,
      votingEndsAt: now + (room.settings.meetingDiscussionSec + room.settings.meetingVotingSec) * 1000,
      stage: 'discussion',
      eligibleVoterIds: eligible,
      votes: {},
      accusations: [],
    };
    if (room.bicycleRiderId) {
      this.clearBicycleRider(room);
    }
    room.bathroom.tubOccupantId = null;
    room.bathroom.showerOccupantId = null;
    room.meeting = meeting;
    room.phase = 'meeting';
    room.meetingCooldownUntil = now + 95_000;
    this.addPublicEvent(room, 'meeting', `${caller.name} convened a Council Meeting: "${meeting.reason}"`);
    return { ok: true, value: meeting };
  }

  addAccusation(
    room: InternalRoom,
    fromId: string,
    targetId: string,
    rawNote: string
  ): GameResult {
    const m = room.meeting;
    if (!m || room.phase !== 'meeting' || m.stage === 'result') {
      return { ok: false, code: 'NO_MEETING', message: 'No active meeting.' };
    }
    const from = room.players.get(fromId);
    const target = room.players.get(targetId);
    if (!from || !target || from.status !== 'active' || target.status !== 'active') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Invalid accusation target.' };
    }
    m.accusations.push({
      fromId: from.id,
      fromName: from.name,
      targetId: target.id,
      targetName: target.name,
      note: sanitizeText(rawNote || 'Raised suspicion before the council.', 140),
    });
    return { ok: true, value: undefined };
  }

  castVote(room: InternalRoom, voterId: string, targetPlayerId: string | 'skip'): GameResult<{ allVoted: boolean }> {
    const m = room.meeting;
    if (!m || room.phase !== 'meeting') {
      return { ok: false, code: 'NO_MEETING', message: 'No active meeting.' };
    }
    if (m.stage !== 'voting') {
      return { ok: false, code: 'NOT_VOTING_STAGE', message: 'Voting has not opened yet.' };
    }
    const voter = room.players.get(voterId);
    if (!voter || voter.status !== 'active' || !m.eligibleVoterIds.includes(voterId)) {
      return { ok: false, code: 'INELIGIBLE_VOTER', message: 'You are not eligible to vote.' };
    }
    if (m.votes[voterId]) {
      return { ok: false, code: 'DUPLICATE_VOTE', message: 'You have already cast your vote.' };
    }
    if (targetPlayerId !== 'skip') {
      const target = room.players.get(targetPlayerId);
      if (!target || target.status !== 'active') {
        return { ok: false, code: 'INVALID_TARGET', message: 'That guest cannot be voted on.' };
      }
    }
    m.votes[voterId] = targetPlayerId;
    const allVoted = Object.keys(m.votes).length >= m.eligibleVoterIds.length;
    if (allVoted) {
      this.finalizeMeetingVotes(room);
    }
    return { ok: true, value: { allVoted } };
  }

  finalizeMeetingVotes(room: InternalRoom): MeetingState['result'] | undefined {
    const m = room.meeting;
    if (!m || m.stage === 'result') return m?.result;

    const tallyMap = new Map<string, number>();
    for (const choice of Object.values(m.votes)) {
      tallyMap.set(choice, (tallyMap.get(choice) ?? 0) + 1);
    }

    const tallies = [...tallyMap.entries()]
      .map(([targetId, count]) => ({
        targetId: targetId === 'skip' ? null : targetId,
        targetName: targetId === 'skip' ? 'Abstain / Skip' : room.players.get(targetId)?.name ?? 'Unknown',
        count,
      }))
      .sort((a, b) => b.count - a.count);

    const eligibleCount = m.eligibleVoterIds.length;
    const majorityNeeded = Math.floor(eligibleCount / 2) + 1;

    let eliminatedId: string | null = null;
    let eliminatedName: string | null = null;
    let isTie = false;

    if (tallies.length >= 2 && tallies[0].count === tallies[1].count) {
      isTie = true;
    } else if (tallies.length >= 1 && tallies[0].targetId !== null && tallies[0].count >= Math.max(2, majorityNeeded - 1)) {
      if (tallies[0].count >= majorityNeeded || (tallies.length === 1 && tallies[0].count > 0)) {
        eliminatedId = tallies[0].targetId;
      }
    }

    if (eliminatedId) {
      const victim = room.players.get(eliminatedId);
      if (victim) {
        victim.status = 'eliminated';
        victim.transform.anim = 'eliminated';
        eliminatedName = victim.name;
        this.addPublicEvent(room, 'elimination', `By council vote, ${victim.name} was escorted out of the mansion. Their loyalty remains unknown.`);
        this.addSecretEvent(room, 'elimination', `${victim.name} (${victim.faction}) eliminated by council vote.`);
      }
    } else {
      this.addPublicEvent(
        room,
        'meeting',
        isTie ? 'The council vote ended in a tie. No guest was removed.' : 'No majority was reached. No guest was removed.'
      );
    }

    m.stage = 'result';
    m.result = {
      eliminatedPlayerId: eliminatedId,
      eliminatedPlayerName: eliminatedName,
      isTie,
      tallies,
    };
    m.resultShownUntil = Date.now() + 6500;
    return m.result;
  }

  confessFaction(room: InternalRoom, playerId: string, recipientId?: string): GameResult {
    const p = room.players.get(playerId);
    if (!p || !p.faction || p.status !== 'active') {
      return { ok: false, code: 'INVALID_PLAYER', message: 'Cannot confess right now.' };
    }
    if (recipientId) {
      const r = room.players.get(recipientId);
      if (!r) return { ok: false, code: 'NOT_FOUND', message: 'Recipient not found.' };
      r.knownPlayers.set(p.id, { faction: p.faction, reason: 'confession' });
    } else {
      for (const other of room.players.values()) {
        if (other.id !== p.id) {
          other.knownPlayers.set(p.id, { faction: p.faction, reason: 'confession' });
        }
      }
      this.addPublicEvent(
        room,
        'match_start',
        `${p.name} openly disclosed their affiliation as ${p.faction.toUpperCase()}.`
      );
    }
    return { ok: true, value: undefined };
  }

  toggleSeat(room: InternalRoom, playerId: string, seatIndex: number | null): GameResult {
    const p = room.players.get(playerId);
    if (!p || p.status !== 'active') return { ok: false, code: 'INVALID_PLAYER', message: 'Cannot sit.' };
    if (seatIndex === null) {
      p.seatIndex = null;
      return { ok: true, value: undefined };
    }
    if (seatIndex < 0 || seatIndex >= 10) return { ok: false, code: 'INVALID_SEAT', message: 'Invalid seat.' };
    for (const other of room.players.values()) {
      if (other.id !== playerId && other.seatIndex === seatIndex) {
        return { ok: false, code: 'SEAT_TAKEN', message: 'Seat is occupied.' };
      }
    }
    p.seatIndex = seatIndex;
    return { ok: true, value: undefined };
  }

  tick(room: InternalRoom): { stateChanged: boolean; eliminated?: { playerId: string; playerName: string; reason: string }; expired?: boolean } {
    const now = Date.now();
    if (room.emptySince) {
      const ttl = room.phase === 'lobby' ? EMPTY_LOBBY_TTL_MS : EMPTY_MATCH_TTL_MS;
      if (now - room.emptySince > ttl) {
        this.rooms.delete(room.code);
        return { stateChanged: false, expired: true };
      }
    }

    let stateChanged = false;
    let eliminated: { playerId: string; playerName: string; reason: string } | undefined;

    if (room.phase === 'cinematic_intro' && room.introEndsAt && now >= room.introEndsAt) {
      room.phase = 'role_reveal';
      room.roleRevealEndsAt = now + 9000;
      stateChanged = true;
    } else if (room.phase === 'role_reveal' && room.roleRevealEndsAt && now >= room.roleRevealEndsAt) {
      room.phase = 'playing';
      room.roleRevealEndsAt = null;
      stateChanged = true;
    }

    if (room.phase === 'meeting' && room.meeting) {
      if (room.meeting.stage === 'discussion' && now >= room.meeting.discussionEndsAt) {
        room.meeting.stage = 'voting';
        stateChanged = true;
      } else if (room.meeting.stage === 'voting' && now >= room.meeting.votingEndsAt) {
        const res = this.finalizeMeetingVotes(room);
        if (res?.eliminatedPlayerId && res.eliminatedPlayerName) {
          eliminated = {
            playerId: res.eliminatedPlayerId,
            playerName: res.eliminatedPlayerName,
            reason: 'Removed by Council Vote',
          };
        }
        stateChanged = true;
      } else if (room.meeting.stage === 'result' && room.meeting.resultShownUntil && now >= room.meeting.resultShownUntil) {
        room.meeting = null;
        room.phase = 'playing';
        this.checkVictory(room);
        stateChanged = true;
      }
    }

    if (room.phase === 'capture_event' && room.activeCapture && now >= room.activeCapture.expiresAt) {
      if (room.activeCapture.stage === 'awaiting_captive') {
        room.activeCapture.offeredDefection = false;
        room.activeCapture.stage = 'awaiting_circle';
        room.activeCapture.expiresAt = now + 20_000;
        stateChanged = true;
      } else if (room.activeCapture.stage === 'awaiting_circle') {
        const capName = room.activeCapture.capturedPlayerName;
        const capId = room.activeCapture.capturedPlayerId;
        const outcome = this.finalizeCapture(room);
        if (outcome === 'reject') {
          eliminated = { playerId: capId, playerName: capName, reason: 'Removed after Circle Inquiry' };
        }
        stateChanged = true;
      }
    }

    if (
      (room.phase === 'playing' || room.phase === 'meeting') &&
      room.matchEndsAt &&
      now >= room.matchEndsAt
    ) {
      const cProg = this.getFactionProgress(room, 'circle');
      const rProg = this.getFactionProgress(room, 'resistance');
      if (rProg > cProg && rProg >= 75) {
        this.endMatch(room, 'resistance', 'Time expired as the Resistance exposure breached Circle defenses.');
      } else {
        this.endMatch(room, 'circle', 'The gathering ended before the Resistance could expose The Circle.');
      }
      stateChanged = true;
    }

    return { stateChanged, eliminated };
  }

  checkVictory(room: InternalRoom): boolean {
    if (room.phase === 'ended' || room.phase === 'lobby') return false;
    const all = [...room.players.values()];
    if (all.length < 2) return false;

    const activeResistance = all.filter((p) => p.faction === 'resistance' && p.status === 'active');

    const rFinal = room.resistanceMissions.get('r_final_operation');
    if (rFinal && rFinal.status === 'completed') {
      this.endMatch(room, 'resistance', 'The Resistance transmitted the complete dossier and exposed The Circle.');
      return true;
    }

    if (activeResistance.length === 0) {
      this.endMatch(room, 'circle', 'All Resistance operatives inside the mansion have been neutralized.');
      return true;
    }

    const cFinal = room.circleMissions.get('c_secure_council');
    const cAllCount = [...room.circleMissions.values()].filter((m) => m.status === 'completed').length;
    if (cFinal && cFinal.status === 'completed' && cAllCount >= 5) {
      this.endMatch(room, 'circle', 'The Circle secured its archives, finances, and council control.');
      return true;
    }

    return false;
  }

  endMatch(room: InternalRoom, winningFaction: 'circle' | 'resistance' | 'draw', winReason: string): void {
    room.phase = 'ended';
    this.clearBicycleRider(room);
    room.bathroom.tubOccupantId = null;
    room.bathroom.showerOccupantId = null;
    const independentWinners: string[] = [];
    const players: RevealedPlayerResult[] = [...room.players.values()].map((p) => {
      const survived = p.status === 'active';
      const finalFaction = p.faction ?? 'independent';
      let won = false;
      let personalOutcome = 'Eliminated';

      if (finalFaction === 'independent') {
        if (survived) {
          won = true;
          independentWinners.push(p.name);
          personalOutcome = 'Individual Victory — Survived unaligned';
        } else {
          personalOutcome = 'Eliminated before gathering ended';
        }
      } else if (finalFaction === 'circle') {
        won = winningFaction === 'circle';
        personalOutcome = p.isChairman
          ? won
            ? 'Permanent Chairman Victory — Canada Organisation & Circles preserved'
            : 'Permanent Chairman Defeat — Organisation exposed'
          : p.isDefector
            ? won
              ? `Defector Victory (${p.defectionCondition ?? 'accepted'} by The Circle)`
              : `Defector Defeat (${p.defectionCondition ?? 'accepted'} by The Circle)`
            : won
              ? 'Circle Victory — Organisation preserved'
              : 'Circle Defeat — Organisation exposed';
      } else {
        won = winningFaction === 'resistance';
        const recruited = p.isRecruitedIndependent || p.startingFaction === 'independent';
        personalOutcome = won
          ? recruited
            ? 'Recruited Independent Victory — Circle exposed'
            : 'Resistance Victory — Circle exposed'
          : recruited
            ? 'Recruited Independent Defeat — Operation stopped'
            : 'Resistance Defeat — Operation stopped';
      }

      return {
        id: p.id,
        name: p.name,
        characterId: p.characterId,
        startingFaction: p.startingFaction ?? 'independent',
        finalFaction,
        isDefector: p.isDefector,
        defectionCondition: p.defectionCondition,
        status: p.status,
        won,
        personalOutcome,
        missionsCompleted: p.missionsCompletedCount,
        isChairman: p.isChairman,
        isRecruitedIndependent: p.isRecruitedIndependent,
      };
    });

    this.addPublicEvent(room, 'match_end', winReason);
    room.result = {
      winningFaction,
      winReason,
      independentWinners,
      players,
      timeline: [...room.publicEvents, ...room.secretTimeline].sort((a, b) => a.timestamp - b.timestamp),
      endedAt: Date.now(),
    };
  }

  getFactionProgress(room: InternalRoom, faction: 'circle' | 'resistance'): number {
    const map = faction === 'circle' ? room.circleMissions : room.resistanceMissions;
    const total = map.size;
    if (total === 0) return 0;
    const done = [...map.values()].filter((m) => m.status === 'completed').length;
    return Math.round((done / total) * 100);
  }

  private toMissionView(m: InternalMissionRuntime): PlayerMissionState {
    return {
      ...m.def,
      status: m.status,
      progress: m.progress,
      completedBy: m.completedByName,
    };
  }

  buildBicycleState(room: InternalRoom): BicycleSyncState {
    const now = Date.now();
    if (room.bicycleRiderId && room.bicycleRideState) {
      const s = room.bicycleRideState;
      return {
        mode: 'ridden',
        riderId: room.bicycleRiderId,
        riderName: room.bicycleRiderName,
        loopProgress: 0,
        speedMps: s.speedMps,
        x: s.x,
        y: 0,
        z: s.z,
        yaw: s.yaw,
        steerAngle: s.steerAngle,
        leanAngle: s.leanAngle,
        distance: s.distance,
        serverTimeMs: now,
      };
    }
    const p = room.bicycleParkedPose;
    return {
      mode: 'parked',
      riderId: null,
      riderName: null,
      loopProgress: 0,
      speedMps: 0,
      x: p.x,
      y: 0,
      z: p.z,
      yaw: p.yaw,
      steerAngle: 0,
      leanAngle: 0,
      distance: p.distance,
      serverTimeMs: now,
    };
  }

  buildRoomPublicState(room: InternalRoom): RoomPublicState {
    const players: PublicPlayerState[] = [...room.players.values()].map((p) => ({
      id: p.id,
      orbitUid: p.orbitUid,
      avatarUrl: p.avatarUrl,
      name: p.name,
      characterId: p.characterId,
      isHost: p.isHost,
      ready: p.ready,
      connected: p.connected,
      status: p.status,
      currentRoom: getRoomAt(p.transform.x, p.transform.z),
      transform: { ...p.transform },
      seatIndex: p.seatIndex,
      isChairman: isVictorBlackPlayer(p),
    }));

    const meeting: MeetingState | null = room.meeting
      ? {
          id: room.meeting.id,
          initiatorId: room.meeting.initiatorId,
          initiatorName: room.meeting.initiatorName,
          reason: room.meeting.reason,
          startedAt: room.meeting.startedAt,
          discussionEndsAt: room.meeting.discussionEndsAt,
          votingEndsAt: room.meeting.votingEndsAt,
          stage: room.meeting.stage,
          eligibleVoterIds: [...room.meeting.eligibleVoterIds],
          votedPlayerIds: Object.keys(room.meeting.votes),
          accusations: [...room.meeting.accusations],
          result: room.meeting.result,
        }
      : null;

    const activeCapture: CaptureEventPublicView | null = room.activeCapture
      ? {
          id: room.activeCapture.id,
          capturedPlayerId: room.activeCapture.capturedPlayerId,
          capturedPlayerName: room.activeCapture.capturedPlayerName,
          expiresAt: room.activeCapture.expiresAt,
          stage: room.activeCapture.stage,
        }
      : null;

    const matchTimerRemainingSec = room.matchEndsAt
      ? Math.max(0, Math.ceil((room.matchEndsAt - Date.now()) / 1000))
      : room.settings.matchDurationMin * 60;

    return {
      code: room.code,
      name: room.name,
      visibility: room.visibility,
      hostId: room.hostId,
      phase: room.phase,
      requiredPlayers: REQUIRED_PLAYERS,
      players,
      doors: [...room.doors.values()].map((d) => ({ ...d })),
      archiveUnlocked: room.archiveUnlocked,
      matchTimerRemainingSec,
      meeting,
      activeCapture,
      result: room.result,
      publicEvents: room.publicEvents.slice(-24),
      settings: { ...room.settings },
      bicycle: this.buildBicycleState(room),
      kitchen: { ...room.kitchen },
      bathroom: { ...room.bathroom },
      garden: this.cloneGardenState(room.garden),
    };
  }

  buildPrivateKnowledge(room: InternalRoom, player: InternalPlayer): PrivateKnowledgeState | null {
    if (!player.faction || room.phase === 'lobby') return null;

    const missions: PlayerMissionState[] = [];
    if (player.faction === 'circle') {
      for (const m of room.circleMissions.values()) {
        if (player.assignedMissionIds.includes(m.def.id)) {
          missions.push(this.toMissionView(m));
        }
      }
    } else if (player.faction === 'resistance') {
      for (const m of room.resistanceMissions.values()) {
        missions.push(this.toMissionView(m));
      }
    }

    const incomingRecruitment =
      player.faction === 'independent'
        ? [...room.recruitmentOffers.values()].find(
            (o) => o.toPlayerId === player.id && o.status === 'pending'
          )
        : undefined;

    const sentRecruitments =
      player.faction === 'resistance'
        ? [...room.recruitmentOffers.values()].filter(
            (o) =>
              o.fromPlayerId === player.id ||
              room.players.get(o.fromPlayerId)?.faction === 'resistance'
          )
        : [];

    const capturePrompt =
      room.activeCapture && room.activeCapture.capturedPlayerId === player.id && room.activeCapture.stage === 'awaiting_captive'
        ? {
            id: room.activeCapture.id,
            capturedPlayerId: room.activeCapture.capturedPlayerId,
            capturedPlayerName: room.activeCapture.capturedPlayerName,
            expiresAt: room.activeCapture.expiresAt,
            stage: room.activeCapture.stage,
          }
        : undefined;

    const circleCaptureDecision =
      room.activeCapture &&
      room.activeCapture.stage === 'awaiting_circle' &&
      player.faction === 'circle'
        ? {
            eventId: room.activeCapture.id,
            capturedPlayerId: room.activeCapture.capturedPlayerId,
            capturedPlayerName: room.activeCapture.capturedPlayerName,
            offeredDefection: room.activeCapture.offeredDefection,
            revealedPartnerId: room.activeCapture.offeredDefection ? room.activeCapture.revealedPartnerId : undefined,
            revealedPartnerName: room.activeCapture.offeredDefection ? room.activeCapture.revealedPartnerName : undefined,
            votes: { ...room.activeCapture.circleVotes },
            expiresAt: room.activeCapture.expiresAt,
          }
        : undefined;

    return {
      faction: player.faction,
      startingFaction: player.startingFaction ?? player.faction,
      isDefector: player.isDefector,
      defectionCondition: player.defectionCondition,
      knownPlayers: [...player.knownPlayers.entries()].map(([playerId, info]) => ({
        playerId,
        faction: info.faction,
        reason: info.reason,
      })),
      missions,
      resistanceEliminationCharges: player.faction === 'resistance' ? room.resistanceEliminationCharges : 0,
      incomingRecruitment,
      sentRecruitments,
      capturePrompt,
      circleCaptureDecision,
      factionProgress:
        player.faction === 'independent' ? 0 : this.getFactionProgress(room, player.faction),
      isChairman: isVictorBlackPlayer(player),
      isRecruitedIndependent: player.isRecruitedIndependent,
      canEliminate:
        room.phase === 'playing' &&
        player.status === 'active' &&
        player.faction === 'resistance' &&
        !isVictorBlackPlayer(player),
      eliminationCooldownEndsAt: player.eliminationCooldownUntil,
    };
  }

  getAuthorizedMessages(room: InternalRoom, player: InternalPlayer): ChatMessage[] {
    return room.messages.filter((m) => {
      if (m.channel === 'public' || m.channel === 'meeting') return true;
      if (m.channel === 'resistance') return player.faction === 'resistance';
      if (m.channel === 'private') return m.senderId === player.id || m.recipientId === player.id;
      return false;
    });
  }

  buildSnapshot(room: InternalRoom, player: InternalPlayer): FullClientSnapshot {
    return {
      selfId: player.id,
      room: this.buildRoomPublicState(room),
      privateState: this.buildPrivateKnowledge(room, player),
      messages: this.getAuthorizedMessages(room, player),
    };
  }

  private addPublicEvent(room: InternalRoom, type: MatchEventLogItem['type'], text: string): void {
    room.publicEvents.push({ id: randomId('ev_'), timestamp: Date.now(), type, text });
    if (room.publicEvents.length > 60) room.publicEvents.shift();
  }

  private addSecretEvent(room: InternalRoom, type: MatchEventLogItem['type'], text: string): void {
    room.secretTimeline.push({ id: randomId('sev_'), timestamp: Date.now(), type, text });
    if (room.secretTimeline.length > 100) room.secretTimeline.shift();
  }
}
