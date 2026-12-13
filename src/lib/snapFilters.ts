export type SnapFilterId =
  | 'natural'
  | 'vintage'
  | 'warm'
  | 'bw'
  | 'glow'
  | 'golden'
  | 'cinematic'
  | 'dreamy'
  | 'retro'
  | 'cool'
  | 'soft'
  | 'noir';

export interface SnapFilterPreset {
  id: SnapFilterId;
  name: string;
  cssFilter: string;
  swatchGradient: string;
  overlayColor?: string;
  overlayBlend?: GlobalCompositeOperation;
  vignetteStrength?: number;
  radialGlow?: boolean;
}

export const SNAP_FILTERS: SnapFilterPreset[] = [
  {
    id: 'natural',
    name: 'Natural',
    cssFilter: 'none',
    swatchGradient: 'linear-gradient(135deg, #F8F7FB 0%, #D9D3EA 100%)',
  },
  {
    id: 'vintage',
    name: 'Vintage',
    cssFilter: 'sepia(0.42) contrast(0.94) brightness(1.03) saturate(0.86)',
    swatchGradient: 'linear-gradient(135deg, #C7A689 0%, #7F5D47 100%)',
    overlayColor: 'rgba(196, 152, 98, 0.14)',
    overlayBlend: 'multiply',
    vignetteStrength: 0.25,
  },
  {
    id: 'warm',
    name: 'Warm',
    cssFilter: 'sepia(0.2) saturate(1.28) brightness(1.04) hue-rotate(-6deg)',
    swatchGradient: 'linear-gradient(135deg, #FBBF77 0%, #D96B43 100%)',
    overlayColor: 'rgba(255, 145, 77, 0.12)',
    overlayBlend: 'soft-light',
  },
  {
    id: 'bw',
    name: 'Black & White',
    cssFilter: 'grayscale(1) contrast(1.12) brightness(1.02)',
    swatchGradient: 'linear-gradient(135deg, #F3F4F6 0%, #374151 100%)',
  },
  {
    id: 'glow',
    name: 'Glow',
    cssFilter: 'brightness(1.1) contrast(1.05) saturate(1.18)',
    swatchGradient: 'linear-gradient(135deg, #FDE8FF 0%, #A78BFA 100%)',
    overlayColor: 'rgba(216, 180, 254, 0.16)',
    overlayBlend: 'screen',
    radialGlow: true,
  },
  {
    id: 'golden',
    name: 'Golden',
    cssFilter: 'sepia(0.28) saturate(1.38) brightness(1.07) contrast(1.04)',
    swatchGradient: 'linear-gradient(135deg, #FDE68A 0%, #D97706 100%)',
    overlayColor: 'rgba(245, 185, 66, 0.18)',
    overlayBlend: 'soft-light',
    radialGlow: true,
  },
  {
    id: 'cinematic',
    name: 'Cinematic',
    cssFilter: 'contrast(1.18) saturate(0.92) brightness(0.96) hue-rotate(-8deg)',
    swatchGradient: 'linear-gradient(135deg, #2C5364 0%, #0F2027 100%)',
    overlayColor: 'rgba(22, 78, 99, 0.16)',
    overlayBlend: 'overlay',
    vignetteStrength: 0.36,
  },
  {
    id: 'dreamy',
    name: 'Dreamy',
    cssFilter: 'brightness(1.09) contrast(0.9) saturate(1.16) hue-rotate(8deg)',
    swatchGradient: 'linear-gradient(135deg, #E9D5FF 0%, #93C5FD 100%)',
    overlayColor: 'rgba(192, 132, 252, 0.18)',
    overlayBlend: 'screen',
    radialGlow: true,
  },
  {
    id: 'retro',
    name: 'Retro',
    cssFilter: 'sepia(0.32) contrast(1.14) saturate(1.22) hue-rotate(-12deg)',
    swatchGradient: 'linear-gradient(135deg, #FCA5A5 0%, #7C3AED 100%)',
    overlayColor: 'rgba(234, 179, 8, 0.13)',
    overlayBlend: 'color',
    vignetteStrength: 0.22,
  },
  {
    id: 'cool',
    name: 'Cool',
    cssFilter: 'saturate(0.95) contrast(1.06) brightness(1.02) hue-rotate(14deg)',
    swatchGradient: 'linear-gradient(135deg, #93C5FD 0%, #3B82F6 100%)',
    overlayColor: 'rgba(59, 130, 246, 0.14)',
    overlayBlend: 'soft-light',
  },
  {
    id: 'soft',
    name: 'Soft',
    cssFilter: 'contrast(0.88) brightness(1.08) saturate(0.94)',
    swatchGradient: 'linear-gradient(135deg, #FBCFE8 0%, #DDD6FE 100%)',
    overlayColor: 'rgba(255, 241, 242, 0.14)',
    overlayBlend: 'screen',
  },
  {
    id: 'noir',
    name: 'Noir',
    cssFilter: 'grayscale(1) contrast(1.42) brightness(0.9)',
    swatchGradient: 'linear-gradient(135deg, #4B5563 0%, #09090B 100%)',
    vignetteStrength: 0.45,
  },
];

