import React, { useEffect, useRef } from 'react';
import { RoadRenderer } from '../engine/roadRenderer';
import { RoadConfig } from '../types/road';

interface RoadCanvasProps {
  config: RoadConfig;
  onDragOffset: (dx: number, dy: number) => void;
  onDoubleTap: () => void;
  onPointerActivity: () => void;
}

export const RoadCanvas: React.FC<RoadCanvasProps> = ({
  config,
  onDragOffset,
  onDoubleTap,
  onPointerActivity,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const configRef = useRef<RoadConfig>(config);
  configRef.current = config;

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  }>({
    active: false,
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
      renderer.render(configRef.current);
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
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
    };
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
        onDragOffset(dx, dy);
      }
      return;
    }

    // Wake UI on mouse hover movement (non-drag)
    if (e.pointerType === 'mouse') {
      onPointerActivity();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const state = dragStateRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    const wasMoved = state.moved;
    state.active = false;
    state.pointerId = -1;

    if (!wasMoved) {
      const now = performance.now();
      const prev = lastTapRef.current;
      const dist = Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
      if (now - prev.time < 340 && dist < 44) {
        onDoubleTap();
        lastTapRef.current = { time: 0, x: 0, y: 0 };
      } else {
        lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
        // On mouse single click, ensure panel wakes smoothly
        if (e.pointerType === 'mouse') {
          onPointerActivity();
        }
      }
    }
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="fixed inset-0 block w-full h-full cursor-grab active:cursor-grabbing"
      style={{ touchAction: 'none' }}
    />
  );
};
