import React from 'react';
import { Award, CheckCircle2, Clock, LogOut, RotateCcw, Shield, Skull, Trophy } from 'lucide-react';
import type { ClientGameState } from '../../../shared/imposterverse';
import { CrewSuitSprite, getRoleMeta, playGameSfx } from './ImposterverseAssets';

interface MatchResultsViewProps {
  gameState: ClientGameState;
  currentUid: string;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
}

export function MatchResultsView({
  gameState,
  currentUid,
  onReturnToLobby,
  onLeaveRoom,
}: MatchResultsViewProps) {
  const results = gameState.results;
  const isHost = gameState.hostUid === currentUid;

  React.useEffect(() => {
    if (!results) return;
    const myEntry = results.players.find((p) => p.uid === currentUid);
    const myWon =
      (results.winner === 'imposter' && myEntry?.role === 'imposter') ||
      (results.winner === 'crew' && myEntry?.role !== 'imposter');
    playGameSfx(myWon ? 'victory' : 'defeat');
  }, [currentUid, results]);

  if (!results) return null;

  const crewWon = results.winner === 'crew';
  const mins = Math.floor(results.durationSec / 60);
  const secs = results.durationSec % 60;

  return (
    <div className="bg-[#0E1117] border border-[#242B38] rounded-3xl overflow-hidden text-slate-100 shadow-2xl">
      {/* Victory Hero Banner */}
      <div
        className="px-6 py-8 border-b border-slate-800 text-center relative overflow-hidden"
        style={{
          background: crewWon
            ? 'radial-gradient(circle at 50% 0%, rgba(20,184,166,0.28), rgba(14,17,23,0.98) 70%)'
            : 'radial-gradient(circle at 50% 0%, rgba(239,68,68,0.3), rgba(14,17,23,0.98) 70%)',
        }}
      >
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#161B22] border border-slate-700 text-xs font-bold uppercase tracking-[0.2em] mb-3">
          {crewWon ? (
            <Trophy className="w-4 h-4 text-teal-300" />
          ) : (
            <Skull className="w-4 h-4 text-red-400" />
          )}
          <span className={crewWon ? 'text-teal-300' : 'text-red-400'}>Match Concluded</span>
        </div>

        <h2
          className={`font-display text-3xl sm:text-5xl font-extrabold tracking-tight ${
            crewWon ? 'text-teal-300' : 'text-red-400'
          }`}
        >
          {crewWon ? 'CREW VICTORY' : 'IMPOSTER VICTORY'}
        </h2>
        <p className="mt-2 text-sm text-slate-300 max-w-xl mx-auto">{results.winReason}</p>

        {/* Summary Metrics */}
        <div className="mt-5 inline-flex flex-wrap items-center justify-center gap-3 text-xs">
          <span className="px-3 py-1.5 rounded-xl bg-[#161B22] border border-slate-700 inline-flex items-center gap-1.5 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-amber-300" />
            Duration: {mins}m {secs}s
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-[#161B22] border border-slate-700 inline-flex items-center gap-1.5 tabular-nums">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            Tasks Completed: {results.completedTasks}/{results.totalTasks}
          </span>
        </div>
      </div>

      {/* Full Role & Stats Breakdown */}
      <div className="p-6 space-y-6">
        <div>
          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
            Full Crew & Role Reveal
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {results.players.map((p) => {
              const roleMeta = getRoleMeta(p.role);
              const isSelf = p.uid === currentUid;
              return (
                <div
                  key={p.uid}
                  className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 ${
                    isSelf
                      ? 'bg-[#1A202C] border-[#E14D5F]/60'
                      : 'bg-[#161B22] border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CrewSuitSprite suitColorId={p.suitColorId} alive={p.alive} size={42} isSelf={isSelf} />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">
                        {p.displayName} {isSelf ? '(You)' : ''}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${roleMeta.bgClass} ${roleMeta.textClass} ${roleMeta.borderClass}`}
                        >
                          {roleMeta.label}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {p.alive ? 'Survived' : 'Eliminated'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right text-[11px] text-slate-300 tabular-nums shrink-0">
                    {p.role === 'imposter' ? (
                      <span className="text-red-300 font-semibold">
                        {p.eliminations} {p.eliminations === 1 ? 'Elimination' : 'Eliminations'}
                      </span>
                    ) : (
                      <div className="space-y-0.5">
                        <p>
                          Tasks: {p.tasksCompleted}/{p.tasksTotal}
                        </p>
                        {p.role === 'doctor' && (
                          <p className="text-teal-300">{p.saves} Saves</p>
                        )}
                        {p.role === 'detective' && (
                          <p className="text-sky-300">{p.investigations} Scans</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Voting History Log */}
        {results.votingHistory.length > 0 && (
          <div>
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 inline-flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-amber-300" />
              Round Voting History
            </h3>
            <div className="space-y-2">
              {results.votingHistory.map((v, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-[#161B22] border border-slate-800 px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-bold text-amber-300 mr-2">Round {v.round}</span>
                    <span className="text-slate-300">{v.reason}</span>
                  </div>
                  <span className="font-semibold text-slate-200">
                    {v.ejectedName
                      ? `Ejected: ${v.ejectedName}`
                      : v.wasTie
                        ? 'Tie — No ejection'
                        : 'Skipped — No ejection'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Replay / Leave Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-display font-bold text-xs inline-flex items-center gap-2 whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            Leave to Game Home
          </button>

          {isHost ? (
            <button
              type="button"
              onClick={onReturnToLobby}
              className="min-h-[44px] px-6 py-2.5 rounded-2xl bg-[#E14D5F] hover:bg-[#C93B4D] text-white font-display font-bold text-xs inline-flex items-center gap-2 whitespace-nowrap shadow-lg shadow-rose-950/30"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again (Return to Lobby)
            </button>
          ) : (
            <div className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#161B22] border border-slate-800 text-xs text-slate-400 inline-flex items-center gap-2">
              <Shield className="w-4 h-4 text-amber-300" />
              Waiting for host to return to lobby
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
