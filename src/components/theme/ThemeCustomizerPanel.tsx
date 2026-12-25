import React from 'react';
import { Check, ImagePlus, RotateCcw, Save, Trash2 } from 'lucide-react';
import {
  DEFAULT_STYLE_OPTIONS,
  getContrastRatio,
  getReadableTextOn,
  hexToRgb,
  isValidHex,
  normalizeHex,
  rgbToHex,
  type AccentEffect,
  type AnimationLevel,
  type BackgroundEffect,
  type CardAppearance,
  type ShadowEffect,
  type ThemeColors,
  type ThemeDefinition,
  type ThemeStyleOptions,
} from '../../lib/themeEngine';
import { ThemeMiniPreview } from './ThemeMiniPreview';

const COLOR_FIELDS: { key: keyof ThemeColors; label: string; hint: string }[] = [
  { key: 'bgPrimary', label: 'Primary background', hint: 'Main page canvas' },
  { key: 'bgSecondary', label: 'Secondary background', hint: 'Nested strips & chips' },
  { key: 'bgCard', label: 'Card background', hint: 'Posts & content panels' },
  { key: 'bgSidebar', label: 'Sidebar background', hint: 'Navigation rail' },
  { key: 'textPrimary', label: 'Primary text', hint: 'Headings & key labels' },
  { key: 'textSecondary', label: 'Secondary text', hint: 'Metadata & subtitles' },
  { key: 'accentPrimary', label: 'Primary accent', hint: 'Highlights & links' },
  { key: 'accentSecondary', label: 'Secondary accent', hint: 'Gradient companion' },
  { key: 'borderColor', label: 'Border color', hint: 'Hairline dividers' },
  { key: 'buttonPrimary', label: 'Button color', hint: 'Primary action fill' },
  { key: 'iconColor', label: 'Icon color', hint: 'Active navigation icons' },
];

const QUICK_ACCENTS = [
  '#F43F8E',
  '#3B82F6',
  '#8B5CF6',
  '#10B981',
  '#14B8A6',
  '#F97316',
  '#D4AF37',
  '#E11D48',
  '#06B6D4',
  '#FFFFFF',
];

const GRADIENT_PRESETS: { name: string; start: string; end: string; angle: number }[] = [
  { name: 'Rose Pulse', start: '#FF559F', end: '#EC2678', angle: 135 },
  { name: 'Electric Sky', start: '#3B82F6', end: '#06B6D4', angle: 135 },
  { name: 'Violet Aura', start: '#8B5CF6', end: '#D946EF', angle: 135 },
  { name: 'Northern Glow', start: '#2DD4BF', end: '#8B5CF6', angle: 125 },
  { name: 'Amber Dusk', start: '#FB923C', end: '#F43F5E', angle: 130 },
  { name: 'Champagne', start: '#E8C563', end: '#B8860B', angle: 135 },
];

interface ThemeCustomizerPanelProps {
  baseTheme: ThemeDefinition;
  initialOverrides: Partial<ThemeColors>;
  initialStyleOverrides: Partial<ThemeStyleOptions>;
  editingCustomTheme?: ThemeDefinition | null;
  onApplyLiveColor: (key: keyof ThemeColors, value: string) => void;
  onApplyLiveStyle: <K extends keyof ThemeStyleOptions>(key: K, value: ThemeStyleOptions[K]) => void;
  onResetLiveOverrides: () => void;
  onSaveNewCustom: (input: {
    name: string;
    description: string;
    colors: ThemeColors;
    style: ThemeStyleOptions;
  }) => void;
  onUpdateCustom: (
    themeId: string,
    input: {
      name: string;
      description: string;
      colors: ThemeColors;
      style: ThemeStyleOptions;
    }
  ) => void;
  onCancelEdit?: () => void;
  onOpenFullPreview: (colors: ThemeColors, style: ThemeStyleOptions) => void;
}

