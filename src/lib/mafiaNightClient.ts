import type {
  ClientMessage,
  PublicRoomSummary,
  RoomVisibility,
  ServerMessage,
} from '../../shared/mafiaNight/types';
import { getApiBaseUrl, resolveApiUrl } from './validation';

export type { PublicRoomSummary };

function getSameOriginWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/mafianight`;
}

function getMafiaWsUrls(): string[] {
  const urls: string[] = [];
  const configuredApi = getApiBaseUrl();
  if (configuredApi) {
    try {
      const parsed = new URL(configuredApi);
      const isHttpsPage = window.location.protocol === 'https:';
      const isLocalTarget =
        parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      const proto =
        parsed.protocol === 'https:' || (isHttpsPage && !isLocalTarget) ? 'wss:' : 'ws:';
      urls.push(`${proto}//${parsed.host}/ws/mafianight`);
    } catch {
      // ignore invalid VITE_API_BASE_URL
    }
  }
  const sameOrigin = getSameOriginWsUrl();
  if (!urls.includes(sameOrigin)) {
    urls.push(sameOrigin);
  }
  return urls;
}

function getRoomApiUrls(): string[] {
  const sameOriginPath = '/api/mafianight/rooms';
  const resolved = resolveApiUrl(sameOriginPath);
  const sameOriginAbs = `${window.location.origin}${sameOriginPath}`;
  if (!resolved || resolved === sameOriginPath || resolved === sameOriginAbs) {
    return [sameOriginPath];
  }
  return [resolved, sameOriginPath];
}

async function readJsonSafely<T>(res: Response): Promise<{ okJson: boolean; data: T | null; error?: string }> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return {
      okJson: false,
      data: null,
      error: 'Multiplayer backend returned an unexpected response (HTML instead of API JSON).',
    };
  }
  try {
    const parsed = (await res.json()) as T & { error?: string };
    return { okJson: true, data: parsed, error: parsed?.error };
  } catch {
    return { okJson: false, data: null, error: 'Malformed response from multiplayer server.' };
  }
}

interface PendingEntryWaiter {
  resolve: () => void;
  reject: (err: Error) => void;
  timer: number;
}

export class MafiaNightWsClient {
  private ws: WebSocket | null = null;
  private onMessage: (msg: ServerMessage) => void;
  private onStatus: (connected: boolean) => void;
  private sessionToken: string | null = null;
  private currentRoomCode: string | null = null;
  private reconnectTimer: number | null = null;
  private manualClose = false;
  private pendingQueue: ClientMessage[] = [];
  private connectPromise: Promise<void> | null = null;
  private entryWaiter: PendingEntryWaiter | null = null;

