import crypto from 'crypto';

export type LiveRoomMode = 'audio_video' | 'audio_only';

export interface LiveParticipant {
  uid: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  micMuted: boolean;
  camEnabled: boolean;
  audioOnly: boolean;
  joinedAt: number;
}

export interface LiveRoomChatMessage {
  id: string;
  roomId: string;
  senderUid: string;
  senderName: string;
  senderUsername: string;
  text: string;
  createdAt: number;
}

export interface PublicLiveRoomSummary {
  id: string;
  title: string;
  topic: string;
  mode: LiveRoomMode;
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
  }>;
  createdAt: number;
}

export interface LiveRoomStateSnapshot {
  id: string;
  title: string;
  topic: string;
  mode: LiveRoomMode;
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
  hostUid: string;
  hostName: string;
  hostUsername: string;
  hostAvatar: string;
  createdAt: number;
  participants: Map<string, LiveParticipant>;
  recentChat: LiveRoomChatMessage[];
}

export interface LiveEngineCallbacks {
  sendToUser: (uid: string, event: string, payload: unknown) => void;
  broadcastRoomList: (rooms: PublicLiveRoomSummary[]) => void;
}

export class LiveRoomsEngine {
  private rooms = new Map<string, InternalLiveRoom>();
  private userRoomMap = new Map<string, string>();
  private callbacks: LiveEngineCallbacks;

  constructor(callbacks: LiveEngineCallbacks) {
    this.callbacks = callbacks;
  }

  private toSummary(room: InternalLiveRoom): PublicLiveRoomSummary {
    const participants = Array.from(room.participants.values()).map((p) => ({
      uid: p.uid,
      displayName: p.displayName,
      username: p.username,
      avatarUrl: p.avatarUrl,
    }));
    return {
      id: room.id,
      title: room.title,
      topic: room.topic,
      mode: room.mode,
      hostUid: room.hostUid,
      hostName: room.hostName,
      hostUsername: room.hostUsername,
      hostAvatar: room.hostAvatar,
      participantCount: room.participants.size,
      participants,
      createdAt: room.createdAt,
    };
  }

  private toSnapshot(room: InternalLiveRoom): LiveRoomStateSnapshot {
    return {
      id: room.id,
      title: room.title,
      topic: room.topic,
      mode: room.mode,
      hostUid: room.hostUid,
      hostName: room.hostName,
      hostUsername: room.hostUsername,
      hostAvatar: room.hostAvatar,
      createdAt: room.createdAt,
      participants: Array.from(room.participants.values()),
      recentChat: room.recentChat.slice(-40),
    };
  }

  public getPublicRooms(): PublicLiveRoomSummary[] {
    return Array.from(this.rooms.values())
      .filter((r) => r.participants.size > 0)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((r) => this.toSummary(r));
  }

  private emitRoomState(room: InternalLiveRoom): void {
    const snapshot = this.toSnapshot(room);
    for (const p of room.participants.values()) {
      this.callbacks.sendToUser(p.uid, 'live:room_state', snapshot);
    }
  }

