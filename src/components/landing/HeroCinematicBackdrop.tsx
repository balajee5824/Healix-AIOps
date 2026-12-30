import React, { useEffect, useRef, useState } from 'react';
import healixSpaceHorizonImg from '../../assets/images/healix_space_horizon_bg_1798554729214.jpg';
import { Hero3DCanvas } from './Hero3DCanvas';
import { ErrorBoundary } from '../ErrorBoundary';

interface HeroCinematicBackdropProps {
  scrollProgressRef: React.MutableRefObject<number>;
}

const HERO_SPACE_VIDEO_SRC = '/hero-space.mp4';

const SPACE_FALLBACK_GRADIENT =
  'radial-gradient(ellipse 68% 45% at 50% 82%, rgba(28, 118, 255, 0.42) 0%, rgba(12, 32, 78, 0.25) 45%, transparent 74%), radial-gradient(ellipse 46% 24% at 50% 78%, rgba(245, 158, 11, 0.22) 0%, transparent 65%), radial-gradient(ellipse 90% 60% at 50% 10%, rgba(10, 18, 42, 0.45) 0%, #000000 72%), #000000';

export const HeroCinematicBackdrop: React.FC<HeroCinematicBackdropProps> = ({
  scrollProgressRef,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [useStaticFallback, setUseStaticFallback] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const mobile = window.matchMedia?.('(max-width: 767px)').matches ?? false;
    return reduced || mobile;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mobileMq = window.matchMedia('(max-width: 767px)');

    const syncPreference = () => {
      setUseStaticFallback(reducedMq.matches || mobileMq.matches);
    };

    syncPreference();
    reducedMq.addEventListener('change', syncPreference);
    mobileMq.addEventListener('change', syncPreference);
    return () => {
      reducedMq.removeEventListener('change', syncPreference);
      mobileMq.removeEventListener('change', syncPreference);
    };
  }, []);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || useStaticFallback || videoFailed) return;
    vid.muted = true;
    const playPromise = vid.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        setVideoFailed(true);
      });
    }
  }, [useStaticFallback, videoFailed]);

  const shouldRenderVideo = !useStaticFallback && !videoFailed;

  return (
    <div
      id="hero-cinematic-backdrop"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#000000]"
    >
      {/* Primary Cinematic Deep-Space Viewport Canvas */}
      <div
        className="absolute inset-x-0 top-0 h-[100svh] min-h-[820px] max-h-[1120px] overflow-hidden"
        style={{ background: SPACE_FALLBACK_GRADIENT }}
      >
        {/* Layer 1: Primary full-bleed cinematic deep-space fly-through video (with instant space horizon poster) or static fallback */}
        {shouldRenderVideo ? (
          <video
            ref={videoRef}
            src={HERO_SPACE_VIDEO_SRC}
            poster={imgFailed ? undefined : healixSpaceHorizonImg}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            disablePictureInPicture
            onError={() => setVideoFailed(true)}
            className="w-full h-full object-cover object-center opacity-[0.94] brightness-[0.88] contrast-[1.1] saturate-[1.1] select-none"
          />
        ) : !imgFailed ? (
          <img
            src={healixSpaceHorizonImg}
            alt=""
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-[50%_62%] opacity-[0.94] md:animate-healix-hero-drift select-none"
          />
        ) : (
          <div
            className="w-full h-full"
            style={{ background: SPACE_FALLBACK_GRADIENT }}
          />
        )}

        {/* Layer 2: Subtle interactive WebGL eclipse light & cosmic parallax */}
        {!useStaticFallback && (
          <div className="absolute inset-0 mix-blend-screen opacity-[0.24]">
            <ErrorBoundary
              fallback={
                <div
                  className="w-full h-full"
                  style={{ background: SPACE_FALLBACK_GRADIENT }}
                />
              }
            >
              <Hero3DCanvas scrollProgressRef={scrollProgressRef} />
            </ErrorBoundary>
          </div>
        )}

        {/* Layer 4a: Top navigation legibility gradient */}
        <div
          className="absolute inset-x-0 top-0 h-40"
          style={{
            background:
              'linear-gradient(180deg, rgba(0, 0, 0, 0.86) 0%, rgba(0, 0, 0, 0.34) 55%, rgba(0, 0, 0, 0) 100%)',
          }}
        />

        {/* Layer 4b: Radial vignette preserving razor-sharp headline contrast while letting the cosmos shine */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 60% 44% at 50% 24%, rgba(0, 0, 0, 0.42) 0%, rgba(0, 0, 0, 0.14) 60%, rgba(0, 0, 0, 0.58) 100%)',
          }}
        />

        {/* Layer 4c: Seamless dissolution into pure black below the hero cosmos */}
        <div
          className="absolute inset-x-0 bottom-0 h-72"
          style={{
            background:
              'linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.72) 55%, #000000 100%)',
          }}
        />
      </div>

      {/* Pure obsidian continuity behind the lower portion of the hero section */}
      <div
        className="absolute inset-x-0 top-[740px] bottom-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.92) 38%, #000000 100%)',
        }}
      />
    </div>
  );
};
