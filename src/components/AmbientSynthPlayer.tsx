import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Disc3,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { UploadedFileItem } from '../types/portfolio';
import { isJsonResponse, loadSavedFiles } from '../utils/storage';

interface SynthTrack {
  id: string;
  name: string;
  description: string;
  badge: string;
  tempo: number;
  url?: string;
}

const PRESET_TRACKS: SynthTrack[] = [
  {
    id: 'dreamy_atmosphere',
    name: 'Dreamy Synth Atmosphere',
    description: 'Lush wide analog pads, shimmer echo & floating melody',
    badge: 'Ambient',
    tempo: 66,
  },
  {
    id: 'warm_melody',
    name: 'Warm Piano Melody',
    description: 'Soft Rhodes electric keys & lyrical singing melody',
    badge: 'Keys',
    tempo: 74,
  },
  {
    id: 'starlight_chime',
    name: 'Starlight Chime Echoes',
    description: 'Sparkling celesta echoes & serene harmonic wash',
    badge: 'Chime',
    tempo: 70,
  },
  {
    id: 'coding_lofi',
    name: 'Lo-Fi Midnight Keys',
    description: 'Soulful jazz chords & warm late-night focus groove',
    badge: 'Lo-Fi',
    tempo: 80,
  },
  {
    id: 'zen_space',
    name: 'Zen Deep Atmosphere',
    description: 'Calm meditative ambient chords & soft harmonic bells',
    badge: 'Zen',
    tempo: 60,
  },
];

interface AtmosphericScore {
  chords: number[][];
  bass: number[];
  melody: Array<number | null>;
  shimmer: Array<number | null>;
  style: 'dreamy' | 'piano' | 'chime' | 'lofi' | 'zen';
}

const TRACK_MUSIC: Record<string, AtmosphericScore> = {
  // Fmaj9 - Cmaj9 - Am9 - G6 (warm, dreamy, cinematic)
  dreamy_atmosphere: {
    style: 'dreamy',
    chords: [
      [174.61, 220.0, 261.63, 329.63, 392.0],
      [130.81, 196.0, 246.94, 293.66, 329.63],
      [110.0, 164.81, 220.0, 246.94, 329.63],
      [196.0, 246.94, 293.66, 329.63, 440.0],
    ],
    bass: [87.31, 65.41, 110.0, 98.0],
    melody: [
      523.25, null, null, 659.25, 587.33, null, 523.25, null,
      493.88, null, null, 587.33, 523.25, null, 392.0, null,
      440.0, null, null, 523.25, 493.88, null, 440.0, 392.0,
      440.0, null, 493.88, null, 587.33, null, 523.25, null,
    ],
    shimmer: [
      null, null, 783.99, null, null, 1046.5, null, null,
      null, null, 783.99, null, null, 987.77, null, null,
      null, null, 659.25, null, null, 880.0, null, null,
      null, null, 783.99, null, null, 987.77, null, null,
    ],
  },
  // Cmaj9 - Am9 - Fmaj9 - G6
  warm_melody: {
    style: 'piano',
    chords: [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 329.63],
    ],
    bass: [130.81, 110.0, 87.31, 98.0],
    melody: [
      659.25, null, 587.33, 523.25, 493.88, null, 392.0, 523.25,
      587.33, null, 523.25, 440.0, 392.0, null, 329.63, 440.0,
      523.25, null, 659.25, 587.33, 523.25, null, 440.0, 392.0,
      440.0, null, 493.88, 587.33, 523.25, null, 392.0, null,
    ],
    shimmer: Array(32).fill(null),
  },
  // Gmaj7 - Em9 - Cmaj9 - D6
  starlight_chime: {
    style: 'chime',
    chords: [
      [196.0, 246.94, 293.66, 369.99],
      [164.81, 196.0, 246.94, 369.99],
      [130.81, 196.0, 246.94, 293.66],
      [146.83, 220.0, 246.94, 369.99],
    ],
    bass: [98.0, 82.41, 130.81, 146.83],
    melody: [
      587.33, null, 739.99, null, 659.25, null, 587.33, null,
      493.88, null, 587.33, 659.25, 587.33, null, 493.88, null,
      392.0, null, 493.88, 587.33, 659.25, null, 587.33, 493.88,
      440.0, null, 587.33, null, 739.99, null, 587.33, null,
    ],
    shimmer: [
      null, 987.77, null, 1174.66, null, null, 987.77, null,
      null, 783.99, null, 987.77, null, null, 783.99, null,
      null, 783.99, null, 987.77, null, null, 783.99, null,
      null, 880.0, null, 1174.66, null, null, 880.0, null,
    ],
  },
  // Dm9 - G13 - Cmaj7 - Am7
  coding_lofi: {
    style: 'lofi',
    chords: [
      [293.66, 349.23, 440.0, 523.25],
      [196.0, 246.94, 329.63, 349.23],
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
    ],
    bass: [146.83, 98.0, 130.81, 110.0],
    melody: [
      659.25, null, 587.33, 523.25, 440.0, null, 523.25, null,
      587.33, null, 523.25, 493.88, 392.0, null, 440.0, 493.88,
      523.25, null, 493.88, 440.0, 392.0, null, 329.63, 392.0,
      440.0, null, 523.25, 587.33, 523.25, null, 440.0, null,
    ],
    shimmer: Array(32).fill(null),
  },
  // Cmaj9 - Am9
  zen_space: {
    style: 'zen',
    chords: [
      [130.81, 196.0, 246.94, 293.66, 329.63],
      [110.0, 164.81, 220.0, 246.94, 329.63],
    ],
    bass: [65.41, 55.0],
    melody: [
      523.25, null, null, 659.25, 587.33, null, null, 493.88,
      440.0, null, null, 523.25, 493.88, null, null, 392.0,
    ],
    shimmer: [
      null, null, 783.99, null, null, null, 987.77, null,
      null, null, 659.25, null, null, null, 783.99, null,
    ],
  },
};

