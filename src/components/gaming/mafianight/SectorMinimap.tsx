import { Maximize2, X } from 'lucide-react';
import { useState } from 'react';
import { CORRIDOR_ZONES, INTERACTABLES, ROOM_ZONES, WORLD_BOUNDS } from '../../../../shared/mafiaNight/mansionLayout';
import type { RoomId } from '../../../../shared/mafiaNight/types';

interface SectorMinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  currentRoomId: RoomId;
  missionInteractableIds: Set<string>;
  bicyclePose?: { x: number; z: number } | null;
  compact?: boolean;
}

const PAD = 3;
const VIEW_MIN_X = WORLD_BOUNDS.minX - PAD;
const VIEW_MIN_Z = WORLD_BOUNDS.minZ - PAD;
const VIEW_W = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX + PAD * 2;
const VIEW_H = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ + PAD * 2;

function toColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

/**
 * Compact live spaceship-style deck radar & expandable full map modal.
 * Preserves social-deduction secrecy: displays ONLY self position/heading and
 * the player's own authorized objective markers (never reveals hidden players).
 */
export function SectorMinimap({
  playerX,
  playerZ,
  playerYaw,
  currentRoomId,
  missionInteractableIds,
  bicyclePose,
  compact = false,
}: SectorMinimapProps) {
  const [expanded, setExpanded] = useState(false);

  const headingDeg = (-playerYaw * 180) / Math.PI + 180;
  const missionDots = INTERACTABLES.filter((it) => missionInteractableIds.has(it.id));

  const renderSvg = (showLabels: boolean) => (
    <svg
      viewBox={`${VIEW_MIN_X} ${VIEW_MIN_Z} ${VIEW_W} ${VIEW_H}`}
      className="w-full h-full block"
      aria-label="Deck map"
    >
      {/* Subtle grid background */}
      <rect x={VIEW_MIN_X} y={VIEW_MIN_Z} width={VIEW_W} height={VIEW_H} fill="#0c1320" rx="2" />

      {/* Connecting corridors & secret passages */}
      {CORRIDOR_ZONES.map((c) => (
        <rect
          key={c.id}
          x={c.minX}
          y={c.minZ}
          width={c.maxX - c.minX}
          height={c.maxZ - c.minZ}
          fill={c.secret ? '#262129' : '#2b3242'}
          stroke={c.secret ? '#c99c52' : '#6a7488'}
          strokeWidth={c.secret ? 0.35 : 0.4}
          strokeDasharray={c.secret ? '1.1 0.8' : undefined}
          strokeOpacity={c.secret ? 0.7 : 0.65}
        />
      ))}

      {/* Rooms */}
      {ROOM_ZONES.filter((r) => !r.hideOnMinimap).map((r) => {
        const isCurrent = r.id === currentRoomId;
        const w = r.maxX - r.minX;
        const h = r.maxZ - r.minZ;
        const cx = (r.minX + r.maxX) * 0.5;
        const cz = (r.minZ + r.maxZ) * 0.5;
        return (
          <g key={r.id}>
            <rect
              x={r.minX}
              y={r.minZ}
              width={w}
              height={h}
              rx={0.6}
              fill={r.id === 'garden' ? '#192f25' : isCurrent ? '#354156' : '#232a38'}
              stroke={isCurrent ? '#f6d07a' : toColor(r.accentHex)}
              strokeWidth={isCurrent ? 0.95 : 0.5}
              strokeOpacity={isCurrent ? 1 : 0.72}
            />
            {showLabels && (
              <text
                x={cx}
                y={cz + 0.7}
                fill={isCurrent ? '#fff2cc' : '#dce3ee'}
                fontSize={r.id === 'garden' ? 3.0 : r.name.length > 10 ? 1.9 : 2.25}
                fontWeight={700}
                textAnchor="middle"
                fontFamily="sans-serif"
              >
                {r.name}
              </text>
            )}
          </g>
        );
      })}

      {/* Authorized mission objective markers */}
      {missionDots.map((m) => (
        <g key={m.id}>
          <circle cx={m.x} cy={m.z} r={showLabels ? 1.55 : 2.0} fill="#f0be62" stroke="#0c1320" strokeWidth={0.45} />
        </g>
      ))}

      {/* Parked bicycle marker inside the mansion */}
      {bicyclePose && (
        <g transform={`translate(${bicyclePose.x}, ${bicyclePose.z})`}>
          <circle r={showLabels ? 1.55 : 2.1} fill="#4ef5ce" stroke="#0c1320" strokeWidth={0.5} />
        </g>
      )}

      {/* Local player position & facing chevron */}
      <g transform={`translate(${playerX}, ${playerZ}) rotate(${headingDeg})`}>
        <polygon points="0,-2.8 -1.9,2.0 0,0.95 1.9,2.0" fill="#f0be62" stroke="#0c1320" strokeWidth={0.5} />
      </g>
    </svg>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className={`relative rounded-2xl overflow-hidden border-2 border-[#e0be76]/60 bg-[#0d121d] shadow-[0_8px_24px_rgba(0,0,0,0.5)] active:scale-95 transition-transform ${
          compact ? 'w-[74px] h-[74px] sm:w-24 sm:h-24' : 'w-24 h-24 sm:w-28 sm:h-28'
        }`}
        aria-label="Open full mansion map"
      >
        {renderSvg(false)}
        <span className="absolute bottom-1 right-1 p-0.5 rounded bg-[#0c1320]/90 text-[#e0be76]">
          <Maximize2 size={10} />
        </span>
      </button>

      {expanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/84 p-3 sm:p-4 pointer-events-auto"
          onClick={() => setExpanded(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto bg-[#101826] border border-[#e0be76]/50 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5 gap-3">
              <div className="min-w-0">
                <h3 className="font-mafia-display text-lg text-[#f0be62]">Estate Floorplan</h3>
                <p className="text-xs text-[#9fb0c7]">
                  12 rooms + Archive Vault · Rideable vintage bicycle inside the mansion (starts in Central Hall).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="min-h-[44px] min-w-[44px] shrink-0 flex items-center justify-center rounded-xl border border-white/15 text-[#f3efe6] hover:border-[#e0be76]"
                aria-label="Close map"
              >
                <X size={18} />
              </button>
            </div>
            <div className="w-full aspect-square max-h-[60dvh] rounded-xl overflow-hidden border border-white/10 mx-auto">
              {renderSvg(true)}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#b8c4d4]">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#f0be62] inline-block" /> You
              </span>
              {bicyclePose && (
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#4ef5ce] inline-block" /> Bicycle
                </span>
              )}
              {missionDots.length > 0 && (
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#f0be62] inline-block" /> Active Objective
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-t border-dashed border-[#c99c52] inline-block" /> Secret Passage
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