export function getSnapFilterPreset(filterId?: string | null): SnapFilterPreset {
  return SNAP_FILTERS.find((f) => f.id === filterId) || SNAP_FILTERS[0];
}

export function supportsCanvas2DFilter(): boolean {
  if (typeof document === 'undefined') return false;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  return Boolean(ctx && 'filter' in ctx);
}

/**
 * Draws a video frame or image source onto a 2D canvas with the selected filter baked into pixels.
 */
export function drawFilteredFrameToCanvas(params: {
  ctx: CanvasRenderingContext2D;
  source: CanvasImageSource;
  sourceWidth: number;
  sourceHeight: number;
  targetWidth: number;
  targetHeight: number;
  filterId: SnapFilterId;
  mirrorHorizontal?: boolean;
}): void {
  const {
    ctx,
    source,
    sourceWidth,
    sourceHeight,
    targetWidth,
    targetHeight,
    filterId,
    mirrorHorizontal = false,
  } = params;

  const preset = getSnapFilterPreset(filterId);

  ctx.save();
  ctx.clearRect(0, 0, targetWidth, targetHeight);

  // Center-crop / cover fit
  const srcRatio = sourceWidth / Math.max(1, sourceHeight);
  const dstRatio = targetWidth / Math.max(1, targetHeight);
  let sx = 0;
  let sy = 0;
  let sw = sourceWidth;
  let sh = sourceHeight;

  if (srcRatio > dstRatio) {
    sw = sourceHeight * dstRatio;
    sx = (sourceWidth - sw) / 2;
  } else if (srcRatio < dstRatio) {
    sh = sourceWidth / dstRatio;
    sy = (sourceHeight - sh) / 2;
  }

  if ('filter' in ctx) {
    ctx.filter = preset.cssFilter === 'none' ? 'none' : preset.cssFilter;
  }

  if (mirrorHorizontal) {
    ctx.translate(targetWidth, 0);
    ctx.scale(-1, 1);
  }

  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);
  ctx.restore();

  // Fallback pixel adjustment if browser lacks ctx.filter (e.g. legacy WebKit)
  if (!('filter' in ctx) && preset.id !== 'natural') {
    applyPixelFilterFallback(ctx, targetWidth, targetHeight, preset.id);
  }

  // Optional atmospheric color overlay
  if (preset.overlayColor) {
    ctx.save();
    ctx.globalCompositeOperation = preset.overlayBlend || 'soft-light';
    ctx.fillStyle = preset.overlayColor;
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.restore();
  }

  // Soft radial highlight glow
  if (preset.radialGlow) {
    ctx.save();
    const grad = ctx.createRadialGradient(
      targetWidth * 0.5,
      targetHeight * 0.42,
      targetWidth * 0.05,
      targetWidth * 0.5,
      targetHeight * 0.5,
      targetWidth * 0.72
    );
    grad.addColorStop(0, 'rgba(255, 250, 240, 0.16)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.restore();
  }

  // Vignette edge depth
  if (preset.vignetteStrength && preset.vignetteStrength > 0) {
    ctx.save();
    const rad = Math.max(targetWidth, targetHeight) * 0.72;
    const vig = ctx.createRadialGradient(
      targetWidth / 2,
      targetHeight / 2,
      rad * 0.35,
      targetWidth / 2,
      targetHeight / 2,
      rad
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(10,8,16,${preset.vignetteStrength})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.restore();
  }
}

function applyPixelFilterFallback(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  filterId: SnapFilterId
): void {
  try {
    const imgData = ctx.getImageData(0, 0, width, height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];

      if (filterId === 'bw' || filterId === 'noir') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const c = filterId === 'noir' ? 1.38 : 1.12;
        const v = Math.min(255, Math.max(0, (lum - 128) * c + 128));
        r = g = b = v;
      } else if (filterId === 'vintage' || filterId === 'retro') {
        const sr = r * 0.393 + g * 0.769 + b * 0.189;
        const sg = r * 0.349 + g * 0.686 + b * 0.168;
        const sb = r * 0.272 + g * 0.534 + b * 0.131;
        r = r * 0.6 + sr * 0.4;
        g = g * 0.6 + sg * 0.4;
        b = b * 0.6 + sb * 0.4;
      } else if (filterId === 'warm' || filterId === 'golden') {
        r = Math.min(255, r * 1.12 + 8);
        g = Math.min(255, g * 1.04 + 4);
        b = Math.max(0, b * 0.9);
      } else if (filterId === 'cool' || filterId === 'cinematic') {
        r = Math.max(0, r * 0.92);
        b = Math.min(255, b * 1.1 + 6);
      } else if (filterId === 'glow' || filterId === 'dreamy' || filterId === 'soft') {
        r = Math.min(255, r * 1.08 + 6);
        g = Math.min(255, g * 1.06 + 6);
        b = Math.min(255, b * 1.1 + 8);
      }

      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Non-fatal fallback
  }
}
