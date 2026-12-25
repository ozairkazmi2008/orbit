import { useState } from 'react';
import {
  Armchair,
  Award,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Compass,
  Droplets,
  Flower2,
  Footprints,
  Gem,
  LampFloor,
  Layers,
  Moon,
  MousePointerClick,
  PlusSquare,
  Redo2,
  RotateCw,
  Save,
  Shrub,
  Sparkles,
  Sprout,
  Sun,
  Sunset,
  Trash2,
  TreePine,
  Undo2,
  X,
} from 'lucide-react';
import {
  GARDEN_CATALOG,
  GARDEN_CATALOG_BY_ID,
  GARDEN_CATEGORIES,
  GARDEN_JOB_DEFS,
} from '../../../../shared/mafiaNight/gardenCatalog';
import type {
  GardenCategoryId,
  GardenLayoutPresetId,
  GardenState,
  GardenTimeOfDay,
} from '../../../../shared/mafiaNight/types';

const CATEGORY_ICONS: Record<GardenCategoryId, typeof TreePine> = {
  trees: TreePine,
  flowers: Flower2,
  plants: Sprout,
  grass: Sparkles,
  bushes: Shrub,
  furniture: Armchair,
  pathways: Footprints,
  fountains: Droplets,
  lights: LampFloor,
  decorations: Gem,
};

