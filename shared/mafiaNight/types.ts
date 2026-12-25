/**
 * Shared types for MAFIAnight (Blackwood Estate Social Deduction).
 * STRICT SEPARATION: Public state types NEVER contain secret faction/role fields.
 */

export type Faction = 'circle' | 'resistance' | 'independent';

export type RoomVisibility = 'public' | 'private';

export type PlayerStatus = 'active' | 'captured' | 'eliminated' | 'disconnected';

export type GamePhase =
  | 'lobby'
  | 'role_reveal'
  | 'cinematic_intro'
  | 'playing'
  | 'meeting'
  | 'capture_event'
  | 'ended';

export type AnimationState =
  | 'idle'
  | 'walking'
  | 'running'
  | 'turning'
  | 'interacting'
  | 'sitting'
  | 'talking'
  | 'reacting'
  | 'eliminated';

export type RoomId =
  | 'entrance'
  | 'grand_hall'
  | 'council_room'
  | 'library'
  | 'private_lounge'
  | 'chairmans_office'
  | 'dining_hall'
  | 'kitchen'
  | 'financial_office'
  | 'operations_room'
  | 'basement_archive'
  | 'secret_passage'
  | 'garden';

export type ChatChannel = 'public' | 'private' | 'resistance' | 'meeting';

export type NegotiationTopic =
  | 'join_resistance'
  | 'protect_player'
  | 'share_info'
  | 'temporary_alliance'
  | 'future_advantage'
  | 'request_protection'
  | 'secret_deal';

export type MissionStatus = 'locked' | 'available' | 'in_progress' | 'completed' | 'disrupted';

export interface PlayerTransform {
  x: number;
  y: number;
  z: number;
  yaw: number;
  anim: AnimationState;
}

/**
 * Safe public player view broadcast to everyone in the room.
 * NEVER includes faction, role, defection status, or private mission progress.
 */
export interface PublicPlayerState {
  id: string;
  orbitUid?: string;
  avatarUrl?: string;
  name: string;
  characterId: string;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  status: PlayerStatus;
  currentRoom: RoomId;
  transform: PlayerTransform;
  seatIndex: number | null;
  isChairman?: boolean;
}

export interface MissionDefinition {
  id: string;
  code: string;
  faction: 'circle' | 'resistance';
  title: string;
  description: string;
  roomId: RoomId;
  interactableId: string;
  stage: number; // 1 = available immediately, 2+ = unlocked after prior stage completions
  durationMs: number;
  shared: boolean;
  type: 'secure' | 'verify' | 'investigate' | 'disrupt' | 'recruit' | 'final';
}

export interface PlayerMissionState extends MissionDefinition {
  status: MissionStatus;
  progress: number; // 0..100
  completedBy?: string; // player name only for authorized faction view
}

/**
 * Strictly private knowledge sent ONLY to the owning player's WebSocket.
 */
export interface PrivateKnowledgeState {
  faction: Faction;
  startingFaction: Faction;
  isDefector: boolean;
  defectionCondition?: 'accepted' | 'conditional' | 'rejected';
  /** Known faction identities permitted by game rules & revealed events */
  knownPlayers: Array<{
    playerId: string;
    faction: Faction;
    reason: 'resistance_partner' | 'starting_independent' | 'recruited' | 'defector_intel' | 'investigation' | 'confession';
  }>;
  /** Empty array for Independents — Independents NEVER have assigned missions */
  missions: PlayerMissionState[];
  /** Only populated for authorized Resistance members */
  resistanceEliminationCharges: number;
  /** Pending private recruitment offer (for Independent receiving it) */
  incomingRecruitment?: RecruitmentOffer;
  /** Tracked private recruitment offers sent by Resistance */
  sentRecruitments: RecruitmentOffer[];
  /** Active capture decision if this player is the captured Resistance member */
  capturePrompt?: CaptureEventPublicView;
  /** Authorized Circle capture proposal view */
  circleCaptureDecision?: CircleCaptureDecisionView;
  /** Faction progress bar (visible only to that faction) */
  factionProgress: number; // 0..100
  /** True only for Victor Black, Permanent Chairman of the Canada Organisation & Circles */
  isChairman: boolean;
  /** True when an Independent has been recruited by the Resistance */
  isRecruitedIndependent: boolean;
  /** True when player holds active Resistance/Recruited Independent elimination authority */
  canEliminate: boolean;
  /** Server epoch ms when elimination ability finishes recharging (0 if ready) */
  eliminationCooldownEndsAt: number;
}

