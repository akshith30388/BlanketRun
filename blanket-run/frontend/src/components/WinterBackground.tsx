import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';

interface Flake {
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
  opacity: number;
  phase: number;
  layer: number;
}

export function WinterBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);
    let pointerX = 0;
    let pointerY = 0;
    let animId = 0;

    const isMobile = width < 768;
    const flakeCount = prefersReduced ? (isMobile ? 16 : 28) : (isMobile ? 38 : 82);

    const flakes: Flake[] = Array.from({ length: flakeCount }, (_, i) => {
      const layer = i % 3; // 0 = far, 1 = mid, 2 = near foreground
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r: layer === 2 ? 2.4 + Math.random() * 2.3 : layer === 1 ? 1.4 + Math.random() * 1.4 : 0.7 + Math.random() * 0.9,
        speed: layer === 2 ? 0.65 + Math.random() * 0.55 : layer === 1 ? 0.38 + Math.random() * 0.3 : 0.18 + Math.random() * 0.16,
        drift: 0.25 + Math.random() * 0.45,
        opacity: layer === 2 ? 0.62 : layer === 1 ? 0.38 : 0.22,
        phase: Math.random() * Math.PI * 2,
        layer,
      };
    });

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    const onPointerMove = (e: MouseEvent) => {
      if (prefersReduced) return;
      pointerX = (e.clientX / width - 0.5) * 18;
      pointerY = (e.clientY / height - 0.5) * 12;
    };

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('mousemove', onPointerMove, { passive: true });

    let time = 0;
    const draw = () => {
      time += 0.012;
      ctx.clearRect(0, 0, width, height);

      for (const f of flakes) {
        if (!prefersReduced) {
          f.y += f.speed;
          f.x += Math.sin(time + f.phase) * f.drift * 0.55 + 0.12 * (f.layer + 1);
          if (f.y > height + 10) {
            f.y = -10;
            f.x = Math.random() * width;
          }
          if (f.x > width + 12) f.x = -12;
          if (f.x < -12) f.x = width + 12;
        }

        const parallaxFactor = (f.layer + 1) * 0.35;
        const px = f.x + pointerX * parallaxFactor;
        const py = f.y + pointerY * parallaxFactor;

        ctx.beginPath();
        ctx.arc(px, py, f.r, 0, Math.PI * 2);
        if (f.layer === 2) {
          ctx.fillStyle = `rgba(244, 250, 255, ${f.opacity})`;
          ctx.shadowColor = 'rgba(191, 234, 255, 0.55)';
          ctx.shadowBlur = 7;
        } else {
          ctx.fillStyle = `rgba(191, 234, 255, ${f.opacity})`;
          ctx.shadowBlur = 0;
        }
        ctx.fill();
      }
      ctx.shadowBlur = 0;

      if (!prefersReduced) {
        animId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('mousemove', onPointerMove);
    };
  }, [prefersReduced]);

  return (
    <div className="winter-backdrop" aria-hidden="true">
      <div className="aurora-blob aurora-cyan" />
      <div className="aurora-blob aurora-lavender" />
      <div className="aurora-blob aurora-amber" />
      <canvas ref={canvasRef} className="snow-canvas" />
      <div className="frost-vignette" />
      <div className="ice-crystal crystal-1" />
      <div className="ice-crystal crystal-2" />
      <div className="ice-crystal crystal-3" />
    </div>
  );
}
