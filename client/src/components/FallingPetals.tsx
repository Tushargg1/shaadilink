import { useMemo } from 'react';

interface PetalConfig {
  id: number;
  left: number;
  duration: number;
  delay: number;
  size: number;
  type: 'rose' | 'marigold';
  drift: number;
  rot: number;
}

export function FallingPetals({ active = true, count = 12 }: { active?: boolean; count?: number }) {
  const petals = useMemo<PetalConfig[]>(() => {
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      left: Math.random() * 96,
      duration: 6 + Math.random() * 8,
      delay: Math.random() * 6,
      size: 14 + Math.random() * 16,
      type: Math.random() > 0.4 ? 'rose' : 'marigold',
      drift: -60 + Math.random() * 120,
      rot: 180 + Math.random() * 360,
    }));
  }, [count]);

  if (!active) return null;

  return (
    <div
      className="pointer-events-none fixed inset-y-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-40 overflow-hidden"
      aria-hidden="true"
    >
      {petals.map((p) => (
        <div
          key={p.id}
          className="falling-petal"
          style={
            {
              left: `${p.left}%`,
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              willChange: 'transform',
              '--petal-x': `${p.drift}px`,
              '--petal-rot': `${p.rot}deg`,
            } as any
          }
        >
          {p.type === 'rose' ? (
            <svg viewBox="0 0 24 24" fill="none" className="h-full w-full drop-shadow-md">
              <path
                d="M12 2C8 6 4 10 4 14C4 18.4 7.6 22 12 22C16.4 22 20 18.4 20 14C20 10 16 6 12 2Z"
                fill="#BE123C"
                opacity="0.85"
              />
              <path
                d="M12 4C9 8 6 11 6 14C6 17.3 8.7 20 12 20C15.3 20 18 17.3 18 14C18 11 15 8 12 4Z"
                fill="#9F1239"
                opacity="0.9"
              />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" className="h-full w-full drop-shadow-md">
              <circle cx="12" cy="12" r="9" fill="#F59E0B" opacity="0.85" />
              <circle cx="12" cy="12" r="6" fill="#D97706" opacity="0.95" />
              <circle cx="12" cy="12" r="3" fill="#B45309" />
            </svg>
          )}
        </div>
      ))}
    </div>
  );
}