export interface RecruitmentOffer {
  id: string;
  fromPlayerId: string;
  fromPlayerName: string;
  toPlayerId: string;
  toPlayerName: string;
  message: string;
  status: 'pending' | 'accepted' | 'refused' | 'cancelled';
  createdAt: number;
}

export interface CaptureEventPublicView {
  id: string;
  capturedPlayerId: string;
  capturedPlayerName: string;
  expiresAt: number;
  stage: 'awaiting_captive' | 'awaiting_circle' | 'resolved';
}

export interface CircleCaptureDecisionView {
  eventId: string;
  capturedPlayerId: string;
  capturedPlayerName: string;
  offeredDefection: boolean;
  revealedPartnerId?: string;
  revealedPartnerName?: string;
  votes: Record<string, 'accept' | 'conditional' | 'reject'>;
  expiresAt: number;
}

export interface ChatMessage {
  id: string;
  channel: ChatChannel;
  senderId: string;
  senderName: string;
  recipientId?: string; // only for 'private' channel
  topic?: NegotiationTopic;
  text: string;
  timestamp: number;
  system?: boolean;
}

export interface MeetingState {
  id: string;
  initiatorId: string;
  initiatorName: string;
  reason: string;
  startedAt: number;
  discussionEndsAt: number;
  votingEndsAt: number;
  stage: 'discussion' | 'voting' | 'result';
  eligibleVoterIds: string[];
  votedPlayerIds: string[]; // NEVER exposes who voted for whom until result
  accusations: Array<{ fromId: string; fromName: string; targetId: string; targetName: string; note: string }>;
  result?: {
    eliminatedPlayerId: string | null;
    eliminatedPlayerName: string | null;
    isTie: boolean;
    tallies: Array<{ targetId: string | null; targetName: string; count: number }>;
  };
}

export interface RevealedPlayerResult {
  id: string;
  name: string;
  characterId: string;
  startingFaction: Faction;
  finalFaction: Faction;
  isDefector: boolean;
  defectionCondition?: 'accepted' | 'conditional' | 'rejected';
  status: PlayerStatus;
  won: boolean;
  personalOutcome: string;
  missionsCompleted: number;
  isChairman?: boolean;
  isRecruitedIndependent?: boolean;
}

export interface MatchEventLogItem {
  id: string;
  timestamp: number;
  type: 'meeting' | 'elimination' | 'capture' | 'defection' | 'recruitment' | 'mission' | 'exposure' | 'match_start' | 'match_end';
  text: string;
}

export interface MatchResult {
  winningFaction: 'circle' | 'resistance' | 'draw';
  winReason: string;
  independentWinners: string[]; // player names who survived unrecruited
  players: RevealedPlayerResult[];
  timeline: MatchEventLogItem[];
  endedAt: number;
}

export interface DoorState {
  id: string;
  isOpen: boolean;
  locked: boolean;
  requiresUnlock?: 'archive';
}

export interface RoomSettings {
  matchDurationMin: number;
  meetingDiscussionSec: number;
  meetingVotingSec: number;
}

export interface BicycleSyncState {
  loopProgress: number;
  speedMps: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  steerAngle?: number;
  leanAngle?: number;
  distance?: number;
  mode?: 'parked' | 'auto' | 'ridden';
  riderId?: string | null;
  riderName?: string | null;
  serverTimeMs: number;
}

export type KitchenTargetId =
  | 'kitchen_lights'
  | 'kitchen_fridge'
  | 'kitchen_cabinets'
  | 'kitchen_tap'
  | 'kitchen_stove'
  | 'kitchen_microwave'
  | 'kitchen_kettle'
  | 'kitchen_toaster'
  | 'kitchen_dishwasher'
  | 'kitchen_purifier';

