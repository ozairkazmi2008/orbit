import { useCallback, useEffect, useRef, useState } from 'react';

interface MobileJoystickProps {
  onMove: (x: number, y: number) => void;
  size?: number;
}

/**
 * Always-visible virtual circular analog joystick for touchscreen & mouse control.
 * Uses Pointer Events with setPointerCapture so players can steer with the left thumb
 * while simultaneously orbiting the 3D camera with the right thumb.
 */
export function MobileJoystick({ onMove, size = 132 }: MobileJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const maxRadiusRef = useRef<number>(size * 0.36);
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [engaged, setEngaged] = useState(false);

  const resetStick = useCallback(() => {
    const pointerId = activePointerId.current;
    activePointerId.current = null;
    if (pointerId !== null && baseRef.current) {
      try {
        if (baseRef.current.hasPointerCapture?.(pointerId)) {
          baseRef.current.releasePointerCapture(pointerId);
        }
      } catch {
        // Ignore if capture was already released by the browser
      }
    }
    setEngaged(false);
    setKnobOffset({ x: 0, y: 0 });
    onMoveRef.current(0, 0);
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) resetStick();
    };
    window.addEventListener('blur', resetStick);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('blur', resetStick);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      activePointerId.current = null;
      onMoveRef.current(0, 0);
    };
  }, [resetStick]);

  const emitFromClientPoint = useCallback((clientX: number, clientY: number) => {
    const maxRadius = Math.max(16, maxRadiusRef.current);
    const dx = clientX - centerRef.current.x;
    const dy = clientY - centerRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);
    const ox = dist > 0.001 ? Math.cos(angle) * clamped : 0;
    const oy = dist > 0.001 ? Math.sin(angle) * clamped : 0;

    setKnobOffset({ x: ox, y: oy });

    // Smooth radial deadzone & normalized output (magnitude 0..1 across full 360°)
    const normDist = clamped / maxRadius;
    if (normDist < 0.08) {
      onMoveRef.current(0, 0);
    } else {
      const scaled = (normDist - 0.08) / 0.92;
      onMoveRef.current((ox / clamped) * scaled, (oy / clamped) * scaled);
    }
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = baseRef.current?.getBoundingClientRect();
    if (!rect) return;
    activePointerId.current = e.pointerId;
    maxRadiusRef.current = rect.width * 0.36;
    centerRef.current = { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Fallback: continue tracking on window/element if capture isn't supported
    }
    setEngaged(true);
    emitFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    emitFromClientPoint(e.clientX, e.clientY);
  };

  const releasePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    resetStick();
  };

  const knobSize = Math.round(size * 0.42);

  return (
    <div
      ref={baseRef}
      role="application"
      aria-label="Virtual movement joystick"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={releasePointer}
      onPointerCancel={releasePointer}
      onLostPointerCapture={releasePointer}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative rounded-full select-none touch-none flex items-center justify-center transition-colors duration-150 ${
        engaged
          ? 'bg-[#121a28]/88 border-2 border-[#f0be62] shadow-[0_0_24px_rgba(240,190,98,0.28)]'
          : 'bg-[#0e1522]/76 border-2 border-[#e0be76]/55 shadow-[0_8px_24px_rgba(0,0,0,0.45)]'
      }`}
      style={{ width: size, height: size, touchAction: 'none', WebkitUserSelect: 'none' }}
    >
      {/* Inner precision guide ring */}
      <div
        className="absolute rounded-full border border-white/15 pointer-events-none"
        style={{ width: size * 0.66, height: size * 0.66 }}
      />

      {/* Directional arrow chevrons (Up / Down / Left / Right) */}
      <span className="absolute top-2.5 text-[10px] font-bold text-[#e0be76]/75 pointer-events-none leading-none">▲</span>
      <span className="absolute bottom-2.5 text-[10px] font-bold text-[#e0be76]/75 pointer-events-none leading-none">▼</span>
      <span className="absolute left-2.5 text-[10px] font-bold text-[#e0be76]/75 pointer-events-none leading-none">◄</span>
      <span className="absolute right-2.5 text-[10px] font-bold text-[#e0be76]/75 pointer-events-none leading-none">►</span>

      {/* Tactile thumb puck (compositor-only transform) */}
      <div
        className={`rounded-full pointer-events-none flex items-center justify-center border-2 ${
          engaged
            ? 'bg-gradient-to-br from-[#f6d17c] to-[#c9963a] border-[#fff4d4] shadow-[0_4px_14px_rgba(0,0,0,0.45)]'
            : 'bg-gradient-to-br from-[#d9b263]/95 to-[#9c7230]/95 border-[#f6dfb0]/80 shadow-[0_4px_12px_rgba(0,0,0,0.4)]'
        }`}
        style={{
          width: knobSize,
          height: knobSize,
          transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          transition: engaged ? 'none' : 'transform 140ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <div className="w-3.5 h-3.5 rounded-full bg-[#1a2232]/35 border border-white/40" />
      </div>
    </div>
  );
}
