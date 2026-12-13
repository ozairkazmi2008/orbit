import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Compass,
  DoorOpen,
  Eye,
  EyeOff,
  FileSearch,
  Gamepad2,
  HeartHandshake,
  LogOut,
  Map as MapIcon,
  Maximize2,
  MessageSquare,
  Minimize2,
  Send,
  Shield,
  Skull,
  Sparkles,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  createInitialDoorsState,
  EMERGENCY_BUTTON_POS,
  getNearestInteractable,
  getOrbiterColor,
  getZoneLabelAtPosition,
  ORBIT_STATION_MAP,
  PLAYER_RADIUS,
  resolveCircleMovement,
  SABOTAGE_NODES,
  STATION_TASKS,
  VENT_NETWORK,
  type ClientGameState,
  type GamePlayerPublic,
  type PlayerBodyMarker,
  type SabotageType,
  type TaskId,
  type VentNode,
} from '../../../shared/imposterverse';
import type { RemoteMotionFrame } from '../../lib/imposterverseClient';
import { orbitAudio } from '../../map/audio';
import type { NearbyInteractable } from '../../map/collision';
import { OrbitMapRenderer, type Particle, type RenderPlayerState } from '../../map/renderer';
import type { DoorRuntimeState, MapVector2, PropDef } from '../../map/types';
import {
  CrewSuitSprite,
  getRoleMeta,
  isGameSoundMuted,
  playGameSfx,
  setGameSoundMuted,
} from './ImposterverseAssets';
import { InteractiveConsoleModal } from './InteractiveConsoleModal';
import { Minimap } from './Minimap';
import { TaskInteractionModal } from './TaskInteractionModal';
import { TouchControls, type TouchExtraAction } from './TouchControls';

interface MotionSample {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
}