export interface KitchenState {
  lightsOn: boolean;
  fridgeOpen: boolean;
  cabinetsOpen: boolean;
  tapOn: boolean;
  stoveOn: boolean;
  microwaveOn: boolean;
  kettleOn: boolean;
  toasterOn: boolean;
  dishwasherOn: boolean;
  purifierOn: boolean;
}

export type BathroomTargetId =
  | 'bathroom_lights'
  | 'bathroom_tub'
  | 'bathroom_tub_water'
  | 'bathroom_shower'
  | 'bathroom_shower_water'
  | 'bathroom_sink'
  | 'bathroom_toilet';

export interface BathroomState {
  lightsOn: boolean;
  tubWaterOn: boolean;
  showerWaterOn: boolean;
  sinkTapOn: boolean;
  tubOccupantId: string | null;
  showerOccupantId: string | null;
  toiletFlushedAt: number;
}

export type GardenCategoryId =
  | 'trees'
  | 'flowers'
  | 'plants'
  | 'grass'
  | 'bushes'
  | 'furniture'
  | 'pathways'
  | 'fountains'
  | 'lights'
  | 'decorations';

export type GardenTimeOfDay = 'day' | 'dusk' | 'night';

export type GardenLayoutPresetId =
  | 'luxury_estate'
  | 'botanical_park'
  | 'moonlight_courtyard'
  | 'blank_lawn';

export interface GardenPlacedItem {
  id: string;
  catalogId: string;
  category: GardenCategoryId;
  x: number;
  z: number;
  rotY: number;
  scale: number;
  placedBy?: string;
  updatedAt: number;
}

export interface GardenJobProgress {
  jobId: string;
  status: 'available' | 'active' | 'completed';
  currentCount: number;
  targetCount: number;
  acceptedBy?: string;
  claimed?: boolean;
  completedAt?: number;
}

export interface GardenSavedDesign {
  id: string;
  name: string;
  savedBy: string;
  savedAt: number;
  lighting: GardenTimeOfDay;
  items: GardenPlacedItem[];
}

export interface GardenState {
  lighting: GardenTimeOfDay;
  layoutPresetId: GardenLayoutPresetId;
  activeLayoutName: string;
  items: GardenPlacedItem[];
  jobs: GardenJobProgress[];
  points: number;
  badges: string[];
  savedDesigns: GardenSavedDesign[];
}

export interface RoomPublicState {
  code: string;
  name: string;
  visibility: RoomVisibility;
  hostId: string;
  phase: GamePhase;
  requiredPlayers: number;
  players: PublicPlayerState[];
  doors: DoorState[];
  archiveUnlocked: boolean;
  matchTimerRemainingSec: number;
  meeting: MeetingState | null;
  activeCapture: CaptureEventPublicView | null;
  result: MatchResult | null;
  publicEvents: MatchEventLogItem[];
  mutedVoice?: boolean;
  settings: RoomSettings;
  bicycle?: BicycleSyncState;
  kitchen?: KitchenState;
  bathroom?: BathroomState;
  garden?: GardenState;
}

export interface PublicRoomSummary {
  code: string;
  name: string;
  visibility: RoomVisibility;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  phase: GamePhase;
}

export interface FullClientSnapshot {
  selfId: string;
  room: RoomPublicState;
  privateState: PrivateKnowledgeState | null;
  messages: ChatMessage[];
}

export interface ServerErrorPayload {
  code: string;
  message: string;
}

