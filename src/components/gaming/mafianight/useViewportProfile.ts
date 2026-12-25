import { useEffect, useState } from 'react';

export type DeviceType = 'mobile' | 'tablet' | 'desktop';
export type ViewportOrientation = 'portrait' | 'landscape';

export interface ViewportProfile {
  width: number;
  height: number;
  deviceType: DeviceType;
  orientation: ViewportOrientation;
  isTouchPrimary: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isCompactHeight: boolean;
  isNarrowWidth: boolean;
}

function readViewportProfile(): ViewportProfile {
  if (typeof window === 'undefined') {
    return {
      width: 1280,
      height: 720,
      deviceType: 'desktop',
      orientation: 'landscape',
      isTouchPrimary: false,
      isMobile: false,
      isTablet: false,
      isCompactHeight: false,
      isNarrowWidth: false,
    };
  }

  const width = window.innerWidth;
  const height = window.innerHeight;
  const orientation: ViewportOrientation = height >= width ? 'portrait' : 'landscape';
  const minDim = Math.min(width, height);
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasTouch = (navigator.maxTouchPoints ?? 0) > 0 || coarsePointer;

  let deviceType: DeviceType = 'desktop';
  if (minDim < 600 || (hasTouch && width < 768)) {
    deviceType = 'mobile';
  } else if (minDim < 1024 && (hasTouch || width < 1100)) {
    deviceType = 'tablet';
  }

  return {
    width,
    height,
    deviceType,
    orientation,
    isTouchPrimary: coarsePointer || (hasTouch && deviceType !== 'desktop'),
    isMobile: deviceType === 'mobile',
    isTablet: deviceType === 'tablet',
    isCompactHeight: height < 500,
    isNarrowWidth: width < 430,
  };
}

export function useViewportProfile(): ViewportProfile {
  const [profile, setProfile] = useState<ViewportProfile>(() => readViewportProfile());

  useEffect(() => {
    const update = () => setProfile(readViewportProfile());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    const mq = window.matchMedia?.('(pointer: coarse)');
    mq?.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      mq?.removeEventListener?.('change', update);
    };
  }, []);

  return profile;
}
