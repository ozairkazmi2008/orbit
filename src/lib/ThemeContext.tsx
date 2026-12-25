import React from 'react';
import {
  BUILT_IN_THEMES,
  buildExportPayload,
  computeThemeCssVars,
  createDefaultStorageState,
  DEFAULT_SMART_SETTINGS,
  DEFAULT_STYLE_OPTIONS,
  isDarkColor,
  loadThemeStudioState,
  resolveScheduledThemeId,
  sanitizeImportedTheme,
  saveThemeStudioState,
  type SmartAppearanceSettings,
  type ThemeColors,
  type ThemeDefinition,
  type ThemeStudioStorageState,
  type ThemeStyleOptions,
} from './themeEngine';

interface ThemeContextValue {
  builtInThemes: ThemeDefinition[];
  customThemes: ThemeDefinition[];
  allThemes: ThemeDefinition[];
  activeThemeId: string;
  activeTheme: ThemeDefinition;
  effectiveTheme: ThemeDefinition;
  overrides: Partial<ThemeColors>;
  styleOverrides: Partial<ThemeStyleOptions>;
  smart: SmartAppearanceSettings;
  previewThemeId: string | null;
  selectTheme: (themeId: string, clearOverrides?: boolean) => void;
  setColorOverride: (key: keyof ThemeColors, value: string) => void;
  setStyleOverride: <K extends keyof ThemeStyleOptions>(key: K, value: ThemeStyleOptions[K]) => void;
  resetOverrides: () => void;
  updateSmartSettings: (patch: Partial<SmartAppearanceSettings>) => void;
  createCustomTheme: (input: {
    name: string;
    description: string;
    colors: ThemeColors;
    style: ThemeStyleOptions;
  }) => ThemeDefinition;
  updateCustomTheme: (
    themeId: string,
    input: {
      name: string;
      description: string;
      colors: ThemeColors;
      style: ThemeStyleOptions;
    }
  ) => void;
  duplicateTheme: (themeId: string) => ThemeDefinition | null;
  deleteCustomTheme: (themeId: string) => void;
  exportThemeJson: (themeId: string, includeOverrides?: boolean) => string | null;
  importThemeJson: (jsonText: string) => { ok: true; theme: ThemeDefinition } | { ok: false; error: string };
  resetToDefault: () => void;
  restoreBuiltIns: () => void;
  getThemeById: (id: string) => ThemeDefinition | undefined;
  startAppPreview: (themeId: string) => void;
  cancelAppPreview: () => void;
  commitAppPreview: () => void;
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null);

