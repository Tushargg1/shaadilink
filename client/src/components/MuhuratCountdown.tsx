import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isPast: boolean;
}

function calculateTimeLeft(targetDateStr: string): TimeLeft {
  const target = new Date(targetDateStr).getTime();
  const now = new Date().getTime();
  const diff = target - now;

  if (isNaN(target) || diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true };
  }

  return {
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((diff / 1000 / 60) % 60),
    seconds: Math.floor((diff / 1000) % 60),
    isPast: false,
  };
}

export function MuhuratCountdown({ weddingDate }: { weddingDate?: string }) {
  const targetDate = weddingDate || '2026-12-14T18:00:00';
  const [timeLeft, setTimeLeft] = useState<TimeLeft>(() => calculateTimeLeft(targetDate));

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft(calculateTimeLeft(targetDate));
    }, 1000);
    return () => clearInterval(timer);
  }, [targetDate]);

  return (
    <div className="relative mx-auto max-w-xl rounded-2xl border border-amber-300/80 bg-gradient-to-r from-rose-950 via-amber-950 to-rose-950 p-6 text-center text-white shadow-xl">
      <div className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-300">
        <Clock className="h-4 w-4 animate-pulse text-amber-300" />
        <span>शुभ मुहूर्त उल्टी गिनती • Shubh Muhurat Countdown</span>
      </div>

      <div className="mt-5 grid grid-cols-4 gap-2 sm:gap-4">
        {[
          { label: 'DAYS', hindi: 'दिन', val: timeLeft.days },
          { label: 'HOURS', hindi: 'घंटे', val: timeLeft.hours },
          { label: 'MINUTES', hindi: 'मिनट', val: timeLeft.minutes },
          { label: 'SECONDS', hindi: 'सेकंड', val: timeLeft.seconds },
        ].map((unit) => (
          <div
            key={unit.label}
            className="flex flex-col items-center justify-center rounded-xl border border-amber-400/50 bg-black/40 p-2.5 sm:p-4 shadow-inner"
          >
            <span className="font-mono text-2xl sm:text-3xl font-bold tracking-tight text-amber-200">
              {String(unit.val).padStart(2, '0')}
            </span>
            <span className="mt-1 text-[10px] sm:text-xs font-medium uppercase tracking-wider text-amber-100/90">
              {unit.label}
            </span>
            <span className="text-[9px] text-amber-300/80">{unit.hindi}</span>
          </div>
        ))}
      </div>
      {timeLeft.isPast && (
        <div className="mt-3 text-xs font-medium text-amber-200">
          The wedding festivities have commenced! Shubh Vivah!
        </div>
      )}
    </div>
  );
}
