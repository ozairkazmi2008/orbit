import React from 'react';
import { AlertTriangle, Check, CheckCircle2, Lock, Radio, ShieldCheck, Wrench, X, Zap } from 'lucide-react';
import {
  SABOTAGE_NODES,
  STATION_TASKS,
  type SabotageType,
  type TaskId,
} from '../../../shared/imposterverse';
import { playGameSfx } from './ImposterverseAssets';

interface TaskInteractionModalProps {
  mode: { kind: 'task'; taskId: TaskId } | { kind: 'sabotage'; sabotageType: SabotageType } | null;
  onClose: () => void;
  onCompleteTask: (taskId: TaskId) => void;
  onRepairSabotage: () => void;
}

const SYMBOLS = ['▲', '●', '◆', '★'];

export function TaskInteractionModal({
  mode,
  onClose,
  onCompleteTask,
  onRepairSabotage,
}: TaskInteractionModalProps) {
  if (!mode) return null;

  if (mode.kind === 'sabotage') {
    return (
      <SabotageRepairContent
        sabotageType={mode.sabotageType}
        onClose={onClose}
        onRepair={() => {
          playGameSfx('task');
          onRepairSabotage();
          onClose();
        }}
      />
    );
  }

  const taskDef = STATION_TASKS.find((t) => t.id === mode.taskId);
  if (!taskDef) return null;

  const finishTask = () => {
    playGameSfx('task');
    onCompleteTask(taskDef.id);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#161B22] border border-slate-700 p-5 text-slate-100 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">
              {taskDef.roomName} Terminal
            </span>
            <h3 className="font-display text-lg font-extrabold text-white mt-0.5">{taskDef.name}</h3>
            <p className="text-xs text-slate-400 mt-1">{taskDef.instruction}</p>
          </div>
          <button
            type="button"
            aria-label="Close task modal"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#0E1117] border border-slate-800 p-4">
          {taskDef.id === 'restore_power' && <RestorePowerGame onSolved={finishTask} />}
          {taskDef.id === 'connect_energy' && <ConnectEnergyGame onSolved={finishTask} />}
          {taskDef.id === 'calibrate_nav' && <CalibrateNavGame onSolved={finishTask} />}
          {taskDef.id === 'repair_comms' && <RepairCommsGame onSolved={finishTask} />}
          {taskDef.id === 'lab_samples' && <LabSamplesGame onSolved={finishTask} />}
          {taskDef.id === 'align_reactor' && <AlignReactorGame onSolved={finishTask} />}
          {taskDef.id === 'sync_security' && <SyncSecurityGame onSolved={finishTask} />}
          {taskDef.id === 'data_transfer' && <DataTransferGame onSolved={finishTask} />}
        </div>
      </div>
    </div>
  );
}

// 1. Restore Power — 4 circuit breakers
function RestorePowerGame({ onSolved }: { onSolved: () => void }) {
  const [switches, setSwitches] = React.useState([false, true, false, false]);
  const toggle = (idx: number) => {
    playGameSfx('click');
    const next = switches.map((v, i) => (i === idx ? !v : v));
    setSwitches(next);
    if (next.every(Boolean)) {
      window.setTimeout(onSolved, 260);
    }
  };
  return (
    <div className="grid grid-cols-4 gap-3">
      {switches.map((on, i) => (
        <button
          key={i}
          type="button"
          onClick={() => toggle(i)}
          className={`h-24 rounded-2xl border flex flex-col items-center justify-center gap-2 font-mono text-xs font-bold transition-all ${
            on
              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
              : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:border-amber-400'
          }`}
        >
          <Zap className={`w-5 h-5 ${on ? 'text-emerald-300' : 'text-slate-500'}`} />
          <span>{on ? 'ON' : 'OFF'}</span>
        </button>
      ))}
    </div>
  );
}

// 2. Connect Energy Lines — match 4 conduit colors
const WIRES = [
  { id: 'red', label: 'Core Red', hex: '#EF4444' },
  { id: 'amber', label: 'Solar Amber', hex: '#F59E0B' },
  { id: 'teal', label: 'Pulse Teal', hex: '#14B8A6' },
  { id: 'blue', label: 'Cryo Blue', hex: '#3B82F6' },
];