function applyCssVarsToDocument(
  vars: Record<string, string>,
  isDark: boolean,
  density: 'comfortable' | 'compact',
  highContrast: boolean,
  animationLevel: string,
  cardAppearance: string
) {
  const root = document.documentElement;
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
  root.dataset.themeMode = isDark ? 'dark' : 'light';
  root.dataset.density = density;
  root.dataset.highContrast = highContrast ? 'true' : 'false';
  root.dataset.motion = animationLevel;
  root.dataset.cardStyle = cardAppearance;
  root.classList.toggle('dark', isDark);
  root.style.colorScheme = isDark ? 'dark' : 'light';

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', vars['--bg-primary'] || '#09090D');
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<ThemeStudioStorageState>(() => loadThemeStudioState());
  const [previewThemeId, setPreviewThemeId] = React.useState<string | null>(null);
  const [systemPrefersDark, setSystemPrefersDark] = React.useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [tick, setTick] = React.useState(0);

  // Listen to OS color-scheme changes for Follow System / Auto Dark / Auto Light
  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    if (mql.addEventListener) {
      mql.addEventListener('change', handler);
      return () => mql.removeEventListener('change', handler);
    }
    return undefined;
  }, []);

  // Re-evaluate scheduled switching once per minute when schedule is enabled
  React.useEffect(() => {
    if (!state.smart.scheduleEnabled) return;
    const timer = window.setInterval(() => setTick((t) => t + 1), 60_000);
    return () => window.clearInterval(timer);
  }, [state.smart.scheduleEnabled]);

  const allThemes = React.useMemo(
    () => [...BUILT_IN_THEMES, ...state.customThemes],
    [state.customThemes]
  );

  const getThemeById = React.useCallback(
    (id: string) => allThemes.find((t) => t.id === id),
    [allThemes]
  );

  const activeTheme = React.useMemo(
    () => getThemeById(state.activeThemeId) || BUILT_IN_THEMES[0],
    [getThemeById, state.activeThemeId]
  );

  const scheduledId = React.useMemo(
    () => resolveScheduledThemeId(state.smart, systemPrefersDark, new Date()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.smart, systemPrefersDark, tick]
  );

  const effectiveTheme = React.useMemo(() => {
    if (previewThemeId) {
      return getThemeById(previewThemeId) || activeTheme;
    }
    if (scheduledId) {
      return getThemeById(scheduledId) || activeTheme;
    }
    return activeTheme;
  }, [previewThemeId, scheduledId, getThemeById, activeTheme]);

  // Apply CSS variables to :root immediately on any change
  React.useLayoutEffect(() => {
    const activeOverrides = previewThemeId ? {} : state.overrides;
    const activeStyleOverrides = previewThemeId ? {} : state.styleOverrides;
    const cssVars = computeThemeCssVars(
      effectiveTheme,
      activeOverrides,
      activeStyleOverrides,
      state.smart
    );
    const mergedColors = { ...effectiveTheme.colors, ...activeOverrides };
    const mergedStyle = {
      ...DEFAULT_STYLE_OPTIONS,
      ...effectiveTheme.style,
      ...activeStyleOverrides,
    };
    const isDark = isDarkColor(mergedColors.bgPrimary);
    applyCssVarsToDocument(
      cssVars,
      isDark,
      state.smart.density,
      state.smart.highContrast,
      state.smart.reduceMotion ? 'off' : mergedStyle.animationLevel,
      mergedStyle.cardAppearance
    );

    if (!previewThemeId) {
      saveThemeStudioState(state, cssVars, isDark);
    }
  }, [effectiveTheme, state, previewThemeId]);

  const selectTheme = React.useCallback((themeId: string, clearOverrides = true) => {
    setPreviewThemeId(null);
    setState((prev) => ({
      ...prev,
      activeThemeId: themeId,
      overrides: clearOverrides ? {} : prev.overrides,
      styleOverrides: clearOverrides ? {} : prev.styleOverrides,
      smart: {
        ...prev.smart,
        // Disable conflicting manual override when user explicitly picks a theme
        scheduleEnabled: false,
        followSystem: false,
        autoDarkMode: false,
        autoLightMode: false,
      },
    }));
  }, []);

  const setColorOverride = React.useCallback((key: keyof ThemeColors, value: string) => {
    setState((prev) => ({
      ...prev,
      overrides: { ...prev.overrides, [key]: value },
    }));
  }, []);

  const setStyleOverride = React.useCallback(
    <K extends keyof ThemeStyleOptions>(key: K, value: ThemeStyleOptions[K]) => {
      setState((prev) => ({
        ...prev,
        styleOverrides: { ...prev.styleOverrides, [key]: value },
      }));
    },
    []
  );

  const resetOverrides = React.useCallback(() => {
    setState((prev) => ({
      ...prev,
      overrides: {},
      styleOverrides: {},
    }));
  }, []);

  const updateSmartSettings = React.useCallback((patch: Partial<SmartAppearanceSettings>) => {
    setState((prev) => ({
      ...prev,
      smart: { ...prev.smart, ...patch },
    }));
  }, []);

  const createCustomTheme = React.useCallback(
    (input: {
      name: string;
      description: string;
      colors: ThemeColors;
      style: ThemeStyleOptions;
    }) => {
      const now = Date.now();
      const dark = isDarkColor(input.colors.bgPrimary);
      const newTheme: ThemeDefinition = {
        id: `custom-${now}-${Math.random().toString(36).slice(2, 6)}`,
        name: input.name.trim().slice(0, 48) || 'Untitled Theme',
        description:
          input.description.trim().slice(0, 140) || 'Custom theme created in Theme Studio.',
        group: dark ? 'dark' : 'light',
        categories: [dark ? 'dark' : 'light', 'special'],
        isDark: dark,
        isCustom: true,
        colors: { ...input.colors },
        style: { ...input.style },
        createdAt: now,
        updatedAt: now,
      };
      setPreviewThemeId(null);
      setState((prev) => ({
        ...prev,
        activeThemeId: newTheme.id,
        customThemes: [newTheme, ...prev.customThemes],
        overrides: {},
        styleOverrides: {},
      }));
      return newTheme;
    },
    []
  );

  const updateCustomTheme = React.useCallback(
    (
      themeId: string,
      input: {
        name: string;
        description: string;
        colors: ThemeColors;
        style: ThemeStyleOptions;
      }
    ) => {
      const dark = isDarkColor(input.colors.bgPrimary);
      setState((prev) => ({
        ...prev,
        customThemes: prev.customThemes.map((t) =>
          t.id === themeId
            ? {
                ...t,
                name: input.name.trim().slice(0, 48) || t.name,
                description: input.description.trim().slice(0, 140),
                isDark: dark,
                group: dark ? 'dark' : 'light',
                categories: [dark ? 'dark' : 'light', 'special'],
                colors: { ...input.colors },
                style: { ...input.style },
                updatedAt: Date.now(),
              }
            : t
        ),
        overrides: prev.activeThemeId === themeId ? {} : prev.overrides,
        styleOverrides: prev.activeThemeId === themeId ? {} : prev.styleOverrides,
      }));
    },
    []
  );

  const duplicateTheme = React.useCallback(
    (themeId: string): ThemeDefinition | null => {
      const source = allThemes.find((t) => t.id === themeId);
      if (!source) return null;
      const now = Date.now();
      const copy: ThemeDefinition = {
        ...source,
        id: `custom-${now}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${source.name} Copy`.slice(0, 48),
        isBuiltIn: false,
        isCustom: true,
        colors: { ...source.colors },
        style: { ...source.style },
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        customThemes: [copy, ...prev.customThemes],
      }));
      return copy;
    },
    [allThemes]
  );

  const deleteCustomTheme = React.useCallback((themeId: string) => {
    setState((prev) => ({
      ...prev,
      activeThemeId: prev.activeThemeId === themeId ? 'default' : prev.activeThemeId,
      customThemes: prev.customThemes.filter((t) => t.id !== themeId),
      overrides: prev.activeThemeId === themeId ? {} : prev.overrides,
      styleOverrides: prev.activeThemeId === themeId ? {} : prev.styleOverrides,
    }));
  }, []);

  const exportThemeJson = React.useCallback(
    (themeId: string, includeOverrides = false): string | null => {
      const target = allThemes.find((t) => t.id === themeId);
      if (!target) return null;
      const payload = buildExportPayload(
        target,
        includeOverrides && state.activeThemeId === themeId ? state.overrides : {},
        includeOverrides && state.activeThemeId === themeId ? state.styleOverrides : {}
      );
      return JSON.stringify(payload, null, 2);
    },
    [allThemes, state.activeThemeId, state.overrides, state.styleOverrides]
  );

  const importThemeJson = React.useCallback((jsonText: string) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      return { ok: false as const, error: 'Could not parse JSON file. Check syntax and try again.' };
    }
    const result = sanitizeImportedTheme(parsed);
    if (!result.ok) return result;
    setState((prev) => ({
      ...prev,
      activeThemeId: result.theme.id,
      customThemes: [result.theme, ...prev.customThemes],
      overrides: {},
      styleOverrides: {},
    }));
    return result;
  }, []);

  const resetToDefault = React.useCallback(() => {
    setPreviewThemeId(null);
    setState((prev) => ({
      ...createDefaultStorageState(),
      customThemes: prev.customThemes,
      smart: { ...DEFAULT_SMART_SETTINGS },
    }));
  }, []);

  const restoreBuiltIns = React.useCallback(() => {
    setPreviewThemeId(null);
    setState((prev) => ({
      ...prev,
      activeThemeId: BUILT_IN_THEMES.some((t) => t.id === prev.activeThemeId)
        ? prev.activeThemeId
        : 'default',
      overrides: {},
      styleOverrides: {},
    }));
  }, []);

  const startAppPreview = React.useCallback((themeId: string) => {
    setPreviewThemeId(themeId);
  }, []);

  const cancelAppPreview = React.useCallback(() => {
    setPreviewThemeId(null);
  }, []);

  const commitAppPreview = React.useCallback(() => {
    if (previewThemeId) {
      selectTheme(previewThemeId, true);
    }
  }, [previewThemeId, selectTheme]);

  const value = React.useMemo<ThemeContextValue>(
    () => ({
      builtInThemes: BUILT_IN_THEMES,
      customThemes: state.customThemes,
      allThemes,
      activeThemeId: state.activeThemeId,
      activeTheme,
      effectiveTheme,
      overrides: state.overrides,
      styleOverrides: state.styleOverrides,
      smart: state.smart,
      previewThemeId,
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
      getThemeById,
      startAppPreview,
      cancelAppPreview,
      commitAppPreview,
    }),
    [
      state.customThemes,
      allThemes,
      state.activeThemeId,
      activeTheme,
      effectiveTheme,
      state.overrides,
      state.styleOverrides,
      state.smart,
      previewThemeId,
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
      getThemeById,
      startAppPreview,
      cancelAppPreview,
      commitAppPreview,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
