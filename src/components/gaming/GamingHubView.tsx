import React from 'react';
import { ArrowRight, Clock, Gamepad2, Trophy } from 'lucide-react';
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
    <div className="orbit-fade-up space-y-5">
      {/* Header matching Screen 5 */}
      <div className="bg-[#13131A] border border-white/[0.08] rounded-3xl p-5 sm:p-6 shadow-[0_16px_40px_-18px_rgba(0,0,0,0.75)]">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#F43F8E]/15 border border-[#F43F8E]/30 flex items-center justify-center shrink-0">
            <Gamepad2 className="w-5 h-5 text-[#FF6AA8]" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
              Gaming
            </h1>
            <p className="text-xs text-[#9A98A8] mt-0.5">
              Play. Connect. Have Fun!
            </p>
          </div>
        </div>
      </div>

      {/* Featured Hero Game: IMPOSTERVERSE */}
      <article className="group relative rounded-[28px] overflow-hidden border border-white/[0.09] bg-[#13131D] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)]">
        <div className="relative aspect-[16/10] sm:aspect-[16/8] overflow-hidden bg-[#161B22]">
          <img
            src="/src/assets/images/imposterverse_cover_art_1797154260291.jpg"
            alt="Imposterverse — Orbit Station 01"
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#09090D] via-[#09090D]/35 to-transparent" />

          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#FF8FB8]">
                Multiplayer Social Deduction · 1+ Players
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-0.5">
                Imposterverse
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-white/80 max-w-md hidden sm:block">
                Explore Orbit Station 01 with real ORBIT friends, complete tasks, investigate, and uncover the imposter.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedGame('imposterverse')}
              className="min-h-[44px] px-5 py-2.5 rounded-full orbit-gradient-btn text-white font-display font-bold text-sm inline-flex items-center gap-2 transition-transform active:scale-95 whitespace-nowrap"
            >
              Play Now
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </article>

      {/* More Games Row (Matching Screen 5) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display text-sm font-bold text-white">More Games</h2>
          <button
            type="button"
            onClick={() => setSelectedGame('imposterverse')}
            className="text-xs font-semibold text-[#FF6AA8] hover:underline inline-flex items-center gap-1"
          >
            See all
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Mafia Nights (Coming Soon) */}
          <article className="bg-[#13131A] border border-white/[0.08] rounded-3xl p-4 flex items-center gap-4">
            <div className="w-20 h-20 rounded-2xl overflow-hidden bg-[#1B1B26] border border-white/[0.07] shrink-0">
              <img
                src="/src/assets/images/mafia_nights_cover_art_1797154260404.jpg"
                alt="Mafia Nights — Coming Soon"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-base font-bold text-white truncate">Mafia Nights</h3>
              <p className="text-xs text-[#9A98A8] inline-flex items-center gap-1 mt-0.5">
                <Clock className="w-3.5 h-3.5 text-[#FF8FB8]" />
                Coming Soon
              </p>
              <p className="text-[11px] text-[#9A98A8] mt-1 line-clamp-1">
                City noir social deduction · In development
              </p>
            </div>
          </article>

          {/* Room Explorer Quick Launch */}
          <button
            type="button"
            onClick={() => setSelectedGame('imposterverse')}
            className="bg-[#13131A] border border-white/[0.08] hover:border-[#F43F8E]/45 rounded-3xl p-4 flex items-center gap-4 text-left transition-colors"
          >
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#F43F8E]/25 to-[#1D1A2B] border border-[#F43F8E]/30 flex items-center justify-center shrink-0">
              <Trophy className="w-8 h-8 text-[#FF8FB8]" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-base font-bold text-white truncate">Other Games</h3>
              <p className="text-xs text-[#FF8FB8] font-medium mt-0.5">Explore rooms &amp; lobbies</p>
              <p className="text-[11px] text-[#9A98A8] mt-1 line-clamp-1">
                Create or join a live Imposterverse match right now
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-[#9A98A8] shrink-0" />
          </button>
        </div>
      </section>
    </div>
  );
}
