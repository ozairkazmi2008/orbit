import crypto from 'crypto';
import {
  createInitialDoorsState,
  DEFAULT_ROOM_SETTINGS,
  EMERGENCY_BUTTON_POS,
  filterInGameText,
  getZoneLabelAtPosition,
  MAP_HEIGHT,
  MAP_WIDTH,
  ORBIT_STATION_MAP,
  PLAYER_RADIUS,
  PLAYER_SPAWN_X,
  PLAYER_SPAWN_Y,
  resolveCircleMovement,
  SABOTAGE_NODES,
  STATION_TASKS,
  SUIT_COLORS,
  VENT_NETWORK,
  type ActiveSabotageState,
  type ClientGameState,
  type DetectiveClue,
  type GameChatMessage,
  type GamePhase,
  type GamePlayerPublic,
  type GameRole,
  type MatchResults,
  type MeetingBanner,
  type PlayerBodyMarker,
  type PublicRoomSummary,
  type RoomSettings,
  type RoomVisibility,
  type RoundVoteSummary,
  type SabotageType,
  type TaskId,
} from '../shared/imposterverse.ts';
import type { DoorRuntimeState } from '../src/map/types.ts';

export interface VerifiedPlayerIdentity {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl: string;
}

interface InternalPlayer {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  suitColorId: string;
  ready: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  joinedAt: number;
  alive: boolean;
  ejectedByVote: boolean;
  role: GameRole | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  inVentId: string | null;
  lastMoveAt: number;
  lastActiveAt: number;
  assignedTasks: Array<{ taskId: TaskId; completed: boolean }>;
  tasksCompletedCount: number;
  meetingsLeft: number;
  killCooldownEndsAt: number;
  sabotageCooldownEndsAt: number;
  detectiveUsedThisRound: boolean;
  detectiveClues: DetectiveClue[];
  doctorUsedThisRound: boolean;
  doctorProtectedUid: string | null;
  doctorLastProtectedUid: string | null;
  doctorPrivateNotices: string[];
  eliminationsCount: number;
  savesCount: number;
  investigationsCount: number;
  chatTimestamps: number[];
}

interface InternalRoom {
  roomId: string;
  code: string;
  roomName: string;
  visibility: RoomVisibility;
  hostUid: string;
  phase: GamePhase;
  round: number;
  createdAt: number;
  emptySince: number | null;
  matchStartedAt: number | null;
  phaseEndsAt: number | null;
  votingUnlockedAt: number | null;
  emergencyCooldownEndsAt: number;
  settings: RoomSettings;
  players: Map<string, InternalPlayer>;
  kickedUids: Set<string>;
  doors: Record<string, DoorRuntimeState>;
  bodies: PlayerBodyMarker[];
  activeSabotage: ActiveSabotageState | null;
  meetingBanner: MeetingBanner | null;
  votes: Map<string, string>; // voterUid -> targetUid | 'skip'
  revoteCandidates: string[] | null;
  lastVoteSummary: RoundVoteSummary | null;
  votingHistory: RoundVoteSummary[];
  chatMessages: GameChatMessage[];
  spectatorMessages: GameChatMessage[];
  results: MatchResults | null;
}

export type JoinErrorCode =
  | 'INVALID_CODE'
  | 'ROOM_FULL'
  | 'GAME_ALREADY_STARTED'
  | 'ROOM_EXPIRED'
  | 'ALREADY_IN_ROOM'
  | 'KICKED'
  | 'UNAUTHORIZED';

export class GameActionError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export interface OutboundEmitter {
  sendToUser: (uid: string, event: string, payload: unknown) => void;
  sendToRoom: (
    room: InternalRoom,
    eventBuilder: (viewerUid: string) => { event: string; payload: unknown }
  ) => void;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROLE_REVEAL_MS = 5000;
const VOTE_RESULT_MS = 5000;
const REVOTE_SECONDS = 20;
const LOBBY_DISCONNECT_GRACE_MS = 45_000;
const EMPTY_LOBBY_TTL_MS = 120_000;
const EMPTY_MATCH_TTL_MS = 300_000;
const EXPIRED_TOMBSTONE_TTL_MS = 15 * 60_000;

const CAFETERIA_SPAWNS = ORBIT_STATION_MAP.spawns.filter((s) => s.roomId === 'cafeteria');

function shuffleSecure<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

function getSpawnPosition(
  index: number,
  doors: Record<string, DoorRuntimeState>
): { x: number; y: number } {
  const pool = CAFETERIA_SPAWNS.length > 0 ? CAFETERIA_SPAWNS : ORBIT_STATION_MAP.spawns;
  const slot = pool[index % pool.length];
  const ring = Math.floor(index / pool.length);
  const target = {
    x: slot.position.x + ring * 18,
    y: slot.position.y + ring * 18,
  };
  return resolveCircleMovement(slot.position, target, PLAYER_RADIUS, ORBIT_STATION_MAP, doors);
}

export class ImposterverseEngine {
  private rooms = new Map<string, InternalRoom>();
  private codeToRoomId = new Map<string, string>();
  private expiredCodes = new Map<string, number>(); // code -> expiredAt
  private expiredRoomIds = new Map<string, number>();
  private userRoomMap = new Map<string, string>(); // uid -> roomId
  private emitter: OutboundEmitter;
  private tickHandle: ReturnType<typeof setInterval> | null = null;

  constructor(emitter: OutboundEmitter) {
    this.emitter = emitter;
    this.tickHandle = setInterval(() => this.tick(), 1000);
  }

