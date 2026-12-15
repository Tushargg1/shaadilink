import { useEffect, useRef, useState } from 'react';

export interface VideoPreset {
  id: string;
  name: string;
  icon: string;
  url: string;
  type: 'video' | 'image';
  description: string;
}

export const VIDEO_PRESETS: VideoPreset[] = [
  {
    id: 'diya-courtyard',
    name: 'Courtyard Diya Lamps',
    icon: '🪔',
    url: '/videos/diya-courtyard.mp4',
    type: 'video',
    description: 'Flickering royal diya oil lamps in palace courtyard',
  },
  {
    id: 'balaji-temple',
    name: 'Tirupati Balaji Theme',
    icon: '🛕',
    url: '/themes/balaji/temple.webp',
    type: 'image',
    description: 'Sacred Tirumala Balaji gopuram, 3D golden gates & physics petals',
  },
  {
    id: 'kedarnath',
    name: 'Kedarnath Shiva Theme',
    icon: '🔱',
    url: '/themes/kedarnath/hero-temple.webp',
    type: 'image',
    description: 'Majestic Himalayan Kedarnath mandir, 3D temple doors & shlokas',
  },
  {
    id: 'ram-mandir',
    name: 'Ram Mandir Ayodhya',
    icon: '🪔',
    url: '/themes/ram-mandir/hero-temple.png',
    type: 'image',
    description: 'Grand Shri Ram Janmabhoomi temple, carved gates & divine arti',
  },
  {
    id: 'dagdusheth',
    name: 'Shrimant Dagdusheth',
    icon: '🐘',
    url: '/themes/dagdusheth/hero-temple.webp',
    type: 'image',
    description: 'Pune Dagdusheth Ganpati royal palace theme with sacred blessings',
  },
  {
    id: 'south-indian',
    name: 'Classical South Indian',
    icon: '🌺',
    url: '/themes/south-indian/hero-temple.webp',
    type: 'image',
    description: 'Classical Dravidian gopuram with brass lamp gates & temple trees',
  },
  {
    id: 'beach-coastal',
    name: 'Beach Coastal Theme',
    icon: '🏖️',
    url: '/themes/coastal/hero.mp4',
    type: 'video',
    description: 'Breezy sunset waves & coastal wedding ambiance',
  },
  {
    id: 'royal-blush',
    name: 'Royal Blush Theme',
    icon: '🌸',
    url: '/themes/royal-blush/video-1.mp4',
    type: 'video',
    description: 'Royal blush pink & burgundy palette with golden floral elegance',
  },
  {
    id: 'classical-bloom',
    name: 'Classical Bloom Theme',
    icon: '🌿',
    url: '/themes/classical-bloom/asset-4.webp',
    type: 'image',
    description: 'Ivory & emerald aesthetic with 3D wax seal and royal floral border',
  },
  {
    id: 'golden-bokeh',
    name: 'Golden Embers & Bokeh',
    icon: '✨',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    type: 'video',
    description: 'Shimmering golden lights and luxury bokeh particles',
  },
];

interface CinematicVideoBackgroundProps {
  customVideoUrl?: string;
  activePresetId?: string;
  onSelectPreset?: (preset: VideoPreset) => void;
}

export function CinematicVideoBackground({
  customVideoUrl,
  activePresetId = 'diya-courtyard',
  onSelectPreset,
}: CinematicVideoBackgroundProps) {
  const [internalPresetId, setInternalPresetId] = useState<string>(activePresetId);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const currentPresetId = activePresetId || internalPresetId;
  const selectedPreset: VideoPreset =
    VIDEO_PRESETS.find((p) => p.id === currentPresetId) ||
    (customVideoUrl
      ? {
          id: 'custom',
          name: 'Custom Video',
          icon: '🎬',
          url: customVideoUrl,
          type: 'video',
          description: 'Custom video background',
        }
      : VIDEO_PRESETS[0]);

  const handleSelect = (preset: VideoPreset) => {
    setInternalPresetId(preset.id);
    setIsVideoEnabled(true);
    onSelectPreset?.(preset);
  };

  // Procedural Golden Sparkles Canvas (Always adds warm bokeh particles)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const particles = Array.from({ length: 18 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: Math.random() * 2 + 0.8,
      speedY: -0.3 - Math.random() * 0.4,
      speedX: (Math.random() - 0.5) * 0.3,
      alpha: Math.random() * 0.55 + 0.15,
      pulse: Math.random() * 0.02 + 0.01,
    }));

    const render = () => {
      if (document.hidden) {
        animId = requestAnimationFrame(render);
        return;
      }
      ctx.clearRect(0, 0, width, height);
      const now = Date.now();

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.y += p.speedY;
        p.x += p.speedX;
        p.alpha += Math.sin(now * p.pulse) * 0.01;
        if (p.alpha < 0.1) p.alpha = 0.1;
        if (p.alpha > 0.75) p.alpha = 0.75;

        if (p.y < -10) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(245, 158, 11, ${p.alpha})`;
        ctx.fill();
      }

      animId = requestAnimationFrame(render);
    };

    render();

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    window.addEventListener('resize', handleResize);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // Ensure video autoplays and loops seamlessly
  useEffect(() => {
    if (selectedPreset.type === 'video' && videoRef.current) {
      videoRef.current.defaultMuted = true;
      videoRef.current.muted = true;
      const playPromise = videoRef.current.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          // Autoplay was prevented
        });
      }
    }
  }, [selectedPreset, isVideoEnabled]);

  return (
    <>
      {/* FIXED MOBILE-VIEW BACKGROUND COLUMN */}
      <div className="fixed inset-y-0 left-1/2 -translate-x-1/2 h-full w-full max-w-[430px] overflow-hidden pointer-events-none -z-10 bg-black">
        {isVideoEnabled && selectedPreset.type === 'video' ? (
          <video
            ref={videoRef}
            key={selectedPreset.url}
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 h-full w-full object-cover opacity-85 transition-opacity duration-700"
          >
            <source src={selectedPreset.url} type="video/mp4" />
          </video>
        ) : isVideoEnabled && selectedPreset.type === 'image' ? (
          <div
            className="absolute inset-0 h-full w-full bg-cover bg-center opacity-85 transition-opacity duration-700"
            style={{ backgroundImage: `url(${selectedPreset.url})` }}
          />
        ) : null}

        {/* Ambient Golden Bokeh Embers */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full opacity-35 mix-blend-screen"
        />

        {/* Luxury Dark Vignette Overlay for Readability */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/35 to-black/75" />
      </div>
    </>
  );
}
