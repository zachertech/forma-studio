import { useEffect, useRef } from "react";
import { Pause, Play, Sparkle } from "lucide-react";

type Props = {
  paused: boolean;
  toggle: () => void;
  inspire: () => void;
};

export function Orbit({ paused, toggle, inspire }: Props) {
  const field = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = field.current!;
    const ctx = canvas.getContext("2d");
    if (!ctx || paused) return;
    const scene = canvas.parentElement!;
    const hero = scene.parentElement!;
    let width = 0,
      height = 0,
      frame = 0,
      last = 0,
      seconds = 0;
    let visible = false,
      targetX = 0,
      targetY = 0,
      x = 0,
      y = 0;
    const stars = Array.from({ length: 140 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.85,
      z: 0.2 + Math.random() * 0.8,
      phase: Math.random() * Math.PI * 2,
    }));
    function resize() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const ratio = Math.min(devicePixelRatio, 1.75);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx!.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    function move(e: PointerEvent) {
      if (e.pointerType === "touch") return;
      targetX = e.clientX / width - 0.5;
      targetY = (e.clientY + scrollY) / height - 0.5;
    }
    function reset() {
      targetX = targetY = 0;
    }
    function render(now: number) {
      frame = requestAnimationFrame(render);
      // Skip work in high-refresh displays and while the gallery covers the sky.
      if (now - last < 1000 / 50) return;
      seconds += Math.min(48, now - last) / 1000;
      last = now;
      x += (targetX - x) * 0.09;
      y += (targetY - y) * 0.09;
      scene.style.setProperty("--px", (-x * 36).toFixed(1) + "px");
      scene.style.setProperty("--py", (-y * 26).toFixed(1) + "px");
      scene.style.setProperty("--scroll", (scrollY * 0.27).toFixed(1) + "px");
      const g = ctx!;
      g.clearRect(0, 0, width, height);
      g.fillStyle = "#fff";
      for (const s of stars) {
        const blink = Math.sin(seconds * (1 + s.z) + s.phase);
        const sx =
          s.x * width - x * s.z * 85 + 6 * Math.sin(seconds * 0.26 + s.phase);
        const sy =
          s.y * height - y * s.z * 64 - 8 * Math.cos(seconds * 0.38 + s.phase);
        const size = s.z * (1.1 + 0.38 * blink);
        g.globalAlpha = 0.55 + 0.43 * blink;
        g.beginPath();
        g.arc(sx, sy, size, 0, 2 * Math.PI);
        g.fill();
        if (s.z > 0.91) {
          g.fillRect(sx - size * 3, sy - 0.35, size * 6, 0.7);
          g.fillRect(sx - 0.35, sy - size * 3, 0.7, size * 6);
        }
      }
      // Each meteor is a short-lived trail with a different trajectory.
      for (let i = 0; i < 5; i++) {
        const t = (seconds + i * 1.65 + 0.65) % 8.25;
        if (t > 1.8) continue;
        g.globalAlpha = 0.86 * Math.sin((Math.PI * t) / 1.8);
        const dx = Math.min(200, width * 0.2);
        const mx = [0.42, 0.91, 0.24, 0.71, 1.07][i] * width - t * dx * 1.42;
        const my = [0.04, 0.1, 0.23, -0.09, 0.27][i] * height + t * dx * 0.71;
        const trail = g.createLinearGradient(mx, my, mx + dx, my - dx / 2);
        trail.addColorStop(0, "#fff");
        trail.addColorStop(0.12, "#cdd8ffad");
        trail.addColorStop(1, "#9c88ff00");
        g.strokeStyle = trail;
        g.lineWidth = 1.3;
        g.beginPath();
        g.moveTo(mx, my);
        g.lineTo(mx + dx, my - dx / 2);
        g.stroke();
        g.beginPath();
        g.arc(mx, my, 1.5, 0, 7);
        g.fill();
      }
    }
    function play() {
      cancelAnimationFrame(frame);
      if (visible && !document.hidden) frame = requestAnimationFrame(render);
    }
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      play();
    });
    visibility.observe(hero);
    hero.addEventListener("pointermove", move);
    hero.addEventListener("pointerleave", reset);
    document.addEventListener("visibilitychange", play);
    return () => {
      cancelAnimationFrame(frame);
      visibility.disconnect();
      observer.disconnect();
      hero.removeEventListener("pointermove", move);
      hero.removeEventListener("pointerleave", reset);
      document.removeEventListener("visibilitychange", play);
      ctx.clearRect(0, 0, width, height);
      scene.removeAttribute("style");
    };
  }, [paused]);

  const label = paused ? "播放背景动效" : "暂停背景动效";
  return (
    <>
      <div className="orbit">
        <div className="dawn" aria-hidden />
        <canvas ref={field} aria-hidden />
        <div className="planet" aria-hidden>
          <div />
        </div>
        <div className="pilot">
          <button
            onClick={inspire}
            aria-label="随机灵感"
            title="给我一个随机灵感"
          >
            <span className="suit">
              <Sparkle fill="currentColor" />
            </span>
          </button>
          <span className="pilotTip" aria-hidden>
            给我一个灵感
          </span>
        </div>
      </div>
      <button
        className="motion ic"
        aria-label={label}
        title={label}
        onClick={toggle}
      >
        {paused ? <Play fill="currentColor" /> : <Pause fill="currentColor" />}
      </button>
    </>
  );
}