function ConnectEnergyGame({ onSolved }: { onSolved: () => void }) {
  const [selectedLeft, setSelectedLeft] = React.useState<string | null>(null);
  const [rightOrder] = React.useState(() => [WIRES[2], WIRES[0], WIRES[3], WIRES[1]]);
  const [connected, setConnected] = React.useState<Set<string>>(new Set());

  const handleRightClick = (wireId: string) => {
    if (!selectedLeft) return;
    if (selectedLeft === wireId) {
      playGameSfx('click');
      const next = new Set(connected).add(wireId);
      setConnected(next);
      setSelectedLeft(null);
      if (next.size === WIRES.length) {
        window.setTimeout(onSolved, 260);
      }
    } else {
      playGameSfx('alarm');
      setSelectedLeft(null);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-[11px] text-slate-400 text-center">
        Tap a conduit on the left, then tap its matching color on the right.
      </p>
      <div className="grid grid-cols-2 gap-6">
        <div className="space-y-2.5">
          {WIRES.map((w) => {
            const done = connected.has(w.id);
            const active = selectedLeft === w.id;
            return (
              <button
                key={w.id}
                type="button"
                disabled={done}
                onClick={() => {
                  playGameSfx('click');
                  setSelectedLeft(w.id);
                }}
                className={`w-full min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between transition-all ${
                  done
                    ? 'opacity-45 border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                    : active
                      ? 'border-white scale-[1.03] bg-slate-800 text-white'
                      : 'border-slate-700 bg-slate-900 text-slate-200'
                }`}
              >
                <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: w.hex }} />
                <span>{w.label}</span>
              </button>
            );
          })}
        </div>
        <div className="space-y-2.5">
          {rightOrder.map((w) => {
            const done = connected.has(w.id);
            return (
              <button
                key={w.id}
                type="button"
                disabled={done}
                onClick={() => handleRightClick(w.id)}
                className={`w-full min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between transition-all ${
                  done
                    ? 'opacity-45 border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                    : 'border-slate-700 bg-slate-900 hover:border-amber-400 text-slate-200'
                }`}
              >
                <span>{done ? 'LINKED' : 'PORT'}</span>
                <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: w.hex }} />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// 3. Calibrate Navigation — align orbital vector inside green zone
function CalibrateNavGame({ onSolved }: { onSolved: () => void }) {
  const [pos, setPos] = React.useState(18);
  const [locked, setLocked] = React.useState(false);
  const inZone = pos >= 44 && pos <= 56;

  return (
    <div className="space-y-4">
      <div className="relative h-14 rounded-2xl bg-slate-900 border border-slate-700 overflow-hidden flex items-center px-3">
        <div
          className="absolute top-0 bottom-0 bg-emerald-500/20 border-x border-emerald-400/60"
          style={{ left: '44%', width: '12%' }}
        />
        <div
          className="w-4 h-10 rounded-md transition-all"
          style={{
            marginLeft: `calc(${pos}% - 8px)`,
            backgroundColor: inZone ? '#10B981' : '#E14D5F',
          }}
        />
      </div>
      <input
        type="range"
        min={5}
        max={95}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        className="w-full accent-[#E14D5F]"
      />
      <button
        type="button"
        disabled={!inZone || locked}
        onClick={() => {
          setLocked(true);
          window.setTimeout(onSolved, 200);
        }}
        className={`w-full min-h-[44px] rounded-xl font-display font-bold text-sm transition-colors ${
          inZone
            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
        }`}
      >
        {inZone ? 'Lock Orbital Vector' : 'Slide Indicator Into Green Target Band'}
      </button>
    </div>
  );
}

// 4. Repair Communications — dual frequency tuning
function RepairCommsGame({ onSolved }: { onSolved: () => void }) {
  const [freq, setFreq] = React.useState(25);
  const [phase, setPhase] = React.useState(78);
  const freqOk = Math.abs(freq - 62) <= 7;
  const phaseOk = Math.abs(phase - 38) <= 7;
  const ready = freqOk && phaseOk;

  return (
    <div className="space-y-4 text-xs">
      <div className="space-y-1.5">
        <div className="flex justify-between">
          <span className="text-slate-300">Carrier Frequency (Target: 55–69 MHz)</span>
          <span className={`font-mono font-bold ${freqOk ? 'text-emerald-400' : 'text-amber-300'}`}>
            {freq} MHz
          </span>
        </div>
        <input
          type="range"
          min={10}
          max={90}
          value={freq}
          onChange={(e) => setFreq(Number(e.target.value))}
          className="w-full accent-emerald-400"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between">
          <span className="text-slate-300">Relay Phase (Target: 31–45°)</span>
          <span className={`font-mono font-bold ${phaseOk ? 'text-emerald-400' : 'text-amber-300'}`}>
            {phase}°
          </span>
        </div>
        <input
          type="range"
          min={10}
          max={90}
          value={phase}
          onChange={(e) => setPhase(Number(e.target.value))}
          className="w-full accent-emerald-400"
        />
      </div>

      <button
        type="button"
        disabled={!ready}
        onClick={onSolved}
        className={`w-full min-h-[44px] rounded-xl font-display font-bold text-sm inline-flex items-center justify-center gap-2 ${
          ready
            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
        }`}
      >
        <Radio className="w-4 h-4" />
        {ready ? 'Reconnect Relay Dish' : 'Tune Both Dials Into Target Bands'}
      </button>
    </div>
  );
}

// 5. Organize Laboratory Samples — place vials 1-4 in order
function LabSamplesGame({ onSolved }: { onSolved: () => void }) {
  const [tray] = React.useState([3, 1, 4, 2]);
  const [placed, setPlaced] = React.useState<number[]>([]);
  const nextRequired = placed.length + 1;

  const pickVial = (num: number) => {
    if (num === nextRequired) {
      playGameSfx('click');
      const next = [...placed, num];
      setPlaced(next);
      if (next.length === 4) {
        window.setTimeout(onSolved, 240);
      }
    } else {
      playGameSfx('alarm');
    }
  };

  return (
    <div className="space-y-4">
      <div className="text-center text-xs text-slate-300">
        Tap bio-vials in ascending order (<span className="text-amber-300 font-bold">1 → 2 → 3 → 4</span>)
      </div>
      <div className="grid grid-cols-4 gap-3">
        {tray.map((num) => {
          const isDone = placed.includes(num);
          return (
            <button
              key={num}
              type="button"
              disabled={isDone}
              onClick={() => pickVial(num)}
              className={`h-20 rounded-2xl border font-mono text-lg font-extrabold flex flex-col items-center justify-center transition-all ${
                isDone
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                  : 'bg-slate-800 hover:border-sky-400 border-slate-700 text-sky-300'
              }`}
            >
              <span>#{num}</span>
              <span className="text-[10px] font-sans font-semibold text-slate-400">
                {isDone ? 'RACKED' : 'VIAL'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// 6. Align Reactor Controls — balance 3 magnetic rods between 42 and 58
function AlignReactorGame({ onSolved }: { onSolved: () => void }) {
  const [rods, setRods] = React.useState([22, 74, 30]);
  const allBalanced = rods.every((v) => v >= 42 && v <= 58);

  const updateRod = (idx: number, val: number) => {
    const next = rods.map((r, i) => (i === idx ? val : r));
    setRods(next);
  };

  return (
    <div className="space-y-4 text-xs">
      {rods.map((val, idx) => {
        const ok = val >= 42 && val <= 58;
        return (
          <div key={idx} className="space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-300">Stabilizer Rod {idx + 1} (42–58)</span>
              <span className={`font-mono font-bold ${ok ? 'text-emerald-400' : 'text-red-400'}`}>
                {val}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={90}
              value={val}
              onChange={(e) => updateRod(idx, Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
          </div>
        );
      })}
      <button
        type="button"
        disabled={!allBalanced}
        onClick={onSolved}
        className={`w-full min-h-[44px] rounded-xl font-display font-bold text-sm ${
          allBalanced
            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
        }`}
      >
        {allBalanced ? 'Engage Reactor Balance' : 'Center All 3 Rods (42% – 58%)'}
      </button>
    </div>
  );
}

// 7. Synchronize Security Systems — repeat 4-symbol code
function SyncSecurityGame({ onSolved }: { onSolved: () => void }) {
  const [target] = React.useState([2, 0, 3, 1]);
  const [step, setStep] = React.useState(0);
  const [errorFlash, setErrorFlash] = React.useState(false);

  const press = (symIdx: number) => {
    if (symIdx === target[step]) {
      playGameSfx('click');
      const next = step + 1;
      setStep(next);
      if (next >= target.length) {
        window.setTimeout(onSolved, 240);
      }
    } else {
      playGameSfx('alarm');
      setStep(0);
      setErrorFlash(true);
      window.setTimeout(() => setErrorFlash(false), 450);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-center gap-3 p-3 rounded-xl bg-slate-900 border border-slate-800">
        {target.map((symIdx, i) => (
          <span
            key={i}
            className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold border ${
              i < step
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                : 'bg-slate-800 border-slate-700 text-amber-300'
            }`}
          >
            {SYMBOLS[symIdx]}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-3">
        {SYMBOLS.map((sym, idx) => (
          <button
            key={sym}
            type="button"
            onClick={() => press(idx)}
            className={`h-16 rounded-2xl border text-2xl font-bold transition-colors ${
              errorFlash
                ? 'bg-red-900/50 border-red-500 text-red-200'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white'
            }`}
          >
            {sym}
          </button>
        ))}
      </div>
    </div>
  );
}

// 8. Complete Data Transfer — upload telemetry to 100%
function DataTransferGame({ onSolved }: { onSolved: () => void }) {
  const [progress, setProgress] = React.useState(0);
  const [streaming, setStreaming] = React.useState(false);

  React.useEffect(() => {
    if (!streaming || progress >= 100) return;
    const handle = window.setInterval(() => {
      setProgress((p) => {
        const next = Math.min(100, p + 8);
        if (next >= 100) {
          window.setTimeout(onSolved, 240);
        }
        return next;
      });
    }, 120);
    return () => window.clearInterval(handle);
  }, [streaming, progress, onSolved]);

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs">
          <span className="text-slate-300">Encrypted Orbital Telemetry</span>
          <span className="font-mono font-bold text-amber-300 tabular-nums">{progress}%</span>
        </div>
        <div className="h-4 rounded-full bg-slate-900 border border-slate-700 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#E14D5F] to-amber-400 transition-all duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
      <button
        type="button"
        disabled={streaming || progress >= 100}
        onClick={() => {
          playGameSfx('click');
          setStreaming(true);
        }}
        className="w-full min-h-[44px] rounded-xl bg-[#E14D5F] hover:bg-[#C93B4D] disabled:bg-slate-800 disabled:text-slate-400 text-white font-display font-bold text-sm transition-colors"
      >
        {progress >= 100
          ? 'Upload Complete!'
          : streaming
            ? 'Streaming Telemetry...'
            : 'Start Data Transfer'}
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
  const [stepsDone, setStepsDone] = React.useState<[boolean, boolean]>([false, false]);

  const flip = (idx: 0 | 1) => {
    playGameSfx('click');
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
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#161B22] border border-red-500/50 p-5 text-slate-100 shadow-2xl space-y-4">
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

        <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-[#0E1117] border border-slate-800">
          {[0, 1].map((idx) => {
            const done = stepsDone[idx as 0 | 1];
            return (
              <button
                key={idx}
                type="button"
                onClick={() => flip(idx as 0 | 1)}
                className={`h-24 rounded-2xl border font-display font-bold text-xs flex flex-col items-center justify-center gap-2 transition-all ${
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
          Engage both manual overrides to restore normal station telemetry.
        </p>
      </div>
    </div>
  );
}
