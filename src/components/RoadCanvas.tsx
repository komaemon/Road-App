import React, { useEffect, useRef, useState } from 'react';
import { RoadRenderer } from '../engine/roadRenderer';
import { RoadConfig } from '../types/road';

interface RoadCanvasProps {
  config: RoadConfig;
  onDragOffset: (dx: number, dy: number) => void;
  onDragGuideOffset: (dx: number, dy: number) => void;
  onDoubleTap: () => void;
  onPointerActivity: () => void;
}

type DragTarget = 'road' | 'guide';

function isPointInsideGuide(clientX: number, clientY: number, cfg: RoadConfig): boolean {
  if (!cfg.showGuide) return false;
  const cx = window.innerWidth * 0.5 + cfg.guideOffsetX;
  const cy = window.innerHeight * 0.5 + cfg.guideOffsetY;
  const dx = clientX - cx;
  const dy = clientY - cy;
  const invRad = (-cfg.angleDeg * Math.PI) / 180;
  const localX = dx * Math.cos(invRad) - dy * Math.sin(invRad);
  const localY = dx * Math.sin(invRad) + dy * Math.cos(invRad);
  const pad = 20;
  return (
    Math.abs(localX) <= cfg.guideLength * 0.5 + pad &&
    Math.abs(localY) <= cfg.guideWidth * 0.5 + pad
  );
}

export const RoadCanvas: React.FC<RoadCanvasProps> = ({
  config,
  onDragOffset,
  onDragGuideOffset,
  onDoubleTap,
  onPointerActivity,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const configRef = useRef<RoadConfig>(config);
  configRef.current = config;

  const guideActiveRef = useRef<boolean>(false);
  const [cursorMode, setCursorMode] = useState<'grab' | 'grabbing' | 'move'>('grab');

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
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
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
    const state = dragStateRef.current;
    if (state.active && state.pointerId === e.pointerId) {
      const totalDist = Math.hypot(e.clientX - state.startX, e.clientY - state.startY);
      if (totalDist > 6) {
        state.moved = true;
      }
      if (state.moved) {
        const dx = e.clientX - state.lastX;
        const dy = e.clientY - state.lastY;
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
