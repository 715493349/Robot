import { useEffect, useRef } from 'react';
import type { RobotUnit } from '../types/unitree';

interface LidarSlamCanvasProps {
  robot: RobotUnit;
}

const OBSTACLES = [
  { angle: 0.65, dist: 0.52, width: 0.28, label: '墙柱 A' },
  { angle: 2.15, dist: 0.68, width: 0.36, label: '货架 B2' },
  { angle: 3.7, dist: 0.44, width: 0.22, label: '通道桩' },
  { angle: 5.1, dist: 0.74, width: 0.34, label: '设备柜' },
];

export function LidarSlamCanvas({ robot }: LidarSlamCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const robotRef = useRef(robot);
  robotRef.current = robot;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let sweep = 0;

    const renderFrame = () => {
      const r = robotRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || 320;
      const cssH = canvas.clientHeight || 220;
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#0A0D12';
      ctx.fillRect(0, 0, cssW, cssH);

      const cx = cssW / 2;
      const cy = cssH / 2;
      const maxR = Math.min(cx, cy) - 14;

      // Range rings (1m, 2m, 3m)
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      for (const ratio of [0.33, 0.66, 1.0]) {
        ctx.beginPath();
        ctx.arc(cx, cy, maxR * ratio, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Crosshair axes
      ctx.beginPath();
      ctx.moveTo(cx - maxR, cy);
      ctx.lineTo(cx + maxR, cy);
      ctx.moveTo(cx, cy - maxR);
      ctx.lineTo(cx, cy + maxR);
      ctx.stroke();

      const active = r.lidarActive && r.posture !== 'estop';

      if (active) {
        sweep = (sweep + (r.posture === 'trot' || r.posture === 'climb' ? 0.055 : 0.03)) % (Math.PI * 2);

        // Radar sweep sector
        const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, maxR);
        grad.addColorStop(0, 'rgba(14, 165, 233, 0.25)');
        grad.addColorStop(1, 'rgba(14, 165, 233, 0.02)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, maxR, sweep - 0.55, sweep);
        ctx.closePath();
        ctx.fill();

        // Point cloud hits
        const pts = 144;
        for (let i = 0; i < pts; i++) {
          const theta = (i / pts) * Math.PI * 2;
          let radiusRatio = 0.88 + Math.sin(theta * 4) * 0.05;
          let isObstacle = false;
          for (const obs of OBSTACLES) {
            const diff = Math.abs(Math.atan2(Math.sin(theta - obs.angle), Math.cos(theta - obs.angle)));
            if (diff < obs.width) {
              radiusRatio = Math.min(radiusRatio, obs.dist);
              isObstacle = true;
            }
          }
          const px = cx + Math.cos(theta) * maxR * radiusRatio;
          const py = cy + Math.sin(theta) * maxR * radiusRatio;

          ctx.fillStyle = isObstacle && r.obstacleAvoidance ? '#F59E0B' : '#38BDF8';
          ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
        }

        // Planned safe path arc
        if (r.obstacleAvoidance) {
          ctx.strokeStyle = 'rgba(16, 185, 129, 0.75)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.quadraticCurveTo(cx + 12, cy - maxR * 0.35, cx, cy - maxR * 0.7);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('激光雷达已关闭或处于急停状态', cx, cy - 22);
      }

      // Robot Center Marker + Heading Triangle
      ctx.fillStyle = r.posture === 'estop' ? '#F43F5E' : '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 8);
      ctx.lineTo(cx - 6, cy + 6);
      ctx.lineTo(cx + 6, cy + 6);
      ctx.closePath();
      ctx.fill();

      // Distance labels
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.font = '10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('1m', cx + 4, cy - maxR * 0.33 + 10);
      ctx.fillText('2m', cx + 4, cy - maxR * 0.66 + 10);
      ctx.fillText('3m', cx + 4, cy - maxR + 10);

      ctx.restore();
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-56 rounded-xl border border-white/8 bg-[#0A0D12]"
      aria-label="实时激光雷达 SLAM 避障扫描画布"
    />
  );
}
