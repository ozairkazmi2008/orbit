import React from 'react';
import {
  Bell,
  Bookmark,
  Check,
  Compass,
  Heart,
  Home,
  Image as ImageIcon,
  Lock,
  MessageCircle,
  Monitor,
  PenSquare,
  Search,
  Send,
  Settings,
  Share2,
  Shield,
  Smartphone,
  Smile,
  User,
  X,
} from 'lucide-react';
import {
  computeThemeCssVars,
  DEFAULT_SMART_SETTINGS,
  type ThemeColors,
  type ThemeDefinition,
  type ThemeStyleOptions,
} from '../../lib/themeEngine';

type PreviewScreen =
  | 'home'
  | 'profile'
  | 'explore'
  | 'messages'
  | 'notifications'
  | 'settings'
  | 'compose';

const PREVIEW_SCREENS: { id: PreviewScreen; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home Feed', icon: Home },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'messages', label: 'Messages', icon: MessageCircle },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'compose', label: 'Create Post', icon: PenSquare },
];

interface ThemeLivePreviewModalProps {
  theme: ThemeDefinition;
  colorsOverride?: Partial<ThemeColors>;
  styleOverride?: Partial<ThemeStyleOptions>;
  isActive: boolean;
  isLocked?: boolean;
  lockLabel?: string;
  onApply: () => void;
  onClose: () => void;
}

