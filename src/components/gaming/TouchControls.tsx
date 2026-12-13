import React, { useRef } from 'react';
import { DoorOpen, Hand } from 'lucide-react';
import type { NearbyInteractable } from '../../map/collision';
import type { MapVector2 } from '../../map/types';

export interface TouchExtraAction {
  id: string;
  label: string;
  tone: 'rose' | 'amber' | 'sky' | 'emerald' | 'teal';
  icon?: React.ReactNode;
  disabled?: boolean;
  onClick: () => void;
}

interface TouchControlsProps {
  onMoveVector: (vec: MapVector2) => void;
  onAction: () => void;
  nearby: NearbyInteractable | null;
  extraActions?: TouchExtraAction[];
}

const TONE_CLASSES: Record<TouchExtraAction['tone'], string> = {
  rose: 'border-rose-400/70 bg-rose-500 text-white active:bg-rose-400',
  amber: 'border-amber-300/80 bg-amber-400 text-slate-950 active:bg-amber-300',
  sky: 'border-sky-300/80 bg-sky-400 text-slate-950 active:bg-sky-300',
  emerald: 'border-emerald-300/80 bg-emerald-400 text-slate-950 active:bg-emerald-300',
  teal: 'border-teal-300/80 bg-teal-400 text-slate-950 active:bg-teal-300',
};

const MAX_RADIUS = 42;
const DEADZONE = 0.1;

export const TouchControls: React.FC<TouchControlsProps> = ({
  onMoveVector,
  onAction,
  nearby,
  extraActions = [],
}) => {
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const activePointerId = useRef<number | null>(null);
  const stickCenterRef = useRef<{ cx: number; cy: number } | null>(null);

  const setKnobTransform = (x: number, y: number) => {
    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  };

  const updateStick = (clientX: number, clientY: number) => {
    let center = stickCenterRef.current;
    if (!center && baseRef.current) {
      const rect = baseRef.current.getBoundingClientRect();
      center = { cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2 };
      stickCenterRef.current = center;
    }
    if (!center) return;

    let dx = clientX - center.cx;
    let dy = clientY - center.cy;
    const dist = Math.hypot(dx, dy);

    if (dist > MAX_RADIUS) {
      const scale = MAX_RADIUS / dist;
      dx *= scale;
      dy *= scale;
    }

    setKnobTransform(dx, dy);

    const rawMag = Math.min(1, dist / MAX_RADIUS);
    if (rawMag <= DEADZONE) {
      onMoveVector({ x: 0, y: 0 });
      return;
    }

    const rescaled = (rawMag - DEADZONE) / (1 - DEADZONE);
    const nx = dist > 0 ? (dx / dist) * rescaled : 0;
    const ny = dist > 0 ? (dy / dist) * rescaled : 0;
    onMoveVector({ x: nx, y: ny });
  };

  const resetStick = () => {
    activePointerId.current = null;
    stickCenterRef.current = null;
    setKnobTransform(0, 0);
    onMoveVector({ x: 0, y: 0 });
  };

  const actionLabel =
    nearby?.kind === 'door' ? 'Door' : nearby?.kind === 'task' ? 'Task' : 'Use';

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex select-none items-end justify-between px-4 pb-4 sm:px-6 sm:pb-5">
      <div
        ref={baseRef}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          const rect = e.currentTarget.getBoundingClientRect();
          stickCenterRef.current = {
            cx: rect.left + rect.width / 2,
            cy: rect.top + rect.height / 2,
          };
          activePointerId.current = e.pointerId;
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointerId.current === e.pointerId) {
            updateStick(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => {
          if (activePointerId.current === e.pointerId) {
            resetStick();
          }
        }}
        onPointerCancel={resetStick}
        onLostPointerCapture={resetStick}
        className="pointer-events-auto relative flex h-24 w-24 sm:h-28 sm:w-28 touch-none select-none items-center justify-center rounded-full border border-slate-600/70 bg-slate-900/70 backdrop-blur-xs"
      >
        <div
          ref={knobRef}
          className="h-10 w-10 sm:h-12 sm:w-12 rounded-full border border-sky-300/70 bg-sky-400/35 shadow-md will-change-transform"
          style={{ transform: 'translate3d(0px, 0px, 0)' }}
        />
      </div>

      <div className="pointer-events-auto flex max-w-[260px] select-none flex-wrap items-end justify-end gap-2">
        {extraActions.map((act) => (
          <button
            key={act.id}
            type="button"
            disabled={act.disabled}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (!act.disabled) act.onClick();
            }}
            className={`flex h-12 min-w-[76px] touch-none select-none items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold shadow-lg transition-colors disabled:cursor-not-allowed disabled:border-slate-700/70 disabled:bg-slate-900/70 disabled:text-slate-500 ${
              act.disabled ? '' : TONE_CLASSES[act.tone]
            }`}
          >
            {act.icon}
            <span>{act.label}</span>
          </button>
        ))}

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onAction();
          }}
          disabled={!nearby}
          className={`flex h-14 min-w-[70px] touch-none select-none flex-col items-center justify-center gap-0.5 rounded-xl border px-3.5 transition-colors ${
            nearby
              ? 'border-amber-300/80 bg-amber-500 text-slate-950 shadow-lg active:bg-amber-400'
              : 'border-slate-700/70 bg-slate-900/65 text-slate-500'
          }`}
        >
          {nearby?.kind === 'door' ? (
            <DoorOpen className="h-5 w-5" />
          ) : (
            <Hand className="h-5 w-5" />
          )}
          <span className="text-[11px] font-bold">{actionLabel}</span>
        </button>
      </div>
    </div>
  );
};