// Client -> Server WebSocket messages
export type ClientMessage =
  | { type: 'auth:reconnect'; token: string; roomCode: string }
  | {
      type: 'room:create';
      roomName: string;
      visibility?: RoomVisibility;
      name: string;
      characterId?: string;
      orbitUid?: string;
      avatarUrl?: string;
    }
  | { type: 'room:join'; roomCode: string; name: string; characterId?: string; orbitUid?: string; avatarUrl?: string }
  | { type: 'room:leave' }
  | { type: 'room:select_character'; characterId: string }
  | { type: 'room:set_ready'; ready: boolean }
  | { type: 'room:update_settings'; settings: Partial<RoomSettings> }
  | { type: 'room:kick'; targetPlayerId: string }
  | { type: 'room:start_match' }
  | { type: 'room:return_lobby' }
  | { type: 'intro:skip' }
  | { type: 'move:update'; x: number; y: number; z: number; yaw: number; anim: AnimationState }
  | { type: 'bicycle:mount' }
  | { type: 'bicycle:dismount'; x: number; z: number; yaw: number }
  | {
      type: 'bicycle:control';
      x: number;
      y: number;
      z: number;
      yaw: number;
      speedMps: number;
      steerAngle: number;
      leanAngle: number;
      distance: number;
    }
  | { type: 'door:toggle'; doorId: string }
  | { type: 'kitchen:toggle'; targetId: KitchenTargetId }
  | { type: 'bathroom:toggle'; targetId: BathroomTargetId }
  | {
      type: 'garden:place';
      id?: string;
      catalogId: string;
      x: number;
      z: number;
      rotY: number;
      scale?: number;
    }
  | {
      type: 'garden:update';
      id: string;
      x?: number;
      z?: number;
      rotY?: number;
      scale?: number;
    }
  | { type: 'garden:remove'; id: string }
  | { type: 'garden:undo' }
  | { type: 'garden:redo' }
  | { type: 'garden:clear' }
  | { type: 'garden:set_lighting'; lighting: GardenTimeOfDay }
  | { type: 'garden:apply_layout'; presetId: GardenLayoutPresetId }
  | { type: 'garden:save_design'; name: string }
  | { type: 'garden:load_design'; designId: string }
  | { type: 'garden:job_accept'; jobId: string }
  | { type: 'garden:job_claim'; jobId: string }
  | { type: 'interact:object'; interactableId: string }
  | { type: 'mission:complete'; missionId: string }
  | { type: 'chat:send'; channel: ChatChannel; text: string; recipientId?: string; topic?: NegotiationTopic }
  | { type: 'recruitment:invite'; targetPlayerId: string; message: string }
  | { type: 'recruitment:respond'; offerId: string; accept: boolean }
  | { type: 'recruitment:eliminate_refuser'; targetPlayerId: string }
  | { type: 'player:eliminate'; targetPlayerId: string }
  | { type: 'capture:initiate'; targetPlayerId: string }
  | { type: 'capture:respond'; eventId: string; choice: 'loyal' | 'defect' }
  | { type: 'capture:circle_vote'; eventId: string; decision: 'accept' | 'conditional' | 'reject' }
  | { type: 'meeting:call'; reason: string }
  | { type: 'meeting:accuse'; targetPlayerId: string; note: string }
  | { type: 'meeting:vote'; targetPlayerId: string | 'skip' }
  | { type: 'player:confess_faction'; recipientId?: string }
  | { type: 'seat:toggle'; seatIndex: number | null }
  | { type: 'ping' };

// Server -> Client WebSocket messages
export type ServerMessage =
  | { type: 'auth:session'; token: string; selfId: string; roomCode: string }
  | { type: 'snapshot'; data: FullClientSnapshot }
  | { type: 'room:updated'; room: RoomPublicState }
  | { type: 'private:updated'; privateState: PrivateKnowledgeState }
  | { type: 'player:moved'; playerId: string; transform: PlayerTransform; currentRoom: RoomId }
  | { type: 'door:updated'; door: DoorState }
  | { type: 'kitchen:updated'; kitchen: KitchenState; targetId?: KitchenTargetId }
  | { type: 'bathroom:updated'; bathroom: BathroomState; targetId?: BathroomTargetId; actorId?: string }
  | {
      type: 'garden:updated';
      garden: GardenState;
      actorName?: string;
      action?: string;
      canUndo?: boolean;
      canRedo?: boolean;
    }
  | { type: 'chat:message'; message: ChatMessage }
  | { type: 'notification'; level: 'info' | 'warning' | 'urgent'; title: string; body: string }
  | { type: 'elimination:sequence'; playerId: string; playerName: string; reason: string }
  | { type: 'kicked'; reason: string }
  | { type: 'bicycle:sync'; bicycle: BicycleSyncState }
  | { type: 'error'; error: ServerErrorPayload }
  | { type: 'pong' };
