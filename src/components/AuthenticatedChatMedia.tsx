import React from 'react';
import {
  AlertCircle,
  Download,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Loader2,
  Pause,
  Play,
  RefreshCw,
} from 'lucide-react';
import {
  downloadChatMedia,
  fetchAuthorizedChatMediaUrl,
  formatFileSize,
} from '../lib/media';

function useAuthorizedMedia(mediaUrl: string | undefined) {
  const [resolvedUrl, setResolvedUrl] = React.useState<string>('');
  const [loading, setLoading] = React.useState(Boolean(mediaUrl));
  const [error, setError] = React.useState('');
  const [retryCount, setRetryCount] = React.useState(0);

  React.useEffect(() => {
    if (!mediaUrl) {
      setResolvedUrl('');
      setLoading(false);
      setError('');
      return;
    }
    if (!mediaUrl.startsWith('/api/chat-media/')) {
      setResolvedUrl(mediaUrl);
      setLoading(false);
      setError('');
      return;
    }

    let active = true;
    setLoading(true);
    setError('');
    void fetchAuthorizedChatMediaUrl(mediaUrl, retryCount > 0)
      .then((blobUrl) => {
        if (!active) return;
        setResolvedUrl(blobUrl);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load attachment');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mediaUrl, retryCount]);

  return {
    resolvedUrl,
    loading,
    error,
    retry: () => setRetryCount((c) => c + 1),
  };
}

export function AuthenticatedChatImage({
  mediaUrl,
  alt,
  className = 'max-h-72 w-auto rounded-xl object-cover',
  onOpenPreview,
}: {
  mediaUrl: string;
  alt: string;
  className?: string;
  onOpenPreview?: (resolvedUrl: string) => void;
}) {
  const { resolvedUrl, loading, error, retry } = useAuthorizedMedia(mediaUrl);

  if (loading) {
    return (
      <div className="w-52 h-40 rounded-xl bg-[var(--subtle-overlay-strong)] flex items-center justify-center">
        <Loader2 className="w-5 h-5 text-[var(--accent-soft)] animate-spin" />
      </div>
    );
  }

  if (error || !resolvedUrl) {
    return (
      <button
        type="button"
        onClick={retry}
        className="px-3 py-2 rounded-xl bg-[var(--subtle-overlay-strong)] text-[var(--text-primary)] text-xs flex items-center gap-1.5"
      >
        <AlertCircle className="w-4 h-4 text-[var(--accent-soft)]" />
        <span>Retry image</span>
        <RefreshCw className="w-3 h-3" />
      </button>
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      onClick={() => onOpenPreview?.(resolvedUrl)}
      className={`${className} ${onOpenPreview ? 'cursor-zoom-in' : ''}`}
    />
  );
}

export function AuthenticatedChatVideo({
  mediaUrl,
  className = 'max-h-72 w-full max-w-xs rounded-xl bg-black',
}: {
  mediaUrl: string;
  className?: string;
}) {
  const { resolvedUrl, loading, error, retry } = useAuthorizedMedia(mediaUrl);

  if (loading) {
    return (
      <div className="w-60 h-40 rounded-xl bg-[var(--bg-sidebar)] flex items-center justify-center">
        <Loader2 className="w-5 h-5 text-[var(--accent-soft)] animate-spin" />
      </div>
    );
  }

  if (error || !resolvedUrl) {
    return (
      <button
        type="button"
        onClick={retry}
        className="px-3 py-2 rounded-xl bg-black/10 text-xs flex items-center gap-1.5"
      >
        <AlertCircle className="w-4 h-4" />
        <span>Retry video</span>
      </button>
    );
  }

  return <video src={resolvedUrl} controls playsInline className={className} />;
}

function formatAudioClock(sec: number): string {
  const clean = Math.max(0, Math.floor(sec));
  const m = Math.floor(clean / 60);
  const s = clean % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

const WAVE_BARS = [35, 65, 50, 85, 45, 95, 60, 40, 80, 70, 55, 90, 48, 72, 60, 40, 78, 52];

export function AuthenticatedVoicePlayer({
  mediaUrl,
  durationSec = 0,
  fileName = 'voice-message.webm',
  mine = false,
}: {
  mediaUrl: string;
  durationSec?: number;
  fileName?: string;
  mine?: boolean;
}) {
  const { resolvedUrl, loading, error, retry } = useAuthorizedMedia(mediaUrl);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [totalDuration, setTotalDuration] = React.useState(durationSec);
  const [rate, setRate] = React.useState<1 | 1.5 | 2>(1);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !resolvedUrl) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    }
  };

  const cycleRate = () => {
    const next: 1 | 1.5 | 2 = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const progress = totalDuration > 0 ? Math.min(1, currentTime / totalDuration) : 0;

  if (error) {
    return (
      <button
        type="button"
        onClick={retry}
        className="px-3 py-1.5 rounded-lg bg-black/10 text-xs flex items-center gap-1.5"
      >
        <AlertCircle className="w-3.5 h-3.5" />
        <span>Retry voice note</span>
      </button>
    );
  }

  return (
    <div className="flex items-center gap-2.5 min-w-[210px] sm:min-w-[240px]">
      {resolvedUrl && (
        <audio
          ref={audioRef}
          src={resolvedUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setTotalDuration(Math.round(d));
          }}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onEnded={() => {
            setPlaying(false);
            setCurrentTime(0);
          }}
        />
      )}
      <button
        type="button"
        disabled={loading || !resolvedUrl}
        onClick={() => void togglePlay()}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
          mine
            ? 'bg-white/20 hover:bg-white/30 text-white'
            : 'bg-[var(--accent-tint)] hover:bg-[var(--accent-primary)] text-[var(--accent-soft)] hover:text-[var(--button-primary-text)]'
        }`}
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : playing ? (
          <Pause className="w-4 h-4" />
        ) : (
          <Play className="w-4 h-4 ml-0.5" />
        )}
      </button>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-0.5 h-6">
          {WAVE_BARS.map((height, idx) => {
            const active = idx / WAVE_BARS.length <= progress;
            return (
              <span
                key={idx}
                className={`w-1 rounded-full transition-colors ${
                  mine
                    ? active
                      ? 'bg-white'
                      : 'bg-white/40'
                    : active
                      ? 'bg-[#FF7EB6]'
                      : 'bg-white/20'
                }`}
                style={{ height: `${Math.round((height / 100) * 20) + 4}px` }}
              />
            );
          })}
        </div>
        <div
          className={`flex items-center justify-between text-[10px] tabular-nums mt-0.5 ${
            mine ? 'text-white/80' : 'text-[var(--text-secondary)]'
          }`}
        >
          <span>{formatAudioClock(playing ? currentTime : totalDuration)}</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={cycleRate}
              className={`px-1 rounded font-semibold ${
                mine ? 'bg-white/15 hover:bg-white/25' : 'bg-[var(--subtle-overlay-strong)] hover:bg-[var(--accent-tint-strong)] text-[var(--text-primary)]'
              }`}
            >
              {rate}x
            </button>
            <button
              type="button"
              aria-label="Download voice message"
              onClick={() => void downloadChatMedia(mediaUrl, fileName)}
              className="hover:opacity-80"
            >
              <Download className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AuthenticatedDocumentCard({
  mediaUrl,
  fileName = 'document',
  fileSize = 0,
  mimeType = '',
  mine = false,
}: {
  mediaUrl: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  mine?: boolean;
}) {
  const [downloading, setDownloading] = React.useState(false);
  const [err, setErr] = React.useState('');

  const lower = fileName.toLowerCase();
  const isSheet = lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv');
  const isArchive = lower.endsWith('.zip');
  const DocIcon = isSheet ? FileSpreadsheet : isArchive ? FileArchive : FileText;
  const extLabel = fileName.includes('.')
    ? fileName.split('.').pop()!.toUpperCase()
    : mimeType.split('/')[1]?.toUpperCase() || 'FILE';

  const handleDownload = async () => {
    setDownloading(true);
    setErr('');
    try {
      await downloadChatMedia(mediaUrl, fileName);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Download failed');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-1">
      <div
        className={`flex items-center gap-2.5 p-2.5 rounded-xl border ${
          mine
            ? 'bg-white/15 border-[var(--border-strong)] text-[var(--text-primary)]'
            : 'bg-[var(--bg-card-elevated)] border-[var(--border-color)] text-[var(--text-primary)]'
        } min-w-[200px] max-w-[270px]`}
      >
        <div
          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
            mine ? 'bg-white/20 text-[var(--text-primary)]' : 'bg-[var(--accent-tint)] text-[var(--accent-soft)]'
          }`}
        >
          <DocIcon className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold truncate">{fileName}</p>
          <p className={`text-[10px] ${mine ? 'text-white/75' : 'text-[var(--text-secondary)]'}`}>
            {extLabel} · {formatFileSize(fileSize)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleDownload()}
          disabled={downloading}
          title="Download file"
          aria-label={`Download ${fileName}`}
          className={`p-2 rounded-lg shrink-0 transition-colors ${
            mine
              ? 'hover:bg-white/20 text-white'
              : 'hover:bg-[var(--accent-tint-strong)] text-[var(--accent-soft)]'
          }`}
        >
          {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
        </button>
      </div>
      {err && <p className="text-[10px] text-rose-400">{err}</p>}
    </div>
  );
}
