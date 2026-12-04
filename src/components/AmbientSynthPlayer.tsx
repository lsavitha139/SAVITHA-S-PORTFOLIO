import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Music, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import type { UploadedFileItem } from '../types/portfolio';
import { isJsonResponse, loadSavedFiles } from '../utils/storage';

interface SynthTrack {
  id: string;
  name: string;
  description: string;
  tempo: number;
  url?: string;
}

const PRESET_TRACKS: SynthTrack[] = [
  {
    id: 'dev_focus',
    name: 'Deep Focus Synthwave',
    description: 'Warm analog pads, sub-bass & arpeggio',
    tempo: 94,
  },
  {
    id: 'lofi_code',
    name: 'Lo-Fi Coding Beats',
    description: 'Rhodes chords, groove bass & soft pulse',
    tempo: 82,
  },
  {
    id: 'cyber_flow',
    name: 'Midnight Cyber Flow',
    description: 'Clean arpeggiated electronics for flow state',
    tempo: 106,
  },
  {
    id: 'ambient_terminal',
    name: 'Zen Terminal Space',
    description: 'Lush deep spatial harmonic chords',
    tempo: 72,
  },
  {
    id: 'retro_sprint',
    name: '8-Bit Sprint Pulse',
    description: 'Crisp upbeat developer chiptune synth',
    tempo: 118,
  },
];

interface Progression {
  chords: number[][];
  bass: number[];
  arp: number[];
}

const TRACK_MUSIC: Record<string, Progression> = {
  // Am9 - Fmaj7 - Cmaj9 - G6
  dev_focus: {
    chords: [
      [220.0, 261.63, 329.63, 493.88],
      [174.61, 220.0, 261.63, 329.63],
      [261.63, 329.63, 392.0, 587.33],
      [196.0, 246.94, 293.66, 329.63],
    ],
    bass: [110.0, 87.31, 130.81, 98.0],
    arp: [440.0, 523.25, 659.25, 783.99, 659.25, 523.25, 493.88, 392.0],
  },
  // Dm9 - G13 - Cmaj7 - Am7
  lofi_code: {
    chords: [
      [293.66, 349.23, 440.0, 523.25],
      [196.0, 246.94, 329.63, 349.23],
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
    ],
    bass: [146.83, 98.0, 130.81, 110.0],
    arp: [587.33, 523.25, 440.0, 392.0, 440.0, 523.25, 659.25, 493.88],
  },
  // Em7 - Cmaj7 - D6 - Bm7
  cyber_flow: {
    chords: [
      [164.81, 196.0, 246.94, 293.66],
      [130.81, 164.81, 196.0, 246.94],
      [146.83, 185.0, 220.0, 246.94],
      [123.47, 146.83, 185.0, 220.0],
    ],
    bass: [82.41, 65.41, 73.42, 61.74],
    arp: [329.63, 392.0, 493.88, 659.25, 587.33, 493.88, 440.0, 392.0],
  },
  // Cmaj9 - Am9
  ambient_terminal: {
    chords: [
      [130.81, 196.0, 246.94, 293.66],
      [110.0, 164.81, 220.0, 246.94],
    ],
    bass: [65.41, 55.0],
    arp: [261.63, 329.63, 392.0, 493.88],
  },
  // Upbeat pentatonic coding sprint
  retro_sprint: {
    chords: [
      [261.63, 329.63, 392.0, 523.25],
      [220.0, 261.63, 329.63, 440.0],
      [174.61, 220.0, 261.63, 349.23],
      [196.0, 246.94, 293.66, 392.0],
    ],
    bass: [130.81, 110.0, 87.31, 98.0],
    arp: [523.25, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25, 587.33],
  },
};

class DeveloperMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private timer: number | null = null;
  private step = 0;

  async start(trackId: string, volume: number, onBeat: (step: number) => void): Promise<boolean> {
    this.stop();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }

    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // Still suspended until user interaction
      }
    }

    if (this.ctx.state !== 'running') {
      return false;
    }

    // Dynamics compressor keeps 100% volume loud, punchy, and distortion-free
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
    this.compressor.knee.setValueAtTime(14, this.ctx.currentTime);
    this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
    this.compressor.attack.setValueAtTime(0.01, this.ctx.currentTime);
    this.compressor.release.setValueAtTime(0.2, this.ctx.currentTime);
    this.compressor.connect(this.ctx.destination);

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = Math.max(0, Math.min(1, volume)) * 0.72;
    this.masterGain.connect(this.compressor);

    const track = PRESET_TRACKS.find((t) => t.id === trackId) || PRESET_TRACKS[0];
    const music = TRACK_MUSIC[track.id] || TRACK_MUSIC.dev_focus;
    // Eighth-note subdivision for smooth developer groove
    const stepMs = Math.round(((60 / track.tempo) / 2) * 1000);

    const playStep = () => {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const barIndex = Math.floor(this.step / 8) % music.chords.length;
      const beatInBar = this.step % 8;
      const chord = music.chords[barIndex];
      const bassFreq = music.bass[barIndex % music.bass.length];
      const isRetro = track.id === 'retro_sprint';
      const isBeatTrack = track.id === 'dev_focus' || track.id === 'lofi_code' || track.id === 'cyber_flow';

      // 1. Warm filtered synth pad on start of bar
      if (beatInBar === 0) {
        const padFilter = this.ctx.createBiquadFilter();
        padFilter.type = 'lowpass';
        padFilter.frequency.setValueAtTime(isRetro ? 2200 : 1250, now);
        padFilter.connect(this.masterGain);

        const barDuration = (stepMs * 8) / 1000;
        for (const freq of chord) {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = isRetro ? 'triangle' : 'sawtooth';
          osc.frequency.setValueAtTime(freq, now);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.11, now + 0.14);
          gain.gain.exponentialRampToValueAtTime(0.001, now + barDuration);
          osc.connect(gain);
          gain.connect(padFilter);
          osc.start(now);
          osc.stop(now + barDuration + 0.05);
        }
      }

      // 2. Warm sub-bass root pulse on beats 0 and 4
      if (beatInBar === 0 || beatInBar === 4) {
        const bassOsc = this.ctx.createOscillator();
        const bassGain = this.ctx.createGain();
        bassOsc.type = isRetro ? 'square' : 'triangle';
        bassOsc.frequency.setValueAtTime(bassFreq, now);
        bassGain.gain.setValueAtTime(0.001, now);
        bassGain.gain.linearRampToValueAtTime(isRetro ? 0.14 : 0.28, now + 0.03);
        bassGain.gain.exponentialRampToValueAtTime(0.001, now + (stepMs * 3.5) / 1000);
        bassOsc.connect(bassGain);
        bassGain.connect(this.masterGain);
        bassOsc.start(now);
        bassOsc.stop(now + (stepMs * 3.5) / 1000 + 0.05);
      }

      // 3. Melodic developer focus pluck / arpeggio
      if (isRetro || beatInBar % 2 === 0 || track.id === 'cyber_flow') {
        const arpFreq = music.arp[this.step % music.arp.length];
        const arpOsc = this.ctx.createOscillator();
        const arpFilter = this.ctx.createBiquadFilter();
        const arpGain = this.ctx.createGain();
        arpOsc.type = isRetro ? 'square' : 'triangle';
        arpOsc.frequency.setValueAtTime(arpFreq, now);
        arpFilter.type = 'lowpass';
        arpFilter.frequency.setValueAtTime(isRetro ? 2800 : 1850, now);
        arpGain.gain.setValueAtTime(0.001, now);
        arpGain.gain.linearRampToValueAtTime(isRetro ? 0.16 : 0.2, now + 0.02);
        arpGain.gain.exponentialRampToValueAtTime(0.001, now + (stepMs * 1.8) / 1000);
        arpOsc.connect(arpFilter);
        arpFilter.connect(arpGain);
        arpGain.connect(this.masterGain);
        arpOsc.start(now);
        arpOsc.stop(now + (stepMs * 1.8) / 1000 + 0.04);
      }

      // 4. Soft muffled kick + subtle hi-hat groove for focus beats
      if (isBeatTrack && (beatInBar === 0 || beatInBar === 4)) {
        const kick = this.ctx.createOscillator();
        const kickGain = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(115, now);
        kick.frequency.exponentialRampToValueAtTime(42, now + 0.11);
        kickGain.gain.setValueAtTime(0.32, now);
        kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        kick.connect(kickGain);
        kickGain.connect(this.masterGain);
        kick.start(now);
        kick.stop(now + 0.16);
      } else if (isBeatTrack && beatInBar % 2 === 1) {
        const hat = this.ctx.createOscillator();
        const hatGain = this.ctx.createGain();
        hat.type = 'triangle';
        hat.frequency.setValueAtTime(4800, now);
        hatGain.gain.setValueAtTime(0.022, now);
        hatGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
        hat.connect(hatGain);
        hatGain.connect(this.masterGain);
        hat.start(now);
        hat.stop(now + 0.04);
      }

      onBeat(this.step);
      this.step += 1;
    };

    playStep();
    this.timer = window.setInterval(playStep, stepMs);
    return true;
  }

  setVolume(volume: number): void {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        Math.max(0, Math.min(1, volume)) * 0.72,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // Ignore disconnect error
      }
      this.masterGain = null;
    }
    if (this.compressor) {
      try {
        this.compressor.disconnect();
      } catch {
        // Ignore disconnect error
      }
      this.compressor = null;
    }
  }
}

