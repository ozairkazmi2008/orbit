import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flag,
  MessageSquare,
  Send,
  ShieldBan,
  SkipForward,
  Skull,
  Timer,
  Vote,
  VolumeX,
} from 'lucide-react';
import type { ClientGameState } from '../../../shared/imposterverse';
import { OrbitAvatar } from '../OrbitBrand';
import { CrewSuitSprite, getRoleMeta, playGameSfx } from './ImposterverseAssets';

interface MeetingVotingViewProps {
  gameState: ClientGameState;
  currentUid: string;
  clockOffsetMs: number;
  onCastVote: (targetUid: string) => void;
  onSendChat: (text: string, channel?: 'meeting' | 'spectator') => void;
  onReportUser: (targetUid: string, label: string) => void;
}

export function MeetingVotingView({
  gameState,
  currentUid,
  clockOffsetMs,
  onCastVote,
  onSendChat,
  onReportUser,
}: MeetingVotingViewProps) {
  const me = gameState.players.find((p) => p.uid === currentUid);
  const myAlive = Boolean(me?.alive);
  const myVote = gameState.privateState.myVote;

  const [nowMs, setNowMs] = React.useState(Date.now() + clockOffsetMs);
  const [chatText, setChatText] = React.useState('');
  const [chatTab, setChatTab] = React.useState<'meeting' | 'spectator'>(
    myAlive ? 'meeting' : 'meeting'
  );
  const [mutedChatUids, setMutedChatUids] = React.useState<Set<string>>(new Set());
  const chatEndRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now() + clockOffsetMs), 250);
    return () => window.clearInterval(id);
  }, [clockOffsetMs]);

  React.useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [gameState.chatMessages.length, gameState.spectatorMessages.length]);

  const votingLocked = gameState.phase === 'meeting';
  const isResult = gameState.phase === 'vote_result';
  const isRevote = gameState.phase === 'revote';

  const targetSec =
    gameState.phase === 'meeting' && gameState.votingUnlockedAt
      ? Math.max(0, Math.ceil((gameState.votingUnlockedAt - nowMs) / 1000))
      : gameState.phaseEndsAt
        ? Math.max(0, Math.ceil((gameState.phaseEndsAt - nowMs) / 1000))
        : 0;

  const banner = gameState.meetingBanner;
  const votedSet = new Set(gameState.votedUids);

  const toggleMuteLocal = (targetUid: string) => {
    setMutedChatUids((prev) => {
      const next = new Set(prev);
      if (next.has(targetUid)) next.delete(targetUid);
      else next.add(targetUid);
      return next;
    });
  };

  const activeMessages =
    chatTab === 'spectator' && !myAlive
      ? gameState.spectatorMessages
      : gameState.chatMessages.filter((m) => !mutedChatUids.has(m.senderUid));

  const lastSummary = gameState.lastVoteSummary;

  return (
    <div className="bg-[#0E1117] border border-[#242B38] rounded-3xl overflow-hidden text-slate-100 shadow-2xl">
      {/* Top Meeting Header */}
      <div className="px-5 py-4 bg-[#161B22] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#E14D5F]/15 border border-[#E14D5F]/40 flex items-center justify-center text-[#E14D5F]">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300">
              {banner?.type === 'report'
                ? `Downed Crewmate Reported in ${banner.roomName || 'Station'}`
                : 'Emergency Station Meeting'}
            </p>
            <h2 className="font-display text-lg font-extrabold text-white">
              {banner?.type === 'report'
                ? `${banner.callerName} found ${banner.victimName}`
                : `Called by ${banner?.callerName || 'Crew'}`}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 tabular-nums ${
              votingLocked
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : isResult
                  ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                  : 'bg-[#E14D5F]/15 border-[#E14D5F]/50 text-rose-200'
            }`}
          >
            <Timer className="w-3.5 h-3.5" />
            {votingLocked
              ? `Discussion: ${targetSec}s`
              : isResult
                ? `Next Round: ${targetSec}s`
                : isRevote
                  ? `Tie Revote: ${targetSec}s`
                  : `Voting Open: ${targetSec}s`}
          </span>
        </div>
      </div>

      {/* Vote Outcome Banner (Vote Result or Tie Announcement) */}
      {isResult && lastSummary && (
        <div className="px-5 py-4 bg-[#1B2230] border-b border-slate-700 text-center space-y-2">
          {lastSummary.ejectedUid ? (
            <>
              <h3 className="font-display text-xl font-extrabold text-white">
                {lastSummary.ejectedName} was ejected from Orbit Skeld Cruiser.
              </h3>
              <p className="text-xs font-semibold text-amber-300">
                {lastSummary.ejectedRole
                  ? `Role Revealed: ${getRoleMeta(lastSummary.ejectedRole).label}`
                  : 'Role remains classified.'}
              </p>
            </>
          ) : (
            <>
              <h3 className="font-display text-xl font-extrabold text-slate-200">
                No one was ejected.
              </h3>
              <p className="text-xs text-slate-400">
                {lastSummary.wasTie ? 'Ballot ended in a tie.' : 'Majority crew chose Skip Vote.'}
              </p>
            </>
          )}
        </div>
      )}

      {isRevote && (
        <div className="px-5 py-2.5 bg-amber-950/70 border-b border-amber-500/40 text-xs font-semibold text-amber-200 text-center">
          Ballot tied! Cast a quick tiebreaker vote for one of the tied suspects or Skip.
        </div>
      )}

      {/* Main Split: Voting Roster + Moderated Chat */}
      <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Crew Roster & Ballots */}
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {gameState.players.map((p) => {
              const hasVoted = votedSet.has(p.uid);
              const isSelf = p.uid === currentUid;
              const canVoteThis =
                myAlive &&
                !myVote &&
                (gameState.phase === 'voting' || gameState.phase === 'revote') &&
                p.alive;
              const isMyChoice = myVote === p.uid;

              // Count votes for this player when results reveal
              const votersForPlayer = isResult && lastSummary
                ? Object.entries(lastSummary.votes)
                    .filter(([, choice]) => choice === p.uid)
                    .map(([voterUid]) => gameState.players.find((pl) => pl.uid === voterUid))
                    .filter(Boolean)
                : [];

              return (
                <div
                  key={p.uid}
                  className={`rounded-2xl p-3 border transition-colors ${
                    !p.alive
                      ? 'bg-[#12161E] border-slate-800/80 opacity-60'
                      : isMyChoice
                        ? 'bg-[#261922] border-[#E14D5F]'
                        : 'bg-[#161B22] border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CrewSuitSprite suitColorId={p.suitColorId} alive={p.alive} size={36} isSelf={isSelf} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-bold text-white truncate">
                            {p.displayName} {isSelf ? '(You)' : ''}
                          </p>
                          {!p.alive && <Skull className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] mt-0.5">
                          {p.alive ? (
                            hasVoted ? (
                              <span className="text-emerald-400 font-bold inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                Voted
                              </span>
                            ) : (
                              <span className="text-slate-400">Alive</span>
                            )
                          ) : (
                            <span className="text-red-400 font-semibold">Eliminated</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isSelf && (
                        <>
                          <button
                            type="button"
                            onClick={() => toggleMuteLocal(p.uid)}
                            title={mutedChatUids.has(p.uid) ? 'Unmute player chat' : 'Mute player chat'}
                            className={`p-1.5 rounded-lg border text-xs ${
                              mutedChatUids.has(p.uid)
                                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                            }`}
                          >
                            {mutedChatUids.has(p.uid) ? (
                              <ShieldBan className="w-3.5 h-3.5" />
                            ) : (
                              <VolumeX className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onReportUser(p.uid, `Player ${p.displayName} in Imposterverse`)}
                            title="Report player"
                            className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-400 hover:text-red-300"
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      {canVoteThis && (
                        <button
                          type="button"
                          onClick={() => {
                            playGameSfx('vote');
                            onCastVote(p.uid);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#E14D5F] hover:bg-[#C93B4D] text-white text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <Vote className="w-3.5 h-3.5" />
                          Vote
                        </button>
                      )}
                    </div>
                  </div>

                  {isResult && votersForPlayer.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-800 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] text-slate-400 mr-1">Votes:</span>
                      {votersForPlayer.map((voter) => (
                        <span
                          key={voter!.uid}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-800 text-[10px] text-slate-200"
                        >
                          <OrbitAvatar
                            src={voter!.avatarUrl}
                            name={voter!.displayName}
                            size="xs"
                            orbitRing={false}
                            className="!w-4 !h-4"
                          />
                          {voter!.displayName.split(' ')[0]}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Skip Vote Bar */}
          {myAlive && !isResult && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={votingLocked || Boolean(myVote)}
                onClick={() => {
                  playGameSfx('vote');
                  onCastVote('skip');
                }}
                className={`min-h-[44px] px-5 py-2.5 rounded-2xl font-display font-bold text-xs inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
                  myVote === 'skip'
                    ? 'bg-emerald-500/20 border border-emerald-500 text-emerald-300'
                    : votingLocked || Boolean(myVote)
                      ? 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                      : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-600'
                }`}
              >
                <SkipForward className="w-4 h-4" />
                {myVote === 'skip'
                  ? 'Skipped Vote'
                  : myVote
                    ? 'Ballot Locked'
                    : votingLocked
                      ? `Voting Unlocks in ${targetSec}s`
                      : 'Skip Vote'}
              </button>

              {isResult && lastSummary && (
                <span className="text-xs text-slate-400">
                  Skipped:{' '}
                  {
                    Object.values(lastSummary.votes).filter((choice) => choice === 'skip').length
                  }
                </span>
              )}
            </div>
          )}

          {!myAlive && (
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 px-4 py-3 text-xs text-sky-300">
              Eliminated crewmates cannot vote or speak in live crew discussion. Use Spectator Chat on the right.
            </div>
          )}
        </div>

        {/* Right: Moderated Meeting / Spectator Chat */}
        <div className="lg:col-span-5 rounded-2xl bg-[#161B22] border border-slate-800 flex flex-col h-[390px]">
          <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setChatTab('meeting')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 ${
                  chatTab === 'meeting'
                    ? 'bg-[#E14D5F] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Meeting Chat
              </button>
              {!myAlive && (
                <button
                  type="button"
                  onClick={() => setChatTab('spectator')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                    chatTab === 'spectator'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Spectator Only
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 text-xs">
            {activeMessages.length === 0 ? (
              <p className="text-slate-500 text-center py-10">
                {chatTab === 'spectator'
                  ? 'Spectator messages are isolated from living players.'
                  : 'Share locations, sightings, and alibis before voting locks.'}
              </p>
            ) : (
              activeMessages.map((m) => (
                <div key={m.id} className="flex items-start gap-2">
                  <OrbitAvatar src={m.senderAvatar} name={m.senderName} size="xs" orbitRing={false} />
                  <div className="min-w-0">
                    <span className="font-bold text-amber-300 mr-1.5">{m.senderName}</span>
                    <span className="text-slate-200 break-words">{m.text}</span>
                  </div>
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>

          {(myAlive || chatTab === 'spectator') && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!chatText.trim()) return;
                onSendChat(chatText, myAlive ? 'meeting' : 'spectator');
                setChatText('');
              }}
              className="p-2.5 border-t border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                maxLength={240}
                placeholder={
                  myAlive ? 'State your alibi or suspicion...' : 'Message fellow spectators...'
                }
                className="flex-1 px-3 py-2 rounded-xl bg-[#0E1117] border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:border-[#E14D5F] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="min-h-[36px] min-w-[36px] rounded-xl bg-[#E14D5F] hover:bg-[#C93B4D] text-white flex items-center justify-center"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
