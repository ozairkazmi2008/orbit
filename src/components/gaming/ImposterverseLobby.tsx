import React from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Lock,
  LogOut,
  Play,
  Send,
  Settings2,
  Share2,
  Shield,
  Trash2,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { SUIT_COLORS, type ClientGameState, type RoomSettings } from '../../../shared/imposterverse';
import { getOrCreateConversation, sendMessage } from '../../lib/orbitApi';
import type { UserPublic } from '../../types/orbit';
import { OrbitAvatar } from '../OrbitBrand';
import {
  CrewSuitSprite,
  ImposterverseLogo,
  isGameSoundMuted,
  playGameSfx,
  setGameSoundMuted,
} from './ImposterverseAssets';

interface ImposterverseLobbyProps {
  gameState: ClientGameState;
  currentUser: UserPublic;
  allUsers: UserPublic[];
  followingIds: Set<string>;
  blockedUserIds: Set<string>;
  wsConnected: boolean;
  onToggleReady: () => void;
  onSelectColor: (colorId: string) => void;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onKickPlayer: (targetUid: string) => void;
  onCloseRoom: () => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  onSendChat: (text: string, channel?: 'lobby') => void;
}

export function ImposterverseLobby({
  gameState,
  currentUser,
  allUsers,
  followingIds,
  blockedUserIds,
  wsConnected,
  onToggleReady,
  onSelectColor,
  onUpdateSettings,
  onKickPlayer,
  onCloseRoom,
  onStartMatch,
  onLeaveRoom,
  onSendChat,
}: ImposterverseLobbyProps) {
  const [copiedCode, setCopiedCode] = React.useState(false);
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [invitedUids, setInvitedUids] = React.useState<Set<string>>(new Set());
  const [invitingUid, setInvitingUid] = React.useState<string | null>(null);
  const [inviteError, setInviteError] = React.useState<string | null>(null);
  const [chatText, setChatText] = React.useState('');
  const [mutedAudio, setMutedAudio] = React.useState(isGameSoundMuted());
  const [confirmClose, setConfirmClose] = React.useState(false);
  const chatBottomRef = React.useRef<HTMLDivElement | null>(null);

  const isHost = gameState.hostUid === currentUser.uid;
  const me = gameState.players.find((p) => p.uid === currentUser.uid);
  const allReady = gameState.players.every((p) => p.ready);
  const canStart = isHost && gameState.players.length >= 1 && allReady;

  React.useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [gameState.chatMessages.length]);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(gameState.code);
      setCopiedCode(true);
      playGameSfx('click');
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const friendCandidates = React.useMemo(() => {
    return allUsers
      .filter((u) => u.uid !== currentUser.uid && !blockedUserIds.has(u.uid))
      .sort((a, b) => {
        const af = followingIds.has(a.uid) ? 0 : 1;
        const bf = followingIds.has(b.uid) ? 0 : 1;
        return af - bf;
      })
      .slice(0, 24);
  }, [allUsers, blockedUserIds, currentUser.uid, followingIds]);

  const sendFriendInvite = async (target: UserPublic) => {
    setInvitingUid(target.uid);
    setInviteError(null);
    try {
      const conv = await getOrCreateConversation(currentUser, target);
      await sendMessage({
        conversation: conv,
        sender: currentUser,
        text: `Join my IMPOSTERVERSE room "${gameState.roomName}" on ORBIT Gaming! Invitation Code: ${gameState.code}`,
      });
      setInvitedUids((prev) => new Set(prev).add(target.uid));
      playGameSfx('vote');
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Could not send invite message.');
    } finally {
      setInvitingUid(null);
    }
  };

  return (
    <div className="bg-[#0E1117] border border-[#242B38] rounded-3xl overflow-hidden text-slate-100 shadow-[0_18px_48px_-14px_rgba(10,13,20,0.65)]">
      {/* Top Station Bar */}
      <div className="px-5 py-4 bg-[#161B22] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <ImposterverseLogo size={40} />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-white truncate">
                {gameState.roomName}
              </h2>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                  gameState.visibility === 'private'
                    ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                    : 'bg-teal-500/10 text-teal-300 border-teal-500/30'
                }`}
              >
                {gameState.visibility === 'private' ? 'Private Room' : 'Public Room'}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-400 mt-0.5">
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Users className="w-3.5 h-3.5 text-[#E14D5F]" />
                {gameState.settings.maxPlayers > 0
                  ? `${gameState.players.length}/${gameState.settings.maxPlayers} Crew`
                  : `${gameState.players.length} Crew`}
              </span>
              <span className="inline-flex items-center gap-1">
                {wsConnected ? (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-400">Live Sync</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-sky-400" />
                    <span className="text-sky-400">Synced (Connecting Live...)</span>
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Invite Code + Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void copyCode()}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0E1117] border border-slate-700 hover:border-amber-400/60 text-xs font-mono font-bold tracking-[0.18em] text-amber-300 inline-flex items-center gap-2 whitespace-nowrap transition-colors"
            title="Copy Invitation Code"
          >
            <span>CODE: {gameState.code}</span>
            {copiedCode ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setInviteError(null);
              setInviteOpen(true);
            }}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Share2 className="w-3.5 h-3.5 text-[#E14D5F]" />
            Invite Friend
          </button>

          <button
            type="button"
            aria-label={mutedAudio ? 'Unmute game audio' : 'Mute game audio'}
            onClick={() => {
              const next = !mutedAudio;
              setMutedAudio(next);
              setGameSoundMuted(next);
            }}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition-colors"
          >
            {mutedAudio ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {isHost && (
            <button
              type="button"
              onClick={() => setConfirmClose((v) => !v)}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-red-950/60 hover:bg-red-900/70 border border-red-800/60 text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Close Room
            </button>
          )}

          <button
            type="button"
            onClick={onLeaveRoom}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Leave
          </button>
        </div>
      </div>

      {confirmClose && isHost && (
        <div className="px-5 py-3 bg-red-950/70 border-b border-red-800/70 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-red-200 font-medium">
            Closing the room will disconnect all crew members and expire code {gameState.code}.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmClose(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onCloseRoom}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold"
            >
              Confirm Close Room
            </button>
          </div>
        </div>
      )}

      {/* Main Lobby Content */}
      <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left/Center: Crew Roster + Suit Picker */}
        <div className="lg:col-span-7 space-y-5">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-slate-300">
                Station Manifest (
                {gameState.settings.maxPlayers > 0
                  ? `${gameState.players.length}/${gameState.settings.maxPlayers}`
                  : gameState.players.length}
                )
              </h3>
              <span className="text-xs text-slate-400">
                {allReady ? 'Ready for launch!' : 'Waiting for crew ready status'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {gameState.players.map((p) => {
                const isRoomHost = p.uid === gameState.hostUid;
                const isSelf = p.uid === currentUser.uid;
                return (
                  <div
                    key={p.uid}
                    className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 transition-colors ${
                      isSelf
                        ? 'bg-[#1A202C] border-[#E14D5F]/60'
                        : 'bg-[#161B22] border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <CrewSuitSprite suitColorId={p.suitColorId} size={44} isSelf={isSelf} />
                        <div className="absolute -bottom-1 -right-1">
                          <OrbitAvatar src={p.avatarUrl} name={p.displayName} size="xs" orbitRing={false} />
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-bold text-white truncate">{p.displayName}</p>
                          {isRoomHost && (
                            <span title="Room Host" className="text-amber-400 shrink-0">
                              <Crown className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 truncate">@{p.username}</p>
                        <div className="mt-1 flex items-center gap-2">
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wide ${
                              p.ready ? 'text-emerald-400' : 'text-slate-400'
                            }`}
                          >
                            {p.ready ? 'Ready' : 'Not Ready'}
                          </span>
                          {!p.connected && (
                            <span className="text-[10px] font-semibold text-amber-400">
                              Reconnecting
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {isHost && !isSelf && (
                      <button
                        type="button"
                        onClick={() => onKickPlayer(p.uid)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-red-900/70 text-slate-300 hover:text-red-200 text-xs font-medium shrink-0 transition-colors"
                        title={`Remove ${p.displayName}`}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                );
              })}

              {/* Empty waiting slots preview */}
              {Array.from({
                length:
                  gameState.settings.maxPlayers > 0
                    ? Math.max(0, Math.min(4, gameState.settings.maxPlayers) - gameState.players.length)
                    : gameState.players.length < 2
                      ? 1
                      : 0,
              }).map((_, idx) => (
                <div
                  key={`empty-${idx}`}
                  className="rounded-2xl p-3.5 border border-dashed border-slate-800 bg-[#12161D]/60 flex items-center gap-3 text-slate-500"
                >
                  <div className="w-10 h-10 rounded-full border border-dashed border-slate-700 flex items-center justify-center">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold">Open Crew Slot</p>
                    <p className="text-[11px]">Share code {gameState.code}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Suit Color Selector */}
          <div className="rounded-2xl bg-[#161B22] border border-slate-800 p-4">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-300 mb-3">
              Select Space Suit Color
            </h3>
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-2.5">
              {SUIT_COLORS.map((color) => {
                const takenByOther = gameState.players.some(
                  (p) => p.uid !== currentUser.uid && p.suitColorId === color.id
                );
                const selected = me?.suitColorId === color.id;
                return (
                  <button
                    key={color.id}
                    type="button"
                    disabled={takenByOther}
                    onClick={() => {
                      playGameSfx('click');
                      onSelectColor(color.id);
                    }}
                    title={takenByOther ? `${color.name} (In use)` : color.name}
                    className={`relative h-11 rounded-xl border flex items-center justify-center transition-transform ${
                      selected
                        ? 'border-white scale-105 ring-2 ring-[#E14D5F]'
                        : takenByOther
                          ? 'border-slate-800 opacity-35 cursor-not-allowed'
                          : 'border-slate-700 hover:scale-105'
                    }`}
                    style={{ backgroundColor: color.bodyHex }}
                  >
                    {selected && <Check className="w-4 h-4 text-slate-950 drop-shadow" />}
                    {takenByOther && <Lock className="w-3.5 h-3.5 text-slate-950" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                playGameSfx('click');
                onToggleReady();
              }}
              className={`min-h-[48px] flex-1 px-5 py-3 rounded-2xl font-display font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors ${
                me?.ready
                  ? 'bg-emerald-600/20 border border-emerald-500/60 text-emerald-300 hover:bg-emerald-600/30'
                  : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
              }`}
            >
              {me?.ready ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Ready for Launch
                </>
              ) : (
                <>
                  <UserCheck className="w-4 h-4" />
                  Mark Ready
                </>
              )}
            </button>

            {isHost ? (
              <button
                type="button"
                disabled={!canStart}
                onClick={() => {
                  playGameSfx('start');
                  onStartMatch();
                }}
                className={`min-h-[48px] flex-1 px-6 py-3 rounded-2xl font-display font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors ${
                  canStart
                    ? 'bg-[#E14D5F] hover:bg-[#C93B4D] text-white shadow-lg shadow-rose-950/40'
                    : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                }`}
              >
                <Play className="w-4 h-4" />
                Start Match
              </button>
            ) : (
              <div className="min-h-[48px] flex-1 px-4 py-3 rounded-2xl bg-[#161B22] border border-slate-800 text-xs text-slate-300 flex items-center justify-center gap-2 text-center">
                <Shield className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Waiting for host to launch match</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Host Settings + Lobby Chat */}
        <div className="lg:col-span-5 space-y-4">
          {/* Mission Configuration */}
          <div className="rounded-2xl bg-[#161B22] border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-300 inline-flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-amber-400" />
                Mission Rules
              </h3>
              {!isHost && <span className="text-[11px] text-slate-500">Host controls</span>}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400 block">Player Limit</span>
                <select
                  disabled={!isHost}
                  value={gameState.settings.maxPlayers}
                  onChange={(e) => onUpdateSettings({ maxPlayers: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#0E1117] border border-slate-700 text-slate-100 disabled:opacity-60"
                >
                  <option value={0}>Unlimited</option>
                  {[1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 30].map((n) => (
                    <option key={n} value={n} disabled={n < gameState.players.length}>
                      {n} {n === 1 ? 'Player' : 'Players'}{' '}
                      {n >= 14 ? '(3 Imposters)' : n >= 9 ? '(2 Imposters)' : n >= 2 ? '(1 Imposter)' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-400 block">Kill Cooldown</span>
                <select
                  disabled={!isHost}
                  value={gameState.settings.killCooldownSec}
                  onChange={(e) => onUpdateSettings({ killCooldownSec: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#0E1117] border border-slate-700 text-slate-100 disabled:opacity-60"
                >
                  {[15, 22, 30, 40].map((s) => (
                    <option key={s} value={s}>
                      {s} seconds
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-400 block">Discussion Time</span>
                <select
                  disabled={!isHost}
                  value={gameState.settings.discussionSec}
                  onChange={(e) => onUpdateSettings({ discussionSec: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#0E1117] border border-slate-700 text-slate-100 disabled:opacity-60"
                >
                  {[15, 20, 30, 45].map((s) => (
                    <option key={s} value={s}>
                      {s} seconds
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-400 block">Voting Time</span>
                <select
                  disabled={!isHost}
                  value={gameState.settings.votingSec}
                  onChange={(e) => onUpdateSettings({ votingSec: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#0E1117] border border-slate-700 text-slate-100 disabled:opacity-60"
                >
                  {[20, 35, 50, 75].map((s) => (
                    <option key={s} value={s}>
                      {s} seconds
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="flex items-center justify-between gap-3 pt-1 text-xs text-slate-300 cursor-pointer">
              <span>Reveal role on ejection</span>
              <input
                type="checkbox"
                disabled={!isHost}
                checked={gameState.settings.revealRolesOnEject}
                onChange={(e) => onUpdateSettings({ revealRolesOnEject: e.target.checked })}
                className="w-4 h-4 accent-[#E14D5F] rounded"
              />
            </label>
          </div>

          {/* Lobby Chat */}
          <div className="rounded-2xl bg-[#161B22] border border-slate-800 flex flex-col h-[270px]">
            <div className="px-4 py-2.5 border-b border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-300">
              Lobby Comms
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
              {gameState.chatMessages.length === 0 ? (
                <p className="text-slate-500 text-center py-8">
                  Say hello to your crew while everyone gears up.
                </p>
              ) : (
                gameState.chatMessages.map((m) => (
                  <div key={m.id} className="flex items-start gap-2">
                    <OrbitAvatar src={m.senderAvatar} name={m.senderName} size="xs" orbitRing={false} />
                    <div className="min-w-0">
                      <span className="font-bold text-amber-300 mr-1.5">{m.senderName}</span>
                      <span className="text-slate-200 break-words">{m.text}</span>
                    </div>
                  </div>
                ))
              )}
              <div ref={chatBottomRef} />
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!chatText.trim()) return;
                onSendChat(chatText, 'lobby');
                setChatText('');
              }}
              className="p-2.5 border-t border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                maxLength={240}
                placeholder="Message lobby..."
                className="flex-1 px-3 py-2 rounded-xl bg-[#0E1117] border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:border-[#E14D5F] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send chat message"
                className="min-h-[36px] min-w-[36px] rounded-xl bg-[#E14D5F] hover:bg-[#C93B4D] text-white flex items-center justify-center transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Share Code with ORBIT Friends Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#161B22] border border-slate-700 p-5 text-slate-100 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-white">Invite ORBIT Friends</h3>
                <p className="text-xs text-slate-400">
                  Send room code <span className="font-mono font-bold text-amber-300">{gameState.code}</span> via ORBIT Messages
                </p>
              </div>
              <button
                type="button"
                aria-label="Close invite modal"
                onClick={() => setInviteOpen(false)}
                className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {inviteError && (
              <div className="p-2.5 rounded-xl bg-red-950/70 border border-red-800 text-xs text-red-200">
                {inviteError}
              </div>
            )}

            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {friendCandidates.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  No other ORBIT accounts found yet. Share code {gameState.code} directly!
                </p>
              ) : (
                friendCandidates.map((u) => {
                  const sent = invitedUids.has(u.uid);
                  const sending = invitingUid === u.uid;
                  return (
                    <div
                      key={u.uid}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#0E1117] border border-slate-800"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <OrbitAvatar src={u.avatarUrl} name={u.displayName} size="sm" orbitRing={false} />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{u.displayName}</p>
                          <p className="text-[11px] text-slate-400 truncate">@{u.username}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={sent || sending}
                        onClick={() => void sendFriendInvite(u)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                          sent
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-[#E14D5F] hover:bg-[#C93B4D] text-white'
                        }`}
                      >
                        {sent ? 'Invited' : sending ? 'Sending...' : 'Send Invite'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
