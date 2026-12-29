import { useEffect, useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { useTheme } from '../contexts/ThemeContext';

interface Star {
  x: number;
  y: number;
  size: number;
  speed: number;
  phase: number;
  isCross: boolean;
  isGreen: boolean;
}

interface Streak {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

export function CosmicBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { theme } = useTheme();
  const { scrollYProgress } = useScroll();
  const orbitShiftY = useTransform(scrollYProgress, [0, 1], [0, -140]);
  const orbitShiftSlow = useTransform(scrollYProgress, [0, 1], [0, 90]);
  const orbitRotate = useTransform(scrollYProgress, [0, 1], [0, 48]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    const starCount = Math.min(130, Math.max(60, Math.floor((width * height) / 14000)));
    const stars: Star[] = Array.from({ length: starCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      size: Math.random() < 0.16 ? 2.5 : 1.4,
      speed: 0.04 + Math.random() * 0.14,
      phase: Math.random() * Math.PI * 2,
      isCross: Math.random() < 0.14,
      isGreen: Math.random() < 0.12,
    }));

    const streaks: Streak[] = [];
    let lastStreakTime = 0;
    let t = 0;

    const draw = (time: number) => {
      t = time * 0.001;
      ctx.clearRect(0, 0, width, height);

      const isDark = theme === 'dark';
      const starRgb = isDark ? '255,255,255' : '29,29,29';
      const greenRgb = '37,209,98';

      // Scroll parallax offset
      const scrollY = window.scrollY || 0;

      for (const s of stars) {
        s.y -= s.speed;
        if (s.y < -10) {
          s.y = height + 10;
          s.x = Math.random() * width;
        }
        const py = ((s.y - scrollY * 0.06) % height + height) % height;
        const twinkle = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.4 + s.phase));
        const rgb = s.isGreen ? greenRgb : starRgb;
        ctx.fillStyle = `rgba(${rgb}, ${isDark ? twinkle : twinkle * 0.55})`;

        if (s.isCross) {
          const arm = s.size * 2.4;
          ctx.fillRect(s.x - arm, py - 0.5, arm * 2, 1);
          ctx.fillRect(s.x - 0.5, py - arm, 1, arm * 2);
        } else {
          ctx.fillRect(s.x, py, s.size, s.size);
        }
      }

      // Subtle architectural geometric shooting streaks (strictly #25D162 / #FFFFFF / #1D1D1D)
      if (time - lastStreakTime > 3800 && streaks.length < 2) {
        lastStreakTime = time;
        streaks.push({
          x: Math.random() * width * 0.7,
          y: Math.random() * height * 0.45,
          len: 90 + Math.random() * 80,
          speed: 9 + Math.random() * 4,
          alpha: isDark ? 0.65 : 0.45,
        });
      }

      for (let i = streaks.length - 1; i >= 0; i--) {
        const st = streaks[i];
        st.x += st.speed;
        st.y += st.speed * 0.35;
        st.alpha -= 0.012;
        if (st.alpha <= 0 || st.x > width + 100) {
          streaks.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = `rgba(${greenRgb}, ${st.alpha})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(st.x - st.len, st.y - st.len * 0.35);
        ctx.stroke();
        ctx.fillStyle = `rgba(${starRgb}, ${st.alpha})`;
        ctx.fillRect(st.x - 2, st.y - 2, 4, 4);
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [theme]);

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0 brutal-dot-matrix">
      <canvas ref={canvasRef} className="w-full h-full block" />

      {/* Cosmic Orbital Geometry - strictly 4 colors via CSS variables */}
      <motion.div
        style={{ y: orbitShiftY, rotate: orbitRotate }}
        className="fixed -top-40 -right-40 w-[560px] h-[560px] pointer-events-none"
      >
        <svg viewBox="0 0 600 600" className="w-full h-full">
          <circle
            cx="300"
            cy="300"
            r="260"
            fill="none"
            stroke="var(--orbit-line)"
            strokeWidth="1.5"
            strokeDasharray="10 14"
          />
          <circle
            cx="300"
            cy="300"
            r="190"
            fill="none"
            stroke="var(--orbit-line)"
            strokeWidth="1"
          />
          <line x1="300" y1="20" x2="300" y2="580" stroke="var(--orbit-line)" strokeWidth="1" />
          <line x1="20" y1="300" x2="580" y2="300" stroke="var(--orbit-line)" strokeWidth="1" />
          <rect x="294" y="34" width="12" height="12" fill="#25D162" />
          <rect x="484" y="295" width="10" height="10" fill="var(--fg)" opacity="0.5" />
        </svg>
      </motion.div>

      <motion.div
        style={{ y: orbitShiftSlow }}
        className="fixed -bottom-48 -left-48 w-[460px] h-[460px] pointer-events-none opacity-80"
      >
        <svg viewBox="0 0 500 500" className="w-full h-full orbit-reverse">
          <circle
            cx="250"
            cy="250"
            r="210"
            fill="none"
            stroke="var(--orbit-line)"
            strokeWidth="1.5"
            strokeDasharray="4 10"
          />
          <polygon
            points="250,40 432,145 432,355 250,460 68,355 68,145"
            fill="none"
            stroke="var(--orbit-line)"
            strokeWidth="1"
          />
          <rect x="245" y="35" width="10" height="10" fill="#25D162" />
        </svg>
      </motion.div>
    </div>
  );
}
