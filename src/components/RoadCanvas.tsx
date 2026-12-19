import React, { useEffect, useRef, useState } from 'react';
import { RoadRenderer } from '../engine/roadRenderer';
import { RoadConfig } from '../types/road';

interface RoadCanvasProps {
  config: RoadConfig;
  onDragOffset: (dx: number, dy: number) => void;
  onDragGuideOffset: (dx: number, dy: number) => void;
  onZoomChange: (zoom: number) => void;
  onDoubleTap: () => void;
  onPointerActivity: () => void;
}

type DragTarget = 'road' | 'guide';

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;

function clampZoom(z: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
}

function isPointInsideGuide(clientX: number, clientY: number, cfg: RoadConfig): boolean {
  if (!cfg.showGuide) return false;
  const zoom = clampZoom(cfg.cameraZoom);
  const wx = (clientX - window.innerWidth * 0.5) / zoom;
  const wy = (clientY - window.innerHeight * 0.5) / zoom;
  const dx = wx - cfg.guideOffsetX;
  const dy = wy - cfg.guideOffsetY;
  const invRad = (-cfg.angleDeg * Math.PI) / 180;
  const localX = dx * Math.cos(invRad) - dy * Math.sin(invRad);
  const localY = dx * Math.sin(invRad) + dy * Math.cos(invRad);
  const pad = 22 / zoom;
  const gScale = Math.max(0.5, Math.min(2.5, cfg.guideScale ?? 1));
  const halfLen = (cfg.guideLength * gScale) * 0.5;
  const halfWid = (cfg.guideWidth * gScale) * 0.5;
  return (
    Math.abs(localX) <= halfLen + pad &&
    Math.abs(localY) <= halfWid + pad
  );
}

