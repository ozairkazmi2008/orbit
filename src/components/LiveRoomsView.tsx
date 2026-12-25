import React from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Globe,
  Hand,
  Headphones,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  MessageCircle,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Shield,
  ShieldCheck,
  UserMinus,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { getOrbitShareUrl, resolveApiUrl } from '../lib/validation';
import type { UserPublic } from '../types/orbit';
import { EmptyState, OrbitAvatar } from './OrbitBrand';

type LiveRoomMode = 'audio_video' | 'audio_only';
type LiveRoomVisibility = 'public' | 'private';
type LiveSpeakingMode = 'open' | 'moderated';
type LiveParticipantRole = 'host' | 'moderator' | 'participant';

interface LiveParticipant {
  uid: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  role: LiveParticipantRole;
  canSpeak: boolean;
  hostMuted: boolean;
  micMuted: boolean;
  camEnabled: boolean;
  audioOnly: boolean;
  handRaised: boolean;
  connectionState: 'connected' | 'reconnecting';
  joinedAt: number;
}

interface LiveRoomChatMessage {
  id: string;
  roomId: string;
  senderUid: string;
  senderName: string;
  senderUsername: string;
  text: string;
  kind?: 'chat' | 'system';
  createdAt: number;
}

interface PublicLiveRoomSummary {
  id: string;
  title: string;
  topic: string;
  mode: LiveRoomMode;
  visibility: 'public';
  speakingMode: LiveSpeakingMode;
  hostUid: string;
  hostName: string;
  hostUsername: string;
  hostAvatar: string;
  participantCount: number;
  participants: Array<{
    uid: string;
    displayName: string;
    username: string;
    avatarUrl: string;
    role: LiveParticipantRole;
  }>;
  createdAt: number;
}

interface LiveRoomStateSnapshot {
  id: string;
  title: string;
  topic: string;
  mode: LiveRoomMode;
  visibility: LiveRoomVisibility;
  speakingMode: LiveSpeakingMode;
  inviteCode?: string;
  hostUid: string;
  hostName: string;
  hostUsername: string;
  hostAvatar: string;
  createdAt: number;
  participants: LiveParticipant[];
  recentChat: LiveRoomChatMessage[];
}

interface LiveRoomsViewProps {
  currentUser: UserPublic;
  isGuest?: boolean;
  onRequireAuth?: (action: string) => void;
  onOpenProfile?: (uid: string) => void;
}

interface PeerRuntime {
  pc: RTCPeerConnection;
  remoteStream: MediaStream;
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  iceRestarts: number;
  pendingIce: RTCIceCandidateInit[];
}

// Single shared AudioContext for live speaking detection across all tiles without creating dozens of contexts
let sharedAudioCtx: AudioContext | null = null;
function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function useLiveSpeakingState(
  stream: MediaStream | null,
  active: boolean
): { isSpeaking: boolean; level: number } {
  const [state, setState] = React.useState<{ isSpeaking: boolean; level: number }>({
    isSpeaking: false,
    level: 0,
  });

  React.useEffect(() => {
    const audioTracks = stream ? stream.getAudioTracks().filter((t) => t.readyState === 'live') : [];
    if (!active || audioTracks.length === 0) {
      setState((prev) => (prev.isSpeaking || prev.level > 0 ? { isSpeaking: false, level: 0 } : prev));
      return;
    }

    const ctx = getSharedAudioContext();
    if (!ctx) return;

    let source: MediaStreamAudioSourceNode | null = null;
    let analyser: AnalyserNode | null = null;
    let rafId = 0;
    let holdUntil = 0;
    let lastEmit = 0;
    let disposed = false;

    try {
      const audioOnlyStream = new MediaStream(audioTracks);
      source = ctx.createMediaStreamSource(audioOnlyStream);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.65;
      source.connect(analyser);
    } catch {
      return;
    }

    const buf = new Uint8Array(analyser.fftSize);
    const tick = (now: number) => {
      if (disposed || !analyser) return;
      rafId = window.requestAnimationFrame(tick);
      if (now - lastEmit < 65) return;
      lastEmit = now;

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      analyser.getByteTimeDomainData(buf);
      let sumSq = 0;
      for (let i = 0; i < buf.length; i += 1) {
        const sample = (buf[i] - 128) / 128;
        sumSq += sample * sample;
      }
      const rms = Math.sqrt(sumSq / buf.length);
      const normalized = Math.min(1, rms * 6.2);
      if (rms > 0.018) {
        holdUntil = now + 260;
      }
      const speaking = now < holdUntil;
      setState((prev) => {
        if (prev.isSpeaking === speaking && Math.abs(prev.level - normalized) < 0.08) {
          return prev;
        }
        return { isSpeaking: speaking, level: speaking ? normalized : 0 };
      });
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      try {
        source?.disconnect();
      } catch {
        // ignore
      }
      try {
        analyser?.disconnect();
      } catch {
        // ignore
      }
    };
  }, [stream, active]);

  return state;
}

