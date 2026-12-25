import React from 'react';
import { ArrowRight, Gamepad2, Sparkles } from 'lucide-react';
import type { UserPublic } from '../../types/orbit';
import { MafiaNightRoot } from './mafianight/MafiaNightRoot';

interface GamingHubViewProps {
  currentUser: UserPublic;
  allUsers: UserPublic[];
  followingIds: Set<string>;
  blockedUserIds: Set<string>;
}

export function GamingHubView({
  currentUser,
  allUsers,
  followingIds,
  blockedUserIds,
}: GamingHubViewProps) {
  const [selectedGame, setSelectedGame] = React.useState<'hub' | 'mafianight'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('mafia') || params.get('room')) return 'mafianight';
    }
    return 'hub';
  });

  if (selectedGame === 'mafianight') {
    return (
      <MafiaNightRoot
        currentUser={currentUser}
        allUsers={allUsers}
        followingIds={followingIds}
        blockedUserIds={blockedUserIds}
        onExitToHub={() => setSelectedGame('hub')}
      />
    );
  }

  return (
    <div className="orbit-fade-up space-y-5">
      {/* Header */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-5 sm:p-6 shadow-[0_16px_40px_-18px_rgba(0,0,0,0.75)]">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#c9a255]/15 border border-[#c9a255]/35 flex items-center justify-center shrink-0">
            <Gamepad2 className="w-5 h-5 text-[#e0be76]" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
              Gaming
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Play. Connect. Have Fun!
            </p>
          </div>
        </div>
      </div>

      {/* Featured Sole Game: MAFIAnight */}
      <article className="group relative rounded-[28px] overflow-hidden border border-[#c9a255]/25 bg-[var(--bg-card)] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)]">
        <div className="relative aspect-[16/10] sm:aspect-[16/8] overflow-hidden bg-[var(--bg-secondary)]">
          <img
            src="/src/assets/images/mafia_nights_cover_art_1797154260404.jpg"
            alt="MAFIAnight — Blackwood Estate"
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-primary)] via-[var(--bg-primary)]/35 to-transparent" />

          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#e0be76] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                3D Mansion Social Deduction · 1+ Players
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight mt-0.5">
                MAFIAnight
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-white/80 max-w-md hidden sm:block">
                Infiltrate Blackwood Manor with Circle, Resistance &amp; Independent factions, explore every room, and customize the estate garden.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedGame('mafianight')}
              className="min-h-[44px] px-5 py-2.5 rounded-full orbit-gradient-btn text-white font-display font-bold text-sm inline-flex items-center gap-2 transition-transform active:scale-95 whitespace-nowrap"
            >
              Play Now
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </article>
    </div>
  );
}
