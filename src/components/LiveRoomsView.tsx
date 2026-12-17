import React from 'react';
import {
  ArrowLeft,
  Headphones,
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { resolveApiUrl } from '../lib/validation';
import type { UserPublic } from '../types/orbit';
import { EmptyState, OrbitAvatar } from './OrbitBrand';

interface LiveParticipant {
  uid: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  micMuted: boolean;
  camEnabled: boolean;
  audioOnly: boolean;
  joinedAt: number;
}

interface LiveRoomChatMessage {
  id: string;
  roomId: string;
  senderUid: string;
  senderName: string;
  senderUsername: string;
  text: string;
  createdAt: number;
}

interface PublicLiveRoomSummary {
  id: string;
  title: string;
  topic: string;
  mode: 'audio_video' | 'audio_only';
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
  }>;
  createdAt: number;
}

interface LiveRoomStateSnapshot {
  id: string;
  title: string;
  topic: string;
  mode: 'audio_video' | 'audio_only';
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

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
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

function StreamMediaTile({
  participant,
  isSelf,
  stream,
  speakerMuted,
  onOpenProfile,
}: {
  participant: LiveParticipant;
  isSelf: boolean;
  stream: MediaStream | null;
  speakerMuted: boolean;
  onOpenProfile?: (uid: string) => void;
}) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  const hasLiveVideo =
    Boolean(stream) &&
    !participant.audioOnly &&
    participant.camEnabled &&
    stream!.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled);

  React.useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream || null;
    }
    if (audioRef.current && !isSelf) {
      audioRef.current.srcObject = stream || null;
      audioRef.current.muted = speakerMuted;
    }
  }, [stream, isSelf, speakerMuted, hasLiveVideo]);

  return (
    <div className="relative aspect-[3/4] sm:aspect-[4/4.6] rounded-2xl overflow-hidden bg-[#171722] border border-white/[0.08] flex flex-col justify-between group">
      {hasLiveVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isSelf || speakerMuted}
          className={`absolute inset-0 w-full h-full object-cover ${isSelf ? 'scale-x-[-1]' : ''}`}
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-[#1E1B28] to-[#12121A] p-3">
          <OrbitAvatar
            src={participant.avatarUrl}
            name={participant.displayName}
            size="lg"
            orbitRing={!participant.micMuted}
          />
          {participant.audioOnly && (
            <span className="mt-2.5 text-[11px] font-medium text-[#9A98A8] inline-flex items-center gap-1">
              <Headphones className="w-3 h-3 text-[#FF6AA8]" />
              Audio only
            </span>
          )}
        </div>
      )}

      {!isSelf && <audio ref={audioRef} autoPlay playsInline className="hidden" />}

      <div className="relative z-10 flex items-center justify-between p-2.5">
        {participant.camEnabled && !participant.audioOnly ? (
          <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
        ) : (
          <span />
        )}
      </div>

      <div className="relative z-10 mt-auto p-2.5 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpenProfile?.(participant.uid)}
          className="text-xs font-semibold text-white truncate hover:text-[#FF8FB8] text-left"
        >
          {isSelf ? 'You' : participant.displayName}
        </button>
        <span
          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
            participant.micMuted
              ? 'bg-black/60 text-white/75'
              : 'bg-[#F43F8E]/25 text-[#FF8FB8]'
          }`}
          title={participant.micMuted ? 'Microphone muted' : 'Microphone active'}
        >
          {participant.micMuted ? (
            <MicOff className="w-3.5 h-3.5" />
          ) : (
            <Mic className="w-3.5 h-3.5" />
          )}
        </span>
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
  const [busyAction, setBusyAction] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [permissionNotice, setPermissionNotice] = React.useState('');

  // Create room modal
  const [createOpen, setCreateOpen] = React.useState(false);
  const [roomTitle, setRoomTitle] = React.useState('');
  const [roomTopic, setRoomTopic] = React.useState('');
  const [roomMode, setRoomMode] = React.useState<'audio_video' | 'audio_only'>('audio_video');

  // Local media controls & chat drawer
  const [micMuted, setMicMuted] = React.useState(false);
  const [camEnabled, setCamEnabled] = React.useState(true);
  const [audioOnly, setAudioOnly] = React.useState(false);
  const [speakerMuted, setSpeakerMuted] = React.useState(false);
  const [showSidePanel, setShowSidePanel] = React.useState<'none' | 'chat' | 'participants'>('none');
  const [chatInput, setChatInput] = React.useState('');
  const [chatMessages, setChatMessages] = React.useState<LiveRoomChatMessage[]>([]);

  const [localStream, setLocalStream] = React.useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = React.useState<Record<string, MediaStream>>({});

  const wsRef = React.useRef<WebSocket | null>(null);
  const localStreamRef = React.useRef<MediaStream | null>(null);
  const peersRef = React.useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = React.useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const activeRoomRef = React.useRef<LiveRoomStateSnapshot | null>(null);

  React.useEffect(() => {
    activeRoomRef.current = activeRoom;
  }, [activeRoom]);

  const sendWs = React.useCallback((event: string, payload: unknown = {}) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ event, payload }));
    }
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

  const closeAllPeers = React.useCallback(() => {
    for (const pc of peersRef.current.values()) {
      try {
        pc.close();
      } catch {
        // ignore
      }
    }
    peersRef.current.clear();
    pendingIceRef.current.clear();
    setRemoteStreams({});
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

  const getOrCreatePeerConnection = React.useCallback(
    (peerUid: string): RTCPeerConnection => {
      const existing = peersRef.current.get(peerUid);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      peersRef.current.set(peerUid, pc);

      const currentLocal = localStreamRef.current;
      if (currentLocal) {
        for (const track of currentLocal.getTracks()) {
          pc.addTrack(track, currentLocal);
        }
      } else {
        // Receive-only fallback when user joined without local mic/camera hardware
        try {
          pc.addTransceiver('audio', { direction: 'recvonly' });
          pc.addTransceiver('video', { direction: 'recvonly' });
        } catch {
          // ignore
        }
      }

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendWs('live:rtc_ice', { toUid: peerUid, data: e.candidate.toJSON() });
        }
      };

      pc.ontrack = (e) => {
        const incomingStream = e.streams[0] || new MediaStream([e.track]);
        setRemoteStreams((prev) => ({ ...prev, [peerUid]: incomingStream }));
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          setRemoteStreams((prev) => {
            if (!prev[peerUid]) return prev;
            const next = { ...prev };
            delete next[peerUid];
            return next;
          });
        }
      };

      return pc;
    },
    [sendWs]
  );

  // Connect WebSocket for authenticated users
  React.useEffect(() => {
    void fetchRoomsHttp();
    if (isGuest || !auth.currentUser) {
      setWsConnected(false);
      return;
    }

    let cancelled = false;
    let pingTimer: number | null = null;

    const connect = async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token || cancelled) return;
        const ws = new WebSocket(getLiveWsUrl());
        wsRef.current = ws;

        ws.onopen = () => {
          ws.send(JSON.stringify({ event: 'auth', payload: { token } }));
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
          const payload = msg.payload as Record<string, unknown>;

          if (event === 'auth:ok') {
            setWsConnected(true);
            setLoadingRooms(false);
            if (Array.isArray(payload?.rooms)) {
              setRooms(payload.rooms as PublicLiveRoomSummary[]);
            }
            return;
          }

          if (event === 'live:rooms') {
            setLoadingRooms(false);
            if (Array.isArray(payload?.rooms)) {
              setRooms(payload.rooms as PublicLiveRoomSummary[]);
            }
            return;
          }

          if (event === 'live:room_state') {
            const snap = payload as unknown as LiveRoomStateSnapshot;
            setActiveRoom(snap);
            setChatMessages(snap.recentChat || []);
            setBusyAction(false);
            return;
          }

          if (event === 'live:left') {
            setActiveRoom(null);
            setChatMessages([]);
            closeAllPeers();
            stopLocalMedia();
            return;
          }

          if (event === 'live:peer_joined') {
            const p = payload?.participant as LiveParticipant | undefined;
            if (!p || p.uid === currentUser.uid) return;
            try {
              const pc = getOrCreatePeerConnection(p.uid);
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              sendWs('live:rtc_offer', { toUid: p.uid, data: offer });
            } catch (err) {
              console.error('Failed creating WebRTC offer:', err);
            }
            return;
          }

          if (event === 'live:peer_left') {
            const leftUid = typeof payload?.uid === 'string' ? payload.uid : '';
            if (leftUid) {
              const pc = peersRef.current.get(leftUid);
              if (pc) {
                pc.close();
                peersRef.current.delete(leftUid);
              }
              pendingIceRef.current.delete(leftUid);
              setRemoteStreams((prev) => {
                const next = { ...prev };
                delete next[leftUid];
                return next;
              });
            }
            return;
          }

          if (event === 'live:rtc_offer') {
            const fromUid = typeof payload?.fromUid === 'string' ? payload.fromUid : '';
            const offer = payload?.data as RTCSessionDescriptionInit | undefined;
            if (!fromUid || !offer) return;
            try {
              const pc = getOrCreatePeerConnection(fromUid);
              await pc.setRemoteDescription(new RTCSessionDescription(offer));
              const queued = pendingIceRef.current.get(fromUid) || [];
              pendingIceRef.current.delete(fromUid);
              for (const cand of queued) {
                await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              sendWs('live:rtc_answer', { toUid: fromUid, data: answer });
            } catch (err) {
              console.error('Error handling RTC offer:', err);
            }
            return;
          }

          if (event === 'live:rtc_answer') {
            const fromUid = typeof payload?.fromUid === 'string' ? payload.fromUid : '';
            const answer = payload?.data as RTCSessionDescriptionInit | undefined;
            if (!fromUid || !answer) return;
            const pc = peersRef.current.get(fromUid);
            if (!pc) return;
            try {
              await pc.setRemoteDescription(new RTCSessionDescription(answer));
              const queued = pendingIceRef.current.get(fromUid) || [];
              pendingIceRef.current.delete(fromUid);
              for (const cand of queued) {
                await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
            } catch (err) {
              console.error('Error handling RTC answer:', err);
            }
            return;
          }

          if (event === 'live:rtc_ice') {
            const fromUid = typeof payload?.fromUid === 'string' ? payload.fromUid : '';
            const candidate = payload?.data as RTCIceCandidateInit | undefined;
            if (!fromUid || !candidate) return;
            const pc = peersRef.current.get(fromUid);
            if (!pc || !pc.remoteDescription) {
              const arr = pendingIceRef.current.get(fromUid) || [];
              arr.push(candidate);
              pendingIceRef.current.set(fromUid, arr);
            } else {
              await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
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
            const m = typeof payload?.message === 'string' ? payload.message : 'Live room error.';
            setErrorMsg(m);
            setBusyAction(false);
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          if (pingTimer) window.clearInterval(pingTimer);
        };
      } catch {
        setWsConnected(false);
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (pingTimer) window.clearInterval(pingTimer);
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
    getOrCreatePeerConnection,
    sendWs,
    closeAllPeers,
    stopLocalMedia,
  ]);

  const requestUserMediaForRoom = async (wantVideo: boolean): Promise<{
    micMuted: boolean;
    camEnabled: boolean;
    audioOnly: boolean;
  }> => {
    setPermissionNotice('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setPermissionNotice('Browser camera/microphone API is unavailable here. Joining in listen-only mode.');
      return { micMuted: true, camEnabled: false, audioOnly: true };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: wantVideo ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 800 } } : false,
      });
      stopLocalMedia();
      localStreamRef.current = stream;
      setLocalStream(stream);
      return { micMuted: false, camEnabled: wantVideo && stream.getVideoTracks().length > 0, audioOnly: !wantVideo };
    } catch {
      if (wantVideo) {
        // Fallback to audio-only mic request if camera failed or was denied
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          stopLocalMedia();
          localStreamRef.current = audioStream;
          setLocalStream(audioStream);
          setPermissionNotice('Camera unavailable or permission denied — joined with microphone audio.');
          return { micMuted: false, camEnabled: false, audioOnly: true };
        } catch {
          setPermissionNotice('Microphone and camera permission denied — joined in listen-only mode.');
          return { micMuted: true, camEnabled: false, audioOnly: true };
        }
      }
      setPermissionNotice('Microphone permission denied — joined in listen-only mode.');
      return { micMuted: true, camEnabled: false, audioOnly: true };
    }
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
      ...mediaState,
    });
    setCreateOpen(false);
    setRoomTitle('');
    setRoomTopic('');
  };

  const handleJoinRoom = async (room: PublicLiveRoomSummary) => {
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
    setMicMuted(mediaState.micMuted);
    setCamEnabled(mediaState.camEnabled);
    setAudioOnly(mediaState.audioOnly);

    sendWs('live:join', {
      roomId: room.id,
      ...mediaState,
    });
  };

  const handleLeaveRoom = () => {
    sendWs('live:leave', {});
    setActiveRoom(null);
    setChatMessages([]);
    closeAllPeers();
    stopLocalMedia();
    setShowSidePanel('none');
  };

  const handleToggleMic = async () => {
    const nextMuted = !micMuted;
    const stream = localStreamRef.current;
    if (stream) {
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length > 0) {
        audioTracks.forEach((t) => {
          t.enabled = !nextMuted;
        });
        setMicMuted(nextMuted);
        sendWs('live:media_state', { micMuted: nextMuted });
        return;
      }
    }
    if (!nextMuted && navigator.mediaDevices?.getUserMedia) {
      try {
        const audioOnlyStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const newTrack = audioOnlyStream.getAudioTracks()[0];
        if (newTrack) {
          const base = localStreamRef.current || new MediaStream();
          base.addTrack(newTrack);
          localStreamRef.current = base;
          setLocalStream(new MediaStream(base.getTracks()));
          for (const pc of peersRef.current.values()) {
            pc.addTrack(newTrack, base);
          }
          setMicMuted(false);
          setPermissionNotice('');
          sendWs('live:media_state', { micMuted: false });
          return;
        }
      } catch {
        setPermissionNotice('Please grant microphone permission in your browser settings to speak.');
      }
    }
  };

  const handleToggleCam = async () => {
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
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 800 } },
        });
        const newTrack = vidStream.getVideoTracks()[0];
        if (newTrack) {
          const base = localStreamRef.current || new MediaStream();
          base.addTrack(newTrack);
          localStreamRef.current = base;
          setLocalStream(new MediaStream(base.getTracks()));
          for (const pc of peersRef.current.values()) {
            pc.addTrack(newTrack, base);
          }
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
    } else {
      if (stream && stream.getVideoTracks().length > 0) {
        stream.getVideoTracks().forEach((t) => {
          t.enabled = true;
        });
        setCamEnabled(true);
        sendWs('live:media_state', { audioOnly: false, camEnabled: true });
      } else if (navigator.mediaDevices?.getUserMedia) {
        try {
          const vidStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 800 } },
          });
          const newTrack = vidStream.getVideoTracks()[0];
          if (newTrack) {
            const base = localStreamRef.current || new MediaStream();
            base.addTrack(newTrack);
            localStreamRef.current = base;
            setLocalStream(new MediaStream(base.getTracks()));
            for (const pc of peersRef.current.values()) {
              pc.addTrack(newTrack, base);
            }
            setCamEnabled(true);
            sendWs('live:media_state', { audioOnly: false, camEnabled: true });
          }
        } catch {
          setAudioOnly(true);
          setPermissionNotice('Camera permission is required to switch back to video.');
        }
      }
    }
  };

  const handleSendRoomChat = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatInput.trim();
    if (!clean) return;
    sendWs('live:chat', { text: clean });
    setChatInput('');
  };

  // IN-ROOM SCREEN (Matching Reference Screen 4!)
  if (activeRoom) {
    return (
      <div className="orbit-fade-up flex flex-col bg-[#101016] border border-white/[0.08] rounded-3xl overflow-hidden shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] min-h-[72vh]">
        {/* Top Live Room Header */}
        <div className="px-4 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3 bg-[#13131B]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleLeaveRoom}
              aria-label="Leave live room"
              className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-white flex items-center justify-center shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base font-bold text-white truncate">
                {activeRoom.title}
              </h1>
              <p className="text-xs text-[#9A98A8] inline-flex items-center gap-1.5 tabular-nums">
                <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
                <span>
                  {activeRoom.participants.length} online
                </span>
                {activeRoom.topic && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{activeRoom.topic}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSpeakerMuted((v) => !v)}
              aria-label={speakerMuted ? 'Unmute room audio' : 'Mute room audio'}
              title={speakerMuted ? 'Unmute room audio' : 'Mute room audio'}
              className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors ${
                speakerMuted
                  ? 'border-[#F43F8E]/50 bg-[#F43F8E]/15 text-[#FF8FB8]'
                  : 'border-white/[0.08] bg-white/[0.05] text-white hover:bg-white/[0.1]'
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
                  ? 'border-[#F43F8E] bg-[#F43F8E]/20 text-[#FF8FB8]'
                  : 'border-white/[0.08] bg-white/[0.05] text-white hover:bg-white/[0.1]'
              }`}
            >
              <MessageCircle className="w-4 h-4" />
            </button>
          </div>
        </div>

        {permissionNotice && (
          <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-2xl bg-[#F43F8E]/12 border border-[#F43F8E]/30 text-xs text-[#FFB8D6] flex items-center justify-between gap-2">
            <span>{permissionNotice}</span>
            <button type="button" onClick={() => setPermissionNotice('')} className="text-white/70 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Main Grid + Optional Side Panel */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4">
          <div className={showSidePanel !== 'none' ? 'lg:col-span-8' : 'lg:col-span-12'}>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {activeRoom.participants.map((p) => {
                const isSelf = p.uid === currentUser.uid;
                const stream = isSelf ? localStream : remoteStreams[p.uid] || null;
                return (
                  <StreamMediaTile
                    key={p.uid}
                    participant={p}
                    isSelf={isSelf}
                    stream={stream}
                    speakerMuted={speakerMuted}
                    onOpenProfile={onOpenProfile}
                  />
                );
              })}
            </div>
          </div>

          {showSidePanel !== 'none' && (
            <div className="lg:col-span-4 bg-[#161620] border border-white/[0.08] rounded-2xl flex flex-col max-h-[420px] lg:max-h-none overflow-hidden">
              <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
                <h2 className="font-display text-xs font-bold uppercase tracking-wider text-white">
                  {showSidePanel === 'chat'
                    ? 'Live Room Chat'
                    : `Participants (${activeRoom.participants.length})`}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowSidePanel('none')}
                  className="text-[#9A98A8] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {showSidePanel === 'participants' ? (
                <div className="p-3 space-y-2 overflow-y-auto flex-1">
                  {activeRoom.participants.map((p) => (
                    <div
                      key={p.uid}
                      className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-white/[0.03]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <OrbitAvatar src={p.avatarUrl} name={p.displayName} size="sm" orbitRing={false} />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">
                            {p.uid === currentUser.uid ? `${p.displayName} (You)` : p.displayName}
                          </p>
                          <p className="text-[11px] text-[#9A98A8] truncate">
                            @{p.username}
                            {p.uid === activeRoom.hostUid ? ' · Host' : ''}
                          </p>
                        </div>
                      </div>
                      {p.micMuted ? (
                        <MicOff className="w-3.5 h-3.5 text-[#9A98A8] shrink-0" />
                      ) : (
                        <Mic className="w-3.5 h-3.5 text-[#FF6AA8] shrink-0" />
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <div className="p-3 space-y-2.5 overflow-y-auto flex-1">
                    {chatMessages.length === 0 ? (
                      <p className="text-xs text-[#9A98A8] text-center py-6">
                        No messages in this room yet. Say hello!
                      </p>
                    ) : (
                      chatMessages.map((m) => (
                        <div key={m.id} className="text-xs">
                          <span className="font-semibold text-[#FF8FB8]">{m.senderName}: </span>
                          <span className="text-white/90 break-words">{m.text}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={handleSendRoomChat} className="p-2.5 border-t border-white/[0.08] flex gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Send message to room..."
                      maxLength={400}
                      className="flex-1 px-3 py-2 rounded-xl bg-[#0E0E14] border border-white/[0.08] text-xs text-white placeholder:text-[#9A98A8] focus:border-[#F43F8E] focus:outline-none"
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

        {/* Bottom Floating Call Control Bar (Matching Reference Screen 4) */}
        <div className="px-4 py-4 border-t border-white/[0.08] bg-[#13131B] flex items-center justify-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => void handleToggleMic()}
            aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
            title={micMuted ? 'Unmute microphone' : 'Mute microphone'}
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
              micMuted
                ? 'bg-[#262634] text-white/80 hover:bg-[#323244]'
                : 'bg-[#1D1D28] border border-white/10 text-white hover:bg-[#272736]'
            }`}
          >
            {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => void handleToggleCam()}
            aria-label={camEnabled && !audioOnly ? 'Turn camera off' : 'Turn camera on'}
            title={camEnabled && !audioOnly ? 'Turn camera off' : 'Turn camera on'}
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
              !camEnabled || audioOnly
                ? 'bg-[#262634] text-white/80 hover:bg-[#323244]'
                : 'bg-[#1D1D28] border border-white/10 text-white hover:bg-[#272736]'
            }`}
          >
            {camEnabled && !audioOnly ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={handleLeaveRoom}
            aria-label="Leave live room"
            title="Leave room"
            className="w-14 h-12 rounded-full orbit-gradient-btn text-white flex items-center justify-center transition-transform active:scale-95"
          >
            <PhoneOff className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => void handleToggleAudioOnly()}
            aria-label={audioOnly ? 'Switch to video mode' : 'Switch to audio-only mode'}
            title={audioOnly ? 'Audio-only active (tap for video)' : 'Switch to audio-only mode'}
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
              audioOnly
                ? 'bg-[#F43F8E]/25 border border-[#F43F8E]/50 text-[#FF8FB8]'
                : 'bg-[#1D1D28] border border-white/10 text-white hover:bg-[#272736]'
            }`}
          >
            <Headphones className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setShowSidePanel((p) => (p === 'participants' ? 'none' : 'participants'))}
            aria-label="View participants"
            className={`h-12 px-3.5 rounded-full flex items-center justify-center gap-1.5 text-xs font-bold tabular-nums transition-colors ${
              showSidePanel === 'participants'
                ? 'bg-[#F43F8E]/25 border border-[#F43F8E]/50 text-[#FF8FB8]'
                : 'bg-[#1D1D28] border border-white/10 text-white hover:bg-[#272736]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>{activeRoom.participants.length}</span>
          </button>
        </div>
      </div>
    );
  }

  // LIVE ROOMS LOBBY VIEW
  return (
    <div className="orbit-fade-up space-y-5">
      <div className="bg-[#13131A] border border-white/[0.08] rounded-3xl p-5 sm:p-6 shadow-[0_16px_40px_-18px_rgba(0,0,0,0.7)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#FF6AA8] mb-1">
              <Radio className="w-4 h-4" />
              Real-Time Audio &amp; Video
            </div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
              Live Rooms
            </h1>
            <p className="text-xs text-[#9A98A8] mt-0.5">
              Start an open voice or video room and talk live with real ORBIT members.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchRoomsHttp()}
              aria-label="Refresh live rooms"
              className="w-10 h-10 rounded-2xl bg-[#1A1A24] border border-white/[0.08] text-[#9A98A8] hover:text-white flex items-center justify-center transition-colors"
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
              Create Live Room
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 p-3 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg('')} className="text-red-200">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {loadingRooms && rooms.length === 0 ? (
        <div className="bg-[#13131A] border border-white/[0.08] rounded-3xl py-14 flex items-center justify-center gap-2.5 text-sm text-[#9A98A8]">
          <Loader2 className="w-4 h-4 text-[#F43F8E] animate-spin" />
          <span>Checking live rooms...</span>
        </div>
      ) : rooms.length === 0 ? (
        <EmptyState
          title="No live rooms active right now"
          description="Start the first audio or video room to hang out, debate ideas, or meet people on ORBIT in real time."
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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {rooms.map((room) => (
            <div
              key={room.id}
              className="bg-[#13131A] border border-white/[0.08] hover:border-[#F43F8E]/45 rounded-3xl p-5 flex flex-col justify-between gap-4 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-[#FF8FB8] font-medium mb-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
                      <span className="tabular-nums">{room.participantCount} online</span>
                      <span aria-hidden="true">·</span>
                      <span>{room.mode === 'audio_only' ? 'Audio Room' : 'Video & Audio'}</span>
                    </div>
                    <h2 className="font-display text-lg font-bold text-white truncate">
                      {room.title}
                    </h2>
                    <p className="text-xs text-[#9A98A8] mt-0.5 truncate">{room.topic}</p>
                  </div>
                </div>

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
                  <p className="text-xs text-[#9A98A8] truncate">
                    Hosted by <span className="text-white font-medium">{room.hostName}</span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleJoinRoom(room)}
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
          <div className="bg-[#14141D] border border-white/10 rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-white">Start a Live Room</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-xl text-[#9A98A8] hover:text-white hover:bg-white/[0.06]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateRoom(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-white mb-1.5">Room name</label>
                <input
                  type="text"
                  maxLength={64}
                  value={roomTitle}
                  onChange={(e) => setRoomTitle(e.target.value)}
                  placeholder="e.g. Late Night Tech Chat"
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[#0D0D13] border border-white/10 text-sm text-white placeholder:text-[#9A98A8]/70 focus:border-[#F43F8E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-white mb-1.5">Topic (optional)</label>
                <input
                  type="text"
                  maxLength={80}
                  value={roomTopic}
                  onChange={(e) => setRoomTopic(e.target.value)}
                  placeholder="What are you talking about?"
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[#0D0D13] border border-white/10 text-sm text-white placeholder:text-[#9A98A8]/70 focus:border-[#F43F8E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-white mb-2">Room format</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRoomMode('audio_video')}
                    className={`px-3 py-2.5 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                      roomMode === 'audio_video'
                        ? 'border-[#F43F8E] bg-[#F43F8E]/20 text-[#FF8FB8]'
                        : 'border-white/10 bg-[#0D0D13] text-[#9A98A8] hover:text-white'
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
                        ? 'border-[#F43F8E] bg-[#F43F8E]/20 text-[#FF8FB8]'
                        : 'border-white/10 bg-[#0D0D13] text-[#9A98A8] hover:text-white'
                    }`}
                  >
                    <Headphones className="w-4 h-4" />
                    Audio Only
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-[#9A98A8] leading-relaxed">
                Your browser will ask for microphone {roomMode === 'audio_video' ? 'and camera ' : ''}permission when you launch the room.
              </p>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-2xl border border-white/10 text-xs font-medium text-[#9A98A8] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-5 py-2 rounded-2xl orbit-gradient-btn text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {busyAction ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Radio className="w-3.5 h-3.5" />}
                  Go Live
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