const WAV_URL_CACHE = new Map<string, string>();
const TWO_PI = Math.PI * 2;

function renderTrackToWavUrl(trackId: string): string {
  const existing = WAV_URL_CACHE.get(trackId);
  if (existing) return existing;

  const track = PRESET_TRACKS.find((t) => t.id === trackId) || PRESET_TRACKS[0];
  const music = TRACK_MUSIC[track.id] || TRACK_MUSIC.dreamy_atmosphere;
  const sampleRate = 44100;
  const stepSec = 60 / track.tempo / 2;
  const totalSteps = music.melody.length;
  const totalSamples = Math.floor(sampleRate * stepSec * totalSteps);

  const dryL = new Float32Array(totalSamples);
  const dryR = new Float32Array(totalSamples);

  const addStereoSample = (idx: number, valL: number, valR: number) => {
    const wrapped = idx % totalSamples;
    dryL[wrapped] += valL;
    dryR[wrapped] += valR;
  };

  // Render seamless looping harmonic synthesis
  for (let step = 0; step < totalSteps; step += 1) {
    const startSample = Math.floor(step * stepSec * sampleRate);
    const barIndex = Math.floor(step / 8) % music.chords.length;
    const beatInBar = step % 8;
    const chord = music.chords[barIndex];
    const bassFreq = music.bass[barIndex % music.bass.length];

    // 1. Lush Wide Analog Pad / Rhodes Chord Wash (with smooth loop overlap)
    if (beatInBar === 0) {
      const barSec = stepSec * 8.9;
      const barLen = Math.floor(barSec * sampleRate);
      const pans = [-0.55, -0.25, 0, 0.25, 0.55];
      chord.forEach((freq, cIdx) => {
        const offsetSamples = Math.floor((music.style === 'chime' ? cIdx * 0.055 : cIdx * 0.03) * sampleRate);
        const pan = pans[cIdx % pans.length];
        const gainL = Math.cos(((pan + 1) * Math.PI) / 4);
        const gainR = Math.sin(((pan + 1) * Math.PI) / 4);
        const voiceGain = music.style === 'dreamy' || music.style === 'zen' ? 0.115 : 0.095;

        for (let i = 0; i < barLen; i += 1) {
          const t = i / sampleRate;
          const p = i / barLen;
          // Smooth breath swell with zero hard cutoff
          const env = Math.pow(Math.sin(Math.PI * p), 0.72) * voiceGain;
          const w1 = Math.sin(TWO_PI * freq * 0.998 * t);
          const w2 = Math.sin(TWO_PI * freq * 1.002 * t);
          const warmHarm = Math.sin(TWO_PI * freq * 2 * t) * 0.14;
          const sig = ((w1 + w2) * 0.5 + warmHarm) * env;
          addStereoSample(startSample + offsetSamples + i, sig * gainL, sig * gainR);
        }
      });
    }

    // 2. Warm Sub-Bass Anchor
    if (beatInBar === 0 || (music.style === 'lofi' && beatInBar === 4)) {
      const bassSec = music.style === 'lofi' ? stepSec * 3.8 : stepSec * 7.8;
      const bassLen = Math.floor(bassSec * sampleRate);
      const attackLen = Math.floor(0.08 * sampleRate);
      for (let i = 0; i < bassLen; i += 1) {
        const t = i / sampleRate;
        const p = i / bassLen;
        const atk = i < attackLen ? i / attackLen : 1;
        const rel = Math.pow(1 - p, 1.4);
        const env = atk * rel * 0.28;
        const sig = (Math.sin(TWO_PI * bassFreq * t) + 0.14 * Math.sin(TWO_PI * bassFreq * 2 * t)) * env;
        addStereoSample(startSample + i, sig * 0.71, sig * 0.71);
      }
    }

    // 3. Lyrical Singing Bell / Felt-Piano Melody
    const melodyFreq = music.melody[step];
    if (melodyFreq !== null) {
      const nextNote = music.melody[(step + 1) % totalSteps];
      const noteSec = nextNote === null ? stepSec * 3.4 : stepSec * 2.0;
      const noteLen = Math.floor(noteSec * sampleRate);
      const attackLen = Math.floor(0.018 * sampleRate);
      const pan = step % 4 < 2 ? -0.25 : 0.25;
      const gainL = Math.cos(((pan + 1) * Math.PI) / 4);
      const gainR = Math.sin(((pan + 1) * Math.PI) / 4);
      const melLevel = music.style === 'dreamy' ? 0.27 : 0.29;

      for (let i = 0; i < noteLen; i += 1) {
        const t = i / sampleRate;
        const atk = i < attackLen ? i / attackLen : 1;
        const decay = Math.exp(-t * 2.1) * Math.pow(1 - i / noteLen, 0.45);
        const harmDecay = Math.exp(-t * 4.5);
        const osc =
          Math.sin(TWO_PI * melodyFreq * t) +
          0.26 * harmDecay * Math.sin(TWO_PI * melodyFreq * 2 * t) +
          0.08 * Math.exp(-t * 7.5) * Math.sin(TWO_PI * melodyFreq * 3 * t);
        const sig = osc * atk * decay * melLevel;
        addStereoSample(startSample + i, sig * gainL, sig * gainR);
      }
    }

    // 4. Sparkling Shimmer Harmonics
    const shimmerFreq = music.shimmer[step];
    if (shimmerFreq !== null) {
      const noteLen = Math.floor(stepSec * 2.9 * sampleRate);
      const attackLen = Math.floor(0.015 * sampleRate);
      const pan = step % 2 === 0 ? 0.42 : -0.42;
      const gainL = Math.cos(((pan + 1) * Math.PI) / 4);
      const gainR = Math.sin(((pan + 1) * Math.PI) / 4);
      for (let i = 0; i < noteLen; i += 1) {
        const t = i / sampleRate;
        const atk = i < attackLen ? i / attackLen : 1;
        const decay = Math.exp(-t * 2.8) * Math.pow(1 - i / noteLen, 0.5);
        const osc = Math.sin(TWO_PI * shimmerFreq * t) + 0.16 * Math.sin(TWO_PI * shimmerFreq * 2 * t);
        const sig = osc * atk * decay * 0.105;
        addStereoSample(startSample + i, sig * gainL, sig * gainR);
      }
    }

    // 5. Soft Lo-Fi Pulse
    if (music.style === 'lofi' && (beatInBar === 0 || beatInBar === 4)) {
      const kickLen = Math.floor(0.16 * sampleRate);
      let phase = 0;
      for (let i = 0; i < kickLen; i += 1) {
        const p = i / kickLen;
        const f = 88 * Math.pow(42 / 88, Math.min(1, p * 1.4));
        phase += (TWO_PI * f) / sampleRate;
        const env = Math.pow(1 - p, 2.2) * 0.24;
        const sig = Math.sin(phase) * env;
        addStereoSample(startSample + i, sig * 0.71, sig * 0.71);
      }
    }
  }

  // Deterministic Velvet Stereo Hall + Cross-Delay Pass (wrapped modulo totalSamples, 0 noise!)
  const tapsL = [
    { delay: Math.floor(0.071 * sampleRate), gain: 0.22 },
    { delay: Math.floor(0.149 * sampleRate), gain: 0.16 },
    { delay: Math.floor(0.263 * sampleRate), gain: 0.12 },
    { delay: Math.floor(0.383 * sampleRate), gain: 0.09 },
    { delay: Math.floor(0.541 * sampleRate), gain: 0.06 },
  ];
  const tapsR = [
    { delay: Math.floor(0.089 * sampleRate), gain: 0.22 },
    { delay: Math.floor(0.179 * sampleRate), gain: 0.16 },
    { delay: Math.floor(0.293 * sampleRate), gain: 0.12 },
    { delay: Math.floor(0.431 * sampleRate), gain: 0.09 },
    { delay: Math.floor(0.607 * sampleRate), gain: 0.06 },
  ];

  const wetL = new Float32Array(totalSamples);
  const wetR = new Float32Array(totalSamples);
  let lpL = 0;
  let lpR = 0;

  for (let i = 0; i < totalSamples; i += 1) {
    let sumL = dryL[i] * 0.85;
    let sumR = dryR[i] * 0.85;
    for (let t = 0; t < tapsL.length; t += 1) {
      const idxL = (i - tapsL[t].delay + totalSamples) % totalSamples;
      const idxR = (i - tapsR[t].delay + totalSamples) % totalSamples;
      // Cross-channel stereo reflection width
      sumL += dryL[idxL] * tapsL[t].gain * 0.7 + dryR[idxR] * tapsL[t].gain * 0.3;
      sumR += dryR[idxR] * tapsR[t].gain * 0.7 + dryL[idxL] * tapsR[t].gain * 0.3;
    }
    // Gentle warm lowpass polish on wet stereo sum
    lpL = lpL * 0.32 + sumL * 0.68;
    lpR = lpR * 0.32 + sumR * 0.68;
    wetL[i] = Math.tanh(lpL * 1.15);
    wetR[i] = Math.tanh(lpR * 1.15);
  }

  // Peak normalize cleanly to -1.1 dBFS (0.88) so 100% volume is crisp, rich & full!
  let peak = 0.001;
  for (let i = 0; i < totalSamples; i += 1) {
    const aL = Math.abs(wetL[i]);
    const aR = Math.abs(wetR[i]);
    if (aL > peak) peak = aL;
    if (aR > peak) peak = aR;
  }
  const norm = 0.88 / peak;

  // Encode 16-bit Stereo RIFF WAV
  const dataBytes = totalSamples * 4;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 2, true); // Stereo
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < totalSamples; i += 1) {
    const sL = Math.max(-1, Math.min(1, wetL[i] * norm));
    const sR = Math.max(-1, Math.min(1, wetR[i] * norm));
    view.setInt16(offset, sL < 0 ? sL * 0x8000 : sL * 0x7fff, true);
    view.setInt16(offset + 2, sR < 0 ? sR * 0x8000 : sR * 0x7fff, true);
    offset += 4;
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  const blobUrl = URL.createObjectURL(blob);
  WAV_URL_CACHE.set(trackId, blobUrl);
  return blobUrl;
}