export default function AmbientSynthPlayer() {
  const [expanded, setExpanded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('selected_music_track');
      if (saved && (PRESET_TRACKS.some((t) => t.id === saved) || saved.startsWith('upload-'))) {
        return saved;
      }
      return 'dev_focus';
    } catch {
      return 'dev_focus';
    }
  });
  const [volume, setVolume] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('music_player_volume_v2');
      return saved ? parseFloat(saved) : 1.0;
    } catch {
      return 1.0;
    }
  });
  const [customTracks, setCustomTracks] = useState<SynthTrack[]>([]);
  const [bars, setBars] = useState<number[]>([35, 65, 45, 80, 55]);

  const synthRef = useRef<DeveloperMusicEngine | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const userPausedRef = useRef(false);
  const playingRef = useRef(false);
  const volumeRef = useRef(volume);
  const selectedIdRef = useRef(selectedId);
  const allTracksRef = useRef<SynthTrack[]>(PRESET_TRACKS);

  if (!synthRef.current) {
    synthRef.current = new DeveloperMusicEngine();
  }

  const allTracks = [...PRESET_TRACKS, ...customTracks];
  const currentTrack = allTracks.find((t) => t.id === selectedId) || PRESET_TRACKS[0];

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    allTracksRef.current = [...PRESET_TRACKS, ...customTracks];
  }, [customTracks]);

  const stopAll = useCallback(() => {
    synthRef.current?.stop();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
  }, []);

  const startTrack = useCallback(
    async (track: SynthTrack) => {
      stopAll();
      if (track.url) {
        const audio = new Audio(track.url);
        audio.loop = true;
        audio.volume = Math.max(0, Math.min(1, volumeRef.current));
        audioRef.current = audio;
        try {
          await audio.play();
          setPlaying(true);
          return true;
        } catch {
          setPlaying(false);
          return false;
        }
      }

      const started = await synthRef.current?.start(track.id, volumeRef.current, () => {
        setBars([
          Math.floor(Math.random() * 65) + 25,
          Math.floor(Math.random() * 75) + 25,
          Math.floor(Math.random() * 60) + 30,
          Math.floor(Math.random() * 80) + 20,
          Math.floor(Math.random() * 60) + 30,
        ]);
      });
      setPlaying(Boolean(started));
      return Boolean(started);
    },
    [stopAll]
  );

  // Load admin-uploaded custom audio tracks & auto-start on load or first visitor interaction
  const loadAudioTracks = useCallback(async () => {
    const localFiles = await loadSavedFiles();
    const merged: UploadedFileItem[] = [...localFiles];
    try {
      const res = await fetch(`/api/downloads?_t=${Date.now()}`, { cache: 'no-store' });
      if (isJsonResponse(res)) {
        const list = (await res.json()) as UploadedFileItem[];
        for (const item of list) {
          if (!merged.some((existing) => existing.filename === item.filename)) {
            merged.push(item);
          }
        }
      }
    } catch {
      // Ignore network fetch error on static host
    }
    const audioFiles = merged.filter((f) => /\.(mp3|wav|m4a|ogg|mpeg)$/i.test(f.filename));
    setCustomTracks(
      audioFiles.map((f) => ({
        id: `upload-${f.filename}`,
        name: f.filename.replace(/_/g, ' ').replace(/\.[^/.]+$/, ''),
        description: 'Custom Audio Track',
        tempo: 94,
        url: f.url,
      }))
    );
  }, []);

  useEffect(() => {
    void loadAudioTracks();

    const onFilesUpdated = () => {
      void loadAudioTracks();
    };
    window.addEventListener('portfolio-files-updated', onFilesUpdated);

    const tryAutoplay = () => {
      if (userPausedRef.current || playingRef.current) return;
      const track =
        allTracksRef.current.find((t) => t.id === selectedIdRef.current) || PRESET_TRACKS[0];
      void startTrack(track);
    };

    tryAutoplay();

    const onFirstGesture = () => {
      tryAutoplay();
    };

    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('click', onFirstGesture, { passive: true });
    window.addEventListener('touchstart', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });
    window.addEventListener('wheel', onFirstGesture, { passive: true });
    window.addEventListener('scroll', onFirstGesture, { passive: true });

    return () => {
      window.removeEventListener('portfolio-files-updated', onFilesUpdated);
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('click', onFirstGesture);
      window.removeEventListener('touchstart', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
      window.removeEventListener('wheel', onFirstGesture);
      window.removeEventListener('scroll', onFirstGesture);
      stopAll();
    };
  }, [loadAudioTracks, startTrack, stopAll]);

  const togglePlay = () => {
    if (playing) {
      userPausedRef.current = true;
      stopAll();
      setPlaying(false);
    } else {
      userPausedRef.current = false;
      void startTrack(currentTrack);
    }
  };

  const handleTrackChange = (id: string) => {
    setSelectedId(id);
    try {
      localStorage.setItem('selected_music_track', id);
    } catch {
      // Ignore storage error
    }
    const next = allTracks.find((t) => t.id === id) || PRESET_TRACKS[0];
    userPausedRef.current = false;
    void startTrack(next);
  };

  const handleVolumeChange = (nextVol: number) => {
    setVolume(nextVol);
    try {
      localStorage.setItem('music_player_volume_v2', String(nextVol));
    } catch {
      // Ignore storage error
    }
    synthRef.current?.setVolume(nextVol);
    if (audioRef.current) {
      audioRef.current.volume = nextVol;
    }
  };

  return (
    <div className="fixed bottom-3 right-3 z-40 sm:bottom-4 sm:right-4 print:hidden">
      <div
        className={`overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c0e]/95 shadow-2xl backdrop-blur-xl transition-all ${
          expanded ? 'w-[calc(100vw-1.5rem)] max-w-xs sm:w-72' : 'w-auto sm:w-72'
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-3 py-2 sm:px-3.5 sm:py-2.5">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Pause developer music' : 'Play developer music'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 transition-colors cursor-pointer"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
          </button>

          <div className={`${expanded ? 'block' : 'hidden sm:block'} min-w-0 flex-1`}>
            <p className="truncate text-xs font-semibold text-slate-200">{currentTrack.name}</p>
            <p className="truncate text-[11px] font-mono text-slate-400">
              {playing ? `Playing · ${Math.round(volume * 100)}%` : `Dev Music · ${Math.round(volume * 100)}%`}
            </p>
          </div>

          <div className="flex items-end gap-0.5 h-4 px-1" aria-hidden="true">
            {bars.map((h, i) => (
              <span
                key={i}
                className="w-0.5 rounded-full bg-teal-400 transition-all duration-200"
                style={{ height: playing ? `${h}%` : '22%' }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-label={expanded ? 'Collapse audio controls' : 'Expand audio controls'}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
        </div>

        {expanded && (
          <div className="space-y-3 border-t border-white/10 px-3.5 py-3 text-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleVolumeChange(volume > 0 ? 0 : 1.0)}
                aria-label={volume === 0 ? 'Unmute' : 'Mute'}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                {volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={volume}
                onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                aria-label="Audio volume"
                className="h-1.5 w-full cursor-pointer accent-indigo-500"
              />
              <span className="w-9 text-right font-mono text-[11px] text-indigo-300 tabular-nums">
                {Math.round(volume * 100)}%
              </span>
            </div>

            <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
              {allTracks.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => handleTrackChange(track.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                    track.id === currentTrack.id
                      ? 'bg-indigo-500/20 text-indigo-300 font-semibold'
                      : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Music className="h-3 w-3 shrink-0" />
                    <span className="truncate">{track.name}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
