import React from 'react';
import { auth } from './firebase';
import type {
  ClientGameState,
  PublicRoomSummary,
  RoomSettings,
  RoomVisibility,
  SabotageType,
  TaskId,
} from '../../shared/imposterverse';

export interface ActiveSessionSummary {
  roomId: string;
  code: string;
  roomName: string;
  phase: ClientGameState['phase'];
  playerCount: number;
  maxPlayers: number;
}

export interface GameNotice {
  id: string;
  tone: 'info' | 'success' | 'warning' | 'danger';
  message: string;
}

export interface RemoteMotionFrame {
  uid: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
}

function getWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/imposterverse`;
}

async function getFreshToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to ORBIT to access Gaming.');
  return user.getIdToken();
}

async function gamingFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const token = await getFreshToken();
  const headers = new Headers(init?.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const resp = await fetch(url, { ...init, headers });
  const data = (await resp.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (!resp.ok) {
    throw new Error(data.error || `Request failed (${resp.status})`);
  }
  return data;
}

export function useImposterverse(_uid: string) {
  const [gameState, setGameState] = React.useState<ClientGameState | null>(null);
  const [publicRooms, setPublicRooms] = React.useState<PublicRoomSummary[]>([]);
  const [activeSession, setActiveSession] = React.useState<ActiveSessionSummary | null>(null);
  const [loadingRooms, setLoadingRooms] = React.useState(false);
  const [busyAction, setBusyAction] = React.useState(false);
  const [wsConnected, setWsConnected] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<GameNotice | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = React.useState(0);

  const wsRef = React.useRef<WebSocket | null>(null);
  const reconnectTimerRef = React.useRef<number | null>(null);
  const reconnectAttemptRef = React.useRef(0);
  const disposedRef = React.useRef(false);
  const lastMoveSentAtRef = React.useRef(0);
  const motionListenersRef = React.useRef<Set<(frame: RemoteMotionFrame) => void>>(new Set());
  const latestStateRef = React.useRef<ClientGameState | null>(null);

  React.useEffect(() => {
    latestStateRef.current = gameState;
  }, [gameState]);

  const subscribeMotion = React.useCallback((listener: (frame: RemoteMotionFrame) => void) => {
    motionListenersRef.current.add(listener);
    return () => {
      motionListenersRef.current.delete(listener);
    };
  }, []);

  const pushNotice = React.useCallback((tone: GameNotice['tone'], message: string) => {
    setNotice({ id: `${Date.now()}_${Math.random()}`, tone, message });
  }, []);

  const refreshRoomsAndSession = React.useCallback(async () => {
    setLoadingRooms(true);
    try {
      const [roomsRes, sessionRes] = await Promise.all([
        gamingFetch<{ rooms: PublicRoomSummary[] }>('/api/gaming/rooms'),
        gamingFetch<{ session: ActiveSessionSummary | null; state: ClientGameState | null }>(
          '/api/gaming/my-session'
        ),
      ]);
      if (disposedRef.current) return;
      setPublicRooms(roomsRes.rooms || []);
      setActiveSession(sessionRes.session || null);
      if (sessionRes.state) {
        setClockOffsetMs(sessionRes.state.serverTime - Date.now());
        setGameState(sessionRes.state);
      }
    } catch (err) {
      if (!disposedRef.current) {
        setError(err instanceof Error ? err.message : 'Unable to load gaming rooms.');
      }
    } finally {
      if (!disposedRef.current) setLoadingRooms(false);
    }
  }, []);

  const sendWs = React.useCallback((event: string, payload: Record<string, unknown> = {}) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setError('Connecting to game server — please retry in a moment.');
      return false;
    }
    ws.send(JSON.stringify({ event, payload }));
    return true;
  }, []);

  const connectWebSocket = React.useCallback(async () => {
    if (disposedRef.current) return;
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    let token = '';
    try {
      token = await getFreshToken();
    } catch {
      return;
    }
    if (disposedRef.current) return;

    const ws = new WebSocket(getWsUrl());
    wsRef.current = ws;

    ws.onopen = () => {
      reconnectAttemptRef.current = 0;
      ws.send(JSON.stringify({ event: 'auth', payload: { token } }));
    };

    ws.onmessage = (evt) => {
      let msg: { event?: string; payload?: unknown };
      try {
        msg = JSON.parse(String(evt.data)) as { event?: string; payload?: unknown };
      } catch {
        return;
      }

      if (msg.event === 'auth:ok') {
        setWsConnected(true);
        const payload = msg.payload as { state?: ClientGameState | null };
        if (payload?.state) {
          setClockOffsetMs(payload.state.serverTime - Date.now());
          setGameState(payload.state);
        }
        return;
      }

      if (msg.event === 'room:state') {
        const nextState = msg.payload as ClientGameState | null;
        if (nextState) {
          setClockOffsetMs(nextState.serverTime - Date.now());
          setGameState(nextState);
          setActiveSession({
            roomId: nextState.roomId,
            code: nextState.code,
            roomName: nextState.roomName,
            phase: nextState.phase,
            playerCount: nextState.players.length,
            maxPlayers: nextState.settings.maxPlayers,
          });
        }
        return;
      }

      if (msg.event === 'player:moved') {
        const patch = msg.payload as {
          uid: string;
          x: number;
          y: number;
          vx?: number;
          vy?: number;
          facing?: number;
        };
        const frame: RemoteMotionFrame = {
          uid: patch.uid,
          x: patch.x,
          y: patch.y,
          vx: patch.vx ?? 0,
          vy: patch.vy ?? 0,
          facing: patch.facing ?? 0,
        };
        // Mutate latest state snapshot in place for zero-churn 60fps RAF proximity checks
        const cur = latestStateRef.current;
        if (cur) {
          const target = cur.players.find((p) => p.uid === frame.uid);
          if (target) {
            target.x = frame.x;
            target.y = frame.y;
            target.vx = frame.vx;
            target.vy = frame.vy;
            target.facing = frame.facing;
          }
        }
        motionListenersRef.current.forEach((cb) => cb(frame));
        return;
      }

      if (msg.event === 'room:closed') {
        const info = msg.payload as { reason?: string };
        setGameState(null);
        setActiveSession(null);
        if (info?.reason) {
          pushNotice('info', info.reason);
        }
        void refreshRoomsAndSession();
        return;
      }

      if (msg.event === 'game:notice') {
        const info = msg.payload as { tone?: GameNotice['tone']; message?: string };
        if (info?.message) {
          pushNotice(info.tone || 'info', info.message);
        }
        return;
      }

      if (msg.event === 'game:error') {
        const info = msg.payload as { message?: string };
        if (info?.message) {
          setError(info.message);
        }
      }
    };

    ws.onclose = () => {
      setWsConnected(false);
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      if (!disposedRef.current) {
        const delay = Math.min(8000, 900 * Math.pow(1.6, reconnectAttemptRef.current));
        reconnectAttemptRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(() => {
          void connectWebSocket();
        }, delay);
      }
    };
  }, [pushNotice, refreshRoomsAndSession]);

  React.useEffect(() => {
    disposedRef.current = false;
    void refreshRoomsAndSession();
    void connectWebSocket();

    return () => {
      disposedRef.current = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connectWebSocket, refreshRoomsAndSession]);

  React.useEffect(() => {
    if (gameState) return;
    const handle = window.setInterval(() => {
      void refreshRoomsAndSession();
    }, 8000);
    return () => window.clearInterval(handle);
  }, [gameState, refreshRoomsAndSession]);

  const createRoom = React.useCallback(
    async (opts: { roomName: string; visibility: RoomVisibility; maxPlayers: number }) => {
      setError(null);
      setBusyAction(true);
      try {
        const res = await gamingFetch<{ state: ClientGameState }>('/api/gaming/rooms/create', {
          method: 'POST',
          body: JSON.stringify(opts),
        });
        setClockOffsetMs(res.state.serverTime - Date.now());
        setGameState(res.state);
        void connectWebSocket();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not create room.');
        throw err;
      } finally {
        setBusyAction(false);
      }
    },
    [connectWebSocket]
  );

  const joinByCode = React.useCallback(
    async (code: string) => {
      setError(null);
      setBusyAction(true);
      try {
        const res = await gamingFetch<{ state: ClientGameState }>('/api/gaming/rooms/join', {
          method: 'POST',
          body: JSON.stringify({ code }),
        });
        setClockOffsetMs(res.state.serverTime - Date.now());
        setGameState(res.state);
        void connectWebSocket();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to join room.');
        throw err;
      } finally {
        setBusyAction(false);
      }
    },
    [connectWebSocket]
  );

  const joinById = React.useCallback(
    async (roomId: string) => {
      setError(null);
      setBusyAction(true);
      try {
        const res = await gamingFetch<{ state: ClientGameState }>('/api/gaming/rooms/join', {
          method: 'POST',
          body: JSON.stringify({ roomId }),
        });
        setClockOffsetMs(res.state.serverTime - Date.now());
        setGameState(res.state);
        void connectWebSocket();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to join room.');
        throw err;
      } finally {
        setBusyAction(false);
      }
    },
    [connectWebSocket]
  );

  const leaveRoom = React.useCallback(async () => {
    setError(null);
    try {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        sendWs('room:leave');
      } else {
        await gamingFetch('/api/gaming/rooms/leave', { method: 'POST' });
      }
    } catch {
      await gamingFetch('/api/gaming/rooms/leave', { method: 'POST' }).catch(() => undefined);
    } finally {
      setGameState(null);
      setActiveSession(null);
      void refreshRoomsAndSession();
    }
  }, [refreshRoomsAndSession, sendWs]);

  const sendMove = React.useCallback(
    (x: number, y: number, vx = 0, vy = 0, facing = 0, force = false) => {
      const now = performance.now();
      if (!force && now - lastMoveSentAtRef.current < 48) return;
      lastMoveSentAtRef.current = now;
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            event: 'player:move',
            payload: {
              x: Math.round(x * 10) / 10,
              y: Math.round(y * 10) / 10,
              vx: Math.round(vx),
              vy: Math.round(vy),
              facing: Number(facing.toFixed(3)),
            },
          })
        );
      }
    },
    []
  );

  return {
    gameState,
    publicRooms,
    activeSession,
    loadingRooms,
    busyAction,
    wsConnected,
    error,
    notice,
    clockOffsetMs,
    subscribeMotion,
    clearError: () => setError(null),
    clearNotice: () => setNotice(null),
    refreshRoomsAndSession,
    createRoom,
    joinByCode,
    joinById,
    leaveRoom,
    rejoinActiveSession: () => {
      void refreshRoomsAndSession();
      void connectWebSocket();
      sendWs('room:state');
    },
    toggleReady: () => sendWs('room:ready'),
    selectColor: (suitColorId: string) => sendWs('room:color', { suitColorId }),
    updateSettings: (patch: Partial<RoomSettings>) => sendWs('room:settings', patch),
    kickPlayer: (targetUid: string) => sendWs('room:kick', { targetUid }),
    closeRoom: () => sendWs('room:close'),
    startMatch: () => sendWs('room:start'),
    returnToLobby: () => sendWs('room:return_lobby'),
    sendMove,
    toggleDoor: (doorId: string) => sendWs('door:toggle', { doorId }),
    enterVent: (ventId: string) => sendWs('vent:enter', { ventId }),
    moveVent: (targetVentId: string) => sendWs('vent:move', { targetVentId }),
    exitVent: () => sendWs('vent:exit'),
    completeTask: (taskId: TaskId) => sendWs('task:complete', { taskId }),
    eliminatePlayer: (targetUid: string) => sendWs('player:eliminate', { targetUid }),
    investigatePlayer: (targetUid: string) => sendWs('detective:investigate', { targetUid }),
    protectPlayer: (targetUid: string) => sendWs('doctor:protect', { targetUid }),
    triggerSabotage: (type: SabotageType) => sendWs('sabotage:trigger', { type }),
    repairSabotage: () => sendWs('sabotage:repair'),
    reportBody: (bodyId?: string) => sendWs('meeting:report', { bodyId }),
    callEmergency: () => sendWs('meeting:emergency'),
    castVote: (targetUid: string) => sendWs('vote:cast', { targetUid }),
    sendChat: (text: string, channel?: 'lobby' | 'meeting' | 'spectator') =>
      sendWs('chat:send', { text, channel }),
  };
}