export default function AmbientSynthPlayer() {
  const [expanded, setExpanded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('selected_music_track_v3');
      if (saved && (PRESET_TRACKS.some((t) => t.id === saved) || saved.startsWith('upload-'))) {
        return saved;
      }
      return 'dreamy_atmosphere';
    } catch {
      return 'dreamy_atmosphere';
    }
  });
  const [volume, setVolume] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('music_player_volume_v3');
      if (saved !== null) {
        const parsed = parseFloat(saved);
        if (!Number.isNaN(parsed)) return Math.max(0, Math.min(1, parsed));
      }
      return 1.0;
    } catch {
      return 1.0;
    }
  });
  const [customTracks, setCustomTracks] = useState<SynthTrack[]>([]);
  const [bars, setBars] = useState<number[]>([36, 68, 48, 82, 54, 70]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const userPausedRef = useRef(false);
  const playingRef = useRef(false);
  const volumeRef = useRef(volume);
  const selectedIdRef = useRef(selectedId);
  const allTracksRef = useRef<SynthTrack[]>(PRESET_TRACKS);

  const allTracks = [...PRESET_TRACKS, ...customTracks];
  const currentTrack = allTracks.find((t) => t.id === selectedId) || PRESET_TRACKS[0];
  const volumePercent = Math.round(volume * 100);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    volumeRef.current = volume;
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, volume));
    }
  }, [volume]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    allTracksRef.current = [...PRESET_TRACKS, ...customTracks];
  }, [customTracks]);

  // Animate equalizer smoothly synced to current track tempo while playing
  useEffect(() => {
    if (!playing) return;
    const beatMs = Math.max(220, Math.round((60 / currentTrack.tempo / 2) * 1000));
    const timer = window.setInterval(() => {
      setBars([
        Math.floor(Math.random() * 52) + 32,
        Math.floor(Math.random() * 64) + 30,
        Math.floor(Math.random() * 58) + 34,
        Math.floor(Math.random() * 70) + 26,
        Math.floor(Math.random() * 56) + 30,
        Math.floor(Math.random() * 62) + 28,
      ]);
    }, beatMs);
    return () => clearInterval(timer);
  }, [playing, currentTrack.tempo]);

  const getOrCreateAudio = useCallback(() => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = Math.max(0, Math.min(1, volumeRef.current));
      audio.onplay = () => setPlaying(true);
      audio.onpause = () => setPlaying(false);
      audioRef.current = audio;
    }
    return audioRef.current;
  }, []);

  // Pre-render the default/selected track right on mount so Play runs 100% synchronously in user gestures
  useEffect(() => {
    if (!currentTrack.url) {
      renderTrackToWavUrl(currentTrack.id);
    }
  }, [currentTrack.id, currentTrack.url]);

  const stopAll = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setPlaying(false);
  }, []);

  // Must invoke audio.play() synchronously before any await so iOS/Safari/Chrome never block playback
  const startTrackSync = useCallback(
    (track: SynthTrack): Promise<boolean> => {
      const audio = getOrCreateAudio();
      const targetSrc = track.url || renderTrackToWavUrl(track.id);
      if (audio.src !== targetSrc) {
        audio.src = targetSrc;
      }
      audio.volume = Math.max(0, Math.min(1, volumeRef.current));
      audio.muted = volumeRef.current === 0;

      const playPromise = audio.play();
      if (!playPromise) {
        setPlaying(!audio.paused);
        return Promise.resolve(!audio.paused);
      }

      return playPromise
        .then(() => {
          setPlaying(true);
          return true;
        })
        .catch(() => {
          // If a custom uploaded URL failed, fall back seamlessly to Dreamy Synth Atmosphere
          if (track.url) {
            const fallbackSrc = renderTrackToWavUrl('dreamy_atmosphere');
            audio.src = fallbackSrc;
            return audio
              .play()
              .then(() => {
                setPlaying(true);
                return true;
              })
              .catch(() => {
                setPlaying(false);
                return false;
              });
          }
          setPlaying(false);
          return false;
        });
    },
    [getOrCreateAudio]
  );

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
      // Ignore network fetch error offline
    }
    const audioFiles = merged.filter((f) => /\.(mp3|wav|m4a|ogg|mpeg)$/i.test(f.filename));
    setCustomTracks(
      audioFiles.map((f) => ({
        id: `upload-${f.filename}`,
        name: f.filename.replace(/_/g, ' ').replace(/\.[^/.]+$/, ''),
        description: 'Admin uploaded custom soundtrack',
        badge: 'Custom',
        tempo: 80,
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
      void startTrackSync(track).then((started) => {
        if (started) {
          window.removeEventListener('click', onFirstGesture);
          window.removeEventListener('touchend', onFirstGesture);
          window.removeEventListener('keydown', onFirstGesture);
        }
      });
    };

    const onFirstGesture = (e: Event) => {
      if (e.target instanceof Element && e.target.closest('[data-audio-player-root]')) {
        return;
      }
      tryAutoplay();
    };

    // Attempt autoplay right away; if browser requires gesture, unlock synchronously on first tap/click/key
    tryAutoplay();
    window.addEventListener('click', onFirstGesture, { passive: true });
    window.addEventListener('touchend', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });

    return () => {
      window.removeEventListener('portfolio-files-updated', onFilesUpdated);
      window.removeEventListener('click', onFirstGesture);
      window.removeEventListener('touchend', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
      stopAll();
    };
  }, [loadAudioTracks, startTrackSync, stopAll]);

  const togglePlay = () => {
    if (playing) {
      userPausedRef.current = true;
      stopAll();
    } else {
      userPausedRef.current = false;
      void startTrackSync(currentTrack);
    }
  };

  const handleTrackChange = (id: string) => {
    setSelectedId(id);
    try {
      localStorage.setItem('selected_music_track_v3', id);
    } catch {
      // Ignore storage error
    }
    const next = allTracks.find((t) => t.id === id) || PRESET_TRACKS[0];
    userPausedRef.current = false;
    void startTrackSync(next);
  };

  const handleCycleTrack = (dir: -1 | 1) => {
    if (allTracks.length === 0) return;
    const idx = allTracks.findIndex((t) => t.id === currentTrack.id);
    const nextIdx = (idx + dir + allTracks.length) % allTracks.length;
    handleTrackChange(allTracks[nextIdx].id);
  };

  const handleVolumeChange = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setVolume(clamped);
    try {
      localStorage.setItem('music_player_volume_v3', String(clamped));
    } catch {
      // Ignore storage error
    }
    if (audioRef.current) {
      audioRef.current.volume = clamped;
      audioRef.current.muted = clamped === 0;
    }
  };

  return (
    <div
      data-audio-player-root="true"
      className={`fixed bottom-3 right-3 sm:bottom-5 sm:right-5 print:hidden ${
        expanded ? 'z-50' : 'z-40'
      }`}
    >
      <div
        className={`relative overflow-hidden rounded-2xl border bg-[#080a12]/92 shadow-[0_22px_55px_rgba(0,0,0,0.78)] backdrop-blur-2xl transition-all duration-300 ${
          playing
            ? 'border-indigo-400/40 shadow-[0_20px_55px_rgba(79,70,229,0.28)]'
            : 'border-white/12'
        } ${expanded ? 'w-[calc(100vw-1.5rem)] max-w-[340px]' : 'w-auto sm:w-[340px]'}`}
      >
        {/* Top aurora shimmer edge */}
        <div
          aria-hidden="true"
          className={`h-[2px] w-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-teal-400 transition-opacity duration-500 ${
            playing ? 'opacity-100' : 'opacity-30'
          }`}
        />

        {/* Compact Dock Bar */}
        <div className="flex items-center justify-between gap-2.5 px-3 py-2.5 sm:px-3.5">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Pause music' : 'Play music'}
            className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white transition-all cursor-pointer ${
              playing
                ? 'bg-gradient-to-br from-indigo-500 via-indigo-600 to-teal-500 shadow-[0_0_20px_rgba(99,102,241,0.45)] hover:brightness-110'
                : 'border border-white/10 bg-white/[0.08] hover:border-indigo-400/40 hover:bg-indigo-600'
            }`}
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
          </button>

          <div
            onClick={() => setExpanded((prev) => !prev)}
            className={`${expanded ? 'block' : 'hidden sm:block'} min-w-0 flex-1 cursor-pointer select-none`}
          >
            <div className="flex items-center gap-1.5">
              <Sparkles
                className={`h-3 w-3 shrink-0 transition-colors ${
                  playing ? 'text-teal-300' : 'text-slate-500'
                }`}
              />
              <p className="truncate text-xs font-semibold tracking-tight text-slate-100">
                {currentTrack.name}
              </p>
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 pl-4.5 text-[11px] font-mono">
              <span className={playing ? 'text-teal-300' : 'text-slate-400'}>
                {playing ? 'Playing' : 'Paused'}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-indigo-300 tabular-nums">{volumePercent}% Vol</span>
            </div>
          </div>

          {/* Animated Smooth Spectrum Visualizer */}
          <div className="flex h-6 items-end gap-[3px] px-1" aria-hidden="true">
            {bars.map((h, i) => (
              <span
                key={i}
                className={`w-[3px] rounded-full transition-all duration-300 ${
                  playing
                    ? 'bg-gradient-to-t from-indigo-500 via-cyan-400 to-teal-300 shadow-[0_0_8px_rgba(45,212,191,0.45)]'
                    : 'bg-slate-600/50'
                }`}
                style={{ height: playing ? `${h}%` : '22%' }}
              />
            ))}
          </div>

          {/* Quick Mute/Unmute Toggle */}
          <button
            type="button"
            onClick={() => handleVolumeChange(volume > 0 ? 0 : 1.0)}
            aria-label={volume === 0 ? 'Unmute audio to 100%' : 'Mute audio'}
            title={volume === 0 ? 'Unmute (100%)' : `Volume ${volumePercent}% (Click to mute)`}
            className="hidden sm:flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            {volume === 0 ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-400" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-teal-300" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-label={expanded ? 'Collapse audio controls' : 'Expand audio controls'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
        </div>

        {/* Expanded Studio Track Drawer */}
        {expanded && (
          <div className="space-y-3.5 border-t border-white/10 bg-gradient-to-b from-white/[0.02] to-black/40 px-3.5 py-3.5 text-xs">
            {/* Featured Now Playing Card */}
            <div className="relative overflow-hidden rounded-xl border border-indigo-400/20 bg-gradient-to-br from-indigo-500/15 via-slate-900/80 to-teal-500/10 p-3">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/40 text-teal-300 ${
                      playing ? 'shadow-[0_0_16px_rgba(45,212,191,0.3)]' : ''
                    }`}
                  >
                    <Disc3
                      className={`h-4 w-4 ${playing ? 'animate-[spin_6s_linear_infinite]' : ''}`}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-semibold text-white">
                        {currentTrack.name}
                      </p>
                      <span className="shrink-0 rounded-md border border-teal-400/30 bg-teal-400/15 px-1.5 py-0.5 text-[10px] font-mono font-medium text-teal-200">
                        {currentTrack.badge}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-300/85">
                      {currentTrack.description}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleCycleTrack(-1)}
                    aria-label="Previous track"
                    className="rounded-lg border border-white/10 bg-black/30 p-1.5 text-slate-200 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
                  >
                    <SkipBack className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCycleTrack(1)}
                    aria-label="Next track"
                    className="rounded-lg border border-white/10 bg-black/30 p-1.5 text-slate-200 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Custom Gradient Studio Volume Bar (100% Full Default) */}
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleVolumeChange(volume > 0 ? 0 : 1.0)}
                  aria-label={volume === 0 ? 'Unmute to 100%' : 'Mute audio'}
                  className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                >
                  {volume === 0 ? (
                    <VolumeX className="h-4 w-4 text-rose-400" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-teal-300" />
                  )}
                </button>

                <div className="relative flex flex-1 items-center">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-teal-300 transition-[width] duration-75"
                      style={{ width: `${volumePercent}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.02"
                    value={volume}
                    onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                    aria-label="Audio volume"
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleVolumeChange(1.0)}
                  title="Set volume to 100%"
                  className="shrink-0 rounded-md border border-indigo-400/25 bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-200 tabular-nums hover:bg-indigo-500/25 transition-colors cursor-pointer"
                >
                  {volumePercent}%
                </button>
              </div>
            </div>

            {/* Curated Track Selector */}
            <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
              {allTracks.map((track) => {
                const isSelected = track.id === currentTrack.id;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => handleTrackChange(track.id)}
                    className={`group flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-indigo-400/45 bg-gradient-to-r from-indigo-500/22 via-indigo-500/10 to-teal-500/12 text-white shadow-sm'
                        : 'border-white/[0.04] bg-white/[0.02] text-slate-400 hover:border-white/12 hover:bg-white/[0.06] hover:text-slate-100'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                          isSelected
                            ? 'border-teal-400/35 bg-indigo-500/30 text-teal-300'
                            : 'border-white/5 bg-white/5 text-slate-500 group-hover:text-slate-300'
                        }`}
                      >
                        <Music2 className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-xs font-semibold">{track.name}</p>
                          <span
                            className={`rounded px-1.5 py-[1px] font-mono text-[9px] uppercase tracking-wider ${
                              isSelected
                                ? 'bg-teal-400/15 text-teal-300'
                                : 'bg-white/5 text-slate-500'
                            }`}
                          >
                            {track.badge}
                          </span>
                        </div>
                        <p className="truncate text-[10px] text-slate-400">{track.description}</p>
                      </div>
                    </div>
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 shrink-0 rounded-full bg-teal-400 shadow-[0_0_10px_rgba(45,212,191,0.95)] ${
                          playing ? 'animate-pulse' : ''
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