export function ThemeLivePreviewModal({
  theme,
  colorsOverride,
  styleOverride,
  isActive,
  isLocked = false,
  lockLabel,
  onApply,
  onClose,
}: ThemeLivePreviewModalProps) {
  const [screen, setScreen] = React.useState<PreviewScreen>('home');
  const [device, setDevice] = React.useState<'desktop' | 'mobile'>('desktop');
  const [likedPost, setLikedPost] = React.useState(true);
  const [draftText, setDraftText] = React.useState('Testing the new atmosphere across my feed. Every card, button, and border adapts instantaneously.');
  const [togglePrivate, setTogglePrivate] = React.useState(false);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const scopedVars = React.useMemo(
    () =>
      computeThemeCssVars(
        theme,
        colorsOverride || {},
        styleOverride || {},
        DEFAULT_SMART_SETTINGS
      ) as React.CSSProperties,
    [theme, colorsOverride, styleOverride]
  );

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-md flex items-center justify-center p-2 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Live preview for ${theme.name}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[94vh] flex flex-col rounded-2xl overflow-hidden bg-[#0D0F16] border border-white/10 shadow-2xl orbit-modal-zoom"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Preview Studio Top Bar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 bg-[#0F111A] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-[#98A0B3]">
              <span>Live Preview</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{theme.isCustom ? 'Custom Theme' : theme.isDark ? 'Dark Theme' : 'Light Theme'}</span>
            </div>
            <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
              {theme.name}
            </h2>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Desktop / Mobile preview switch */}
            <div className="hidden sm:flex items-center gap-0.5 p-0.5 rounded-lg bg-white/[0.06] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setDevice('desktop')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                  device === 'desktop' ? 'bg-white/15 text-white' : 'text-[#98A0B3] hover:text-white'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setDevice('mobile')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                  device === 'mobile' ? 'bg-white/15 text-white' : 'text-[#98A0B3] hover:text-white'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                Mobile
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-xs font-medium text-white whitespace-nowrap transition-colors"
            >
              Return to Current Theme
            </button>

            <button
              type="button"
              onClick={onApply}
              className="px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-transform active:scale-95"
              style={
                isLocked
                  ? {
                      backgroundColor: 'rgba(255, 255, 255, 0.08)',
                      color: '#FCD34D',
                      border: '1px solid rgba(251, 191, 36, 0.35)',
                    }
                  : {
                      background: String(scopedVars['--gradient-primary' as keyof React.CSSProperties] || theme.colors.buttonPrimary),
                      color: String(scopedVars['--button-primary-text' as keyof React.CSSProperties] || '#FFFFFF'),
                      boxShadow: String(scopedVars['--button-shadow' as keyof React.CSSProperties] || 'none'),
                    }
              }
            >
              {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
              {isActive ? 'Currently Active' : isLocked ? (lockLabel || 'Locked') : 'Apply Theme'}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cancel Preview"
              className="p-2 rounded-lg text-[#98A0B3] hover:text-white hover:bg-white/[0.08] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Screen Selector Bar */}
        <div className="px-4 py-2 border-b border-white/[0.08] bg-[#0B0D14] flex items-center gap-1 overflow-x-auto no-scrollbar">
          {PREVIEW_SCREENS.map((item) => {
            const Icon = item.icon;
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setScreen(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-white/15 text-white'
                    : 'text-[#98A0B3] hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Scoped App Preview Canvas */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-[#07080C] flex justify-center">
          <div
            style={{
              ...scopedVars,
              backgroundColor: 'var(--bg-primary)',
              backgroundImage: 'var(--bg-effect-layer)',
              backgroundSize: 'cover',
              color: 'var(--text-primary)',
              borderColor: 'var(--border-color)',
            }}
            className={`w-full transition-all duration-300 border overflow-hidden flex ${
              device === 'mobile' ? 'max-w-[390px] rounded-[28px] min-h-[600px]' : 'rounded-2xl min-h-[520px]'
            }`}
          >
            {/* Preview Sidebar (desktop mode) */}
            {device === 'desktop' && (
              <aside
                style={{
                  backgroundColor: 'var(--bg-sidebar)',
                  borderColor: 'var(--border-color)',
                }}
                className="hidden md:flex w-52 shrink-0 flex-col justify-between p-4 border-r"
              >
                <div className="space-y-4">
                  <div className="flex items-center gap-2.5 px-2">
                    <div
                      className="w-7 h-7 rounded-full shrink-0"
                      style={{ background: 'var(--gradient-primary)', boxShadow: 'var(--accent-glow)' }}
                    />
                    <span className="font-display font-extrabold tracking-tight text-sm" style={{ color: 'var(--text-primary)' }}>
                      ORBIT
                    </span>
                  </div>

                  <nav className="space-y-1">
                    {PREVIEW_SCREENS.slice(0, 6).map((item) => {
                      const Icon = item.icon;
                      const active = screen === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setScreen(item.id)}
                          style={{
                            backgroundColor: active ? 'var(--accent-tint)' : 'transparent',
                            color: active ? 'var(--accent-soft)' : 'var(--text-secondary)',
                            borderRadius: 'var(--control-radius)',
                          }}
                          className="w-full px-3 py-2 text-xs font-medium flex items-center gap-2.5 transition-colors text-left"
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </nav>

                  <button
                    type="button"
                    onClick={() => setScreen('compose')}
                    style={{
                      background: 'var(--gradient-primary)',
                      color: 'var(--button-primary-text)',
                      boxShadow: 'var(--button-shadow)',
                      borderRadius: 'var(--control-radius)',
                    }}
                    className="w-full py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <PenSquare className="w-3.5 h-3.5" />
                    Share Thought
                  </button>
                </div>

                <div
                  className="pt-3 border-t flex items-center gap-2.5"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div
                    className="w-8 h-8 rounded-full shrink-0"
                    style={{ background: 'var(--gradient-primary)' }}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      Maya Lin
                    </p>
                    <p className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                      @mayalin
                    </p>
                  </div>
                </div>
              </aside>
            )}

            {/* Preview Main Screen */}
            <div className="flex-1 min-w-0 p-4 sm:p-5 overflow-y-auto space-y-4">
              {screen === 'home' && (
                <>
                  <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                    {['You', 'Elena', 'Devon', 'Sora', 'Noah'].map((name, i) => (
                      <div key={name} className="flex flex-col items-center gap-1 shrink-0">
                        <div
                          className="w-11 h-11 rounded-full p-0.5"
                          style={{
                            background: i === 0 ? 'var(--border-color)' : 'var(--gradient-primary)',
                          }}
                        >
                          <div
                            className="w-full h-full rounded-full flex items-center justify-center text-xs font-bold"
                            style={{
                              backgroundColor: 'var(--bg-card)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            {name[0]}
                          </div>
                        </div>
                        <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          {name}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Composer teaser */}
                  <div
                    className="p-4 border flex items-center gap-3"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--card-radius)',
                      boxShadow: 'var(--card-shadow)',
                      backdropFilter: 'var(--card-backdrop)',
                    }}
                  >
                    <div className="w-9 h-9 rounded-full shrink-0" style={{ background: 'var(--gradient-primary)' }} />
                    <button
                      type="button"
                      onClick={() => setScreen('compose')}
                      className="flex-1 text-left px-3.5 py-2 text-xs border"
                      style={{
                        backgroundColor: 'var(--input-background)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                        borderRadius: 'var(--control-radius)',
                      }}
                    >
                      What&apos;s on your mind today?
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreen('compose')}
                      style={{
                        background: 'var(--gradient-primary)',
                        color: 'var(--button-primary-text)',
                        borderRadius: 'var(--control-radius)',
                      }}
                      className="px-3.5 py-2 text-xs font-semibold shrink-0"
                    >
                      Post
                    </button>
                  </div>

                  {/* Social Post Card */}
                  <article
                    className="p-4 border space-y-3"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--card-radius)',
                      boxShadow: 'var(--card-shadow)',
                      backdropFilter: 'var(--card-backdrop)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold" style={{ backgroundColor: 'var(--accent-tint)', color: 'var(--accent-soft)' }}>
                          ER
                        </div>
                        <div>
                          <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                            Elena Rivera
                          </p>
                          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                            @elena · 12m ago · Public
                          </p>
                        </div>
                      </div>
                      <span
                        className="text-xs font-semibold"
                        style={{ color: 'var(--accent-soft)' }}
                      >
                        Following
                      </span>
                    </div>

                    <p className="text-sm leading-relaxed" style={{ color: 'var(--text-body)' }}>
                      Switched my workspace to <strong style={{ color: 'var(--text-primary)' }}>{theme.name}</strong> and the balance between background canvas, card surfaces, and accent controls feels effortless.
                    </p>

                    <div
                      className="h-36 rounded-xl relative overflow-hidden flex items-end p-4 border"
                      style={{
                        background: `linear-gradient(125deg, var(--accent-tint-strong) 0%, var(--bg-secondary) 100%)`,
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div>
                        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          Design Notes
                        </p>
                        <p className="font-display text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                          Cohesive Contrast Across Every Surface
                        </p>
                      </div>
                    </div>

                    <div
                      className="pt-2 border-t flex items-center justify-between text-xs"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => setLikedPost((v) => !v)}
                          className="inline-flex items-center gap-1.5 font-medium"
                          style={{ color: likedPost ? 'var(--accent-primary)' : 'var(--text-secondary)' }}
                        >
                          <Heart className="w-4 h-4" fill={likedPost ? 'currentColor' : 'none'} />
                          <span className="tabular-nums">{likedPost ? 148 : 147}</span>
                        </button>
                        <span className="inline-flex items-center gap-1.5">
                          <MessageCircle className="w-4 h-4" />
                          <span className="tabular-nums">24</span>
                        </span>
                        <Share2 className="w-4 h-4" />
                      </div>
                      <Bookmark className="w-4 h-4" />
                    </div>
                  </article>
                </>
              )}

              {screen === 'profile' && (
                <div
                  className="border overflow-hidden"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--card-radius)',
                    boxShadow: 'var(--card-shadow)',
                  }}
                >
                  <div
                    className="h-28 w-full"
                    style={{
                      background: 'linear-gradient(125deg, var(--accent-primary) 0%, var(--accent-secondary) 55%, var(--bg-secondary) 100%)',
                    }}
                  />
                  <div className="px-5 pb-5">
                    <div className="flex flex-wrap items-end justify-between gap-3 -mt-9 mb-3">
                      <div
                        className="w-18 h-18 rounded-full border-4 flex items-center justify-center font-display text-xl font-bold"
                        style={{
                          background: 'var(--gradient-primary)',
                          color: 'var(--button-primary-text)',
                          borderColor: 'var(--bg-card)',
                        }}
                      >
                        ML
                      </div>
                      <button
                        type="button"
                        style={{
                          backgroundColor: 'var(--button-secondary)',
                          color: 'var(--text-primary)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--control-radius)',
                        }}
                        className="px-4 py-2 border text-xs font-semibold"
                      >
                        Edit Profile
                      </button>
                    </div>
                    <h3 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                      Maya Lin
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      @mayalin · Product Designer
                    </p>
                    <p className="text-sm mt-2" style={{ color: 'var(--text-body)' }}>
                      Collecting quiet interfaces, typography systems, and late-night photography.
                    </p>
                    <div className="flex items-center gap-5 mt-4 text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      <span><strong style={{ color: 'var(--text-primary)' }}>428</strong> Posts</span>
                      <span><strong style={{ color: 'var(--text-primary)' }}>1.8k</strong> Followers</span>
                      <span><strong style={{ color: 'var(--text-primary)' }}>312</strong> Following</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 mt-5">
                      {[1, 2, 3].map((i) => (
                        <div
                          key={i}
                          className="h-24 rounded-xl border"
                          style={{
                            backgroundColor: 'var(--bg-secondary)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {screen === 'explore' && (
                <div className="space-y-4">
                  <div
                    className="px-3.5 py-2.5 border flex items-center gap-2.5"
                    style={{
                      backgroundColor: 'var(--input-background)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--control-radius)',
                    }}
                  >
                    <Search className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
                    <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      Search people, discussions, and communities
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {['Photography Circle', 'Minimalist Living', 'Late Night Music', 'Indie Builders'].map((title) => (
                      <div
                        key={title}
                        className="p-4 border space-y-2"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--card-radius)',
                          boxShadow: 'var(--card-shadow)',
                        }}
                      >
                        <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {title}
                        </p>
                        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          Active community · Updated today
                        </p>
                        <button
                          type="button"
                          className="px-3 py-1.5 text-xs font-semibold border"
                          style={{
                            backgroundColor: 'var(--accent-tint)',
                            borderColor: 'var(--accent-border)',
                            color: 'var(--accent-soft)',
                            borderRadius: 'var(--control-radius)',
                          }}
                        >
                          Join Circle
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {screen === 'messages' && (
                <div
                  className="border overflow-hidden flex flex-col h-[420px]"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--card-radius)',
                  }}
                >
                  <div className="px-4 py-3 border-b flex items-center gap-2.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-secondary)' }}>
                    <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold" style={{ background: 'var(--gradient-primary)', color: 'var(--button-primary-text)' }}>
                      DK
                    </div>
                    <div>
                      <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>Devon Kim</p>
                      <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>Active conversation</p>
                    </div>
                  </div>
                  <div className="flex-1 p-4 space-y-3 overflow-y-auto">
                    <div
                      className="max-w-[78%] px-3.5 py-2.5 rounded-2xl text-xs"
                      style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                    >
                      Wait, did you just switch themes without reloading the chat?
                    </div>
                    <div
                      className="max-w-[78%] ml-auto px-3.5 py-2.5 rounded-2xl text-xs"
                      style={{
                        background: 'var(--gradient-primary)',
                        color: 'var(--button-primary-text)',
                      }}
                    >
                      Yes! Every surface, message bubble, and border updated right away.
                    </div>
                    <div
                      className="max-w-[78%] px-3.5 py-2.5 rounded-2xl text-xs"
                      style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                    >
                      The contrast looks genuinely crisp.
                    </div>
                  </div>
                  <div className="p-3 border-t flex items-center gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div
                      className="flex-1 px-3 py-2 text-xs border"
                      style={{
                        backgroundColor: 'var(--input-background)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-secondary)',
                        borderRadius: 'var(--control-radius)',
                      }}
                    >
                      Write a message...
                    </div>
                    <button
                      type="button"
                      className="p-2"
                      style={{
                        background: 'var(--gradient-primary)',
                        color: 'var(--button-primary-text)',
                        borderRadius: 'var(--control-radius)',
                      }}
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {screen === 'notifications' && (
                <div className="space-y-2.5">
                  {[
                    { who: 'Elena Rivera', action: 'liked your photo post', time: '3m ago' },
                    { who: 'Devon Kim', action: 'sent you a message', time: '14m ago' },
                    { who: 'Sora Takahashi', action: 'started following you', time: '1h ago' },
                    { who: 'Noah Patel', action: 'commented in Photography Circle', time: '2h ago' },
                  ].map((n) => (
                    <div
                      key={n.who}
                      className="p-3.5 border flex items-center justify-between gap-3"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--card-radius)',
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-bold" style={{ backgroundColor: 'var(--accent-tint)', color: 'var(--accent-soft)' }}>
                          {n.who[0]}
                        </div>
                        <p className="text-xs truncate" style={{ color: 'var(--text-body)' }}>
                          <strong style={{ color: 'var(--text-primary)' }}>{n.who}</strong> {n.action}
                        </p>
                      </div>
                      <span className="text-[11px] shrink-0" style={{ color: 'var(--text-secondary)' }}>
                        {n.time}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {screen === 'settings' && (
                <div
                  className="p-5 border space-y-4"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--card-radius)',
                    boxShadow: 'var(--card-shadow)',
                  }}
                >
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4" style={{ color: 'var(--accent-soft)' }} />
                    <h3 className="font-display text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      Privacy &amp; Preferences
                    </h3>
                  </div>
                  <div
                    className="p-3.5 border flex items-center justify-between gap-4"
                    style={{
                      backgroundColor: 'var(--input-background)',
                      borderColor: 'var(--border-subtle)',
                      borderRadius: 'var(--control-radius)',
                    }}
                  >
                    <div>
                      <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>Private account</p>
                      <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>Default new posts to followers only</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTogglePrivate((v) => !v)}
                      className="w-10 h-6 rounded-full p-0.5 transition-colors flex items-center"
                      style={{
                        backgroundColor: togglePrivate ? 'var(--accent-primary)' : 'var(--border-strong)',
                        justifyContent: togglePrivate ? 'flex-end' : 'flex-start',
                      }}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow" />
                    </button>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      className="px-3.5 py-2 border text-xs font-medium"
                      style={{
                        backgroundColor: 'var(--button-secondary)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--control-radius)',
                      }}
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      className="px-4 py-2 text-xs font-semibold"
                      style={{
                        background: 'var(--gradient-primary)',
                        color: 'var(--button-primary-text)',
                        borderRadius: 'var(--control-radius)',
                      }}
                    >
                      Save preferences
                    </button>
                  </div>
                </div>
              )}

              {screen === 'compose' && (
                <div
                  className="p-5 border space-y-4"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--card-radius)',
                    boxShadow: 'var(--card-shadow)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      Create Post
                    </h3>
                    <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>Public</span>
                  </div>
                  <textarea
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    rows={4}
                    className="w-full p-3.5 border text-sm focus:outline-none resize-none"
                    style={{
                      backgroundColor: 'var(--input-background)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--control-radius)',
                    }}
                  />
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2" style={{ color: 'var(--icon-color)' }}>
                      <ImageIcon className="w-4 h-4" />
                      <Smile className="w-4 h-4" />
                    </div>
                    <button
                      type="button"
                      className="px-4 py-2 text-xs font-semibold"
                      style={{
                        background: 'var(--gradient-primary)',
                        color: 'var(--button-primary-text)',
                        boxShadow: 'var(--button-shadow)',
                        borderRadius: 'var(--control-radius)',
                      }}
                    >
                      Publish Post
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Color Swatch Bar */}
        <div className="px-4 sm:px-5 py-3 border-t border-white/[0.08] bg-[#0F111A] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            {[
              { label: 'Canvas', hex: colorsOverride?.bgPrimary || theme.colors.bgPrimary },
              { label: 'Card', hex: colorsOverride?.bgCard || theme.colors.bgCard },
              { label: 'Accent', hex: colorsOverride?.accentPrimary || theme.colors.accentPrimary },
              { label: 'Secondary', hex: colorsOverride?.accentSecondary || theme.colors.accentSecondary },
              { label: 'Text', hex: colorsOverride?.textPrimary || theme.colors.textPrimary },
            ].map((sw) => (
              <div key={sw.label} className="inline-flex items-center gap-1.5 text-[11px] text-[#98A0B3]">
                <span className="w-3.5 h-3.5 rounded-full border border-white/20" style={{ backgroundColor: sw.hex }} />
                <span>{sw.label}</span>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-[#98A0B3] hover:text-white transition-colors"
          >
            Cancel Preview
          </button>
        </div>
      </div>
    </div>
  );
}
