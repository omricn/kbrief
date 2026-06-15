import { useEffect, useRef } from 'react';

const ICONS = [
  { d: 'M3 5h18v14H3V5z M3 5l9 8 9-8' },
  { d: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z', dots: [[8,11],[12,11],[16,11]] },
  { d: 'M3 4h18v18H3V4z M3 10h18 M8 2v4 M16 2v4 M7 15h2 M11 15h2 M15 15h2' },
  { d: 'M15 7H3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z M23 8l-6 4 6 4V8z' },
  { d: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9z M13.73 21a2 2 0 0 1-3.46 0' },
  { d: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75' },
  { d: 'M3 5h18v12H3V5z M1 19h22 M8 19l1-2h6l1 2' },
  { d: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z M12 18h.01' },
  { d: 'M19 18H6a5 5 0 0 1-.64-9.96A7 7 0 0 1 20.8 11.4 4 4 0 0 1 19 18z' },
  { d: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.35-4.35' },
  { d: 'M22 2L11 13 M22 2l-7 20-4-9-9-4 20-7z' },
  { d: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2' },
  { d: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8' },
  { d: 'M3 3h7v7H3V3z M14 3h7v7h-7V3z M14 14h7v7h-7v-7z M3 14h7v7H3v-7z' },
  { d: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z' },
  { d: 'M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48' },
  { d: 'M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9z M15.47 9A5 5 0 1 0 17 12v-1.5a2.5 2.5 0 0 0-5 0V12' },
  { d: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z M4 22V15' },
  { d: 'M5 2h14a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z M12 18h.01' },
];

function rng(n) {
  const x = Math.sin(n * 9301 + 42 * 49297) * 233280;
  return x - Math.floor(x);
}

function drawPattern(canvas) {
  const ctx = canvas.getContext('2d');
  const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
  const color = isDark ? '#707070' : '#b0b0b0';
  const bgRgb = isDark ? '31,31,31' : '244,244,244';

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const count = Math.floor((canvas.width * canvas.height) / 3500);

  for (let i = 0; i < count; i++) {
    const x     = rng(i * 8 + 0) * canvas.width;
    const y     = rng(i * 8 + 1) * canvas.height;
    const large = rng(i * 8 + 6) > 0.65;
    const size  = large ? 22 + rng(i * 8 + 2) * 12 : 14 + rng(i * 8 + 2) * 8;
    const angle = (rng(i * 8 + 3) - 0.5) * 0.6;
    const op    = 0.18 + rng(i * 8 + 4) * 0.14;
    const icon  = ICONS[Math.floor(rng(i * 8 + 5) * ICONS.length)];

    const dx   = (x / canvas.width  - 0.5) * 2;
    const dy   = (y / canvas.height - 0.5) * 2;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const fade = 0.75 + dist * 0.25;

    const scale = size / 24;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.translate(-12, -12);
    ctx.globalAlpha  = op * fade;
    ctx.strokeStyle  = color;
    ctx.lineWidth    = 1.2 / scale;
    ctx.lineCap      = 'round';
    ctx.lineJoin     = 'round';
    ctx.fillStyle    = color;
    ctx.stroke(new Path2D(icon.d));
    if (icon.dots) {
      for (const [dx2, dy2] of icon.dots) {
        ctx.beginPath();
        ctx.arc(dx2, dy2, 1.2 / scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Soft vignette — fades icons near edges so content area reads cleanly
  const grad = ctx.createRadialGradient(
    canvas.width * 0.5, canvas.height * 0.5, canvas.height * 0.1,
    canvas.width * 0.5, canvas.height * 0.5, canvas.height * 0.85
  );
  grad.addColorStop(0,   `rgba(${bgRgb}, 0.0)`);
  grad.addColorStop(0.7, `rgba(${bgRgb}, 0.15)`);
  grad.addColorStop(1,   `rgba(${bgRgb}, 0.5)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

export default function BackgroundPattern() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;

    function resize() {
      canvas.width  = window.innerWidth;
      canvas.height = window.innerHeight;
      drawPattern(canvas);
    }

    resize();
    window.addEventListener('resize', resize);

    // Redraw when theme attribute changes
    const observer = new MutationObserver(() => drawPattern(canvas));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    return () => {
      window.removeEventListener('resize', resize);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position:      'fixed',
        inset:         0,
        width:         '100%',
        height:        '100%',
        pointerEvents: 'none',
        zIndex:        0,
      }}
    />
  );
}
