import React from 'react';
import { ArrowRight, Clock, Gamepad2, ShieldAlert, Sparkles, Users } from 'lucide-react';
import type { UserPublic } from '../../types/orbit';
import { ImposterverseRoot } from './ImposterverseRoot';

interface GamingHubViewProps {
  currentUser: UserPublic;
  allUsers: UserPublic[];
  followingIds: Set<string>;
  blockedUserIds: Set<string>;
  onReportUser: (targetUid: string, label: string) => void;
}

export function GamingHubView({
  currentUser,
  allUsers,
  followingIds,
  blockedUserIds,
  onReportUser,
}: GamingHubViewProps) {
  const [selectedGame, setSelectedGame] = React.useState<'hub' | 'imposterverse'>('hub');

  if (selectedGame === 'imposterverse') {
    return (
      <ImposterverseRoot
        currentUser={currentUser}
        allUsers={allUsers}
        followingIds={followingIds}
        blockedUserIds={blockedUserIds}
        onReportUser={onReportUser}
        onExitToHub={() => setSelectedGame('hub')}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* GAMING Hero Header */}
      <div className="bg-white border border-[#EDE1E3] rounded-3xl p-6 sm:p-8 shadow-[0_2px_16px_-4px_rgba(38,22,26,0.06)]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#C24253] mb-2">
              <Gamepad2 className="w-4 h-4" />
              ORBIT Multiplayer Arcade
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1B1718]">
              GAMING
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-[#6E6265] max-w-2xl">
              Enter the game. Trust your instincts. Find your people.
            </p>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-center">
            <div className="px-3.5 py-2 rounded-2xl bg-[#FDF5F6] border border-[#EDE1E3] text-xs font-medium text-[#1B1718] inline-flex items-center gap-2 whitespace-nowrap">
              <Users className="w-3.5 h-3.5 text-[#D85465]" />
              Live ORBIT Accounts
            </div>
          </div>
        </div>
      </div>

      {/* Game Showcase Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Game 1: IMPOSTERVERSE (Playable) */}
        <article className="group bg-[#0E1117] border border-[#242B38] rounded-3xl overflow-hidden shadow-[0_12px_32px_-12px_rgba(14,17,23,0.45)] flex flex-col">
          <div className="relative aspect-video overflow-hidden bg-[#161B22]">
            <img
              src="/src/assets/images/imposterverse_cover_art_1797154260291.jpg"
              alt="Imposterverse — Orbit Station 01"
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0E1117] via-[#0E1117]/35 to-transparent" />
            <div className="absolute top-3.5 left-3.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#E14D5F] text-white text-[11px] font-bold tracking-wide uppercase shadow-sm">
              <Sparkles className="w-3 h-3" />
              Playable Now
            </div>
            <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-300">
                  Social Deduction · 4–10 Players
                </p>
                <h2 className="font-display text-2xl font-extrabold text-white tracking-tight mt-0.5">
                  IMPOSTERVERSE
                </h2>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5 text-slate-200">
            <div className="space-y-3">
              <p className="text-sm text-slate-300 leading-relaxed">
                Explore Orbit Station 01 with real ORBIT players. Complete interactive station
                missions, investigate suspects as the Detective, shield allies as the Doctor, or
                sabotage systems from the shadows as the Imposter.
              </p>
              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="rounded-xl bg-[#161B22] border border-slate-800 px-2.5 py-2">
                  <p className="text-xs font-bold text-white tabular-nums">4–10</p>
                  <p className="text-[10px] text-slate-400">Players</p>
                </div>
                <div className="rounded-xl bg-[#161B22] border border-slate-800 px-2.5 py-2">
                  <p className="text-xs font-bold text-amber-300">4 Roles</p>
                  <p className="text-[10px] text-slate-400">Secret Deck</p>
                </div>
                <div className="rounded-xl bg-[#161B22] border border-slate-800 px-2.5 py-2">
                  <p className="text-xs font-bold text-teal-300">8 Rooms</p>
                  <p className="text-[10px] text-slate-400">Live 2D Map</p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedGame('imposterverse')}
              className="w-full min-h-[46px] px-5 py-3 rounded-2xl bg-[#E14D5F] hover:bg-[#C93B4D] text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors shadow-lg shadow-rose-950/30 whitespace-nowrap"
            >
              Play Imposterverse
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </article>

        {/* Game 2: MAFIA NIGHTS (Coming Soon) */}
        <article className="bg-[#121318] border border-[#262834] rounded-3xl overflow-hidden shadow-[0_10px_28px_-14px_rgba(14,17,23,0.4)] flex flex-col">
          <div className="relative aspect-video overflow-hidden bg-[#181A22]">
            <img
              src="/src/assets/images/mafia_nights_cover_art_1797154260404.jpg"
              alt="Mafia Nights — Coming Soon"
              className="w-full h-full object-cover opacity-80"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#121318] via-[#121318]/45 to-transparent" />
            <div className="absolute top-3.5 left-3.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-700 text-amber-300 text-[11px] font-bold tracking-wide uppercase">
              <Clock className="w-3 h-3" />
              Coming Soon
            </div>
            <div className="absolute bottom-3.5 left-4 right-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-300">
                City Noir Deduction · 6–12 Players
              </p>
              <h2 className="font-display text-2xl font-extrabold text-white tracking-tight mt-0.5">
                MAFIA NIGHTS
              </h2>
            </div>
          </div>

          <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5 text-slate-300">
            <div className="space-y-3">
              <p className="text-sm text-slate-400 leading-relaxed">
                Night falls over Neon District. Whispered alliances, secret night actions, and
                high-stakes town tribunals return soon to ORBIT Gaming.
              </p>
              <div className="rounded-xl bg-[#191B23] border border-slate-800 p-3 flex items-start gap-2.5 text-xs text-slate-400">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>In active development — gather your circle in Imposterverse while we prep launch.</span>
              </div>
            </div>

            <button
              type="button"
              disabled
              className="w-full min-h-[46px] px-5 py-3 rounded-2xl bg-[#1D202A] border border-slate-700 text-slate-400 font-display font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-not-allowed whitespace-nowrap"
            >
              <Clock className="w-4 h-4" />
              Coming Soon
            </button>
          </div>
        </article>
      </div>
    </div>
  );
}
