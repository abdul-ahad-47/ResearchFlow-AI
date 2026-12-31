import { useEffect, useRef, useState } from 'react';
import {
  clock,
  effect,
  frameLoop,
  init,
  surface,
  type Effect,
  type Frame,
  type FrameLoopHandle,
  type Gpu,
  type Surface,
} from 'vgpu';

import ambientShader from './workspace-ambient.wgsl';

function reportCleanupError(resource: string, error: unknown) {
  console.warn(`[ResearchFlow] Could not dispose ${resource}.`, error);
}

export function LiquidBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gpuReady, setGpuReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !window.isSecureContext || !Reflect.get(navigator, 'gpu')) return;

    let disposed = false;
    let failed = false;
    let gpu: Gpu | undefined;
    let output: Surface | undefined;
    let ambient: Effect | undefined;
    let loop: FrameLoopHandle | undefined;
    let unsubscribeError: (() => void) | undefined;
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');

    const dispose = () => {
      if (disposed) return;
      disposed = true;
      motionPreference.removeEventListener('change', updateLoop);

      const cleanups: Array<[string, () => void]> = [
        ['VGPU frame loop', () => loop?.stop()],
        ['VGPU error listener', () => unsubscribeError?.()],
        ['VGPU effect', () => ambient?.dispose()],
        ['VGPU surface', () => output?.dispose()],
        ['VGPU device', () => gpu?.dispose()],
      ];
      for (const [resource, cleanup] of cleanups) {
        try {
          cleanup();
        } catch (error) {
          reportCleanupError(resource, error);
        }
      }
    };

    const fallback = (error: unknown, deferCleanup = false) => {
      if (disposed || failed) return;
      failed = true;
      console.warn('[ResearchFlow] WebGPU liquid backdrop unavailable; using the CSS fallback.', error);
      setGpuReady(false);
      loop?.stop();
      if (deferCleanup) queueMicrotask(dispose);
      else dispose();
    };

    const render = (currentFrame: Frame) => {
      if (disposed || failed || !gpu || !output || !ambient) return;
      try {
        const activeGpu = gpu;
        const target = output;
        const shader = ambient;
        shader.set({
          ambient: {
            viewport: [target.size[0] / target.dpr, target.size[1] / target.dpr],
            time: motionPreference.matches ? 0 : clock(activeGpu).time,
          },
        });
        currentFrame.pass(
          { target, clear: [0, 0, 0, 0] },
          (pass) => pass.draw(shader),
        );
      } catch (error) {
        fallback(error, true);
      }
    };

    function updateLoop() {
      if (disposed || failed || !gpu) return;
      loop?.stop();
      loop = frameLoop(gpu, render, { fps: motionPreference.matches ? 1 : 30 });
    }

    const initialize = async () => {
      gpu = await init();
      if (disposed) {
        gpu.dispose();
        return;
      }
      output = surface(gpu, canvas, {
        alphaMode: 'premultiplied',
        clearColor: [0, 0, 0, 0],
        dpr: [1, 1.5],
      });
      ambient = effect(gpu, ambientShader, { label: 'researchflow-liquid-ambient' });
      await ambient.compile(output);
      if (disposed) return;

      unsubscribeError = gpu.onError((error) => fallback(error, true));
      void gpu.lost.then((info) => {
        if (!disposed) fallback(new Error(`WebGPU device lost: ${info.message}`));
      });
      motionPreference.addEventListener('change', updateLoop);
      updateLoop();
      setGpuReady(true);
    };

    void initialize().catch((error: unknown) => fallback(error));
    return dispose;
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="rf-liquid-fallback absolute inset-0" />
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 block h-full w-full transition-opacity duration-500 ${
          gpuReady ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
