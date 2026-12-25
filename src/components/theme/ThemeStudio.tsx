import React from 'react';
import {
  Bookmark,
  Check,
  Clock,
  Copy,
  Download,
  Eye,
  Gift,
  Lock,
  Monitor,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import { fetchUserReferralProgress } from '../../lib/referralApi';
import { useTheme } from '../../lib/ThemeContext';
import {
  getReadableTextOn,
  isThemeUnlocked,
  THEME_CATEGORIES,
  type ThemeCategory,
  type ThemeColors,
  type ThemeDefinition,
  type ThemeStyleOptions,
} from '../../lib/themeEngine';
import type { ReferralRewardKey } from '../../types/orbit';
import { ThemeCustomizerPanel } from './ThemeCustomizerPanel';
import { ThemeLivePreviewModal } from './ThemeLivePreviewModal';
import { ThemeMiniPreview } from './ThemeMiniPreview';

type StudioTab = 'explore' | 'customizer' | 'my-themes' | 'smart';

export function ThemeStudio({ onOpenInvite }: { onOpenInvite?: () => void } = {}) {
  const {
    builtInThemes,
    customThemes,
    allThemes,
    activeTheme,
    effectiveTheme,
    overrides,
    styleOverrides,
    smart,
    selectTheme,
    setColorOverride,
    setStyleOverride,
    resetOverrides,
    updateSmartSettings,
    createCustomTheme,
    updateCustomTheme,
    duplicateTheme,
    deleteCustomTheme,
    exportThemeJson,
    importThemeJson,
    resetToDefault,
    restoreBuiltIns,
  } = useTheme();

  const [tab, setTab] = React.useState<StudioTab>('explore');
  const [category, setCategory] = React.useState<ThemeCategory>('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [editingCustom, setEditingCustom] = React.useState<ThemeDefinition | null>(null);
  const [previewTarget, setPreviewTarget] = React.useState<{
    theme: ThemeDefinition;
    colorsOverride?: Partial<ThemeColors>;
    styleOverride?: Partial<ThemeStyleOptions>;
  } | null>(null);
  const [toast, setToast] = React.useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [referralProgress, setReferralProgress] = React.useState<{
    loaded: boolean;
    verifiedReferrals: number;
    unlockedRewards: ReferralRewardKey[];
  }>({ loaded: false, verifiedReferrals: 0, unlockedRewards: [] });
  const importInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid || auth.currentUser?.isAnonymous) {
      setReferralProgress({ loaded: true, verifiedReferrals: 0, unlockedRewards: [] });
      return;
    }
    let active = true;
    void fetchUserReferralProgress(uid, true).then((progress) => {
      if (active) {
        setReferralProgress({
          loaded: true,
          verifiedReferrals: progress.verifiedReferrals,
          unlockedRewards: progress.unlockedRewards,
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const checkUnlocked = React.useCallback(
    (theme: ThemeDefinition) =>
      isThemeUnlocked(
        theme,
        referralProgress.verifiedReferrals,
        referralProgress.unlockedRewards
      ),
    [referralProgress.verifiedReferrals, referralProgress.unlockedRewards]
  );

  // If a locked built-in theme is currently selected (e.g. account switch/sign-out), fall back safely
  React.useEffect(() => {
    if (!referralProgress.loaded) return;
    if (activeTheme.isBuiltIn && !checkUnlocked(activeTheme)) {
      selectTheme('default', true);
    }
  }, [referralProgress.loaded, activeTheme, checkUnlocked, selectTheme]);

  const showToast = (text: string, kind: 'success' | 'error' = 'success') => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3200);
  };

  const hasLiveOverrides =
    Object.keys(overrides).length > 0 || Object.keys(styleOverrides).length > 0;

  const filteredThemes = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return builtInThemes.filter((theme) => {
      const catMatch =
        category === 'all' ||
        theme.categories.includes(category as Exclude<ThemeCategory, 'all'>);
      if (!catMatch) return false;
      if (!q) return true;
      return (
        theme.name.toLowerCase().includes(q) ||
        theme.description.toLowerCase().includes(q) ||
        theme.group.toLowerCase().includes(q)
      );
    });
  }, [builtInThemes, category, searchQuery]);

  const handleExport = (theme: ThemeDefinition, includeOverrides = false) => {
    const json = exportThemeJson(theme.id, includeOverrides);
    if (!json) return;
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = theme.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'orbit-theme';
    a.href = url;
    a.download = `${safeName}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Exported "${theme.name}" as JSON.`);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 3_500_000) {
      showToast('Theme file is too large (max 3.5 MB).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = importThemeJson(text);
      if (!res.ok) {
        showToast(res.error, 'error');
      } else {
        showToast(`Imported and applied "${res.theme.name}".`);
        setTab('my-themes');
      }
    };
    reader.readAsText(file);
  };

  const unlockedThemes = React.useMemo(
    () => allThemes.filter((t) => checkUnlocked(t)),
    [allThemes, checkUnlocked]
  );
  const unlockedBuiltInCount = React.useMemo(
    () => builtInThemes.filter((t) => checkUnlocked(t)).length,
    [builtInThemes, checkUnlocked]
  );
  const darkThemes = unlockedThemes.filter((t) => t.isDark);
  const lightThemes = unlockedThemes.filter((t) => !t.isDark);

  const getLockMessage = (theme: ThemeDefinition): string => {
    const req = theme.unlockRequirement;
    if (!req) return `Locked theme: ${theme.name}.`;
    const remaining = Math.max(1, req.milestone - referralProgress.verifiedReferrals);
    return `Invite ${remaining} more verified friend${remaining === 1 ? '' : 's'} in Invite & Earn to unlock ${theme.name}.`;
  };

  return (
    <div className="theme-studio-shell rounded-[26px] p-4 sm:p-6 space-y-6 orbit-fade-up overflow-hidden">
      {/* Studio Header & Active Theme Spotlight */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#98A0B3]">
            <span>Settings</span>
            <span aria-hidden="true">/</span>
            <span>Appearance</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#D4DAE8]">Theme Studio</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Theme Studio
          </h1>
          <p className="text-xs sm:text-sm text-[#98A0B3] max-w-xl">
            Personalize every surface, accent, shadow, and motion curve across the application. Changes apply instantly with zero reload.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/25 text-xs text-amber-200 inline-flex items-center gap-2 whitespace-nowrap">
            <Lock className="w-3.5 h-3.5 text-amber-300" />
            <span className="font-semibold tabular-nums">
              {unlockedBuiltInCount}/{builtInThemes.length} Unlocked
            </span>
            <span className="text-amber-300/70">·</span>
            <span className="tabular-nums text-amber-100/90">
              {referralProgress.verifiedReferrals} invite{referralProgress.verifiedReferrals === 1 ? '' : 's'}
            </span>
          </div>
          {onOpenInvite && (
            <button
              type="button"
              onClick={onOpenInvite}
              className="px-3.5 py-2 rounded-xl orbit-gradient-btn text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap transition-transform active:scale-95"
            >
              <Gift className="w-3.5 h-3.5" />
              Invite Friends
            </button>
          )}
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={() => handleExport(effectiveTheme, hasLiveOverrides)}
            className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export Active
          </button>
        </div>
      </div>

      {/* Toast Feedback */}
      {toast && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            toast.kind === 'error'
              ? 'bg-red-500/15 border-red-500/35 text-red-200'
              : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-current opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 1. Current Active Theme Spotlight */}
      <div className="rounded-2xl overflow-hidden bg-[#12141E] border border-white/10 grid grid-cols-1 md:grid-cols-12 items-stretch">
        <div className="md:col-span-5">
          <ThemeMiniPreview
            theme={effectiveTheme}
            colorsOverride={overrides}
            styleOverride={styleOverrides}
          />
        </div>
        <div className="md:col-span-7 p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-[#98A0B3]">
              <span className="text-white font-semibold">Current Active Theme</span>
              <span aria-hidden="true">·</span>
              <span>{effectiveTheme.isDark ? 'Dark' : 'Light'}</span>
              {hasLiveOverrides && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300">Customized</span>
                </>
              )}
            </div>
            <h2 className="font-display text-xl font-bold text-white">{effectiveTheme.name}</h2>
            <p className="text-xs text-[#98A0B3] leading-relaxed">{effectiveTheme.description}</p>
            <div className="flex items-center gap-1.5 pt-1.5">
              {[
                overrides.bgPrimary || effectiveTheme.colors.bgPrimary,
                overrides.bgCard || effectiveTheme.colors.bgCard,
                overrides.accentPrimary || effectiveTheme.colors.accentPrimary,
                overrides.accentSecondary || effectiveTheme.colors.accentSecondary,
                overrides.textPrimary || effectiveTheme.colors.textPrimary,
              ].map((sw, i) => (
                <span
                  key={`${sw}-${i}`}
                  className="w-6 h-6 rounded-lg border border-white/20"
                  style={{ backgroundColor: sw }}
                  title={sw}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setPreviewTarget({
                  theme: effectiveTheme,
                  colorsOverride: overrides,
                  styleOverride: styleOverrides,
                })
              }
              className="px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white inline-flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" />
              Live Preview
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingCustom(null);
                setTab('customizer');
              }}
              className="px-3.5 py-2 rounded-xl orbit-gradient-btn text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Customize Theme
            </button>
            {hasLiveOverrides && (
              <button
                type="button"
                onClick={() => {
                  resetOverrides();
                  showToast('Cleared temporary customization overrides.');
                }}
                className="px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-[#D0D6E4]"
              >
                Revert Edits
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Studio Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0E1019] border border-white/[0.08] overflow-x-auto no-scrollbar">
        {[
          { id: 'explore' as const, label: 'Explore Themes', icon: Palette },
          { id: 'customizer' as const, label: 'Advanced Customizer', icon: SlidersHorizontal },
          { id: 'my-themes' as const, label: `My Themes (${customThemes.length})`, icon: Bookmark },
          { id: 'smart' as const, label: 'Smart Appearance', icon: Clock },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-white/[0.14] text-white'
                  : 'text-[#98A0B3] hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: EXPLORE THEMES */}
      {tab === 'explore' && (
        <div className="space-y-5">
          {/* Categories & Search Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0E1019] border border-white/[0.08] overflow-x-auto no-scrollbar">
              {THEME_CATEGORIES.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-white/[0.14] text-white'
                        : 'text-[#98A0B3] hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full md:w-64">
              <Search className="w-4 h-4 text-[#7F889E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search themes..."
                aria-label="Search themes"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0E1019] border border-white/[0.09] text-xs text-white placeholder:text-[#7F889E] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          </div>

          {/* Theme Preview Card Grid */}
          {filteredThemes.length === 0 ? (
            <div className="rounded-2xl p-10 text-center bg-[#12141E] border border-white/[0.08] space-y-2">
              <p className="text-sm font-semibold text-white">No themes match &ldquo;{searchQuery}&rdquo;</p>
              <p className="text-xs text-[#98A0B3]">Try another keyword or reset the category filter.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategory('all');
                }}
                className="mt-2 px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white"
              >
                Show All Themes
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredThemes.map((theme) => {
                const isSelected = activeTheme.id === theme.id;
                const isLocked = !checkUnlocked(theme);
                return (
                  <ThemeCard
                    key={theme.id}
                    theme={theme}
                    isActive={isSelected}
                    isLocked={isLocked}
                    verifiedReferrals={referralProgress.verifiedReferrals}
                    onPreview={() => setPreviewTarget({ theme })}
                    onApply={() => {
                      if (isLocked) {
                        showToast(getLockMessage(theme), 'error');
                        return;
                      }
                      selectTheme(theme.id, true);
                      showToast(`Applied "${theme.name}".`);
                    }}
                    onDuplicate={() => {
                      if (isLocked) {
                        showToast(getLockMessage(theme), 'error');
                        return;
                      }
                      const copy = duplicateTheme(theme.id);
                      if (copy) {
                        showToast(`Duplicated "${theme.name}" to My Themes.`);
                      }
                    }}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ADVANCED CUSTOMIZER */}
      {tab === 'customizer' && (
        <ThemeCustomizerPanel
          baseTheme={activeTheme}
          initialOverrides={overrides}
          initialStyleOverrides={styleOverrides}
          editingCustomTheme={editingCustom}
          onApplyLiveColor={setColorOverride}
          onApplyLiveStyle={setStyleOverride}
          onResetLiveOverrides={resetOverrides}
          onSaveNewCustom={(input) => {
            createCustomTheme(input);
            setEditingCustom(null);
            showToast(`Saved "${input.name}" to My Themes.`);
          }}
          onUpdateCustom={(id, input) => {
            updateCustomTheme(id, input);
            setEditingCustom(null);
            setTab('my-themes');
            showToast(`Updated "${input.name}".`);
          }}
          onCancelEdit={() => setEditingCustom(null)}
          onOpenFullPreview={(colors, style) =>
            setPreviewTarget({
              theme: editingCustom || activeTheme,
              colorsOverride: colors,
              styleOverride: style,
            })
          }
        />
      )}

      {/* TAB 3: MY CUSTOM THEMES */}
      {tab === 'my-themes' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-white">My Custom Themes</h3>
              <p className="text-xs text-[#98A0B3]">
                Create, edit, duplicate, import, or export your personal themes locally.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="px-3 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs font-medium text-white inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                Import
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingCustom(null);
                  setTab('customizer');
                }}
                className="px-3.5 py-2 rounded-xl orbit-gradient-btn text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Theme
              </button>
            </div>
          </div>

          {customThemes.length === 0 ? (
            <div className="rounded-2xl p-10 text-center bg-[#12141E] border border-white/[0.08] space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center mx-auto">
                <Palette className="w-5 h-5 text-[#C3C9D8]" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">No custom themes saved yet</p>
                <p className="text-xs text-[#98A0B3] max-w-sm mx-auto">
                  Start from any built-in theme in the Advanced Customizer, duplicate a preset, or import a theme JSON file.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingCustom(null);
                  setTab('customizer');
                }}
                className="px-4 py-2 rounded-xl orbit-gradient-btn text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Build Your First Theme
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {customThemes.map((theme) => (
                <ThemeCard
                  key={theme.id}
                  theme={theme}
                  isActive={activeTheme.id === theme.id}
                  onPreview={() => setPreviewTarget({ theme })}
                  onApply={() => {
                    selectTheme(theme.id, true);
                    showToast(`Applied "${theme.name}".`);
                  }}
                  onDuplicate={() => {
                    const copy = duplicateTheme(theme.id);
                    if (copy) showToast(`Duplicated "${theme.name}".`);
                  }}
                  onEdit={() => {
                    setEditingCustom(theme);
                    setTab('customizer');
                  }}
                  onExport={() => handleExport(theme, false)}
                  onDelete={() => {
                    deleteCustomTheme(theme.id);
                    showToast(`Deleted "${theme.name}".`);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SMART APPEARANCE */}
      {tab === 'smart' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl p-5 bg-[#12141E] border border-white/[0.08] space-y-4">
            <div>
              <h3 className="font-display text-sm font-bold text-white">Automatic Theme Switching</h3>
              <p className="text-xs text-[#98A0B3] mt-0.5">
                Keep your appearance aligned with your device or time of day.
              </p>
            </div>

            <SmartToggleRow
              icon={<Monitor className="w-4 h-4" />}
              title="Follow system appearance"
              description="Automatically switch between your preferred dark and light themes."
              checked={smart.followSystem}
              onChange={(checked) =>
                updateSmartSettings({
                  followSystem: checked,
                  ...(checked ? { scheduleEnabled: false, autoDarkMode: false, autoLightMode: false } : {}),
                })
              }
            />

            <SmartToggleRow
              icon={<Moon className="w-4 h-4" />}
              title="Automatic Dark Mode"
              description="Switch to your preferred dark theme when OS dark mode turns on."
              checked={smart.autoDarkMode}
              onChange={(checked) =>
                updateSmartSettings({
                  autoDarkMode: checked,
                  ...(checked ? { followSystem: false, scheduleEnabled: false } : {}),
                })
              }
            />

            <SmartToggleRow
              icon={<Sun className="w-4 h-4" />}
              title="Automatic Light Mode"
              description="Switch to your preferred light theme when OS light mode turns on."
              checked={smart.autoLightMode}
              onChange={(checked) =>
                updateSmartSettings({
                  autoLightMode: checked,
                  ...(checked ? { followSystem: false, scheduleEnabled: false } : {}),
                })
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-medium text-[#98A0B3] mb-1">
                  Preferred dark theme
                </label>
                <select
                  value={smart.preferredDarkThemeId}
                  onChange={(e) => updateSmartSettings({ preferredDarkThemeId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#0C0E16] border border-white/10 text-xs text-white focus:border-[var(--accent-primary)] focus:outline-none"
                >
                  {darkThemes.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#98A0B3] mb-1">
                  Preferred light theme
                </label>
                <select
                  value={smart.preferredLightThemeId}
                  onChange={(e) => updateSmartSettings({ preferredLightThemeId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#0C0E16] border border-white/10 text-xs text-white focus:border-[var(--accent-primary)] focus:outline-none"
                >
                  {lightThemes.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-2 border-t border-white/[0.07] space-y-3">
              <SmartToggleRow
                icon={<Clock className="w-4 h-4" />}
                title="Scheduled theme switching"
                description="Use a daytime theme and transition automatically at night."
                checked={smart.scheduleEnabled}
                onChange={(checked) =>
                  updateSmartSettings({
                    scheduleEnabled: checked,
                    ...(checked ? { followSystem: false, autoDarkMode: false, autoLightMode: false } : {}),
                  })
                }
              />

              <div className={`grid grid-cols-2 gap-3 ${smart.scheduleEnabled ? 'opacity-100' : 'opacity-50'}`}>
                <div>
                  <label className="block text-[11px] text-[#98A0B3] mb-1">Night starts</label>
                  <select
                    value={smart.scheduleStartHour}
                    onChange={(e) => updateSmartSettings({ scheduleStartHour: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-[#0C0E16] border border-white/10 text-xs text-white tabular-nums"
                  >
                    {Array.from({ length: 24 }, (_, h) => (
                      <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#98A0B3] mb-1">Day starts</label>
                  <select
                    value={smart.scheduleEndHour}
                    onChange={(e) => updateSmartSettings({ scheduleEndHour: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-[#0C0E16] border border-white/10 text-xs text-white tabular-nums"
                  >
                    {Array.from({ length: 24 }, (_, h) => (
                      <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#98A0B3] mb-1">Day theme</label>
                  <select
                    value={smart.scheduleDayThemeId}
                    onChange={(e) => updateSmartSettings({ scheduleDayThemeId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#0C0E16] border border-white/10 text-xs text-white"
                  >
                    {unlockedThemes.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#98A0B3] mb-1">Night theme</label>
                  <select
                    value={smart.scheduleNightThemeId}
                    onChange={(e) => updateSmartSettings({ scheduleNightThemeId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#0C0E16] border border-white/10 text-xs text-white"
                  >
                    {unlockedThemes.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Accessibility & Interface Density */}
          <div className="rounded-2xl p-5 bg-[#12141E] border border-white/[0.08] space-y-4">
            <div>
              <h3 className="font-display text-sm font-bold text-white">Accessibility &amp; Comfort</h3>
              <p className="text-xs text-[#98A0B3] mt-0.5">
                Tune contrast, spacing density, and motion independently of your color theme.
              </p>
            </div>

            <SmartToggleRow
              title="Reduce motion"
              description="Minimize theme transitions, hover lifts, and decorative animations."
              checked={smart.reduceMotion}
              onChange={(checked) => updateSmartSettings({ reduceMotion: checked })}
            />

            <SmartToggleRow
              title="High contrast mode"
              description="Strengthen borders, text luminance, and focus outlines across every page."
              checked={smart.highContrast}
              onChange={(checked) => updateSmartSettings({ highContrast: checked })}
            />

            <div className="space-y-2 pt-1">
              <p className="text-xs font-medium text-white">Interface density</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => updateSmartSettings({ density: 'comfortable' })}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    smart.density === 'comfortable'
                      ? 'bg-white/[0.12] border-white/30 text-white'
                      : 'bg-[#0C0E16] border-white/[0.07] text-[#98A0B3] hover:text-white'
                  }`}
                >
                  <p className="text-xs font-semibold">Comfortable Interface</p>
                  <p className="text-[11px] opacity-80 mt-0.5">Generous breathing room</p>
                </button>
                <button
                  type="button"
                  onClick={() => updateSmartSettings({ density: 'compact' })}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    smart.density === 'compact'
                      ? 'bg-white/[0.12] border-white/30 text-white'
                      : 'bg-[#0C0E16] border-white/[0.07] text-[#98A0B3] hover:text-white'
                  }`}
                >
                  <p className="text-xs font-semibold">Compact Interface</p>
                  <p className="text-[11px] opacity-80 mt-0.5">Tighter cards &amp; navigation</p>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7. Reset and Restore Footer */}
      <div className="rounded-2xl p-4 sm:p-5 bg-[#10121B] border border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-white">Reset &amp; Restore Options</p>
          <p className="text-[11px] text-[#8B93A7] mt-0.5">
            Your custom themes remain safely stored unless you delete them individually.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              restoreBuiltIns();
              showToast('Built-in theme defaults restored.');
            }}
            className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-white inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restore Built-In Themes
          </button>
          <button
            type="button"
            onClick={() => {
              resetToDefault();
              showToast('Reset to original ORBIT Default theme.');
            }}
            className="px-3.5 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-xs font-medium text-red-200 inline-flex items-center gap-1.5"
          >
            Reset to Default
          </button>
        </div>
      </div>

      {/* Cinematic Live Preview Modal */}
      {previewTarget && (() => {
        const previewLocked = !checkUnlocked(previewTarget.theme);
        return (
          <ThemeLivePreviewModal
            theme={previewTarget.theme}
            colorsOverride={previewTarget.colorsOverride}
            styleOverride={previewTarget.styleOverride}
            isActive={activeTheme.id === previewTarget.theme.id && !previewTarget.colorsOverride}
            isLocked={previewLocked}
            lockLabel={previewTarget.theme.unlockRequirement?.label || 'Locked'}
            onApply={() => {
              if (previewLocked) {
                showToast(getLockMessage(previewTarget.theme), 'error');
                return;
              }
              if (previewTarget.colorsOverride) {
                Object.entries(previewTarget.colorsOverride).forEach(([k, v]) => {
                  if (typeof v === 'string') setColorOverride(k as keyof ThemeColors, v);
                });
                if (previewTarget.styleOverride) {
                  Object.entries(previewTarget.styleOverride).forEach(([k, v]) => {
                    setStyleOverride(k as keyof ThemeStyleOptions, v as ThemeStyleOptions[keyof ThemeStyleOptions]);
                  });
                }
              } else {
                selectTheme(previewTarget.theme.id, true);
              }
              showToast(`Applied "${previewTarget.theme.name}".`);
              setPreviewTarget(null);
            }}
            onClose={() => setPreviewTarget(null)}
          />
        );
      })()}
    </div>
  );
}

function ThemeCard({
  theme,
  isActive,
  isLocked = false,
  verifiedReferrals = 0,
  onPreview,
  onApply,
  onDuplicate,
  onEdit,
  onExport,
  onDelete,
}: {
  theme: ThemeDefinition;
  isActive: boolean;
  isLocked?: boolean;
  verifiedReferrals?: number;
  onPreview: () => void;
  onApply: () => void;
  onDuplicate: () => void;
  onEdit?: () => void;
  onExport?: () => void;
  onDelete?: () => void;
}) {
  const req = theme.unlockRequirement;
  const milestone = req?.milestone || 0;
  const progressPct =
    milestone > 0 ? Math.min(100, Math.round((verifiedReferrals / milestone) * 100)) : 100;

  return (
    <article
      className={`theme-studio-card rounded-2xl overflow-hidden flex flex-col ${
        isActive ? 'theme-studio-card-active' : ''
      }`}
    >
      <div className="relative">
        <div className={isLocked ? 'opacity-80' : undefined}>
          <ThemeMiniPreview theme={theme} compact />
        </div>
        {isActive && (
          <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/75 border border-white/20 text-[10px] font-semibold text-white inline-flex items-center gap-1">
            <Check className="w-3 h-3 text-emerald-400" />
            Active
          </div>
        )}
        {!isActive && isLocked && (
          <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/85 border border-amber-400/45 text-[10px] font-semibold text-amber-300 inline-flex items-center gap-1">
            <Lock className="w-3 h-3" />
            {req?.label || 'Locked'}
          </div>
        )}
        {!isActive && !isLocked && req && (
          <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-purple-950/90 border border-purple-400/45 text-[10px] font-semibold text-purple-200 inline-flex items-center gap-1">
            Unlocked · {req.badgeLabel || 'Reward'}
          </div>
        )}
      </div>

      <div className="p-3.5 flex flex-col flex-1 gap-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-white truncate">{theme.name}</h3>
            <span className="text-[11px] text-[#8B93A7] shrink-0">
              {theme.isDark ? 'Dark' : 'Light'}
            </span>
          </div>
          <p className="text-[11px] text-[#98A0B3] line-clamp-2 leading-relaxed">
            {theme.description}
          </p>
        </div>

        {/* Invite Unlock Progress Bar for Locked Themes */}
        {isLocked && req && (
          <div className="rounded-xl p-2.5 bg-amber-500/[0.07] border border-amber-400/20 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[10px]">
              <span className="font-semibold text-amber-300 truncate">
                {req.badgeLabel ? `${req.badgeLabel} target` : 'Invite target'}
              </span>
              <span className="font-semibold text-amber-100 tabular-nums shrink-0">
                {Math.min(verifiedReferrals, milestone)}/{milestone} invites
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-400 transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Swatches */}
        <div className="flex items-center gap-1.5">
          {[
            theme.colors.bgPrimary,
            theme.colors.bgCard,
            theme.colors.accentPrimary,
            theme.colors.accentSecondary,
            theme.colors.textPrimary,
          ].map((sw, i) => (
            <span
              key={`${sw}-${i}`}
              className="w-4 h-4 rounded-full border border-white/20 shrink-0"
              style={{ backgroundColor: sw }}
            />
          ))}
        </div>

        {/* Actions */}
        <div className="mt-auto pt-1 flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPreview}
            className="flex-1 py-2 px-2.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.13] text-[11px] font-semibold text-white inline-flex items-center justify-center gap-1 transition-colors"
          >
            <Eye className="w-3 h-3" />
            Preview
          </button>
          <button
            type="button"
            onClick={onApply}
            className="flex-1 py-2 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-transform active:scale-95"
            style={
              isActive
                ? {
                    backgroundColor: 'rgba(16, 185, 129, 0.16)',
                    color: '#6EE7B7',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                  }
                : isLocked
                  ? {
                      backgroundColor: 'rgba(255, 255, 255, 0.08)',
                      color: '#FCD34D',
                      border: '1px solid rgba(251, 191, 36, 0.3)',
                    }
                  : {
                      background: `linear-gradient(135deg, ${theme.colors.accentPrimary}, ${theme.colors.accentSecondary})`,
                      color: getReadableTextOn(theme.colors.accentPrimary),
                    }
            }
          >
            {isActive ? 'Active' : isLocked ? (
              <>
                <Lock className="w-3 h-3" />
                Locked
              </>
            ) : 'Apply Theme'}
          </button>
        </div>

        {/* Secondary Management Row */}
        <div className="flex items-center justify-between pt-1.5 border-t border-white/[0.06] text-[11px] text-[#8B93A7]">
          <button
            type="button"
            onClick={onDuplicate}
            className="hover:text-white inline-flex items-center gap-1 transition-colors"
          >
            <Copy className="w-3 h-3" />
            Duplicate
          </button>
          <div className="flex items-center gap-2.5">
            {onEdit && (
              <button type="button" onClick={onEdit} className="hover:text-white transition-colors">
                Edit
              </button>
            )}
            {onExport && (
              <button
                type="button"
                onClick={onExport}
                className="hover:text-white inline-flex items-center gap-1 transition-colors"
                aria-label={`Export ${theme.name}`}
              >
                <Download className="w-3 h-3" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="text-red-300/80 hover:text-red-300 inline-flex items-center gap-1 transition-colors"
                aria-label={`Delete ${theme.name}`}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

function SmartToggleRow({
  icon,
  title,
  description,
  checked,
  onChange,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#0C0E16] border border-white/[0.07] cursor-pointer hover:border-white/15 transition-colors">
      <div className="flex items-start gap-2.5 min-w-0">
        {icon && <span className="mt-0.5 text-[#A7B1C8] shrink-0">{icon}</span>}
        <div>
          <p className="text-xs font-semibold text-white">{title}</p>
          <p className="text-[11px] text-[#8B93A7] mt-0.5">{description}</p>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={(e) => {
          e.preventDefault();
          onChange(!checked);
        }}
        className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
          checked ? 'bg-[var(--accent-primary)] justify-end' : 'bg-white/15 justify-start'
        }`}
      >
        <span className="w-5 h-5 rounded-full bg-white shadow" />
      </button>
    </label>
  );
}