export function ThemeCustomizerPanel({
  baseTheme,
  initialOverrides,
  initialStyleOverrides,
  editingCustomTheme,
  onApplyLiveColor,
  onApplyLiveStyle,
  onResetLiveOverrides,
  onSaveNewCustom,
  onUpdateCustom,
  onCancelEdit,
  onOpenFullPreview,
}: ThemeCustomizerPanelProps) {
  const [name, setName] = React.useState(
    editingCustomTheme ? editingCustomTheme.name : `${baseTheme.name} Custom`
  );
  const [description, setDescription] = React.useState(
    editingCustomTheme ? editingCustomTheme.description : 'Personalized theme built in Theme Studio.'
  );
  const [colors, setColors] = React.useState<ThemeColors>(() => ({
    ...(editingCustomTheme ? editingCustomTheme.colors : baseTheme.colors),
    ...(editingCustomTheme ? {} : initialOverrides),
  }));
  const [style, setStyle] = React.useState<ThemeStyleOptions>(() => ({
    ...DEFAULT_STYLE_OPTIONS,
    ...(editingCustomTheme ? editingCustomTheme.style : baseTheme.style),
    ...(editingCustomTheme ? {} : initialStyleOverrides),
  }));
  const [hexDrafts, setHexDrafts] = React.useState<Record<string, string>>({});
  const [activeColorKey, setActiveColorKey] = React.useState<keyof ThemeColors>('accentPrimary');
  const [colorInputMode, setColorInputMode] = React.useState<'hex' | 'rgb'>('hex');
  const [savedNotice, setSavedNotice] = React.useState('');
  const [uploadError, setUploadError] = React.useState('');
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    const src = editingCustomTheme || baseTheme;
    setName(editingCustomTheme ? src.name : `${src.name} Custom`);
    setDescription(editingCustomTheme ? src.description : 'Personalized theme built in Theme Studio.');
    setColors({ ...src.colors, ...(editingCustomTheme ? {} : initialOverrides) });
    setStyle({
      ...DEFAULT_STYLE_OPTIONS,
      ...src.style,
      ...(editingCustomTheme ? {} : initialStyleOverrides),
    });
    setHexDrafts({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingCustomTheme?.id, baseTheme.id]);

  const updateColor = (key: keyof ThemeColors, value: string) => {
    const normalized = normalizeHex(value, colors[key]);
    setColors((prev) => ({ ...prev, [key]: normalized }));
    setHexDrafts((prev) => ({ ...prev, [key]: normalized }));
    if (!editingCustomTheme) {
      onApplyLiveColor(key, normalized);
    }
  };

  const updateStyle = <K extends keyof ThemeStyleOptions>(key: K, value: ThemeStyleOptions[K]) => {
    setStyle((prev) => ({ ...prev, [key]: value }));
    if (!editingCustomTheme) {
      onApplyLiveStyle(key, value);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setUploadError('Choose a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 1_800_000) {
      setUploadError('Image must be under 1.8 MB for local storage persistence.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateStyle('backgroundImageDataUrl', reader.result);
        updateStyle('backgroundEffect', 'image');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    if (editingCustomTheme) {
      onUpdateCustom(editingCustomTheme.id, { name, description, colors, style });
      setSavedNotice('Custom theme updated.');
    } else {
      onSaveNewCustom({ name, description, colors, style });
      setSavedNotice('Saved to My Themes.');
    }
    window.setTimeout(() => setSavedNotice(''), 2600);
  };

  const textContrast = getContrastRatio(colors.textPrimary, colors.bgCard);
  const btnTextHex = getReadableTextOn(colors.buttonPrimary);
  const btnContrast = getContrastRatio(btnTextHex, colors.buttonPrimary);
  const activeRgb = hexToRgb(colors[activeColorKey]);
  const gradStart = style.gradientStart || colors.accentPrimary;
  const gradEnd = style.gradientEnd || colors.accentSecondary;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left: Controls Column */}
      <div className="xl:col-span-7 space-y-5 min-w-0">
        {/* Identity & Save Card */}
        <div className="rounded-2xl p-4 sm:p-5 bg-[#12141E] border border-white/[0.08] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                {editingCustomTheme ? `Editing "${editingCustomTheme.name}"` : 'Advanced Theme Customizer'}
              </h3>
              <p className="text-xs text-[#98A0B3] mt-0.5">
                {editingCustomTheme
                  ? 'Refine colors and surface effects, then update your saved theme.'
                  : 'Changes preview live across the entire app while you customize.'}
              </p>
            </div>
            {editingCustomTheme && onCancelEdit && (
              <button
                type="button"
                onClick={onCancelEdit}
                className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-white"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="custom-theme-name" className="block text-xs font-medium text-[#C3C9D8] mb-1">
                Theme name
              </label>
              <input
                id="custom-theme-name"
                type="text"
                maxLength={48}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Midnight Velvet"
                className="w-full px-3 py-2 rounded-xl bg-[#0C0E16] border border-white/10 text-sm text-white placeholder:text-[#667085] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="custom-theme-desc" className="block text-xs font-medium text-[#C3C9D8] mb-1">
                Description
              </label>
              <input
                id="custom-theme-desc"
                type="text"
                maxLength={140}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short summary of your palette"
                className="w-full px-3 py-2 rounded-xl bg-[#0C0E16] border border-white/10 text-sm text-white placeholder:text-[#667085] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          </div>

          {/* Quick Accent Swatches */}
          <div>
            <p className="text-xs font-medium text-[#C3C9D8] mb-2">Quick accent</p>
            <div className="flex flex-wrap items-center gap-2">
              {QUICK_ACCENTS.map((hex) => {
                const selected = colors.accentPrimary.toUpperCase() === hex.toUpperCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Set accent ${hex}`}
                    onClick={() => {
                      updateColor('accentPrimary', hex);
                      updateColor('buttonPrimary', hex);
                      updateColor('iconColor', hex);
                    }}
                    className={`w-7 h-7 rounded-full border transition-transform hover:scale-110 ${
                      selected ? 'ring-2 ring-white ring-offset-2 ring-offset-[#12141E]' : 'border-white/25'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Color System Editor */}
        <div className="rounded-2xl p-4 sm:p-5 bg-[#12141E] border border-white/[0.08] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-display text-sm font-bold text-white">Color System</h4>
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white/[0.05] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setColorInputMode('hex')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
                  colorInputMode === 'hex' ? 'bg-white/15 text-white' : 'text-[#98A0B3] hover:text-white'
                }`}
              >
                HEX
              </button>
              <button
                type="button"
                onClick={() => setColorInputMode('rgb')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
                  colorInputMode === 'rgb' ? 'bg-white/15 text-white' : 'text-[#98A0B3] hover:text-white'
                }`}
              >
                RGB
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {COLOR_FIELDS.map((field) => {
              const selected = activeColorKey === field.key;
              const hexVal = hexDrafts[field.key] ?? colors[field.key];
              return (
                <div
                  key={field.key}
                  onClick={() => setActiveColorKey(field.key)}
                  className={`p-2.5 rounded-xl border cursor-pointer transition-colors flex items-center justify-between gap-2.5 ${
                    selected
                      ? 'bg-[#181B29] border-white/25'
                      : 'bg-[#0D0F18] border-white/[0.06] hover:border-white/15'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <label className="relative w-8 h-8 rounded-lg overflow-hidden border border-white/20 shrink-0 cursor-pointer">
                      <input
                        type="color"
                        value={colors[field.key]}
                        onChange={(e) => updateColor(field.key, e.target.value)}
                        className="absolute inset-0 w-[200%] h-[200%] -top-1/2 -left-1/2 cursor-pointer"
                        aria-label={`Pick ${field.label}`}
                      />
                    </label>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">{field.label}</p>
                      <p className="text-[11px] text-[#8B93A7] truncate">{field.hint}</p>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={hexVal}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      const val = e.target.value;
                      setHexDrafts((prev) => ({ ...prev, [field.key]: val }));
                      if (isValidHex(val)) updateColor(field.key, val);
                    }}
                    onBlur={() => {
                      setHexDrafts((prev) => ({ ...prev, [field.key]: colors[field.key] }));
                    }}
                    className="w-[78px] px-2 py-1 rounded-lg bg-[#161926] border border-white/10 text-[11px] font-mono tabular-nums text-white text-center focus:border-[var(--accent-primary)] focus:outline-none uppercase shrink-0"
                    aria-label={`${field.label} hex code`}
                  />
                </div>
              );
            })}
          </div>

          {/* Dedicated RGB Sliders for Active Color */}
          {colorInputMode === 'rgb' && (
            <div className="p-3.5 rounded-xl bg-[#0D0F18] border border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#C3C9D8] font-medium">
                  RGB Tuning — {COLOR_FIELDS.find((f) => f.key === activeColorKey)?.label}
                </span>
                <span className="font-mono tabular-nums text-[#98A0B3]">
                  rgb({activeRgb.r}, {activeRgb.g}, {activeRgb.b})
                </span>
              </div>
              {(['r', 'g', 'b'] as const).map((channel) => (
                <div key={channel} className="flex items-center gap-3">
                  <span className="w-4 text-[11px] font-mono uppercase text-[#98A0B3]">{channel}</span>
                  <input
                    type="range"
                    min={0}
                    max={255}
                    value={activeRgb[channel]}
                    onChange={(e) => {
                      const nextVal = Number(e.target.value);
                      const nextRgb = { ...activeRgb, [channel]: nextVal };
                      updateColor(activeColorKey, rgbToHex(nextRgb.r, nextRgb.g, nextRgb.b));
                    }}
                    className="flex-1 accent-[var(--accent-primary)]"
                  />
                  <input
                    type="number"
                    min={0}
                    max={255}
                    value={activeRgb[channel]}
                    onChange={(e) => {
                      const nextVal = Math.max(0, Math.min(255, Number(e.target.value) || 0));
                      const nextRgb = { ...activeRgb, [channel]: nextVal };
                      updateColor(activeColorKey, rgbToHex(nextRgb.r, nextRgb.g, nextRgb.b));
                    }}
                    className="w-14 px-2 py-1 rounded-lg bg-[#161926] border border-white/10 text-[11px] font-mono tabular-nums text-white text-center"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Gradient Editor */}
        <div className="rounded-2xl p-4 sm:p-5 bg-[#12141E] border border-white/[0.08] space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-display text-sm font-bold text-white">Gradient Editor</h4>
            <span className="font-mono text-xs tabular-nums text-[#98A0B3]">{style.gradientAngle}°</span>
          </div>

          <div
            className="h-12 w-full rounded-xl border border-white/15"
            style={{
              background: `linear-gradient(${style.gradientAngle}deg, ${gradStart} 0%, ${gradEnd} 100%)`,
            }}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
            <label className="flex items-center gap-2 p-2 rounded-xl bg-[#0D0F18] border border-white/[0.08] cursor-pointer">
              <input
                type="color"
                value={gradStart}
                onChange={(e) => updateStyle('gradientStart', normalizeHex(e.target.value))}
                className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
              />
              <span className="text-xs text-[#C3C9D8] font-mono uppercase">{gradStart}</span>
            </label>
            <label className="flex items-center gap-2 p-2 rounded-xl bg-[#0D0F18] border border-white/[0.08] cursor-pointer">
              <input
                type="color"
                value={gradEnd}
                onChange={(e) => updateStyle('gradientEnd', normalizeHex(e.target.value))}
                className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
              />
              <span className="text-xs text-[#C3C9D8] font-mono uppercase">{gradEnd}</span>
            </label>
            <div className="flex items-center gap-2 px-2">
              <span className="text-[11px] text-[#98A0B3] shrink-0">Angle</span>
              <input
                type="range"
                min={0}
                max={360}
                value={style.gradientAngle}
                onChange={(e) => updateStyle('gradientAngle', Number(e.target.value))}
                className="w-full accent-[var(--accent-primary)]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {GRADIENT_PRESETS.map((gp) => (
              <button
                key={gp.name}
                type="button"
                onClick={() => {
                  updateStyle('gradientStart', gp.start);
                  updateStyle('gradientEnd', gp.end);
                  updateStyle('gradientAngle', gp.angle);
                  updateStyle('accentEffect', 'gradient');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#0D0F18] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] text-[#D7DCE8] inline-flex items-center gap-1.5 transition-colors"
              >
                <span
                  className="w-3.5 h-3.5 rounded-full"
                  style={{ background: `linear-gradient(${gp.angle}deg, ${gp.start}, ${gp.end})` }}
                />
                {gp.name}
              </button>
            ))}
          </div>
        </div>

        {/* Surface & Motion Style Controls */}
        <div className="rounded-2xl p-4 sm:p-5 bg-[#12141E] border border-white/[0.08] space-y-4">
          <h4 className="font-display text-sm font-bold text-white">Style Customization</h4>

          <StyleSegmented<BackgroundEffect>
            label="Background Effects"
            value={style.backgroundEffect}
            options={[
              { id: 'solid', label: 'Solid' },
              { id: 'gradient', label: 'Gradient' },
              { id: 'texture', label: 'Subtle Texture' },
              { id: 'image', label: 'Image Background' },
            ]}
            onChange={(v) => updateStyle('backgroundEffect', v)}
          />

          {style.backgroundEffect === 'image' && (
            <div className="p-3 rounded-xl bg-[#0D0F18] border border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white inline-flex items-center gap-1.5"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  {style.backgroundImageDataUrl ? 'Change Image' : 'Upload Image'}
                </button>
                {style.backgroundImageDataUrl && (
                  <button
                    type="button"
                    onClick={() => updateStyle('backgroundImageDataUrl', undefined)}
                    className="px-2.5 py-1.5 rounded-lg text-xs text-red-300 hover:bg-red-500/15 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
              {uploadError ? (
                <span className="text-[11px] text-red-300">{uploadError}</span>
              ) : (
                <span className="text-[11px] text-[#8B93A7]">PNG, JPG, WebP under 1.8 MB</span>
              )}
            </div>
          )}

          <StyleSegmented<AccentEffect>
            label="Accent Effects"
            value={style.accentEffect}
            options={[
              { id: 'solid', label: 'Solid' },
              { id: 'gradient', label: 'Gradient' },
              { id: 'neon', label: 'Neon' },
              { id: 'glow', label: 'Glow' },
            ]}
            onChange={(v) => updateStyle('accentEffect', v)}
          />

          <StyleSegmented<CardAppearance>
            label="Card Appearance"
            value={style.cardAppearance}
            options={[
              { id: 'rounded', label: 'Rounded' },
              { id: 'smooth', label: 'Smooth' },
              { id: 'sharp', label: 'Sharp' },
              { id: 'glass', label: 'Glassmorphism' },
            ]}
            onChange={(v) => updateStyle('cardAppearance', v)}
          />

          <StyleSegmented<ShadowEffect>
            label="Shadow Effects"
            value={style.shadowEffect}
            options={[
              { id: 'none', label: 'None' },
              { id: 'soft', label: 'Soft' },
              { id: 'medium', label: 'Medium' },
              { id: 'glow', label: 'Premium Glow' },
            ]}
            onChange={(v) => updateStyle('shadowEffect', v)}
          />

          <StyleSegmented<AnimationLevel>
            label="Animations"
            value={style.animationLevel}
            options={[
              { id: 'off', label: 'Off' },
              { id: 'subtle', label: 'Subtle' },
              { id: 'smooth', label: 'Smooth' },
              { id: 'expressive', label: 'Expressive' },
            ]}
            onChange={(v) => updateStyle('animationLevel', v)}
          />
        </div>
      </div>

      {/* Right: Sticky Live Preview & Save Column */}
      <div className="xl:col-span-5 xl:sticky xl:top-20 space-y-4">
        <div className="rounded-2xl overflow-hidden bg-[#12141E] border border-white/[0.08]">
          <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white">Instant Preview</span>
            <button
              type="button"
              onClick={() => onOpenFullPreview(colors, style)}
              className="text-xs font-medium text-[#A9B5D4] hover:text-white transition-colors"
            >
              Open Full Preview
            </button>
          </div>
          <ThemeMiniPreview
            theme={editingCustomTheme || baseTheme}
            colorsOverride={colors}
            styleOverride={style}
          />
          <div className="p-4 space-y-4">
            {/* Contrast Checkers */}
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-[#0D0F18] border border-white/[0.07]">
                <p className="text-[11px] text-[#8B93A7]">Text / Card</p>
                <div className="flex items-baseline justify-between mt-1">
                  <span className="font-mono font-bold tabular-nums text-white">
                    {textContrast.toFixed(1)}:1
                  </span>
                  <span className={textContrast >= 4.5 ? 'text-emerald-400 text-[11px]' : 'text-amber-400 text-[11px]'}>
                    {textContrast >= 7 ? 'AAA' : textContrast >= 4.5 ? 'AA' : 'Low'}
                  </span>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#0D0F18] border border-white/[0.07]">
                <p className="text-[11px] text-[#8B93A7]">Button Contrast</p>
                <div className="flex items-baseline justify-between mt-1">
                  <span className="font-mono font-bold tabular-nums text-white">
                    {btnContrast.toFixed(1)}:1
                  </span>
                  <span className={btnContrast >= 4.5 ? 'text-emerald-400 text-[11px]' : 'text-amber-400 text-[11px]'}>
                    {btnContrast >= 7 ? 'AAA' : btnContrast >= 4.5 ? 'AA' : 'Low'}
                  </span>
                </div>
              </div>
            </div>

            {/* Palette Swatches */}
            <div className="flex items-center gap-1.5">
              {[
                colors.bgPrimary,
                colors.bgCard,
                colors.bgSidebar,
                colors.accentPrimary,
                colors.accentSecondary,
                colors.textPrimary,
              ].map((sw, i) => (
                <div
                  key={`${sw}-${i}`}
                  className="h-5 flex-1 rounded-md border border-white/15"
                  style={{ backgroundColor: sw }}
                  title={sw}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleSave}
                className="flex-1 min-w-[140px] py-2.5 px-4 rounded-xl orbit-gradient-btn text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                {editingCustomTheme ? 'Update Custom Theme' : 'Save to My Themes'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const src = editingCustomTheme || baseTheme;
                  setColors({ ...src.colors });
                  setStyle({ ...DEFAULT_STYLE_OPTIONS, ...src.style });
                  setHexDrafts({});
                  if (!editingCustomTheme) onResetLiveOverrides();
                }}
                className="py-2.5 px-3.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs font-medium text-white inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>

            {savedNotice && (
              <p className="text-xs text-emerald-400 inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" />
                {savedNotice}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StyleSegmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (val: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-[#C3C9D8]">{label}</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-[#0D0F18] border border-white/[0.07]">
        {options.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`px-2.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white/15 text-white shadow-sm'
                  : 'text-[#8B93A7] hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
