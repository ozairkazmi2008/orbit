import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, FlaskConical, ShieldAlert, Wrench, X } from 'lucide-react';
import { ORBIT_STATION_MAP, SABOTAGE_NODES, type SabotageType } from '../../../shared/imposterverse';
import { orbitAudio } from '../../map/audio';
import { OrbitMapRenderer, type RenderPlayerState } from '../../map/renderer';
import type { DoorRuntimeState, InteractiveAssetType, MapBodyPoint, PropDef } from '../../map/types';

interface InteractiveConsoleModalProps {
  prop: PropDef;
  sabotage: SabotageType | null;
  doorStates: Record<string, DoorRuntimeState>;
  completedTasks: Set<string>;
  remotePlayers?: RenderPlayerState[];
  bodies?: MapBodyPoint[];
  isAlive?: boolean;
  emergencyMeetingsLeft?: number;
  meetingCooldownRemaining?: number;
  onCallEmergency?: () => void;
  onResolveSabotage: () => void;
  onClose: () => void;
}

const CAMERA_FEEDS = [
  { id: 'cam_cafe', label: 'Cam 01 · Cafeteria', x: 1920, y: 760 },
  { id: 'cam_ueng', label: 'Cam 02 · Upper Eng', x: 860, y: 360 },
  { id: 'cam_admin', label: 'Cam 03 · Admin Hall', x: 2460, y: 1140 },
  { id: 'cam_nav', label: 'Cam 04 · Navigation', x: 3440, y: 1040 },
];