  public createRoom(params: {
    uid: string;
    displayName: string;
    username: string;
    avatarUrl: string;
    title: string;
    topic?: string;
    mode?: LiveRoomMode;
    micMuted?: boolean;
    camEnabled?: boolean;
    audioOnly?: boolean;
  }): LiveRoomStateSnapshot {
    const cleanTitle = params.title.trim().slice(0, 64) || `${params.displayName}'s Live Room`;
    const cleanTopic = (params.topic || '').trim().slice(0, 80) || 'Open Conversation';
    const mode: LiveRoomMode = params.mode === 'audio_only' ? 'audio_only' : 'audio_video';

    // Remove user cleanly from any previous room first
    this.leaveRoom(params.uid);

    const id = `live_${crypto.randomBytes(5).toString('hex')}`;
    const room: InternalLiveRoom = {
      id,
      title: cleanTitle,
      topic: cleanTopic,
      mode,
      hostUid: params.uid,
      hostName: params.displayName,
      hostUsername: params.username,
      hostAvatar: params.avatarUrl,
      createdAt: Date.now(),
      participants: new Map(),
      recentChat: [],
    };

    const audioOnly = mode === 'audio_only' || Boolean(params.audioOnly);
    room.participants.set(params.uid, {
      uid: params.uid,
      displayName: params.displayName,
      username: params.username,
      avatarUrl: params.avatarUrl,
      micMuted: Boolean(params.micMuted),
      camEnabled: audioOnly ? false : params.camEnabled !== false,
      audioOnly,
      joinedAt: Date.now(),
    });

    this.rooms.set(id, room);
    this.userRoomMap.set(params.uid, id);

    const snapshot = this.toSnapshot(room);
    this.callbacks.sendToUser(params.uid, 'live:room_state', snapshot);
    this.callbacks.broadcastRoomList(this.getPublicRooms());
    return snapshot;
  }

  public joinRoom(params: {
    roomId: string;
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

    const previousRoomId = this.userRoomMap.get(params.uid);
    if (previousRoomId && previousRoomId !== params.roomId) {
      this.leaveRoom(params.uid);
    }

    const alreadyInRoom = room.participants.has(params.uid);
    const audioOnly = room.mode === 'audio_only' || Boolean(params.audioOnly);
    const participant: LiveParticipant = {
      uid: params.uid,
      displayName: params.displayName,
      username: params.username,
      avatarUrl: params.avatarUrl,
      micMuted: Boolean(params.micMuted),
      camEnabled: audioOnly ? false : params.camEnabled !== false,
      audioOnly,
      joinedAt: Date.now(),
    };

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
    }

    this.emitRoomState(room);
    this.callbacks.broadcastRoomList(this.getPublicRooms());
    return this.toSnapshot(room);
  }

  public leaveRoom(uid: string): void {
    const roomId = this.userRoomMap.get(uid);
    if (!roomId) return;
    this.userRoomMap.delete(uid);

    const room = this.rooms.get(roomId);
    if (!room) return;

    room.participants.delete(uid);
    if (room.participants.size === 0) {
      this.rooms.delete(roomId);
      this.callbacks.sendToUser(uid, 'live:left', { roomId });
      this.callbacks.broadcastRoomList(this.getPublicRooms());
      return;
    }

    // Reassign host if original host left
    if (room.hostUid === uid) {
      const nextHost = Array.from(room.participants.values())[0];
      if (nextHost) {
        room.hostUid = nextHost.uid;
        room.hostName = nextHost.displayName;
        room.hostUsername = nextHost.username;
        room.hostAvatar = nextHost.avatarUrl;
      }
    }

    for (const peer of room.participants.values()) {
      this.callbacks.sendToUser(peer.uid, 'live:peer_left', {
        roomId: room.id,
        uid,
      });
    }
    this.callbacks.sendToUser(uid, 'live:left', { roomId });
    this.emitRoomState(room);
    this.callbacks.broadcastRoomList(this.getPublicRooms());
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

    if (typeof patch.micMuted === 'boolean') participant.micMuted = patch.micMuted;
    if (typeof patch.audioOnly === 'boolean') participant.audioOnly = patch.audioOnly;
    if (typeof patch.camEnabled === 'boolean') {
      participant.camEnabled = participant.audioOnly ? false : patch.camEnabled;
    } else if (participant.audioOnly) {
      participant.camEnabled = false;
    }

    this.emitRoomState(room);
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
      createdAt: Date.now(),
    };
    room.recentChat.push(message);
    if (room.recentChat.length > 60) {
      room.recentChat = room.recentChat.slice(-60);
    }

    for (const peer of room.participants.values()) {
      this.callbacks.sendToUser(peer.uid, 'live:chat', message);
    }
  }
}