  destroy(): void {
    if (this.tickHandle) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 40; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
      }
      if (!this.codeToRoomId.has(code)) {
        return code;
      }
    }
    return `ORB${crypto.randomInt(100, 999)}`;
  }

  private pickUnusedSuitColor(room: InternalRoom): string {
    const used = new Set(Array.from(room.players.values()).map((p) => p.suitColorId));
    for (const color of SUIT_COLORS) {
      if (!used.has(color.id)) return color.id;
    }
    return SUIT_COLORS[room.players.size % SUIT_COLORS.length].id;
  }

  private broadcastRoomState(room: InternalRoom): void {
    for (const player of room.players.values()) {
      if (player.connected) {
        this.emitter.sendToUser(
          player.uid,
          'room:state',
          this.projectClientState(room, player.uid)
        );
      }
    }
  }

  private expireRoom(room: InternalRoom, reason: string): void {
    this.rooms.delete(room.roomId);
    this.codeToRoomId.delete(room.code);
    this.expiredCodes.set(room.code, Date.now());
    this.expiredRoomIds.set(room.roomId, Date.now());

    for (const p of room.players.values()) {
      if (this.userRoomMap.get(p.uid) === room.roomId) {
        this.userRoomMap.delete(p.uid);
      }
      if (p.connected) {
        this.emitter.sendToUser(p.uid, 'room:closed', {
          roomId: room.roomId,
          reason,
        });
      }
    }
  }

  private tick(): void {
    const now = Date.now();

    for (const [code, ts] of this.expiredCodes.entries()) {
      if (now - ts > EXPIRED_TOMBSTONE_TTL_MS) this.expiredCodes.delete(code);
    }
    for (const [rid, ts] of this.expiredRoomIds.entries()) {
      if (now - ts > EXPIRED_TOMBSTONE_TTL_MS) this.expiredRoomIds.delete(rid);
    }

    for (const room of Array.from(this.rooms.values())) {
      let dirty = false;

      if (room.phase === 'lobby' || room.phase === 'results') {
        for (const p of Array.from(room.players.values())) {
          const lastActivityAt = Math.max(p.disconnectedAt || 0, p.lastActiveAt || 0);
          if (
            !p.connected &&
            p.disconnectedAt &&
            now - lastActivityAt > LOBBY_DISCONNECT_GRACE_MS
          ) {
            this.removePlayerFromRoomInternal(room, p.uid, false);
            dirty = true;
          }
        }
      }

      if (!this.rooms.has(room.roomId)) continue;

      const activeCount = Array.from(room.players.values()).filter(
        (p) => p.connected || now - p.lastActiveAt < 25_000
      ).length;
      if (activeCount === 0) {
        if (!room.emptySince) room.emptySince = now;
        const ttl = room.phase === 'lobby' ? EMPTY_LOBBY_TTL_MS : EMPTY_MATCH_TTL_MS;
        if (now - room.emptySince > ttl) {
          this.expireRoom(room, 'Room expired due to inactivity.');
          continue;
        }
      } else {
        room.emptySince = null;
      }

      if (room.phase === 'role_reveal' && room.phaseEndsAt && now >= room.phaseEndsAt) {
        this.enterPlayingPhase(room, true);
        dirty = true;
      } else if (room.phase === 'playing') {
        if (
          room.activeSabotage &&
          room.activeSabotage.expiresAt !== null &&
          now >= room.activeSabotage.expiresAt
        ) {
          const node = SABOTAGE_NODES[room.activeSabotage.type];
          this.finishMatch(
            room,
            'imposter',
            `${node?.label || 'Critical Sabotage'} reached zero before the crew could repair it.`
          );
          dirty = true;
        }
      } else if (room.phase === 'meeting' && room.votingUnlockedAt && now >= room.votingUnlockedAt) {
        room.phase = 'voting';
        room.phaseEndsAt = now + room.settings.votingSec * 1000;
        dirty = true;
      } else if (
        (room.phase === 'voting' || room.phase === 'revote') &&
        room.phaseEndsAt &&
        now >= room.phaseEndsAt
      ) {
        this.tallyVotesAndAdvance(room);
        dirty = true;
      } else if (room.phase === 'vote_result' && room.phaseEndsAt && now >= room.phaseEndsAt) {
        const ended = this.checkWinConditions(room);
        if (!ended) {
          this.startNextRound(room);
        }
        dirty = true;
      }

      if (dirty && this.rooms.has(room.roomId)) {
        this.broadcastRoomState(room);
      }
    }
  }

  getPublicRooms(): PublicRoomSummary[] {
    const list: PublicRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.visibility !== 'public') continue;
      if (room.phase !== 'lobby') continue;
      const host = room.players.get(room.hostUid);
      list.push({
        roomId: room.roomId,
        roomName: room.roomName,
        hostName: host?.displayName || 'ORBIT Host',
        hostAvatar: host?.avatarUrl || '',
        playerCount: room.players.size,
        maxPlayers: room.settings.maxPlayers,
        phase: room.phase,
        createdAt: room.createdAt,
      });
    }
    list.sort((a, b) => b.createdAt - a.createdAt);
    return list;
  }

  touchPlayer(uid: string): void {
    const roomId = this.userRoomMap.get(uid);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room) return;
    const player = room.players.get(uid);
    if (!player) return;
    player.lastActiveAt = Date.now();
    player.disconnectedAt = null;
    room.emptySince = null;
  }

  getUserActiveRoomSummary(uid: string): {
    roomId: string;
    code: string;
    roomName: string;
    phase: GamePhase;
    playerCount: number;
    maxPlayers: number;
  } | null {
    const roomId = this.userRoomMap.get(uid);
    if (!roomId) return null;
    const room = this.rooms.get(roomId);
    const player = room?.players.get(uid);
    if (!room || !player) {
      this.userRoomMap.delete(uid);
      return null;
    }
    player.lastActiveAt = Date.now();
    room.emptySince = null;
    return {
      roomId: room.roomId,
      code: room.code,
      roomName: room.roomName,
      phase: room.phase,
      playerCount: room.players.size,
      maxPlayers: room.settings.maxPlayers,
    };
  }

  getClientStateForUser(uid: string): ClientGameState | null {
    const roomId = this.userRoomMap.get(uid);
    if (!roomId) return null;
    const room = this.rooms.get(roomId);
    const player = room?.players.get(uid);
    if (!room || !player) return null;
    player.lastActiveAt = Date.now();
    player.disconnectedAt = null;
    room.emptySince = null;
    return this.projectClientState(room, uid);
  }

  createRoom(
    identity: VerifiedPlayerIdentity,
    opts: { roomName?: string; visibility?: RoomVisibility; maxPlayers?: number }
  ): ClientGameState {
    const existingRoomId = this.userRoomMap.get(identity.uid);
    if (existingRoomId) {
      const existing = this.rooms.get(existingRoomId);
      if (existing && existing.phase !== 'lobby' && existing.phase !== 'results') {
        throw new GameActionError(
          'ACTIVE_MATCH_EXISTS',
          'You already have an active match in progress. Rejoin or leave it first.'
        );
      }
      if (existing) {
        this.leaveRoom(identity.uid);
      }
    }

    const visibility: RoomVisibility = opts.visibility === 'public' ? 'public' : 'private';
    const rawName = (opts.roomName || '').replace(/\s+/g, ' ').trim();
    const roomName =
      rawName.length >= 2
        ? rawName.slice(0, 36)
        : `${identity.displayName.split(' ')[0]}'s Cruiser`;

    const rawMax =
      typeof opts.maxPlayers === 'number' && Number.isFinite(opts.maxPlayers)
        ? Math.round(opts.maxPlayers)
        : 0;
    const maxPlayers = rawMax > 0 ? rawMax : 0;
    const roomId = crypto.randomUUID();
    const code = this.generateUniqueCode();
    const now = Date.now();

    const room: InternalRoom = {
      roomId,
      code,
      roomName,
      visibility,
      hostUid: identity.uid,
      phase: 'lobby',
      round: 0,
      createdAt: now,
      emptySince: null,
      matchStartedAt: null,
      phaseEndsAt: null,
      votingUnlockedAt: null,
      emergencyCooldownEndsAt: 0,
      settings: {
        ...DEFAULT_ROOM_SETTINGS,
        maxPlayers,
      },
      players: new Map(),
      kickedUids: new Set(),
      doors: createInitialDoorsState(),
      bodies: [],
      activeSabotage: null,
      meetingBanner: null,
      votes: new Map(),
      revoteCandidates: null,
      lastVoteSummary: null,
      votingHistory: [],
      chatMessages: [],
      spectatorMessages: [],
      results: null,
    };

    const hostPlayer = this.createInternalPlayer(identity, SUIT_COLORS[0].id, now);
    hostPlayer.ready = true;
    room.players.set(identity.uid, hostPlayer);

    this.rooms.set(roomId, room);
    this.codeToRoomId.set(code, roomId);
    this.userRoomMap.set(identity.uid, roomId);

    return this.projectClientState(room, identity.uid);
  }

  private createInternalPlayer(
    identity: VerifiedPlayerIdentity,
    suitColorId: string,
    now: number
  ): InternalPlayer {
    return {
      uid: identity.uid,
      username: identity.username,
      displayName: identity.displayName,
      avatarUrl: identity.avatarUrl,
      suitColorId,
      ready: false,
      connected: true,
      disconnectedAt: null,
      joinedAt: now,
      alive: true,
      ejectedByVote: false,
      role: null,
      x: PLAYER_SPAWN_X,
      y: PLAYER_SPAWN_Y,
      vx: 0,
      vy: 0,
      facing: 0,
      inVentId: null,
      lastMoveAt: 0,
      lastActiveAt: now,
      assignedTasks: [],
      tasksCompletedCount: 0,
      meetingsLeft: DEFAULT_ROOM_SETTINGS.maxMeetingsPerPlayer,
      killCooldownEndsAt: 0,
      sabotageCooldownEndsAt: 0,
      detectiveUsedThisRound: false,
      detectiveClues: [],
      doctorUsedThisRound: false,
      doctorProtectedUid: null,
      doctorLastProtectedUid: null,
      doctorPrivateNotices: [],
      eliminationsCount: 0,
      savesCount: 0,
      investigationsCount: 0,
      chatTimestamps: [],
    };
  }

  joinRoomByCode(identity: VerifiedPlayerIdentity, rawCode: string): ClientGameState {
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) {
      throw new GameActionError('INVALID_CODE', 'Invalid room code. Enter the 6-character invitation code.');
    }
    const roomId = this.codeToRoomId.get(code);
    if (!roomId) {
      if (this.expiredCodes.has(code)) {
        throw new GameActionError('ROOM_EXPIRED', 'This room has expired or was closed.');
      }
      throw new GameActionError('INVALID_CODE', 'Invalid room code. No active room matches that code.');
    }
    return this.joinRoomInternal(identity, roomId);
  }

  joinRoomById(identity: VerifiedPlayerIdentity, roomId: string): ClientGameState {
    if (!this.rooms.has(roomId)) {
      if (this.expiredRoomIds.has(roomId)) {
        throw new GameActionError('ROOM_EXPIRED', 'This room has expired or was closed.');
      }
      throw new GameActionError('INVALID_CODE', 'Room not found.');
    }
    return this.joinRoomInternal(identity, roomId);
  }

  private joinRoomInternal(identity: VerifiedPlayerIdentity, roomId: string): ClientGameState {
    const room = this.rooms.get(roomId);
    if (!room) {
      throw new GameActionError('ROOM_EXPIRED', 'This room has expired.');
    }
    if (room.kickedUids.has(identity.uid)) {
      throw new GameActionError('KICKED', 'You were removed from this room by the host.');
    }

    const existingPlayer = room.players.get(identity.uid);
    if (existingPlayer) {
      existingPlayer.connected = true;
      existingPlayer.disconnectedAt = null;
      existingPlayer.lastActiveAt = Date.now();
      existingPlayer.displayName = identity.displayName;
      existingPlayer.avatarUrl = identity.avatarUrl;
      room.emptySince = null;
      this.userRoomMap.set(identity.uid, roomId);
      this.broadcastRoomState(room);
      return this.projectClientState(room, identity.uid);
    }

    if (room.phase !== 'lobby') {
      throw new GameActionError(
        'GAME_ALREADY_STARTED',
        'Game already started. Wait for this match to return to the lobby.'
      );
    }

    if (room.settings.maxPlayers > 0 && room.players.size >= room.settings.maxPlayers) {
      throw new GameActionError(
        'ROOM_FULL',
        `This room is full (${room.players.size}/${room.settings.maxPlayers} players).`
      );
    }

    const prevRoomId = this.userRoomMap.get(identity.uid);
    if (prevRoomId && prevRoomId !== roomId) {
      const prev = this.rooms.get(prevRoomId);
      if (prev && prev.phase !== 'lobby' && prev.phase !== 'results') {
        throw new GameActionError(
          'ACTIVE_MATCH_EXISTS',
          'You are currently in an active match. Leave or finish it before joining another room.'
        );
      }
      if (prev) this.leaveRoom(identity.uid);
    }

    const now = Date.now();
    const suitColorId = this.pickUnusedSuitColor(room);
    const newPlayer = this.createInternalPlayer(identity, suitColorId, now);
    room.players.set(identity.uid, newPlayer);
    room.emptySince = null;
    this.userRoomMap.set(identity.uid, roomId);

    this.broadcastRoomState(room);
    return this.projectClientState(room, identity.uid);
  }

  handleSocketConnected(identity: VerifiedPlayerIdentity): ClientGameState | null {
    const roomId = this.userRoomMap.get(identity.uid);
    if (!roomId) return null;
    const room = this.rooms.get(roomId);
    if (!room) {
      this.userRoomMap.delete(identity.uid);
      return null;
    }
    const p = room.players.get(identity.uid);
    if (!p) {
      this.userRoomMap.delete(identity.uid);
      return null;
    }
    p.connected = true;
    p.disconnectedAt = null;
    p.lastActiveAt = Date.now();
    p.displayName = identity.displayName;
    p.avatarUrl = identity.avatarUrl;
    room.emptySince = null;
    this.broadcastRoomState(room);
    return this.projectClientState(room, identity.uid);
  }

  handleSocketDisconnected(uid: string): void {
    const roomId = this.userRoomMap.get(uid);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room) return;
    const p = room.players.get(uid);
    if (!p) return;

    const now = Date.now();
    p.connected = false;
    p.disconnectedAt = now;
    p.vx = 0;
    p.vy = 0;

    const anyActive = Array.from(room.players.values()).some(
      (pl) => pl.connected || now - pl.lastActiveAt < 25_000
    );
    if (!anyActive) {
      room.emptySince = now;
    }

    this.broadcastRoomState(room);
  }

  leaveRoom(uid: string): void {
    const roomId = this.userRoomMap.get(uid);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room) {
      this.userRoomMap.delete(uid);
      return;
    }
    this.removePlayerFromRoomInternal(room, uid, true);
  }

  private removePlayerFromRoomInternal(
    room: InternalRoom,
    uid: string,
    explicitLeave: boolean
  ): void {
    this.userRoomMap.delete(uid);

    if (room.phase === 'lobby' || room.phase === 'results' || explicitLeave) {
      const removed = room.players.get(uid);
      room.players.delete(uid);

      if (room.players.size === 0) {
        this.expireRoom(room, 'All players left the room.');
        return;
      }

      if (room.hostUid === uid) {
        const sorted = Array.from(room.players.values()).sort((a, b) => {
          if (a.connected !== b.connected) return a.connected ? -1 : 1;
          return a.joinedAt - b.joinedAt;
        });
        room.hostUid = sorted[0].uid;
      }

      if (room.phase !== 'lobby' && room.phase !== 'results' && removed) {
        this.checkWinConditions(room);
      }

      this.broadcastRoomState(room);
    }
  }

  private requireRoomAndPlayer(uid: string): { room: InternalRoom; player: InternalPlayer } {
    const roomId = this.userRoomMap.get(uid);
    if (!roomId) throw new GameActionError('NOT_IN_ROOM', 'You are not currently in a room.');
    const room = this.rooms.get(roomId);
    if (!room) throw new GameActionError('ROOM_EXPIRED', 'This room has expired.');
    const player = room.players.get(uid);
    if (!player) throw new GameActionError('NOT_IN_ROOM', 'Player record not found in room.');
    player.lastActiveAt = Date.now();
    player.disconnectedAt = null;
    room.emptySince = null;
    return { room, player };
  }

  dispatchPlayerAction(
    uid: string,
    event: string,
    payload: Record<string, unknown> = {}
  ): { left?: boolean; state: ClientGameState | null } {
    switch (event) {
      case 'room:state':
        return { state: this.getClientStateForUser(uid) };
      case 'room:ready':
        this.toggleReady(uid);
        return { state: this.getClientStateForUser(uid) };
      case 'room:color':
        if (typeof payload.suitColorId === 'string') {
          this.selectSuitColor(uid, payload.suitColorId);
        }
        return { state: this.getClientStateForUser(uid) };
      case 'room:settings':
        this.updateSettings(uid, payload as Partial<RoomSettings>);
        return { state: this.getClientStateForUser(uid) };
      case 'room:kick':
        if (typeof payload.targetUid === 'string') {
          this.kickPlayer(uid, payload.targetUid);
        }
        return { state: this.getClientStateForUser(uid) };
      case 'room:close':
        this.closeRoom(uid);
        return { left: true, state: null };
      case 'room:start':
        this.startMatch(uid);
        return { state: this.getClientStateForUser(uid) };
      case 'room:return_lobby':
        this.returnToLobby(uid);
        return { state: this.getClientStateForUser(uid) };
      case 'room:leave':
        this.leaveRoom(uid);
        return { left: true, state: null };
      case 'player:move':
        this.movePlayer(
          uid,
          Number(payload.x),
          Number(payload.y),
          Number(payload.vx || 0),
          Number(payload.vy || 0),
          Number(payload.facing || 0)
        );
        return { state: this.getClientStateForUser(uid) };
      case 'door:toggle':
        if (typeof payload.doorId === 'string') {
          this.toggleDoor(uid, payload.doorId);
        }
        return { state: this.getClientStateForUser(uid) };
      case 'vent:enter':
        if (typeof payload.ventId === 'string') {
          this.ventEnter(uid, payload.ventId);
        }
        return { state: this.getClientStateForUser(uid) };
      case 'vent:move':
        if (typeof payload.targetVentId === 'string') {
          this.ventMove(uid, payload.targetVentId);
        }
        return { state: this.getClientStateForUser(uid) };
      case 'vent:exit':
        this.ventExit(uid);
        return { state: this.getClientStateForUser(uid) };
      case 'task:complete':
        if (typeof payload.taskId === 'string') {
          this.completeTask(uid, payload.taskId as TaskId);
        }
        return { state: this.getClientStateForUser(uid) };
      case 'player:eliminate':
        if (typeof payload.targetUid === 'string') {
          this.eliminatePlayer(uid, payload.targetUid);
        }
        return { state: this.getClientStateForUser(uid) };
      case 'detective:investigate':
        if (typeof payload.targetUid === 'string') {
          this.detectiveInvestigate(uid, payload.targetUid);
        }
        return { state: this.getClientStateForUser(uid) };
      case 'doctor:protect':
        if (typeof payload.targetUid === 'string') {
          this.doctorProtect(uid, payload.targetUid);
        }
        return { state: this.getClientStateForUser(uid) };
      case 'sabotage:trigger':
        if (typeof payload.type === 'string') {
          this.triggerSabotage(uid, payload.type as SabotageType);
        }
        return { state: this.getClientStateForUser(uid) };
      case 'sabotage:repair':
        this.repairSabotage(uid);
        return { state: this.getClientStateForUser(uid) };
      case 'meeting:report':
        this.reportBody(uid, typeof payload.bodyId === 'string' ? payload.bodyId : undefined);
        return { state: this.getClientStateForUser(uid) };
      case 'meeting:emergency':
        this.callEmergencyMeeting(uid);
        return { state: this.getClientStateForUser(uid) };
      case 'vote:cast':
        if (typeof payload.targetUid === 'string') {
          this.castVote(uid, payload.targetUid);
        }
        return { state: this.getClientStateForUser(uid) };
      case 'chat:send':
        if (typeof payload.text === 'string') {
          const ch =
            payload.channel === 'lobby' ||
            payload.channel === 'meeting' ||
            payload.channel === 'spectator'
              ? payload.channel
              : undefined;
          this.sendChatMessage(uid, payload.text, ch);
        }
        return { state: this.getClientStateForUser(uid) };
      default:
        throw new GameActionError('UNKNOWN_EVENT', `Unknown game action: ${event}`);
    }
  }

  toggleReady(uid: string): void {
    const { room, player } = this.requireRoomAndPlayer(uid);
    if (room.phase !== 'lobby') {
      throw new GameActionError('INVALID_PHASE', 'Ready state can only be changed in the lobby.');
    }
    player.ready = !player.ready;
    this.broadcastRoomState(room);
  }

  selectSuitColor(uid: string, suitColorId: string): void {
    const { room, player } = this.requireRoomAndPlayer(uid);
    if (room.phase !== 'lobby') {
      throw new GameActionError('INVALID_PHASE', 'Suit colors can only be changed in the lobby.');
    }
    const validColor = SUIT_COLORS.find((c) => c.id === suitColorId);
    if (!validColor) {
      throw new GameActionError('INVALID_COLOR', 'Invalid suit color.');
    }
    for (const other of room.players.values()) {
      if (other.uid !== uid && other.suitColorId === suitColorId) {
        throw new GameActionError(
          'COLOR_TAKEN',
          'That suit color is already worn by another crew member.'
        );
      }
    }
    player.suitColorId = suitColorId;
    this.broadcastRoomState(room);
  }

  updateSettings(uid: string, patch: Partial<RoomSettings>): void {
    const { room } = this.requireRoomAndPlayer(uid);
    if (room.hostUid !== uid) {
      throw new GameActionError('FORBIDDEN', 'Only the host can change room settings.');
    }
    if (room.phase !== 'lobby') {
      throw new GameActionError('INVALID_PHASE', 'Settings can only be edited in the lobby.');
    }
    if (typeof patch.maxPlayers === 'number' && Number.isFinite(patch.maxPlayers)) {
      const nextMax = Math.round(patch.maxPlayers);
      if (nextMax > 0 && nextMax < room.players.size) {
        throw new GameActionError(
          'INVALID_SETTING',
          `Cannot set max players below current player count (${room.players.size}).`
        );
      }
      room.settings.maxPlayers = nextMax > 0 ? nextMax : 0;
    }
    if (typeof patch.revealRolesOnEject === 'boolean') {
      room.settings.revealRolesOnEject = patch.revealRolesOnEject;
    }
    if (typeof patch.killCooldownSec === 'number') {
      room.settings.killCooldownSec = Math.max(12, Math.min(45, Math.round(patch.killCooldownSec)));
    }
    if (typeof patch.discussionSec === 'number') {
      room.settings.discussionSec = Math.max(10, Math.min(60, Math.round(patch.discussionSec)));
    }
    if (typeof patch.votingSec === 'number') {
      room.settings.votingSec = Math.max(15, Math.min(90, Math.round(patch.votingSec)));
    }
    if (typeof patch.maxMeetingsPerPlayer === 'number') {
      room.settings.maxMeetingsPerPlayer = Math.max(1, Math.min(5, Math.round(patch.maxMeetingsPerPlayer)));
    }
    this.broadcastRoomState(room);
  }

  kickPlayer(hostUid: string, targetUid: string): void {
    const { room } = this.requireRoomAndPlayer(hostUid);
    if (room.hostUid !== hostUid) {
      throw new GameActionError('FORBIDDEN', 'Only the host can remove players.');
    }
    if (room.phase !== 'lobby') {
      throw new GameActionError('INVALID_PHASE', 'Players can only be kicked in the lobby.');
    }
    if (targetUid === hostUid) {
      throw new GameActionError('INVALID_TARGET', 'Host cannot kick themselves.');
    }
    if (!room.players.has(targetUid)) return;
    room.kickedUids.add(targetUid);
    room.players.delete(targetUid);
    this.userRoomMap.delete(targetUid);
    this.emitter.sendToUser(targetUid, 'room:closed', {
      roomId: room.roomId,
      reason: 'You were removed from the room by the host.',
    });
    this.broadcastRoomState(room);
  }

  closeRoom(hostUid: string): void {
    const { room } = this.requireRoomAndPlayer(hostUid);
    if (room.hostUid !== hostUid) {
      throw new GameActionError('FORBIDDEN', 'Only the host can close the room.');
    }
    this.expireRoom(room, 'The host closed the room.');
  }

  startMatch(hostUid: string): void {
    const { room } = this.requireRoomAndPlayer(hostUid);
    if (room.hostUid !== hostUid) {
      throw new GameActionError('FORBIDDEN', 'Only the host can start the match.');
    }
    if (room.phase !== 'lobby') {
      throw new GameActionError('INVALID_PHASE', 'Match is already underway.');
    }
    const playerList = Array.from(room.players.values());
    if (playerList.length < 1) {
      throw new GameActionError('NOT_ENOUGH_PLAYERS', 'At least 1 player is needed in the room.');
    }
    const unready = playerList.filter((p) => !p.ready);
    if (unready.length > 0) {
      throw new GameActionError(
        'PLAYERS_NOT_READY',
        `Waiting for ${unready.map((p) => p.displayName).join(', ')} to mark Ready.`
      );
    }

    this.assignRolesAndSetupMatch(room, playerList);
    this.broadcastRoomState(room);
  }

  private assignRolesAndSetupMatch(room: InternalRoom, playerList: InternalPlayer[]): void {
    const count = playerList.length;
    const shuffled = shuffleSecure(playerList);

    const imposterCount = count <= 1 ? 0 : count >= 14 ? 3 : count >= 9 ? 2 : 1;
    const includeDoctor = count >= 5;
    const includeDetective = count >= 4;

    const now = Date.now();
    room.round = 1;
    room.matchStartedAt = now;
    room.phase = 'role_reveal';
    room.phaseEndsAt = now + ROLE_REVEAL_MS;
    room.votingUnlockedAt = null;
    room.doors = createInitialDoorsState();
    room.bodies = [];
    room.activeSabotage = null;
    room.meetingBanner = null;
    room.votes.clear();
    room.revoteCandidates = null;
    room.lastVoteSummary = null;
    room.votingHistory = [];
    room.chatMessages = [];
    room.spectatorMessages = [];
    room.results = null;

    shuffled.forEach((p, idx) => {
      let role: GameRole = 'crewmate';
      if (idx < imposterCount) {
        role = 'imposter';
      } else if (includeDetective && idx === imposterCount) {
        role = 'detective';
      } else if (includeDoctor && idx === imposterCount + (includeDetective ? 1 : 0)) {
        role = 'doctor';
      }

      const taskSample = shuffleSecure(STATION_TASKS)
        .slice(0, 5)
        .map((t) => ({ taskId: t.id, completed: false }));

      p.role = role;
      p.alive = true;
      p.ejectedByVote = false;
      p.inVentId = null;
      p.vx = 0;
      p.vy = 0;
      p.facing = 0;
      p.assignedTasks = taskSample;
      p.tasksCompletedCount = 0;
      p.meetingsLeft = room.settings.maxMeetingsPerPlayer;
      p.killCooldownEndsAt = 0;
      p.sabotageCooldownEndsAt = 0;
      p.detectiveUsedThisRound = false;
      p.detectiveClues = [];
      p.doctorUsedThisRound = false;
      p.doctorProtectedUid = null;
      p.doctorLastProtectedUid = null;
      p.doctorPrivateNotices = [];
      p.eliminationsCount = 0;
      p.savesCount = 0;
      p.investigationsCount = 0;
    });

    playerList.forEach((p, idx) => {
      const pos = getSpawnPosition(idx, room.doors);
      p.x = pos.x;
      p.y = pos.y;
    });
  }

  private enterPlayingPhase(room: InternalRoom, initialRound: boolean): void {
    const now = Date.now();
    room.phase = 'playing';
    room.phaseEndsAt = null;
    room.votingUnlockedAt = null;
    room.meetingBanner = null;
    room.votes.clear();
    room.revoteCandidates = null;
    room.doors = createInitialDoorsState();
    room.emergencyCooldownEndsAt = now + room.settings.emergencyCooldownSec * 1000;

    const list = Array.from(room.players.values());
    list.forEach((p, idx) => {
      const pos = getSpawnPosition(idx, room.doors);
      p.x = pos.x;
      p.y = pos.y;
      p.vx = 0;
      p.vy = 0;
      p.inVentId = null;
      if (p.role === 'imposter') {
        const cd = initialRound
          ? Math.max(12, Math.round(room.settings.killCooldownSec * 0.7))
          : room.settings.killCooldownSec;
        p.killCooldownEndsAt = now + cd * 1000;
        p.sabotageCooldownEndsAt = now + 15_000;
      }
      if (!initialRound) {
        p.detectiveUsedThisRound = false;
        p.doctorUsedThisRound = false;
        p.doctorProtectedUid = null;
      }
    });
  }

  private startNextRound(room: InternalRoom): void {
    room.round += 1;
    room.bodies = [];
    this.enterPlayingPhase(room, false);
  }

  movePlayer(
    uid: string,
    nextX: number,
    nextY: number,
    vx = 0,
    vy = 0,
    facing = 0
  ): void {
    const { room, player } = this.requireRoomAndPlayer(uid);
    if (room.phase !== 'playing') return;
    if (player.inVentId) return;
    if (
      typeof nextX !== 'number' ||
      typeof nextY !== 'number' ||
      !Number.isFinite(nextX) ||
      !Number.isFinite(nextY)
    ) {
      return;
    }

    const now = Date.now();
    const dx = nextX - player.x;
    const dy = nextY - player.y;
    const stepDist = Math.hypot(dx, dy);
    const maxStep = player.alive ? 260 : 360;
    let clampedTargetX = nextX;
    let clampedTargetY = nextY;
    if (stepDist > maxStep && stepDist > 0) {
      clampedTargetX = player.x + (dx / stepDist) * maxStep;
      clampedTargetY = player.y + (dy / stepDist) * maxStep;
    }

    if (player.alive) {
      const resolved = resolveCircleMovement(
        { x: player.x, y: player.y },
        { x: clampedTargetX, y: clampedTargetY },
        PLAYER_RADIUS,
        ORBIT_STATION_MAP,
        room.doors
      );
      player.x = resolved.x;
      player.y = resolved.y;
    } else {
      player.x = Math.max(40, Math.min(MAP_WIDTH - 40, clampedTargetX));
      player.y = Math.max(40, Math.min(MAP_HEIGHT - 40, clampedTargetY));
    }

    player.vx = Number.isFinite(vx) ? Math.max(-600, Math.min(600, vx)) : 0;
    player.vy = Number.isFinite(vy) ? Math.max(-600, Math.min(600, vy)) : 0;
    player.facing = Number.isFinite(facing) ? facing : player.facing;
    player.lastMoveAt = now;

    for (const viewer of room.players.values()) {
      if (!viewer.connected || viewer.uid === uid) continue;
      if (!player.alive && viewer.alive) continue;
      this.emitter.sendToUser(viewer.uid, 'player:moved', {
        uid: player.uid,
        x: player.x,
        y: player.y,
        vx: player.vx,
        vy: player.vy,
        facing: player.facing,
      });
    }
  }

  toggleDoor(uid: string, doorId: string): void {
    const { room, player } = this.requireRoomAndPlayer(uid);
    if (room.phase !== 'playing' && room.phase !== 'lobby') return;
    if (!player.alive || player.inVentId) return;

    const door = ORBIT_STATION_MAP.doors.find((d) => d.id === doorId);
    if (!door) {
      throw new GameActionError('INVALID_DOOR', 'Blast door not found.');
    }
    const cx = door.bounds.x + door.bounds.w / 2;
    const cy = door.bounds.y + door.bounds.h / 2;
    const maxRange = Math.max(door.bounds.w, door.bounds.h) * 0.55 + 95;
    if (dist(player.x, player.y, cx, cy) > maxRange) {
      throw new GameActionError('OUT_OF_RANGE', 'Move closer to toggle that blast door.');
    }

    const st = room.doors[doorId] || { isOpen: door.defaultOpen, openProgress: door.defaultOpen ? 1 : 0 };
    const nextOpen = !st.isOpen;
    room.doors[doorId] = { isOpen: nextOpen, openProgress: nextOpen ? 1 : 0 };
    this.broadcastRoomState(room);
  }

  ventEnter(uid: string, ventId: string): void {
    const { room, player } = this.requireRoomAndPlayer(uid);
    if (room.phase !== 'playing') {
      throw new GameActionError('INVALID_PHASE', 'Vents can only be used during active play.');
    }
    if (!player.alive || player.role !== 'imposter') {
      throw new GameActionError('FORBIDDEN', 'Only active Imposters can use station vents.');
    }
    if (player.inVentId) return;

    const vent = VENT_NETWORK.find((v) => v.id === ventId);
    if (!vent) {
      throw new GameActionError('INVALID_VENT', 'Vent hatch not found.');
    }
    if (dist(player.x, player.y, vent.x, vent.y) > 125) {
      throw new GameActionError('OUT_OF_RANGE', 'Move closer to the vent hatch.');
    }

    player.inVentId = vent.id;
    player.x = vent.x;
    player.y = vent.y;
    player.vx = 0;
    player.vy = 0;
    this.broadcastRoomState(room);
  }

  ventMove(uid: string, targetVentId: string): void {
    const { room, player } = this.requireRoomAndPlayer(uid);
    if (room.phase !== 'playing' || !player.alive || player.role !== 'imposter') {
      throw new GameActionError('FORBIDDEN', 'Cannot shift vents right now.');
    }
    if (!player.inVentId) return;

    const current = VENT_NETWORK.find((v) => v.id === player.inVentId);
    const target = VENT_NETWORK.find((v) => v.id === targetVentId);
    if (!current || !target || !current.connectedTo.includes(target.id)) {
      throw new GameActionError('INVALID_VENT', 'Target vent is not connected to this shaft.');
    }

    player.inVentId = target.id;
    player.x = target.x;
    player.y = target.y;
    player.vx = 0;
    player.vy = 0;
    this.broadcastRoomState(room);
  }

  ventExit(uid: string): void {
    const { room, player } = this.requireRoomAndPlayer(uid);
    if (room.phase !== 'playing' || !player.alive || player.role !== 'imposter') return;
    if (!player.inVentId) return;

    player.inVentId = null;
    player.vx = 0;
    player.vy = 0;
    this.broadcastRoomState(room);
  }

  completeTask(uid: string, taskId: TaskId): void {
    const { room, player } = this.requireRoomAndPlayer(uid);
    if (room.phase !== 'playing') {
      throw new GameActionError('INVALID_PHASE', 'Tasks can only be completed during active play.');
    }
    if (!player.alive) {
      throw new GameActionError('ELIMINATED', 'Eliminated players cannot complete crew tasks.');
    }
    if (player.role === 'imposter') {
      throw new GameActionError('FORBIDDEN', 'Imposters cannot complete real crewmate tasks.');
    }

    const assignment = player.assignedTasks.find((t) => t.taskId === taskId);
    if (!assignment) {
      throw new GameActionError('INVALID_TASK', 'This task is not assigned to you.');
    }
    if (assignment.completed) {
      return;
    }

    const def = STATION_TASKS.find((t) => t.id === taskId);
    if (!def || dist(player.x, player.y, def.x, def.y) > Math.max(155, def.radius + 75)) {
      throw new GameActionError('OUT_OF_RANGE', 'Move closer to the task terminal to complete it.');
    }

    assignment.completed = true;
    player.tasksCompletedCount = player.assignedTasks.filter((t) => t.completed).length;

    const won = this.checkWinConditions(room);
    if (!won) {
      this.broadcastRoomState(room);
    }
  }

  eliminatePlayer(imposterUid: string, targetUid: string): void {
    const { room, player: imposter } = this.requireRoomAndPlayer(imposterUid);
    if (room.phase !== 'playing') {
      throw new GameActionError('INVALID_PHASE', 'Cannot eliminate outside active play.');
    }
    if (!imposter.alive || imposter.role !== 'imposter' || imposter.inVentId) {
      throw new GameActionError('FORBIDDEN', 'Only an active Imposter outside vents can eliminate.');
    }
    const now = Date.now();
    if (now < imposter.killCooldownEndsAt) {
      const waitSec = Math.ceil((imposter.killCooldownEndsAt - now) / 1000);
      throw new GameActionError('COOLDOWN', `Elimination cooling down (${waitSec}s).`);
    }

    const target = room.players.get(targetUid);
    if (!target || !target.alive || target.role === 'imposter' || target.inVentId) {
      throw new GameActionError('INVALID_TARGET', 'Target cannot be eliminated.');
    }
    if (dist(imposter.x, imposter.y, target.x, target.y) > 150) {
      throw new GameActionError('OUT_OF_RANGE', 'Move closer to the target to eliminate.');
    }

    const protectingDoctor = Array.from(room.players.values()).find(
      (p) => p.alive && p.role === 'doctor' && p.doctorProtectedUid === target.uid
    );
    if (protectingDoctor) {
      imposter.killCooldownEndsAt =
        now + Math.max(12, Math.round(room.settings.killCooldownSec * 0.7)) * 1000;
      protectingDoctor.savesCount += 1;
      protectingDoctor.doctorPrivateNotices.push(
        `Round ${room.round}: Your protective shield blocked an elimination attempt!`
      );
      this.emitter.sendToUser(imposterUid, 'game:notice', {
        tone: 'warning',
        message: 'Elimination blocked — target is protected by a Doctor shield this round!',
      });
      this.broadcastRoomState(room);
      return;
    }

    target.alive = false;
    target.vx = 0;
    target.vy = 0;
    target.inVentId = null;
    imposter.eliminationsCount += 1;
    imposter.killCooldownEndsAt = now + room.settings.killCooldownSec * 1000;

    const resolved = resolveCircleMovement(
      { x: imposter.x, y: imposter.y },
      { x: target.x, y: target.y },
      PLAYER_RADIUS,
      ORBIT_STATION_MAP,
      room.doors
    );
    imposter.x = resolved.x;
    imposter.y = resolved.y;

    const zoneName = getZoneLabelAtPosition({ x: target.x, y: target.y }, ORBIT_STATION_MAP);
    room.bodies.push({
      id: crypto.randomUUID(),
      victimUid: target.uid,
      victimName: target.displayName,
      suitColorId: target.suitColorId,
      x: target.x,
      y: target.y,
      roomName: zoneName,
      reported: false,
    });

    const won = this.checkWinConditions(room);
    if (!won) {
      this.broadcastRoomState(room);
    }
  }

  detectiveInvestigate(detectiveUid: string, targetUid: string): void {
    const { room, player: detective } = this.requireRoomAndPlayer(detectiveUid);
    if (room.phase !== 'playing') {
      throw new GameActionError('INVALID_PHASE', 'Investigations are only allowed during active play.');
    }
    if (!detective.alive || detective.role !== 'detective') {
      throw new GameActionError('FORBIDDEN', 'Only an active Detective can investigate.');
    }
    if (detective.detectiveUsedThisRound) {
      throw new GameActionError('ALREADY_USED', 'You have already investigated a player this round.');
    }
    if (targetUid === detectiveUid) {
      throw new GameActionError('INVALID_TARGET', 'Select another player to investigate.');
    }
    const target = room.players.get(targetUid);
    if (!target || !target.alive) {
      throw new GameActionError('INVALID_TARGET', 'Target player is not active.');
    }

    detective.detectiveUsedThisRound = true;
    detective.investigationsCount += 1;
    const clue: DetectiveClue = {
      round: room.round,
      targetUid: target.uid,
      targetName: target.displayName,
      isImposter: target.role === 'imposter',
    };
    detective.detectiveClues.push(clue);

    this.emitter.sendToUser(detectiveUid, 'game:notice', {
      tone: clue.isImposter ? 'danger' : 'success',
      message: clue.isImposter
        ? `Investigation Result: ${target.displayName} IS an Imposter!`
        : `Investigation Result: ${target.displayName} is NOT an Imposter.`,
    });

    this.broadcastRoomState(room);
  }

  doctorProtect(doctorUid: string, targetUid: string): void {
    const { room, player: doctor } = this.requireRoomAndPlayer(doctorUid);
    if (room.phase !== 'playing') {
      throw new GameActionError('INVALID_PHASE', 'Protection can only be activated during active play.');
    }
    if (!doctor.alive || doctor.role !== 'doctor') {
      throw new GameActionError('FORBIDDEN', 'Only an active Doctor can protect players.');
    }
    if (doctor.doctorUsedThisRound) {
      throw new GameActionError('ALREADY_USED', 'You already assigned protection for this round.');
    }
    if (doctor.doctorLastProtectedUid === targetUid) {
      throw new GameActionError(
        'CONSECUTIVE_LIMIT',
        'You cannot protect the same player in two consecutive rounds.'
      );
    }
    const target = room.players.get(targetUid);
    if (!target || !target.alive) {
      throw new GameActionError('INVALID_TARGET', 'Selected player cannot be protected.');
    }

    doctor.doctorUsedThisRound = true;
    doctor.doctorProtectedUid = target.uid;
    doctor.doctorLastProtectedUid = target.uid;
    doctor.doctorPrivateNotices.push(
      `Round ${room.round}: Shielded ${target.displayName} for this round.`
    );

    this.emitter.sendToUser(doctorUid, 'game:notice', {
      tone: 'success',
      message: `Medical shield active on ${target.displayName} for Round ${room.round}.`,
    });

    this.broadcastRoomState(room);
  }

  triggerSabotage(imposterUid: string, type: SabotageType): void {
    const { room, player: imposter } = this.requireRoomAndPlayer(imposterUid);
    if (room.phase !== 'playing') {
      throw new GameActionError('INVALID_PHASE', 'Sabotage can only be triggered during active play.');
    }
    if (!imposter.alive || imposter.role !== 'imposter') {
      throw new GameActionError('FORBIDDEN', 'Only an active Imposter can sabotage station systems.');
    }
    if (room.activeSabotage) {
      throw new GameActionError('ALREADY_ACTIVE', 'A sabotage event is already active.');
    }
    const now = Date.now();
    if (now < imposter.sabotageCooldownEndsAt) {
      const waitSec = Math.ceil((imposter.sabotageCooldownEndsAt - now) / 1000);
      throw new GameActionError('COOLDOWN', `Sabotage recharging (${waitSec}s).`);
    }
    const node = SABOTAGE_NODES[type];
    if (!node) {
      throw new GameActionError('INVALID_SABOTAGE', 'Unknown sabotage system.');
    }

    room.activeSabotage = {
      type,
      startedAt: now,
      expiresAt: node.criticalSeconds ? now + node.criticalSeconds * 1000 : null,
    };
    for (const p of room.players.values()) {
      if (p.role === 'imposter') {
        p.sabotageCooldownEndsAt = now + 28_000;
      }
    }

    this.broadcastRoomState(room);
  }

  repairSabotage(uid: string): void {
    const { room, player } = this.requireRoomAndPlayer(uid);
    if (room.phase !== 'playing') {
      throw new GameActionError('INVALID_PHASE', 'Repairs are only available during active play.');
    }
    if (!player.alive || player.inVentId) {
      throw new GameActionError('ELIMINATED', 'Cannot repair station systems right now.');
    }
    if (!room.activeSabotage) {
      return;
    }
    const node = SABOTAGE_NODES[room.activeSabotage.type];
    if (dist(player.x, player.y, node.x, node.y) > 210) {
      throw new GameActionError(
        'OUT_OF_RANGE',
        `Move to ${node.roomName} to repair ${node.label}.`
      );
    }

    room.activeSabotage = null;
    this.broadcastRoomState(room);
  }

  reportBody(uid: string, bodyId?: string): void {
    const { room, player } = this.requireRoomAndPlayer(uid);
    if (room.phase !== 'playing') {
      throw new GameActionError('INVALID_PHASE', 'Cannot report outside active play.');
    }
    if (!player.alive || player.inVentId) {
      throw new GameActionError('ELIMINATED', 'Cannot report bodies right now.');
    }
    const body = room.bodies.find(
      (b) => !b.reported && (!bodyId || b.id === bodyId) && dist(player.x, player.y, b.x, b.y) <= 175
    );
    if (!body) {
      throw new GameActionError('OUT_OF_RANGE', 'Move closer to an eliminated crewmate to report.');
    }

    body.reported = true;
    this.startMeeting(room, {
      type: 'report',
      callerUid: player.uid,
      callerName: player.displayName,
      victimName: body.victimName,
      roomName: body.roomName,
    });
  }

  callEmergencyMeeting(uid: string): void {
    const { room, player } = this.requireRoomAndPlayer(uid);
    if (room.phase !== 'playing') {
      throw new GameActionError('INVALID_PHASE', 'Emergency meetings can only be called during active play.');
    }
    if (!player.alive || player.inVentId) {
      throw new GameActionError('ELIMINATED', 'Cannot call meetings right now.');
    }
    if (player.meetingsLeft <= 0) {
      throw new GameActionError('NO_MEETINGS_LEFT', 'You have used all your emergency meetings.');
    }
    const now = Date.now();
    if (now < room.emergencyCooldownEndsAt) {
      const waitSec = Math.ceil((room.emergencyCooldownEndsAt - now) / 1000);
      throw new GameActionError('COOLDOWN', `Emergency console recharging (${waitSec}s).`);
    }
    if (room.activeSabotage && room.activeSabotage.expiresAt !== null) {
      throw new GameActionError(
        'SABOTAGE_ACTIVE',
        'Resolve the critical Reactor or O2 emergency before calling a meeting!'
      );
    }
    if (dist(player.x, player.y, EMERGENCY_BUTTON_POS.x, EMERGENCY_BUTTON_POS.y) > 235) {
      throw new GameActionError(
        'OUT_OF_RANGE',
        'Move to the Cafeteria Emergency Briefing Table to call a meeting.'
      );
    }

    player.meetingsLeft -= 1;
    this.startMeeting(room, {
      type: 'emergency',
      callerUid: player.uid,
      callerName: player.displayName,
    });
  }

  private startMeeting(room: InternalRoom, banner: MeetingBanner): void {
    const now = Date.now();
    room.phase = 'meeting';
    room.meetingBanner = banner;
    room.votes.clear();
    room.revoteCandidates = null;
    room.votingUnlockedAt = now + room.settings.discussionSec * 1000;
    room.phaseEndsAt = room.votingUnlockedAt + room.settings.votingSec * 1000;
    room.activeSabotage = null;
    room.bodies = [];
    for (const p of room.players.values()) {
      p.inVentId = null;
      p.vx = 0;
      p.vy = 0;
    }
    this.broadcastRoomState(room);
  }

  castVote(uid: string, targetUid: string): void {
    const { room, player } = this.requireRoomAndPlayer(uid);
    if (room.phase !== 'voting' && room.phase !== 'revote') {
      throw new GameActionError('VOTING_LOCKED', 'Voting is not open yet — wait for discussion timer.');
    }
    if (!player.alive) {
      throw new GameActionError('ELIMINATED', 'Eliminated players cannot vote.');
    }
    if (room.votes.has(uid)) {
      throw new GameActionError('ALREADY_VOTED', 'You have already locked in your vote for this ballot.');
    }

    if (targetUid !== 'skip') {
      const target = room.players.get(targetUid);
      if (!target || !target.alive) {
        throw new GameActionError('INVALID_TARGET', 'You can only vote for an active player.');
      }
      if (room.phase === 'revote' && room.revoteCandidates && !room.revoteCandidates.includes(targetUid)) {
        throw new GameActionError(
          'INVALID_TARGET',
          'In a tie revote, select one of the tied suspects or Skip.'
        );
      }
    }

    room.votes.set(uid, targetUid);

    const aliveCount = Array.from(room.players.values()).filter((p) => p.alive).length;
    if (room.votes.size >= aliveCount) {
      this.tallyVotesAndAdvance(room);
    }
    this.broadcastRoomState(room);
  }

  private tallyVotesAndAdvance(room: InternalRoom): void {
    const counts = new Map<string, number>();
    for (const choice of room.votes.values()) {
      counts.set(choice, (counts.get(choice) || 0) + 1);
    }

    let maxVotes = 0;
    for (const c of counts.values()) {
      if (c > maxVotes) maxVotes = c;
    }

    const topChoices = Array.from(counts.entries())
      .filter(([, c]) => c === maxVotes)
      .map(([k]) => k);

    const voteSnapshot: Record<string, string> = {};
    for (const [voter, choice] of room.votes.entries()) {
      voteSnapshot[voter] = choice;
    }

    const isTie = topChoices.length > 1 || maxVotes === 0;
    const isRevote = room.phase === 'revote';

    if (isTie && !isRevote && maxVotes > 0) {
      const tiedSuspects = topChoices.filter((c) => c !== 'skip');
      if (tiedSuspects.length >= 1) {
        room.phase = 'revote';
        room.revoteCandidates = tiedSuspects;
        room.votes.clear();
        room.phaseEndsAt = Date.now() + REVOTE_SECONDS * 1000;
        room.lastVoteSummary = {
          round: room.round,
          reason:
            room.meetingBanner?.type === 'report'
              ? `Body Reported: ${room.meetingBanner.victimName}`
              : 'Emergency Meeting',
          callerName: room.meetingBanner?.callerName || 'Crew',
          votes: voteSnapshot,
          ejectedUid: null,
          ejectedName: null,
          ejectedRole: null,
          wasTie: true,
        };
        return;
      }
    }

    let ejectedUid: string | null = null;
    let ejectedName: string | null = null;
    let ejectedRole: GameRole | null = null;

    if (!isTie && topChoices[0] !== 'skip') {
      const target = room.players.get(topChoices[0]);
      if (target && target.alive) {
        target.alive = false;
        target.ejectedByVote = true;
        ejectedUid = target.uid;
        ejectedName = target.displayName;
        ejectedRole = room.settings.revealRolesOnEject ? target.role : null;
      }
    }

    const summary: RoundVoteSummary = {
      round: room.round,
      reason:
        room.meetingBanner?.type === 'report'
          ? `Body Reported: ${room.meetingBanner.victimName}`
          : 'Emergency Meeting',
      callerName: room.meetingBanner?.callerName || 'Crew',
      votes: voteSnapshot,
      ejectedUid,
      ejectedName,
      ejectedRole,
      wasTie: isTie,
    };

    room.lastVoteSummary = summary;
    room.votingHistory.push(summary);
    room.phase = 'vote_result';
    room.phaseEndsAt = Date.now() + VOTE_RESULT_MS;
    room.votes.clear();
    room.revoteCandidates = null;
  }

  private checkWinConditions(room: InternalRoom): boolean {
    if (room.phase === 'lobby' || room.phase === 'results') return false;

    const list = Array.from(room.players.values());
    const alivePlayers = list.filter((p) => p.alive);
    const aliveImposters = alivePlayers.filter((p) => p.role === 'imposter');
    const aliveCrew = alivePlayers.filter((p) => p.role !== 'imposter');

    const crewPlayers = list.filter((p) => p.role !== 'imposter');
    const totalTasks = crewPlayers.reduce((sum, p) => sum + p.assignedTasks.length, 0);
    const completedTasks = crewPlayers.reduce((sum, p) => sum + p.tasksCompletedCount, 0);

    if (totalTasks > 0 && completedTasks >= totalTasks) {
      this.finishMatch(room, 'crew', 'All station tasks were completed by the crew.');
      return true;
    }

    const hasImposterInMatch = list.some((p) => p.role === 'imposter');
    if (!hasImposterInMatch) {
      return false;
    }

    if (aliveImposters.length === 0) {
      this.finishMatch(room, 'crew', 'Every Imposter aboard the Skeld Cruiser was eliminated.');
      return true;
    }

    const imposterWinReached =
      crewPlayers.length <= 1
        ? aliveCrew.length === 0
        : aliveImposters.length >= aliveCrew.length;

    if (imposterWinReached) {
      this.finishMatch(
        room,
        'imposter',
        'Imposters gained parity over the remaining active crew.'
      );
      return true;
    }

    return false;
  }

  private finishMatch(room: InternalRoom, winner: 'crew' | 'imposter', winReason: string): void {
    const now = Date.now();
    const list = Array.from(room.players.values());
    const crewPlayers = list.filter((p) => p.role !== 'imposter');
    const totalTasks = crewPlayers.reduce((sum, p) => sum + p.assignedTasks.length, 0);
    const completedTasks = crewPlayers.reduce((sum, p) => sum + p.tasksCompletedCount, 0);

    room.phase = 'results';
    room.phaseEndsAt = null;
    room.votingUnlockedAt = null;
    room.activeSabotage = null;
    room.bodies = [];

    for (const p of list) {
      p.inVentId = null;
      p.vx = 0;
      p.vy = 0;
    }

    room.results = {
      winner,
      winReason,
      durationSec: room.matchStartedAt ? Math.max(1, Math.round((now - room.matchStartedAt) / 1000)) : 0,
      completedTasks,
      totalTasks,
      votingHistory: [...room.votingHistory],
      players: list.map((p) => ({
        uid: p.uid,
        displayName: p.displayName,
        username: p.username,
        avatarUrl: p.avatarUrl,
        suitColorId: p.suitColorId,
        role: p.role || 'crewmate',
        alive: p.alive,
        tasksCompleted: p.tasksCompletedCount,
        tasksTotal: p.assignedTasks.length,
        eliminations: p.eliminationsCount,
        saves: p.savesCount,
        investigations: p.investigationsCount,
      })),
    };

    this.broadcastRoomState(room);
  }

  returnToLobby(uid: string): void {
    const { room } = this.requireRoomAndPlayer(uid);
    if (room.hostUid !== uid) {
      throw new GameActionError('FORBIDDEN', 'Only the host can return the room to the lobby.');
    }
    if (room.phase !== 'results') {
      throw new GameActionError('INVALID_PHASE', 'Can only return to lobby after match results.');
    }

    room.phase = 'lobby';
    room.round = 0;
    room.matchStartedAt = null;
    room.phaseEndsAt = null;
    room.votingUnlockedAt = null;
    room.doors = createInitialDoorsState();
    room.bodies = [];
    room.activeSabotage = null;
    room.meetingBanner = null;
    room.votes.clear();
    room.revoteCandidates = null;
    room.lastVoteSummary = null;
    room.votingHistory = [];
    room.chatMessages = [];
    room.spectatorMessages = [];
    room.results = null;

    for (const p of room.players.values()) {
      p.ready = p.uid === room.hostUid;
      p.alive = true;
      p.ejectedByVote = false;
      p.role = null;
      p.x = PLAYER_SPAWN_X;
      p.y = PLAYER_SPAWN_Y;
      p.vx = 0;
      p.vy = 0;
      p.facing = 0;
      p.inVentId = null;
      p.assignedTasks = [];
      p.tasksCompletedCount = 0;
      p.detectiveUsedThisRound = false;
      p.detectiveClues = [];
      p.doctorUsedThisRound = false;
      p.doctorProtectedUid = null;
      p.doctorLastProtectedUid = null;
      p.doctorPrivateNotices = [];
    }

    this.broadcastRoomState(room);
  }

  sendChatMessage(
    uid: string,
    rawText: string,
    _channelReq?: 'lobby' | 'meeting' | 'spectator'
  ): void {
    const { room, player } = this.requireRoomAndPlayer(uid);
    const clean = filterInGameText(rawText);
    if (!clean) return;

    const now = Date.now();
    player.chatTimestamps = player.chatTimestamps.filter((t) => now - t < 10_000);
    if (player.chatTimestamps.length >= 6) {
      throw new GameActionError(
        'RATE_LIMITED',
        'Slow down — please wait a few seconds before sending another message.'
      );
    }
    player.chatTimestamps.push(now);

    let channel: 'lobby' | 'meeting' | 'spectator' = 'meeting';
    if (room.phase === 'lobby' || room.phase === 'results') {
      channel = 'lobby';
    } else if (!player.alive) {
      channel = 'spectator';
    } else if (
      room.phase === 'meeting' ||
      room.phase === 'voting' ||
      room.phase === 'revote' ||
      room.phase === 'vote_result'
    ) {
      channel = 'meeting';
    } else {
      throw new GameActionError(
        'CHAT_RESTRICTED',
        'Active players can only chat in the lobby or during Emergency Meetings.'
      );
    }

    const msg: GameChatMessage = {
      id: crypto.randomUUID(),
      senderUid: player.uid,
      senderName: player.displayName,
      senderAvatar: player.avatarUrl,
      suitColorId: player.suitColorId,
      channel,
      text: clean,
      createdAt: now,
    };

    if (channel === 'spectator') {
      room.spectatorMessages.push(msg);
      if (room.spectatorMessages.length > 80) room.spectatorMessages.shift();
    } else {
      room.chatMessages.push(msg);
      if (room.chatMessages.length > 100) room.chatMessages.shift();
    }

    this.broadcastRoomState(room);
  }

  private projectClientState(room: InternalRoom, viewerUid: string): ClientGameState {
    const viewer = room.players.get(viewerUid);
    const list = Array.from(room.players.values());
    const crewPlayers = list.filter((p) => p.role !== 'imposter');
    const totalCrewTasks = crewPlayers.reduce((s, p) => s + p.assignedTasks.length, 0);
    const completedCrewTasks = crewPlayers.reduce((s, p) => s + p.tasksCompletedCount, 0);

    const commsSabotaged = room.activeSabotage?.type === 'comms';

    const playersPublic: GamePlayerPublic[] = list.map((p) => {
      const isSelf = p.uid === viewerUid;
      const hiddenInVent = Boolean(p.inVentId) && !isSelf;
      const canSeePosition =
        !hiddenInVent && (p.alive || (viewer && !viewer.alive) || room.phase === 'results');
      const showRole =
        room.phase === 'results' ||
        (p.ejectedByVote && room.settings.revealRolesOnEject) ||
        (viewer?.role === 'imposter' && p.role === 'imposter') ||
        isSelf;

      return {
        uid: p.uid,
        username: p.username,
        displayName: p.displayName,
        avatarUrl: p.avatarUrl,
        suitColorId: p.suitColorId,
        ready: p.ready,
        connected: p.connected,
        alive: p.alive,
        x: canSeePosition ? p.x : -999,
        y: canSeePosition ? p.y : -999,
        vx: canSeePosition ? p.vx : 0,
        vy: canSeePosition ? p.vy : 0,
        facing: canSeePosition ? p.facing : 0,
        inVentId: isSelf ? p.inVentId : null,
        meetingsLeft: p.meetingsLeft,
        tasksCompletedCount: p.tasksCompletedCount,
        tasksTotalCount: p.assignedTasks.length,
        revealedRole: showRole && p.role ? p.role : undefined,
      };
    });

    const fellowImposters =
      viewer?.role === 'imposter'
        ? list
            .filter((p) => p.role === 'imposter' && p.uid !== viewerUid)
            .map((p) => ({ uid: p.uid, displayName: p.displayName }))
        : [];

    const canSeeSpectator = Boolean((viewer && !viewer.alive) || room.phase === 'results');

    const doorsOpen: Record<string, boolean> = {};
    for (const [id, st] of Object.entries(room.doors)) {
      doorsOpen[id] = st.isOpen;
    }

    return {
      roomId: room.roomId,
      code: room.code,
      roomName: room.roomName,
      visibility: room.visibility,
      hostUid: room.hostUid,
      phase: room.phase,
      round: room.round,
      phaseEndsAt: room.phaseEndsAt,
      votingUnlockedAt: room.votingUnlockedAt,
      emergencyCooldownEndsAt: room.emergencyCooldownEndsAt,
      settings: { ...room.settings },
      players: playersPublic,
      bodies: room.bodies.map((b) => ({ ...b })),
      doorsOpen,
      activeSabotage: room.activeSabotage ? { ...room.activeSabotage } : null,
      totalCrewTasks: commsSabotaged ? 0 : totalCrewTasks,
      completedCrewTasks: commsSabotaged ? 0 : completedCrewTasks,
      meetingBanner: room.meetingBanner ? { ...room.meetingBanner } : null,
      votedUids: Array.from(room.votes.keys()),
      lastVoteSummary: room.lastVoteSummary ? { ...room.lastVoteSummary } : null,
      chatMessages: [...room.chatMessages],
      spectatorMessages: canSeeSpectator ? [...room.spectatorMessages] : [],
      results: room.results,
      privateState: {
        myRole: viewer?.role || null,
        fellowImposters,
        assignedTasks: viewer ? viewer.assignedTasks.map((t) => ({ ...t })) : [],
        killCooldownEndsAt: viewer?.role === 'imposter' ? viewer.killCooldownEndsAt : 0,
        sabotageCooldownEndsAt: viewer?.role === 'imposter' ? viewer.sabotageCooldownEndsAt : 0,
        detectiveUsedThisRound: viewer?.detectiveUsedThisRound || false,
        detectiveClues: viewer?.role === 'detective' ? [...viewer.detectiveClues] : [],
        doctorUsedThisRound: viewer?.doctorUsedThisRound || false,
        doctorProtectedUid: viewer?.role === 'doctor' ? viewer.doctorProtectedUid : null,
        doctorLastProtectedUid: viewer?.role === 'doctor' ? viewer.doctorLastProtectedUid : null,
        doctorPrivateNotices: viewer?.role === 'doctor' ? [...viewer.doctorPrivateNotices] : [],
        myVote: room.votes.get(viewerUid) || null,
      },
      serverTime: Date.now(),
    };
  }
}
