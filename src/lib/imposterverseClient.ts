import React from 'react';
import { auth } from './firebase';
import { getApiBaseUrl, resolveApiUrl } from './validation';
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
  const apiBase = getApiBaseUrl();
  if (apiBase) {
    try {
      const parsed = new URL(apiBase);
      const proto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${parsed.host}/ws/imposterverse`;
    } catch {
      // fall back to window.location
    }
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/imposterverse`;
}

async function getFreshToken(forceRefresh = false): Promise<string> {
  const user = auth.currentUser;
  if (!user || user.isAnonymous) throw new Error('Sign in to ORBIT to access Gaming.');
  return user.getIdToken(forceRefresh);
}

async function gamingFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const runRequest = async (forceRefresh: boolean) => {
    const token = await getFreshToken(forceRefresh);
    const headers = new Headers(init?.headers || {});
    headers.set('Authorization', `Bearer ${token}`);
    if (init?.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(resolveApiUrl(url), { ...init, headers });
  };

  let resp = await runRequest(false);
  if (resp.status === 401) {
    resp = await runRequest(true);
  }
  const data = (await resp.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (!resp.ok) {
    throw new Error(data.error || `Request failed (${resp.status})`);
  }
  return data;
}

export function useImposterverse(uid: string) {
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
  const wsAuthedRef = React.useRef(false);
  const wsAuthRetriedRef = React.useRef(false);
  const wsPingTimerRef = React.useRef<number | null>(null);
  const reconnectTimerRef = React.useRef<number | null>(null);
  const reconnectAttemptRef = React.useRef(0);
  const disposedRef = React.useRef(false);
  const lastMoveSentAtRef = React.useRef(0);
  const lastHttpMoveSentAtRef = React.useRef(0);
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

  const applyServerState = React.useCallback((nextState: ClientGameState | null) => {
    if (!nextState) return;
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
    for (const p of nextState.players) {
      if (p.uid !== uid && p.x >= 0 && p.y >= 0) {
        motionListenersRef.current.forEach((cb) =>
          cb({
            uid: p.uid,
            x: p.x,
            y: p.y,
            vx: p.vx,
            vy: p.vy,
            facing: p.facing,
          })
        );
      }
    }
  }, [uid]);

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
        applyServerState(sessionRes.state);
      }
    } catch (err) {
      if (!disposedRef.current) {
        setError(err instanceof Error ? err.message : 'Unable to load gaming rooms.');
      }
    } finally {
      if (!disposedRef.current) setLoadingRooms(false);
    }
  }, [applyServerState]);

  const sendAction = React.useCallback(
    async (event: string, payload: Record<string, unknown> = {}) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN && wsAuthedRef.current) {
        ws.send(JSON.stringify({ event, payload }));
        return true;
      }

      // Reliable HTTP authoritative action fallback whenever WS is connecting or blocked by proxy
      try {
        const res = await gamingFetch<{ ok: boolean; left?: boolean; state: ClientGameState | null }>(
          '/api/gaming/action',
          {
            method: 'POST',
            body: JSON.stringify({ event, payload }),
          }
        );
        if (disposedRef.current) return false;
        setError(null);
        if (res.left) {
          setGameState(null);
          setActiveSession(null);
          void refreshRoomsAndSession();
        } else if (res.state) {
          applyServerState(res.state);
        }
        return true;
      } catch (err) {
        if (!disposedRef.current) {
          setError(err instanceof Error ? err.message : 'Game action failed.');
        }
        return false;
      }
    },
    [applyServerState, refreshRoomsAndSession]
  );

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
      token = await getFreshToken(false);
    } catch {
      return;
    }
    if (disposedRef.current) return;

    let ws: WebSocket;
    try {
      ws = new WebSocket(getWsUrl());
    } catch {
      return;
    }
    wsRef.current = ws;
    wsAuthedRef.current = false;
    wsAuthRetriedRef.current = false;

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

      if (msg.event === 'pong') {
        const info = msg.payload as { serverTime?: number };
        if (typeof info?.serverTime === 'number') {
          setClockOffsetMs(info.serverTime - Date.now());
        }
        return;
      }

      if (msg.event === 'auth:ok') {
        wsAuthedRef.current = true;
        setWsConnected(true);
        setError(null);
        if (wsPingTimerRef.current !== null) {
          window.clearInterval(wsPingTimerRef.current);
        }
        wsPingTimerRef.current = window.setInterval(() => {
          if (wsRef.current?.readyState === WebSocket.OPEN && wsAuthedRef.current) {
            wsRef.current.send(JSON.stringify({ event: 'ping', payload: {} }));
          }
        }, 18_000);
        const payload = msg.payload as { state?: ClientGameState | null };
        if (payload?.state) {
          applyServerState(payload.state);
        }
        return;
      }

      if (msg.event === 'room:state') {
        const nextState = msg.payload as ClientGameState | null;
        if (nextState) {
          applyServerState(nextState);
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
        const info = msg.payload as { code?: string; message?: string };
        if (info?.code === 'UNAUTHORIZED' && !wsAuthedRef.current && !wsAuthRetriedRef.current) {
          wsAuthRetriedRef.current = true;
          void getFreshToken(true)
            .then((fresh) => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ event: 'auth', payload: { token: fresh } }));
              }
            })
            .catch(() => {});
          return;
        }
        if (info?.message) {
          setError(info.message);
        }
      }
    };

    ws.onerror = () => {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        try {
          ws.close();
        } catch {
          // ignore close error
        }
      }
    };

    ws.onclose = () => {
      wsAuthedRef.current = false;
      setWsConnected(false);
      if (wsPingTimerRef.current !== null) {
        window.clearInterval(wsPingTimerRef.current);
        wsPingTimerRef.current = null;
      }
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
  }, [applyServerState, pushNotice, refreshRoomsAndSession]);

  React.useEffect(() => {
    disposedRef.current = false;
    void refreshRoomsAndSession();
    void connectWebSocket();

    return () => {
      disposedRef.current = true;
      if (wsPingTimerRef.current !== null) {
        window.clearInterval(wsPingTimerRef.current);
        wsPingTimerRef.current = null;
      }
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

  // Poll public lobby directory when not in a room
  React.useEffect(() => {
    if (gameState) return;
    const handle = window.setInterval(() => {
      void refreshRoomsAndSession();
    }, 6000);
    return () => window.clearInterval(handle);
  }, [gameState, refreshRoomsAndSession]);

  // Reliable HTTP state sync inside an active room whenever WebSocket is unavailable
  const activeRoomId = gameState?.roomId || null;
  const activePhase = gameState?.phase || null;

  React.useEffect(() => {
    if (!activeRoomId || wsConnected) return;
    let cancelled = false;
    const intervalMs =
      activePhase === 'playing' ||
      activePhase === 'role_reveal' ||
      activePhase === 'voting' ||
      activePhase === 'revote'
        ? 650
        : 950;

    const pollState = async () => {
      try {
        const res = await gamingFetch<{ state: ClientGameState | null }>('/api/gaming/state');
        if (cancelled || disposedRef.current) return;
        if (res.state) {
          applyServerState(res.state);
        } else {
          setGameState(null);
          setActiveSession(null);
          void refreshRoomsAndSession();
        }
      } catch {
        // Keep current state cleanly until next retry
      }
    };

    const handle = window.setInterval(() => {
      void pollState();
    }, intervalMs);

    return () => {
      cancelled = true;
      window.clearInterval(handle);
    };
  }, [activeRoomId, activePhase, wsConnected, applyServerState, refreshRoomsAndSession]);

  const createRoom = React.useCallback(
    async (opts: { roomName: string; visibility: RoomVisibility; maxPlayers: number }) => {
      setError(null);
      setBusyAction(true);
      try {
        const res = await gamingFetch<{ state: ClientGameState }>('/api/gaming/rooms/create', {
          method: 'POST',
          body: JSON.stringify(opts),
        });
        applyServerState(res.state);
        void connectWebSocket();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not create room.');
        throw err;
      } finally {
        setBusyAction(false);
      }
    },
    [applyServerState, connectWebSocket]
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
        applyServerState(res.state);
        void connectWebSocket();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to join room.');
        throw err;
      } finally {
        setBusyAction(false);
      }
    },
    [applyServerState, connectWebSocket]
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
        applyServerState(res.state);
        void connectWebSocket();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to join room.');
        throw err;
      } finally {
        setBusyAction(false);
      }
    },
    [applyServerState, connectWebSocket]
  );

  const leaveRoom = React.useCallback(async () => {
    setError(null);
    try {
      if (wsRef.current?.readyState === WebSocket.OPEN && wsAuthedRef.current) {
        wsRef.current.send(JSON.stringify({ event: 'room:leave', payload: {} }));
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
  }, [refreshRoomsAndSession]);

  const sendMove = React.useCallback(
    (x: number, y: number, vx = 0, vy = 0, facing = 0, force = false) => {
      const payload = {
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        vx: Math.round(vx),
        vy: Math.round(vy),
        facing: Number(facing.toFixed(3)),
      };
      const now = performance.now();
      if (wsRef.current?.readyState === WebSocket.OPEN && wsAuthedRef.current) {
        if (!force && now - lastMoveSentAtRef.current < 48) return;
        lastMoveSentAtRef.current = now;
        wsRef.current.send(JSON.stringify({ event: 'player:move', payload }));
        return;
      }
      if (!force && now - lastHttpMoveSentAtRef.current < 180) return;
      lastHttpMoveSentAtRef.current = now;
      void gamingFetch<{ state: ClientGameState | null }>('/api/gaming/action', {
        method: 'POST',
        body: JSON.stringify({ event: 'player:move', payload }),
      })
        .then((res) => {
          if (res.state && !disposedRef.current) {
            for (const p of res.state.players) {
              if (p.uid !== uid && p.x >= 0 && p.y >= 0) {
                motionListenersRef.current.forEach((cb) =>
                  cb({
                    uid: p.uid,
                    x: p.x,
                    y: p.y,
                    vx: p.vx,
                    vy: p.vy,
                    facing: p.facing,
                  })
                );
              }
            }
          }
        })
        .catch(() => {});
    },
    [uid]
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
      void sendAction('room:state');
    },
    toggleReady: () => void sendAction('room:ready'),
    selectColor: (suitColorId: string) => void sendAction('room:color', { suitColorId }),
    updateSettings: (patch: Partial<RoomSettings>) => void sendAction('room:settings', patch),
    kickPlayer: (targetUid: string) => void sendAction('room:kick', { targetUid }),
    closeRoom: () => void sendAction('room:close'),
    startMatch: () => void sendAction('room:start'),
    returnToLobby: () => void sendAction('room:return_lobby'),
    sendMove,
    toggleDoor: (doorId: string) => void sendAction('door:toggle', { doorId }),
    enterVent: (ventId: string) => void sendAction('vent:enter', { ventId }),
    moveVent: (targetVentId: string) => void sendAction('vent:move', { targetVentId }),
    exitVent: () => void sendAction('vent:exit'),
    completeTask: (taskId: TaskId) => void sendAction('task:complete', { taskId }),
    eliminatePlayer: (targetUid: string) => void sendAction('player:eliminate', { targetUid }),
    investigatePlayer: (targetUid: string) =>
      void sendAction('detective:investigate', { targetUid }),
    protectPlayer: (targetUid: string) => void sendAction('doctor:protect', { targetUid }),
    triggerSabotage: (type: SabotageType) => void sendAction('sabotage:trigger', { type }),
    repairSabotage: () => void sendAction('sabotage:repair'),
    reportBody: (bodyId?: string) => void sendAction('meeting:report', { bodyId }),
    callEmergency: () => void sendAction('meeting:emergency'),
    castVote: (targetUid: string) => void sendAction('vote:cast', { targetUid }),
    sendChat: (text: string, channel?: 'lobby' | 'meeting' | 'spectator') =>
      void sendAction('chat:send', { text, channel }),
  };
}
