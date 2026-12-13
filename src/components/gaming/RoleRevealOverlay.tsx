import React from 'react';
import { Shield, Skull } from 'lucide-react';
import type { ClientGameState } from '../../../shared/imposterverse';
import { CrewSuitSprite, getRoleMeta, playGameSfx } from './ImposterverseAssets';

interface RoleRevealOverlayProps {
  gameState: ClientGameState;
  currentUid: string;
  clockOffsetMs: number;
}

export function RoleRevealOverlay({
  gameState,
  currentUid,
  clockOffsetMs,
}: RoleRevealOverlayProps) {
  const me = gameState.players.find((p) => p.uid === currentUid);
  const roleMeta = getRoleMeta(gameState.privateState.myRole);
  const [secLeft, setSecLeft] = React.useState(5);

  React.useEffect(() => {
    playGameSfx('start');
  }, []);

  React.useEffect(() => {
    const update = () => {
      if (!gameState.phaseEndsAt) return;
      const now = Date.now() + clockOffsetMs;
      setSecLeft(Math.max(1, Math.ceil((gameState.phaseEndsAt - now) / 1000)));
    };
    update();
    const id = window.setInterval(update, 200);
    return () => window.clearInterval(id);
  }, [clockOffsetMs, gameState.phaseEndsAt]);

  return (
    <div className="bg-[#0E1117] border border-[#242B38] rounded-3xl p-8 sm:p-12 text-center text-slate-100 shadow-2xl relative overflow-hidden">
      <div
        className="absolute inset-0 opacity-20 pointer-events-none"
        style={{
          background: `radial-gradient(circle at 50% 35%, ${roleMeta.accentHex}, transparent 65%)`,
        }}
      />

      <div className="relative z-10 max-w-lg mx-auto space-y-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#161B22] border border-slate-700 text-[11px] font-bold uppercase tracking-[0.2em] text-slate-300">
          {gameState.privateState.myRole === 'imposter' ? (
            <Skull className="w-3.5 h-3.5 text-red-400" />
          ) : (
            <Shield className="w-3.5 h-3.5 text-amber-300" />
          )}
          Classified Briefing
        </div>

        <div className="flex justify-center">
          <div className="p-5 rounded-3xl bg-[#161B22] border border-slate-800 shadow-xl">
            <CrewSuitSprite suitColorId={me?.suitColorId || 'crimson'} size={84} isSelf />
          </div>
        </div>

        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-slate-400 font-semibold">
            Your Secret Role
          </p>
          <h2
            className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight mt-1"
            style={{ color: roleMeta.accentHex }}
          >
            {roleMeta.label}
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
            {roleMeta.objective}
          </p>
        </div>

        {gameState.privateState.myRole === 'imposter' &&
          gameState.privateState.fellowImposters.length > 0 && (
            <div className="rounded-2xl bg-red-950/50 border border-red-700/60 px-4 py-3 text-xs text-red-200">
              Fellow Imposter:{' '}
              <strong>
                {gameState.privateState.fellowImposters.map((f) => f.displayName).join(', ')}
              </strong>
            </div>
          )}

        <div className="text-xs text-slate-400 font-mono tabular-nums">
          Deploying to Orbit Skeld Cruiser in <span className="text-white font-bold">{secLeft}s</span>...
        </div>
      </div>
    </div>
  );
}
