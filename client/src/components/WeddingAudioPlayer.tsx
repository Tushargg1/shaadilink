import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Music } from 'lucide-react';

class ShehnaiSynth {
  private ctx: AudioContext | null = null;
  private isPlaying = false;
  private droneGain: GainNode | null = null;
  private melodyTimer: any = null;

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  start() {
    this.init();
    if (!this.ctx || this.isPlaying) return;
    this.isPlaying = true;

    // Tanpura Drone (Sa & Pa: C3 & G3 ~ 130.81Hz & 196Hz)
    const masterGain = this.ctx.createGain();
    masterGain.gain.setValueAtTime(0.08, this.ctx.currentTime);
    masterGain.connect(this.ctx.destination);
    this.droneGain = masterGain;

    const createDroneVoice = (freq: number) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start();
    };

    createDroneVoice(130.81); // C3 (Sa)
    createDroneVoice(196.0); // G3 (Pa)

    // Indian Wedding Raga Yaman / Bilawal notes (Sa Re Ga Ma Pa Dha Ni Sa')
    // C4, D4, E4, F#4, G4, A4, B4, C5
    const ragaNotes = [
      261.63, 293.66, 329.63, 369.99, 392.0, 440.0, 493.88, 523.25,
      493.88, 440.0, 392.0, 329.63, 293.66, 261.63
    ];
    let noteIdx = 0;

    const playShehnaiNote = () => {
      if (!this.isPlaying || !this.ctx) return;
      const freq = ragaNotes[noteIdx % ragaNotes.length];
      noteIdx++;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();

      // Reed harmonic (sawtooth with low-pass filter)
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

      // Subtle vibrato (Meend / Gamak characteristic of Shehnai)
      lfo.frequency.setValueAtTime(5.5, this.ctx.currentTime);
      lfoGain.gain.setValueAtTime(2.5, this.ctx.currentTime);
      lfo.connect(osc.frequency);
      lfo.start();

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(950, this.ctx.currentTime);

      const now = this.ctx.currentTime;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);

      osc.start(now);
      osc.stop(now + 1.5);
      lfo.stop(now + 1.5);

      this.melodyTimer = setTimeout(playShehnaiNote, 1200);
    };

    playShehnaiNote();
  }

  stop() {
    this.isPlaying = false;
    if (this.melodyTimer) {
      clearTimeout(this.melodyTimer);
      this.melodyTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export function WeddingAudioPlayer({
  autoStartTrigger = false,
}: {
  autoStartTrigger?: boolean;
}) {
  const [isPlaying, setIsPlaying] = useState(false);
  const synthRef = useRef<ShehnaiSynth | null>(null);

  useEffect(() => {
    synthRef.current = new ShehnaiSynth();
    return () => {
      synthRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (autoStartTrigger && !isPlaying && synthRef.current) {
      synthRef.current.start();
      setIsPlaying(true);
    }
  }, [autoStartTrigger]);

  const toggleAudio = () => {
    if (!synthRef.current) return;
    if (isPlaying) {
      synthRef.current.stop();
      setIsPlaying(false);
    } else {
      synthRef.current.start();
      setIsPlaying(true);
    }
  };

  return (
    <div className="fixed bottom-6 left-6 z-40 flex items-center gap-2.5 rounded-full border border-amber-400/60 bg-rose-950/90 px-3.5 py-2 text-white shadow-2xl backdrop-blur-md transition-all hover:scale-105">
      <button
        onClick={toggleAudio}
        type="button"
        title={isPlaying ? 'Mute Wedding Music' : 'Play Royal Wedding Music'}
        className="flex items-center gap-2 text-xs font-semibold text-amber-200 hover:text-amber-100"
      >
        {isPlaying ? (
          <>
            <div className="flex items-end gap-0.5 h-4 w-4">
              <span className="w-1 bg-amber-300 rounded-full animate-bar-1" />
              <span className="w-1 bg-amber-300 rounded-full animate-bar-2" />
              <span className="w-1 bg-amber-300 rounded-full animate-bar-3" />
            </div>
            <Volume2 className="h-4 w-4 text-amber-300" />
            <span className="hidden sm:inline">Shehnai Playing</span>
          </>
        ) : (
          <>
            <VolumeX className="h-4 w-4 text-rose-300" />
            <Music className="h-3.5 w-3.5 text-amber-300" />
            <span className="hidden sm:inline">Music Muted</span>
          </>
        )}
      </button>
    </div>
  );
}