interface OrbitStationBattlegroundProps {
  gameState: ClientGameState;
  currentUid: string;
  clockOffsetMs: number;
  subscribeMotion: (cb: (frame: RemoteMotionFrame) => void) => () => void;
  onMove: (x: number, y: number, vx?: number, vy?: number, facing?: number, force?: boolean) => void;
  onToggleDoor: (doorId: string) => void;
  onEnterVent: (ventId: string) => void;
  onMoveVent: (targetVentId: string) => void;
  onExitVent: () => void;
  onCompleteTask: (taskId: TaskId) => void;
  onEliminatePlayer: (targetUid: string) => void;
  onInvestigatePlayer: (targetUid: string) => void;
  onProtectPlayer: (targetUid: string) => void;
  onTriggerSabotage: (type: SabotageType) => void;
  onRepairSabotage: () => void;
  onReportBody: (bodyId?: string) => void;
  onCallEmergency: () => void;
  onSendChat: (text: string, channel?: 'spectator') => void;
  onLeaveRoom: () => void;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function OrbitStationBattleground({
  gameState,
  currentUid,
  clockOffsetMs,
  subscribeMotion,
  onMove,
  onToggleDoor,
  onEnterVent,
  onMoveVent,
  onExitVent,
  onCompleteTask,
  onEliminatePlayer,
  onInvestigatePlayer,
  onProtectPlayer,
  onTriggerSabotage,
  onRepairSabotage,
  onReportBody,
  onCallEmergency,
  onSendChat,
  onLeaveRoom,
}: OrbitStationBattlegroundProps) {
  const me = gameState.players.find((p) => p.uid === currentUid) || null;
  const myRole = gameState.privateState.myRole;
  const isImposter = myRole === 'imposter';
  const roleMeta = getRoleMeta(myRole);

  const [roleVisible, setRoleVisible] = useState(true);
  const [tacticalMapOpen, setTacticalMapOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [abilityPicker, setAbilityPicker] = useState<'detective' | 'doctor' | 'sabotage' | null>(null);
  const [spectatorChatOpen, setSpectatorChatOpen] = useState(false);
  const [specChatText, setSpecChatText] = useState('');
  const [mutedAudio, setMutedAudio] = useState(isGameSoundMuted());
  const [touchMode, setTouchMode] = useState(false);
  const [fakeCompletedTasks, setFakeCompletedTasks] = useState<Set<string>>(() => new Set());
  const [activeTaskModal, setActiveTaskModal] = useState<
    { kind: 'task'; taskId: TaskId } | { kind: 'sabotage'; sabotageType: SabotageType } | null
  >(null);
  const [activeConsoleProp, setActiveConsoleProp] = useState<PropDef | null>(null);
  const [remoteCameraList, setRemoteCameraList] = useState<RenderPlayerState[]>([]);
  const [hudPos, setHudPos] = useState<MapVector2>({ x: me?.x || 1950, y: me?.y || 605 });
  const [zoneName, setZoneName] = useState('Cafeteria');
  const [nearby, setNearby] = useState<NearbyInteractable | null>(null);
  const [nearbyBody, setNearbyBody] = useState<PlayerBodyMarker | null>(null);
  const [nearbyVent, setNearbyVent] = useState<VentNode | null>(null);
  const [killTarget, setKillTarget] = useState<GamePlayerPublic | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<OrbitMapRenderer | null>(null);
  const dprRef = useRef(1);
  const lowPowerRef = useRef(false);

  const gameStateRef = useRef<ClientGameState>(gameState);
  gameStateRef.current = gameState;

  const localPlayerRef = useRef({
    x: me?.x && me.x > 0 ? me.x : 1950,
    y: me?.y && me.y > 0 ? me.y : 605,
    vx: 0,
    vy: 0,
    facing: 0,
    walkCycle: 0,
  });
  const cameraRef = useRef({ x: localPlayerRef.current.x, y: localPlayerRef.current.y, shake: 0 });
  const keysHeldRef = useRef<Set<string>>(new Set());
  const touchVectorRef = useRef<MapVector2>({ x: 0, y: 0 });
  const doorsRef = useRef<Record<string, DoorRuntimeState>>(createInitialDoorsState());
  const particlesRef = useRef<Particle[]>([]);
  const remoteBuffersRef = useRef<Map<string, MotionSample[]>>(new Map());
  const remoteInterpRef = useRef<
    Map<string, { x: number; y: number; vx: number; vy: number; facing: number; walkCycle: number }>
  >(new Map());

  const activeModalOpenRef = useRef(false);
  const fakeCompletedRef = useRef(fakeCompletedTasks);
  const prevRoundRef = useRef(gameState.round);
  const prevVentRef = useRef<string | null>(me?.inVentId || null);

  fakeCompletedRef.current = fakeCompletedTasks;
  activeModalOpenRef.current = Boolean(
    activeTaskModal || activeConsoleProp || abilityPicker || tacticalMapOpen || spectatorChatOpen
  );

  useEffect(() => {
    setTouchMode('ontouchstart' in window || navigator.maxTouchPoints > 0);
    orbitAudio.setMuted(mutedAudio);
  }, [mutedAudio]);

  // Reset fake tasks if new round 1 match starts
  useEffect(() => {
    if (gameState.round === 1 && prevRoundRef.current !== 1) {
      setFakeCompletedTasks(new Set());
    }
  }, [gameState.round]);

  // Synchronize doors, player round spawns, vent hops, and remote snapshots
  useEffect(() => {
    if (gameState.doorsOpen) {
      for (const [id, isOpen] of Object.entries(gameState.doorsOpen)) {
        const cur = doorsRef.current[id];
        if (cur) {
          cur.isOpen = isOpen;
        } else {
          doorsRef.current[id] = { isOpen, openProgress: isOpen ? 1 : 0 };
        }
      }
    }

    const self = gameState.players.find((p) => p.uid === currentUid);
    const roundChanged = prevRoundRef.current !== gameState.round;
    const ventChanged = prevVentRef.current !== (self?.inVentId || null);

    if (self && self.x > 0 && self.y > 0) {
      const dist = Math.hypot(self.x - localPlayerRef.current.x, self.y - localPlayerRef.current.y);
      if (roundChanged || ventChanged || dist > 200) {
        localPlayerRef.current.x = self.x;
        localPlayerRef.current.y = self.y;
        localPlayerRef.current.vx = 0;
        localPlayerRef.current.vy = 0;
        if (roundChanged) {
          cameraRef.current.x = self.x;
          cameraRef.current.y = self.y;
        }
      }
      prevVentRef.current = self.inVentId;
    }
    prevRoundRef.current = gameState.round;

    const now = performance.now();
    const activeUids = new Set(gameState.players.map((p) => p.uid));
    for (const p of gameState.players) {
      if (p.uid === currentUid || p.x < 0 || p.y < 0) continue;
      let buf = remoteBuffersRef.current.get(p.uid);
      if (!buf) {
        buf = [];
        remoteBuffersRef.current.set(p.uid, buf);
      }
      const last = buf[buf.length - 1];
      if (!last || roundChanged || Math.hypot(p.x - last.x, p.y - last.y) > 3) {
        buf.push({
          t: now,
          x: p.x,
          y: p.y,
          vx: p.vx || 0,
          vy: p.vy || 0,
          facing: p.facing || 0,
        });
        if (buf.length > 5) buf.shift();
      }
    }
    for (const uid of remoteInterpRef.current.keys()) {
      if (!activeUids.has(uid)) remoteInterpRef.current.delete(uid);
    }
    for (const uid of remoteBuffersRef.current.keys()) {
      if (!activeUids.has(uid)) remoteBuffersRef.current.delete(uid);
    }
  }, [gameState, currentUid]);

  // High-frequency motion stream subscription (zero React state re-renders!)
  useEffect(() => {
    return subscribeMotion((frame) => {
      if (frame.uid === currentUid) return;
      let buf = remoteBuffersRef.current.get(frame.uid);
      if (!buf) {
        buf = [];
        remoteBuffersRef.current.set(frame.uid, buf);
      }
      buf.push({
        t: performance.now(),
        x: frame.x,
        y: frame.y,
        vx: frame.vx,
        vy: frame.vy,
        facing: frame.facing,
      });
      if (buf.length > 5) buf.shift();
    });
  }, [subscribeMotion, currentUid]);

  // Countdown UI timer
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now() + clockOffsetMs), 250);
    return () => window.clearInterval(id);
  }, [clockOffsetMs]);

  const myIncompleteTaskIds = useMemo(
    () =>
      new Set(
        gameState.privateState.assignedTasks.filter((t) => !t.completed).map((t) => t.taskId)
      ),
    [gameState.privateState.assignedTasks]
  );

  const myCompletedTaskIds = useMemo(
    () =>
      isImposter
        ? fakeCompletedTasks
        : new Set(
            gameState.privateState.assignedTasks.filter((t) => t.completed).map((t) => t.taskId)
          ),
    [gameState.privateState.assignedTasks, isImposter, fakeCompletedTasks]
  );

  const assignedTaskSet = useMemo(
    () => new Set(gameState.privateState.assignedTasks.map((t) => t.taskId)),
    [gameState.privateState.assignedTasks]
  );

  const handleInteract = useCallback(() => {
    const state = gameStateRef.current;
    const self = state.players.find((p) => p.uid === currentUid);
    if (!self || !self.alive || self.inVentId) return;
    if (activeModalOpenRef.current) return;

    const assignedSet = new Set<string>(
      state.privateState.assignedTasks.map((t) => t.taskId)
    );
    const completedSet =
      state.privateState.myRole === 'imposter'
        ? fakeCompletedRef.current
        : new Set<string>(
            state.privateState.assignedTasks.filter((t) => t.completed).map((t) => t.taskId)
          );

    const found = getNearestInteractable(
      { x: localPlayerRef.current.x, y: localPlayerRef.current.y },
      ORBIT_STATION_MAP,
      completedSet,
      assignedSet
    );
    if (!found) return;

    if (found.kind === 'door') {
      const nextOpen = !doorsRef.current[found.door.id]?.isOpen;
      orbitAudio.playDoorToggle(nextOpen);
      cameraRef.current.shake = 4;
      onToggleDoor(found.door.id);
    } else if (found.kind === 'task') {
      orbitAudio.playTaskOpen();
      keysHeldRef.current.clear();
      setActiveTaskModal({ kind: 'task', taskId: found.task.id as TaskId });
    } else if (found.kind === 'prop') {
      orbitAudio.playTaskOpen();
      keysHeldRef.current.clear();
      setActiveConsoleProp(found.prop);
    }
  }, [currentUid, onToggleDoor]);

  const handleVentToggle = useCallback(() => {
    const state = gameStateRef.current;
    const self = state.players.find((p) => p.uid === currentUid);
    if (!self || !self.alive || state.privateState.myRole !== 'imposter') return;

    if (self.inVentId) {
      orbitAudio.playDoorToggle(true);
      onExitVent();
      return;
    }

    const pos = localPlayerRef.current;
    let closest: VentNode | null = null;
    let bestD = 115;
    for (const v of VENT_NETWORK) {
      const d = Math.hypot(pos.x - v.x, pos.y - v.y);
      if (d < bestD) {
        bestD = d;
        closest = v;
      }
    }
    if (closest) {
      orbitAudio.playDoorToggle(false);
      onEnterVent(closest.id);
    }
  }, [currentUid, onEnterVent, onExitVent]);

  const handleReportNearestBody = useCallback(() => {
    const state = gameStateRef.current;
    const self = state.players.find((p) => p.uid === currentUid);
    if (!self || !self.alive || self.inVentId) return;
    const pos = localPlayerRef.current;
    const closest = state.bodies
      .filter((b) => !b.reported && Math.hypot(b.x - pos.x, b.y - pos.y) <= 165)
      .sort((a, b) => Math.hypot(a.x - pos.x, a.y - pos.y) - Math.hypot(b.x - pos.x, b.y - pos.y))[0];
    if (closest) {
      playGameSfx('alarm');
      onReportBody(closest.id);
    }
  }, [currentUid, onReportBody]);

  const handleEliminateNearest = useCallback(() => {
    const state = gameStateRef.current;
    const self = state.players.find((p) => p.uid === currentUid);
    if (!self || !self.alive || self.inVentId || state.privateState.myRole !== 'imposter') return;
    if (Date.now() + clockOffsetMs < state.privateState.killCooldownEndsAt) return;
    const pos = localPlayerRef.current;
    const target = state.players
      .filter(
        (p) =>
          p.uid !== currentUid &&
          p.alive &&
          p.revealedRole !== 'imposter' &&
          p.x > 0 &&
          Math.hypot(p.x - pos.x, p.y - pos.y) <= 140
      )
      .sort((a, b) => Math.hypot(a.x - pos.x, a.y - pos.y) - Math.hypot(b.x - pos.x, b.y - pos.y))[0];
    if (target) {
      playGameSfx('eliminate');
      onEliminatePlayer(target.uid);
    }
  }, [clockOffsetMs, currentUid, onEliminatePlayer]);

  // Keyboard bindings (WASD, Arrows, E/Space, M, V, R, Q, Escape)
  useEffect(() => {
    const isTyping = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const key = e.key.toLowerCase();

      if (key === 'escape') {
        if (activeTaskModal) setActiveTaskModal(null);
        else if (activeConsoleProp) setActiveConsoleProp(null);
        else if (abilityPicker) setAbilityPicker(null);
        else if (tacticalMapOpen) setTacticalMapOpen(false);
        else if (spectatorChatOpen) setSpectatorChatOpen(false);
        else if (isFullscreen) setIsFullscreen(false);
        return;
      }

      if (activeModalOpenRef.current) return;

      if (key === 'm') {
        e.preventDefault();
        keysHeldRef.current.clear();
        setTacticalMapOpen((v) => !v);
        return;
      }
      if (key === 'e' || key === ' ') {
        e.preventDefault();
        handleInteract();
        return;
      }
      if (key === 'v') {
        e.preventDefault();
        handleVentToggle();
        return;
      }
      if (key === 'r') {
        e.preventDefault();
        handleReportNearestBody();
        return;
      }
      if (key === 'q') {
        e.preventDefault();
        handleEliminateNearest();
        return;
      }

      if (
        key === 'w' ||
        key === 'a' ||
        key === 's' ||
        key === 'd' ||
        key === 'arrowup' ||
        key === 'arrowdown' ||
        key === 'arrowleft' ||
        key === 'arrowright'
      ) {
        e.preventDefault();
        keysHeldRef.current.add(key);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.key.toLowerCase());
    };

    const onBlur = () => keysHeldRef.current.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    abilityPicker,
    activeConsoleProp,
    activeTaskModal,
    handleEliminateNearest,
    handleInteract,
    handleReportNearestBody,
    handleVentToggle,
    isFullscreen,
    spectatorChatOpen,
    tacticalMapOpen,
  ]);

  // 60FPS Canvas Game & Physics Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!rendererRef.current) {
      rendererRef.current = new OrbitMapRenderer();
    }

    const mobileLike = typeof window !== 'undefined' && window.innerWidth < 820;
    let maxDpr = mobileLike ? 1.35 : 1.75;

    const handleResize = () => {
      const rect = stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      dprRef.current = dpr;
      canvas.width = Math.max(320, Math.floor(rect.width * dpr));
      canvas.height = Math.max(240, Math.floor(rect.height * dpr));
    };
    handleResize();

    const ro = new ResizeObserver(() => handleResize());
    ro.observe(stage);

    let rafId = 0;
    let lastTime = performance.now();
    let netSyncAccum = 0;
    let hudSyncAccum = 0;
    let sentIdleAfterStop = true;
    let lastHudX = -999;
    let lastHudY = -999;
    let lastZone = '';
    let lastNearbyKey = '';
    let lastBodyId = '';
    let lastVentId = '';
    let lastKillId = '';
    let frameSamples = 0;
    let avgFrameMs = 16.6;
    const remoteRenderList: RenderPlayerState[] = [];

    const step = (now: number) => {
      const rawMs = now - lastTime;
      const dt = Math.min(Math.max(rawMs / 1000, 0.001), 0.05);
      lastTime = now;
      const timeSec = now / 1000;

      if (rawMs > 0 && rawMs < 120) {
        avgFrameMs = avgFrameMs * 0.92 + rawMs * 0.08;
        frameSamples++;
        if (!lowPowerRef.current && frameSamples > 45 && avgFrameMs > 25) {
          lowPowerRef.current = true;
          maxDpr = mobileLike ? 1.05 : 1.35;
          handleResize();
        }
      }

      // 1. Smoothly animate blast doors
      const doorAlpha = 1 - Math.exp(-12 * dt);
      for (const d of ORBIT_STATION_MAP.doors) {
        const st = doorsRef.current[d.id];
        const target = st.isOpen ? 1 : 0;
        const diff = target - st.openProgress;
        st.openProgress = Math.abs(diff) > 0.005 ? st.openProgress + diff * doorAlpha : target;
      }

      const state = gameStateRef.current;
      const self = state.players.find((p) => p.uid === currentUid) || null;
      const isImposterViewer = state.privateState.myRole === 'imposter';

      // 2. Interpolate remote players
      remoteRenderList.length = 0;
      if (self) {
        const renderTime = now - 65;
        const followAlpha = 1 - Math.exp(-24 * dt);
        const rotAlpha = 1 - Math.exp(-18 * dt);

        for (const p of state.players) {
          if (p.uid === currentUid) continue;
          if (self.alive && !p.alive) continue;
          if (p.x < 0 || p.y < 0) continue;

          const buf = remoteBuffersRef.current.get(p.uid);
          let tx = p.x;
          let ty = p.y;
          let tvx = p.vx || 0;
          let tvy = p.vy || 0;
          let tfacing = p.facing || 0;

          if (buf && buf.length === 1) {
            const s = buf[0];
            const extrap = Math.min(0.1, Math.max(0, (renderTime - s.t) / 1000));
            tx = s.x + s.vx * extrap;
            ty = s.y + s.vy * extrap;
            tvx = s.vx;
            tvy = s.vy;
            tfacing = s.facing;
          } else if (buf && buf.length >= 2) {
            if (renderTime <= buf[0].t) {
              tx = buf[0].x;
              ty = buf[0].y;
              tvx = buf[0].vx;
              tvy = buf[0].vy;
              tfacing = buf[0].facing;
            } else if (renderTime >= buf[buf.length - 1].t) {
              const last = buf[buf.length - 1];
              const extrap = Math.min(0.11, (renderTime - last.t) / 1000);
              tx = last.x + last.vx * extrap;
              ty = last.y + last.vy * extrap;
              tvx = last.vx;
              tvy = last.vy;
              tfacing = last.facing;
            } else {
              for (let i = 0; i < buf.length - 1; i++) {
                const a = buf[i];
                const b = buf[i + 1];
                if (renderTime >= a.t && renderTime <= b.t) {
                  const span = Math.max(1, b.t - a.t);
                  const u = (renderTime - a.t) / span;
                  tx = a.x + (b.x - a.x) * u;
                  ty = a.y + (b.y - a.y) * u;
                  tvx = a.vx + (b.vx - a.vx) * u;
                  tvy = a.vy + (b.vy - a.vy) * u;
                  tfacing = lerpAngle(a.facing, b.facing, u);
                  break;
                }
              }
            }
          }

          let interp = remoteInterpRef.current.get(p.uid);
          if (!interp) {
            interp = { x: tx, y: ty, vx: tvx, vy: tvy, facing: tfacing, walkCycle: 0 };
            remoteInterpRef.current.set(p.uid, interp);
          } else {
            const prevX = interp.x;
            const prevY = interp.y;
            const dist = Math.hypot(tx - prevX, ty - prevY);
            if (dist > 220) {
              interp.x = tx;
              interp.y = ty;
            } else {
              interp.x += (tx - prevX) * followAlpha;
              interp.y += (ty - prevY) * followAlpha;
            }
            interp.vx = tvx;
            interp.vy = tvy;
            interp.facing = lerpAngle(interp.facing, tfacing, rotAlpha);
            const movedDist = Math.hypot(interp.x - prevX, interp.y - prevY);
            if (movedDist > 0.15) {
              interp.walkCycle += movedDist * 0.078;
            }
          }

          remoteRenderList.push({
            x: interp.x,
            y: interp.y,
            vx: interp.vx,
            vy: interp.vy,
            facing: interp.facing,
            walkCycle: interp.walkCycle,
            color: getOrbiterColor(p.suitColorId),
            label: p.displayName,
            alive: p.alive,
            protectedGlow:
              state.privateState.myRole === 'doctor' &&
              state.privateState.doctorProtectedUid === p.uid,
            isImposterTag: isImposterViewer && p.revealedRole === 'imposter',
          });
        }
      }

      // 3. Local movement physics + camera follow
      const lp = localPlayerRef.current;
      if (self && !self.inVentId) {
        let ix = 0;
        let iy = 0;
        if (!activeModalOpenRef.current) {
          const keys = keysHeldRef.current;
          ix = touchVectorRef.current.x;
          iy = touchVectorRef.current.y;
          if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
          if (keys.has('d') || keys.has('arrowright')) ix += 1;
          if (keys.has('w') || keys.has('arrowup')) iy -= 1;
          if (keys.has('s') || keys.has('arrowdown')) iy += 1;
          const mag = Math.hypot(ix, iy);
          if (mag > 1) {
            ix /= mag;
            iy /= mag;
          }
        }

        const speed = self.alive ? 430 : 370;
        const hasInput = Math.hypot(ix, iy) > 0.02;
        const targetVx = hasInput ? ix * speed : 0;
        const targetVy = hasInput ? iy * speed : 0;
        const blend = 1 - Math.exp(-(hasInput ? 20 : 24) * dt);
        lp.vx += (targetVx - lp.vx) * blend;
        lp.vy += (targetVy - lp.vy) * blend;
        if (!hasInput && Math.hypot(lp.vx, lp.vy) < 6) {
          lp.vx = 0;
          lp.vy = 0;
        }

        const moving = Math.hypot(lp.vx, lp.vy) > 1;
        if (moving) {
          const prevX = lp.x;
          const prevY = lp.y;
          const targetX = prevX + lp.vx * dt;
          const targetY = prevY + lp.vy * dt;

          if (self.alive) {
            const nextPos = resolveCircleMovement(
              { x: prevX, y: prevY },
              { x: targetX, y: targetY },
              PLAYER_RADIUS,
              ORBIT_STATION_MAP,
              doorsRef.current
            );
            lp.x = nextPos.x;
            lp.y = nextPos.y;
            if (Math.hypot(nextPos.x - targetX, nextPos.y - targetY) > 0.25) {
              lp.vx = (nextPos.x - prevX) / dt;
              lp.vy = (nextPos.y - prevY) / dt;
            }
          } else {
            lp.x = Math.max(40, Math.min(ORBIT_STATION_MAP.width - 40, targetX));
            lp.y = Math.max(40, Math.min(ORBIT_STATION_MAP.height - 40, targetY));
          }

          const movedDist = Math.hypot(lp.x - prevX, lp.y - prevY);
          if (movedDist > 0.15) {
            if (self.alive) orbitAudio.playFootstep(timeSec);
            lp.walkCycle += movedDist * 0.078;
            const desiredFacing = Math.atan2(hasInput ? iy : lp.vy, hasInput ? ix : lp.vx);
            lp.facing = lerpAngle(lp.facing, desiredFacing, 1 - Math.exp(-22 * dt));
            sentIdleAfterStop = false;
          } else if (hasInput) {
            lp.facing = lerpAngle(lp.facing, Math.atan2(iy, ix), 1 - Math.exp(-18 * dt));
          }
        }

        netSyncAccum += dt;
        if (netSyncAccum >= 0.05 && (moving || !sentIdleAfterStop)) {
          netSyncAccum = 0;
          if (!moving) sentIdleAfterStop = true;
          onMove(lp.x, lp.y, lp.vx, lp.vy, lp.facing, !moving);
        }

        const lookX = lp.x + lp.vx * 0.11;
        const lookY = lp.y + lp.vy * 0.11;
        const camLerp = 1 - Math.exp(-10 * dt);
        cameraRef.current.x += (lookX - cameraRef.current.x) * camLerp;
        cameraRef.current.y += (lookY - cameraRef.current.y) * camLerp;
      } else if (self?.inVentId) {
        const ventCamLerp = 1 - Math.exp(-10 * dt);
        cameraRef.current.x += (self.x - cameraRef.current.x) * ventCamLerp;
        cameraRef.current.y += (self.y - cameraRef.current.y) * ventCamLerp;
      }

      if (cameraRef.current.shake > 0.1) {
        cameraRef.current.shake *= Math.pow(0.05, dt);
      } else {
        cameraRef.current.shake = 0;
      }

      // 4. Proximity & HUD sync (throttled cleanly)
      const assignedSet = new Set<string>(
        state.privateState.assignedTasks.map((t) => t.taskId)
      );
      const completedSet =
        state.privateState.myRole === 'imposter'
          ? fakeCompletedRef.current
          : new Set<string>(
              state.privateState.assignedTasks.filter((t) => t.completed).map((t) => t.taskId)
            );

      const currentNearby =
        self?.alive && !self.inVentId
          ? getNearestInteractable(
              { x: lp.x, y: lp.y },
              ORBIT_STATION_MAP,
              completedSet,
              assignedSet
            )
          : null;

      const nearbyKey = currentNearby
        ? currentNearby.kind === 'task'
          ? `t:${currentNearby.task.id}`
          : currentNearby.kind === 'door'
            ? `d:${currentNearby.door.id}`
            : `p:${currentNearby.prop.id}`
        : '';
      if (nearbyKey !== lastNearbyKey) {
        lastNearbyKey = nearbyKey;
        setNearby(currentNearby);
      }

      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.14 && self) {
        hudSyncAccum = 0;
        const rx = Math.round(lp.x);
        const ry = Math.round(lp.y);
        if (Math.hypot(rx - lastHudX, ry - lastHudY) >= 14) {
          lastHudX = rx;
          lastHudY = ry;
          setHudPos({ x: rx, y: ry });
        }

        const z = getZoneLabelAtPosition({ x: lp.x, y: lp.y }, ORBIT_STATION_MAP);
        if (z !== lastZone) {
          lastZone = z;
          setZoneName(z);
        }

        if (activeConsoleProp?.interactiveType === 'security_cams') {
          setRemoteCameraList([...remoteRenderList]);
        }

        if (self.alive && !self.inVentId) {
          const bestBody =
            state.bodies
              .filter((b) => !b.reported && Math.hypot(lp.x - b.x, lp.y - b.y) < 165)
              .sort((a, b) => Math.hypot(lp.x - a.x, lp.y - a.y) - Math.hypot(lp.x - b.x, lp.y - b.y))[0] ||
            null;
          const bId = bestBody?.id || '';
          if (bId !== lastBodyId) {
            lastBodyId = bId;
            setNearbyBody(bestBody);
          }

          if (isImposterViewer) {
            const bestVent =
              VENT_NETWORK.filter((v) => Math.hypot(lp.x - v.x, lp.y - v.y) < 115).sort(
                (a, b) => Math.hypot(lp.x - a.x, lp.y - a.y) - Math.hypot(lp.x - b.x, lp.y - b.y)
              )[0] || null;
            const vId = bestVent?.id || '';
            if (vId !== lastVentId) {
              lastVentId = vId;
              setNearbyVent(bestVent);
            }

            const bestKill =
              state.players
                .filter(
                  (other) =>
                    other.uid !== currentUid &&
                    other.alive &&
                    other.revealedRole !== 'imposter' &&
                    other.x > 0 &&
                    Math.hypot(lp.x - other.x, lp.y - other.y) <= 140
                )
                .sort(
                  (a, b) => Math.hypot(lp.x - a.x, lp.y - a.y) - Math.hypot(lp.x - b.x, lp.y - b.y)
                )[0] || null;
            const kId = bestKill?.uid || '';
            if (kId !== lastKillId) {
              lastKillId = kId;
              setKillTarget(bestKill);
            }
          }
        } else {
          if (lastBodyId !== '') {
            lastBodyId = '';
            setNearbyBody(null);
          }
          if (lastVentId !== '') {
            lastVentId = '';
            setNearbyVent(null);
          }
          if (lastKillId !== '') {
            lastKillId = '';
            setKillTarget(null);
          }
        }
      }

      // 5. Render Skeld Cruiser Canvas
      const dpr = dprRef.current;
      const vw = canvas.width / dpr;
      const vh = canvas.height / dpr;
      const zoom = vw < 640 ? 0.68 : 0.86;
      const shakeX = cameraRef.current.shake
        ? (Math.random() - 0.5) * cameraRef.current.shake * 2
        : 0;
      const shakeY = cameraRef.current.shake
        ? (Math.random() - 0.5) * cameraRef.current.shake * 2
        : 0;

      const sabType = state.activeSabotage?.type || null;
      const renderSab = !sabType || sabType === 'navigation' ? 'none' : sabType;

      const localRenderPlayer: RenderPlayerState | null =
        self && !self.inVentId
          ? {
              x: lp.x,
              y: lp.y,
              vx: lp.vx,
              vy: lp.vy,
              facing: lp.facing,
              walkCycle: lp.walkCycle,
              color: getOrbiterColor(self.suitColorId),
              label: self.displayName,
              alive: self.alive,
              protectedGlow:
                state.privateState.myRole === 'doctor' &&
                state.privateState.doctorProtectedUid === self.uid,
              isImposterTag: isImposterViewer,
            }
          : null;

      ctx.save();
      ctx.scale(dpr, dpr);
      rendererRef.current!.render(
        ctx,
        vw,
        vh,
        cameraRef.current.x + shakeX,
        cameraRef.current.y + shakeY,
        zoom,
        timeSec,
        ORBIT_STATION_MAP,
        doorsRef.current,
        completedSet,
        currentNearby,
        localRenderPlayer,
        remoteRenderList,
        particlesRef.current,
        { showSpawns: false, showCollisions: false, showRoomLabels: true },
        renderSab,
        {
          assignedTaskIds: assignedSet,
          bodies: state.bodies,
          isImposter: isImposterViewer,
          blackoutVision:
            sabType === 'electrical' && Boolean(self?.alive) && !isImposterViewer,
          commsJammed: sabType === 'comms',
          lowPower: lowPowerRef.current,
        }
      );
      ctx.restore();

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [activeConsoleProp?.interactiveType, currentUid, onMove]);

  const activeSabotageType = gameState.activeSabotage?.type || null;
  const activeSabotageNode = activeSabotageType ? SABOTAGE_NODES[activeSabotageType] : null;
  const nearSabotageRepair =
    me?.alive &&
    !me.inVentId &&
    activeSabotageNode &&
    Math.hypot(activeSabotageNode.x - hudPos.x, activeSabotageNode.y - hudPos.y) <= 200
      ? activeSabotageNode
      : null;

  const nearEmergency =
    Boolean(me?.alive) &&
    !me?.inVentId &&
    Math.hypot(EMERGENCY_BUTTON_POS.x - hudPos.x, EMERGENCY_BUTTON_POS.y - hudPos.y) <= 220;
  const emergencyCooldownSec = Math.max(
    0,
    Math.ceil((gameState.emergencyCooldownEndsAt - nowMs) / 1000)
  );
  const canCallEmergency =
    nearEmergency &&
    (me?.meetingsLeft || 0) > 0 &&
    emergencyCooldownSec === 0 &&
    !(gameState.activeSabotage && gameState.activeSabotage.expiresAt !== null);

  const killCdSec = Math.max(
    0,
    Math.ceil((gameState.privateState.killCooldownEndsAt - nowMs) / 1000)
  );
  const sabotageCdSec = Math.max(
    0,
    Math.ceil((gameState.privateState.sabotageCooldownEndsAt - nowMs) / 1000)
  );
  const criticalCdSec =
    gameState.activeSabotage?.expiresAt !== null && gameState.activeSabotage?.expiresAt
      ? Math.max(0, Math.ceil((gameState.activeSabotage.expiresAt - nowMs) / 1000))
      : null;

  const commsJammedForCrew = activeSabotageType === 'comms' && !isImposter;
  const navMalfunctionForCrew = activeSabotageType === 'navigation' && !isImposter;
  const currentVent = me?.inVentId
    ? VENT_NETWORK.find((v) => v.id === me.inVentId) || null
    : null;

  const taskPct =
    gameState.totalCrewTasks > 0
      ? Math.min(100, Math.round((gameState.completedCrewTasks / gameState.totalCrewTasks) * 100))
      : 0;

  // Build analog mobile TouchControls actions
  const mobileExtraActions: TouchExtraAction[] = [];
  if (me?.alive) {
    if (nearbyBody) {
      mobileExtraActions.push({
        id: 'report',
        label: 'Report',
        tone: 'amber',
        icon: <Bell className="w-4 h-4" />,
        onClick: handleReportNearestBody,
      });
    }
    if (isImposter) {
      mobileExtraActions.push({
        id: 'sabotage',
        label: sabotageCdSec > 0 ? `Sab ${sabotageCdSec}s` : 'Sabotage',
        tone: 'rose',
        icon: <Zap className="w-4 h-4" />,
        disabled: Boolean(activeSabotageType) || sabotageCdSec > 0,
        onClick: () => setAbilityPicker('sabotage'),
      });
      if (nearbyVent || me.inVentId) {
        mobileExtraActions.push({
          id: 'vent',
          label: me.inVentId ? 'Exit' : 'Vent',
          tone: 'sky',
          icon: <Wind className="w-4 h-4" />,
          onClick: handleVentToggle,
        });
      }
      mobileExtraActions.push({
        id: 'eliminate',
        label: killCdSec > 0 ? `Kill ${killCdSec}s` : 'Eliminate',
        tone: 'rose',
        icon: <Skull className="w-4 h-4" />,
        disabled: !killTarget || killCdSec > 0 || Boolean(me.inVentId),
        onClick: handleEliminateNearest,
      });
    } else if (myRole === 'detective') {
      mobileExtraActions.push({
        id: 'detective',
        label: gameState.privateState.detectiveUsedThisRound ? 'Scanned' : 'Scan',
        tone: 'sky',
        icon: <FileSearch className="w-4 h-4" />,
        disabled: gameState.privateState.detectiveUsedThisRound,
        onClick: () => setAbilityPicker('detective'),
      });
    } else if (myRole === 'doctor') {
      mobileExtraActions.push({
        id: 'doctor',
        label: gameState.privateState.doctorUsedThisRound ? 'Shielded' : 'Shield',
        tone: 'teal',
        icon: <HeartHandshake className="w-4 h-4" />,
        disabled: gameState.privateState.doctorUsedThisRound,
        onClick: () => setAbilityPicker('doctor'),
      });
    }
  }

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-40 bg-[#080c15] flex flex-col text-slate-100 overflow-hidden'
          : 'bg-[#0E1117] border border-[#242B38] rounded-3xl overflow-hidden text-slate-100 shadow-[0_18px_50px_-14px_rgba(10,13,20,0.75)]'
      }
    >
      {/* Top HUD Bar */}
      <div className="px-4 py-3 bg-[#121824] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
        {/* Shared Task Bar */}
        <div className="flex-1 min-w-[200px] max-w-sm">
          <div className="flex items-center justify-between text-[11px] font-bold mb-1">
            <span className="uppercase tracking-wider text-slate-300">
              {commsJammedForCrew ? 'COMMS JAMMED — TELEMETRY OFFLINE' : 'Skeld Mission Progress'}
            </span>
            {!commsJammedForCrew && (
              <span className="text-teal-300 tabular-nums">
                {gameState.completedCrewTasks}/{gameState.totalCrewTasks}
              </span>
            )}
          </div>
          <div className="h-2.5 rounded-full bg-[#090d16] border border-slate-700 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                commsJammedForCrew ? 'bg-red-500/60 w-full animate-pulse' : 'bg-emerald-400'
              }`}
              style={!commsJammedForCrew ? { width: `${taskPct}%` } : undefined}
            />
          </div>
        </div>

        {/* Location + Round */}
        <div className="flex items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-[#090d16] border border-slate-700 font-semibold text-amber-300 inline-flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5" />
            {zoneName}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[#090d16] border border-slate-700 text-slate-300 tabular-nums">
            Round {gameState.round}
          </span>
        </div>

        {/* Quick Controls */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setTacticalMapOpen((v) => !v)}
            className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
              tacticalMapOpen
                ? 'bg-[#E14D5F] border-[#E14D5F] text-white'
                : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            Map (M)
          </button>

          <button
            type="button"
            title="Toggle On-Screen Stick"
            onClick={() => setTouchMode((v) => !v)}
            className={`min-h-[36px] min-w-[36px] px-2 rounded-xl border flex items-center justify-center ${
              touchMode
                ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                : 'bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
          </button>

          {!me?.alive && (
            <button
              type="button"
              onClick={() => setSpectatorChatOpen((v) => !v)}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-sky-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Spectator Chat
            </button>
          )}

          <button
            type="button"
            aria-label="Toggle Fullscreen"
            onClick={() => setIsFullscreen((v) => !v)}
            className="min-h-[36px] min-w-[36px] rounded-xl bg-slate-800 border border-slate-700 text-slate-300 flex items-center justify-center"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            aria-label="Toggle SFX mute"
            onClick={() => {
              const next = !mutedAudio;
              setMutedAudio(next);
              setGameSoundMuted(next);
              orbitAudio.setMuted(next);
            }}
            className="min-h-[36px] min-w-[36px] rounded-xl bg-slate-800 border border-slate-700 text-slate-300 flex items-center justify-center"
          >
            {mutedAudio ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onLeaveRoom}
            title="Leave Match"
            className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-red-950 text-slate-300 hover:text-red-200 border border-slate-700 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Exit
          </button>
        </div>
      </div>

      {/* Eliminated Spectator Banner */}
      {!me?.alive && (
        <div className="px-4 py-2 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 text-xs text-sky-300 shrink-0">
          <span>
            You were eliminated — <strong>Spectator Ghost Mode</strong> active. Glide freely through
            bulkheads to observe the ship.
          </span>
        </div>
      )}

      {/* Active Sabotage Alert Banner */}
      {activeSabotageNode && (
        <div
          className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs font-bold shrink-0 ${
            criticalCdSec !== null
              ? 'bg-red-950/90 border-red-500/60 text-red-200 animate-pulse'
              : 'bg-amber-950/80 border-amber-500/50 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {activeSabotageNode.alertTitle} — {activeSabotageNode.description}
            </span>
          </div>
          {criticalCdSec !== null && (
            <span className="px-2.5 py-0.5 rounded-lg bg-red-600 text-white font-mono tabular-nums">
              {criticalCdSec}s
            </span>
          )}
        </div>
      )}

      {/* Main Viewport + Tactical Rail */}
      <div
        className={
          isFullscreen
            ? 'flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12'
            : 'grid grid-cols-1 xl:grid-cols-12'
        }
      >
        {/* Skeld Cruiser Canvas Viewport */}
        <div
          ref={stageRef}
          className={
            isFullscreen
              ? 'xl:col-span-9 relative h-full min-h-[380px] bg-[#04060d] overflow-hidden select-none'
              : 'xl:col-span-9 relative h-[480px] sm:h-[580px] lg:h-[620px] bg-[#04060d] overflow-hidden select-none'
          }
        >
          <canvas ref={canvasRef} className="block w-full h-full" />

          {/* Top-Right Radar Minimap */}
          <div className="absolute top-3 right-3 z-20">
            <Minimap
              map={ORBIT_STATION_MAP}
              playerPos={hudPos}
              completedTasks={myCompletedTaskIds}
              assignedTaskIds={assignedTaskSet}
              doorStates={doorsRef.current}
              mode="radar"
              navMalfunction={navMalfunctionForCrew}
              hideTasksForComms={commsJammedForCrew}
              sabotageRoomId={activeSabotageNode?.roomId || null}
              onClick={() => setTacticalMapOpen(true)}
            />
          </div>

          {/* Imposter Vent Travel HUD (while inside a vent) */}
          {currentVent && me?.alive && isImposter && (
            <div className="absolute bottom-24 sm:bottom-20 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-sky-500/60 bg-[#0d1424]/95 px-4 py-2.5 shadow-2xl">
              <span className="text-xs font-bold text-sky-300 flex items-center gap-1.5 mr-1">
                <Wind className="w-4 h-4" />
                In {currentVent.label}
              </span>
              {currentVent.connectedTo.map((destId) => {
                const dest = VENT_NETWORK.find((v) => v.id === destId);
                if (!dest) return null;
                return (
                  <button
                    key={dest.id}
                    type="button"
                    onClick={() => {
                      orbitAudio.playTaskClick(1);
                      onMoveVent(dest.id);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs whitespace-nowrap"
                  >
                    Move → {dest.label.replace(' Vent', '')}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={handleVentToggle}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-xs whitespace-nowrap"
              >
                Exit Vent (V)
              </button>
            </div>
          )}

          {/* Contextual Desktop Action Prompt Pill */}
          {!touchMode && nearby && !currentVent && (
            <div className="absolute bottom-4 left-4 z-20 pointer-events-auto">
              <button
                type="button"
                onClick={handleInteract}
                className="px-4 py-2.5 rounded-2xl bg-[#0d1424]/92 border border-amber-400/60 hover:border-amber-300 text-white text-xs font-bold inline-flex items-center gap-2 shadow-xl backdrop-blur-xs"
              >
                <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-mono text-[10px] font-extrabold">
                  E
                </span>
                {nearby.kind === 'door' ? (
                  <>
                    <DoorOpen className="w-4 h-4 text-sky-300" />
                    <span>
                      {doorsRef.current[nearby.door.id]?.isOpen
                        ? `Close ${nearby.door.label}`
                        : `Open ${nearby.door.label}`}
                    </span>
                  </>
                ) : nearby.kind === 'task' ? (
                  <>
                    <Wrench className="w-4 h-4 text-amber-300" />
                    <span>
                      {isImposter ? `Fake Task: ${nearby.task.title}` : nearby.task.title}
                    </span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-teal-300" />
                    <span>Use {nearby.prop.label || 'Console'}</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Contextual Bottom-Right Action Pad (Desktop / Hybrid) */}
          {!touchMode && me?.alive && (
            <div className="absolute bottom-4 right-4 z-20 flex flex-wrap justify-end gap-2 max-w-[70%]">
              {nearSabotageRepair && (
                <button
                  type="button"
                  onClick={() =>
                    setActiveTaskModal({
                      kind: 'sabotage',
                      sabotageType: nearSabotageRepair.type,
                    })
                  }
                  className="min-h-[42px] px-4 py-2 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-display font-bold text-xs inline-flex items-center gap-2 shadow-lg animate-pulse whitespace-nowrap"
                >
                  <Wrench className="w-4 h-4" />
                  {nearSabotageRepair.actionLabel}
                </button>
              )}

              {nearbyBody && (
                <button
                  type="button"
                  onClick={handleReportNearestBody}
                  className="min-h-[42px] px-4 py-2 rounded-2xl bg-[#E14D5F] hover:bg-[#C93B4D] text-white font-display font-bold text-xs inline-flex items-center gap-2 shadow-lg whitespace-nowrap"
                >
                  <Bell className="w-4 h-4" />
                  Report {nearbyBody.victimName} (R)
                </button>
              )}

              {nearEmergency && (
                <button
                  type="button"
                  disabled={!canCallEmergency}
                  onClick={() => {
                    playGameSfx('alarm');
                    onCallEmergency();
                  }}
                  className={`min-h-[42px] px-4 py-2 rounded-2xl font-display font-bold text-xs inline-flex items-center gap-2 shadow-lg whitespace-nowrap ${
                    canCallEmergency
                      ? 'bg-red-600 hover:bg-red-500 text-white'
                      : 'bg-slate-800/90 text-slate-400 border border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                  {emergencyCooldownSec > 0
                    ? `Meeting (${emergencyCooldownSec}s)`
                    : `Emergency (${me?.meetingsLeft || 0})`}
                </button>
              )}

              {isImposter && (
                <>
                  {(nearbyVent || me.inVentId) && (
                    <button
                      type="button"
                      onClick={handleVentToggle}
                      className="min-h-[42px] px-4 py-2 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-xs inline-flex items-center gap-2 shadow-lg whitespace-nowrap"
                    >
                      <Wind className="w-4 h-4" />
                      {me.inVentId ? 'Exit Vent (V)' : 'Vent (V)'}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!killTarget || killCdSec > 0 || Boolean(me.inVentId)}
                    onClick={handleEliminateNearest}
                    className={`min-h-[42px] px-4 py-2 rounded-2xl font-display font-bold text-xs inline-flex items-center gap-2 shadow-lg whitespace-nowrap ${
                      killTarget && killCdSec === 0 && !me.inVentId
                        ? 'bg-red-600 hover:bg-red-500 text-white'
                        : 'bg-slate-900/90 text-slate-400 border border-slate-700 cursor-not-allowed'
                    }`}
                  >
                    <Skull className="w-4 h-4" />
                    {killCdSec > 0
                      ? `Eliminate (${killCdSec}s)`
                      : killTarget
                        ? `Eliminate ${killTarget.displayName.split(' ')[0]} (Q)`
                        : 'Eliminate (Q)'}
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(activeSabotageType) || sabotageCdSec > 0}
                    onClick={() => setAbilityPicker('sabotage')}
                    className={`min-h-[42px] px-4 py-2 rounded-2xl font-display font-bold text-xs inline-flex items-center gap-2 shadow-lg whitespace-nowrap ${
                      !activeSabotageType && sabotageCdSec === 0
                        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        : 'bg-slate-900/90 text-slate-400 border border-slate-700 cursor-not-allowed'
                    }`}
                  >
                    <Zap className="w-4 h-4" />
                    {sabotageCdSec > 0 ? `Sabotage (${sabotageCdSec}s)` : 'Sabotage'}
                  </button>
                </>
              )}

              {myRole === 'detective' && (
                <button
                  type="button"
                  disabled={gameState.privateState.detectiveUsedThisRound}
                  onClick={() => setAbilityPicker('detective')}
                  className={`min-h-[42px] px-4 py-2 rounded-2xl font-display font-bold text-xs inline-flex items-center gap-2 shadow-lg whitespace-nowrap ${
                    !gameState.privateState.detectiveUsedThisRound
                      ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                      : 'bg-slate-900/90 text-slate-400 border border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <FileSearch className="w-4 h-4" />
                  {gameState.privateState.detectiveUsedThisRound ? 'Scanned Round' : 'Investigate'}
                </button>
              )}

              {myRole === 'doctor' && (
                <button
                  type="button"
                  disabled={gameState.privateState.doctorUsedThisRound}
                  onClick={() => setAbilityPicker('doctor')}
                  className={`min-h-[42px] px-4 py-2 rounded-2xl font-display font-bold text-xs inline-flex items-center gap-2 shadow-lg whitespace-nowrap ${
                    !gameState.privateState.doctorUsedThisRound
                      ? 'bg-teal-500 hover:bg-teal-400 text-slate-950'
                      : 'bg-slate-900/90 text-slate-400 border border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <HeartHandshake className="w-4 h-4" />
                  {gameState.privateState.doctorUsedThisRound ? 'Shield Deployed' : 'Protect'}
                </button>
              )}
            </div>
          )}

          {/* Analog Thumbstick + Mobile Action Pad */}
          {touchMode && (
            <TouchControls
              onMoveVector={(vec) => {
                touchVectorRef.current = vec;
              }}
              onAction={handleInteract}
              nearby={nearby}
              extraActions={mobileExtraActions}
            />
          )}
        </div>

        {/* Right Panel: Secret Role Card + Assigned Tasks + Role Intel */}
        <aside className="xl:col-span-3 bg-[#121824] border-t xl:border-t-0 xl:border-l border-slate-800 p-4 space-y-4 overflow-y-auto">
          {/* Collapsible Secret Role Card */}
          <div className={`rounded-2xl p-3.5 border ${roleMeta.bgClass} ${roleMeta.borderClass}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                Secret Assignment
              </span>
              <button
                type="button"
                onClick={() => setRoleVisible((v) => !v)}
                className="text-xs text-slate-300 hover:text-white inline-flex items-center gap-1"
              >
                {roleVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {roleVisible ? 'Hide' : 'Peek'}
              </button>
            </div>
            {roleVisible ? (
              <div className="mt-2 space-y-1.5">
                <p className={`font-display text-lg font-extrabold ${roleMeta.textClass}`}>
                  {roleMeta.label}
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">{roleMeta.objective}</p>
                {isImposter && gameState.privateState.fellowImposters.length > 0 && (
                  <p className="text-[11px] text-red-300 pt-1 font-semibold">
                    Partner: {gameState.privateState.fellowImposters.map((f) => f.displayName).join(', ')}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-400">Role hidden for screen privacy.</p>
            )}
          </div>

          {/* Assigned Tasks Checklist */}
          <div className="rounded-2xl bg-[#090d16] border border-slate-800 p-3.5 space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              {isImposter ? 'Cover Tasks (Fake)' : 'Your Ship Tasks'}
            </h4>
            <div className="space-y-2">
              {gameState.privateState.assignedTasks.map((at) => {
                const def = STATION_TASKS.find((t) => t.id === at.taskId);
                if (!def) return null;
                const done = isImposter ? fakeCompletedTasks.has(at.taskId) : at.completed;
                return (
                  <div
                    key={at.taskId}
                    className={`p-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                      done
                        ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-300'
                        : 'bg-[#121824] border-slate-800 text-slate-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className={`font-semibold truncate ${done ? 'line-through' : ''}`}>
                        {def.name}
                      </p>
                      <p className="text-[10px] text-slate-400">{def.roomName}</p>
                    </div>
                    <span className="text-[10px] font-bold uppercase shrink-0">
                      {done ? 'Done' : 'Open'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Detective Clues Log */}
          {myRole === 'detective' && gameState.privateState.detectiveClues.length > 0 && (
            <div className="rounded-2xl bg-sky-950/30 border border-sky-700/40 p-3.5 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300">
                Investigation Log
              </h4>
              {gameState.privateState.detectiveClues.map((c, i) => (
                <div key={i} className="text-xs flex items-center justify-between gap-2">
                  <span className="text-slate-200">
                    R{c.round}: {c.targetName}
                  </span>
                  <span className={`font-bold ${c.isImposter ? 'text-red-400' : 'text-emerald-400'}`}>
                    {c.isImposter ? 'IMPOSTER' : 'CLEAN'}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Doctor Protection Log */}
          {myRole === 'doctor' && gameState.privateState.doctorPrivateNotices.length > 0 && (
            <div className="rounded-2xl bg-teal-950/30 border border-teal-700/40 p-3.5 space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-teal-300">
                Medical Shield Log
              </h4>
              {gameState.privateState.doctorPrivateNotices.map((line, i) => (
                <p key={i} className="text-xs text-teal-200">
                  {line}
                </p>
              ))}
            </div>
          )}

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Move: WASD / Arrows · Use/Door: E or Space · Map: M
            {isImposter ? ' · Vent: V · Eliminate: Q' : ''} · Report: R
          </p>
        </aside>
      </div>

      {/* Tactical Full Map Modal (M or Minimap Click) */}
      {tacticalMapOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#04070e]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setTacticalMapOpen(false)}
        >
          <div
            className="w-full max-w-4xl rounded-2xl border border-slate-700 bg-[#0d1424] p-4 sm:p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Orbit Skeld Cruiser — Tactical Deck Plan
                </h3>
                <p className="text-xs text-slate-400">
                  Yellow markers indicate assigned tasks · Green/Red bars show blast doors
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTacticalMapOpen(false)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <Minimap
              map={ORBIT_STATION_MAP}
              playerPos={hudPos}
              completedTasks={myCompletedTaskIds}
              assignedTaskIds={assignedTaskSet}
              doorStates={doorsRef.current}
              mode="tactical"
              navMalfunction={navMalfunctionForCrew}
              hideTasksForComms={commsJammedForCrew}
              sabotageRoomId={activeSabotageNode?.roomId || null}
            />
          </div>
        </div>
      )}

      {/* Task / Sabotage Repair Modal */}
      <TaskInteractionModal
        mode={activeTaskModal}
        isImposter={isImposter}
        onClose={() => setActiveTaskModal(null)}
        onCompleteTask={(taskId) => {
          if (isImposter) {
            setFakeCompletedTasks((prev) => new Set(prev).add(taskId));
          } else {
            onCompleteTask(taskId);
          }
        }}
        onRepairSabotage={onRepairSabotage}
      />

      {/* Interactive Ship Console Modal (Emergency Table, Security Cams, Repair Terminals, MedBay Analyzer) */}
      {activeConsoleProp && me && (
        <InteractiveConsoleModal
          prop={activeConsoleProp}
          sabotage={activeSabotageType}
          doorStates={doorsRef.current}
          completedTasks={myCompletedTaskIds}
          remotePlayers={remoteCameraList}
          bodies={gameState.bodies}
          isAlive={me.alive}
          emergencyMeetingsLeft={me.meetingsLeft}
          meetingCooldownRemaining={emergencyCooldownSec}
          onCallEmergency={() => {
            playGameSfx('alarm');
            onCallEmergency();
          }}
          onResolveSabotage={onRepairSabotage}
          onClose={() => setActiveConsoleProp(null)}
        />
      )}

      {/* Ability Selector Modal (Detective / Doctor / Sabotage) */}
      {abilityPicker && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setAbilityPicker(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#121824] border border-slate-700 p-5 text-slate-100 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                {abilityPicker === 'sabotage'
                  ? 'Trigger Ship Sabotage'
                  : abilityPicker === 'detective'
                    ? 'Detective Scan — Pick Suspect'
                    : 'Doctor Shield — Protect Crew'}
              </h3>
              <button
                type="button"
                onClick={() => setAbilityPicker(null)}
                className="p-2 rounded-xl bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {abilityPicker === 'sabotage' ? (
              <div className="space-y-2.5">
                {Object.values(SABOTAGE_NODES).map((node) => (
                  <button
                    key={node.type}
                    type="button"
                    onClick={() => {
                      playGameSfx('alarm');
                      onTriggerSabotage(node.type);
                      setAbilityPicker(null);
                    }}
                    className="w-full p-3.5 rounded-xl bg-[#090d16] border border-slate-800 hover:border-red-500/70 text-left space-y-1 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display font-bold text-sm text-white">{node.label}</span>
                      <span className="text-[11px] text-amber-300 font-semibold">
                        {node.roomName}
                        {node.criticalSeconds ? ` · ${node.criticalSeconds}s` : ''}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">{node.description}</p>
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {gameState.players
                  .filter((p) => p.alive && (abilityPicker === 'doctor' || p.uid !== currentUid))
                  .map((p) => {
                    const blockedConsecutive =
                      abilityPicker === 'doctor' &&
                      gameState.privateState.doctorLastProtectedUid === p.uid;
                    return (
                      <button
                        key={p.uid}
                        type="button"
                        disabled={blockedConsecutive}
                        onClick={() => {
                          playGameSfx('vote');
                          if (abilityPicker === 'detective') onInvestigatePlayer(p.uid);
                          else onProtectPlayer(p.uid);
                          setAbilityPicker(null);
                        }}
                        className="w-full p-3 rounded-xl bg-[#090d16] border border-slate-800 hover:border-sky-400 disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <CrewSuitSprite suitColorId={p.suitColorId} size={34} />
                          <span className="text-sm font-bold text-white">
                            {p.displayName} {p.uid === currentUid ? '(You)' : ''}
                          </span>
                        </div>
                        {blockedConsecutive ? (
                          <span className="text-[10px] text-amber-400 font-semibold">
                            Protected last round
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-sky-300 inline-flex items-center gap-1">
                            <Shield className="w-3.5 h-3.5" />
                            Select
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Spectator-Only Chat Drawer */}
      {spectatorChatOpen && !me?.alive && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSpectatorChatOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#121824] border border-slate-700 overflow-hidden flex flex-col h-[420px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-bold text-sky-300">Spectator Comms</h3>
                <p className="text-[11px] text-slate-400">Only visible to eliminated players</p>
              </div>
              <button
                type="button"
                onClick={() => setSpectatorChatOpen(false)}
                className="p-2 rounded-xl bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
              {gameState.spectatorMessages.length === 0 ? (
                <p className="text-slate-500 text-center py-8">No spectator messages yet.</p>
              ) : (
                gameState.spectatorMessages.map((m) => (
                  <div key={m.id}>
                    <span className="font-bold text-sky-300 mr-1.5">{m.senderName}:</span>
                    <span className="text-slate-200">{m.text}</span>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!specChatText.trim()) return;
                onSendChat(specChatText, 'spectator');
                setSpecChatText('');
              }}
              className="p-3 border-t border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={specChatText}
                onChange={(e) => setSpecChatText(e.target.value)}
                placeholder="Chat with fellow spectators..."
                className="flex-1 px-3 py-2 rounded-xl bg-[#090d16] border border-slate-700 text-xs text-white"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-sky-500 text-slate-950 font-bold text-xs inline-flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