export const InteractiveConsoleModal: React.FC<InteractiveConsoleModalProps> = ({
  prop,
  sabotage,
  doorStates,
  completedTasks,
  remotePlayers = [],
  bodies = [],
  isAlive = true,
  emergencyMeetingsLeft = 0,
  meetingCooldownRemaining = 0,
  onCallEmergency,
  onResolveSabotage,
  onClose,
}) => {
  const kind: InteractiveAssetType = prop.interactiveType || 'repair_console';
  const [camIndex, setCamIndex] = useState(0);
  const camCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const playersRef = useRef<RenderPlayerState[]>(remotePlayers);
  const bodiesRef = useRef<MapBodyPoint[]>(bodies);
  const doorsRef = useRef<Record<string, DoorRuntimeState>>(doorStates);
  const sabotageRef = useRef<SabotageType | null>(sabotage);

  useEffect(() => {
    playersRef.current = remotePlayers;
  }, [remotePlayers]);

  useEffect(() => {
    bodiesRef.current = bodies;
  }, [bodies]);

  useEffect(() => {
    doorsRef.current = doorStates;
  }, [doorStates]);

  useEffect(() => {
    sabotageRef.current = sabotage;
  }, [sabotage]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (kind !== 'security_cams') return;
    const canvas = camCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderer = new OrbitMapRenderer();
    let raf = 0;

    const draw = (now: number) => {
      const feed = CAMERA_FEEDS[camIndex];
      const curSab = sabotageRef.current;
      const mapSab = !curSab || curSab === 'navigation' ? 'none' : curSab;
      renderer.render(
        ctx,
        canvas.width,
        canvas.height,
        feed.x,
        feed.y,
        0.52,
        now / 1000,
        ORBIT_STATION_MAP,
        doorsRef.current,
        completedTasks,
        null,
        null,
        playersRef.current,
        [],
        { showSpawns: false, showCollisions: false, showRoomLabels: true },
        mapSab,
        {
          bodies: bodiesRef.current,
          commsJammed: curSab === 'comms',
        }
      );
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [kind, camIndex, completedTasks]);

  const activeRepairTarget = sabotage ? SABOTAGE_NODES[sabotage] : null;
  const isCorrectRepairConsole = activeRepairTarget?.propId === prop.id;
  const isCriticalSabotage = sabotage === 'reactor' || sabotage === 'oxygen';
  const emergencyBlockedReason = !isAlive
    ? 'Eliminated crewmates cannot call emergency briefings.'
    : isCriticalSabotage
    ? 'Critical sabotage active! Resolve Reactor/O2 failure before calling a briefing.'
    : meetingCooldownRemaining > 0
    ? `Emergency button recharging (${meetingCooldownRemaining}s remaining).`
    : emergencyMeetingsLeft <= 0
    ? 'You have used all of your emergency briefings for this match.'
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050811]/78 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-700/80 bg-[#0d1424] p-6 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            {kind === 'security_cams' && <Camera className="h-5 w-5 text-red-400" />}
            {kind === 'emergency_meeting' && <ShieldAlert className="h-5 w-5 text-rose-400" />}
            {kind === 'repair_console' && <Wrench className="h-5 w-5 text-amber-400" />}
            {kind === 'lab_analyzer' && <FlaskConical className="h-5 w-5 text-teal-400" />}
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                {prop.label || 'Station Console'}
              </h2>
              <p className="text-xs text-slate-400">
                {kind === 'security_cams'
                  ? 'Live orbital sector surveillance monitor'
                  : kind === 'emergency_meeting'
                  ? 'Central crew briefing and emergency assembly'
                  : kind === 'lab_analyzer'
                  ? 'Exo-biological specimen telemetry analyzer'
                  : 'Primary system diagnostics and sabotage repair'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close console"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {kind === 'security_cams' && (
          <div className="mt-4 space-y-3">
            {sabotage === 'comms' ? (
              <div className="flex h-[240px] flex-col items-center justify-center rounded-lg border border-rose-500/40 bg-black p-4 text-center">
                <span className="font-mono text-sm font-bold text-rose-400">
                  SURVEILLANCE FEED OFFLINE
                </span>
                <span className="mt-1 text-xs text-slate-400">
                  Comms sabotage active. Restore Comms Relay in Communications.
                </span>
              </div>
            ) : (
              <div className="overflow-hidden rounded-lg border border-slate-700 bg-black">
                <canvas ref={camCanvasRef} width={540} height={270} className="block h-auto w-full" />
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CAMERA_FEEDS.map((feed, idx) => (
                <button
                  key={feed.id}
                  type="button"
                  onClick={() => {
                    orbitAudio.playTaskClick(idx);
                    setCamIndex(idx);
                  }}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                    camIndex === idx
                      ? 'border-sky-400 bg-sky-500/20 text-white'
                      : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {feed.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {kind === 'emergency_meeting' && (
          <div className="mt-4 space-y-4">
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 text-sm text-slate-300">
              <div className="flex items-center justify-between">
                <span>Station Alert Status</span>
                <span
                  className={`font-mono text-xs font-semibold ${
                    !sabotage ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {!sabotage ? 'NOMINAL' : `${sabotage.toUpperCase()} ALERT`}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span>Remaining Briefings</span>
                <span className="font-mono text-xs text-sky-300">
                  {emergencyMeetingsLeft} left
                </span>
              </div>
            </div>
            {emergencyBlockedReason ? (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                {emergencyBlockedReason}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  orbitAudio.playDoorToggle(false);
                  onCallEmergency?.();
                  onClose();
                }}
                className="w-full rounded-lg bg-rose-500 py-3.5 text-sm font-bold text-white transition-colors hover:bg-rose-400"
              >
                Call Emergency Briefing Now
              </button>
            )}
          </div>
        )}

        {kind === 'repair_console' && (
          <div className="mt-4 space-y-4">
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 text-sm text-slate-300">
              {!sabotage ? (
                <div className="flex items-center gap-2.5 text-emerald-300">
                  <CheckCircle2 className="h-5 w-5" />
                  <span>Subsystem diagnostics nominal. No emergency repairs needed.</span>
                </div>
              ) : isCorrectRepairConsole && activeRepairTarget ? (
                <div className="space-y-1">
                  <div className="font-semibold text-rose-300">
                    Active Alert: {activeRepairTarget.alertTitle}
                  </div>
                  <p className="text-xs text-slate-400">
                    Engage emergency override here to restore station subsystems immediately.
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="font-semibold text-amber-300">
                    Alert Active Elsewhere ({sabotage.toUpperCase()})
                  </div>
                  <p className="text-xs text-slate-400">
                    This terminal is healthy. Proceed to{' '}
                    <span className="font-semibold text-white">{activeRepairTarget?.roomName}</span>{' '}
                    to resolve the sabotage.
                  </p>
                </div>
              )}
            </div>
            {sabotage && isCorrectRepairConsole && activeRepairTarget && isAlive && (
              <button
                type="button"
                onClick={() => {
                  orbitAudio.playTaskComplete();
                  onResolveSabotage();
                  onClose();
                }}
                className="w-full rounded-lg bg-amber-400 py-3 text-sm font-semibold text-slate-950 hover:bg-amber-300"
              >
                {activeRepairTarget.actionLabel}
              </button>
            )}
          </div>
        )}

        {kind === 'lab_analyzer' && (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-3 gap-2.5 text-center">
              {['Cryo Pod A · Stable', 'Cryo Pod B · Active', 'Cryo Pod C · Dormant'].map((pod) => (
                <div
                  key={pod}
                  className="rounded-lg border border-teal-500/30 bg-teal-500/10 px-3 py-3 text-xs font-medium text-teal-200"
                >
                  {pod}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                orbitAudio.playTaskClick(2);
                onClose();
              }}
              className="w-full rounded-lg bg-teal-400 py-2.5 text-sm font-semibold text-slate-950 hover:bg-teal-300"
            >
              Close Lab Telemetry
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