function SpeakingBars({ level }: { level: number }) {
  const h1 = Math.max(4, Math.round(5 + level * 9));
  const h2 = Math.max(6, Math.round(8 + level * 11));
  const h3 = Math.max(4, Math.round(4 + level * 8));
  return (
    <span className="inline-flex items-end gap-[2px] h-3.5 px-1" aria-label="Speaking">
      <span
        className="w-[2.5px] rounded-full bg-emerald-400 transition-all duration-75"
        style={{ height: `${h1}px` }}
      />
      <span
        className="w-[2.5px] rounded-full bg-emerald-300 transition-all duration-75"
        style={{ height: `${h2}px` }}
      />
      <span
        className="w-[2.5px] rounded-full bg-emerald-400 transition-all duration-75"
        style={{ height: `${h3}px` }}
      />
    </span>
  );
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

function getLiveWsUrl(): string {
  const configuredApi = (import.meta.env.VITE_API_BASE_URL || '').trim();
  if (configuredApi) {
    try {
      const parsed = new URL(configuredApi);
      const proto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${parsed.host}/ws/live`;
    } catch {
      // fall through
    }
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/live`;
}

function normalizeCodeInput(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

function StreamMediaTile({
  participant,
  isSelf,
  stream,
  speakerMuted,
  peerConnectionState,
  onSpeakingChange,
  onOpenProfile,
}: {
  participant: LiveParticipant;
  isSelf: boolean;
  stream: MediaStream | null;
  speakerMuted: boolean;
  peerConnectionState?: RTCPeerConnectionState;
  onSpeakingChange?: (uid: string, speaking: boolean, level: number) => void;
  onOpenProfile?: (uid: string) => void;
}) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const [audioBlocked, setAudioBlocked] = React.useState(false);

  const hasLiveVideo =
    Boolean(stream) &&
    !participant.audioOnly &&
    participant.camEnabled &&
    stream!.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled);

  const canHearSpeaking = !participant.micMuted && participant.canSpeak && !participant.hostMuted;
  const { isSpeaking, level } = useLiveSpeakingState(stream, canHearSpeaking);

  React.useEffect(() => {
    onSpeakingChange?.(participant.uid, isSpeaking, level);
  }, [participant.uid, isSpeaking, level, onSpeakingChange]);

  React.useEffect(() => {
    if (videoRef.current) {
      if (videoRef.current.srcObject !== (stream || null)) {
        videoRef.current.srcObject = stream || null;
      }
      // Video element stays muted always; dedicated <audio> owns remote audio to prevent echo/duplicates
      videoRef.current.muted = true;
      if (hasLiveVideo) {
        void videoRef.current.play().catch(() => {});
      }
    }
    if (audioRef.current && !isSelf) {
      if (audioRef.current.srcObject !== (stream || null)) {
        audioRef.current.srcObject = stream || null;
      }
      audioRef.current.muted = speakerMuted;
      audioRef.current.volume = 1;
      const hasAudioTrack = Boolean(stream?.getAudioTracks().some((t) => t.readyState === 'live'));
      if (stream && hasAudioTrack && !speakerMuted) {
        void audioRef.current
          .play()
          .then(() => setAudioBlocked(false))
          .catch(() => setAudioBlocked(true));
      } else {
        setAudioBlocked(false);
      }
    }
  }, [stream, isSelf, speakerMuted, hasLiveVideo]);

  const isReconnecting =
    participant.connectionState === 'reconnecting' ||
    (!isSelf && (peerConnectionState === 'disconnected' || peerConnectionState === 'connecting'));

  return (
    <div
      className={`relative aspect-[3/4] sm:aspect-[4/4.3] rounded-2xl overflow-hidden bg-[var(--bg-secondary)] border flex flex-col justify-between transition-all duration-150 ${
        isSpeaking
          ? 'border-emerald-400/90 shadow-[0_0_24px_-4px_rgba(52,211,153,0.65)] ring-1 ring-emerald-400/50'
          : 'border-[var(--border-color)]'
      }`}
    >
      {hasLiveVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover ${isSelf ? 'scale-x-[-1]' : ''}`}
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-[var(--bg-secondary)] to-[var(--bg-primary)] p-3">
          <OrbitAvatar
            src={participant.avatarUrl}
            name={participant.displayName}
            size="lg"
            orbitRing={isSpeaking}
          />
          {isSpeaking && (
            <div className="mt-2 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 inline-flex items-center gap-1">
              <SpeakingBars level={level} />
              <span className="text-[10px] font-semibold text-emerald-300">Speaking</span>
            </div>
          )}
          {participant.audioOnly && !isSpeaking && (
            <span className="mt-2.5 text-[11px] font-medium text-[var(--text-secondary)] inline-flex items-center gap-1">
              <Headphones className="w-3 h-3 text-[var(--accent-primary)]" />
              Audio only
            </span>
          )}
          {!participant.canSpeak && (
            <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Listener
            </span>
          )}
        </div>
      )}

      {!isSelf && <audio ref={audioRef} autoPlay playsInline className="hidden" />}

      {/* Top indicators */}
      <div className="relative z-10 flex items-center justify-between gap-1.5 p-2.5">
        <div className="flex items-center gap-1.5 min-w-0">
          {participant.role === 'host' && (
            <span className="px-2 py-0.5 rounded-md bg-amber-500/85 text-black text-[10px] font-bold inline-flex items-center gap-1">
              <Crown className="w-2.5 h-2.5" />
              Host
            </span>
          )}
          {participant.role === 'moderator' && (
            <span className="px-2 py-0.5 rounded-md bg-sky-500/85 text-white text-[10px] font-bold inline-flex items-center gap-1">
              <Shield className="w-2.5 h-2.5" />
              Mod
            </span>
          )}
          {participant.handRaised && (
            <span
              title="Raised hand to speak"
              className="px-2 py-0.5 rounded-md bg-amber-400 text-black text-[10px] font-bold inline-flex items-center gap-1 animate-pulse"
            >
              <Hand className="w-2.5 h-2.5" />
              Hand
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isReconnecting && (
            <span
              title="Reconnecting"
              className="px-1.5 py-0.5 rounded-md bg-black/75 text-amber-300 text-[10px] font-semibold inline-flex items-center gap-1"
            >
              <Loader2 className="w-2.5 h-2.5 animate-spin" />
              Reconnecting
            </span>
          )}
          {!isReconnecting && participant.camEnabled && !participant.audioOnly && (
            <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]" />
          )}
        </div>
      </div>

      {/* Autoplay unlock button if browser paused remote audio */}
      {!isSelf && audioBlocked && !speakerMuted && (
        <button
          type="button"
          onClick={() => {
            void audioRef.current?.play().then(() => setAudioBlocked(false)).catch(() => {});
          }}
          className="relative z-10 mx-auto my-auto px-3 py-1.5 rounded-xl bg-black/80 border border-white/20 text-[11px] font-semibold text-white"
        >
          Tap to hear audio
        </button>
      )}

      {/* Bottom identity bar */}
      <div className="relative z-10 mt-auto p-2.5 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpenProfile?.(participant.uid)}
          className="text-xs font-semibold text-white truncate hover:text-[var(--accent-primary)] text-left"
        >
          {isSelf ? `${participant.displayName} (You)` : participant.displayName}
        </button>
        <div className="flex items-center gap-1 shrink-0">
          {isSpeaking && hasLiveVideo && <SpeakingBars level={level} />}
          <span
            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
              participant.hostMuted || !participant.canSpeak
                ? 'bg-red-500/80 text-white'
                : participant.micMuted
                  ? 'bg-black/65 text-white/75'
                  : isSpeaking
                    ? 'bg-emerald-500 text-black shadow-[0_0_10px_rgba(52,211,153,0.75)]'
                    : 'bg-[var(--accent-primary)] text-white'
            }`}
            title={
              !participant.canSpeak
                ? 'Listener (speaking permission required)'
                : participant.hostMuted
                  ? 'Muted by host'
                  : participant.micMuted
                    ? 'Microphone muted'
                    : isSpeaking
                      ? 'Speaking now'
                      : 'Microphone live (quiet)'
            }
          >
            {participant.micMuted || participant.hostMuted || !participant.canSpeak ? (
              <MicOff className="w-3.5 h-3.5" />
            ) : (
              <Mic className="w-3.5 h-3.5" />
            )}
          </span>
        </div>
      </div>
    </div>
  );
}

export function LiveRoomsView({
  currentUser,
  isGuest = false,
  onRequireAuth,
  onOpenProfile,
}: LiveRoomsViewProps) {
  const [rooms, setRooms] = React.useState<PublicLiveRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = React.useState(true);
  const [activeRoom, setActiveRoom] = React.useState<LiveRoomStateSnapshot | null>(null);
  const [wsConnected, setWsConnected] = React.useState(false);
  const [reconnectingWs, setReconnectingWs] = React.useState(false);
  const [busyAction, setBusyAction] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);
  const [permissionNotice, setPermissionNotice] = React.useState('');

  // Create room modal
  const [createOpen, setCreateOpen] = React.useState(false);
  const [roomTitle, setRoomTitle] = React.useState('');
  const [roomTopic, setRoomTopic] = React.useState('');
  const [roomMode, setRoomMode] = React.useState<LiveRoomMode>('audio_video');
  const [roomVisibility, setRoomVisibility] = React.useState<LiveRoomVisibility>('public');
  const [roomSpeakingMode, setRoomSpeakingMode] = React.useState<LiveSpeakingMode>('open');

  // Join private room by invitation code
  const [inviteCodeInput, setInviteCodeInput] = React.useState('');
  const [joinPrivateMode, setJoinPrivateMode] = React.useState<LiveRoomMode>('audio_video');
  const [copiedInvite, setCopiedInvite] = React.useState<'code' | 'link' | null>(null);
  const [confirmEndRoom, setConfirmEndRoom] = React.useState(false);
  const [confirmKickUid, setConfirmKickUid] = React.useState<string | null>(null);

  // Local media controls & side drawer
  const [micMuted, setMicMuted] = React.useState(false);
  const [camEnabled, setCamEnabled] = React.useState(true);
  const [audioOnly, setAudioOnly] = React.useState(false);
  const [speakerMuted, setSpeakerMuted] = React.useState(false);
  const [showSidePanel, setShowSidePanel] = React.useState<'none' | 'chat' | 'participants'>('participants');
  const [chatInput, setChatInput] = React.useState('');
  const [chatMessages, setChatMessages] = React.useState<LiveRoomChatMessage[]>([]);

  const [localStream, setLocalStream] = React.useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = React.useState<Record<string, MediaStream>>({});
  const [peerStates, setPeerStates] = React.useState<Record<string, RTCPeerConnectionState>>({});
  const [speakingMap, setSpeakingMap] = React.useState<Record<string, { speaking: boolean; level: number }>>({});

  const wsRef = React.useRef<WebSocket | null>(null);
  const localStreamRef = React.useRef<MediaStream | null>(null);
  const peersRef = React.useRef<Map<string, PeerRuntime>>(new Map());
  const activeRoomRef = React.useRef<LiveRoomStateSnapshot | null>(null);
  const micMutedRef = React.useRef(false);
  const chatEndRef = React.useRef<HTMLDivElement | null>(null);
  const autoJoinedUrlCodeRef = React.useRef(false);

  const handleSpeakingChange = React.useCallback((uid: string, speaking: boolean, level: number) => {
    setSpeakingMap((prev) => {
      const existing = prev[uid];
      if (existing && existing.speaking === speaking && Math.abs(existing.level - level) < 0.1) {
        return prev;
      }
      return { ...prev, [uid]: { speaking, level } };
    });
  }, []);

  React.useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  React.useEffect(() => {
    activeRoomRef.current = activeRoom;
  }, [activeRoom]);

  // Auto-capture ?live=CODE from shared link into the private room input
  React.useEffect(() => {
    if (autoJoinedUrlCodeRef.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const code = normalizeCodeInput(params.get('live') || '');
    if (code.length >= 4) {
      autoJoinedUrlCodeRef.current = true;
      setInviteCodeInput(code);
    }
  }, []);

  React.useEffect(() => {
    if (showSidePanel === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages.length, showSidePanel]);

  const showToast = React.useCallback((text: string) => {
    setToastMsg(text);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === text ? null : curr));
    }, 3800);
  }, []);

  const sendWs = React.useCallback((event: string, payload: unknown = {}) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ event, payload }));
      return true;
    }
    return false;
  }, []);

  const stopLocalMedia = React.useCallback(() => {
    const s = localStreamRef.current;
    if (s) {
      for (const track of s.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    setLocalStream(null);
  }, []);

  const enforceLocalMicMuted = React.useCallback((muted: boolean) => {
    const s = localStreamRef.current;
    if (s) {
      for (const t of s.getAudioTracks()) {
        t.enabled = !muted;
      }
    }
    setMicMuted(muted);
  }, []);

  const closePeer = React.useCallback((peerUid: string) => {
    const runtime = peersRef.current.get(peerUid);
    if (runtime) {
      try {
        runtime.pc.close();
      } catch {
        // ignore
      }
      peersRef.current.delete(peerUid);
    }
    setRemoteStreams((prev) => {
      if (!prev[peerUid]) return prev;
      const next = { ...prev };
      delete next[peerUid];
      return next;
    });
    setPeerStates((prev) => {
      if (!prev[peerUid]) return prev;
      const next = { ...prev };
      delete next[peerUid];
      return next;
    });
    setSpeakingMap((prev) => {
      if (!prev[peerUid]) return prev;
      const next = { ...prev };
      delete next[peerUid];
      return next;
    });
  }, []);

  const closeAllPeers = React.useCallback(() => {
    for (const runtime of peersRef.current.values()) {
      try {
        runtime.pc.close();
      } catch {
        // ignore
      }
    }
    peersRef.current.clear();
    setRemoteStreams({});
    setPeerStates({});
    setSpeakingMap({});
  }, []);

  const fetchRoomsHttp = React.useCallback(async () => {
    setLoadingRooms(true);
    try {
      const res = await fetch(resolveApiUrl('/api/live/rooms'), { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { rooms?: PublicLiveRoomSummary[] };
        setRooms(Array.isArray(data.rooms) ? data.rooms : []);
      }
    } catch {
      // keep existing
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  const sendOfferToPeer = React.useCallback(
    async (peerUid: string, runtime: PeerRuntime, iceRestart = false) => {
      if (runtime.makingOffer || runtime.pc.signalingState === 'closed') return;
      if (!iceRestart && runtime.pc.signalingState !== 'stable') return;
      try {
        runtime.makingOffer = true;
        if (iceRestart) {
          const offer = await runtime.pc.createOffer({ iceRestart: true });
          if (runtime.pc.signalingState !== 'stable') return;
          await runtime.pc.setLocalDescription(offer);
        } else {
          await runtime.pc.setLocalDescription();
        }
        if (runtime.pc.localDescription) {
          sendWs('live:rtc_offer', { toUid: peerUid, data: runtime.pc.localDescription });
        }
      } catch (err) {
        console.warn('WebRTC offer error:', err);
      } finally {
        runtime.makingOffer = false;
      }
    },
    [sendWs]
  );

  const emitPeerRemoteStream = React.useCallback((peerUid: string, runtime: PeerRuntime) => {
    const liveTracks = runtime.remoteStream.getTracks().filter((t) => t.readyState !== 'ended');
    setRemoteStreams((prev) => ({
      ...prev,
      [peerUid]: new MediaStream(liveTracks),
    }));
  }, []);

  const getOrCreatePeer = React.useCallback(
    (peerUid: string): PeerRuntime => {
      const existing = peersRef.current.get(peerUid);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      const runtime: PeerRuntime = {
        pc,
        remoteStream: new MediaStream(),
        polite: currentUser.uid < peerUid,
        makingOffer: false,
        ignoreOffer: false,
        isSettingRemoteAnswerPending: false,
        iceRestarts: 0,
        pendingIce: [],
      };
      peersRef.current.set(peerUid, runtime);

      const currentLocal = localStreamRef.current;
      const localAudio = currentLocal?.getAudioTracks().find((t) => t.readyState === 'live') || null;
      const localVideo = currentLocal?.getVideoTracks().find((t) => t.readyState === 'live') || null;

      try {
        if (localAudio && currentLocal) {
          pc.addTrack(localAudio, currentLocal);
        } else {
          pc.addTransceiver('audio', { direction: 'recvonly' });
        }
      } catch {
        // ignore
      }
      try {
        if (localVideo && currentLocal) {
          pc.addTrack(localVideo, currentLocal);
        } else {
          pc.addTransceiver('video', { direction: 'recvonly' });
        }
      } catch {
        // ignore
      }

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendWs('live:rtc_ice', { toUid: peerUid, data: e.candidate.toJSON() });
        }
      };

      // Merge tracks into persistent per-peer MediaStream so audio is NEVER overwritten by video
      pc.ontrack = (e) => {
        const track = e.track;
        for (const existingTrack of runtime.remoteStream.getTracks()) {
          if (existingTrack.kind === track.kind && existingTrack.id !== track.id) {
            runtime.remoteStream.removeTrack(existingTrack);
          }
        }
        if (!runtime.remoteStream.getTracks().some((t) => t.id === track.id)) {
          runtime.remoteStream.addTrack(track);
        }
        track.onunmute = () => emitPeerRemoteStream(peerUid, runtime);
        track.onended = () => {
          runtime.remoteStream.removeTrack(track);
          emitPeerRemoteStream(peerUid, runtime);
        };
        emitPeerRemoteStream(peerUid, runtime);
      };

      pc.onnegotiationneeded = () => {
        if (runtime.makingOffer || runtime.pc.signalingState !== 'stable') return;
        void sendOfferToPeer(peerUid, runtime, false);
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        setPeerStates((prev) => ({ ...prev, [peerUid]: state }));
        if (state === 'connected') {
          runtime.iceRestarts = 0;
        } else if (state === 'failed' && runtime.iceRestarts < 4) {
          runtime.iceRestarts += 1;
          void sendOfferToPeer(peerUid, runtime, true);
        } else if (state === 'closed') {
          closePeer(peerUid);
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'failed' && runtime.iceRestarts < 4) {
          runtime.iceRestarts += 1;
          void sendOfferToPeer(peerUid, runtime, true);
        }
      };

      return runtime;
    },
    [currentUser.uid, sendWs, sendOfferToPeer, emitPeerRemoteStream, closePeer]
  );

  const attachOrReplaceLocalTrack = React.useCallback(
    async (newTrack: MediaStreamTrack, kind: 'audio' | 'video') => {
      const base = localStreamRef.current || new MediaStream();
      for (const existing of base.getTracks().filter((t) => t.kind === kind)) {
        existing.onended = null;
        base.removeTrack(existing);
        existing.stop();
      }
      base.addTrack(newTrack);
      localStreamRef.current = base;
      setLocalStream(new MediaStream(base.getTracks()));

      for (const [peerUid, runtime] of peersRef.current.entries()) {
        // Locate existing transceiver for this media kind so we never duplicate audio/video senders
        const transceiver = runtime.pc
          .getTransceivers()
          .find(
            (tr) =>
              tr.sender.track?.kind === kind ||
              tr.receiver.track?.kind === kind
          );
        if (transceiver) {
          const needsRenegotiation =
            transceiver.direction !== 'sendrecv' && transceiver.direction !== 'sendonly';
          if (needsRenegotiation) {
            transceiver.direction = 'sendrecv';
          }
          await transceiver.sender.replaceTrack(newTrack).catch(() => {});
          if (needsRenegotiation && runtime.pc.signalingState === 'stable') {
            void sendOfferToPeer(peerUid, runtime, false);
          }
        } else {
          runtime.pc.addTrack(newTrack, base);
          if (runtime.pc.signalingState === 'stable') {
            void sendOfferToPeer(peerUid, runtime, false);
          }
        }
      }
    },
    [sendOfferToPeer]
  );

  // Auto-recover local microphone when headset/device changes or a live mic track unexpectedly ends
  React.useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.addEventListener) return;
    let recovering = false;
    const tryRecoverMic = async () => {
      if (recovering || !activeRoomRef.current) return;
      const room = activeRoomRef.current;
      const me = room.participants.find((p) => p.uid === currentUser.uid);
      if (!me || !me.canSpeak || me.hostMuted || micMutedRef.current) return;
      const currentAudio = localStreamRef.current?.getAudioTracks() ?? [];
      if (currentAudio.some((t) => t.readyState === 'live')) return;

      recovering = true;
      try {
        const refreshed = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        const newTrack = refreshed.getAudioTracks()[0];
        if (newTrack) {
          newTrack.enabled = !micMutedRef.current;
          newTrack.onended = () => {
            void tryRecoverMic();
          };
          await attachOrReplaceLocalTrack(newTrack, 'audio');
          setPermissionNotice('');
          sendWs('live:media_state', { micMuted: micMutedRef.current });
        }
      } catch {
        setPermissionNotice('Microphone disconnected. Click Enable Mic or Allow Access to reconnect.');
      } finally {
        recovering = false;
      }
    };

    const handleDeviceChange = () => {
      void tryRecoverMic();
    };
    navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', handleDeviceChange);
    };
  }, [currentUser.uid, attachOrReplaceLocalTrack, sendWs]);

  // Persistent WebSocket with automatic exponential-backoff reconnection
  React.useEffect(() => {
    void fetchRoomsHttp();
    if (isGuest || !auth.currentUser) {
      setWsConnected(false);
      return;
    }

    let cancelled = false;
    let pingTimer: number | null = null;
    let reconnectTimer: number | null = null;
    let reconnectAttempts = 0;

    const connect = async () => {
      if (cancelled) return;
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token || cancelled) return;

        const ws = new WebSocket(getLiveWsUrl());
        wsRef.current = ws;

        ws.onopen = () => {
          reconnectAttempts = 0;
          setReconnectingWs(false);
          ws.send(JSON.stringify({ event: 'auth', payload: { token } }));
          if (pingTimer) window.clearInterval(pingTimer);
          pingTimer = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ event: 'ping', payload: {} }));
            }
          }, 15_000);
        };

        ws.onmessage = async (evt) => {
          let msg: { event?: string; payload?: unknown };
          try {
            msg = JSON.parse(String(evt.data));
          } catch {
            return;
          }

          const event = msg.event;
          const payload = (msg.payload || {}) as Record<string, unknown>;

          if (event === 'auth:ok') {
            setWsConnected(true);
            setReconnectingWs(false);
            setLoadingRooms(false);
            if (Array.isArray(payload.rooms)) {
              setRooms(payload.rooms as PublicLiveRoomSummary[]);
            }
            if (payload.activeRoom && typeof payload.activeRoom === 'object') {
              const resumed = payload.activeRoom as LiveRoomStateSnapshot;
              setActiveRoom(resumed);
              setChatMessages(resumed.recentChat || []);
              showToast('Reconnected to your live room.');
              // Re-establish peer connections cleanly (onnegotiationneeded sends a single offer)
              for (const p of resumed.participants) {
                if (p.uid !== currentUser.uid && !peersRef.current.has(p.uid)) {
                  getOrCreatePeer(p.uid);
                }
              }
            }
            return;
          }

          if (event === 'live:rooms') {
            setLoadingRooms(false);
            if (Array.isArray(payload.rooms)) {
              setRooms(payload.rooms as PublicLiveRoomSummary[]);
            }
            return;
          }

          if (event === 'live:room_state') {
            const snap = payload as unknown as LiveRoomStateSnapshot;
            setActiveRoom(snap);
            setChatMessages(snap.recentChat || []);
            setBusyAction(false);
            setConfirmEndRoom(false);

            // Sync authoritative server mute/speaking locks immediately to real microphone track
            const me = snap.participants.find((p) => p.uid === currentUser.uid);
            if (me && (me.hostMuted || !me.canSpeak)) {
              enforceLocalMicMuted(true);
            }
            return;
          }

          if (event === 'live:mod_action') {
            const type = typeof payload.type === 'string' ? payload.type : '';
            const message = typeof payload.message === 'string' ? payload.message : '';
            if (type === 'force_mute' || type === 'speak_revoked') {
              enforceLocalMicMuted(true);
            }
            if (message) {
              showToast(message);
            }
            return;
          }

          if (event === 'live:kicked') {
            const message =
              typeof payload.message === 'string'
                ? payload.message
                : 'You were removed from the room by the host.';
            setActiveRoom(null);
            setChatMessages([]);
            closeAllPeers();
            stopLocalMedia();
            setErrorMsg(message);
            return;
          }

          if (event === 'live:left') {
            const reason = typeof payload.reason === 'string' ? payload.reason : '';
            setActiveRoom(null);
            setChatMessages([]);
            closeAllPeers();
            stopLocalMedia();
            setConfirmEndRoom(false);
            setConfirmKickUid(null);
            if (reason) {
              showToast(reason);
            }
            return;
          }

          if (event === 'live:peer_joined' || event === 'live:peer_reconnected') {
            const p = payload.participant as LiveParticipant | undefined;
            if (!p || p.uid === currentUser.uid) return;
            if (event === 'live:peer_reconnected') {
              closePeer(p.uid);
            }
            // Existing peer creates RTCPeerConnection; onnegotiationneeded triggers ONE clean offer
            getOrCreatePeer(p.uid);
            return;
          }

          if (event === 'live:peer_left') {
            const leftUid = typeof payload.uid === 'string' ? payload.uid : '';
            if (leftUid) {
              closePeer(leftUid);
            }
            return;
          }

          if (event === 'live:rtc_offer') {
            const fromUid = typeof payload.fromUid === 'string' ? payload.fromUid : '';
            const offer = payload.data as RTCSessionDescriptionInit | undefined;
            if (!fromUid || !offer) return;
            try {
              const runtime = getOrCreatePeer(fromUid);
              const readyForOffer =
                !runtime.makingOffer &&
                (runtime.pc.signalingState === 'stable' || runtime.isSettingRemoteAnswerPending);
              const offerCollision = !readyForOffer;
              runtime.ignoreOffer = !runtime.polite && offerCollision;
              if (runtime.ignoreOffer) return;

              if (offerCollision && runtime.polite) {
                await runtime.pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
              }
              await runtime.pc.setRemoteDescription(new RTCSessionDescription(offer));
              // Ensure our local live audio/video tracks are bound to the answered transceivers
              const currentLocal = localStreamRef.current;
              const liveAudio = currentLocal?.getAudioTracks().find((t) => t.readyState === 'live');
              const liveVideo = currentLocal?.getVideoTracks().find((t) => t.readyState === 'live');
              for (const tr of runtime.pc.getTransceivers()) {
                if (tr.receiver.track?.kind === 'audio' && liveAudio) {
                  if (tr.sender.track !== liveAudio) {
                    await tr.sender.replaceTrack(liveAudio).catch(() => {});
                  }
                  if (tr.direction === 'recvonly' || tr.direction === 'inactive') {
                    tr.direction = 'sendrecv';
                  }
                } else if (tr.receiver.track?.kind === 'video' && liveVideo) {
                  if (tr.sender.track !== liveVideo) {
                    await tr.sender.replaceTrack(liveVideo).catch(() => {});
                  }
                  if (tr.direction === 'recvonly' || tr.direction === 'inactive') {
                    tr.direction = 'sendrecv';
                  }
                }
              }
              const queued = runtime.pendingIce;
              runtime.pendingIce = [];
              for (const cand of queued) {
                await runtime.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
              const answer = await runtime.pc.createAnswer();
              await runtime.pc.setLocalDescription(answer);
              sendWs('live:rtc_answer', { toUid: fromUid, data: runtime.pc.localDescription });
            } catch (err) {
              console.warn('Error handling RTC offer:', err);
            }
            return;
          }

          if (event === 'live:rtc_answer') {
            const fromUid = typeof payload.fromUid === 'string' ? payload.fromUid : '';
            const answer = payload.data as RTCSessionDescriptionInit | undefined;
            if (!fromUid || !answer) return;
            const runtime = peersRef.current.get(fromUid);
            if (!runtime || runtime.pc.signalingState !== 'have-local-offer') return;
            try {
              runtime.isSettingRemoteAnswerPending = true;
              await runtime.pc.setRemoteDescription(new RTCSessionDescription(answer));
              const queued = runtime.pendingIce;
              runtime.pendingIce = [];
              for (const cand of queued) {
                await runtime.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
            } catch (err) {
              console.warn('Error handling RTC answer:', err);
            } finally {
              runtime.isSettingRemoteAnswerPending = false;
            }
            return;
          }

          if (event === 'live:rtc_ice') {
            const fromUid = typeof payload.fromUid === 'string' ? payload.fromUid : '';
            const candidate = payload.data as RTCIceCandidateInit | undefined;
            if (!fromUid || !candidate) return;
            const runtime = getOrCreatePeer(fromUid);
            if (runtime.ignoreOffer) return;
            if (!runtime.pc.remoteDescription) {
              runtime.pendingIce.push(candidate);
            } else {
              await runtime.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
            }
            return;
          }

          if (event === 'live:chat') {
            const chatMsg = payload as unknown as LiveRoomChatMessage;
            setChatMessages((prev) =>
              prev.some((m) => m.id === chatMsg.id) ? prev : [...prev, chatMsg]
            );
            return;
          }

          if (event === 'live:error') {
            const m = typeof payload.message === 'string' ? payload.message : 'Live room error.';
            setErrorMsg(m);
            showToast(m);
            setBusyAction(false);
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          if (pingTimer) {
            window.clearInterval(pingTimer);
            pingTimer = null;
          }
          if (!cancelled) {
            setReconnectingWs(true);
            const delayMs = Math.min(10_000, 1000 * Math.pow(2, reconnectAttempts));
            reconnectAttempts += 1;
            reconnectTimer = window.setTimeout(() => {
              void connect();
            }, delayMs);
          }
        };
      } catch {
        setWsConnected(false);
        if (!cancelled) {
          setReconnectingWs(true);
          const delayMs = Math.min(10_000, 1000 * Math.pow(2, reconnectAttempts));
          reconnectAttempts += 1;
          reconnectTimer = window.setTimeout(() => {
            void connect();
          }, delayMs);
        }
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (pingTimer) window.clearInterval(pingTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (activeRoomRef.current) {
        sendWs('live:leave', {});
      }
      wsRef.current?.close();
      wsRef.current = null;
      closeAllPeers();
      stopLocalMedia();
    };
  }, [
    isGuest,
    currentUser.uid,
    fetchRoomsHttp,
    getOrCreatePeer,
    sendWs,
    closePeer,
    closeAllPeers,
    stopLocalMedia,
    enforceLocalMicMuted,
    showToast,
  ]);

  const formatMicError = (err: unknown): string => {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'Microphone permission was blocked. Allow microphone access in your browser (or open in a full tab) and tap Allow Mic.';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'No microphone was detected on this device. Connect a headset or mic and tap Allow Mic.';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return 'Microphone is currently busy in another app or tab. Close other apps using your mic and try again.';
    }
    return 'Could not start your microphone. Tap Allow Mic to retry.';
  };

  const bindLocalAudioLifecycle = React.useCallback((stream: MediaStream) => {
    for (const track of stream.getAudioTracks()) {
      track.onended = () => {
        setPermissionNotice('Microphone disconnected. Tap Allow Mic or Unmute to reconnect.');
        setMicMuted(true);
        sendWs('live:media_state', { micMuted: true });
      };
    }
  }, [sendWs]);

  const acquireAudioStreamWithFallback = async (): Promise<MediaStream> => {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      // Fallback to unconstrained { audio: true } for mobile/virtual microphones that reject constraints
      if (name !== 'NotAllowedError' && name !== 'PermissionDeniedError') {
        return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }
      throw err;
    }
  };

  const requestUserMediaForRoom = async (wantVideo: boolean): Promise<{
    micMuted: boolean;
    camEnabled: boolean;
    audioOnly: boolean;
  }> => {
    setPermissionNotice('');
    getSharedAudioContext();
    if (!navigator.mediaDevices?.getUserMedia) {
      setPermissionNotice('Browser camera/microphone API is unavailable here (requires HTTPS). Joining in listen-only mode.');
      return { micMuted: true, camEnabled: false, audioOnly: true };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: wantVideo ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 720 } } : false,
      });
      if (stream.getAudioTracks().length === 0) {
        throw new DOMException('No audio track returned', 'NotFoundError');
      }
      stopLocalMedia();
      bindLocalAudioLifecycle(stream);
      localStreamRef.current = stream;
      setLocalStream(new MediaStream(stream.getTracks()));
      return {
        micMuted: false,
        camEnabled: wantVideo && stream.getVideoTracks().length > 0,
        audioOnly: !wantVideo,
      };
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      try {
        const audioStream = await acquireAudioStreamWithFallback();
        if (audioStream.getAudioTracks().length === 0) {
          throw new DOMException('No audio track returned', 'NotFoundError');
        }
        stopLocalMedia();
        bindLocalAudioLifecycle(audioStream);
        localStreamRef.current = audioStream;
        setLocalStream(new MediaStream(audioStream.getTracks()));
        if (wantVideo) {
          setPermissionNotice(
            name === 'NotAllowedError' || name === 'PermissionDeniedError'
              ? 'Camera permission denied — joined with microphone audio only.'
              : 'Camera unavailable — joined with microphone audio only.'
          );
        }
        return { micMuted: false, camEnabled: false, audioOnly: true };
      } catch (audioErr) {
        setPermissionNotice(formatMicError(audioErr));
        return { micMuted: true, camEnabled: false, audioOnly: true };
      }
    }
  };

  const handleRetryPermissions = async () => {
    if (!activeRoom) return;
    const wantVideo = activeRoom.mode === 'audio_video' && !audioOnly;
    const mediaState = await requestUserMediaForRoom(wantVideo);
    const me = activeRoom.participants.find((p) => p.uid === currentUser.uid);
    const allowedMic = me ? me.canSpeak && !me.hostMuted : true;
    const nextMuted = allowedMic ? mediaState.micMuted : true;
    enforceLocalMicMuted(nextMuted);
    setCamEnabled(mediaState.camEnabled);
    setAudioOnly(mediaState.audioOnly);

    const stream = localStreamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        await attachOrReplaceLocalTrack(track, track.kind === 'video' ? 'video' : 'audio');
      }
    }
    sendWs('live:media_state', {
      micMuted: nextMuted,
      camEnabled: mediaState.camEnabled,
      audioOnly: mediaState.audioOnly,
    });
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      onRequireAuth?.('start a Live Room');
      return;
    }
    if (!wsConnected) {
      setErrorMsg('Connecting to real-time Live server... please try again in a second.');
      return;
    }
    setErrorMsg('');
    setBusyAction(true);
    const wantVideo = roomMode === 'audio_video';
    const mediaState = await requestUserMediaForRoom(wantVideo);
    setMicMuted(mediaState.micMuted);
    setCamEnabled(mediaState.camEnabled);
    setAudioOnly(mediaState.audioOnly);

    sendWs('live:create', {
      title: roomTitle.trim() || `${currentUser.displayName}'s Live Room`,
      topic: roomTopic.trim() || 'Open Conversation',
      mode: roomMode,
      visibility: roomVisibility,
      speakingMode: roomSpeakingMode,
      ...mediaState,
    });
    setCreateOpen(false);
    setRoomTitle('');
    setRoomTopic('');
  };

  const handleJoinPublicRoom = async (room: PublicLiveRoomSummary) => {
    if (isGuest) {
      onRequireAuth?.('join a Live Room');
      return;
    }
    if (!wsConnected) {
      setErrorMsg('Connecting to real-time Live server... please try again in a second.');
      return;
    }
    setErrorMsg('');
    setBusyAction(true);
    const wantVideo = room.mode === 'audio_video';
    const mediaState = await requestUserMediaForRoom(wantVideo);
    const willBeListener = room.speakingMode === 'moderated';
    const initialMicMuted = willBeListener ? true : mediaState.micMuted;
    if (willBeListener) {
      enforceLocalMicMuted(true);
    } else {
      setMicMuted(initialMicMuted);
    }
    setCamEnabled(mediaState.camEnabled);
    setAudioOnly(mediaState.audioOnly);

    sendWs('live:join', {
      roomId: room.id,
      micMuted: initialMicMuted,
      camEnabled: mediaState.camEnabled,
      audioOnly: mediaState.audioOnly,
    });
  };

  const handleJoinPrivateByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      onRequireAuth?.('join a private Live Room');
      return;
    }
    const code = normalizeCodeInput(inviteCodeInput);
    if (code.length < 4) {
      setErrorMsg('Please enter a valid private room invitation code.');
      return;
    }
    if (!wsConnected) {
      setErrorMsg('Connecting to real-time Live server... please try again in a second.');
      return;
    }
    setErrorMsg('');
    setBusyAction(true);
    const wantVideo = joinPrivateMode === 'audio_video';
    const mediaState = await requestUserMediaForRoom(wantVideo);
    setMicMuted(mediaState.micMuted);
    setCamEnabled(mediaState.camEnabled);
    setAudioOnly(mediaState.audioOnly);

    sendWs('live:join_code', {
      inviteCode: code,
      ...mediaState,
    });
  };

  const handleLeaveRoom = () => {
    sendWs('live:leave', {});
    setActiveRoom(null);
    setChatMessages([]);
    closeAllPeers();
    stopLocalMedia();
    setConfirmEndRoom(false);
    setConfirmKickUid(null);
  };

  const myParticipant = React.useMemo(
    () => activeRoom?.participants.find((p) => p.uid === currentUser.uid) || null,
    [activeRoom, currentUser.uid]
  );

  const isHost = myParticipant?.role === 'host';
  const isMod = isHost || myParticipant?.role === 'moderator';
  const canUnmuteSelf = Boolean(myParticipant?.canSpeak && !myParticipant?.hostMuted);

  const handleToggleMic = async () => {
    if (!canUnmuteSelf) {
      showToast(
        myParticipant?.canSpeak
          ? 'Your microphone is muted by the host or a moderator.'
          : 'You are in listener mode. Raise your hand to ask the host to speak.'
      );
      return;
    }
    const nextMuted = !micMuted;
    getSharedAudioContext();
    const stream = localStreamRef.current;
    if (stream) {
      const liveAudioTracks = stream.getAudioTracks().filter((t) => t.readyState === 'live');
      if (liveAudioTracks.length > 0) {
        liveAudioTracks.forEach((t) => {
          t.enabled = !nextMuted;
        });
        // Guarantee every peer connection actually carries our live audio track when unmuting
        if (!nextMuted) {
          const primaryAudio = liveAudioTracks[0];
          for (const [peerUid, runtime] of peersRef.current.entries()) {
            const tr = runtime.pc
              .getTransceivers()
              .find((t) => t.sender.track?.kind === 'audio' || t.receiver.track?.kind === 'audio');
            if (tr) {
              const needsSend = tr.direction !== 'sendrecv' && tr.direction !== 'sendonly';
              if (tr.sender.track !== primaryAudio) {
                await tr.sender.replaceTrack(primaryAudio).catch(() => {});
              }
              if (needsSend) {
                tr.direction = 'sendrecv';
                if (runtime.pc.signalingState === 'stable') {
                  void sendOfferToPeer(peerUid, runtime, false);
                }
              }
            } else {
              runtime.pc.addTrack(primaryAudio, stream);
              if (runtime.pc.signalingState === 'stable') {
                void sendOfferToPeer(peerUid, runtime, false);
              }
            }
          }
        }
        setMicMuted(nextMuted);
        sendWs('live:media_state', { micMuted: nextMuted });
        return;
      }
    }
    if (!nextMuted && typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function') {
      try {
        const audioOnlyStream = await acquireAudioStreamWithFallback();
        const newTrack = audioOnlyStream.getAudioTracks()[0];
        if (newTrack) {
          newTrack.enabled = true;
          newTrack.onended = () => {
            setPermissionNotice('Microphone disconnected. Tap Allow Mic or Unmute to reconnect.');
            setMicMuted(true);
            sendWs('live:media_state', { micMuted: true });
          };
          await attachOrReplaceLocalTrack(newTrack, 'audio');
          setMicMuted(false);
          setPermissionNotice('');
          sendWs('live:media_state', { micMuted: false });
          return;
        }
        setPermissionNotice('No microphone track was returned by your browser.');
      } catch (err) {
        setPermissionNotice(formatMicError(err));
      }
    } else if (!nextMuted) {
      setPermissionNotice('Browser microphone API is unavailable here (requires HTTPS).');
    }
  };

  const handleToggleCam = async () => {
    if (activeRoom?.mode === 'audio_only') {
      showToast('This is an audio-only room.');
      return;
    }
    if (audioOnly) {
      await handleToggleAudioOnly();
      return;
    }
    const nextCam = !camEnabled;
    const stream = localStreamRef.current;
    if (stream) {
      const videoTracks = stream.getVideoTracks();
      if (videoTracks.length > 0) {
        videoTracks.forEach((t) => {
          t.enabled = nextCam;
        });
        setCamEnabled(nextCam);
        sendWs('live:media_state', { camEnabled: nextCam });
        return;
      }
    }
    if (nextCam && navigator.mediaDevices?.getUserMedia) {
      try {
        const vidStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 720 } },
        });
        const newTrack = vidStream.getVideoTracks()[0];
        if (newTrack) {
          await attachOrReplaceLocalTrack(newTrack, 'video');
          setCamEnabled(true);
          setPermissionNotice('');
          sendWs('live:media_state', { camEnabled: true, audioOnly: false });
        }
      } catch {
        setPermissionNotice('Camera permission denied or camera unavailable.');
      }
    }
  };

  const handleToggleAudioOnly = async () => {
    if (activeRoom?.mode === 'audio_only') return;
    const nextAudioOnly = !audioOnly;
    setAudioOnly(nextAudioOnly);
    const stream = localStreamRef.current;
    if (nextAudioOnly) {
      if (stream) {
        stream.getVideoTracks().forEach((t) => {
          t.enabled = false;
        });
      }
      setCamEnabled(false);
      sendWs('live:media_state', { audioOnly: true, camEnabled: false });
    } else if (stream && stream.getVideoTracks().length > 0) {
      stream.getVideoTracks().forEach((t) => {
        t.enabled = true;
      });
      setCamEnabled(true);
      sendWs('live:media_state', { audioOnly: false, camEnabled: true });
    } else if (navigator.mediaDevices?.getUserMedia) {
      try {
        const vidStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 720 } },
        });
        const newTrack = vidStream.getVideoTracks()[0];
        if (newTrack) {
          await attachOrReplaceLocalTrack(newTrack, 'video');
          setCamEnabled(true);
          sendWs('live:media_state', { audioOnly: false, camEnabled: true });
        }
      } catch {
        setAudioOnly(true);
        setPermissionNotice('Camera permission is required to switch back to video.');
      }
    }
  };

  const handleCopyInvite = async (kind: 'code' | 'link') => {
    if (!activeRoom?.inviteCode) return;
    const text =
      kind === 'code'
        ? activeRoom.inviteCode
        : getOrbitShareUrl(`/?live=${encodeURIComponent(activeRoom.inviteCode)}`);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedInvite(kind);
      showToast(kind === 'code' ? 'Room code copied!' : 'Private room invite link copied!');
      window.setTimeout(() => setCopiedInvite(null), 2000);
    } catch {
      showToast('Copy failed — please select and copy the code manually.');
    }
  };

  const handleSendRoomChat = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatInput.trim();
    if (!clean) return;
    sendWs('live:chat', { text: clean });
    setChatInput('');
  };

  // IN-ROOM EXPERIENCE
  if (activeRoom) {
    const raisedHandsCount = activeRoom.participants.filter((p) => p.handRaised).length;
    const sortedParticipants = [...activeRoom.participants].sort((a, b) => {
      const roleOrder = { host: 0, moderator: 1, participant: 2 };
      if (roleOrder[a.role] !== roleOrder[b.role]) return roleOrder[a.role] - roleOrder[b.role];
      if (a.handRaised !== b.handRaised) return a.handRaised ? -1 : 1;
      if (a.canSpeak !== b.canSpeak) return a.canSpeak ? -1 : 1;
      return a.joinedAt - b.joinedAt;
    });

    return (
      <div className="orbit-fade-up flex flex-col bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl overflow-hidden shadow-[0_24px_60px_-20px_rgba(0,0,0,0.65)] min-h-[74vh]">
        {/* Toast feedback */}
        {toastMsg && (
          <div
            role="status"
            className="fixed bottom-24 lg:bottom-6 right-4 sm:right-6 z-50 px-4 py-2.5 rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--bg-card)] text-xs font-semibold text-[var(--text-primary)] shadow-2xl max-w-sm"
          >
            {toastMsg}
          </div>
        )}

        {/* Top Live Room Header */}
        <div className="px-3.5 sm:px-5 py-3.5 border-b border-[var(--border-color)] flex flex-wrap items-center justify-between gap-3 bg-[var(--bg-secondary)]/60">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={handleLeaveRoom}
              aria-label="Leave live room"
              className="w-9 h-9 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-color)] hover:bg-[var(--hover-background)] text-[var(--text-primary)] flex items-center justify-center shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
                  {activeRoom.title}
                </h1>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 shrink-0 ${
                    activeRoom.visibility === 'private'
                      ? 'bg-amber-500/20 text-amber-400 border border-amber-500/35'
                      : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  }`}
                >
                  {activeRoom.visibility === 'private' ? (
                    <>
                      <Lock className="w-2.5 h-2.5" />
                      Private
                    </>
                  ) : (
                    <>
                      <Globe className="w-2.5 h-2.5" />
                      Public
                    </>
                  )}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums mt-0.5">
                {reconnectingWs ? (
                  <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                    <WifiOff className="w-3 h-3" />
                    Reconnecting...
                  </span>
                ) : (
                  <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
                )}
                <span>{activeRoom.participants.length} online</span>
                <span aria-hidden="true">·</span>
                <span>{activeRoom.speakingMode === 'moderated' ? 'Moderated Stage' : 'Open Speaking'}</span>
                {activeRoom.topic && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[200px] sm:max-w-[300px]">{activeRoom.topic}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Private Invite Code Bar (strictly visible to host & moderators) */}
            {isMod && activeRoom.visibility === 'private' && activeRoom.inviteCode && (
              <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--bg-primary)] border border-amber-500/35">
                <KeyRound className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="font-mono text-xs font-bold tracking-wider text-[var(--text-primary)]">
                  {activeRoom.inviteCode}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyInvite('code')}
                  title="Copy invite code"
                  className="p-1 rounded-lg hover:bg-[var(--hover-background)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {copiedInvite === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyInvite('link')}
                  title="Copy shareable room link"
                  className="p-1 rounded-lg hover:bg-[var(--hover-background)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {copiedInvite === 'link' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => sendWs('live:mod_regen_code', {})}
                  title="Generate new invitation code"
                  className="p-1 rounded-lg hover:bg-[var(--hover-background)] text-[var(--text-secondary)] hover:text-amber-400"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSpeakerMuted((v) => !v)}
              aria-label={speakerMuted ? 'Unmute room audio' : 'Mute room audio'}
              title={speakerMuted ? 'Unmute room audio' : 'Mute room audio'}
              className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors ${
                speakerMuted
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-tint)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-primary)] hover:bg-[var(--hover-background)]'
              }`}
            >
              {speakerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setShowSidePanel((p) => (p === 'chat' ? 'none' : 'chat'))}
              aria-label="Room chat"
              className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors ${
                showSidePanel === 'chat'
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-tint)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-primary)] hover:bg-[var(--hover-background)]'
              }`}
            >
              <MessageCircle className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowSidePanel((p) => (p === 'participants' ? 'none' : 'participants'))}
              aria-label="Participants and moderation"
              className={`relative h-9 px-2.5 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-bold tabular-nums transition-colors ${
                showSidePanel === 'participants'
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-tint)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-primary)] hover:bg-[var(--hover-background)]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>{activeRoom.participants.length}</span>
              {isMod && raisedHandsCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-black text-[9px] font-extrabold flex items-center justify-center">
                  {raisedHandsCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Private Code Strip */}
        {isMod && activeRoom.visibility === 'private' && activeRoom.inviteCode && (
          <div className="sm:hidden px-3.5 py-2 border-b border-[var(--border-color)] bg-amber-500/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <KeyRound className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-[11px] text-[var(--text-secondary)]">Code:</span>
              <span className="font-mono text-xs font-bold tracking-wider text-[var(--text-primary)]">
                {activeRoom.inviteCode}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void handleCopyInvite('code')}
                className="px-2 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)] text-[11px] font-semibold text-[var(--text-primary)]"
              >
                {copiedInvite === 'code' ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => sendWs('live:mod_regen_code', {})}
                aria-label="Regenerate code"
                className="p-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-secondary)]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Permission / Muted notices */}
        {permissionNotice && (
          <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-2xl bg-[var(--accent-tint)] border border-[var(--accent-border)] text-xs text-[var(--text-primary)] flex flex-wrap items-center justify-between gap-2">
            <span>{permissionNotice}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleRetryPermissions()}
                className="px-2.5 py-1 rounded-lg bg-[var(--accent-primary)] text-white text-[11px] font-semibold"
              >
                Retry Mic/Cam
              </button>
              <button
                type="button"
                onClick={() => setPermissionNotice('')}
                aria-label="Dismiss notice"
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {!canUnmuteSelf && (
          <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-[var(--text-primary)] flex flex-wrap items-center justify-between gap-2">
            <span>
              {myParticipant?.canSpeak
                ? 'Your microphone is currently muted by the host or a moderator.'
                : 'You joined as a listener. Raise your hand to ask the host for speaking permission.'}
            </span>
            {!myParticipant?.canSpeak && (
              <button
                type="button"
                onClick={() => sendWs('live:hand_raise', { raised: !myParticipant?.handRaised })}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 ${
                  myParticipant?.handRaised
                    ? 'bg-amber-400 text-black'
                    : 'bg-[var(--bg-secondary)] border border-amber-400/40 text-amber-400'
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
                {myParticipant?.handRaised ? 'Lower Hand' : 'Raise Hand'}
              </button>
            )}
          </div>
        )}

        {/* Main Video/Audio Grid + Moderation/Chat Side Drawer */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4">
          <div className={showSidePanel !== 'none' ? 'lg:col-span-7 xl:col-span-8' : 'lg:col-span-12'}>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {sortedParticipants.map((p) => {
                const isSelf = p.uid === currentUser.uid;
                const stream = isSelf ? localStream : remoteStreams[p.uid] || null;
                return (
                  <StreamMediaTile
                    key={p.uid}
                    participant={p}
                    isSelf={isSelf}
                    stream={stream}
                    speakerMuted={speakerMuted}
                    peerConnectionState={peerStates[p.uid]}
                    onSpeakingChange={handleSpeakingChange}
                    onOpenProfile={onOpenProfile}
                  />
                );
              })}
            </div>
          </div>

          {showSidePanel !== 'none' && (
            <div className="lg:col-span-5 xl:col-span-4 bg-[var(--bg-primary)]/70 border border-[var(--border-color)] rounded-2xl flex flex-col max-h-[460px] lg:max-h-[620px] overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--border-color)] flex items-center justify-between gap-2 bg-[var(--bg-secondary)]/50">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowSidePanel('participants')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      showSidePanel === 'participants'
                        ? 'bg-[var(--bg-card)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    People ({activeRoom.participants.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSidePanel('chat')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      showSidePanel === 'chat'
                        ? 'bg-[var(--bg-card)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Chat
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSidePanel('none')}
                  aria-label="Close panel"
                  className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {showSidePanel === 'participants' ? (
                <div className="flex flex-col flex-1 min-h-0">
                  {/* Host / Moderator Room Controls Bar */}
                  {isMod && (
                    <div className="p-3 border-b border-[var(--border-color)] bg-[var(--bg-secondary)]/30 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] inline-flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                          Host Controls
                        </span>
                        <button
                          type="button"
                          onClick={() => sendWs('live:mod_mute_all', {})}
                          className="px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-[var(--hover-background)] text-[11px] font-semibold text-[var(--text-primary)] inline-flex items-center gap-1"
                        >
                          <MicOff className="w-3 h-3 text-red-400" />
                          Mute All
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => sendWs('live:mod_mode', { speakingMode: 'open' })}
                          className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                            activeRoom.speakingMode === 'open'
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-tint)] text-[var(--text-primary)]'
                              : 'border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                          }`}
                        >
                          Open Speaking
                        </button>
                        <button
                          type="button"
                          onClick={() => sendWs('live:mod_mode', { speakingMode: 'moderated' })}
                          className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                            activeRoom.speakingMode === 'moderated'
                              ? 'border-amber-400/50 bg-amber-500/15 text-amber-400'
                              : 'border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                          }`}
                        >
                          Moderated Stage
                        </button>
                      </div>
                      {isHost && (
                        <div className="pt-1">
                          {confirmEndRoom ? (
                            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-red-500/15 border border-red-500/35">
                              <span className="text-[11px] text-red-300 font-medium">End room for everyone?</span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmEndRoom(false)}
                                  className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                >
                                  No
                                </button>
                                <button
                                  type="button"
                                  onClick={() => sendWs('live:mod_end', {})}
                                  className="px-2 py-0.5 rounded bg-red-500 text-white text-[11px] font-bold"
                                >
                                  End
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmEndRoom(true)}
                              className="w-full py-1.5 rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-[11px] font-semibold text-red-400 transition-colors"
                            >
                              End Room for Everyone
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="p-3 space-y-2 overflow-y-auto flex-1">
                    {sortedParticipants.map((p) => {
                      const isSelf = p.uid === currentUser.uid;
                      const canModerateTarget =
                        isMod &&
                        !isSelf &&
                        p.role !== 'host' &&
                        (isHost || p.role !== 'moderator');

                      return (
                        <div
                          key={p.uid}
                          className="p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-color)] space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenProfile?.(p.uid)}
                              className="flex items-center gap-2.5 min-w-0 text-left"
                            >
                              <OrbitAvatar src={p.avatarUrl} name={p.displayName} size="sm" orbitRing={false} />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                  {isSelf ? `${p.displayName} (You)` : p.displayName}
                                </p>
                                <p className="text-[11px] text-[var(--text-secondary)] truncate flex items-center gap-1">
                                  <span>@{p.username}</span>
                                  <span>·</span>
                                  <span
                                    className={
                                      p.role === 'host'
                                        ? 'text-amber-400 font-semibold'
                                        : p.role === 'moderator'
                                          ? 'text-sky-400 font-semibold'
                                          : ''
                                    }
                                  >
                                    {p.role === 'host'
                                      ? 'Host'
                                      : p.role === 'moderator'
                                        ? 'Mod'
                                        : p.canSpeak
                                          ? 'Speaker'
                                          : 'Listener'}
                                  </span>
                                </p>
                              </div>
                            </button>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {p.handRaised && (
                                <span
                                  title="Raised hand"
                                  className="px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-400 text-[10px] font-bold inline-flex items-center gap-0.5"
                                >
                                  <Hand className="w-3 h-3" />
                                </span>
                              )}
                              {speakingMap[p.uid]?.speaking && !p.micMuted && !p.hostMuted && p.canSpeak && (
                                <SpeakingBars level={speakingMap[p.uid].level} />
                              )}
                              {p.micMuted || p.hostMuted || !p.canSpeak ? (
                                <MicOff className="w-3.5 h-3.5 text-red-400/80" />
                              ) : (
                                <Mic
                                  className={`w-3.5 h-3.5 ${
                                    speakingMap[p.uid]?.speaking ? 'text-emerald-400' : 'text-[var(--text-secondary)]'
                                  }`}
                                />
                              )}
                            </div>
                          </div>

                          {/* Moderation Action Buttons */}
                          {canModerateTarget && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[var(--border-color)]">
                              <button
                                type="button"
                                onClick={() =>
                                  sendWs('live:mod_speak', {
                                    targetUid: p.uid,
                                    canSpeak: !p.canSpeak,
                                  })
                                }
                                className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition-colors ${
                                  p.canSpeak
                                    ? 'border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                    : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                                }`}
                              >
                                {p.canSpeak ? 'Move to Listener' : 'Allow to Speak'}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  sendWs('live:mod_mute', {
                                    targetUid: p.uid,
                                    muted: !(p.hostMuted || p.micMuted),
                                  })
                                }
                                className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition-colors inline-flex items-center gap-1 ${
                                  p.hostMuted
                                    ? 'border-sky-500/40 bg-sky-500/15 text-sky-400'
                                    : 'border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)]'
                                }`}
                              >
                                {p.hostMuted ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
                                {p.hostMuted ? 'Enable Mic' : 'Mute Mic'}
                              </button>

                              {isHost && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    sendWs('live:mod_role', {
                                      targetUid: p.uid,
                                      role: p.role === 'moderator' ? 'participant' : 'moderator',
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg text-[10px] font-semibold border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sky-400 hover:bg-sky-500/15 transition-colors inline-flex items-center gap-1"
                                >
                                  <Shield className="w-3 h-3" />
                                  {p.role === 'moderator' ? 'Remove Mod' : 'Make Mod'}
                                </button>
                              )}

                              {confirmKickUid === p.uid ? (
                                <div className="flex items-center gap-1 ml-auto">
                                  <button
                                    type="button"
                                    onClick={() => setConfirmKickUid(null)}
                                    className="px-1.5 py-1 text-[10px] text-[var(--text-secondary)]"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sendWs('live:mod_kick', { targetUid: p.uid });
                                      setConfirmKickUid(null);
                                    }}
                                    className="px-2 py-1 rounded-lg bg-red-500 text-white text-[10px] font-bold"
                                  >
                                    Confirm Kick
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmKickUid(p.uid)}
                                  title="Remove participant from room"
                                  className="ml-auto px-2 py-1 rounded-lg text-[10px] font-semibold border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 inline-flex items-center gap-1"
                                >
                                  <UserMinus className="w-3 h-3" />
                                  Remove
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <>
                  <div className="p-3 space-y-2 overflow-y-auto flex-1">
                    {chatMessages.length === 0 ? (
                      <p className="text-xs text-[var(--text-secondary)] text-center py-6">
                        No messages yet. Say hello to the room!
                      </p>
                    ) : (
                      chatMessages.map((m) =>
                        m.kind === 'system' ? (
                          <div
                            key={m.id}
                            className="text-[11px] text-[var(--text-secondary)] text-center italic py-1"
                          >
                            {m.text}
                          </div>
                        ) : (
                          <div key={m.id} className="text-xs leading-relaxed">
                            <span className="font-semibold text-[var(--accent-primary)]">{m.senderName}: </span>
                            <span className="text-[var(--text-primary)] break-words">{m.text}</span>
                          </div>
                        )
                      )
                    )}
                    <div ref={chatEndRef} />
                  </div>
                  <form onSubmit={handleSendRoomChat} className="p-2.5 border-t border-[var(--border-color)] flex gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Send message to room..."
                      maxLength={400}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-color)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Send message"
                      className="w-9 h-9 rounded-xl orbit-gradient-btn text-white flex items-center justify-center shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </>
              )}
            </div>
          )}
        </div>

        {/* Bottom Call Control Bar */}
        <div className="px-4 py-3.5 border-t border-[var(--border-color)] bg-[var(--bg-secondary)]/60 flex items-center justify-center gap-2.5 sm:gap-4 flex-wrap">
          <div className="relative">
            <button
              type="button"
              onClick={() => void handleToggleMic()}
              aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
              title={
                !canUnmuteSelf
                  ? 'Speaking locked by host'
                  : micMuted
                    ? 'Unmute microphone'
                    : speakingMap[currentUser.uid]?.speaking
                      ? 'Microphone live — picking up your voice'
                      : 'Mute microphone'
              }
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-all border ${
                !canUnmuteSelf
                  ? 'bg-red-500/20 border-red-500/40 text-red-400 cursor-not-allowed'
                  : micMuted
                    ? 'bg-[var(--bg-primary)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    : speakingMap[currentUser.uid]?.speaking
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300 shadow-[0_0_18px_rgba(52,211,153,0.55)]'
                      : 'bg-[var(--accent-tint)] border-[var(--accent-primary)] text-[var(--accent-primary)]'
              }`}
            >
              {micMuted || !canUnmuteSelf ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
            {canUnmuteSelf && !micMuted && !(localStream?.getAudioTracks().some((t) => t.readyState === 'live')) && (
              <span
                title="No active microphone input"
                className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-amber-400 border-2 border-[var(--bg-secondary)]"
              />
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleToggleCam()}
            disabled={activeRoom.mode === 'audio_only'}
            aria-label={camEnabled && !audioOnly ? 'Turn camera off' : 'Turn camera on'}
            title={
              activeRoom.mode === 'audio_only'
                ? 'Audio-only room'
                : camEnabled && !audioOnly
                  ? 'Turn camera off'
                  : 'Turn camera on'
            }
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors border disabled:opacity-40 ${
              !camEnabled || audioOnly
                ? 'bg-[var(--bg-primary)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                : 'bg-[var(--accent-tint)] border-[var(--accent-primary)] text-[var(--accent-primary)]'
            }`}
          >
            {camEnabled && !audioOnly ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          </button>

          {!myParticipant?.canSpeak && (
            <button
              type="button"
              onClick={() => sendWs('live:hand_raise', { raised: !myParticipant?.handRaised })}
              aria-label={myParticipant?.handRaised ? 'Lower hand' : 'Raise hand to speak'}
              title={myParticipant?.handRaised ? 'Lower hand' : 'Raise hand to speak'}
              className={`h-12 px-4 rounded-full flex items-center justify-center gap-1.5 text-xs font-bold border transition-colors ${
                myParticipant?.handRaised
                  ? 'bg-amber-400 border-amber-300 text-black'
                  : 'bg-[var(--bg-primary)] border-amber-500/40 text-amber-400 hover:bg-amber-500/15'
              }`}
            >
              <Hand className="w-4 h-4" />
              <span className="hidden sm:inline">{myParticipant?.handRaised ? 'Hand Raised' : 'Raise Hand'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleLeaveRoom}
            aria-label="Leave live room"
            title="Leave room"
            className="w-14 h-12 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center transition-transform active:scale-95"
          >
            <PhoneOff className="w-5 h-5" />
          </button>

          {activeRoom.mode === 'audio_video' && (
            <button
              type="button"
              onClick={() => void handleToggleAudioOnly()}
              aria-label={audioOnly ? 'Switch to video mode' : 'Switch to audio-only mode'}
              title={audioOnly ? 'Audio-only active (tap for video)' : 'Switch to audio-only mode'}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors border ${
                audioOnly
                  ? 'bg-[var(--accent-tint)] border-[var(--accent-primary)] text-[var(--accent-primary)]'
                  : 'bg-[var(--bg-primary)] border-[var(--border-color)] text-[var(--text-primary)] hover:bg-[var(--hover-background)]'
              }`}
            >
              <Headphones className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // LIVE ROOMS LOBBY VIEW
  return (
    <div className="orbit-fade-up space-y-5">
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 px-4 py-2.5 rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--bg-card)] text-xs font-semibold text-[var(--text-primary)] shadow-2xl"
        >
          {toastMsg}
        </div>
      )}

      {/* Header Card */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-5 sm:p-6 shadow-[0_16px_40px_-18px_rgba(0,0,0,0.6)] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-primary)] mb-1">
              <Radio className="w-4 h-4" />
              Real-Time Audio &amp; Video
              {reconnectingWs && (
                <span className="text-amber-400 font-medium inline-flex items-center gap-1 ml-1">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Reconnecting...
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
              Live Rooms
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Join public conversations or create a private room with an invite code and full host moderation.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchRoomsHttp()}
              aria-label="Refresh live rooms"
              className="w-10 h-10 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loadingRooms ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              disabled={busyAction}
              onClick={() => {
                if (isGuest) {
                  onRequireAuth?.('create a Live Room');
                  return;
                }
                setCreateOpen(true);
              }}
              className="min-h-[42px] px-4 py-2 rounded-2xl orbit-gradient-btn text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-transform active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              Create Room
            </button>
          </div>
        </div>

        {/* Join Private Room by Invite Code */}
        <form
          onSubmit={(e) => void handleJoinPrivateByCode(e)}
          className="pt-4 border-t border-[var(--border-color)] flex flex-col sm:flex-row sm:items-center gap-2.5"
        >
          <div className="relative flex-1 min-w-0">
            <KeyRound className="w-4 h-4 text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={inviteCodeInput}
              onChange={(e) => setInviteCodeInput(normalizeCodeInput(e.target.value))}
              placeholder="Enter private room invite code (e.g. K7M4P9XR)"
              maxLength={12}
              aria-label="Private room invitation code"
              className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-[var(--bg-primary)] border border-[var(--border-color)] text-xs sm:text-sm font-mono uppercase tracking-wider text-[var(--text-primary)] placeholder:normal-case placeholder:tracking-normal placeholder:font-sans placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <select
              value={joinPrivateMode}
              onChange={(e) => setJoinPrivateMode(e.target.value === 'audio_only' ? 'audio_only' : 'audio_video')}
              aria-label="Join media format"
              className="px-3 py-2.5 rounded-2xl bg-[var(--bg-primary)] border border-[var(--border-color)] text-xs font-medium text-[var(--text-primary)] focus:outline-none"
            >
              <option value="audio_video">Video &amp; Mic</option>
              <option value="audio_only">Audio Only</option>
            </select>
            <button
              type="submit"
              disabled={busyAction || normalizeCodeInput(inviteCodeInput).length < 4}
              className="min-h-[42px] px-4 py-2 rounded-2xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              Join Private
            </button>
          </div>
        </form>

        {errorMsg && (
          <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg('')} aria-label="Dismiss error" className="text-red-300">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Public Rooms Discovery Grid */}
      {loadingRooms && rooms.length === 0 ? (
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl py-14 flex items-center justify-center gap-2.5 text-sm text-[var(--text-secondary)]">
          <Loader2 className="w-4 h-4 text-[var(--accent-primary)] animate-spin" />
          <span>Checking public live rooms...</span>
        </div>
      ) : rooms.length === 0 ? (
        <EmptyState
          title="No public live rooms active right now"
          description="Create a public room for everyone to discover, or start a private invite-only room and share the code with friends."
          action={
            <button
              type="button"
              onClick={() => {
                if (isGuest) {
                  onRequireAuth?.('start a Live Room');
                  return;
                }
                setCreateOpen(true);
              }}
              className="px-5 py-2.5 rounded-2xl orbit-gradient-btn text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <Radio className="w-4 h-4" />
              Start a Live Room
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {rooms.map((room) => (
            <div
              key={room.id}
              className="bg-[var(--bg-card)] border border-[var(--border-color)] hover:border-[var(--accent-primary)]/50 rounded-3xl p-5 flex flex-col justify-between gap-4 transition-colors"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--accent-primary)] font-medium mb-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
                  <span className="tabular-nums">{room.participantCount} online</span>
                  <span aria-hidden="true">·</span>
                  <span>{room.mode === 'audio_only' ? 'Audio' : 'Video & Audio'}</span>
                  {room.speakingMode === 'moderated' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-400 font-semibold">Moderated</span>
                    </>
                  )}
                </div>
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)] truncate">
                  {room.title}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 line-clamp-2">{room.topic}</p>

                <div className="mt-4 flex items-center gap-2.5">
                  <div className="flex -space-x-2">
                    {room.participants.slice(0, 4).map((p) => (
                      <OrbitAvatar
                        key={p.uid}
                        src={p.avatarUrl}
                        name={p.displayName}
                        size="sm"
                        orbitRing={false}
                      />
                    ))}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] truncate">
                    Host: <span className="text-[var(--text-primary)] font-medium">{room.hostName}</span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleJoinPublicRoom(room)}
                className="w-full min-h-[42px] px-4 py-2 rounded-2xl orbit-gradient-btn text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {busyAction ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radio className="w-4 h-4" />}
                Join Live Room
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Create Live Room Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl max-w-md w-full p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Create Live Room</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-background)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateRoom(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">Room name</label>
                <input
                  type="text"
                  maxLength={64}
                  value={roomTitle}
                  onChange={(e) => setRoomTitle(e.target.value)}
                  placeholder="e.g. Late Night Tech Chat"
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">Topic (optional)</label>
                <input
                  type="text"
                  maxLength={80}
                  value={roomTopic}
                  onChange={(e) => setRoomTopic(e.target.value)}
                  placeholder="What are you talking about?"
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              {/* Room Visibility */}
              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-2">Privacy</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRoomVisibility('public')}
                    className={`px-3 py-2.5 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                      roomVisibility === 'public'
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-400'
                        : 'border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Globe className="w-4 h-4" />
                    Public Room
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoomVisibility('private')}
                    className={`px-3 py-2.5 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                      roomVisibility === 'private'
                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-400'
                        : 'border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Lock className="w-4 h-4" />
                    Private Code
                  </button>
                </div>
                {roomVisibility === 'private' && (
                  <p className="mt-1.5 text-[11px] text-amber-400">
                    Hidden from discovery. A unique invitation code will be generated for you to share with friends.
                  </p>
                )}
              </div>

              {/* Speaking Permission Mode */}
              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-2">Speaking permissions</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRoomSpeakingMode('open')}
                    className={`px-3 py-2.5 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      roomSpeakingMode === 'open'
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-tint)] text-[var(--text-primary)]'
                        : 'border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5" />
                    Open Mic
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoomSpeakingMode('moderated')}
                    className={`px-3 py-2.5 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      roomSpeakingMode === 'moderated'
                        ? 'border-amber-500/50 bg-amber-500/15 text-amber-400'
                        : 'border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5" />
                    Moderated
                  </button>
                </div>
              </div>

              {/* Room Format */}
              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-2">Room format</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRoomMode('audio_video')}
                    className={`px-3 py-2.5 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                      roomMode === 'audio_video'
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-tint)] text-[var(--text-primary)]'
                        : 'border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Video className="w-4 h-4" />
                    Video &amp; Audio
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoomMode('audio_only')}
                    className={`px-3 py-2.5 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                      roomMode === 'audio_only'
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-tint)] text-[var(--text-primary)]'
                        : 'border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Headphones className="w-4 h-4" />
                    Audio Only
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-2xl border border-[var(--border-color)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-5 py-2 rounded-2xl orbit-gradient-btn text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {busyAction ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Radio className="w-3.5 h-3.5" />}
                  {roomVisibility === 'private' ? 'Create Private Room' : 'Go Live'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
