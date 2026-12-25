import React from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCheck,
  Clock,
  Download,
  Eye,
  Film,
  Flame,
  ImagePlus,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Square,
  SwitchCamera,
  Users,
  Video,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import { sendSnapToRecipients } from '../lib/orbitApi';
import {
  drawFilteredFrameToCanvas,
  getSnapFilterPreset,
  SNAP_FILTERS,
  type SnapFilterId,
} from '../lib/snapFilters';
import type { Conversation, SnapViewMode, UserPublic } from '../types/orbit';
import { OrbitAvatar, OrbitItCameraLogo } from './OrbitBrand';

interface OrbitItViewProps {
  currentUser: UserPublic;
  allUsers: UserPublic[];
  followingIds: Set<string>;
  blockedUserIds: Set<string>;
  conversations: Conversation[];
  onOpenConversation: (conv: Conversation) => void;
  onBackHome: () => void;
}

type CameraStage = 'camera' | 'preview' | 'send-to' | 'sent';
type CaptureMode = 'photo' | 'video';
type FlashMode = 'off' | 'on';

const MAX_VIDEO_SECONDS = 30;

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export function OrbitItView({
  currentUser,
  allUsers,
  followingIds,
  blockedUserIds,
  conversations,
  onOpenConversation,
  onBackHome,
}: OrbitItViewProps) {
  const [stage, setStage] = React.useState<CameraStage>('camera');
  const [captureMode, setCaptureMode] = React.useState<CaptureMode>('photo');
  const [facingMode, setFacingMode] = React.useState<'user' | 'environment'>('user');
  const [flashMode, setFlashMode] = React.useState<FlashMode>('off');
  const [torchSupported, setTorchSupported] = React.useState(false);
  const [activeFilter, setActiveFilter] = React.useState<SnapFilterId>('natural');
  const [filterToastName, setFilterToastName] = React.useState<string | null>(null);

  // Live camera status
  const [cameraStatus, setCameraStatus] = React.useState<'starting' | 'ready' | 'error'>('starting');
  const [cameraError, setCameraError] = React.useState('');
  const [shutterFlash, setShutterFlash] = React.useState(false);
  const [screenFlashPulse, setScreenFlashPulse] = React.useState(false);
  const [focusRing, setFocusRing] = React.useState<{ x: number; y: number } | null>(null);

  // Video recording state
  const [recording, setRecording] = React.useState(false);
  const [recordSeconds, setRecordSeconds] = React.useState(0);

  // Captured media state
  const [capturedKind, setCapturedKind] = React.useState<'image' | 'video'>('image');
  const [capturedBlob, setCapturedBlob] = React.useState<Blob | null>(null);
  const [capturedUrl, setCapturedUrl] = React.useState<string>('');
  const [rawPhotoSourceUrl, setRawPhotoSourceUrl] = React.useState<string>('');
  const [capturedDurationSec, setCapturedDurationSec] = React.useState<number>(10);
  const [caption, setCaption] = React.useState('');
  const [viewMode, setViewMode] = React.useState<SnapViewMode>('once');

  // Multi-recipient Send To state
  const [recipientQuery, setRecipientQuery] = React.useState('');
  const [selectedRecipientIds, setSelectedRecipientIds] = React.useState<Set<string>>(new Set());
  const [sending, setSending] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState(0);
  const [sendError, setSendError] = React.useState('');
  const [deliverySummary, setDeliverySummary] = React.useState<{
    delivered: Array<{ user: UserPublic; conversation: Conversation }>;
    failed: Array<{ user: UserPublic; reason: string }>;
  } | null>(null);

  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const recordChunksRef = React.useRef<Blob[]>([]);
  const recordRafRef = React.useRef<number | null>(null);
  const recordTimerRef = React.useRef<number | null>(null);
  const recordStartRef = React.useRef<number>(0);
  const fallbackInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoPreviewRef = React.useRef<HTMLVideoElement | null>(null);

  const activePreset = React.useMemo(() => getSnapFilterPreset(activeFilter), [activeFilter]);

  const stopStream = React.useCallback(() => {
    if (recordRafRef.current !== null) {
      cancelAnimationFrame(recordRafRef.current);
      recordRafRef.current = null;
    }
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setRecording(false);
    setTorchSupported(false);
  }, []);

  const applyTorchConstraint = React.useCallback(
    async (enabled: boolean) => {
      const track = streamRef.current?.getVideoTracks()[0];
      if (!track || typeof track.getCapabilities !== 'function') return;
      try {
        const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
        if (caps && caps.torch) {
          await track.applyConstraints({
            advanced: [{ torch: enabled } as MediaTrackConstraintSet],
          });
        }
      } catch {
        // Ignore unsupported torch runtime error
      }
    },
    []
  );

  const startCamera = React.useCallback(
    async (targetFacing: 'user' | 'environment', withAudio: boolean) => {
      stopStream();
      setCameraStatus('starting');
      setCameraError('');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStatus('error');
        setCameraError(
          'Live camera is not available in this browser context. You can still upload a photo or video below.'
        );
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: targetFacing },
              width: { ideal: 1280 },
              height: { ideal: 1600 },
            },
            audio: withAudio,
          });
        } catch {
          // Fallback without audio or strict facingMode (desktop webcams)
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
          setTorchSupported(Boolean(caps && caps.torch));
        } else {
          setTorchSupported(false);
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraStatus('ready');
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setCameraStatus('error');
        if (msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('permission')) {
          setCameraError(
            'Camera permission was denied. Allow camera access in your browser settings or upload a photo/video below.'
          );
        } else {
          setCameraError(
            'No camera device detected or camera is busy. Retry or upload a photo/video below.'
          );
        }
      }
    },
    [stopStream]
  );

  // Start camera when entering camera stage or switching camera facing
  React.useEffect(() => {
    if (stage !== 'camera') {
      stopStream();
      return;
    }
    void startCamera(facingMode, captureMode === 'video');
    return () => {
      stopStream();
    };
  }, [stage, facingMode, captureMode, startCamera, stopStream]);

  // Keep torch synced when toggled on rear camera
  React.useEffect(() => {
    if (stage === 'camera' && torchSupported) {
      void applyTorchConstraint(flashMode === 'on');
    }
  }, [stage, flashMode, torchSupported, applyTorchConstraint]);

  // Clean up object URLs on unmount
  React.useEffect(() => {
    return () => {
      if (capturedUrl) URL.revokeObjectURL(capturedUrl);
      if (rawPhotoSourceUrl) URL.revokeObjectURL(rawPhotoSourceUrl);
    };
  }, [capturedUrl, rawPhotoSourceUrl]);

  const showFilterBadge = (name: string) => {
    setFilterToastName(name);
    window.setTimeout(() => {
      setFilterToastName((curr) => (curr === name ? null : curr));
    }, 1100);
  };

  const selectFilter = (filterId: SnapFilterId) => {
    setActiveFilter(filterId);
    const preset = getSnapFilterPreset(filterId);
    showFilterBadge(preset.name);
  };

  // Re-bake photo preview whenever user tweaks filter in preview stage
  const reBakePhotoWithFilter = React.useCallback(
    async (sourceUrl: string, filterId: SnapFilterId) => {
      const img = new Image();
      img.src = sourceUrl;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Could not decode captured photo'));
      });

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1080;
      canvas.height = img.naturalHeight || 1440;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      drawFilteredFrameToCanvas({
        ctx,
        source: img,
        sourceWidth: img.naturalWidth || 1080,
        sourceHeight: img.naturalHeight || 1440,
        targetWidth: canvas.width,
        targetHeight: canvas.height,
        filterId,
        mirrorHorizontal: false,
      });

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
      );
      if (!blob) return;

      const nextUrl = URL.createObjectURL(blob);
      setCapturedBlob(blob);
      setCapturedUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
    },
    []
  );

  const handleCapturePhoto = async () => {
    const video = videoRef.current;
    if (!video || cameraStatus !== 'ready' || video.videoWidth === 0) return;

    // Optional screen flash fill pulse when flashMode === 'on' and no hardware torch
    if (flashMode === 'on' && !torchSupported) {
      setScreenFlashPulse(true);
      await new Promise((r) => window.setTimeout(r, 170));
    }

    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 260);
    setScreenFlashPulse(false);

    const targetWidth = Math.min(1080, video.videoWidth);
    const ratio = video.videoHeight / Math.max(1, video.videoWidth);
    const targetHeight = Math.round(targetWidth * ratio);
    const shouldMirror = facingMode === 'user';

    // 1. Save raw unfiltered source frame so user can switch filters even in Preview!
    const rawCanvas = document.createElement('canvas');
    rawCanvas.width = targetWidth;
    rawCanvas.height = targetHeight;
    const rawCtx = rawCanvas.getContext('2d');
    if (rawCtx) {
      drawFilteredFrameToCanvas({
        ctx: rawCtx,
        source: video,
        sourceWidth: video.videoWidth,
        sourceHeight: video.videoHeight,
        targetWidth,
        targetHeight,
        filterId: 'natural',
        mirrorHorizontal: shouldMirror,
      });
      const rawBlob = await new Promise<Blob | null>((resolve) =>
        rawCanvas.toBlob((b) => resolve(b), 'image/jpeg', 0.95)
      );
      if (rawBlob) {
        const nextRawUrl = URL.createObjectURL(rawBlob);
        setRawPhotoSourceUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextRawUrl;
        });
      }
    }

    // 2. Render active filter directly onto captured photo blob
    const outCanvas = document.createElement('canvas');
    outCanvas.width = targetWidth;
    outCanvas.height = targetHeight;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return;

    drawFilteredFrameToCanvas({
      ctx: outCtx,
      source: video,
      sourceWidth: video.videoWidth,
      sourceHeight: video.videoHeight,
      targetWidth,
      targetHeight,
      filterId: activeFilter,
      mirrorHorizontal: shouldMirror,
    });

    const filteredBlob = await new Promise<Blob | null>((resolve) =>
      outCanvas.toBlob((b) => resolve(b), 'image/jpeg', 0.91)
    );
    if (!filteredBlob) return;

    const previewUrl = URL.createObjectURL(filteredBlob);
    setCapturedKind('image');
    setCapturedBlob(filteredBlob);
    setCapturedDurationSec(10);
    setCapturedUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return previewUrl;
    });
    setStage('preview');
  };

  const stopVideoRecording = React.useCallback(() => {
    if (recordRafRef.current !== null) {
      cancelAnimationFrame(recordRafRef.current);
      recordRafRef.current = null;
    }
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
    setRecording(false);
  }, []);

  const handleStartVideoRecording = () => {
    const video = videoRef.current;
    const rawStream = streamRef.current;
    if (!video || !rawStream || cameraStatus !== 'ready' || recording) return;

    const mimeType = pickSupportedRecorderMime();
    if (!mimeType) {
      setCameraError('Video recording is not supported in this browser. Try photo mode or upload a clip.');
      return;
    }

    // Attempt canvas-filtered stream so the active filter is baked directly into the video file!
    const width = Math.min(720, video.videoWidth || 720);
    const ratio = (video.videoHeight || 960) / Math.max(1, video.videoWidth || 720);
    const height = Math.round(width * ratio);
    const shouldMirror = facingMode === 'user';

    let recordStream: MediaStream = rawStream;
    const canCaptureCanvas = typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;

    if (canCaptureCanvas) {
      const recCanvas = document.createElement('canvas');
      recCanvas.width = width;
      recCanvas.height = height;
      const recCtx = recCanvas.getContext('2d');

      if (recCtx) {
        const renderLoop = () => {
          if (video.readyState >= 2) {
            drawFilteredFrameToCanvas({
              ctx: recCtx,
              source: video,
              sourceWidth: video.videoWidth || width,
              sourceHeight: video.videoHeight || height,
              targetWidth: width,
              targetHeight: height,
              filterId: activeFilter,
              mirrorHorizontal: shouldMirror,
            });
          }
          recordRafRef.current = requestAnimationFrame(renderLoop);
        };
        renderLoop();

        const canvasStream = recCanvas.captureStream(30);
        const audioTracks = rawStream.getAudioTracks();
        if (audioTracks.length > 0) {
          audioTracks.forEach((t) => canvasStream.addTrack(t));
        }
        recordStream = canvasStream;
      }
    }

    recordChunksRef.current = [];
    const recorder = new MediaRecorder(recordStream, { mimeType });
    recorderRef.current = recorder;
    recordStartRef.current = Date.now();
    setRecordSeconds(0);
    setRecording(true);

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        recordChunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = () => {
      if (recordRafRef.current !== null) {
        cancelAnimationFrame(recordRafRef.current);
        recordRafRef.current = null;
      }
      if (recordTimerRef.current !== null) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }

      const elapsedSec = Math.max(
        1,
        Math.min(MAX_VIDEO_SECONDS, Math.round((Date.now() - recordStartRef.current) / 1000))
      );
      const outBlob = new Blob(recordChunksRef.current, { type: mimeType });
      if (outBlob.size > 0) {
        const nextUrl = URL.createObjectURL(outBlob);
        setCapturedKind('video');
        setCapturedBlob(outBlob);
        setCapturedDurationSec(elapsedSec);
        setRawPhotoSourceUrl('');
        setCapturedUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
        setStage('preview');
      }
      setRecording(false);
    };

    recorder.start(250);
    recordTimerRef.current = window.setInterval(() => {
      const secs = Math.floor((Date.now() - recordStartRef.current) / 1000);
      setRecordSeconds(secs);
      if (secs >= MAX_VIDEO_SECONDS) {
        stopVideoRecording();
      }
    }, 250);
  };

  const handleFallbackFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lowerName = (file.name || '').toLowerCase();
    const isImage =
      file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif)$/.test(lowerName);
    const isVideo =
      file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|3gp)$/.test(lowerName);

    if (isImage) {
      const rawUrl = URL.createObjectURL(file);
      setRawPhotoSourceUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return rawUrl;
      });
      setCapturedKind('image');
      setCapturedDurationSec(10);
      await reBakePhotoWithFilter(rawUrl, activeFilter);
      setStage('preview');
    } else if (isVideo) {
      const videoUrl = URL.createObjectURL(file);
      setRawPhotoSourceUrl('');
      setCapturedKind('video');
      setCapturedBlob(file);
      setCapturedDurationSec(15);
      setCapturedUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return videoUrl;
      });
      setStage('preview');
    }
  };

  const handleRetake = () => {
    setSendError('');
    setCaption('');
    setDeliverySummary(null);
    setStage('camera');
  };

  const handleDownloadPreview = () => {
    if (!capturedUrl) return;
    const a = document.createElement('a');
    a.href = capturedUrl;
    a.download = capturedKind === 'video' ? `orbit-it-${Date.now()}.webm` : `orbit-it-${Date.now()}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  // Eligible recipients for multi-recipient Send To (friends prioritized, never blocked)
  const dmPartnerIds = React.useMemo(() => {
    const set = new Set<string>();
    for (const c of conversations) {
      if ((c.type || 'direct') === 'direct') {
        for (const pid of c.participantIds) {
          if (pid !== currentUser.uid) set.add(pid);
        }
      }
    }
    return set;
  }, [conversations, currentUser.uid]);

  const eligibleRecipients = React.useMemo(() => {
    const q = recipientQuery.trim().toLowerCase().replace(/^@/, '');
    const list = allUsers.filter(
      (u) => u.uid !== currentUser.uid && !blockedUserIds.has(u.uid)
    );
    const filtered = q
      ? list.filter(
          (u) =>
            u.displayName.toLowerCase().includes(q) ||
            u.username.toLowerCase().includes(q)
        )
      : list;

    return [...filtered].sort((a, b) => {
      const aFriend = followingIds.has(a.uid) ? 2 : dmPartnerIds.has(a.uid) ? 1 : 0;
      const bFriend = followingIds.has(b.uid) ? 2 : dmPartnerIds.has(b.uid) ? 1 : 0;
      if (aFriend !== bFriend) return bFriend - aFriend;
      return a.displayName.localeCompare(b.displayName);
    });
  }, [allUsers, blockedUserIds, currentUser.uid, dmPartnerIds, followingIds, recipientQuery]);

  const friendRecipients = React.useMemo(
    () => eligibleRecipients.filter((u) => followingIds.has(u.uid) || dmPartnerIds.has(u.uid)),
    [dmPartnerIds, eligibleRecipients, followingIds]
  );

  const otherRecipients = React.useMemo(
    () => eligibleRecipients.filter((u) => !followingIds.has(u.uid) && !dmPartnerIds.has(u.uid)),
    [dmPartnerIds, eligibleRecipients, followingIds]
  );

  const allVisibleSelected =
    eligibleRecipients.length > 0 &&
    eligibleRecipients.every((u) => selectedRecipientIds.has(u.uid));

  const toggleSelectAllVisible = () => {
    setSelectedRecipientIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        eligibleRecipients.forEach((u) => next.delete(u.uid));
      } else {
        eligibleRecipients.forEach((u) => next.add(u.uid));
      }
      return next;
    });
  };

  const toggleRecipient = (uid: string) => {
    setSelectedRecipientIds((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const handleSendSnap = async () => {
    if (!capturedBlob || selectedRecipientIds.size === 0 || sending) return;
    const chosenUsers = allUsers.filter((u) => selectedRecipientIds.has(u.uid));
    if (chosenUsers.length === 0) return;

    setSending(true);
    setUploadProgress(0);
    setSendError('');

    try {
      const result = await sendSnapToRecipients({
        sender: currentUser,
        recipients: chosenUsers,
        mediaBlob: capturedBlob,
        mediaKind: capturedKind,
        filterId: activeFilter,
        caption,
        viewMode,
        durationSec: capturedDurationSec,
        onProgress: (pct) => setUploadProgress(pct),
      });

      setDeliverySummary(result);
      if (result.delivered.length > 0) {
        setStage('sent');
        setSelectedRecipientIds(new Set());
      } else if (result.failed.length > 0) {
        setSendError(result.failed[0].reason || 'Could not deliver snap to selected recipients.');
      }
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to send snap. Try again.');
    } finally {
      setSending(false);
    }
  };

  const handleTapFocus = (e: React.MouseEvent<HTMLDivElement>) => {
    if (stage !== 'camera' || cameraStatus !== 'ready') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setFocusRing({ x, y });
    window.setTimeout(() => setFocusRing(null), 650);
  };

  const renderRecipientRow = (u: UserPublic) => {
    const selected = selectedRecipientIds.has(u.uid);
    const isFriend = followingIds.has(u.uid);
    return (
      <button
        key={u.uid}
        type="button"
        onClick={() => toggleRecipient(u.uid)}
        className={`w-full min-h-[54px] px-3 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors ${
          selected
            ? 'bg-[var(--accent-tint)] border-[var(--accent-primary)]'
            : 'bg-[var(--hover-background)] border-[var(--border-color)] hover:bg-[var(--subtle-overlay)]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <OrbitAvatar src={u.avatarUrl} name={u.displayName} size="sm" orbitRing={selected} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="text-sm font-semibold text-[var(--text-primary)] truncate">{u.displayName}</p>
              {isFriend && (
                <span className="px-1.5 py-0.5 rounded bg-[var(--accent-tint)] text-[var(--accent-soft)] text-[10px] font-semibold shrink-0">
                  Following
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-secondary)] truncate">@{u.username}</p>
          </div>
        </div>
        <span
          className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
            selected
              ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--button-primary-text)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-card)]'
          }`}
        >
          {selected && <Check className="w-3.5 h-3.5" />}
        </span>
      </button>
    );
  };

  return (
    <div className="orbit-camera-enter space-y-4">
      {/* Header Bar */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <OrbitItCameraLogo size={36} animated />
          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-[var(--text-primary)]">
              ORBIT IT
            </h1>
            <p className="text-xs text-[var(--text-secondary)] truncate">
              {stage === 'camera' && 'Capture a moment with live planetary filters'}
              {stage === 'preview' && 'Preview your snap & pick disappearing mode'}
              {stage === 'send-to' && 'Send privately to friends (individual DMs)'}
              {stage === 'sent' && 'Snap delivered privately!'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onBackHome}
          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[var(--border-color)] text-xs font-medium text-[var(--text-body)] hover:text-[var(--text-primary)] hover:bg-[var(--subtle-overlay)] inline-flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <X className="w-4 h-4" />
          <span>Close</span>
        </button>
      </div>

      {/* STAGE 1: LIVE CAMERA VIEWFINDER */}
      {stage === 'camera' && (
        <div className="bg-[#171214] border border-[#36262B] rounded-2xl overflow-hidden shadow-lg max-w-xl mx-auto relative">
          {/* Top Camera Controls HUD */}
          <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFlashMode((f) => (f === 'off' ? 'on' : 'off'))}
                aria-label={flashMode === 'on' ? 'Turn flash off' : 'Turn flash on'}
                className={`min-h-[44px] px-3 rounded-full backdrop-blur-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  flashMode === 'on'
                    ? 'bg-[var(--accent-primary)] text-[var(--button-primary-text)]'
                    : 'bg-black/45 text-white/90 hover:bg-black/65'
                }`}
              >
                {flashMode === 'on' ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
                <span>{flashMode === 'on' ? (torchSupported ? 'Flash On' : 'Screen Flash') : 'Flash Off'}</span>
              </button>
            </div>

            {recording ? (
              <div className="px-3 py-1.5 rounded-full bg-red-600 text-white text-xs font-bold tabular-nums inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <span>
                  00:{String(recordSeconds).padStart(2, '0')} / 00:{MAX_VIDEO_SECONDS}
                </span>
              </div>
            ) : (
              <div className="px-3 py-1.5 rounded-full bg-black/45 backdrop-blur-md text-white/90 text-xs font-medium">
                {activePreset.name}
              </div>
            )}

            <button
              type="button"
              onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
              disabled={recording}
              aria-label="Switch front and rear camera"
              className="min-h-[44px] min-w-[44px] px-3 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <SwitchCamera className="w-4 h-4" />
              <span className="hidden sm:inline text-xs font-semibold">Flip</span>
            </button>
          </div>

          {/* Viewfinder Frame */}
          <div
            onClick={handleTapFocus}
            className="relative aspect-[3/4] max-h-[68vh] w-full bg-[#0E0A0C] overflow-hidden flex items-center justify-center"
          >
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              style={{
                filter: activePreset.cssFilter === 'none' ? undefined : activePreset.cssFilter,
                transform: facingMode === 'user' ? 'scaleX(-1)' : undefined,
              }}
              className={`w-full h-full object-cover transition-[filter] duration-200 ${
                cameraStatus === 'ready' ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* Filter atmospheric tint overlay in live viewfinder */}
            {cameraStatus === 'ready' && activePreset.overlayColor && (
              <div
                aria-hidden="true"
                style={{ backgroundColor: activePreset.overlayColor }}
                className="pointer-events-none absolute inset-0 mix-blend-soft-light transition-colors duration-200"
              />
            )}

            {/* Filter vignette preview */}
            {cameraStatus === 'ready' && activePreset.vignetteStrength && (
              <div
                aria-hidden="true"
                style={{
                  background: `radial-gradient(circle, transparent 48%, rgba(10,8,16,${activePreset.vignetteStrength}) 100%)`,
                }}
                className="pointer-events-none absolute inset-0"
              />
            )}

            {/* Tap to focus indicator */}
            {focusRing && (
              <div
                aria-hidden="true"
                style={{ left: focusRing.x - 24, top: focusRing.y - 24 }}
                className="pointer-events-none absolute w-12 h-12 rounded-full border-2 border-[#FBC3B6] animate-ping"
              />
            )}

            {/* Filter Switch Name Toast */}
            {filterToastName && (
              <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full bg-black/60 backdrop-blur-md text-white text-xs font-semibold tracking-wide">
                {filterToastName}
              </div>
            )}

            {/* Shutter / Screen Flash Overlays */}
            {screenFlashPulse && (
              <div aria-hidden="true" className="absolute inset-0 z-30 bg-white/95" />
            )}
            {shutterFlash && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-30 bg-white orbit-shutter-flash"
              />
            )}

            {/* Camera Starting Overlay */}
            {cameraStatus === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white/85 px-6 text-center">
                <OrbitItCameraLogo size={54} animated />
                <p className="text-sm font-medium">Opening ORBIT IT camera...</p>
              </div>
            )}

            {/* Camera Permission / Fallback Overlay */}
            {cameraStatus === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-[var(--text-primary)] px-6 text-center bg-[#1A1315]">
                <OrbitItCameraLogo size={56} animated />
                <div className="space-y-1.5 max-w-xs">
                  <p className="font-display text-base font-bold">Camera access needed</p>
                  <p className="text-xs text-white/75 leading-relaxed">{cameraError}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void startCamera(facingMode, captureMode === 'video')}
                    className="min-h-[44px] px-4 py-2 rounded-xl orbit-gradient-btn text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Retry camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fallbackInputRef.current?.click()}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[var(--text-primary)] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>Choose photo / video</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Controls Dock: 12 Filters Carousel + Mode Switch + Shutter */}
          <div className="bg-[#1F171A] px-3 pt-3 pb-4 space-y-3.5 border-t border-[var(--border-color)]">
            {/* 12 Live Filters Carousel */}
            <div
              role="listbox"
              aria-label="Camera filters"
              className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1 px-1"
            >
              {SNAP_FILTERS.map((f) => {
                const isSelected = activeFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => selectFilter(f.id)}
                    className="shrink-0 flex flex-col items-center gap-1 group min-w-[58px]"
                  >
                    <div
                      style={{
                        background: f.swatchGradient,
                        filter: f.cssFilter === 'none' ? undefined : f.cssFilter,
                      }}
                      className={`w-12 h-12 rounded-xl flex items-center justify-center transition-transform duration-150 ${
                        isSelected
                          ? 'ring-2 ring-[#FBC3B6] ring-offset-2 ring-offset-[#1F171A] scale-105'
                          : 'opacity-80 group-hover:opacity-100'
                      }`}
                    >
                      <Sparkles className="w-4 h-4 text-white/90 drop-shadow-xs" />
                    </div>
                    <span
                      className={`text-[10px] font-medium whitespace-nowrap ${
                        isSelected ? 'text-[#FBC3B6]' : 'text-white/70'
                      }`}
                    >
                      {f.name}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Capture Mode & Main Shutter Bar */}
            <div className="flex items-center justify-between gap-3 px-2">
              {/* Upload fallback button on left */}
              <button
                type="button"
                onClick={() => fallbackInputRef.current?.click()}
                disabled={recording}
                aria-label="Pick media from device"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center disabled:opacity-40"
              >
                <ImagePlus className="w-5 h-5" />
              </button>

              {/* Center Shutter + Mode Pills */}
              <div className="flex flex-col items-center gap-2.5">
                <div className="inline-flex rounded-full bg-black/40 p-0.5 border border-[var(--border-color)]">
                  <button
                    type="button"
                    disabled={recording}
                    onClick={() => setCaptureMode('photo')}
                    className={`px-3.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                      captureMode === 'photo'
                        ? 'bg-[var(--accent-primary)] text-[var(--button-primary-text)]'
                        : 'text-white/70 hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Photo</span>
                  </button>
                  <button
                    type="button"
                    disabled={recording}
                    onClick={() => setCaptureMode('video')}
                    className={`px-3.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                      captureMode === 'video'
                        ? 'bg-[var(--accent-primary)] text-[var(--button-primary-text)]'
                        : 'text-white/70 hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Video</span>
                  </button>
                </div>

                {captureMode === 'photo' ? (
                  <button
                    type="button"
                    onClick={() => void handleCapturePhoto()}
                    disabled={cameraStatus !== 'ready'}
                    aria-label="Capture photo"
                    className="w-[70px] h-[70px] rounded-full border-4 border-white p-1 flex items-center justify-center transition-transform active:scale-95 disabled:opacity-40"
                  >
                    <span className="w-full h-full rounded-full bg-gradient-to-tr from-[#EC2678] to-[#FF7EB6] shadow-inner" />
                  </button>
                ) : recording ? (
                  <button
                    type="button"
                    onClick={stopVideoRecording}
                    aria-label="Stop recording video"
                    className="w-[70px] h-[70px] rounded-full border-4 border-red-400 p-1 flex items-center justify-center transition-transform active:scale-95"
                  >
                    <span className="w-7 h-7 rounded-md bg-red-500 flex items-center justify-center text-white">
                      <Square className="w-3.5 h-3.5 fill-current" />
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStartVideoRecording}
                    disabled={cameraStatus !== 'ready'}
                    aria-label="Start recording short video"
                    className="w-[70px] h-[70px] rounded-full border-4 border-white p-1 flex items-center justify-center transition-transform active:scale-95 disabled:opacity-40"
                  >
                    <span className="w-full h-full rounded-full bg-red-500" />
                  </button>
                )}
              </div>

              {/* Right spacer / quick mode indicator */}
              <div className="min-w-[44px] flex justify-end">
                <span className="text-[11px] font-medium text-white/60 tabular-nums">
                  {captureMode === 'video' ? 'Max 30s' : '12 Filters'}
                </span>
              </div>
            </div>
          </div>

          <input
            ref={fallbackInputRef}
            type="file"
            accept="image/*,video/mp4,video/webm,video/quicktime,video/x-m4v,video/3gpp,.jpg,.jpeg,.png,.webp,.mp4,.webm,.mov,.m4v,.3gp"
            className="hidden"
            onChange={(e) => void handleFallbackFileUpload(e)}
          />
        </div>
      )}

      {/* STAGE 2: CAPTURED SNAP PREVIEW */}
      {stage === 'preview' && capturedUrl && (
        <div className="orbit-camera-enter bg-[#171214] border border-[#36262B] rounded-2xl overflow-hidden shadow-lg max-w-xl mx-auto">
          <div className="relative aspect-[3/4] max-h-[64vh] w-full bg-black flex items-center justify-center overflow-hidden">
            {capturedKind === 'image' ? (
              <img
                src={capturedUrl}
                alt="Captured snap preview"
                className="w-full h-full object-cover"
              />
            ) : (
              <video
                ref={videoPreviewRef}
                src={capturedUrl}
                playsInline
                autoPlay
                loop
                controls
                style={{
                  filter: activePreset.cssFilter === 'none' ? undefined : activePreset.cssFilter,
                }}
                className="w-full h-full object-cover"
              />
            )}

            {/* Top Preview Badges */}
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleRetake}
                className="min-h-[44px] px-3.5 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retake</span>
              </button>

              <span className="px-3 py-1.5 rounded-full bg-black/55 backdrop-blur-md text-white text-xs font-medium inline-flex items-center gap-1.5">
                {capturedKind === 'video' ? <Film className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{activePreset.name}</span>
              </span>

              <button
                type="button"
                onClick={handleDownloadPreview}
                aria-label="Save snap locally"
                className="min-h-[44px] min-w-[44px] rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md text-white flex items-center justify-center"
              >
                <Download className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="bg-[#1F171A] p-4 space-y-3 border-t border-[var(--border-color)] text-[var(--text-primary)]">
            {/* Allow tweaking filter on captured photos right inside Preview */}
            {capturedKind === 'image' && rawPhotoSourceUrl && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {SNAP_FILTERS.map((f) => {
                  const selected = activeFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setActiveFilter(f.id);
                        void reBakePhotoWithFilter(rawPhotoSourceUrl, f.id);
                      }}
                      className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                        selected
                          ? 'bg-[var(--accent-primary)] border-[#FF7EB6] text-[var(--button-primary-text)]'
                          : 'bg-white/5 border-[var(--border-strong)] text-white/75 hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {f.name}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Caption & Disappearing View Mode */}
            <input
              type="text"
              value={caption}
              maxLength={240}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add a caption to your snap..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/10 border border-[var(--border-strong)] text-sm text-white placeholder:text-white/50 focus:border-[#FF7EB6] focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="inline-flex rounded-xl bg-white/10 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('once')}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    viewMode === 'once'
                      ? 'bg-[var(--accent-primary)] text-[var(--button-primary-text)]'
                      : 'text-white/75 hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>View once</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('timed_24h')}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    viewMode === 'timed_24h'
                      ? 'bg-[var(--accent-primary)] text-[var(--button-primary-text)]'
                      : 'text-white/75 hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>24 hours</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSendError('');
                  setStage('send-to');
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-xl orbit-gradient-btn text-white text-sm font-semibold inline-flex items-center gap-2 transition-opacity"
              >
                <span>Send To</span>
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STAGE 3: MULTI-RECIPIENT SEND TO SCREEN (INDIVIDUAL PRIVATE DMs ONLY) */}
      {stage === 'send-to' && (
        <div className="orbit-sheet-up bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl overflow-hidden max-w-xl mx-auto">
          <div className="px-4 py-3.5 border-b border-[var(--border-color)] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStage('preview')}
              className="min-h-[40px] px-2.5 rounded-xl text-xs font-medium text-[var(--text-body)] hover:text-[var(--text-primary)] hover:bg-[var(--subtle-overlay-strong)] inline-flex items-center gap-1 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Preview</span>
            </button>
            <div className="text-center">
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">Send Snap To</h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Delivers privately into each friend&apos;s own DM chat
              </p>
            </div>
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              disabled={eligibleRecipients.length === 0}
              className="min-h-[40px] px-3 rounded-xl bg-[var(--accent-tint)] hover:bg-[var(--accent-primary)] text-[var(--accent-soft)] hover:text-[var(--button-primary-text)] text-xs font-semibold transition-colors disabled:opacity-40"
            >
              {allVisibleSelected ? 'Deselect All' : 'Select All'}
            </button>
          </div>

          <div className="p-4 space-y-3 border-b border-[var(--border-color)] bg-[var(--input-background)]">
            {/* Mini Snap Thumbnail Strip */}
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-color)]">
              <div className="w-12 h-14 rounded-lg overflow-hidden bg-black shrink-0 flex items-center justify-center">
                {capturedKind === 'image' && capturedUrl ? (
                  <img src={capturedUrl} alt="Snap thumbnail" className="w-full h-full object-cover" />
                ) : (
                  <Film className="w-5 h-5 text-[var(--accent-soft)]" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  {capturedKind === 'video' ? 'Video Snap' : 'Photo Snap'} · {activePreset.name}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1 mt-0.5">
                  <Eye className="w-3 h-3 text-[var(--accent-soft)]" />
                  <span>
                    {viewMode === 'once'
                      ? 'Disappears after recipient views it'
                      : 'Expires 24 hours after sending'}
                  </span>
                </p>
                {caption.trim() && (
                  <p className="text-xs text-[var(--text-primary)] truncate mt-0.5">&ldquo;{caption.trim()}&rdquo;</p>
                )}
              </div>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={recipientQuery}
                onChange={(e) => setRecipientQuery(e.target.value)}
                placeholder="Search ORBIT friends or registered users..."
                className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:bg-[var(--bg-card-elevated)] focus:border-[var(--accent-border)] focus:outline-none"
              />
            </div>
          </div>

          {/* Recipient List */}
          <div className="max-h-[46vh] overflow-y-auto p-4 space-y-4">
            {eligibleRecipients.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <Users className="w-8 h-8 text-[#FF7EB6]/50 mx-auto" />
                <p className="text-sm font-medium text-[var(--text-primary)]">No matching ORBIT users found</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {recipientQuery
                    ? 'Try another name or @username.'
                    : 'Follow people in Discover so your friends appear right here.'}
                </p>
              </div>
            ) : (
              <>
                {friendRecipients.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Friends &amp; Recent Chats ({friendRecipients.length})
                    </p>
                    <div className="space-y-2">{friendRecipients.map(renderRecipientRow)}</div>
                  </div>
                )}

                {otherRecipients.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      People on ORBIT ({otherRecipients.length})
                    </p>
                    <div className="space-y-2">{otherRecipients.map(renderRecipientRow)}</div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer Send CTA */}
          <div className="p-4 border-t border-[var(--border-color)] bg-[var(--bg-card)] space-y-2.5">
            {sendError && (
              <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
                {sendError}
              </p>
            )}

            {sending && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-[var(--accent-soft)] font-medium">
                  <span>Sending snap privately...</span>
                  <span className="tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--subtle-overlay-strong)] overflow-hidden">
                  <div
                    style={{ width: `${uploadProgress}%` }}
                    className="h-full bg-[var(--accent-primary)] transition-all duration-150"
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleSendSnap()}
              disabled={selectedRecipientIds.size === 0 || sending}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl orbit-gradient-btn text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-opacity disabled:opacity-45"
            >
              {sending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Delivering...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>
                    {selectedRecipientIds.size === 0
                      ? 'Select friends to send'
                      : `Send Snap to ${selectedRecipientIds.size} ${
                          selectedRecipientIds.size === 1 ? 'person' : 'people'
                        }`}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* STAGE 4: DELIVERY CONFIRMATION */}
      {stage === 'sent' && deliverySummary && (
        <div className="orbit-sheet-up bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-6 max-w-xl mx-auto text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-[var(--accent-tint)] border border-[var(--accent-border)] mx-auto flex items-center justify-center">
            <CheckCheck className="w-8 h-8 text-[var(--accent-soft)]" />
          </div>

          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
              Snap Sent Privately!
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Delivered individually to {deliverySummary.delivered.length}{' '}
              {deliverySummary.delivered.length === 1 ? 'conversation' : 'separate DM conversations'}.
            </p>
          </div>

          <div className="space-y-2 text-left max-h-60 overflow-y-auto">
            {deliverySummary.delivered.map(({ user, conversation }) => (
              <div
                key={user.uid}
                className="p-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--hover-background)] flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <OrbitAvatar src={user.avatarUrl} name={user.displayName} size="sm" orbitRing={false} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{user.displayName}</p>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">Delivered · @{user.username}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenConversation(conversation)}
                  className="min-h-[36px] px-3 rounded-xl bg-[var(--accent-tint)] border border-[var(--accent-border)] hover:bg-[var(--accent-primary)] text-xs font-semibold text-[var(--accent-soft)] hover:text-[var(--button-primary-text)] shrink-0 transition-colors"
                >
                  Open Chat
                </button>
              </div>
            ))}

            {deliverySummary.failed.map(({ user, reason }) => (
              <div
                key={user.uid}
                className="p-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-rose-200 truncate">{user.displayName}</p>
                  <p className="text-[11px] text-rose-400">{reason}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleRetake}
              className="min-h-[44px] px-5 py-2.5 rounded-xl orbit-gradient-btn text-white text-sm font-semibold inline-flex items-center gap-2 transition-opacity"
            >
              <Camera className="w-4 h-4" />
              <span>Snap Another</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (deliverySummary.delivered[0]) {
                  onOpenConversation(deliverySummary.delivered[0].conversation);
                } else {
                  onBackHome();
                }
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--hover-background)] hover:bg-[var(--subtle-overlay-strong)] text-sm font-medium text-[var(--text-primary)] transition-colors"
            >
              Go to Messages
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
