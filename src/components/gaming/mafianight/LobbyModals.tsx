import { useEffect, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  Crown,
  Globe,
  KeyRound,
  Lock,
  RefreshCw,
  Settings2,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { CHARACTERS, CHARACTER_BY_ID } from '../../../../shared/mafiaNight/characters';
import type {
  RoomPublicState,
  RoomSettings,
  RoomVisibility,
} from '../../../../shared/mafiaNight/types';
import { fetchMafiaRooms, type PublicRoomSummary } from '../../../lib/mafiaNightClient';
import { getOrCreateConversation, sendMessage } from '../../../lib/orbitApi';
import { getOrbitShareUrl } from '../../../lib/validation';
import type { UserPublic } from '../../../types/orbit';
import { OrbitAvatar } from '../../OrbitBrand';
import { CircleEmblem } from './CircleEmblem';

export function CharacterAvatar({
  characterId,
  size = 'md',
}: {
  characterId: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const c = CHARACTER_BY_ID[characterId] ?? CHARACTERS[0];
  const dims =
    size === 'sm' ? 'w-9 h-9 text-xs' : size === 'lg' ? 'w-16 h-16 text-lg' : 'w-12 h-12 text-sm';
  return (
    <div
      className={`${dims} rounded-full flex items-center justify-center font-mafia-display font-semibold tracking-wider shrink-0 border border-[#c9a255]/50 text-[#f3efe6]`}
      style={{
        background: `linear-gradient(145deg, ${c.appearance.portraitGradient[0]}, ${c.appearance.portraitGradient[1]})`,
      }}
    >
      {c.appearance.monogram}
    </div>
  );
}

export function PlayRoomModal({
  defaultName,
  onClose,
  onCreate,
  onJoin,
  onExploreSolo,
  initialCode = '',
}: {
  defaultName: string;
  onClose: () => void;
  onCreate: (
    roomName: string,
    visibility: RoomVisibility,
    name: string,
    characterId?: string
  ) => Promise<void>;
  onJoin: (code: string, name: string, characterId?: string) => Promise<void>;
  onExploreSolo: (name: string, characterId: string) => void;
  initialCode?: string;
}) {
  const [name, setName] = useState(defaultName);
  const [roomName, setRoomName] = useState(`${defaultName.split(' ')[0]}'s Gathering`);
  const [visibility, setVisibility] = useState<RoomVisibility>('public');
  const [joinCode, setJoinCode] = useState(initialCode);
  const [charId, setCharId] = useState(CHARACTERS[0].id);
  const [rooms, setRooms] = useState<PublicRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadRooms = () => {
    setLoadingRooms(true);
    fetchMafiaRooms()
      .then(setRooms)
      .catch(() => setRooms([]))
      .finally(() => setLoadingRooms(false));
  };

  useEffect(() => {
    loadRooms();
  }, []);

  const selectedChar = CHARACTER_BY_ID[charId] ?? CHARACTERS[0];

  const handleCreate = async () => {
    if (name.trim().length < 2) {
      setError('Enter a display name of at least 2 characters.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onCreate(roomName.trim() || 'Blackwood Gathering', visibility, name.trim(), charId);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Could not create room. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (codeOverride?: string) => {
    const targetCode = (codeOverride ?? joinCode).trim().toUpperCase();
    if (name.trim().length < 2) {
      setError('Enter a display name of at least 2 characters.');
      return;
    }
    if (targetCode.length < 4) {
      setError('Enter a valid 6-character room code.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onJoin(targetCode, name.trim(), charId);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Could not join room. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/84 p-3 sm:p-4">
      <div className="w-full max-w-2xl bg-[#121318] border border-[#c9a255]/35 rounded-2xl p-4 sm:p-6 shadow-2xl max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#c9a255]/20 pb-4 mb-5">
          <div>
            <h2 className="font-mafia-display text-2xl text-[#f3efe6] tracking-wide">
              Enter the Gathering
            </h2>
            <p className="text-xs text-[#a6a29a] mt-0.5">
              Real-time multiplayer rooms · Unrestricted estate access · Playable with 1+ guests
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#a6a29a] hover:text-[#f3efe6] hover:bg-white/5 transition-colors"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs text-[#a6a29a] tracking-wide block mb-1.5">
                Guest Display Name
              </span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={24}
                placeholder="Your name"
                className="w-full bg-[#0c0c0f] border border-[#c9a255]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#f3efe6] focus:outline-none focus:border-[#c9a255]"
              />
            </label>

            <label className="block">
              <span className="text-xs text-[#a6a29a] tracking-wide block mb-1.5">
                Preferred Guest Persona
              </span>
              <select
                value={charId}
                onChange={(e) => setCharId(e.target.value)}
                className="w-full bg-[#0c0c0f] border border-[#c9a255]/30 rounded-xl px-3.5 py-2.5 text-sm text-[#f3efe6] focus:outline-none focus:border-[#c9a255]"
              >
                {CHARACTERS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center gap-3 p-3 rounded-xl bg-[#16171d] border border-white/10">
            <CharacterAvatar characterId={selectedChar.id} size="sm" />
            <div className="min-w-0 text-xs">
              <p className="text-[#f3efe6] font-semibold">
                {selectedChar.name} <span className="text-[#a6a29a] font-normal">· {selectedChar.title}</span>
              </p>
              <p className="text-[#a6a29a] truncate mt-0.5">{selectedChar.appearanceSummary}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Create Room */}
            <div className="bg-[#181920] border border-[#c9a255]/25 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-mafia-display text-sm text-[#e0be76] tracking-wide">
                  Host Gathering
                </h3>
                <div className="inline-flex items-center gap-1 p-0.5 bg-[#0c0c0f] rounded-lg border border-white/10">
                  <button
                    type="button"
                    onClick={() => setVisibility('public')}
                    className={`px-2 py-1 text-[11px] rounded-md flex items-center gap-1 transition-colors whitespace-nowrap ${
                      visibility === 'public'
                        ? 'bg-[#c9a255] text-[#0c0c0f] font-semibold'
                        : 'text-[#a6a29a] hover:text-[#f3efe6]'
                    }`}
                  >
                    <Globe size={11} />
                    Public
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility('private')}
                    className={`px-2 py-1 text-[11px] rounded-md flex items-center gap-1 transition-colors whitespace-nowrap ${
                      visibility === 'private'
                        ? 'bg-[#c9a255] text-[#0c0c0f] font-semibold'
                        : 'text-[#a6a29a] hover:text-[#f3efe6]'
                    }`}
                  >
                    <Lock size={11} />
                    Private
                  </button>
                </div>
              </div>
              <input
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                maxLength={40}
                placeholder="Gathering name"
                className="w-full bg-[#0c0c0f] border border-white/15 rounded-xl px-3 py-2 text-sm text-[#f3efe6] focus:outline-none focus:border-[#c9a255]"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreate()}
                className="w-full min-h-[42px] py-2.5 bg-[#c9a255] hover:bg-[#e0be76] disabled:opacity-60 text-[#0c0c0f] font-semibold text-sm rounded-xl transition-colors whitespace-nowrap"
              >
                {busy ? 'Creating Room...' : `Create ${visibility === 'public' ? 'Public' : 'Private'} Room`}
              </button>
            </div>

            {/* Join Room */}
            <div className="bg-[#181920] border border-[#c9a255]/25 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-mafia-display text-sm text-[#e0be76] tracking-wide">
                  Join via Code
                </h3>
                <KeyRound size={14} className="text-[#c9a255]" />
              </div>
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                maxLength={6}
                placeholder="6-LETTER CODE"
                className="w-full bg-[#0c0c0f] border border-white/15 rounded-xl px-3 py-2 text-sm font-mono tracking-widest text-[#f3efe6] uppercase focus:outline-none focus:border-[#c9a255]"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleJoin()}
                className="w-full min-h-[42px] py-2.5 border border-[#c9a255] text-[#e0be76] hover:bg-[#c9a255]/15 disabled:opacity-60 font-semibold text-sm rounded-xl transition-colors whitespace-nowrap"
              >
                Join Room
              </button>
            </div>
          </div>

          {error && <p className="text-sm text-[#d96c7e]">{error}</p>}

          {/* Open Public Lobbies */}
          <div className="border-t border-white/10 pt-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-[#a6a29a] uppercase tracking-wider inline-flex items-center gap-1.5">
                <Compass size={13} className="text-[#c9a255]" />
                Open Public Gatherings
              </h4>
              <button
                type="button"
                onClick={loadRooms}
                className="text-xs text-[#e0be76] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                <RefreshCw size={12} className={loadingRooms ? 'animate-spin' : ''} />
                Refresh
              </button>
            </div>

            {rooms.length === 0 ? (
              <div className="rounded-xl bg-[#16171d] border border-dashed border-white/10 p-4 text-center text-xs text-[#8f8b83]">
                No open public gatherings right now. Create one above to host!
              </div>
            ) : (
              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {rooms.map((r) => (
                  <div
                    key={r.code}
                    className="flex items-center justify-between gap-3 bg-[#16171d] border border-white/10 px-3.5 py-2.5 rounded-xl text-sm"
                  >
                    <div className="min-w-0">
                      <div className="text-[#f3efe6] font-medium truncate">{r.name}</div>
                      <div className="text-xs text-[#a6a29a] font-mono tabular-nums mt-0.5">
                        {r.code} · {r.hostName} · {r.playerCount} {r.playerCount === 1 ? 'player' : 'players'} · {r.phase}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy || r.phase !== 'lobby'}
                      onClick={() => void handleJoin(r.code)}
                      className="min-h-[36px] px-3.5 py-1.5 text-xs bg-[#c9a255] hover:bg-[#e0be76] disabled:bg-white/10 disabled:text-[#7c7974] text-[#0c0c0f] rounded-lg font-semibold whitespace-nowrap"
                    >
                      {r.phase === 'lobby' ? 'Join' : 'In Match'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#a6a29a]">
              Want to inspect the 3D estate first without creating a match?
            </span>
            <button
              type="button"
              onClick={() => onExploreSolo(name.trim() || defaultName || 'Guest', charId)}
              className="text-xs text-[#e0be76] hover:underline font-medium whitespace-nowrap"
            >
              Solo Estate Walkthrough →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LobbyScreen({
  room,
  selfId,
  currentUser,
  allUsers,
  followingIds,
  blockedUserIds,
  onSelectCharacter,
  onToggleReady,
  onUpdateSettings,
  onKickPlayer,
  onStartMatch,
  onLeave,
  errorText,
}: {
  room: RoomPublicState;
  selfId: string;
  currentUser: UserPublic;
  allUsers: UserPublic[];
  followingIds: Set<string>;
  blockedUserIds: Set<string>;
  onSelectCharacter: (charId: string) => void;
  onToggleReady: (ready: boolean) => void;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onKickPlayer: (targetPlayerId: string) => void;
  onStartMatch: () => void;
  onLeave: () => void;
  errorText: string;
}) {
  const [copied, setCopied] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invitedUids, setInvitedUids] = useState<Set<string>>(new Set());
  const [invitingUid, setInvitingUid] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const selfPlayer = room.players.find((p) => p.id === selfId);
  const isHost = room.hostId === selfId;
  const readyCount = room.players.filter((p) => p.ready || p.isHost).length;
  const canStart = isHost && room.players.length >= 1;

  const copyCode = () => {
    void navigator.clipboard?.writeText(room.code);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const copyInvite = () => {
    const url = getOrbitShareUrl(`/?mafia=${room.code}`);
    void navigator.clipboard?.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const friendCandidates = allUsers
    .filter((u) => u.uid !== currentUser.uid && !blockedUserIds.has(u.uid))
    .sort((a, b) => (followingIds.has(a.uid) ? 0 : 1) - (followingIds.has(b.uid) ? 0 : 1))
    .slice(0, 24);

  const sendFriendInvite = async (target: UserPublic) => {
    setInvitingUid(target.uid);
    setInviteError(null);
    try {
      const conv = await getOrCreateConversation(currentUser, target);
      await sendMessage({
        conversation: conv,
        sender: currentUser,
        text: `Join my MAFIAnight gathering "${room.name}" on ORBIT! Room Code: ${room.code}`,
      });
      setInvitedUids((prev) => new Set(prev).add(target.uid));
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Could not send invite message.');
    } finally {
      setInvitingUid(null);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-start sm:items-center justify-center bg-[#0c0c0f]/94 p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-5xl bg-[#13141a] border border-[#c9a255]/35 rounded-2xl p-4 sm:p-6 shadow-2xl space-y-4 sm:space-y-5 my-auto">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#c9a255]/20 pb-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <CircleEmblem size={44} />
            <div className="min-w-0">
              <h2 className="font-mafia-display text-xl sm:text-2xl text-[#f3efe6] tracking-wide truncate">
                {room.name}
              </h2>
              <div className="text-xs text-[#a6a29a] flex flex-wrap items-center gap-2 mt-0.5 tabular-nums">
                <span className="capitalize text-[#e0be76]">{room.visibility} Gathering</span>
                <span aria-hidden="true">·</span>
                <span>
                  <Users size={12} className="inline mr-1" />
                  {room.players.length} {room.players.length === 1 ? 'Guest' : 'Guests'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{readyCount} Ready</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyCode}
              className="min-h-[38px] px-3 py-1.5 text-xs font-mono font-bold tracking-widest border border-[#c9a255]/45 text-[#e0be76] hover:bg-[#c9a255]/15 rounded-xl flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>{room.code}</span>
              {copiedCode ? <Check size={13} className="text-[#55b593]" /> : <Copy size={13} />}
            </button>
            <button
              type="button"
              onClick={copyInvite}
              className="min-h-[38px] px-3 py-1.5 text-xs font-medium border border-white/15 text-[#d4cfc4] hover:border-[#c9a255]/55 rounded-xl flex items-center gap-1.5 whitespace-nowrap"
            >
              {copied ? <Check size={13} className="text-[#55b593]" /> : <Copy size={13} />}
              {copied ? 'Link Copied' : 'Copy Link'}
            </button>
            <button
              type="button"
              onClick={() => {
                setInviteError(null);
                setInviteOpen(true);
              }}
              className="min-h-[38px] px-3 py-1.5 text-xs font-medium bg-[#1f2029] hover:bg-[#2a2b36] text-[#f3efe6] border border-white/15 rounded-xl flex items-center gap-1.5 whitespace-nowrap"
            >
              <Share2 size={13} className="text-[#e0be76]" />
              Invite Friends
            </button>
            <button
              type="button"
              onClick={onLeave}
              className="min-h-[38px] px-3 py-1.5 text-xs font-medium border border-white/15 text-[#a6a29a] hover:text-[#f3efe6] rounded-xl whitespace-nowrap"
            >
              Leave
            </button>
          </div>
        </div>

        {/* Player Slots */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-3 max-h-[36dvh] overflow-y-auto pr-1">
          {Array.from({ length: Math.max(room.requiredPlayers, room.players.length) }).map((_, idx) => {
            const p = room.players[idx];
            const char = p ? CHARACTER_BY_ID[p.characterId] : null;
            return (
              <div
                key={p ? p.id : `empty_${idx}`}
                className={`relative p-3 rounded-xl border flex flex-col items-center text-center gap-2 ${
                  p
                    ? p.id === selfId
                      ? 'bg-[#1b1915] border-[#c9a255]/60'
                      : 'bg-[#181920] border-white/15'
                    : 'bg-[#0e0f13] border-dashed border-white/10'
                }`}
              >
                {p && char ? (
                  <>
                    {isHost && p.id !== selfId && (
                      <button
                        type="button"
                        onClick={() => onKickPlayer(p.id)}
                        title={`Remove ${p.name}`}
                        className="absolute top-1.5 right-1.5 p-1 rounded-lg text-[#8f8b83] hover:text-[#d96c7e] hover:bg-black/30"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                    <CharacterAvatar characterId={p.characterId} size="md" />
                    <div className="w-full min-w-0">
                      <div className="text-sm font-medium text-[#f3efe6] truncate flex items-center justify-center gap-1">
                        {p.isHost && <Crown size={12} className="text-[#c9a255] shrink-0" />}
                        <span className="truncate">{p.name}</span>
                      </div>
                      <div className="text-[11px] text-[#a6a29a] truncate">{char.name}</div>
                    </div>
                    <span
                      className={`text-[11px] font-medium ${
                        p.ready || p.isHost ? 'text-[#55b593]' : 'text-[#a6a29a]'
                      }`}
                    >
                      {p.isHost ? 'Host' : p.ready ? 'Ready' : 'Joined'}
                    </span>
                  </>
                ) : (
                  <div className="py-6 text-xs text-[#6d6a64]">Open Seat {idx + 1}</div>
                )}
              </div>
            );
          })}
        </div>

        {/* Guest Character & Host Settings Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 border-t border-white/10 pt-4">
          <div className="lg:col-span-8">
            <p className="text-xs text-[#a6a29a] mb-2">
              Select Your Guest Appearance (Secret roles are assigned randomly at launch)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {CHARACTERS.map((c) => {
                const isMine = selfPlayer?.characterId === c.id;
                const victorTakenByOther =
                  c.id === 'victor_black' &&
                  room.players.some((pl) => pl.id !== selfId && pl.characterId === 'victor_black');
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={victorTakenByOther}
                    onClick={() => onSelectCharacter(c.id)}
                    title={
                      victorTakenByOther
                        ? 'Victor Black (Permanent Chairman) is already claimed by another guest.'
                        : c.title
                    }
                    className={`px-3 py-1.5 text-xs rounded-lg border transition-colors whitespace-nowrap ${
                      isMine
                        ? 'bg-[#c9a255]/20 border-[#c9a255] text-[#f3efe6] font-semibold'
                        : victorTakenByOther
                          ? 'border-white/5 text-[#66635c] cursor-not-allowed opacity-60'
                          : 'border-white/15 text-[#c8c4bc] hover:border-[#c9a255]/60'
                    }`}
                  >
                    {c.id === 'victor_black' ? `${c.name} (Chairman)` : c.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-4 bg-[#181920] border border-white/10 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#e0be76] font-semibold inline-flex items-center gap-1.5">
                <Settings2 size={13} />
                Gathering Rules
              </span>
              {!isHost && <span className="text-[11px] text-[#7c7974]">Host sets</span>}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <label className="space-y-1">
                <span className="text-[#a6a29a] block">Match</span>
                <select
                  disabled={!isHost}
                  value={room.settings.matchDurationMin}
                  onChange={(e) => onUpdateSettings({ matchDurationMin: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 rounded-lg bg-[#0c0c0f] border border-white/15 text-[#f3efe6] disabled:opacity-60"
                >
                  {[10, 15, 18, 25, 30].map((m) => (
                    <option key={m} value={m}>
                      {m}m
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#a6a29a] block">Discuss</span>
                <select
                  disabled={!isHost}
                  value={room.settings.meetingDiscussionSec}
                  onChange={(e) =>
                    onUpdateSettings({ meetingDiscussionSec: Number(e.target.value) })
                  }
                  className="w-full px-2 py-1.5 rounded-lg bg-[#0c0c0f] border border-white/15 text-[#f3efe6] disabled:opacity-60"
                >
                  {[30, 45, 60, 90].map((s) => (
                    <option key={s} value={s}>
                      {s}s
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#a6a29a] block">Vote</span>
                <select
                  disabled={!isHost}
                  value={room.settings.meetingVotingSec}
                  onChange={(e) => onUpdateSettings({ meetingVotingSec: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 rounded-lg bg-[#0c0c0f] border border-white/15 text-[#f3efe6] disabled:opacity-60"
                >
                  {[20, 30, 40, 60].map((s) => (
                    <option key={s} value={s}>
                      {s}s
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#ff8fa3] block">Elim CD</span>
                <select
                  disabled={!isHost}
                  value={room.settings.eliminationCooldownSec ?? 30}
                  onChange={(e) =>
                    onUpdateSettings({
                      eliminationCooldownSec: Number(e.target.value) as 20 | 30 | 45 | 50,
                    })
                  }
                  className="w-full px-2 py-1.5 rounded-lg bg-[#0c0c0f] border border-[#ff7d93]/35 text-[#f3efe6] disabled:opacity-60"
                >
                  {[20, 30, 45, 50].map((s) => (
                    <option key={s} value={s}>
                      {s}s
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        </div>

        {errorText && <p className="text-sm text-[#d96c7e]">{errorText}</p>}

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#c9a255]/20 pt-4">
          <p className="text-xs text-[#a6a29a]">
            No minimum or maximum limits · Classic 6/2/2 balance at 10 players.
          </p>
          <div className="flex items-center gap-3">
            {!isHost && selfPlayer && (
              <button
                type="button"
                onClick={() => onToggleReady(!selfPlayer.ready)}
                className={`min-h-[42px] px-5 py-2.5 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap ${
                  selfPlayer.ready
                    ? 'border border-[#c9a255] text-[#e0be76] hover:bg-[#c9a255]/15'
                    : 'bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f]'
                }`}
              >
                {selfPlayer.ready ? 'Cancel Ready' : 'Mark Ready'}
              </button>
            )}
            {isHost && (
              <button
                type="button"
                onClick={onStartMatch}
                disabled={!canStart}
                className={`min-h-[42px] px-6 py-2.5 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap ${
                  canStart
                    ? 'bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f]'
                    : 'bg-[#2a2b33] text-[#7c7974] cursor-not-allowed'
                }`}
              >
                Enter Estate Now
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Invite ORBIT Friends Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#13141a] border border-[#c9a255]/35 p-4 sm:p-5 text-[#f3efe6] shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-mafia-display text-lg font-bold">Invite ORBIT Friends</h3>
                <p className="text-xs text-[#a6a29a]">
                  Sends a direct message with room code {room.code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="p-2 rounded-xl bg-white/5 text-[#a6a29a] hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            {inviteError && <p className="text-xs text-[#d96c7e]">{inviteError}</p>}

            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {friendCandidates.length === 0 ? (
                <p className="text-xs text-[#8f8b83] py-6 text-center">
                  No friends available to invite yet. Share code {room.code} directly!
                </p>
              ) : (
                friendCandidates.map((u) => {
                  const alreadySent = invitedUids.has(u.uid);
                  const isBusy = invitingUid === u.uid;
                  return (
                    <div
                      key={u.uid}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#181920] border border-white/10"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <OrbitAvatar src={u.avatarUrl} name={u.displayName} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#f3efe6] truncate">{u.displayName}</p>
                          <p className="text-[11px] text-[#a6a29a] truncate">@{u.username}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={alreadySent || isBusy}
                        onClick={() => void sendFriendInvite(u)}
                        className={`min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap ${
                          alreadySent
                            ? 'bg-[#1d4d3e] text-[#55b593] border border-[#2e7d63]'
                            : 'bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f]'
                        }`}
                      >
                        {alreadySent ? 'Sent' : isBusy ? 'Sending...' : 'Invite'}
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

export function HowToPlayModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/84 p-3 sm:p-4">
      <div className="w-full max-w-2xl bg-[#121318] border border-[#c9a255]/35 rounded-2xl p-4 sm:p-6 max-h-[90dvh] overflow-y-auto space-y-5">
        <div className="flex items-center justify-between border-b border-[#c9a255]/20 pb-3">
          <h2 className="font-mafia-display text-2xl text-[#f3efe6]">How to Play</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#a6a29a] hover:text-[#f3efe6]"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>
        <div className="space-y-4 text-sm text-[#cfc9bd] leading-relaxed">
          <div>
            <h3 className="font-mafia-display text-base text-[#e0be76] mb-1">
              01. Guests, Factions, and Hidden Loyalties
            </h3>
            <p>
              Each gathering assigns members into <strong className="text-[#f3efe6]">The Circle</strong>,{' '}
              <strong className="text-[#f3efe6]">The Resistance</strong>, and{' '}
              <strong className="text-[#f3efe6]">Independents</strong> strictly on the server (6/2/2 balance at 10 players). Secret identities never leak to unauthorized clients.
            </p>
          </div>
          <div>
            <h3 className="font-mafia-display text-base text-[#e0be76] mb-1">02. Roles, Chairman &amp; Elimination Authority</h3>
            <ul className="space-y-1.5 list-disc pl-5 text-[#bfb9ae]">
              <li>
                <strong className="text-[#e0be76]">Victor Black (Permanent Chairman):</strong> Permanent Chairman of the Canada Organisation and Chairman of Circles. Fixed throughout every match — can never become Resistance or Independent, and can NEVER be eliminated by Resistance or Independents.
              </li>
              <li>
                <strong className="text-[#f3efe6]">The Circle:</strong> Ordinary Circle members complete organisational tasks, investigate discovered bodies, and discuss suspicions during Council Meetings to vote out Resistance operatives.
              </li>
              <li>
                <strong className="text-[#d96c7e]">The Resistance:</strong> Operatives can eliminate ordinary members AND other Resistance members, recruit Independents, and unlock the Archive exposure — but can NEVER eliminate Victor Black.
              </li>
              <li>
                <strong className="text-[#55b593]">Independent &amp; Recruited Independent:</strong> Initially separate with zero missions. Once recruited by Resistance, the Recruited Independent unlocks special elimination power over ordinary members and Resistance members — but still can NEVER eliminate Victor Black.
              </li>
            </ul>
          </div>
          <div>
            <h3 className="font-mafia-display text-base text-[#e0be76] mb-1">
              03. Discussion, Bodies &amp; Council Voting
            </h3>
            <p>
              Use private messages, regular chat, and Council Meetings to share suspicions and vote out suspects. When an eliminated body is discovered inside the estate, any active guest nearby can report it to call an emergency meeting immediately.
            </p>
          </div>
          <div>
            <h3 className="font-mafia-display text-base text-[#e0be76] mb-1">
              04. PC, Mobile &amp; Bicycle Controls
            </h3>
            <ul className="space-y-1.5 list-disc pl-5 text-[#bfb9ae]">
              <li>
                <strong className="text-[#f3efe6]">PC Controls:</strong>{' '}
                <span className="font-mono text-[#e0be76]">WASD</span> Move or Ride Bicycle ·{' '}
                <span className="font-mono text-[#e0be76]">Mouse Drag / Scroll</span> Camera &amp; Zoom ·{' '}
                <span className="font-mono text-[#e0be76]">E</span> Interact / Get On &amp; Off Bicycle ·{' '}
                <span className="font-mono text-[#e0be76]">K</span> Eliminate (when in range) ·{' '}
                <span className="font-mono text-[#e0be76]">R</span> Report Body ·{' '}
                <span className="font-mono text-[#e0be76]">Space</span> Brake ·{' '}
                <span className="font-mono text-[#e0be76]">Shift</span> Sprint / Boost.
              </li>
              <li>
                <strong className="text-[#f3efe6]">Mobile &amp; Tablet Controls:</strong> Bottom-left virtual joystick moves &amp; steers, right-side drag rotates camera, large <span className="text-[#4ef5ce] font-semibold">Ride</span> button mounts near the bicycle inside the mansion, and dedicated <span className="text-[#e0be76] font-semibold">Forward / Backward / Brake / Get Off</span> controls appear while riding.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CharacterDossierModal({ onClose }: { onClose: () => void }) {
  const [selected, setSelected] = useState(CHARACTERS[0]);
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/84 p-3 sm:p-4">
      <div className="w-full max-w-4xl bg-[#121318] border border-[#c9a255]/35 rounded-2xl p-4 sm:p-6 max-h-[90dvh] overflow-y-auto space-y-5">
        <div className="flex items-center justify-between border-b border-[#c9a255]/20 pb-3">
          <div>
            <h2 className="font-mafia-display text-2xl text-[#f3efe6]">Guest Dossiers</h2>
            <p className="text-xs text-[#a6a29a]">
              Public biographies only · Match loyalties are randomized secretly each gathering.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#a6a29a] hover:text-[#f3efe6]"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="space-y-1.5 max-h-[38dvh] md:max-h-[55dvh] overflow-y-auto pr-1">
            {CHARACTERS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelected(c)}
                className={`w-full text-left flex items-center gap-3 p-2.5 rounded-xl border transition-colors ${
                  selected.id === c.id
                    ? 'bg-[#1c1a15] border-[#c9a255]/70 text-[#f3efe6]'
                    : 'bg-[#16171d] border-transparent hover:border-white/15 text-[#c8c4bc]'
                }`}
              >
                <CharacterAvatar characterId={c.id} size="sm" />
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{c.name}</div>
                  <div className="text-xs text-[#a6a29a] truncate">{c.title}</div>
                </div>
              </button>
            ))}
          </div>
          <div className="md:col-span-2 bg-[#16171d] border border-white/10 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-4">
              <CharacterAvatar characterId={selected.id} size="lg" />
              <div>
                <h3 className="font-mafia-display text-2xl text-[#e0be76]">{selected.name}</h3>
                <p className="text-sm text-[#a6a29a]">{selected.title}</p>
              </div>
            </div>
            <div className="space-y-3 text-sm text-[#d4cfc4] leading-relaxed">
              <div>
                <span className="text-xs text-[#a6a29a] block mb-0.5">Background</span>
                <p>{selected.backstory}</p>
              </div>
              <div>
                <span className="text-xs text-[#a6a29a] block mb-0.5">Appearance</span>
                <p>{selected.appearanceSummary}</p>
              </div>
              <div>
                <span className="text-xs text-[#a6a29a] block mb-0.5">Demeanor</span>
                <p>
                  {selected.personality} {selected.behavior}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export type TouchControlsPreference = 'auto' | 'always' | 'off';

export function SettingsModal({
  muted,
  masterVol,
  musicVol,
  sfxVol,
  sensitivity,
  subtitles,
  touchControlsMode,
  onChange,
  onClose,
}: {
  muted: boolean;
  masterVol: number;
  musicVol: number;
  sfxVol: number;
  sensitivity: number;
  subtitles: boolean;
  touchControlsMode: TouchControlsPreference;
  onChange: (
    patch: Partial<{
      muted: boolean;
      masterVol: number;
      musicVol: number;
      sfxVol: number;
      sensitivity: number;
      subtitles: boolean;
      touchControlsMode: TouchControlsPreference;
    }>
  ) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/84 p-3 sm:p-4">
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[#121318] border border-[#c9a255]/35 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-[#c9a255]/20 pb-3">
          <h2 className="font-mafia-display text-xl text-[#f3efe6]">Audio &amp; Controls</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#a6a29a] hover:text-[#f3efe6]"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>
        <div className="space-y-4 text-sm">
          <label className="flex items-center justify-between min-h-[36px]">
            <span>Mute All Audio</span>
            <input
              type="checkbox"
              checked={muted}
              onChange={(e) => onChange({ muted: e.target.checked })}
              className="accent-[#c9a255] w-4 h-4"
            />
          </label>
          <label className="block">
            <div className="flex justify-between mb-1">
              <span>Master Volume</span>
              <span className="tabular-nums text-[#c9a255]">{Math.round(masterVol * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={masterVol}
              onChange={(e) => onChange({ masterVol: Number(e.target.value) })}
              className="w-full accent-[#c9a255]"
            />
          </label>
          <label className="block">
            <div className="flex justify-between mb-1">
              <span>Music &amp; Ambience</span>
              <span className="tabular-nums text-[#c9a255]">{Math.round(musicVol * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={musicVol}
              onChange={(e) => onChange({ musicVol: Number(e.target.value) })}
              className="w-full accent-[#c9a255]"
            />
          </label>
          <label className="block">
            <div className="flex justify-between mb-1">
              <span>Sound Effects</span>
              <span className="tabular-nums text-[#c9a255]">{Math.round(sfxVol * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={sfxVol}
              onChange={(e) => onChange({ sfxVol: Number(e.target.value) })}
              className="w-full accent-[#c9a255]"
            />
          </label>
          <label className="block">
            <div className="flex justify-between mb-1">
              <span>Camera Sensitivity</span>
              <span className="tabular-nums text-[#c9a255]">{sensitivity.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.0}
              step={0.1}
              value={sensitivity}
              onChange={(e) => onChange({ sensitivity: Number(e.target.value) })}
              className="w-full accent-[#c9a255]"
            />
          </label>
          <div className="space-y-1.5">
            <span className="block text-sm">Touch Control Interface</span>
            <div className="grid grid-cols-3 gap-1.5 bg-[#0c0c0f] p-1 rounded-xl border border-white/10 text-xs">
              {(
                [
                  { id: 'auto', label: 'Auto Detect' },
                  { id: 'always', label: 'Touch HUD' },
                  { id: 'off', label: 'PC Only' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ touchControlsMode: opt.id })}
                  className={`min-h-[36px] rounded-lg font-medium transition-colors ${
                    touchControlsMode === opt.id
                      ? 'bg-[#c9a255] text-[#0c0c0f] font-semibold'
                      : 'text-[#a6a29a] hover:text-[#f3efe6]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center justify-between min-h-[36px]">
            <span>Cinematic Subtitles</span>
            <input
              type="checkbox"
              checked={subtitles}
              onChange={(e) => onChange({ subtitles: e.target.checked })}
              className="accent-[#c9a255] w-4 h-4"
            />
          </label>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] py-2.5 bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f] font-semibold text-sm rounded-xl"
        >
          Done
        </button>
      </div>
    </div>
  );
}