export interface GardenMakeoverPanelProps {
  gardenState: GardenState;
  toolMode: 'place' | 'select';
  activeCatalogId: string | null;
  selectedItemId: string | null;
  previewScale: number;
  canUndo: boolean;
  canRedo: boolean;
  isTouchLayout: boolean;
  onSelectTool: (tool: 'place' | 'select', catalogId?: string | null) => void;
  onRotate: () => void;
  onScaleChange: (scale: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearAll: () => void;
  onDeleteSelected: () => void;
  onDeselect: () => void;
  onSetLighting: (lighting: GardenTimeOfDay) => void;
  onApplyLayout: (presetId: GardenLayoutPresetId) => void;
  onSaveDesign: (name: string) => void;
  onLoadDesign: (designId: string) => void;
  onAcceptJob: (jobId: string) => void;
  onClaimJob: (jobId: string) => void;
  onFocusPoint: (x: number, z: number) => void;
  onExit: () => void;
}

export function GardenMakeoverPanel({
  gardenState,
  toolMode,
  activeCatalogId,
  selectedItemId,
  previewScale,
  canUndo,
  canRedo,
  isTouchLayout,
  onSelectTool,
  onRotate,
  onScaleChange,
  onUndo,
  onRedo,
  onClearAll,
  onDeleteSelected,
  onDeselect,
  onSetLighting,
  onSaveDesign,
  onLoadDesign,
  onAcceptJob,
  onClaimJob,
  onFocusPoint,
  onExit,
}: GardenMakeoverPanelProps) {
  const [activeTab, setActiveTab] = useState<'catalog' | 'jobs' | 'layouts'>('catalog');
  const [activeCategory, setActiveCategory] = useState<GardenCategoryId>('trees');
  const [collapsed, setCollapsed] = useState(false);
  const [designName, setDesignName] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const categoryItems = GARDEN_CATALOG.filter((item) => item.category === activeCategory);
  const selectedPlacedItem = selectedItemId
    ? gardenState.items.find((it) => it.id === selectedItemId) ?? null
    : null;
  const selectedSpec = selectedPlacedItem ? GARDEN_CATALOG_BY_ID[selectedPlacedItem.catalogId] : null;
  const activeCatalogSpec = activeCatalogId ? GARDEN_CATALOG_BY_ID[activeCatalogId] : null;
  const activeScale = selectedPlacedItem ? selectedPlacedItem.scale || 1 : previewScale;

  const readyToClaimCount = gardenState.jobs.filter(
    (j) => j.status === 'completed' && !j.claimed
  ).length;
  const completedCount = gardenState.jobs.filter((j) => j.claimed).length;

  const cycleLighting = () => {
    const order: GardenTimeOfDay[] = ['day', 'dusk', 'night'];
    const idx = order.indexOf(gardenState.lighting);
    onSetLighting(order[(idx + 1) % order.length]);
  };

  const LightingIcon =
    gardenState.lighting === 'day' ? Sun : gardenState.lighting === 'night' ? Moon : Sunset;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 pointer-events-none flex flex-col items-center px-2 sm:px-4 pb-2 sm:pb-3">
      {/* Selected / Placement Status Bar Floating Cleanly Above Dock */}
      <div className="pointer-events-auto mb-1.5 flex flex-wrap items-center justify-center gap-1.5 bg-[#0c1420]/95 border border-[#4ef5ce]/55 rounded-xl px-3 py-1.5 shadow-xl max-w-[96vw]">
        {selectedPlacedItem && selectedSpec ? (
          <>
            <span className="text-xs font-bold text-[#f0be62] truncate max-w-[150px]">
              Selected: {selectedSpec.name}
            </span>
            <button
              type="button"
              onClick={onRotate}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#192638] border border-[#4ef5ce]/50 text-[#d8fff5] text-xs font-semibold inline-flex items-center gap-1 active:scale-95 transition-transform"
            >
              <RotateCw size={13} />
              <span>Rotate</span>
            </button>
            <div className="inline-flex items-center gap-1 bg-[#142032] border border-white/15 rounded-lg px-2 py-1">
              <span className="text-[10px] font-semibold text-[#9fb0c7]">Size</span>
              <button
                type="button"
                onClick={() => onScaleChange(Math.max(0.5, Number((activeScale - 0.1).toFixed(2))))}
                className="w-6 h-6 rounded bg-[#1f2e45] text-[#f3efe6] text-xs font-bold"
                aria-label="Shrink item"
              >
                −
              </button>
              <input
                type="range"
                min={0.5}
                max={1.8}
                step={0.05}
                value={activeScale}
                onChange={(e) => onScaleChange(Number(e.target.value))}
                className="w-16 sm:w-20 accent-[#4ef5ce]"
                aria-label="Resize selected item"
              />
              <button
                type="button"
                onClick={() => onScaleChange(Math.min(1.8, Number((activeScale + 0.1).toFixed(2))))}
                className="w-6 h-6 rounded bg-[#1f2e45] text-[#f3efe6] text-xs font-bold"
                aria-label="Enlarge item"
              >
                +
              </button>
              <span className="text-[10px] font-mono text-[#4ef5ce] tabular-nums w-8 text-right">
                {activeScale.toFixed(1)}x
              </span>
            </div>
            <button
              type="button"
              onClick={onDeleteSelected}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#5b1b27] border border-[#ff7d93]/65 text-[#ffe8ec] text-xs font-semibold inline-flex items-center gap-1 active:scale-95 transition-transform"
            >
              <Trash2 size={13} />
              <span>Delete</span>
            </button>
            <button
              type="button"
              onClick={onDeselect}
              className="min-h-[34px] px-2 py-1 rounded-lg border border-white/15 text-[#b4c0cf] text-xs"
              aria-label="Clear selection"
            >
              <X size={13} />
            </button>
          </>
        ) : toolMode === 'select' ? (
          <>
            <span className="text-xs font-semibold text-[#4ef5ce]">
              Move / Edit: Drag or click any item to reposition, rotate, resize, or delete
            </span>
            <button
              type="button"
              onClick={() => onSelectTool('place', activeCatalogId || 'tree_oak')}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#4ef5ce] text-[#071a16] text-xs font-bold"
            >
              Switch to Place
            </button>
          </>
        ) : (
          <>
            <span className="text-xs font-semibold text-[#4ef5ce] truncate max-w-[160px]">
              Placing: {activeCatalogSpec?.name ?? 'Garden Item'}
            </span>
            <button
              type="button"
              onClick={onRotate}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#192638] border border-[#4ef5ce]/50 text-[#d8fff5] text-xs font-semibold inline-flex items-center gap-1 active:scale-95 transition-transform"
            >
              <RotateCw size={13} />
              <span>Rotate {!isTouchLayout && '(R)'}</span>
            </button>
            <div className="inline-flex items-center gap-1 bg-[#142032] border border-white/15 rounded-lg px-2 py-1">
              <span className="text-[10px] font-semibold text-[#9fb0c7]">Size</span>
              <input
                type="range"
                min={0.5}
                max={1.8}
                step={0.05}
                value={activeScale}
                onChange={(e) => onScaleChange(Number(e.target.value))}
                className="w-16 sm:w-20 accent-[#4ef5ce]"
                aria-label="Placement scale"
              />
              <span className="text-[10px] font-mono text-[#4ef5ce] tabular-nums w-8 text-right">
                {activeScale.toFixed(1)}x
              </span>
            </div>
          </>
        )}
      </div>

      {/* Main Dock Container (No backdrop-blur for peak WebGL FPS) */}
      <div className="pointer-events-auto w-full max-w-5xl bg-[#0d1522]/96 border border-[#4ef5ce]/45 rounded-2xl shadow-2xl overflow-hidden">
        {/* Top Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-white/10 bg-[#111c2d]">
          <div className="flex items-center gap-2 min-w-0">
            <Sprout size={17} className="text-[#4ef5ce] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mafia-display text-xs sm:text-sm font-bold text-[#f6eedb] tracking-wide truncate">
                  Garden Makeover
                </span>
                <span className="text-[11px] font-mono text-[#4ef5ce] tabular-nums">
                  {gardenState.items.length} items
                </span>
                <span className="text-[11px] font-semibold text-[#f0be62] tabular-nums">
                  · {gardenState.points} pts
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            {/* Place / Select Toggle */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('catalog');
                setCollapsed(false);
                onSelectTool('place', activeCatalogId || 'tree_oak');
              }}
              className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 border transition-colors ${
                toolMode === 'place' && activeTab === 'catalog'
                  ? 'bg-[#4ef5ce] border-[#d8fff5] text-[#071a16]'
                  : 'bg-[#172233] border-white/15 text-[#dbe4f0]'
              }`}
            >
              <PlusSquare size={14} />
              <span>Place</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('catalog');
                onSelectTool('select');
              }}
              className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 border transition-colors ${
                toolMode === 'select' && activeTab === 'catalog'
                  ? 'bg-[#f0be62] border-[#fff0c4] text-[#0c121e]'
                  : 'bg-[#172233] border-white/15 text-[#dbe4f0]'
              }`}
            >
              <MousePointerClick size={14} />
              <span>Move / Edit</span>
            </button>

            {/* Undo / Redo */}
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo garden change"
              className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border transition-colors ${
                canUndo
                  ? 'bg-[#172233] border-white/20 text-[#f3efe6] hover:border-[#4ef5ce]/60'
                  : 'bg-[#111927] border-white/8 text-white/25 cursor-not-allowed'
              }`}
            >
              <Undo2 size={15} />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              aria-label="Redo garden change"
              className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border transition-colors ${
                canRedo
                  ? 'bg-[#172233] border-white/20 text-[#f3efe6] hover:border-[#4ef5ce]/60'
                  : 'bg-[#111927] border-white/8 text-white/25 cursor-not-allowed'
              }`}
            >
              <Redo2 size={15} />
            </button>

            {/* Day/Dusk/Night Cycle */}
            <button
              type="button"
              onClick={cycleLighting}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#172233] border border-white/15 text-[#f3efe6] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#f0be62]/60"
              title="Toggle outdoor garden lighting"
            >
              <LightingIcon size={14} className="text-[#f0be62]" />
              <span className="capitalize">{gardenState.lighting}</span>
            </button>

            {/* Layouts & Save */}
            <button
              type="button"
              onClick={() => {
                setCollapsed(false);
                setActiveTab(activeTab === 'layouts' ? 'catalog' : 'layouts');
              }}
              className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 border ${
                activeTab === 'layouts'
                  ? 'bg-[#f0be62] border-[#fff0c4] text-[#0c121e]'
                  : 'bg-[#172233] border-white/15 text-[#dbe4f0]'
              }`}
            >
              <Layers size={14} />
              <span>Layouts</span>
            </button>

            {/* Garden Makeover Jobs */}
            <button
              type="button"
              onClick={() => {
                setCollapsed(false);
                setActiveTab(activeTab === 'jobs' ? 'catalog' : 'jobs');
              }}
              className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 border ${
                activeTab === 'jobs'
                  ? 'bg-[#4ef5ce] border-[#d8fff5] text-[#071a16]'
                  : readyToClaimCount > 0
                    ? 'bg-[#173b34] border-[#4ef5ce] text-[#9ffae4]'
                    : 'bg-[#172233] border-white/15 text-[#dbe4f0]'
              }`}
            >
              <ClipboardCheck size={14} />
              <span>
                Jobs ({completedCount}/{GARDEN_JOB_DEFS.length})
              </span>
            </button>

            {/* Collapse Toggle */}
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[#172233] border border-white/15 text-[#dbe4f0]"
              aria-label={collapsed ? 'Expand garden dock' : 'Collapse garden dock'}
            >
              {collapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {/* Exit Garden Makeover */}
            <button
              type="button"
              onClick={onExit}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#5e2230] border border-[#ff7d93]/70 text-[#fff2f4] text-xs font-bold inline-flex items-center gap-1 active:scale-95 transition-transform"
            >
              <X size={14} />
              <span>Exit</span>
            </button>
          </div>
        </div>

        {/* Collapsible Body */}
        {!collapsed && (
          <div className="p-2.5 sm:p-3 space-y-2.5">
            {activeTab === 'catalog' && (
              <>
                {/* 10 Garden Categories Scroll Strip */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {GARDEN_CATEGORIES.map((cat) => {
                    const Icon = CATEGORY_ICONS[cat.id];
                    const selected = activeCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setActiveCategory(cat.id);
                          const firstInCat = GARDEN_CATALOG.find((i) => i.category === cat.id);
                          if (firstInCat) onSelectTool('place', firstInCat.id);
                        }}
                        className={`shrink-0 min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                          selected
                            ? 'bg-[#1a3a35] border-[#4ef5ce] text-[#d6fff5]'
                            : 'bg-[#141e2e] border-white/10 text-[#a9b8ca] hover:border-white/25'
                        }`}
                      >
                        <Icon size={14} style={{ color: cat.accentHex }} />
                        <span>{isTouchLayout ? cat.shortLabel : cat.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Items Grid / Horizontal Strip */}
                <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
                  {categoryItems.map((item) => {
                    const Icon = CATEGORY_ICONS[item.category];
                    const isPicked = toolMode === 'place' && activeCatalogId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectTool('place', item.id)}
                        className={`shrink-0 w-[142px] sm:w-[162px] text-left p-2 rounded-xl border transition-all active:scale-[0.98] flex flex-col justify-between gap-1.5 ${
                          isPicked
                            ? 'bg-[#16332f] border-2 border-[#4ef5ce] shadow-lg'
                            : 'bg-[#151f30] border border-white/12 hover:border-[#4ef5ce]/50'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <div
                            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border border-white/15"
                            style={{ backgroundColor: `${item.previewColor}28` }}
                          >
                            <Icon size={17} style={{ color: item.previewColor }} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#f3efe6] leading-tight truncate">
                              {item.name}
                            </div>
                            <div className="text-[10px] text-[#8ea0b5] leading-tight">
                              {item.collisionRadius === 0 ? 'Walkable' : '3D Prop'}
                              {item.glbModel ? ' · 3D Asset' : ''}
                            </div>
                          </div>
                        </div>
                        <p className="text-[10px] text-[#b4c2d3] leading-snug line-clamp-2">
                          {item.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {activeTab === 'jobs' && (
              <div className="space-y-2.5 max-h-[220px] sm:max-h-[250px] overflow-y-auto pr-1">
                {gardenState.badges.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pb-1 border-b border-white/10">
                    <span className="text-[11px] font-semibold text-[#f0be62] inline-flex items-center gap-1">
                      <Award size={13} />
                      Earned Badges:
                    </span>
                    {gardenState.badges.map((b) => (
                      <span
                        key={b}
                        className="px-2 py-0.5 rounded-md bg-[#2b2213] border border-[#f0be62]/45 text-[10px] font-semibold text-[#f8db9b]"
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {GARDEN_JOB_DEFS.map((def) => {
                    const jp = gardenState.jobs.find((j) => j.jobId === def.id);
                    const count = jp?.currentCount ?? 0;
                    const status = jp?.status ?? 'available';
                    const claimed = Boolean(jp?.claimed);
                    const pct = Math.min(100, Math.round((count / def.targetCount) * 100));

                    return (
                      <div
                        key={def.id}
                        className="p-2.5 rounded-xl bg-[#151f30] border border-white/12 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold text-[#f3efe6] leading-tight">
                              {def.title}
                            </span>
                            <span className="text-[11px] font-mono text-[#f0be62] shrink-0">
                              +{def.rewardPoints} pts
                            </span>
                          </div>
                          <p className="text-[11px] text-[#a7b6c8] mt-1 leading-snug">
                            {def.description}
                          </p>
                          <div className="text-[10px] text-[#4ef5ce] mt-1">
                            Area: {def.zoneHint}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[10px] text-[#c7d3e3] tabular-nums">
                            <span>
                              Progress: {count}/{def.targetCount}
                            </span>
                            <span>{pct}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#0b111c] overflow-hidden">
                            <div
                              className={`h-full transition-all ${
                                status === 'completed' ? 'bg-[#4ef5ce]' : 'bg-[#f0be62]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>

                          <div className="flex items-center gap-1.5 pt-0.5">
                            <button
                              type="button"
                              onClick={() => onFocusPoint(def.focusPoint.x, def.focusPoint.z)}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#1d2b40] border border-white/15 text-[#dbe4f0] text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <Compass size={12} />
                              <span>Show Area</span>
                            </button>

                            {claimed ? (
                              <span className="flex-1 min-h-[34px] px-2 py-1 rounded-lg bg-[#123029] border border-[#4ef5ce]/45 text-[#4ef5ce] text-[11px] font-bold inline-flex items-center justify-center gap-1">
                                <CheckCircle2 size={13} />
                                <span>Claimed</span>
                              </span>
                            ) : status === 'completed' ? (
                              <button
                                type="button"
                                onClick={() => onClaimJob(def.id)}
                                className="flex-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-[#4ef5ce] text-[#071a16] text-[11px] font-extrabold"
                              >
                                Claim Reward
                              </button>
                            ) : status === 'available' ? (
                              <button
                                type="button"
                                onClick={() => onAcceptJob(def.id)}
                                className="flex-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-[#f0be62] text-[#0c121e] text-[11px] font-extrabold"
                              >
                                Accept Job
                              </button>
                            ) : (
                              <span className="flex-1 min-h-[34px] px-2 py-1 rounded-lg bg-[#1c2638] text-[#f0be62] text-[11px] font-semibold inline-flex items-center justify-center">
                                In Progress
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'layouts' && (
              <div className="space-y-3 max-h-[230px] sm:max-h-[260px] overflow-y-auto pr-1">
                {/* Save Current Design Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSaveDesign(designName || `My Garden ${gardenState.savedDesigns.length + 1}`);
                    setDesignName('');
                  }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input
                    value={designName}
                    onChange={(e) => setDesignName(e.target.value)}
                    maxLength={32}
                    placeholder="Name your garden design..."
                    className="flex-1 min-w-[180px] min-h-[40px] bg-[#151f30] border border-white/15 rounded-xl px-3 py-1.5 text-xs text-[#f3efe6] focus:outline-none focus:border-[#4ef5ce]"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#4ef5ce] text-[#071a16] text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <Save size={14} />
                    <span>Save Garden</span>
                  </button>
                </form>

                {/* Empty Canvas / Clear All Control */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#151f30] border border-white/12">
                  <div className="text-xs text-[#c7d3e3]">
                    <div className="font-bold text-[#f3efe6]">Start Fresh (Empty Garden)</div>
                    <div className="text-[11px] text-[#9fb0c7]">
                      Auto-saved changes restore automatically after restarting.
                    </div>
                  </div>
                  {confirmClear ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmClear(false);
                          onClearAll();
                        }}
                        className="min-h-[36px] px-3 py-1 rounded-lg bg-[#7f1d2f] border border-[#ff7d93] text-[#fff1f2] text-xs font-bold"
                      >
                        Confirm Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#1c2638] border border-white/15 text-[#dbe4f0] text-xs font-semibold"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      disabled={gardenState.items.length === 0}
                      className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-bold inline-flex items-center gap-1 ${
                        gardenState.items.length === 0
                          ? 'bg-[#111927] border-white/10 text-white/30 cursor-not-allowed'
                          : 'bg-[#441822] border-[#ff7d93]/55 text-[#ffdce2]'
                      }`}
                    >
                      <Trash2 size={13} />
                      <span>Clear Garden</span>
                    </button>
                  )}
                </div>

                {/* Saved Designs */}
                {gardenState.savedDesigns.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold text-[#9fb0c7] mb-1.5 inline-flex items-center gap-1">
                      <BookmarkCheck size={13} className="text-[#f0be62]" />
                      <span>Saved Designs</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {gardenState.savedDesigns.map((d) => (
                        <div
                          key={d.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#151f30] border border-white/12"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#f3efe6] truncate">
                              {d.name}
                            </div>
                            <div className="text-[10px] text-[#9fb0c7]">
                              {d.items.length} items · by {d.savedBy}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onLoadDesign(d.id)}
                            className="min-h-[34px] px-3 py-1 rounded-lg bg-[#f0be62] text-[#0c121e] text-xs font-bold shrink-0"
                          >
                            Restore
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {!isTouchLayout && activeTab === 'catalog' && (
              <div className="text-[11px] text-[#8fa1b7] flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-1.5">
                <span>
                  <strong className="text-[#4ef5ce]">Click Lawn</strong> Place ·{' '}
                  <strong className="text-[#4ef5ce]">R</strong> Rotate ·{' '}
                  <strong className="text-[#4ef5ce]">Move / Edit</strong> Drag ·{' '}
                  <strong className="text-[#4ef5ce]">Ctrl+Z/Y</strong> Undo/Redo ·{' '}
                  <strong className="text-[#4ef5ce]">Del</strong> Remove ·{' '}
                  <strong className="text-[#4ef5ce]">Esc</strong> Exit
                </span>
                <span className="text-[#f0be62]">Current: {gardenState.activeLayoutName}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
