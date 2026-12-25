import crypto from 'crypto';

export type LiveRoomMode = 'audio_video' | 'audio_only';
export type LiveRoomVisibility = 'public' | 'private';
export type LiveSpeakingMode = 'open' | 'moderated';
export type LiveParticipantRole = 'host' | 'moderator' | 'participant';

export interface LiveParticipant {
  uid: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  role: LiveParticipantRole;
  canSpeak: boolean;
  hostMuted: boolean;
  micMuted: boolean;
  camEnabled: boolean;
  audioOnly: boolean;
  handRaised: boolean;
  connectionState: 'connected' | 'reconnecting';
  joinedAt: number;
}

export interface LiveRoomChatMessage {
  id: string;
  roomId: string;
  senderUid: string;
  senderName: string;
  senderUsername: string;
  text: string;
  kind?: 'chat' | 'system';
  createdAt: number;
}

export interface PublicLiveRoomSummary {
  id: string;
  title: string;
  topic: string;
  mode: LiveRoomMode;
  visibility: 'public';
  speakingMode: LiveSpeakingMode;
  hostUid: string;
  hostName: string;
  hostUsername: string;
  hostAvatar: string;
  participantCount: number;
  participants: Array<{
    uid: string;
    displayName: string;
    username: string;
    avatarUrl: string;
    role: LiveParticipantRole;
  }>;
  createdAt: number;
}

export interface LiveRoomStateSnapshot {
  id: string;
  title: string;
  topic: string;
  mode: LiveRoomMode;
  visibility: LiveRoomVisibility;
  speakingMode: LiveSpeakingMode;
  /** Only populated for host and moderators of a private room. */
  inviteCode?: string;
  hostUid: string;
  hostName: string;
  hostUsername: string;
  hostAvatar: string;
  createdAt: number;
  participants: LiveParticipant[];
  recentChat: LiveRoomChatMessage[];
}

interface InternalLiveRoom {
  id: string;
  title: string;
  topic: string;
  mode: LiveRoomMode;
  visibility: LiveRoomVisibility;
  speakingMode: LiveSpeakingMode;
  inviteCode: string | null;
  hostUid: string;
  hostName: string;
  hostUsername: string;
  hostAvatar: string;
  createdAt: number;
  participants: Map<string, LiveParticipant>;
  bannedUids: Set<string>;
  recentChat: LiveRoomChatMessage[];
}

export interface LiveEngineCallbacks {
  sendToUser: (uid: string, event: string, payload: unknown) => void;
  broadcastRoomList: (rooms: PublicLiveRoomSummary[]) => void;
}

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INVITE_CODE_LENGTH = 8;
const MAX_ROOM_PARTICIPANTS = 24;
const RECONNECT_GRACE_MS = 25_000;
const CODE_ATTEMPT_WINDOW_MS = 60_000;
const MAX_FAILED_CODE_ATTEMPTS = 8;

export function normalizeInviteCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

function timingSafeCodeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export class LiveRoomsEngine {
  private rooms = new Map<string, InternalLiveRoom>();
  private inviteCodeIndex = new Map<string, string>(); // normalized code -> roomId
  private userRoomMap = new Map<string, string>();
  private disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private failedCodeAttempts = new Map<string, { count: number; resetAt: number }>();
  private callbacks: LiveEngineCallbacks;

  constructor(callbacks: LiveEngineCallbacks) {
    this.callbacks = callbacks;
  }

  private generateUniqueInviteCode(): string {
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const bytes = crypto.randomBytes(INVITE_CODE_LENGTH);
      let code = '';
      for (let i = 0; i < INVITE_CODE_LENGTH; i += 1) {
        code += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
      }
      if (!this.inviteCodeIndex.has(code)) {
        return code;
      }
    }
    return crypto.randomBytes(5).toString('hex').toUpperCase().slice(0, 10);
  }

  private clearDisconnectTimer(uid: string): void {
    const timer = this.disconnectTimers.get(uid);
    if (timer) {
      clearTimeout(timer);
      this.disconnectTimers.delete(uid);
    }
  }

  private recordFailedCodeAttempt(uid: string): void {
    const now = Date.now();
    const curr = this.failedCodeAttempts.get(uid);
    if (!curr || now > curr.resetAt) {
      this.failedCodeAttempts.set(uid, { count: 1, resetAt: now + CODE_ATTEMPT_WINDOW_MS });
      return;
    }
    curr.count += 1;
  }

  private isCodeRateLimited(uid: string): boolean {
    const curr = this.failedCodeAttempts.get(uid);
    if (!curr) return false;
    if (Date.now() > curr.resetAt) {
      this.failedCodeAttempts.delete(uid);
      return false;
    }
    return curr.count >= MAX_FAILED_CODE_ATTEMPTS;
  }

  private pushSystemMessage(room: InternalLiveRoom, text: string): void {
    const message: LiveRoomChatMessage = {
      id: `lsys_${crypto.randomBytes(5).toString('hex')}`,
      roomId: room.id,
      senderUid: 'system',
      senderName: 'ORBIT Live',
      senderUsername: 'system',
      text,
      kind: 'system',
      createdAt: Date.now(),
    };
    room.recentChat.push(message);
    if (room.recentChat.length > 80) {
      room.recentChat = room.recentChat.slice(-80);
    }
    for (const peer of room.participants.values()) {
      this.callbacks.sendToUser(peer.uid, 'live:chat', message);
    }
  }

  private toSummary(room: InternalLiveRoom): PublicLiveRoomSummary {
    const participants = Array.from(room.participants.values()).map((p) => ({
      uid: p.uid,
      displayName: p.displayName,
      username: p.username,
      avatarUrl: p.avatarUrl,
      role: p.role,
    }));
    return {
      id: room.id,
      title: room.title,
      topic: room.topic,
      mode: room.mode,
      visibility: 'public',
      speakingMode: room.speakingMode,
      hostUid: room.hostUid,
      hostName: room.hostName,
      hostUsername: room.hostUsername,
      hostAvatar: room.hostAvatar,
      participantCount: room.participants.size,
      participants,
      createdAt: room.createdAt,
    };
  }

  private toSnapshotForUser(room: InternalLiveRoom, viewerUid: string): LiveRoomStateSnapshot {
    const viewer = room.participants.get(viewerUid);
    const canSeeCode =
      room.visibility === 'private' &&
      Boolean(room.inviteCode) &&
      (viewer?.role === 'host' || viewer?.role === 'moderator');

    return {
      id: room.id,
      title: room.title,
      topic: room.topic,
      mode: room.mode,
      visibility: room.visibility,
      speakingMode: room.speakingMode,
      ...(canSeeCode && room.inviteCode ? { inviteCode: room.inviteCode } : {}),
      hostUid: room.hostUid,
      hostName: room.hostName,
      hostUsername: room.hostUsername,
      hostAvatar: room.hostAvatar,
      createdAt: room.createdAt,
      participants: Array.from(room.participants.values()),
      recentChat: room.recentChat.slice(-50),
    };
  }

  public getPublicRooms(): PublicLiveRoomSummary[] {
    return Array.from(this.rooms.values())
      .filter((r) => r.visibility === 'public' && r.participants.size > 0)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((r) => this.toSummary(r));
  }

  private emitRoomState(room: InternalLiveRoom): void {
    for (const p of room.participants.values()) {
      this.callbacks.sendToUser(
        p.uid,
        'live:room_state',
        this.toSnapshotForUser(room, p.uid)
      );
    }
  }

  private requireModerator(actorUid: string): {
    room: InternalLiveRoom;
    actor: LiveParticipant;
  } {
    const roomId = this.userRoomMap.get(actorUid);
    if (!roomId) {
      throw new Error('You are not currently inside a live room.');
    }
    const room = this.rooms.get(roomId);
    if (!room) {
      throw new Error('Live room not found or has ended.');
    }
    const actor = room.participants.get(actorUid);
    if (!actor || (actor.role !== 'host' && actor.role !== 'moderator')) {
      throw new Error('Only the room host or a moderator can perform this action.');
    }
    return { room, actor };
  }

  private deleteRoomInternal(room: InternalLiveRoom): void {
    if (room.inviteCode) {
      this.inviteCodeIndex.delete(room.inviteCode);
    }
    this.rooms.delete(room.id);
  }

  public getUserActiveRoomSnapshot(uid: string): LiveRoomStateSnapshot | null {
    const roomId = this.userRoomMap.get(uid);
    if (!roomId) return null;
    const room = this.rooms.get(roomId);
    if (!room || !room.participants.has(uid)) return null;
    return this.toSnapshotForUser(room, uid);
  }

  public createRoom(params: {
    uid: string;
    displayName: string;
    username: string;
    avatarUrl: string;
    title: string;
    topic?: string;
    mode?: LiveRoomMode;
    visibility?: LiveRoomVisibility;
    speakingMode?: LiveSpeakingMode;
    micMuted?: boolean;
    camEnabled?: boolean;
    audioOnly?: boolean;
  }): LiveRoomStateSnapshot {
    const cleanTitle = params.title.trim().slice(0, 64) || `${params.displayName}'s Live Room`;
    const cleanTopic = (params.topic || '').trim().slice(0, 80) || 'Open Conversation';
    const mode: LiveRoomMode = params.mode === 'audio_only' ? 'audio_only' : 'audio_video';
    const visibility: LiveRoomVisibility = params.visibility === 'private' ? 'private' : 'public';
    const speakingMode: LiveSpeakingMode =
      params.speakingMode === 'moderated' ? 'moderated' : 'open';

    // Remove user cleanly from any previous room first
    this.leaveRoom(params.uid);

    const id = `live_${crypto.randomBytes(6).toString('hex')}`;
    const inviteCode = visibility === 'private' ? this.generateUniqueInviteCode() : null;

    const room: InternalLiveRoom = {
      id,
      title: cleanTitle,
      topic: cleanTopic,
      mode,
      visibility,
      speakingMode,
      inviteCode,
      hostUid: params.uid,
      hostName: params.displayName,
      hostUsername: params.username,
      hostAvatar: params.avatarUrl,
      createdAt: Date.now(),
      participants: new Map(),
      bannedUids: new Set(),
      recentChat: [],
    };

    const audioOnly = mode === 'audio_only' || Boolean(params.audioOnly);
    room.participants.set(params.uid, {
      uid: params.uid,
      displayName: params.displayName,
      username: params.username,
      avatarUrl: params.avatarUrl,
      role: 'host',
      canSpeak: true,
      hostMuted: false,
      micMuted: Boolean(params.micMuted),
      camEnabled: audioOnly ? false : params.camEnabled !== false,
      audioOnly,
      handRaised: false,
      connectionState: 'connected',
      joinedAt: Date.now(),
    });

    this.rooms.set(id, room);
    if (inviteCode) {
      this.inviteCodeIndex.set(inviteCode, id);
    }
    this.userRoomMap.set(params.uid, id);

    const snapshot = this.toSnapshotForUser(room, params.uid);
    this.callbacks.sendToUser(params.uid, 'live:room_state', snapshot);
    if (visibility === 'public') {
      this.callbacks.broadcastRoomList(this.getPublicRooms());
    }
    return snapshot;
  }

  public joinRoomByCode(params: {
    inviteCode: string;
    uid: string;
    displayName: string;
    username: string;
    avatarUrl: string;
    micMuted?: boolean;
    camEnabled?: boolean;
    audioOnly?: boolean;
  }): LiveRoomStateSnapshot {
    if (this.isCodeRateLimited(params.uid)) {
      throw new Error('Too many invalid room code attempts. Please wait a minute and try again.');
    }
    const cleanCode = normalizeInviteCode(params.inviteCode);
    if (cleanCode.length < 4) {
      this.recordFailedCodeAttempt(params.uid);
      throw new Error('Please enter a valid invitation code.');
    }
    const roomId = this.inviteCodeIndex.get(cleanCode);
    if (!roomId) {
      this.recordFailedCodeAttempt(params.uid);
      throw new Error('Invalid or expired private room invitation code.');
    }
    const room = this.rooms.get(roomId);
    if (!room || !room.inviteCode || !timingSafeCodeMatch(room.inviteCode, cleanCode)) {
      this.recordFailedCodeAttempt(params.uid);
      throw new Error('Invalid or expired private room invitation code.');
    }

    this.failedCodeAttempts.delete(params.uid);
    return this.joinRoom({
      roomId: room.id,
      inviteCode: cleanCode,
      uid: params.uid,
      displayName: params.displayName,
      username: params.username,
      avatarUrl: params.avatarUrl,
      micMuted: params.micMuted,
      camEnabled: params.camEnabled,
      audioOnly: params.audioOnly,
    });
  }

  public joinRoom(params: {
    roomId: string;
    inviteCode?: string;
    uid: string;
    displayName: string;
    username: string;
    avatarUrl: string;
    micMuted?: boolean;
    camEnabled?: boolean;
    audioOnly?: boolean;
  }): LiveRoomStateSnapshot {
    const room = this.rooms.get(params.roomId);
    if (!room) {
      throw new Error('Live room not found or has ended.');
    }

    const alreadyInRoom = room.participants.get(params.uid);

    // Strictly enforce private room access control
    if (room.visibility === 'private' && !alreadyInRoom) {
      if (this.isCodeRateLimited(params.uid)) {
        throw new Error('Too many invalid room code attempts. Please wait a minute and try again.');
      }
      const cleanCode = normalizeInviteCode(params.inviteCode || '');
      if (!room.inviteCode || !cleanCode || !timingSafeCodeMatch(room.inviteCode, cleanCode)) {
        this.recordFailedCodeAttempt(params.uid);
        throw new Error('This is a private room. A valid invitation code is required to join.');
      }
      this.failedCodeAttempts.delete(params.uid);
    }

    if (room.bannedUids.has(params.uid)) {
      throw new Error('You were removed from this room by the host and cannot rejoin.');
    }

    if (!alreadyInRoom && room.participants.size >= MAX_ROOM_PARTICIPANTS) {
      throw new Error(`This room has reached its limit of ${MAX_ROOM_PARTICIPANTS} participants.`);
    }

    const previousRoomId = this.userRoomMap.get(params.uid);
    if (previousRoomId && previousRoomId !== params.roomId) {
      this.leaveRoom(params.uid);
    }

    this.clearDisconnectTimer(params.uid);

    const audioOnly = room.mode === 'audio_only' || Boolean(params.audioOnly);

    let participant: LiveParticipant;
    if (alreadyInRoom) {
      // Preserve role & moderation permissions on reconnect!
      const isAllowed = alreadyInRoom.canSpeak && !alreadyInRoom.hostMuted;
      participant = {
        ...alreadyInRoom,
        displayName: params.displayName,
        username: params.username,
        avatarUrl: params.avatarUrl,
        micMuted: isAllowed ? Boolean(params.micMuted) : true,
        camEnabled: audioOnly ? false : params.camEnabled !== false,
        audioOnly,
        connectionState: 'connected',
      };
    } else {
      const canSpeakDefault = room.speakingMode === 'open';
      participant = {
        uid: params.uid,
        displayName: params.displayName,
        username: params.username,
        avatarUrl: params.avatarUrl,
        role: 'participant',
        canSpeak: canSpeakDefault,
        hostMuted: false,
        micMuted: canSpeakDefault ? Boolean(params.micMuted) : true,
        camEnabled: audioOnly ? false : params.camEnabled !== false,
        audioOnly,
        handRaised: false,
        connectionState: 'connected',
        joinedAt: Date.now(),
      };
    }

    room.participants.set(params.uid, participant);
    this.userRoomMap.set(params.uid, room.id);

    if (!alreadyInRoom) {
      for (const peer of room.participants.values()) {
        if (peer.uid !== params.uid) {
          this.callbacks.sendToUser(peer.uid, 'live:peer_joined', {
            roomId: room.id,
            participant,
          });
        }
      }
      this.pushSystemMessage(room, `${params.displayName} joined the room.`);
    } else {
      // Re-initiate WebRTC peers smoothly after reconnect
      for (const peer of room.participants.values()) {
        if (peer.uid !== params.uid) {
          this.callbacks.sendToUser(peer.uid, 'live:peer_reconnected', {
            roomId: room.id,
            participant,
          });
        }
      }
      this.pushSystemMessage(room, `${params.displayName} reconnected.`);
    }

    this.emitRoomState(room);
    if (room.visibility === 'public') {
      this.callbacks.broadcastRoomList(this.getPublicRooms());
    }
    return this.toSnapshotForUser(room, params.uid);
  }

  public markDisconnected(uid: string): void {
    const roomId = this.userRoomMap.get(uid);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room) {
      this.userRoomMap.delete(uid);
      return;
    }
    const participant = room.participants.get(uid);
    if (!participant) return;

    participant.connectionState = 'reconnecting';
    this.emitRoomState(room);

    this.clearDisconnectTimer(uid);
    const timer = setTimeout(() => {
      this.disconnectTimers.delete(uid);
      const currentRoom = this.rooms.get(roomId);
      const currentParticipant = currentRoom?.participants.get(uid);
      if (currentParticipant?.connectionState === 'reconnecting') {
        this.leaveRoom(uid, 'connection lost');
      }
    }, RECONNECT_GRACE_MS);
    this.disconnectTimers.set(uid, timer);
  }

  public reconnectUser(uid: string): LiveRoomStateSnapshot | null {
    const roomId = this.userRoomMap.get(uid);
    if (!roomId) return null;
    const room = this.rooms.get(roomId);
    if (!room) {
      this.userRoomMap.delete(uid);
      return null;
    }
    const participant = room.participants.get(uid);
    if (!participant) {
      this.userRoomMap.delete(uid);
      return null;
    }

    const wasReconnecting = participant.connectionState === 'reconnecting';
    this.clearDisconnectTimer(uid);
    participant.connectionState = 'connected';

    const snapshot = this.toSnapshotForUser(room, uid);
    if (wasReconnecting) {
      for (const peer of room.participants.values()) {
        if (peer.uid !== uid) {
          this.callbacks.sendToUser(peer.uid, 'live:peer_reconnected', {
            roomId: room.id,
            participant,
          });
        }
      }
      this.emitRoomState(room);
    } else {
      this.callbacks.sendToUser(uid, 'live:room_state', snapshot);
    }
    return snapshot;
  }

  public leaveRoom(uid: string, reason?: string): void {
    this.clearDisconnectTimer(uid);
    const roomId = this.userRoomMap.get(uid);
    if (!roomId) return;
    this.userRoomMap.delete(uid);

    const room = this.rooms.get(roomId);
    if (!room) return;

    const departing = room.participants.get(uid);
    room.participants.delete(uid);

    if (room.participants.size === 0) {
      this.deleteRoomInternal(room);
      this.callbacks.sendToUser(uid, 'live:left', { roomId, reason });
      if (room.visibility === 'public') {
        this.callbacks.broadcastRoomList(this.getPublicRooms());
      }
      return;
    }

    // Reassign host gracefully if host left (prefer an existing moderator first)
    if (room.hostUid === uid) {
      const remaining = Array.from(room.participants.values());
      const nextHost =
        remaining.find((p) => p.role === 'moderator' && p.connectionState === 'connected') ||
        remaining.find((p) => p.role === 'moderator') ||
        remaining.find((p) => p.connectionState === 'connected') ||
        remaining[0];
      if (nextHost) {
        nextHost.role = 'host';
        nextHost.canSpeak = true;
        nextHost.hostMuted = false;
        nextHost.handRaised = false;
        room.hostUid = nextHost.uid;
        room.hostName = nextHost.displayName;
        room.hostUsername = nextHost.username;
        room.hostAvatar = nextHost.avatarUrl;
        this.pushSystemMessage(room, `${nextHost.displayName} is now the room host.`);
      }
    }

    for (const peer of room.participants.values()) {
      this.callbacks.sendToUser(peer.uid, 'live:peer_left', {
        roomId: room.id,
        uid,
      });
    }
    if (departing) {
      this.pushSystemMessage(
        room,
        reason ? `${departing.displayName} left (${reason}).` : `${departing.displayName} left the room.`
      );
    }
    this.callbacks.sendToUser(uid, 'live:left', { roomId, reason });
    this.emitRoomState(room);
    if (room.visibility === 'public') {
      this.callbacks.broadcastRoomList(this.getPublicRooms());
    }
  }

  public updateMediaState(
    uid: string,
    patch: { micMuted?: boolean; camEnabled?: boolean; audioOnly?: boolean }
  ): void {
    const roomId = this.userRoomMap.get(uid);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room) return;
    const participant = room.participants.get(uid);
    if (!participant) return;

    // Server-authoritative enforcement: muted/listener participants cannot bypass host controls
    if (patch.micMuted === false && (!participant.canSpeak || participant.hostMuted)) {
      participant.micMuted = true;
      this.callbacks.sendToUser(uid, 'live:mod_action', {
        type: participant.canSpeak ? 'force_mute' : 'speak_revoked',
        message: participant.canSpeak
          ? 'Your microphone is muted by the host or a moderator.'
          : 'Raise your hand to request speaking permission from the host.',
      });
    } else if (typeof patch.micMuted === 'boolean') {
      participant.micMuted = patch.micMuted;
    }

    if (typeof patch.audioOnly === 'boolean') {
      participant.audioOnly = room.mode === 'audio_only' ? true : patch.audioOnly;
    }
    if (typeof patch.camEnabled === 'boolean') {
      participant.camEnabled = participant.audioOnly ? false : patch.camEnabled;
    } else if (participant.audioOnly) {
      participant.camEnabled = false;
    }

    this.emitRoomState(room);
  }

  public setHandRaised(uid: string, raised: boolean): void {
    const roomId = this.userRoomMap.get(uid);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room) return;
    const participant = room.participants.get(uid);
    if (!participant) return;

    if (participant.handRaised === raised) return;
    participant.handRaised = raised;
    if (raised) {
      this.pushSystemMessage(room, `${participant.displayName} raised their hand to speak.`);
    }
    this.emitRoomState(room);
  }

  // ---- HOST & MODERATOR AUTHORITATIVE CONTROLS ----

  public setSpeakingPermission(actorUid: string, targetUid: string, canSpeak: boolean): void {
    const { room, actor } = this.requireModerator(actorUid);
    const target = room.participants.get(targetUid);
    if (!target) throw new Error('Participant not found in this room.');
    if (target.role === 'host' && target.uid !== actor.uid) {
      throw new Error('Cannot change speaking permission for the room host.');
    }

    target.canSpeak = canSpeak;
    target.handRaised = false;
    if (!canSpeak) {
      target.hostMuted = true;
      target.micMuted = true;
      this.callbacks.sendToUser(target.uid, 'live:mod_action', {
        type: 'speak_revoked',
        actorName: actor.displayName,
        message: `${actor.displayName} moved you to listener mode.`,
      });
      this.pushSystemMessage(room, `${actor.displayName} moved ${target.displayName} to listener mode.`);
    } else {
      target.hostMuted = false;
      this.callbacks.sendToUser(target.uid, 'live:mod_action', {
        type: 'speak_granted',
        actorName: actor.displayName,
        message: `${actor.displayName} allowed you to speak! You can unmute your mic now.`,
      });
      this.pushSystemMessage(room, `${actor.displayName} allowed ${target.displayName} to speak.`);
    }

    this.emitRoomState(room);
  }

  public setParticipantMute(actorUid: string, targetUid: string, muted: boolean): void {
    const { room, actor } = this.requireModerator(actorUid);
    const target = room.participants.get(targetUid);
    if (!target) throw new Error('Participant not found in this room.');
    if (target.role === 'host' && target.uid !== actor.uid) {
      throw new Error('Cannot mute the room host.');
    }
    if (actor.role === 'moderator' && target.role === 'moderator' && target.uid !== actor.uid) {
      throw new Error('Moderators cannot mute other moderators.');
    }

    if (muted) {
      target.hostMuted = true;
      target.micMuted = true;
      this.callbacks.sendToUser(target.uid, 'live:mod_action', {
        type: 'force_mute',
        actorName: actor.displayName,
        message: `${actor.displayName} muted your microphone.`,
      });
      this.pushSystemMessage(room, `${actor.displayName} muted ${target.displayName}.`);
    } else {
      target.hostMuted = false;
      target.canSpeak = true;
      target.handRaised = false;
      // Keep micMuted true on server until the user voluntarily unmutes (privacy best practice)
      this.callbacks.sendToUser(target.uid, 'live:mod_action', {
        type: 'allow_unmute',
        actorName: actor.displayName,
        message: `${actor.displayName} re-enabled your microphone. Tap Unmute to speak.`,
      });
      this.pushSystemMessage(room, `${actor.displayName} re-enabled ${target.displayName}'s microphone.`);
    }

    this.emitRoomState(room);
  }

  public muteAllParticipants(actorUid: string): void {
    const { room, actor } = this.requireModerator(actorUid);
    let count = 0;
    for (const p of room.participants.values()) {
      if (p.uid === actor.uid || p.role === 'host') continue;
      if (actor.role === 'moderator' && p.role === 'moderator') continue;
      if (!p.hostMuted || !p.micMuted) {
        p.hostMuted = true;
        p.micMuted = true;
        count += 1;
        this.callbacks.sendToUser(p.uid, 'live:mod_action', {
          type: 'force_mute',
          actorName: actor.displayName,
          message: `${actor.displayName} muted all participants.`,
        });
      }
    }
    if (count > 0) {
      this.pushSystemMessage(room, `${actor.displayName} muted ${count} participant${count === 1 ? '' : 's'}.`);
    }
    this.emitRoomState(room);
  }

  public setRoomSpeakingMode(actorUid: string, speakingMode: LiveSpeakingMode): void {
    const { room, actor } = this.requireModerator(actorUid);
    if (room.speakingMode === speakingMode) return;
    room.speakingMode = speakingMode;

    if (speakingMode === 'open') {
      for (const p of room.participants.values()) {
        p.canSpeak = true;
        p.hostMuted = false;
        p.handRaised = false;
      }
      this.pushSystemMessage(room, `${actor.displayName} switched the room to Open Speaking (everyone can speak).`);
    } else {
      this.pushSystemMessage(room, `${actor.displayName} enabled Moderated Mode (new joiners start as listeners).`);
    }

    this.emitRoomState(room);
    if (room.visibility === 'public') {
      this.callbacks.broadcastRoomList(this.getPublicRooms());
    }
  }

  public setParticipantRole(
    actorUid: string,
    targetUid: string,
    role: 'moderator' | 'participant'
  ): void {
    const { room, actor } = this.requireModerator(actorUid);
    if (actor.role !== 'host') {
      throw new Error('Only the room host can promote or demote moderators.');
    }
    const target = room.participants.get(targetUid);
    if (!target) throw new Error('Participant not found in this room.');
    if (target.role === 'host') {
      throw new Error('Cannot change the role of the room host.');
    }

    target.role = role;
    if (role === 'moderator') {
      target.canSpeak = true;
      target.hostMuted = false;
      target.handRaised = false;
      this.callbacks.sendToUser(target.uid, 'live:mod_action', {
        type: 'role_moderator',
        actorName: actor.displayName,
        message: `${actor.displayName} made you a room moderator.`,
      });
      this.pushSystemMessage(room, `${target.displayName} is now a room moderator.`);
    } else {
      this.callbacks.sendToUser(target.uid, 'live:mod_action', {
        type: 'role_participant',
        actorName: actor.displayName,
        message: `${actor.displayName} changed your role back to participant.`,
      });
      this.pushSystemMessage(room, `${target.displayName} is no longer a moderator.`);
    }

    this.emitRoomState(room);
  }

  public removeParticipant(actorUid: string, targetUid: string): void {
    const { room, actor } = this.requireModerator(actorUid);
    const target = room.participants.get(targetUid);
    if (!target) throw new Error('Participant not found in this room.');
    if (target.uid === actor.uid) {
      throw new Error('Use Leave Room to exit.');
    }
    if (target.role === 'host') {
      throw new Error('Cannot remove the room host.');
    }
    if (actor.role === 'moderator' && target.role === 'moderator') {
      throw new Error('Only the host can remove another moderator.');
    }

    room.bannedUids.add(target.uid);
    this.clearDisconnectTimer(target.uid);
    room.participants.delete(target.uid);
    this.userRoomMap.delete(target.uid);

    this.callbacks.sendToUser(target.uid, 'live:kicked', {
      roomId: room.id,
      actorName: actor.displayName,
      message: `You were removed from "${room.title}" by ${actor.displayName}.`,
    });

    for (const peer of room.participants.values()) {
      this.callbacks.sendToUser(peer.uid, 'live:peer_left', {
        roomId: room.id,
        uid: target.uid,
      });
    }

    this.pushSystemMessage(room, `${actor.displayName} removed ${target.displayName} from the room.`);
    this.emitRoomState(room);
    if (room.visibility === 'public') {
      this.callbacks.broadcastRoomList(this.getPublicRooms());
    }
  }

  public regenerateInviteCode(actorUid: string): string {
    const { room, actor } = this.requireModerator(actorUid);
    if (room.visibility !== 'private') {
      throw new Error('Only private rooms use invitation codes.');
    }
    if (room.inviteCode) {
      this.inviteCodeIndex.delete(room.inviteCode);
    }
    const nextCode = this.generateUniqueInviteCode();
    room.inviteCode = nextCode;
    this.inviteCodeIndex.set(nextCode, room.id);
    this.pushSystemMessage(room, `${actor.displayName} generated a new private invitation code.`);
    this.emitRoomState(room);
    return nextCode;
  }

  public endRoom(actorUid: string): void {
    const { room, actor } = this.requireModerator(actorUid);
    if (actor.role !== 'host') {
      throw new Error('Only the room host can end the room for everyone.');
    }
    const participantUids = Array.from(room.participants.keys());
    for (const pUid of participantUids) {
      this.clearDisconnectTimer(pUid);
      this.userRoomMap.delete(pUid);
      this.callbacks.sendToUser(pUid, 'live:left', {
        roomId: room.id,
        reason: `Room ended by ${actor.displayName}.`,
      });
    }
    this.deleteRoomInternal(room);
    if (room.visibility === 'public') {
      this.callbacks.broadcastRoomList(this.getPublicRooms());
    }
  }

  public relaySignal(params: {
    fromUid: string;
    toUid: string;
    event: 'live:rtc_offer' | 'live:rtc_answer' | 'live:rtc_ice';
    data: unknown;
  }): void {
    const fromRoomId = this.userRoomMap.get(params.fromUid);
    if (!fromRoomId) return;
    const room = this.rooms.get(fromRoomId);
    if (!room || !room.participants.has(params.toUid)) return;

    this.callbacks.sendToUser(params.toUid, params.event, {
      roomId: room.id,
      fromUid: params.fromUid,
      data: params.data,
    });
  }

  public sendRoomChat(uid: string, rawText: string): void {
    const roomId = this.userRoomMap.get(uid);
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room) return;
    const participant = room.participants.get(uid);
    if (!participant) return;

    const text = rawText.trim().slice(0, 400);
    if (!text) return;

    const message: LiveRoomChatMessage = {
      id: `lmsg_${crypto.randomBytes(5).toString('hex')}`,
      roomId: room.id,
      senderUid: participant.uid,
      senderName: participant.displayName,
      senderUsername: participant.username,
      text,
      kind: 'chat',
      createdAt: Date.now(),
    };
    room.recentChat.push(message);
    if (room.recentChat.length > 80) {
      room.recentChat = room.recentChat.slice(-80);
    }

    for (const peer of room.participants.values()) {
      this.callbacks.sendToUser(peer.uid, 'live:chat', message);
    }
  }
}
