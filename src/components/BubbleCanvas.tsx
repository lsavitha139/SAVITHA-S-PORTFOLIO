import { useEffect, useRef } from 'react';

interface Bubble {
  x: number;
  y: number;
  radius: number;
  speed: number;
  drift: number;
  phase: number;
  opacity: number;
  rgb: string;
}

const BUBBLE_PALETTE = [
  '45, 212, 191',   // teal-400
  '129, 140, 248',  // indigo-400
  '192, 132, 252',  // purple-400
  '96, 165, 250',   // blue-400
];

export default function BubbleCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const speedScale = prefersReducedMotion ? 0.5 : 1;

    let animationFrameId = 0;
    let width = Math.max(window.innerWidth, document.documentElement.clientWidth, 320);
    let height = Math.max(window.innerHeight, document.documentElement.clientHeight, 480);

    const setCanvasSize = () => {
      const nextWidth = Math.max(window.innerWidth, document.documentElement.clientWidth, 320);
      const nextHeight = Math.max(window.innerHeight, document.documentElement.clientHeight, 480);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = nextWidth;
      height = nextHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    setCanvasSize();

    const count = Math.min(Math.max(Math.floor((width * height) / 65000), 10), 20);
    const pointer = { x: -1000, y: -1000, radius: 130 };
    const bubbles: Bubble[] = [];

    const createBubble = (initial: boolean): Bubble => ({
      x: Math.random() * width,
      y: initial ? Math.random() * height : height + 30 + Math.random() * 50,
      radius: Math.random() * 18 + 8,
      speed: (Math.random() * 1.5 + 0.9) * speedScale,
      drift: (Math.random() - 0.5) * 0.35,
      phase: Math.random() * Math.PI * 2,
      opacity: Math.random() * 0.22 + 0.24,
      rgb: BUBBLE_PALETTE[Math.floor(Math.random() * BUBBLE_PALETTE.length)],
    });

    for (let i = 0; i < count; i += 1) {
      bubbles.push(createBubble(true));
    }

    const handleResize = () => {
      const prevW = width;
      setCanvasSize();
      if (prevW !== width) {
        for (const b of bubbles) {
          b.x = Math.random() * width;
          b.y = Math.random() * height;
        }
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };

    const handleMouseLeave = () => {
      pointer.x = -1000;
      pointer.y = -1000;
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseleave', handleMouseLeave);

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      for (const b of bubbles) {
        b.y -= b.speed;
        b.phase += 0.018 * speedScale;
        b.x += Math.sin(b.phase) * 0.3 + b.drift * speedScale;

        const dx = b.x - pointer.x;
        const dy = b.y - pointer.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < pointer.radius && dist > 0) {
          const force = (pointer.radius - dist) / pointer.radius;
          const angle = Math.atan2(dy, dx);
          b.x += Math.cos(angle) * force * 2.4;
          b.y += Math.sin(angle) * force * 2.4;
        }

        if (b.y + b.radius < -16) {
          const fresh = createBubble(false);
          b.x = fresh.x;
          b.y = fresh.y;
          b.radius = fresh.radius;
          b.speed = fresh.speed;
          b.drift = fresh.drift;
          b.phase = fresh.phase;
          b.opacity = fresh.opacity;
          b.rgb = fresh.rgb;
        }
        if (b.x < -40) b.x = width + 40;
        if (b.x > width + 40) b.x = -40;

        // Luminous glass bubble body
        const grad = ctx.createRadialGradient(
          b.x - b.radius * 0.35,
          b.y - b.radius * 0.35,
          b.radius * 0.05,
          b.x,
          b.y,
          b.radius
        );
        grad.addColorStop(0, `rgba(255, 255, 255, ${b.opacity * 0.75})`);
        grad.addColorStop(0.35, `rgba(${b.rgb}, ${b.opacity * 0.7})`);
        grad.addColorStop(0.85, `rgba(${b.rgb}, ${b.opacity * 0.38})`);
        grad.addColorStop(1, `rgba(${b.rgb}, ${b.opacity * 0.75})`);

        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        // Crisp translucent rim
        ctx.strokeStyle = `rgba(${b.rgb}, ${Math.min(0.85, b.opacity * 1.45)})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();

        // Small specular shine dot
        ctx.beginPath();
        ctx.arc(
          b.x - b.radius * 0.34,
          b.y - b.radius * 0.34,
          Math.max(1.5, b.radius * 0.14),
          0,
          Math.PI * 2
        );
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.75, b.opacity * 1.4)})`;
        ctx.fill();
      }

      animationFrameId = requestAnimationFrame(drawFrame);
    };

    drawFrame();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      id="bubble-canvas"
      aria-hidden="true"
      className="fixed inset-0 z-30 h-screen w-screen pointer-events-none"
    />
  );
}
