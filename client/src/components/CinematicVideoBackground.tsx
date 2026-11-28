import { useEffect, useRef, useState } from 'react';
import { Film, Sparkles, Flame, Flower2, Sliders } from 'lucide-react';

export interface VideoPreset {
  id: string;
  name: string;
  icon: string;
  url: string;
  description: string;
}

export const VIDEO_PRESETS: VideoPreset[] = [
  {
    id: 'diya-courtyard',
    name: 'Courtyard Diya Lamps',
    icon: '🪔',
    url: '/videos/diya-courtyard.mp4',
    description: 'Flickering royal diya oil lamps in palace courtyard',
  },
  {
    id: 'golden-bokeh',
    name: 'Golden Embers & Bokeh',
    icon: '✨',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    description: 'Shimmering golden lights and luxury bokeh particles',
  },
  {
    id: 'palace-glow',
    name: 'Heritage Palace Glow',
    icon: '🕯️',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
    description: 'Heritage palace glow with traditional warm candlelight',
  },
  {
    id: 'rose-shower',
    name: 'Petal Shower Motion',
    icon: '🌸',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4',
    description: 'Festive red & marigold celebratory shower',
  },
];

interface CinematicVideoBackgroundProps {
  customVideoUrl?: string;
  defaultPresetId?: string;
  children: React.ReactNode;
}

export function CinematicVideoBackground({
  customVideoUrl,
  defaultPresetId = 'diya-courtyard',
  children,
}: CinematicVideoBackgroundProps) {
  const [selectedVideo, setSelectedVideo] = useState<string>(
    customVideoUrl || VIDEO_PRESETS.find((p) => p.id === defaultPresetId)?.url || VIDEO_PRESETS[0].url
  );
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [showControls, setShowControls] = useState(false);
  const [videoLoaded, setVideoLoaded] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Procedural Golden Sparkles Canvas (acts as high-speed fallback & ambient glow)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let width = (canvas.width = canvas.parentElement?.clientWidth || window.innerWidth);
    let height = (canvas.height = canvas.parentElement?.clientHeight || window.innerHeight);

    const particles = Array.from({ length: 45 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: Math.random() * 2.5 + 0.8,
      speedY: -0.3 - Math.random() * 0.5,
      speedX: (Math.random() - 0.5) * 0.4,
      alpha: Math.random() * 0.7 + 0.2,
      pulse: Math.random() * 0.02 + 0.01,
    }));

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      particles.forEach((p) => {
        p.y += p.speedY;
        p.x += p.speedX;
        p.alpha += Math.sin(Date.now() * p.pulse) * 0.01;
        if (p.alpha < 0.1) p.alpha = 0.1;
        if (p.alpha > 0.8) p.alpha = 0.8;

        if (p.y < -10) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(245, 158, 11, ${p.alpha})`;
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#d97706';
        ctx.fill();
      });

      animId = requestAnimationFrame(render);
    };

    render();

    const handleResize = () => {
      if (!canvas || !canvas.parentElement) return;
      width = canvas.width = canvas.parentElement.clientWidth;
      height = canvas.height = canvas.parentElement.clientHeight;
    };

    window.addEventListener('resize', handleResize);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // Ensure video autoplays and loops seamlessly
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.defaultMuted = true;
      videoRef.current.muted = true;
      const playPromise = videoRef.current.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          // Autoplay was prevented, will start on first user tap
        });
      }
    }
  }, [selectedVideo, isVideoEnabled]);

  return (
    <div className="relative w-full overflow-hidden rounded-3xl border-2 border-amber-400/80 bg-black shadow-2xl">
      {/* 1. HTML5 Cinematic Background Video */}
      {isVideoEnabled && selectedVideo && (
        <video
          ref={videoRef}
          key={selectedVideo}
          autoPlay
          loop
          muted
          playsInline
          onLoadedData={() => setVideoLoaded(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-85 transition-opacity duration-700"
        >
          <source src={selectedVideo} type="video/mp4" />
        </video>
      )}

      {/* 2. Procedural Golden Sparkles Canvas (Always adds warm bokeh particles) */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-40 mix-blend-screen"
      />

      {/* 3. Dark Royal Velvet Gradient Overlay (Ensures gold text and envelope pop out while keeping video visible) */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-rose-950/20 to-black/60" />

      {/* 4. Ornate Gold Corner Borders */}
      <div className="pointer-events-none absolute top-3 left-3 h-12 w-12 border-t-2 border-l-2 border-amber-300/60 rounded-tl-lg" />
      <div className="pointer-events-none absolute top-3 right-3 h-12 w-12 border-t-2 border-r-2 border-amber-300/60 rounded-tr-lg" />
      <div className="pointer-events-none absolute bottom-3 left-3 h-12 w-12 border-b-2 border-l-2 border-amber-300/60 rounded-bl-lg" />
      <div className="pointer-events-none absolute bottom-3 right-3 h-12 w-12 border-b-2 border-r-2 border-amber-300/60 rounded-br-lg" />

      {/* 5. Video Preset Controls Toggle (Top Right Pill) */}
      <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
        <button
          onClick={() => setShowControls((v) => !v)}
          type="button"
          title="Customize Cinematic Video Theme"
          className="flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-black/60 px-3 py-1 text-[11px] font-semibold text-amber-200 backdrop-blur-md hover:bg-black/80 transition-all"
        >
          <Film className="h-3 w-3 text-amber-300" />
          <span className="hidden sm:inline">Theme Video</span>
          <Sliders className="h-3 w-3 text-amber-300/80" />
        </button>

        {showControls && (
          <div className="absolute top-9 right-0 z-30 w-56 rounded-2xl border border-amber-400/70 bg-stone-950/95 p-3 text-white shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
              Cinematic Backdrop
            </div>
            <div className="mt-2 space-y-1.5">
              {VIDEO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => {
                    setSelectedVideo(preset.url);
                    setIsVideoEnabled(true);
                  }}
                  type="button"
                  className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition-colors ${
                    selectedVideo === preset.url && isVideoEnabled
                      ? 'bg-amber-400/20 text-amber-200 font-bold border border-amber-400/40'
                      : 'text-stone-300 hover:bg-white/10'
                  }`}
                >
                  <span>{preset.icon}</span>
                  <div>
                    <div className="text-xs">{preset.name}</div>
                  </div>
                </button>
              ))}

              <button
                onClick={() => setIsVideoEnabled((v) => !v)}
                type="button"
                className="mt-2 flex w-full items-center justify-between border-t border-white/10 pt-2 text-[11px] text-amber-200 hover:text-white"
              >
                <span>Video Backdrop:</span>
                <span className="font-bold uppercase text-xs">
                  {isVideoEnabled ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 6. Foreground Content */}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
