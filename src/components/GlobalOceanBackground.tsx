import { useEffect, useRef, useState } from 'react';

import { createRenderer } from '../../fft-ocean/renderer';
import type { OceanTheme } from '../../fft-ocean/tuning';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function currentOceanTheme(): OceanTheme {
  return document.documentElement.classList.contains('dark') ? 'night' : 'morning';
}

export function GlobalOceanBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<ReturnType<typeof createRenderer> | null>(null);
  const [gpuReady, setGpuReady] = useState(false);
  const [motionEnabled, setMotionEnabled] = useState(false);
  const [diagnostic, setDiagnostic] = useState<string | null>(null);

  useEffect(() => {
    const updateTheme = () => rendererRef.current?.setTheme(currentOceanTheme());
    const observer = new MutationObserver(updateTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    updateTheme();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotionPreference = () => {
      const enabled = !preference.matches;
      setMotionEnabled(enabled);
      if (!enabled) {
        setGpuReady(false);
        setDiagnostic('FFT ocean paused because reduced motion is enabled.');
      } else {
        setDiagnostic(null);
      }
    };

    updateMotionPreference();
    preference.addEventListener('change', updateMotionPreference);
    return () => preference.removeEventListener('change', updateMotionPreference);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!window.isSecureContext) {
      setGpuReady(false);
      setDiagnostic('WebGPU requires a secure context. Run this app on localhost or HTTPS.');
      return;
    }

    if (!Reflect.get(navigator, 'gpu')) {
      setGpuReady(false);
      setDiagnostic('WebGPU is unavailable in this browser or device.');
      return;
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setGpuReady(false);
      setDiagnostic('FFT ocean paused because reduced motion is enabled.');
      return;
    }

    if (!motionEnabled) {
      return;
    }

    let disposed = false;
    let failed = false;
    let renderer: ReturnType<typeof createRenderer> | undefined;

    const showFallback = (error: unknown) => {
      if (disposed || failed) return;
      failed = true;
      setGpuReady(false);
      setDiagnostic(`FFT ocean failed to initialize or render: ${errorMessage(error)}`);
      console.error('[ResearchFlow] FFT ocean failed to initialize or render.', error);
      renderer?.dispose();
    };

    setDiagnostic(null);
    renderer = createRenderer({
      canvas,
      initialTheme: currentOceanTheme(),
      onError: showFallback,
    });
    rendererRef.current = renderer;
    void renderer.ready
      .then(() => {
        if (!disposed && !failed) setGpuReady(true);
      })
      .catch(showFallback);

    return () => {
      disposed = true;
      if (rendererRef.current === renderer) rendererRef.current = null;
      renderer?.dispose();
    };
  }, [motionEnabled]);

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="rf-ocean-atmosphere absolute inset-0" />
        <canvas
          ref={canvasRef}
          className={`rf-ocean-canvas absolute inset-0 block h-full w-full touch-none transition-opacity duration-300 ${
            gpuReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <div className="rf-ocean-contrast pointer-events-none absolute inset-x-0 top-0 h-72" />
      </div>
      {diagnostic && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-3 left-3 z-[100] max-w-md rounded-lg border border-amber-300/30 bg-slate-950/90 px-3 py-2 text-[11px] leading-5 text-amber-100 shadow-xl backdrop-blur"
        >
          <span className="font-semibold">FFT Ocean inactive: </span>
          {diagnostic}
        </div>
      )}
    </>
  );
}
