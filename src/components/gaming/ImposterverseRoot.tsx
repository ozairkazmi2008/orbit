import React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Compass,
  Globe,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useImposterverse } from '../../lib/imposterverseClient';
import type { UserPublic } from '../../types/orbit';
import { ImposterverseLogo } from './ImposterverseAssets';
import { ImposterverseLobby } from './ImposterverseLobby';
import { MatchResultsView } from './MatchResultsView';
import { MeetingVotingView } from './MeetingVotingView';
import { OrbitStationBattleground } from './OrbitStationBattleground';
import { RoleRevealOverlay } from './RoleRevealOverlay';

interface ImposterverseRootProps {
  currentUser: UserPublic;
  allUsers: UserPublic[];
  followingIds: Set<string>;
  blockedUserIds: Set<string>;
  onReportUser: (targetUid: string, label: string) => void;
  onExitToHub: () => void;
}

export function ImposterverseRoot({
  currentUser,
  allUsers,
  followingIds,
  blockedUserIds,
  onReportUser,
  onExitToHub,
}: ImposterverseRootProps) {
  const game = useImposterverse(currentUser.uid);

  const [createModal, setCreateModal] = React.useState<'private' | 'public' | null>(null);
  const [joinModalOpen, setJoinModalOpen] = React.useState(false);
  const [rulesOpen, setRulesOpen] = React.useState(false);
  const [roomNameInput, setRoomNameInput] = React.useState(`${currentUser.displayName.split(' ')[0]}'s Station`);
  const [maxPlayersInput, setMaxPlayersInput] = React.useState(0);
  const [joinCodeInput, setJoinCodeInput] = React.useState('');

  // Auto-dismiss transient notices
  React.useEffect(() => {
    if (!game.notice) return;
    const id = window.setTimeout(() => game.clearNotice(), 5000);
    return () => window.clearTimeout(id);
  }, [game.notice, game.clearNotice]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createModal) return;
    try {
      await game.createRoom({
        roomName: roomNameInput,
        visibility: createModal,
        maxPlayers: maxPlayersInput,
      });
      setCreateModal(null);
    } catch {
      // Error surfaced cleanly via game.error
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim()) return;
    try {
      await game.joinByCode(joinCodeInput);
      setJoinModalOpen(false);
      setJoinCodeInput('');
    } catch {
      // Error surfaced cleanly via game.error
    }
  };

  return (
    <div className="space-y-4">
      {/* Error / Private Intelligence Notice Banners */}
      {game.error && (
        <div className="rounded-2xl bg-red-950/90 border border-red-500/60 px-4 py-3 text-xs text-red-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{game.error}</span>
          </div>
          <button
            type="button"
            onClick={game.clearError}
            className="text-red-300 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {game.notice && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 border ${
            game.notice.tone === 'danger'
              ? 'bg-red-950/90 border-red-500/60 text-red-100'
              : game.notice.tone === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/60 text-emerald-100'
                : game.notice.tone === 'warning'
                  ? 'bg-amber-950/90 border-amber-500/60 text-amber-100'
                  : 'bg-slate-900 border-slate-700 text-slate-200'
          }`}
        >
          <span>{game.notice.message}</span>
          <button type="button" onClick={game.clearNotice} className="opacity-75 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Active Phase Router */}
      {game.gameState ? (
        <>
          {game.gameState.phase === 'lobby' && (
            <ImposterverseLobby
              gameState={game.gameState}
              currentUser={currentUser}
              allUsers={allUsers}
              followingIds={followingIds}
              blockedUserIds={blockedUserIds}
              wsConnected={game.wsConnected}
              onToggleReady={game.toggleReady}
              onSelectColor={game.selectColor}
              onUpdateSettings={game.updateSettings}
              onKickPlayer={game.kickPlayer}
              onCloseRoom={game.closeRoom}
              onStartMatch={game.startMatch}
              onLeaveRoom={() => void game.leaveRoom()}
              onSendChat={(text, ch) => game.sendChat(text, ch)}
            />
          )}

          {game.gameState.phase === 'role_reveal' && (
            <RoleRevealOverlay
              gameState={game.gameState}
              currentUid={currentUser.uid}
              clockOffsetMs={game.clockOffsetMs}
            />
          )}

          {game.gameState.phase === 'playing' && (
            <OrbitStationBattleground
              gameState={game.gameState}
              currentUid={currentUser.uid}
              clockOffsetMs={game.clockOffsetMs}
              subscribeMotion={game.subscribeMotion}
              onMove={game.sendMove}
              onToggleDoor={game.toggleDoor}
              onEnterVent={game.enterVent}
              onMoveVent={game.moveVent}
              onExitVent={game.exitVent}
              onCompleteTask={game.completeTask}
              onEliminatePlayer={game.eliminatePlayer}
              onInvestigatePlayer={game.investigatePlayer}
              onProtectPlayer={game.protectPlayer}
              onTriggerSabotage={game.triggerSabotage}
              onRepairSabotage={game.repairSabotage}
              onReportBody={game.reportBody}
              onCallEmergency={game.callEmergency}
              onSendChat={(text, ch) => game.sendChat(text, ch)}
              onLeaveRoom={() => void game.leaveRoom()}
            />
          )}

          {(game.gameState.phase === 'meeting' ||
            game.gameState.phase === 'voting' ||
            game.gameState.phase === 'revote' ||
            game.gameState.phase === 'vote_result') && (
            <MeetingVotingView
              gameState={game.gameState}
              currentUid={currentUser.uid}
              clockOffsetMs={game.clockOffsetMs}
              onCastVote={game.castVote}
              onSendChat={(text, ch) => game.sendChat(text, ch)}
              onReportUser={onReportUser}
            />
          )}

          {game.gameState.phase === 'results' && (
            <MatchResultsView
              gameState={game.gameState}
              currentUid={currentUser.uid}
              onReturnToLobby={game.returnToLobby}
              onLeaveRoom={() => void game.leaveRoom()}
            />
          )}
        </>
      ) : (
        /* IMPOSTERVERSE GAME HOME SCREEN */
        <div className="bg-[#0E1117] border border-[#242B38] rounded-3xl overflow-hidden text-slate-100 shadow-2xl">
          {/* Top Bar */}
          <div className="px-5 py-4 bg-[#161B22] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onExitToHub}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                Gaming
              </button>
              <ImposterverseLogo size={38} />
              <div>
                <h2 className="font-display text-lg font-extrabold tracking-tight text-white">
                  IMPOSTERVERSE
                </h2>
                <p className="text-[11px] text-amber-300 font-medium">Orbit Skeld Cruiser · Live Multiplayer</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-amber-300" />
              How to Play &amp; Roles
            </button>
          </div>

          {/* Current Session Rejoin Banner (if disconnected during live match) */}
          {game.activeSession && (
            <div className="px-5 py-3.5 bg-amber-950/70 border-b border-amber-500/40 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs">
                <span className="text-amber-300 font-bold uppercase tracking-wider mr-2">
                  Active Match Detected:
                </span>
                <span className="text-white font-semibold">
                  {game.activeSession.roomName} ({game.activeSession.code})
                </span>
              </div>
              <button
                type="button"
                onClick={game.rejoinActiveSession}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold whitespace-nowrap"
              >
                Rejoin Match
              </button>
            </div>
          )}

          {/* Hero + Primary Action Grid */}
          <div className="p-5 sm:p-7 space-y-7">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <button
                type="button"
                onClick={() => {
                  game.clearError();
                  setCreateModal('private');
                }}
                className="p-5 rounded-2xl bg-[#161B22] hover:bg-[#1D2430] border border-slate-700 hover:border-[#E14D5F] text-left space-y-2 transition-colors group"
              >
                <div className="w-10 h-10 rounded-xl bg-[#E14D5F]/15 text-[#E14D5F] flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <h3 className="font-display text-base font-bold text-white">Create Private Room</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Generate a private 6-character invitation code to play with friends and circles.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  game.clearError();
                  setCreateModal('public');
                }}
                className="p-5 rounded-2xl bg-[#161B22] hover:bg-[#1D2430] border border-slate-700 hover:border-teal-400 text-left space-y-2 transition-colors"
              >
                <div className="w-10 h-10 rounded-xl bg-teal-500/15 text-teal-300 flex items-center justify-center">
                  <Globe className="w-5 h-5" />
                </div>
                <h3 className="font-display text-base font-bold text-white">Create Public Room</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Open a live station room visible to all verified ORBIT explorers.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  game.clearError();
                  setJoinModalOpen(true);
                }}
                className="p-5 rounded-2xl bg-[#161B22] hover:bg-[#1D2430] border border-slate-700 hover:border-amber-400 text-left space-y-2 transition-colors"
              >
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center">
                  <KeyRound className="w-5 h-5" />
                </div>
                <h3 className="font-display text-base font-bold text-white">Join With Code</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Enter an invite code shared by another ORBIT player to board immediately.
                </p>
              </button>
            </div>

            {/* Live Public Rooms Directory */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                    <Compass className="w-4 h-4 text-teal-300" />
                    Public Rooms Open Now
                  </h3>
                  <p className="text-xs text-slate-400">
                    Real active lobbies hosted by signed-in ORBIT players (zero bots or simulated lobbies).
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void game.refreshRoomsAndSession()}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${game.loadingRooms ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {game.publicRooms.length === 0 ? (
                <div className="rounded-2xl bg-[#161B22] border border-dashed border-slate-800 p-8 text-center space-y-2">
                  <Users className="w-7 h-7 text-slate-500 mx-auto" />
                  <p className="text-sm font-semibold text-slate-300">No public lobbies open right now</p>
                  <p className="text-xs text-slate-500">
                    Create a public room above or join a friend&apos;s private invitation code.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {game.publicRooms.map((room) => (
                    <div
                      key={room.roomId}
                      className="rounded-2xl bg-[#161B22] border border-slate-800 p-4 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{room.roomName}</p>
                        <p className="text-xs text-slate-400 mt-0.5 truncate">
                          Host: {room.hostName} ·{' '}
                          <span className="text-teal-300 font-semibold tabular-nums">
                            {room.maxPlayers > 0
                              ? `${room.playerCount}/${room.maxPlayers} players`
                              : `${room.playerCount} ${room.playerCount === 1 ? 'player' : 'players'}`}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={
                          game.busyAction ||
                          (room.maxPlayers > 0 && room.playerCount >= room.maxPlayers)
                        }
                        onClick={() => void game.joinById(room.roomId)}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E14D5F] hover:bg-[#C93B4D] disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold whitespace-nowrap transition-colors"
                      >
                        {room.maxPlayers > 0 && room.playerCount >= room.maxPlayers ? 'Full' : 'Join'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Room Modal */}
      {createModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-md rounded-3xl bg-[#161B22] border border-slate-700 p-6 text-slate-100 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                {createModal === 'private' ? 'Create Private Room' : 'Create Public Room'}
              </h3>
              <button
                type="button"
                onClick={() => setCreateModal(null)}
                className="p-2 rounded-xl bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1.5 text-xs">
              <span className="text-slate-300 font-semibold">Room Name</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={36}
                value={roomNameInput}
                onChange={(e) => setRoomNameInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E1117] border border-slate-700 text-sm text-white focus:border-[#E14D5F] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5 text-xs">
              <span className="text-slate-300 font-semibold">Player Limit</span>
              <select
                value={maxPlayersInput}
                onChange={(e) => setMaxPlayersInput(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E1117] border border-slate-700 text-sm text-white"
              >
                <option value={0}>Unlimited (No Minimum or Maximum)</option>
                {[1, 2, 3, 4, 6, 8, 10, 15, 20, 30].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'Player (Solo)' : 'Players'}{' '}
                    {n >= 14 ? '(3 Imposters)' : n >= 9 ? '(2 Imposters)' : n >= 2 ? '(1 Imposter)' : ''}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateModal(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={game.busyAction}
                className="px-5 py-2.5 rounded-xl bg-[#E14D5F] hover:bg-[#C93B4D] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                {game.busyAction ? 'Launching...' : 'Launch Room'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Join With Code Modal */}
      {joinModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleJoinByCode}
            className="w-full max-w-md rounded-3xl bg-[#161B22] border border-slate-700 p-6 text-slate-100 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">Join Room With Code</h3>
              <button
                type="button"
                onClick={() => setJoinModalOpen(false)}
                className="p-2 rounded-xl bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1.5 text-xs">
              <span className="text-slate-300 font-semibold">6-Character Room Code</span>
              <input
                type="text"
                required
                maxLength={10}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="e.g. K7M9P2"
                className="w-full px-4 py-3 rounded-xl bg-[#0E1117] border border-slate-700 font-mono text-lg tracking-[0.25em] text-amber-300 uppercase focus:border-[#E14D5F] focus:outline-none"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setJoinModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={game.busyAction}
                className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold"
              >
                {game.busyAction ? 'Joining...' : 'Join Station'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rules & Roles Guide Modal */}
      {rulesOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-[#161B22] border border-slate-700 p-6 text-slate-100 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Shield className="w-5 h-5 text-amber-300" />
                Imposterverse Rules &amp; Roles
              </h3>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                className="p-2 rounded-xl bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
              <div className="p-3 rounded-2xl bg-[#0E1117] border border-amber-500/30">
                <p className="font-bold text-amber-300 mb-1">CREWMATE</p>
                <p>Explore the Orbit Skeld Cruiser, operate blast doors &amp; security cameras, and complete your assigned tasks. Call Emergency Meetings or report bodies to eject suspects.</p>
              </div>
              <div className="p-3 rounded-2xl bg-[#0E1117] border border-sky-500/30">
                <p className="font-bold text-sky-300 mb-1">DETECTIVE</p>
                <p>Crew role with a secret once-per-round scanner to investigate any living player and learn privately whether they are an Imposter.</p>
              </div>
              <div className="p-3 rounded-2xl bg-[#0E1117] border border-teal-500/30">
                <p className="font-bold text-teal-300 mb-1">DOCTOR</p>
                <p>Crew role able to deploy a protective shield on one player per round (never the same player twice in a row). Shielded targets survive an elimination attempt.</p>
              </div>
              <div className="p-3 rounded-2xl bg-[#0E1117] border border-red-500/30">
                <p className="font-bold text-red-400 mb-1">IMPOSTER</p>
                <p>Slip through vents, trigger Reactor, O2, Electrical, Comms, or Navigation sabotages, and eliminate crewmates cleanly until Imposters reach parity or Reactor/O2 hits zero.</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