function getTouchPairDistance(points: Map<number, { x: number; y: number }>): number | null {
  if (points.size < 2) return null;
  const iter = points.values();
  const a = iter.next().value;
  const b = iter.next().value;
  if (!a || !b) return null;
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export const RoadCanvas: React.FC<RoadCanvasProps> = ({
  config,
  onDragOffset,
  onDragGuideOffset,
  onZoomChange,
  onDoubleTap,
  onPointerActivity,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const configRef = useRef<RoadConfig>(config);
  configRef.current = config;

  const onZoomChangeRef = useRef(onZoomChange);
  onZoomChangeRef.current = onZoomChange;
  const onPointerActivityRef = useRef(onPointerActivity);
  onPointerActivityRef.current = onPointerActivity;

  const guideActiveRef = useRef<boolean>(false);
  const [cursorMode, setCursorMode] = useState<'grab' | 'grabbing' | 'move'>('grab');

  const touchPointsRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDistRef = useRef<number | null>(null);
  const suppressTapRef = useRef<boolean>(false);

  const dragStateRef = useRef<{
    active: boolean;
    target: DragTarget;
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  }>({
    active: false,
    target: 'road',
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
  });

  const lastTapRef = useRef<{ time: number; x: number; y: number }>({
    time: 0,
    x: 0,
    y: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new RoadRenderer(canvas);

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      renderer.advance(dt, configRef.current);
      renderer.render(configRef.current, guideActiveRef.current);
      rafId = requestAnimationFrame(frame);
    };

    const handleResize = () => renderer.resize();
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const currentZoom = clampZoom(configRef.current.cameraZoom);
      const nextZoom = clampZoom(currentZoom * Math.exp(-e.deltaY * 0.0012));
      if (Math.abs(nextZoom - currentZoom) > 0.0001) {
        onZoomChangeRef.current(nextZoom);
      }
      onPointerActivityRef.current();
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    canvas.addEventListener('wheel', handleWheel, { passive: false });

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      canvas.removeEventListener('wheel', handleWheel);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (e.pointerType === 'touch') {
      touchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPointsRef.current.size >= 2) {
        // Switch smoothly from single-finger drag to two-finger pinch zoom
        dragStateRef.current.active = false;
        dragStateRef.current.pointerId = -1;
        guideActiveRef.current = false;
        suppressTapRef.current = true;
        pinchDistRef.current = getTouchPairDistance(touchPointsRef.current);
        return;
      }
    }

    const target: DragTarget = isPointInsideGuide(e.clientX, e.clientY, configRef.current)
      ? 'guide'
      : 'road';
    dragStateRef.current = {
      active: true,
      target,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
    };
    guideActiveRef.current = target === 'guide';
    setCursorMode(target === 'guide' ? 'move' : 'grabbing');
    if (e.pointerType === 'mouse') {
      onPointerActivity();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch' && touchPointsRef.current.has(e.pointerId)) {
      touchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPointsRef.current.size >= 2) {
        const nextDist = getTouchPairDistance(touchPointsRef.current);
        const prevDist = pinchDistRef.current;
        if (nextDist && prevDist && prevDist > 4) {
          const currentZoom = clampZoom(configRef.current.cameraZoom);
          const nextZoom = clampZoom(currentZoom * (nextDist / prevDist));
          onZoomChange(nextZoom);
        }
        pinchDistRef.current = nextDist;
        return;
      }
    }

    const state = dragStateRef.current;
    if (state.active && state.pointerId === e.pointerId) {
      const totalDist = Math.hypot(e.clientX - state.startX, e.clientY - state.startY);
      if (totalDist > 6) {
        state.moved = true;
      }
      if (state.moved) {
        const zoom = clampZoom(configRef.current.cameraZoom);
        const dx = (e.clientX - state.lastX) / zoom;
        const dy = (e.clientY - state.lastY) / zoom;
        state.lastX = e.clientX;
        state.lastY = e.clientY;
        if (state.target === 'guide') {
          onDragGuideOffset(dx, dy);
        } else {
          onDragOffset(dx, dy);
        }
      }
      return;
    }

    // Update hover highlight and cursor when mouse glides over the vehicle guide
    if (e.pointerType === 'mouse') {
      const overGuide = isPointInsideGuide(e.clientX, e.clientY, configRef.current);
      guideActiveRef.current = overGuide;
      setCursorMode(overGuide ? 'move' : 'grab');
      onPointerActivity();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') {
      touchPointsRef.current.delete(e.pointerId);
      if (touchPointsRef.current.size < 2) {
        pinchDistRef.current = null;
      }
      if (touchPointsRef.current.size === 0 && suppressTapRef.current) {
        suppressTapRef.current = false;
        dragStateRef.current.active = false;
        dragStateRef.current.pointerId = -1;
        guideActiveRef.current = false;
        setCursorMode('grab');
        return;
      }
    }

    const state = dragStateRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    const wasMoved = state.moved;
    state.active = false;
    state.pointerId = -1;

    if (e.pointerType === 'mouse') {
      const overGuide = isPointInsideGuide(e.clientX, e.clientY, configRef.current);
      guideActiveRef.current = overGuide;
      setCursorMode(overGuide ? 'move' : 'grab');
    } else {
      guideActiveRef.current = false;
      setCursorMode('grab');
    }

    if (!wasMoved) {
      const now = performance.now();
      const prev = lastTapRef.current;
      const dist = Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
      if (now - prev.time < 340 && dist < 44) {
        onDoubleTap();
        lastTapRef.current = { time: 0, x: 0, y: 0 };
      } else {
        lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
        if (e.pointerType === 'mouse') {
          onPointerActivity();
        }
      }
    }
  };

  const handlePointerLeave = () => {
    if (!dragStateRef.current.active) {
      guideActiveRef.current = false;
      setCursorMode('grab');
    }
  };

  const cursorClass =
    cursorMode === 'move'
      ? 'cursor-move'
      : cursorMode === 'grabbing'
      ? 'cursor-grabbing'
      : 'cursor-grab';

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      className={`fixed inset-0 block w-full h-full ${cursorClass}`}
      style={{ touchAction: 'none' }}
    />
  );
};
