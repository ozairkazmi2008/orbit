import React from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bell,
  Compass,
  Eye,
  EyeOff,
  FileSearch,
  HeartHandshake,
  LogOut,
  Map as MapIcon,
  MessageSquare,
  Send,
  Shield,
  Skull,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  EMERGENCY_BUTTON_POS,
  getRoomAtPosition,
  MAP_HEIGHT,
  MAP_WIDTH,
  resolveStationMovement,
  SABOTAGE_NODES,
  STATION_CORRIDORS,
  STATION_ROOMS,
  STATION_TASKS,
  type ClientGameState,
  type SabotageType,
  type TaskId,
} from '../../../shared/imposterverse';
import {
  CrewSuitSprite,
  getRoleMeta,
  isGameSoundMuted,
  playGameSfx,
  setGameSoundMuted,
} from './ImposterverseAssets';
import { TaskInteractionModal } from './TaskInteractionModal';

interface OrbitStationBattlegroundProps {
  gameState: ClientGameState;
  currentUid: string;
  clockOffsetMs: number;
  onMove: (x: number, y: number, force?: boolean) => void;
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

export function OrbitStationBattleground({
  gameState,
  currentUid,
  clockOffsetMs,
  onMove,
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
  const me = gameState.players.find((p) => p.uid === currentUid);
  const myRole = gameState.privateState.myRole;
  const roleMeta = getRoleMeta(myRole);

  const [roleVisible, setRoleVisible] = React.useState(true);
  const [minimapOpen, setMinimapOpen] = React.useState(false);
  const [abilityPicker, setAbilityPicker] = React.useState<'detective' | 'doctor' | 'sabotage' | null>(null);
  const [spectatorChatOpen, setSpectatorChatOpen] = React.useState(false);
  const [specChatText, setSpecChatText] = React.useState('');
  const [mutedAudio, setMutedAudio] = React.useState(isGameSoundMuted());
  const [facing, setFacing] = React.useState<'left' | 'right'>('right');
  const [activeTaskModal, setActiveTaskModal] = React.useState<
    { kind: 'task'; taskId: TaskId } | { kind: 'sabotage'; sabotageType: SabotageType } | null
  >(null);
  const [nowMs, setNowMs] = React.useState(Date.now() + clockOffsetMs);

  const keysRef = React.useRef<{ up: boolean; down: boolean; left: boolean; right: boolean }>({
    up: false,
    down: false,
    left: false,
    right: false,
  });
  const localPosRef = React.useRef<{ x: number; y: number }>({
    x: me?.x || 600,
    y: me?.y || 175,
  });

  React.useEffect(() => {
    if (me && me.x > 0 && me.y > 0) {
      // Gently snap if server forced round spawn or large diff
      const d = Math.hypot(me.x - localPosRef.current.x, me.y - localPosRef.current.y);
      if (d > 140) {
        localPosRef.current = { x: me.x, y: me.y };
      }
    }
  }, [me?.x, me?.y, gameState.round]);

  // Synchronized 250ms UI countdown ticker
  React.useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now() + clockOffsetMs), 250);
    return () => window.clearInterval(id);
  }, [clockOffsetMs]);

  // Keyboard movement bindings
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (activeTaskModal) return;

      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') {
        keysRef.current.up = true;
        e.preventDefault();
      } else if (k === 's' || e.key === 'ArrowDown') {
        keysRef.current.down = true;
        e.preventDefault();
      } else if (k === 'a' || e.key === 'ArrowLeft') {
        keysRef.current.left = true;
        setFacing('left');
        e.preventDefault();
      } else if (k === 'd' || e.key === 'ArrowRight') {
        keysRef.current.right = true;
        setFacing('right');
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') keysRef.current.up = false;
      else if (k === 's' || e.key === 'ArrowDown') keysRef.current.down = false;
      else if (k === 'a' || e.key === 'ArrowLeft') keysRef.current.left = false;
      else if (k === 'd' || e.key === 'ArrowRight') keysRef.current.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activeTaskModal]);

  // 60fps local movement loop
  React.useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!activeTaskModal) {
        const k = keysRef.current;
        let dx = (k.right ? 1 : 0) - (k.left ? 1 : 0);
        let dy = (k.down ? 1 : 0) - (k.up ? 1 : 0);
        if (dx !== 0 || dy !== 0) {
          const len = Math.hypot(dx, dy);
          dx /= len;
          dy /= len;
          const speed = me?.alive ? 235 : 310;
          const targetX = localPosRef.current.x + dx * speed * dt;
          const targetY = localPosRef.current.y + dy * speed * dt;

          const resolved = me?.alive
            ? resolveStationMovement(localPosRef.current.x, localPosRef.current.y, targetX, targetY)
            : {
                x: Math.max(24, Math.min(MAP_WIDTH - 24, targetX)),
                y: Math.max(24, Math.min(MAP_HEIGHT - 24, targetY)),
              };

          if (resolved.x !== localPosRef.current.x || resolved.y !== localPosRef.current.y) {
            localPosRef.current = resolved;
            onMove(Math.round(resolved.x), Math.round(resolved.y));
          }
        }
      }
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeTaskModal, me?.alive, onMove]);

  const myX = me?.x && me.x > 0 ? me.x : localPosRef.current.x;
  const myY = me?.y && me.y > 0 ? me.y : localPosRef.current.y;
  const currentRoom = getRoomAtPosition(myX, myY);

  // Proximity checks
  const myIncompleteTaskIds = new Set(
    gameState.privateState.assignedTasks.filter((t) => !t.completed).map((t) => t.taskId)
  );
  const nearestAssignedTask =
    myRole !== 'imposter' && me?.alive
      ? STATION_TASKS.find(
          (t) => myIncompleteTaskIds.has(t.id) && Math.hypot(t.x - myX, t.y - myY) <= 135
        ) || null
      : null;

  const activeSabotageNode = gameState.activeSabotage
    ? SABOTAGE_NODES[gameState.activeSabotage.type]
    : null;
  const nearSabotageRepair =
    me?.alive &&
    activeSabotageNode &&
    Math.hypot(activeSabotageNode.x - myX, activeSabotageNode.y - myY) <= 145
      ? activeSabotageNode
      : null;

  const nearEmergency =
    Boolean(me?.alive) &&
    Math.hypot(EMERGENCY_BUTTON_POS.x - myX, EMERGENCY_BUTTON_POS.y - myY) <= 140;
  const emergencyCooldownSec = Math.max(
    0,
    Math.ceil((gameState.emergencyCooldownEndsAt - nowMs) / 1000)
  );
  const canCallEmergency =
    nearEmergency &&
    (me?.meetingsLeft || 0) > 0 &&
    emergencyCooldownSec === 0 &&
    !(gameState.activeSabotage && gameState.activeSabotage.expiresAt !== null);

  const nearbyBody = me?.alive
    ? gameState.bodies.find(
        (b) => !b.reported && Math.hypot(b.x - myX, b.y - myY) <= 145
      ) || null
    : null;

  const killTarget =
    myRole === 'imposter' && me?.alive
      ? gameState.players
          .filter(
            (p) =>
              p.uid !== currentUid &&
              p.alive &&
              p.revealedRole !== 'imposter' &&
              p.x > 0 &&
              Math.hypot(p.x - myX, p.y - myY) <= 130
          )
          .sort((a, b) => Math.hypot(a.x - myX, a.y - myY) - Math.hypot(b.x - myX, b.y - myY))[0] ||
        null
      : null;
  const killCdSec = Math.max(
    0,
    Math.ceil((gameState.privateState.killCooldownEndsAt - nowMs) / 1000)
  );
  const sabotageCdSec = Math.max(
    0,
    Math.ceil((gameState.privateState.sabotageCooldownEndsAt - nowMs) / 1000)
  );
  const reactorCdSec =
    gameState.activeSabotage?.expiresAt !== null && gameState.activeSabotage?.expiresAt
      ? Math.max(0, Math.ceil((gameState.activeSabotage.expiresAt - nowMs) / 1000))
      : null;

  const powerOutageActive =
    gameState.activeSabotage?.type === 'power' && myRole !== 'imposter' && Boolean(me?.alive);
  const commsJammed = gameState.activeSabotage?.type === 'comms';
  const navScrambled = gameState.activeSabotage?.type === 'nav';

  const taskPct =
    gameState.totalCrewTasks > 0
      ? Math.min(100, Math.round((gameState.completedCrewTasks / gameState.totalCrewTasks) * 100))
      : 0;

  const setDirPress = (dir: 'up' | 'down' | 'left' | 'right', active: boolean) => {
    keysRef.current[dir] = active;
    if (active && dir === 'left') setFacing('left');
    if (active && dir === 'right') setFacing('right');
  };

  return (
    <div className="bg-[#0E1117] border border-[#242B38] rounded-3xl overflow-hidden text-slate-100 shadow-[0_18px_50px_-14px_rgba(10,13,20,0.75)]">
      {/* Top HUD Bar */}
      <div className="px-4 py-3 bg-[#161B22] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        {/* Shared Task Bar */}
        <div className="flex-1 min-w-[200px] max-w-sm">
          <div className="flex items-center justify-between text-[11px] font-bold mb-1">
            <span className="uppercase tracking-wider text-slate-300">
              {commsJammed ? 'COMMS JAMMED — TELEMETRY OFFLINE' : 'Station Mission Progress'}
            </span>
            {!commsJammed && (
              <span className="text-teal-300 tabular-nums">
                {gameState.completedCrewTasks}/{gameState.totalCrewTasks}
              </span>
            )}
          </div>
          <div className="h-2.5 rounded-full bg-[#0E1117] border border-slate-700 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                commsJammed ? 'bg-red-500/60 w-full animate-pulse' : 'bg-emerald-400'
              }`}
              style={!commsJammed ? { width: `${taskPct}%` } : undefined}
            />
          </div>
        </div>

        {/* Deck Location + Round */}
        <div className="flex items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-[#0E1117] border border-slate-700 font-semibold text-amber-300 inline-flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5" />
            {currentRoom ? currentRoom.name : 'Station Corridor'}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[#0E1117] border border-slate-700 text-slate-300 tabular-nums">
            Round {gameState.round}
          </span>
        </div>

        {/* HUD Quick Toggles */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMinimapOpen((v) => !v)}
            className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
              minimapOpen
                ? 'bg-[#E14D5F] border-[#E14D5F] text-white'
                : 'bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            Radar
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
            aria-label="Toggle SFX mute"
            onClick={() => {
              const next = !mutedAudio;
              setMutedAudio(next);
              setGameSoundMuted(next);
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
        <div className="px-4 py-2 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 text-xs text-sky-300">
          <span>
            You were eliminated — <strong>Spectator Mode active</strong>. Glide freely through walls to watch the match.
          </span>
        </div>
      )}

      {/* Active Sabotage Alert Banner */}
      {activeSabotageNode && (
        <div
          className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs font-bold ${
            reactorCdSec !== null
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
          {reactorCdSec !== null && (
            <span className="px-2.5 py-0.5 rounded-lg bg-red-600 text-white font-mono tabular-nums">
              {reactorCdSec}s
            </span>
          )}
        </div>
      )}

      {/* Main 2D Orbit Station 01 Viewport + Side Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12">
        {/* 2D Map Stage */}
        <div className="xl:col-span-9 relative h-[430px] sm:h-[520px] bg-[#080B10] overflow-hidden select-none">
          {/* Starfield Background Image */}
          <img
            src="/src/assets/images/orbit_station_backdrop_1797154262588.jpg"
            alt=""
            className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
          />

          {/* Camera-Centered SVG Station Canvas */}
          <svg
            viewBox={`${Math.max(-80, Math.min(MAP_WIDTH - 640, myX - 360))} ${Math.max(
              -50,
              Math.min(MAP_HEIGHT - 410, myY - 230)
            )} 720 460`}
            className="w-full h-full relative z-10"
            preserveAspectRatio="xMidYMid slice"
          >
            <defs>
              <pattern id="stationDeckGrid" width="32" height="32" patternUnits="userSpaceOnUse">
                <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#1E293B" strokeWidth="0.8" />
              </pattern>
            </defs>

            {/* Hull Base Outline */}
            <rect
              x="20"
              y="20"
              width={MAP_WIDTH - 40}
              height={MAP_HEIGHT - 40}
              rx="28"
              fill="#0B0F17"
              fillOpacity="0.82"
              stroke="#334155"
              strokeWidth="4"
            />

            {/* Walkable Corridors */}
            {STATION_CORRIDORS.map((c, idx) => (
              <g key={`corr-${idx}`}>
                <rect
                  x={c.x}
                  y={c.y}
                  width={c.w}
                  height={c.h}
                  rx="8"
                  fill="#18202C"
                  stroke="#334155"
                  strokeWidth="2.5"
                />
                <rect x={c.x} y={c.y} width={c.w} height={c.h} fill="url(#stationDeckGrid)" opacity="0.6" />
              </g>
            ))}

            {/* 8 Station Rooms */}
            {STATION_ROOMS.map((room) => (
              <g key={room.id}>
                <rect
                  x={room.bounds.x}
                  y={room.bounds.y}
                  width={room.bounds.w}
                  height={room.bounds.h}
                  rx="16"
                  fill="#1C2432"
                  stroke={room.accentHex}
                  strokeOpacity="0.65"
                  strokeWidth="3"
                />
                <rect
                  x={room.bounds.x + 6}
                  y={room.bounds.y + 6}
                  width={room.bounds.w - 12}
                  height={room.bounds.h - 12}
                  rx="12"
                  fill="url(#stationDeckGrid)"
                  opacity="0.7"
                />
                <text
                  x={room.bounds.x + 16}
                  y={room.bounds.y + 26}
                  fill={room.accentHex}
                  fontSize="13"
                  fontWeight="700"
                  letterSpacing="1.2"
                >
                  {room.name.toUpperCase()}
                </text>
              </g>
            ))}

            {/* Emergency Meeting Console in Command Centre */}
            <g transform={`translate(${EMERGENCY_BUTTON_POS.x}, ${EMERGENCY_BUTTON_POS.y})`}>
              <circle r="24" fill="#1E293B" stroke="#F59E0B" strokeWidth="2.5" />
              <circle r="13" fill="#EF4444" stroke="#FEF3C7" strokeWidth="2" />
              <text y="36" textAnchor="middle" fill="#FDE68A" fontSize="10" fontWeight="700">
                EMERGENCY
              </text>
            </g>

            {/* Task Terminals */}
            {STATION_TASKS.map((t) => {
              const isAssignedIncomplete = myRole !== 'imposter' && myIncompleteTaskIds.has(t.id);
              const isAssignedDone =
                myRole !== 'imposter' &&
                gameState.privateState.assignedTasks.some((a) => a.taskId === t.id && a.completed);

              return (
                <g key={t.id} transform={`translate(${t.x}, ${t.y})`}>
                  {isAssignedIncomplete && (
                    <circle
                      r="23"
                      fill="#F59E0B"
                      fillOpacity="0.18"
                      stroke="#F59E0B"
                      strokeWidth="2"
                      strokeDasharray="4 3"
                    />
                  )}
                  <rect
                    x="-13"
                    y="-13"
                    width="26"
                    height="26"
                    rx="7"
                    fill={isAssignedDone ? '#065F46' : isAssignedIncomplete ? '#92400E' : '#1E293B'}
                    stroke={isAssignedDone ? '#10B981' : isAssignedIncomplete ? '#F59E0B' : '#475569'}
                    strokeWidth="2"
                  />
                  <text
                    y="4"
                    textAnchor="middle"
                    fill="#F8FAFC"
                    fontSize="11"
                    fontWeight="700"
                  >
                    {isAssignedDone ? '✓' : '⚙'}
                  </text>
                </g>
              );
            })}

            {/* Active Sabotage Beacon */}
            {activeSabotageNode && (
              <g transform={`translate(${activeSabotageNode.x}, ${activeSabotageNode.y})`}>
                <circle
                  r="30"
                  fill="#EF4444"
                  fillOpacity="0.24"
                  stroke="#EF4444"
                  strokeWidth="2.5"
                />
                <text y="-22" textAnchor="middle" fill="#FCA5A5" fontSize="11" fontWeight="800">
                  REPAIR!
                </text>
              </g>
            )}

            {/* Reported / Eliminated Body Markers */}
            {gameState.bodies.map((b) => (
              <g key={b.id} transform={`translate(${b.x - 20}, ${b.y - 20})`}>
                <circle cx="20" cy="20" r="22" fill="#EF4444" fillOpacity="0.22" />
                <path
                  d="M10 26L20 14L30 26L25 32H15L10 26Z"
                  fill="#EF4444"
                  stroke="#FEE2E2"
                  strokeWidth="2"
                />
                <text x="20" y="-4" textAnchor="middle" fill="#FCA5A5" fontSize="10" fontWeight="700">
                  DOWNED
                </text>
              </g>
            ))}

            {/* Crew Sprites (Alive + Dead Spectators if viewer is dead) */}
            {gameState.players
              .filter((p) => p.x > 0 && p.y > 0)
              .sort((a, b) => a.y - b.y)
              .map((p) => {
                const isSelf = p.uid === currentUid;
                const drawX = isSelf ? myX : p.x;
                const drawY = isSelf ? myY : p.y;
                const isImposterMate = p.revealedRole === 'imposter';

                return (
                  <g key={p.uid} transform={`translate(${drawX - 22}, ${drawY - 26})`}>
                    <foreignObject x="0" y="0" width="44" height="44">
                      <CrewSuitSprite
                        suitColorId={p.suitColorId}
                        alive={p.alive}
                        size={44}
                        facing={isSelf ? facing : 'right'}
                        isSelf={isSelf}
                      />
                    </foreignObject>
                    <text
                      x="22"
                      y="-4"
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill={isImposterMate ? '#FCA5A5' : isSelf ? '#FDE68A' : '#E2E8F0'}
                    >
                      {p.displayName.slice(0, 14)}
                    </text>
                  </g>
                );
              })}
          </svg>

          {/* Power Outage Visibility Mask */}
          {powerOutageActive && (
            <div
              className="absolute inset-0 z-20 pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle 135px at 50% 50%, rgba(0,0,0,0) 0%, rgba(6,8,12,0.75) 62%, rgba(4,6,10,0.96) 100%)',
              }}
            />
          )}

          {/* Mobile Virtual D-Pad Controls (Bottom Left) */}
          <div className="absolute bottom-3 left-3 z-30 grid grid-cols-3 gap-1 w-[124px] opacity-90 sm:opacity-75 hover:opacity-100">
            <div />
            <button
              type="button"
              aria-label="Move up"
              onPointerDown={() => setDirPress('up', true)}
              onPointerUp={() => setDirPress('up', false)}
              onPointerLeave={() => setDirPress('up', false)}
              className="h-10 rounded-xl bg-slate-900/90 border border-slate-700 active:bg-[#E14D5F] text-white flex items-center justify-center touch-none"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <div />
            <button
              type="button"
              aria-label="Move left"
              onPointerDown={() => setDirPress('left', true)}
              onPointerUp={() => setDirPress('left', false)}
              onPointerLeave={() => setDirPress('left', false)}
              className="h-10 rounded-xl bg-slate-900/90 border border-slate-700 active:bg-[#E14D5F] text-white flex items-center justify-center touch-none"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Move down"
              onPointerDown={() => setDirPress('down', true)}
              onPointerUp={() => setDirPress('down', false)}
              onPointerLeave={() => setDirPress('down', false)}
              className="h-10 rounded-xl bg-slate-900/90 border border-slate-700 active:bg-[#E14D5F] text-white flex items-center justify-center touch-none"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Move right"
              onPointerDown={() => setDirPress('right', true)}
              onPointerUp={() => setDirPress('right', false)}
              onPointerLeave={() => setDirPress('right', false)}
              className="h-10 rounded-xl bg-slate-900/90 border border-slate-700 active:bg-[#E14D5F] text-white flex items-center justify-center touch-none"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Minimap Radar Overlay */}
          {minimapOpen && (
            <div className="absolute top-3 right-3 z-30 w-56 rounded-2xl bg-[#0E1117]/95 border border-slate-700 p-3 shadow-2xl">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 mb-2">
                <span>{navScrambled ? 'RADAR SCRAMBLED' : 'ORBIT STATION 01'}</span>
                <button type="button" onClick={() => setMinimapOpen(false)} className="text-slate-400">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {navScrambled ? (
                <div className="h-28 rounded-xl bg-red-950/50 border border-red-800/60 flex items-center justify-center text-[11px] text-red-300 text-center px-2">
                  Navigation disrupted. Repair in Navigation Room.
                </div>
              ) : (
                <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} className="w-full h-28 bg-[#090C11] rounded-xl">
                  {STATION_ROOMS.map((r) => (
                    <rect
                      key={r.id}
                      x={r.bounds.x}
                      y={r.bounds.y}
                      width={r.bounds.w}
                      height={r.bounds.h}
                      rx="18"
                      fill="#1E293B"
                      stroke={r.accentHex}
                      strokeWidth="8"
                    />
                  ))}
                  {myRole !== 'imposter' &&
                    STATION_TASKS.filter((t) => myIncompleteTaskIds.has(t.id)).map((t) => (
                      <circle key={t.id} cx={t.x} cy={t.y} r="22" fill="#F59E0B" />
                    ))}
                  <circle cx={myX} cy={myY} r="26" fill="#FFFFFF" stroke="#E14D5F" strokeWidth="10" />
                </svg>
              )}
            </div>
          )}

          {/* Contextual Bottom-Right Action Pad */}
          <div className="absolute bottom-3 right-3 z-30 flex flex-wrap justify-end gap-2 max-w-[70%]">
            {nearSabotageRepair && (
              <button
                type="button"
                onClick={() =>
                  setActiveTaskModal({ kind: 'sabotage', sabotageType: nearSabotageRepair.type })
                }
                className="min-h-[44px] px-4 py-2 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-display font-bold text-xs inline-flex items-center gap-2 shadow-lg animate-pulse whitespace-nowrap"
              >
                <Wrench className="w-4 h-4" />
                Repair {nearSabotageRepair.label}
              </button>
            )}

            {nearestAssignedTask && (
              <button
                type="button"
                onClick={() => setActiveTaskModal({ kind: 'task', taskId: nearestAssignedTask.id })}
                className="min-h-[44px] px-4 py-2 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs inline-flex items-center gap-2 shadow-lg whitespace-nowrap"
              >
                <Wrench className="w-4 h-4" />
                {nearestAssignedTask.name}
              </button>
            )}

            {nearbyBody && (
              <button
                type="button"
                onClick={() => {
                  playGameSfx('alarm');
                  onReportBody(nearbyBody.id);
                }}
                className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#E14D5F] hover:bg-[#C93B4D] text-white font-display font-bold text-xs inline-flex items-center gap-2 shadow-lg whitespace-nowrap"
              >
                <Bell className="w-4 h-4" />
                Report {nearbyBody.victimName}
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
                className={`min-h-[44px] px-4 py-2 rounded-2xl font-display font-bold text-xs inline-flex items-center gap-2 shadow-lg whitespace-nowrap ${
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

            {/* Imposter Controls */}
            {myRole === 'imposter' && me?.alive && (
              <>
                <button
                  type="button"
                  disabled={!killTarget || killCdSec > 0}
                  onClick={() => {
                    if (!killTarget) return;
                    playGameSfx('eliminate');
                    onEliminatePlayer(killTarget.uid);
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-2xl font-display font-bold text-xs inline-flex items-center gap-2 shadow-lg whitespace-nowrap ${
                    killTarget && killCdSec === 0
                      ? 'bg-red-600 hover:bg-red-500 text-white'
                      : 'bg-slate-900/90 text-slate-400 border border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <Skull className="w-4 h-4" />
                  {killCdSec > 0
                    ? `Eliminate (${killCdSec}s)`
                    : killTarget
                      ? `Eliminate ${killTarget.displayName.split(' ')[0]}`
                      : 'Eliminate'}
                </button>

                <button
                  type="button"
                  disabled={Boolean(gameState.activeSabotage) || sabotageCdSec > 0}
                  onClick={() => setAbilityPicker('sabotage')}
                  className={`min-h-[44px] px-4 py-2 rounded-2xl font-display font-bold text-xs inline-flex items-center gap-2 shadow-lg whitespace-nowrap ${
                    !gameState.activeSabotage && sabotageCdSec === 0
                      ? 'bg-amber-600 hover:bg-amber-500 text-white'
                      : 'bg-slate-900/90 text-slate-400 border border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <Zap className="w-4 h-4" />
                  {sabotageCdSec > 0 ? `Sabotage (${sabotageCdSec}s)` : 'Sabotage'}
                </button>
              </>
            )}

            {/* Detective Control */}
            {myRole === 'detective' && me?.alive && (
              <button
                type="button"
                disabled={gameState.privateState.detectiveUsedThisRound}
                onClick={() => setAbilityPicker('detective')}
                className={`min-h-[44px] px-4 py-2 rounded-2xl font-display font-bold text-xs inline-flex items-center gap-2 shadow-lg whitespace-nowrap ${
                  !gameState.privateState.detectiveUsedThisRound
                    ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                    : 'bg-slate-900/90 text-slate-400 border border-slate-700 cursor-not-allowed'
                }`}
              >
                <FileSearch className="w-4 h-4" />
                {gameState.privateState.detectiveUsedThisRound ? 'Scanned Round' : 'Investigate'}
              </button>
            )}

            {/* Doctor Control */}
            {myRole === 'doctor' && me?.alive && (
              <button
                type="button"
                disabled={gameState.privateState.doctorUsedThisRound}
                onClick={() => setAbilityPicker('doctor')}
                className={`min-h-[44px] px-4 py-2 rounded-2xl font-display font-bold text-xs inline-flex items-center gap-2 shadow-lg whitespace-nowrap ${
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
        </div>

        {/* Right Panel: Secret Role Card + Assigned Tasks + Role Intel */}
        <aside className="xl:col-span-3 bg-[#161B22] border-t xl:border-t-0 xl:border-l border-slate-800 p-4 space-y-4">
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
                {myRole === 'imposter' && gameState.privateState.fellowImposters.length > 0 && (
                  <p className="text-[11px] text-red-300 pt-1 font-semibold">
                    Partner: {gameState.privateState.fellowImposters.map((f) => f.displayName).join(', ')}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-400">Role hidden for screen privacy.</p>
            )}
          </div>

          {/* Assigned Tasks List (or Imposter Sabotage Guide) */}
          {myRole === 'imposter' ? (
            <div className="rounded-2xl bg-[#0E1117] border border-slate-800 p-3.5 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-red-300">
                Imposter Playbook
              </h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Blend in around task terminals, trigger Reactor or Power sabotages to split the crew,
                and watch out for the Detective and Doctor shields.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#0E1117] border border-slate-800 p-3.5 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Your Station Tasks
              </h4>
              <div className="space-y-2">
                {gameState.privateState.assignedTasks.map((at) => {
                  const def = STATION_TASKS.find((t) => t.id === at.taskId);
                  if (!def) return null;
                  return (
                    <div
                      key={at.taskId}
                      className={`p-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                        at.completed
                          ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-300'
                          : 'bg-[#161B22] border-slate-800 text-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className={`font-semibold truncate ${at.completed ? 'line-through' : ''}`}>
                          {def.name}
                        </p>
                        <p className="text-[10px] text-slate-400">{def.roomName}</p>
                      </div>
                      <span className="text-[10px] font-bold uppercase shrink-0">
                        {at.completed ? 'Done' : 'Open'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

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
                  <span
                    className={`font-bold ${c.isImposter ? 'text-red-400' : 'text-emerald-400'}`}
                  >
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

          <p className="text-[11px] text-slate-500">
            Desktop: WASD or Arrow keys to move. Mobile: Touch D-Pad at bottom-left.
          </p>
        </aside>
      </div>

      {/* Ability Selector Modals (Detective / Doctor / Sabotage) */}
      {abilityPicker && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#161B22] border border-slate-700 p-5 text-slate-100 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                {abilityPicker === 'sabotage'
                  ? 'Trigger Station Sabotage'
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
                    className="w-full p-3.5 rounded-2xl bg-[#0E1117] border border-slate-800 hover:border-red-500/70 text-left space-y-1 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display font-bold text-sm text-white">{node.label}</span>
                      <span className="text-[11px] text-amber-300 font-semibold">{node.roomName}</span>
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
                        className="w-full p-3 rounded-2xl bg-[#0E1117] border border-slate-800 hover:border-sky-400 disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <CrewSuitSprite suitColorId={p.suitColorId} size={34} />
                          <span className="text-sm font-bold text-white">
                            {p.displayName} {p.uid === currentUid ? '(You)' : ''}
                          </span>
                        </div>
                        {blockedConsecutive ? (
                          <span className="text-[10px] text-amber-400 font-semibold">Protected last round</span>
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
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#161B22] border border-slate-700 overflow-hidden flex flex-col h-[420px]">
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
                className="flex-1 px-3 py-2 rounded-xl bg-[#0E1117] border border-slate-700 text-xs text-white"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-sky-500 text-slate-950 font-bold text-xs inline-flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Active Task or Sabotage Repair Interactive Modal */}
      <TaskInteractionModal
        mode={activeTaskModal}
        onClose={() => setActiveTaskModal(null)}
        onCompleteTask={onCompleteTask}
        onRepairSabotage={onRepairSabotage}
      />
    </div>
  );
}
