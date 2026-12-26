import type { Flat } from '@shurfa/core';
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { SceneEvents, TowerScene } from './scene/TowerScene.ts';

type TowerState = { readonly scene: TowerScene | null; readonly failed: boolean };

/** Loads the 3D scene after the first paint; it is by far the largest part of the page. */
export function useTower(canvas: RefObject<HTMLCanvasElement | null>, events: SceneEvents): TowerState {
  const [state, setState] = useState<TowerState>({ scene: null, failed: false });
  const latest = useRef(events);
  useEffect(() => void (latest.current = events));

  useEffect(() => {
    let cancelled = false;
    let scene: TowerScene | null = null;
    import('./scene/TowerScene.ts')
      .then(({ TowerScene: Scene }) => {
        if (cancelled || !canvas.current) return;
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const wanted = new URLSearchParams(location.search).get('quality');
        const forward: SceneEvents = {
          onHover: (flat: Flat | null, at) => latest.current.onHover(flat, at),
          onPick: (flat: Flat | null) => latest.current.onPick(flat),
        };
        scene = new Scene(canvas.current, forward, { still, quality: wanted === null ? null : Number(wanted) });
        setState({ scene, failed: false });
      })
      .catch((error: unknown) => {
        console.error(error);
        if (!cancelled) setState({ scene: null, failed: true });
      });
    return () => {
      cancelled = true;
      scene?.dispose();
      setState({ scene: null, failed: false });
    };
  }, [canvas]);

  return state;
}
