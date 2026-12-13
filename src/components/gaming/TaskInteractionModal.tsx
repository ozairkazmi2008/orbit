import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, ShieldCheck, Wrench, X } from 'lucide-react';
import {
  SABOTAGE_NODES,
  STATION_TASKS,
  type SabotageType,
  type TaskId,
} from '../../../shared/imposterverse';
import { orbitAudio } from '../../map/audio';

interface TaskInteractionModalProps {
  mode: { kind: 'task'; taskId: TaskId } | { kind: 'sabotage'; sabotageType: SabotageType } | null;
  isImposter?: boolean;
  onClose: () => void;
  onCompleteTask: (taskId: TaskId) => void;
  onRepairSabotage: () => void;
}

export function TaskInteractionModal({
  mode,
  isImposter = false,
  onClose,
  onCompleteTask,
  onRepairSabotage,
}: TaskInteractionModalProps) {
  useEffect(() => {
    if (!mode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, onClose]);

  if (!mode) return null;

  if (mode.kind === 'sabotage') {
    return (
      <SabotageRepairContent
        sabotageType={mode.sabotageType}
        onClose={onClose}
        onRepair={() => {
          orbitAudio.playTaskComplete();
          onRepairSabotage();
          onClose();
        }}
      />
    );
  }

  const taskDef = STATION_TASKS.find((t) => t.id === mode.taskId);
  if (!taskDef) return null;

  const finishTask = () => {
    orbitAudio.playTaskComplete();
    onCompleteTask(taskDef.id);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#050811]/78 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0e1525] p-6 text-slate-100 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">
              {taskDef.roomName} Terminal {isImposter ? '· Simulated Task' : ''}
            </span>
            <h3 className="font-display text-lg font-extrabold text-white mt-0.5">
              {taskDef.name}
            </h3>
            <p className="text-xs text-slate-400 mt-1">{taskDef.instruction}</p>
          </div>
          <button
            type="button"
            aria-label="Close task modal"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl bg-[#090d16] border border-slate-800 p-4">
          {(taskDef.kind === 'breaker_grid' || taskDef.kind === 'cargo_manifest') && (
            <ToggleSwitchTask
              labels={
                taskDef.kind === 'breaker_grid'
                  ? ['Relay Alpha', 'Relay Beta', 'Relay Gamma', 'Relay Delta']
                  : ['Crate Seal A', 'Crate Seal B', 'Manifest Log', 'Dock Lock']
              }
              onFinish={finishTask}
            />
          )}

          {(taskDef.kind === 'cryo_sequence' ||
            taskDef.kind === 'orbital_plot' ||
            taskDef.kind === 'security_sweep') && (
            <SequenceNodesTask
              count={taskDef.kind === 'cryo_sequence' ? 5 : 4}
              accentLabel={
                taskDef.kind === 'orbital_plot'
                  ? 'Waypoint'
                  : taskDef.kind === 'security_sweep'
                    ? 'Sector Cam'
                    : 'Node'
              }
              onFinish={finishTask}
            />
          )}

          {(taskDef.kind === 'plasma_stabilize' ||
            taskDef.kind === 'dish_calibrate' ||
            taskDef.kind === 'telescope_align' ||
            taskDef.kind === 'thruster_tune') && <SliderAlignTask onFinish={finishTask} />}

          {(taskDef.kind === 'bio_scan' ||
            taskDef.kind === 'shield_capacitor' ||
            taskDef.kind === 'oxygen_purge' ||
            taskDef.kind === 'galley_brew' ||
            taskDef.kind === 'emergency_beacon') && (
            <HoldChargeTask
              actionText={
                taskDef.kind === 'bio_scan'
                  ? 'Hold to Run Bio-Scan'
                  : taskDef.kind === 'emergency_beacon'
                    ? 'Hold to Upload Data'
                    : 'Hold to Complete Cycle'
              }
              onFinish={finishTask}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ToggleSwitchTask({ labels, onFinish }: { labels: string[]; onFinish: () => void }) {
  const [states, setStates] = useState<boolean[]>(() => labels.map(() => false));
  const toggle = (idx: number) => {
    const next = [...states];
    next[idx] = !next[idx];
    setStates(next);
    orbitAudio.playTaskClick(idx);
    if (next.every(Boolean)) {
      window.setTimeout(onFinish, 180);
    }
  };
  return (
    <div className="grid grid-cols-2 gap-3">
      {labels.map((label, idx) => {
        const active = states[idx];
        return (
          <button
            key={label}
            type="button"
            onClick={() => toggle(idx)}
            className={`flex min-h-[52px] items-center justify-between rounded-xl border px-3.5 py-3 text-left text-xs font-bold transition-colors ${
              active
                ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200'
                : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-500 hover:text-white'
            }`}
          >
            <span>{label}</span>
            <span className="font-mono text-[11px]">{active ? 'ON' : 'OFF'}</span>
          </button>
        );
      })}
    </div>
  );
}

function SequenceNodesTask({
  count,
  accentLabel,
  onFinish,
}: {
  count: number;
  accentLabel: string;
  onFinish: () => void;
}) {
  const [nextTarget, setNextTarget] = useState(1);
  const [order] = useState<number[]>(() => {
    const arr = Array.from({ length: count }, (_, i) => i + 1);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  });

  const tapNode = (num: number) => {
    if (num !== nextTarget) {
      orbitAudio.playTaskClick(-2);
      setNextTarget(1);
      return;
    }
    orbitAudio.playTaskClick(num);
    if (num >= count) {
      setNextTarget(count + 1);
      window.setTimeout(onFinish, 180);
    } else {
      setNextTarget(num + 1);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>Engage {accentLabel}s in ascending order</span>
        <span className="font-mono font-bold text-amber-300">
          {Math.min(nextTarget - 1, count)}/{count}
        </span>
      </div>
      <div className="grid grid-cols-5 gap-2">
        {order.map((num) => {
          const done = num < nextTarget;
          return (
            <button
              key={num}
              type="button"
              disabled={done}
              onClick={() => tapNode(num)}
              className={`flex h-14 items-center justify-center rounded-xl border font-mono text-base font-bold transition-all ${
                done
                  ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300'
                  : 'border-slate-700 bg-slate-800/80 text-white hover:border-sky-400 hover:bg-slate-700'
              }`}
            >
              {done ? <Check className="h-5 w-5" /> : num}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SliderAlignTask({ onFinish }: { onFinish: () => void }) {
  const [targetA] = useState(() => 25 + Math.floor(Math.random() * 55));
  const [targetB] = useState(() => 25 + Math.floor(Math.random() * 55));
  const [valA, setValA] = useState(12);
  const [valB, setValB] = useState(88);

  const alignedA = Math.abs(valA - targetA) <= 5;
  const alignedB = Math.abs(valB - targetB) <= 5;

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1.5 flex justify-between text-xs text-slate-300">
          <span>Primary Harmonic</span>
          <span className="font-mono text-sky-300">
            {valA}% / Target {targetA}%
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={valA}
          onChange={(e) => setValA(Number(e.target.value))}
          className="h-3 w-full cursor-pointer accent-sky-400"
        />
      </div>
      <div>
        <div className="mb-1.5 flex justify-between text-xs text-slate-300">
          <span>Secondary Harmonic</span>
          <span className="font-mono text-sky-300">
            {valB}% / Target {targetB}%
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={valB}
          onChange={(e) => setValB(Number(e.target.value))}
          className="h-3 w-full cursor-pointer accent-sky-400"
        />
      </div>
      <button
        type="button"
        disabled={!(alignedA && alignedB)}
        onClick={onFinish}
        className={`w-full rounded-xl py-3 text-sm font-bold transition-colors ${
          alignedA && alignedB
            ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            : 'cursor-not-allowed bg-slate-800 text-slate-500'
        }`}
      >
        {alignedA && alignedB ? 'Lock Alignment' : 'Align Both Channels Within 5%'}
      </button>
    </div>
  );
}

function HoldChargeTask({ actionText, onFinish }: { actionText: string; onFinish: () => void }) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!holding) return;
    let raf = 0;
    let last = performance.now();
    let finished = false;
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setProgress((prev) => {
        const next = Math.min(100, prev + dt * 78);
        if (next >= 100 && !finished) {
          finished = true;
          setHolding(false);
          window.setTimeout(onFinish, 120);
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [holding, onFinish]);

  return (
    <div className="space-y-4">
      <div className="h-4 w-full overflow-hidden rounded-lg border border-slate-700 bg-slate-900">
        <div
          className="h-full bg-sky-400 transition-[width] duration-75"
          style={{ width: `${progress}%` }}
        />
      </div>
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>Cycle Charge</span>
        <span className="font-mono text-slate-200">{Math.round(progress)}%</span>
      </div>
      <button
        type="button"
        onPointerDown={() => {
          orbitAudio.playTaskClick(1);
          setHolding(true);
        }}
        onPointerUp={() => setHolding(false)}
        onPointerLeave={() => setHolding(false)}
        onPointerCancel={() => setHolding(false)}
        className="w-full min-h-[50px] rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-400 active:bg-sky-300"
      >
        {actionText}
      </button>
    </div>
  );
}

function SabotageRepairContent({
  sabotageType,
  onClose,
  onRepair,
}: {
  sabotageType: SabotageType;
  onClose: () => void;
  onRepair: () => void;
}) {
  const node = SABOTAGE_NODES[sabotageType];
  const [stepsDone, setStepsDone] = useState<[boolean, boolean]>([false, false]);

  const flip = (idx: 0 | 1) => {
    orbitAudio.playTaskClick(idx);
    const next: [boolean, boolean] = [
      idx === 0 ? !stepsDone[0] : stepsDone[0],
      idx === 1 ? !stepsDone[1] : stepsDone[1],
    ];
    setStepsDone(next);
    if (next[0] && next[1]) {
      window.setTimeout(onRepair, 220);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#050811]/78 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#0e1525] border border-red-500/50 p-6 text-slate-100 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-red-400">
              <AlertTriangle className="w-3.5 h-3.5" />
              Emergency Repair — {node.roomName}
            </span>
            <h3 className="font-display text-lg font-extrabold text-white mt-0.5">{node.label}</h3>
            <p className="text-xs text-slate-300 mt-1">{node.description}</p>
          </div>
          <button
            type="button"
            aria-label="Close repair panel"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-[#090d16] border border-slate-800">
          {[0, 1].map((idx) => {
            const done = stepsDone[idx as 0 | 1];
            return (
              <button
                key={idx}
                type="button"
                onClick={() => flip(idx as 0 | 1)}
                className={`h-24 rounded-xl border font-display font-bold text-xs flex flex-col items-center justify-center gap-2 transition-all ${
                  done
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-red-950/50 hover:bg-red-900/50 border-red-500/60 text-red-200'
                }`}
              >
                {done ? <CheckCircle2 className="w-6 h-6" /> : <Wrench className="w-6 h-6" />}
                <span>{done ? 'STABILIZED' : `ENGAGE OVERRIDE ${idx + 1}`}</span>
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          Engage both manual overrides to restore normal ship systems.
        </p>
      </div>
    </div>
  );
}
