import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

interface AnimatedCounterProps {
  value: number | null | undefined;
}

export function AnimatedCounter({ value }: AnimatedCounterProps) {
  const prefersReduced = useReducedMotion();
  const target = typeof value === 'number' && Number.isFinite(value) ? value : null;
  const [display, setDisplay] = useState<number>(target ?? 0);

  useEffect(() => {
    if (target === null) return;
    if (prefersReduced) {
      setDisplay(target);
      return;
    }
    const start = display;
    const diff = target - start;
    if (diff === 0) return;
    const duration = 520;
    const startTime = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      setDisplay(Math.round(start + diff * eased));
      if (elapsed < 1) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, prefersReduced]);

  if (target === null) return <span>—</span>;
  return <span>{display.toLocaleString()}</span>;
}