  constructor(onMessage: (msg: ServerMessage) => void, onStatus: (connected: boolean) => void) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
  }

  setSession(token: string, roomCode: string): void {
    this.sessionToken = token;
    this.currentRoomCode = roomCode;
  }

  clearSession(): void {
    this.sessionToken = null;
    this.currentRoomCode = null;
  }

  private settleEntrySuccess(): void {
    if (!this.entryWaiter) return;
    window.clearTimeout(this.entryWaiter.timer);
    const { resolve } = this.entryWaiter;
    this.entryWaiter = null;
    resolve();
  }

  private settleEntryError(message: string): void {
    if (!this.entryWaiter) return;
    window.clearTimeout(this.entryWaiter.timer);
    const { reject } = this.entryWaiter;
    this.entryWaiter = null;
    reject(new Error(message));
  }

  private openSocketUrl(url: string, timeoutMs = 5500): Promise<void> {
    return new Promise((resolve, reject) => {
      let settled = false;
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to initialize WebSocket connection.'));
        return;
      }

      this.ws = ws;

      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          ws.close();
        } catch {
          // ignore
        }
        if (this.ws === ws) this.ws = null;
        reject(new Error('Connection to MAFIAnight multiplayer server timed out.'));
      }, timeoutMs);

      ws.onopen = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.onStatus(true);
        if (this.sessionToken && this.currentRoomCode) {
          this.sendRaw({
            type: 'auth:reconnect',
            token: this.sessionToken,
            roomCode: this.currentRoomCode,
          });
        }
        while (this.pendingQueue.length > 0) {
          const queued = this.pendingQueue.shift()!;
          this.sendRaw(queued);
        }
        resolve();
      };

      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(String(ev.data)) as ServerMessage;
          if (data.type === 'snapshot') {
            this.settleEntrySuccess();
          } else if (data.type === 'error') {
            this.settleEntryError(data.error.message || 'Room action failed.');
          }
          this.onMessage(data);
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        this.onStatus(false);
        if (this.ws === ws) {
          this.ws = null;
        }
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          reject(new Error('Unable to connect to MAFIAnight multiplayer server.'));
          return;
        }
        this.settleEntryError('Disconnected from MAFIAnight multiplayer server.');
        if (!this.manualClose && this.sessionToken && this.currentRoomCode) {
          this.reconnectTimer = window.setTimeout(() => {
            void this.ensureConnected().catch(() => {
              // retry on next cycle
            });
          }, 1800);
        }
      };

      ws.onerror = () => {
        // handled via onclose / timeout
      };
    });
  }

  async ensureConnected(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return;
    }
    if (this.connectPromise) {
      return this.connectPromise;
    }
    this.manualClose = false;
    const candidates = getMafiaWsUrls();

    this.connectPromise = (async () => {
      let lastError: Error = new Error('Unable to connect to MAFIAnight multiplayer server.');
      for (const url of candidates) {
        if (this.manualClose) break;
        try {
          await this.openSocketUrl(url);
          return;
        } catch (err) {
          lastError =
            err instanceof Error
              ? err
              : new Error('Unable to connect to MAFIAnight multiplayer server.');
        }
      }
      this.pendingQueue = [];
      throw lastError;
    })().finally(() => {
      this.connectPromise = null;
    });

    return this.connectPromise;
  }

  connect(): void {
    void this.ensureConnected().catch(() => {
      // status updated in onclose
    });
  }

  private async sendAndAwaitSnapshot(msg: ClientMessage, timeoutMs = 10_000): Promise<void> {
    await this.ensureConnected();

    if (this.entryWaiter) {
      this.settleEntryError('Superseded by a new room request.');
    }

    return new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        if (this.entryWaiter) {
          this.entryWaiter = null;
          reject(new Error('Server took too long to enter the room. Please retry.'));
        }
      }, timeoutMs);

      this.entryWaiter = { resolve, reject, timer };

      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.sendRaw(msg);
      } else {
        this.settleEntryError('Multiplayer connection closed before entering the room.');
      }
    });
  }

  async createAndJoinRoom(opts: {
    roomName: string;
    visibility: RoomVisibility;
    name: string;
    characterId?: string;
    orbitUid?: string;
    avatarUrl?: string;
  }): Promise<void> {
    return this.sendAndAwaitSnapshot({
      type: 'room:create',
      roomName: opts.roomName,
      visibility: opts.visibility,
      name: opts.name,
      characterId: opts.characterId,
      orbitUid: opts.orbitUid,
      avatarUrl: opts.avatarUrl,
    });
  }

  async joinRoom(opts: {
    roomCode: string;
    name: string;
    characterId?: string;
    orbitUid?: string;
    avatarUrl?: string;
  }): Promise<void> {
    return this.sendAndAwaitSnapshot({
      type: 'room:join',
      roomCode: opts.roomCode,
      name: opts.name,
      characterId: opts.characterId,
      orbitUid: opts.orbitUid,
      avatarUrl: opts.avatarUrl,
    });
  }

  send(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendRaw(msg);
    } else {
      if (msg.type !== 'move:update') {
        this.pendingQueue.push(msg);
      }
      this.connect();
    }
  }

  private sendRaw(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  disconnect(): void {
    this.manualClose = true;
    this.pendingQueue = [];
    this.settleEntryError('Connection closed.');
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}

export async function fetchMafiaRooms(): Promise<PublicRoomSummary[]> {
  let lastError = new Error('Unable to fetch rooms');
  for (const url of getRoomApiUrls()) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      const parsed = await readJsonSafely<{ rooms?: PublicRoomSummary[] }>(res);
      if (!res.ok || !parsed.okJson || !parsed.data) {
        lastError = new Error(parsed.error || `Unable to fetch rooms (${res.status})`);
        continue;
      }
      return parsed.data.rooms ?? [];
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Unable to fetch rooms');
    }
  }
  throw lastError;
}

export async function createMafiaRoom(
  name: string,
  visibility: RoomVisibility = 'public'
): Promise<{ code: string; name: string; visibility: RoomVisibility }> {
  let lastError = new Error('Unable to create room');
  for (const url of getRoomApiUrls()) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, visibility }),
      });
      const parsed = await readJsonSafely<{
        code?: string;
        name?: string;
        visibility?: RoomVisibility;
      }>(res);
      if (!res.ok || !parsed.okJson || !parsed.data?.code) {
        lastError = new Error(parsed.error || `Unable to create room (${res.status})`);
        continue;
      }
      return {
        code: parsed.data.code,
        name: parsed.data.name || name,
        visibility: parsed.data.visibility === 'private' ? 'private' : 'public',
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Unable to create room');
    }
  }
  throw lastError;
}
