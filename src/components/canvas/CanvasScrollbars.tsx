'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { useReactFlow, useViewport } from '@xyflow/react';
import type { Point, Rect } from '../../core/schema/common/primitives';
import styles from './canvas.module.css';

export const CANVAS_SCROLLBAR_SIZE = 15;

interface CanvasScrollbarsProps {
  bounds: Rect;
  locale: 'ru' | 'en';
}

export function CanvasScrollbars({ bounds, locale }: CanvasScrollbarsProps) {
  const rf = useReactFlow();
  const viewport = useViewport();
  const horizontal = useRef<HTMLDivElement>(null);
  const vertical = useRef<HTMLDivElement>(null);
  const synced = useRef({ x: 0, y: 0 });
  const pendingScroll = useRef<Partial<Point>>({});
  const scrollFrame = useRef(-1);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const left = bounds.x * viewport.zoom;
  const top = bounds.y * viewport.zoom;
  const maxX = Math.max(0, bounds.width * viewport.zoom - dimensions.width);
  const maxY = Math.max(0, bounds.height * viewport.zoom - dimensions.height);

  useLayoutEffect(() => {
    const h = horizontal.current;
    const v = vertical.current;
    if (!h || !v) return;
    const measure = () => setDimensions({ width: h.clientWidth, height: v.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(h);
    observer.observe(v);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (horizontal.current) {
      horizontal.current.scrollLeft = Math.min(maxX, Math.max(0, -viewport.x - left));
      synced.current.x = horizontal.current.scrollLeft;
    }
  }, [left, maxX, viewport.x]);

  useLayoutEffect(() => {
    if (vertical.current) {
      vertical.current.scrollTop = Math.min(maxY, Math.max(0, -viewport.y - top));
      synced.current.y = vertical.current.scrollTop;
    }
  }, [maxY, top, viewport.y]);

  useLayoutEffect(() => () => cancelAnimationFrame(scrollFrame.current), []);

  const queueScroll = (axis: keyof Point, value: number) => {
    pendingScroll.current[axis] = value;
    if (scrollFrame.current !== -1) return;
    scrollFrame.current = requestAnimationFrame(() => {
      scrollFrame.current = -1;
      const position = pendingScroll.current;
      pendingScroll.current = {};
      void rf.setViewport({ ...rf.getViewport(), ...position });
    });
  };

  return (
    <>
      <div
        ref={horizontal}
        data-testid="diagram-scroll-horizontal"
        className={`${styles.scrollbar} ${styles.horizontal}`}
        aria-label={locale === 'ru' ? 'Прокрутка диаграммы по горизонтали' : 'Scroll diagram horizontally'}
        role="region"
        tabIndex={maxX > 0 ? 0 : -1}
        onScroll={(event) => {
          const x = event.currentTarget.scrollLeft;
          if (x === synced.current.x) return;
          synced.current.x = x;
          queueScroll('x', -left - x);
        }}
      >
        <div aria-hidden="true" style={{ width: dimensions.width + maxX, height: 1 }} />
      </div>
      <div
        ref={vertical}
        data-testid="diagram-scroll-vertical"
        className={`${styles.scrollbar} ${styles.vertical}`}
        aria-label={locale === 'ru' ? 'Прокрутка диаграммы по вертикали' : 'Scroll diagram vertically'}
        role="region"
        tabIndex={maxY > 0 ? 0 : -1}
        onScroll={(event) => {
          const y = event.currentTarget.scrollTop;
          if (y === synced.current.y) return;
          synced.current.y = y;
          queueScroll('y', -top - y);
        }}
      >
        <div aria-hidden="true" style={{ width: 1, height: dimensions.height + maxY }} />
      </div>
      <div className={styles.corner} aria-hidden="true" />
    </>
  );
}
