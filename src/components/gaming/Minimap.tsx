import React from 'react';
import type { DoorRuntimeState, MapVector2, OrbitMapBlueprint } from '../../map/types';

interface MinimapProps {
  map: OrbitMapBlueprint;
  playerPos: MapVector2;
  completedTasks: Set<string>;
  assignedTaskIds?: Set<string> | null;
  doorStates: Record<string, DoorRuntimeState>;
  mode?: 'radar' | 'tactical';
  navMalfunction?: boolean;
  hideTasksForComms?: boolean;
  sabotageRoomId?: string | null;
  onClick?: () => void;
}

const StaticMapGeometry = React.memo(
  ({
    map,
    isTactical,
    sabotageRoomId,
  }: {
    map: OrbitMapBlueprint;
    isTactical: boolean;
    sabotageRoomId?: string | null;
  }) => (
    <>
      <defs>
        <pattern id="orbitMiniGrid" width="240" height="240" patternUnits="userSpaceOnUse">
          <path
            d="M 240 0 L 0 0 0 240"
            fill="none"
            stroke="rgba(56, 189, 248, 0.08)"
            strokeWidth="6"
          />
        </pattern>
      </defs>

      <rect width={map.width} height={map.height} fill="#060b16" />
      <rect width={map.width} height={map.height} fill="url(#orbitMiniGrid)" />

      {map.corridors.map((c) => (
        <rect
          key={c.id}
          x={c.bounds.x}
          y={c.bounds.y}
          width={c.bounds.w}
          height={c.bounds.h}
          fill="#1b263b"
          stroke="#334155"
          strokeWidth={10}
        />
      ))}

      {map.rooms.map((r) => {
        const isSabotaged = sabotageRoomId === r.id;
        return (
          <g key={r.id}>
            <rect
              x={r.bounds.x}
              y={r.bounds.y}
              width={r.bounds.w}
              height={r.bounds.h}
              rx={28}
              fill={isSabotaged ? '#45121d' : '#24324d'}
              stroke={isSabotaged ? '#ef4444' : r.accentColor}
              strokeWidth={isSabotaged ? 20 : 12}
              strokeOpacity={isSabotaged ? 0.95 : 0.72}
            />
            {isTactical && (
              <text
                x={r.bounds.x + r.bounds.w / 2}
                y={r.bounds.y + r.bounds.h / 2}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#e2e8f0"
                fontSize={72}
                fontWeight="700"
                fontFamily="system-ui, sans-serif"
                opacity={0.92}
              >
                {r.shortLabel}
              </text>
            )}
          </g>
        );
      })}
    </>
  )
);

export const Minimap: React.FC<MinimapProps> = React.memo(
  ({
    map,
    playerPos,
    completedTasks,
    assignedTaskIds,
    doorStates,
    mode = 'radar',
    navMalfunction = false,
    hideTasksForComms = false,
    sabotageRoomId = null,
    onClick,
  }) => {
    const isTactical = mode === 'tactical';

    return (
      <div
        onClick={onClick}
        className={`relative overflow-hidden rounded-xl border border-slate-700/80 bg-[#080d18]/92 ${
          isTactical
            ? 'w-full max-w-4xl p-4 shadow-2xl'
            : 'h-[98px] w-[148px] cursor-pointer transition-transform hover:scale-[1.02] sm:h-[128px] sm:w-[196px]'
        }`}
      >
        {navMalfunction ? (
          <div className="flex h-full w-full flex-col items-center justify-center bg-[#080d18] p-2 text-center">
            <span className="font-mono text-[11px] font-bold text-amber-400">
              NAV SIGNAL LOST
            </span>
            <span className="mt-1 text-[10px] text-slate-400">
              Recalibrate Helm in Navigation
            </span>
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${map.width} ${map.height}`}
            className="h-full w-full"
            preserveAspectRatio="xMidYMid meet"
          >
            <StaticMapGeometry map={map} isTactical={isTactical} sabotageRoomId={sabotageRoomId} />

            {map.doors.map((d) => {
              const open = doorStates[d.id]?.isOpen ?? d.defaultOpen;
              return (
                <rect
                  key={d.id}
                  x={d.bounds.x}
                  y={d.bounds.y}
                  width={d.bounds.w}
                  height={d.bounds.h}
                  fill={open ? '#10b981' : '#ef4444'}
                  opacity={0.9}
                />
              );
            })}

            {!hideTasksForComms &&
              map.tasks.map((t) => {
                if (assignedTaskIds && !assignedTaskIds.has(t.id)) return null;
                const done = completedTasks.has(t.id);
                return (
                  <circle
                    key={t.id}
                    cx={t.position.x}
                    cy={t.position.y}
                    r={isTactical ? 42 : 38}
                    fill={done ? '#10b981' : '#facc15'}
                    stroke="#090d16"
                    strokeWidth={12}
                  />
                );
              })}

            <g transform={`translate(${playerPos.x}, ${playerPos.y})`}>
              <circle r={85} fill="rgba(56, 189, 248, 0.28)" />
              <circle r={46} fill="#38bdf8" stroke="#ffffff" strokeWidth={16} />
            </g>
          </svg>
        )}
      </div>
    );
  }
);
