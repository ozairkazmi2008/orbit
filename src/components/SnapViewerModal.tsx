import React from 'react';
import {
  AlertTriangle,
  Ban,
  Clock,
  Eye,
  Flag,
  Flame,
  Loader2,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { fetchAuthorizedChatMediaUrl } from '../lib/media';
import {
  blockUser,
  expireSnapMessage,
  markSnapOpened,
  reportSnapScreenshot,
} from '../lib/orbitApi';
import { getSnapFilterPreset } from '../lib/snapFilters';
import type { Message, UserPublic } from '../types/orbit';
import { OrbitAvatar } from './OrbitBrand';

interface SnapViewerModalProps {
  open: boolean;
  conversationId: string;
  message: Message | null;
  currentUser: UserPublic;
  senderName: string;
  senderAvatar: string;
  onClose: () => void;
  onReportSnap: (msg: Message) => void;
}

export function SnapViewerModal({
  open,
  conversationId,
  message,
  currentUser,
  senderName,
  senderAvatar,
  onClose,
  onReportSnap,
}: SnapViewerModalProps) {
  const [resolvedUrl, setResolvedUrl] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState('');
  const [remainingSec, setRemainingSec] = React.useState(0);
  const [screenshotNoticed, setScreenshotNoticed] = React.useState(false);
  const [blocking, setBlocking] = React.useState(false);
  const [blockedDone, setBlockedDone] = React.useState(false);

  const markedOpenedRef = React.useRef(false);
  const expiredSentRef = React.useRef(false);
  const screenshotReportedRef = React.useRef(false);
  const closeCalledRef = React.useRef(false);

  const isRecipient = Boolean(message && message.senderId !== currentUser.uid);
  const isViewOnce = (message?.snapViewMode || 'once') === 'once';
  const preset = React.useMemo(
    () => getSnapFilterPreset(message?.snapFilter),
    [message?.snapFilter]
  );

  const finalizeClose = React.useCallback(async () => {
    if (closeCalledRef.current) return;
    closeCalledRef.current = true;

    if (message && isRecipient && isViewOnce && !expiredSentRef.current) {
      expiredSentRef.current = true;
      await expireSnapMessage(conversationId, message);
    }
    onClose();
  }, [conversationId, isRecipient, isViewOnce, message, onClose]);

  // Load authorized snap media & mark opened when modal opens
  React.useEffect(() => {
    if (!open || !message) {
      setResolvedUrl('');
      setLoadError('');
      setRemainingSec(0);
      setScreenshotNoticed(false);
      setBlockedDone(false);
      markedOpenedRef.current = false;
      expiredSentRef.current = false;
      screenshotReportedRef.current = false;
      closeCalledRef.current = false;
      return;
    }

    const timeExpired =
      Boolean(message.snapExpiresAt) &&
      typeof message.snapExpiresAt?.toMillis === 'function' &&
      message.snapExpiresAt.toMillis() <= Date.now();

    if (message.snapExpired || !message.mediaUrl || timeExpired) {
      setLoadError('This Snap has expired and is no longer available.');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError('');
    const totalSec =
      message.snapDurationSec && message.snapDurationSec > 0
        ? message.snapDurationSec
        : message.snapMediaKind === 'video'
          ? 15
          : 10;
    setRemainingSec(totalSec);

    void fetchAuthorizedChatMediaUrl(message.mediaUrl, true)
      .then((objUrl) => {
        if (cancelled) return;
        setResolvedUrl(objUrl);
        setLoading(false);

        if (isRecipient && !markedOpenedRef.current) {
          markedOpenedRef.current = true;
          void markSnapOpened(conversationId, message, currentUser.uid);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError('This Snap has already been opened or expired.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, message, conversationId, currentUser.uid, isRecipient]);

  // Countdown timer for photo snaps (and auto-close when expired in view-once mode)
  React.useEffect(() => {
    if (!open || !message || !resolvedUrl || loading || loadError) return;
    if (message.snapMediaKind === 'video') return; // Video closes on ended or manual close

    const timer = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void finalizeClose();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [open, message, resolvedUrl, loading, loadError, finalizeClose]);

  // Screenshot / screen-capture attempt detection while viewing a received Snap
  React.useEffect(() => {
    if (!open || !message || !isRecipient || !resolvedUrl) return;

    const triggerScreenshotReport = () => {
      setScreenshotNoticed(true);
      if (!screenshotReportedRef.current) {
        screenshotReportedRef.current = true;
        void reportSnapScreenshot(conversationId, message, currentUser);
      }
    };

    const handleKey = (e: KeyboardEvent) => {
      const key = (e.key || '').toLowerCase();
      const isPrintScreen = key === 'printscreen';
      const isMacShot = e.metaKey && e.shiftKey && ['3', '4', '5'].includes(key);
      const isWinSnip = (e.metaKey || e.ctrlKey) && e.shiftKey && key === 's';
      if (isPrintScreen || isMacShot || isWinSnip) {
        triggerScreenshotReport();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        triggerScreenshotReport();
      }
    };

    const handleBlur = () => {
      triggerScreenshotReport();
    };

    window.addEventListener('keydown', handleKey);
    window.addEventListener('keyup', handleKey);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('keyup', handleKey);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
    };
  }, [open, message, isRecipient, resolvedUrl, conversationId, currentUser]);

  if (!open || !message) return null;

  const totalDur =
    message.snapDurationSec && message.snapDurationSec > 0
      ? message.snapDurationSec
      : message.snapMediaKind === 'video'
        ? 15
        : 10;
  const pct = totalDur > 0 ? Math.max(0, Math.min(100, (remainingSec / totalDur) * 100)) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Private ORBIT IT Snap Viewer"
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex items-center justify-center p-2 sm:p-6"
    >
      <div className="orbit-camera-enter relative w-full max-w-md bg-[var(--bg-card)] border border-[var(--border-strong)] rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Top Countdown Progress Bar */}
        {resolvedUrl && message.snapMediaKind !== 'video' && (
          <div className="h-1 w-full bg-white/15">
            <div
              style={{ width: `${pct}%` }}
              className="h-full bg-[#FF7EB6] transition-all duration-1000 linear"
            />
          </div>
        )}

        {/* Top Sender Header */}
        <div className="px-4 py-3 flex items-center justify-between gap-2 bg-black/40 border-b border-[var(--border-color)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <OrbitAvatar src={senderAvatar} name={senderName} size="sm" orbitRing={false} />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{senderName}</p>
              <p className="text-[11px] text-white/70 inline-flex items-center gap-1">
                {isViewOnce ? (
                  <>
                    <Flame className="w-3 h-3 text-[#FBC3B6]" />
                    <span>Disappears after viewing</span>
                  </>
                ) : (
                  <>
                    <Clock className="w-3 h-3 text-[#FBC3B6]" />
                    <span>24h Snap</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {resolvedUrl && message.snapMediaKind !== 'video' && (
              <span className="px-2 py-1 rounded-full bg-white/10 text-[var(--text-primary)] text-[11px] font-semibold tabular-nums">
                {remainingSec}s
              </span>
            )}
            <button
              type="button"
              onClick={() => void finalizeClose()}
              aria-label="Close snap viewer"
              className="min-h-[40px] min-w-[40px] rounded-full bg-white/10 hover:bg-white/20 text-[var(--text-primary)] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Screenshot Alert Banner */}
        {screenshotNoticed && (
          <div className="px-4 py-2 bg-amber-500/20 border-b border-amber-400/30 text-amber-200 text-xs font-medium flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>Screenshot / capture detected — sender notified.</span>
          </div>
        )}

        {/* Media Viewport */}
        <div
          className="relative flex-1 min-h-[340px] bg-black flex items-center justify-center overflow-hidden select-none"
          onContextMenu={(e) => e.preventDefault()}
        >
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-white/80">
              <Loader2 className="w-6 h-6 animate-spin text-[#F59B8C]" />
              <p className="text-xs">Decrypting private snap...</p>
            </div>
          ) : loadError ? (
            <div className="px-6 py-12 text-center space-y-3 text-white/85">
              <AlertTriangle className="w-9 h-9 text-[#F59B8C] mx-auto" />
              <p className="text-sm font-semibold">{loadError}</p>
              <button
                type="button"
                onClick={() => void finalizeClose()}
                className="min-h-[40px] px-4 py-2 rounded-xl orbit-gradient-btn text-white text-xs font-semibold"
              >
                Back to chat
              </button>
            </div>
          ) : resolvedUrl ? (
            <>
              {message.snapMediaKind === 'video' ? (
                <video
                  src={resolvedUrl}
                  autoPlay
                  playsInline
                  controls
                  controlsList="nodownload"
                  onEnded={() => {
                    if (isRecipient && isViewOnce) {
                      void finalizeClose();
                    }
                  }}
                  style={{
                    filter: preset.cssFilter === 'none' ? undefined : preset.cssFilter,
                  }}
                  className="w-full h-full max-h-[65vh] object-contain"
                />
              ) : (
                <img
                  src={resolvedUrl}
                  alt="Private ORBIT IT Snap"
                  draggable={false}
                  className="w-full h-full max-h-[65vh] object-contain"
                />
              )}

              {/* Filter badge */}
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/55 text-white/90 text-[11px] font-medium inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#FBC3B6]" />
                <span>{preset.name}</span>
              </div>

              {/* Caption Banner */}
              {message.text && (
                <div className="absolute bottom-4 left-4 right-4 px-4 py-2.5 rounded-xl bg-black/65 backdrop-blur-md text-white text-sm text-center">
                  {message.text}
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Footer Safety & Status Bar */}
        <div className="px-4 py-3 bg-[var(--hover-background)] border-t border-[var(--border-color)] flex items-center justify-between gap-2 text-xs text-white/75">
          <div className="inline-flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-[var(--accent-soft)]" />
            <span>
              {isRecipient
                ? isViewOnce
                  ? 'Closing deletes this snap'
                  : 'Private 24h snap'
                : (message.snapOpenedBy || []).some((u) => u !== currentUser.uid)
                  ? 'Opened by recipient'
                  : 'Waiting to be opened'}
            </span>
          </div>

          {isRecipient && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onReportSnap(message)}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/90 inline-flex items-center gap-1"
              >
                <Flag className="w-3 h-3" />
                <span>Report</span>
              </button>
              <button
                type="button"
                disabled={blocking || blockedDone}
                onClick={async () => {
                  setBlocking(true);
                  try {
                    await blockUser(currentUser.uid, message.senderId);
                    setBlockedDone(true);
                    await finalizeClose();
                  } finally {
                    setBlocking(false);
                  }
                }}
                className="px-2.5 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-200 inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Ban className="w-3 h-3" />
                <span>{blockedDone ? 'Blocked' : 'Block'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
