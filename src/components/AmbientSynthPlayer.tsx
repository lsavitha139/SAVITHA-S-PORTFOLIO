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

function createSilkyStereoImpulse(ctx: AudioContext, seconds = 2.6, decay = 2.8): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * seconds);
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const data = impulse.getChannelData(ch);
    let lp1 = 0;
    let lp2 = 0;
    for (let i = 0; i < length; i += 1) {
      const progress = i / length;
      // Soft pre-delay fade-in (45ms) + smooth exponential tail
      const attack = Math.min(1, i / (sampleRate * 0.045));
      const envelope = attack * Math.pow(1 - progress, decay);
      const white = Math.random() * 2 - 1;
      // Two-pole smoothing removes harsh high-frequency hiss completely
      lp1 = lp1 * 0.84 + white * 0.16;
      lp2 = lp2 * 0.82 + lp1 * 0.18;
      // Scaled explicitly low because convolver.normalize = false
      data[i] = lp2 * envelope * 0.055;
    }
  }
  return impulse;
}

class DreamySynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private warmLowpass: BiquadFilterNode | null = null;
  private subHighpass: BiquadFilterNode | null = null;
  private dryBus: GainNode | null = null;
  private wetBus: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private delayLeft: DelayNode | null = null;
  private delayRight: DelayNode | null = null;
  private delayPanL: StereoPannerNode | null = null;
  private delayPanR: StereoPannerNode | null = null;
  private delayFeedbackL: GainNode | null = null;
  private delayFeedbackR: GainNode | null = null;
  private schedulerTimer: number | null = null;
  private step = 0;
  private nextNoteTime = 0;
  private sessionToken = 0;

  private setupBuses(volume: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    this.subHighpass = this.ctx.createBiquadFilter();
    this.subHighpass.type = 'highpass';
    this.subHighpass.frequency.setValueAtTime(34, now);
    this.subHighpass.Q.setValueAtTime(0.7, now);

    this.warmLowpass = this.ctx.createBiquadFilter();
    this.warmLowpass.type = 'lowpass';
    this.warmLowpass.frequency.setValueAtTime(5200, now);
    this.warmLowpass.Q.setValueAtTime(0.55, now);

    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.setValueAtTime(-9, now);
    this.compressor.knee.setValueAtTime(20, now);
    this.compressor.ratio.setValueAtTime(2.6, now);
    this.compressor.attack.setValueAtTime(0.02, now);
    this.compressor.release.setValueAtTime(0.32, now);

    this.masterGain = this.ctx.createGain();
    const targetGain = Math.max(0, Math.min(1, volume)) * 0.95;
    this.masterGain.gain.setValueAtTime(0.0001, now);
    this.masterGain.gain.linearRampToValueAtTime(targetGain, now + 0.08);

    this.subHighpass.connect(this.warmLowpass);
    this.warmLowpass.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Dry bus
    this.dryBus = this.ctx.createGain();
    this.dryBus.gain.setValueAtTime(0.78, now);
    this.dryBus.connect(this.subHighpass);

    // Silky Reverb + Stereo Delay wet bus
    this.wetBus = this.ctx.createGain();
    this.wetBus.gain.setValueAtTime(0.62, now);
    this.wetBus.connect(this.subHighpass);

    this.convolver = this.ctx.createConvolver();
    // Critical: disable normalize so smooth dark IR stays velvet-clean without noise boost
    this.convolver.normalize = false;
    this.convolver.buffer = createSilkyStereoImpulse(this.ctx, 2.6, 2.8);
    this.convolver.connect(this.wetBus);

    // Wide stereo dual-tap warm delay (380ms Left / 520ms Right)
    this.delayLeft = this.ctx.createDelay(1.0);
    this.delayLeft.delayTime.setValueAtTime(0.38, now);
    this.delayRight = this.ctx.createDelay(1.0);
    this.delayRight.delayTime.setValueAtTime(0.52, now);

    const delayFilterL = this.ctx.createBiquadFilter();
    delayFilterL.type = 'lowpass';
    delayFilterL.frequency.setValueAtTime(1250, now);

    const delayFilterR = this.ctx.createBiquadFilter();
    delayFilterR.type = 'lowpass';
    delayFilterR.frequency.setValueAtTime(1150, now);

    this.delayFeedbackL = this.ctx.createGain();
    this.delayFeedbackL.gain.setValueAtTime(0.24, now);
    this.delayFeedbackR = this.ctx.createGain();
    this.delayFeedbackR.gain.setValueAtTime(0.24, now);

    const delayWetMix = this.ctx.createGain();
    delayWetMix.gain.setValueAtTime(0.28, now);

    this.delayPanL = this.ctx.createStereoPanner();
    this.delayPanL.pan.setValueAtTime(-0.55, now);
    this.delayPanR = this.ctx.createStereoPanner();
    this.delayPanR.pan.setValueAtTime(0.55, now);

    this.delayLeft.connect(delayFilterL);
    delayFilterL.connect(this.delayFeedbackL);
    this.delayFeedbackL.connect(this.delayRight); // Subtle ping-pong cross
    delayFilterL.connect(this.delayPanL);
    this.delayPanL.connect(delayWetMix);

    this.delayRight.connect(delayFilterR);
    delayFilterR.connect(this.delayFeedbackR);
    this.delayFeedbackR.connect(this.delayLeft);
    delayFilterR.connect(this.delayPanR);
    this.delayPanR.connect(delayWetMix);

    delayWetMix.connect(this.wetBus);
  }

  private createPanNode(panValue: number, startTime: number): AudioNode {
    if (!this.ctx) return this.dryBus!;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, panValue)), startTime);
      return panner;
    }
    return this.ctx.createGain();
  }

  private playWarmPadNote(
    freq: number,
    startTime: number,
    durationSec: number,
    level: number,
    panValue: number
  ): void {
    if (!this.ctx || !this.dryBus || !this.convolver) return;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, startTime);
    filter.frequency.linearRampToValueAtTime(980, startTime + durationSec * 0.42);
    filter.frequency.linearRampToValueAtTime(480, startTime + durationSec);
    filter.Q.setValueAtTime(0.6, startTime);

    const env = this.ctx.createGain();
    const attack = Math.min(1.25, durationSec * 0.28);
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(level, startTime + attack);
    env.gain.linearRampToValueAtTime(level * 0.78, startTime + durationSec * 0.68);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    const oscA = this.ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(freq * 0.9978, startTime);

    const oscB = this.ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(freq * 1.0022, startTime);

    const bGain = this.ctx.createGain();
    bGain.gain.setValueAtTime(0.28, startTime);

    const panner = this.createPanNode(panValue, startTime);

    oscA.connect(filter);
    oscB.connect(bGain);
    bGain.connect(filter);
    filter.connect(env);
    env.connect(panner);
    panner.connect(this.dryBus);
    panner.connect(this.convolver);

    oscA.start(startTime);
    oscB.start(startTime);
    oscA.stop(startTime + durationSec + 0.08);
    oscB.stop(startTime + durationSec + 0.08);
  }

  private playMelodyVoice(
    freq: number,
    startTime: number,
    durationSec: number,
    level: number,
    brightness: number,
    panValue: number,
    sendToDelay = true
  ): void {
    if (!this.ctx || !this.dryBus || !this.convolver || !this.delayLeft) return;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(brightness, startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(460, brightness * 0.36),
      startTime + Math.min(1.2, durationSec * 0.75)
    );
    filter.Q.setValueAtTime(0.55, startTime);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(level, startTime + 0.032);
    env.gain.linearRampToValueAtTime(level * 0.55, startTime + durationSec * 0.38);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    const fundamental = this.ctx.createOscillator();
    fundamental.type = 'sine';
    fundamental.frequency.setValueAtTime(freq, startTime);

    const octaveHarm = this.ctx.createOscillator();
    octaveHarm.type = 'sine';
    octaveHarm.frequency.setValueAtTime(freq * 2, startTime);
    const octaveGain = this.ctx.createGain();
    octaveGain.gain.setValueAtTime(0.11, startTime);

    const softBody = this.ctx.createOscillator();
    softBody.type = 'triangle';
    softBody.frequency.setValueAtTime(freq, startTime);
    const bodyGain = this.ctx.createGain();
    bodyGain.gain.setValueAtTime(0.14, startTime);

    const panner = this.createPanNode(panValue, startTime);

    fundamental.connect(filter);
    octaveHarm.connect(octaveGain);
    octaveGain.connect(filter);
    softBody.connect(bodyGain);
    bodyGain.connect(filter);

    filter.connect(env);
    env.connect(panner);
    panner.connect(this.dryBus);
    panner.connect(this.convolver);
    if (sendToDelay) {
      panner.connect(this.delayLeft);
    }

    fundamental.start(startTime);
    octaveHarm.start(startTime);
    softBody.start(startTime);
    fundamental.stop(startTime + durationSec + 0.08);
    octaveHarm.stop(startTime + durationSec + 0.08);
    softBody.stop(startTime + durationSec + 0.08);
  }

  private playWarmBass(freq: number, startTime: number, durationSec: number): void {
    if (!this.ctx || !this.dryBus) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    const subHarm = this.ctx.createOscillator();
    subHarm.type = 'sine';
    subHarm.frequency.setValueAtTime(freq * 2, startTime);
    const subHarmGain = this.ctx.createGain();
    subHarmGain.gain.setValueAtTime(0.08, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.19, startTime + 0.12);
    gain.gain.linearRampToValueAtTime(0.13, startTime + durationSec * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    subHarm.connect(subHarmGain);
    subHarmGain.connect(gain);
    gain.connect(this.dryBus);

    osc.start(startTime);
    subHarm.start(startTime);
    osc.stop(startTime + durationSec + 0.06);
    subHarm.stop(startTime + durationSec + 0.06);
  }

  async start(trackId: string, volume: number, onBeat: (step: number) => void): Promise<boolean> {
    this.stop();
    const myToken = ++this.sessionToken;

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
        // Browser still requires user gesture
      }
    }

    // Abort if another start/stop happened while awaiting resume()
    if (myToken !== this.sessionToken || this.ctx.state !== 'running') {
      return false;
    }

    this.step = 0;
    this.setupBuses(volume);

    const track = PRESET_TRACKS.find((t) => t.id === trackId) || PRESET_TRACKS[0];
    const music = TRACK_MUSIC[track.id] || TRACK_MUSIC.dreamy_atmosphere;
    const stepSec = 60 / track.tempo / 2;
    this.nextNoteTime = this.ctx.currentTime + 0.04;

    const scheduleStep = (stepIndex: number, when: number) => {
      if (!this.ctx || !this.dryBus) return;
      const barIndex = Math.floor(stepIndex / 8) % music.chords.length;
      const beatInBar = stepIndex % 8;
      const chord = music.chords[barIndex];
      const bassFreq = music.bass[barIndex % music.bass.length];

      // 1. Overlapping Wide Stereo Pad / Rhodes Wash on bar start
      if (beatInBar === 0) {
        const barDuration = stepSec * 9.2;
        const pans = [-0.45, -0.2, 0, 0.2, 0.45];
        chord.forEach((freq, idx) => {
          const offset = music.style === 'chime' ? idx * 0.06 : idx * 0.035;
          const pan = pans[idx % pans.length];
          if (music.style === 'dreamy' || music.style === 'zen') {
            this.playWarmPadNote(freq, when + offset, barDuration, 0.056, pan);
          } else {
            this.playMelodyVoice(freq, when + offset, barDuration * 0.85, 0.05, 1300, pan, false);
          }
        });
      }

      // 2. Warm Bass Swell
      if (beatInBar === 0 || (music.style === 'lofi' && beatInBar === 4)) {
        const bassDur = music.style === 'lofi' ? stepSec * 3.8 : stepSec * 7.8;
        this.playWarmBass(bassFreq, when, bassDur);
      }

      // 3. Lyrical Singing Melody
      const melodyNote = music.melody[stepIndex % music.melody.length];
      if (melodyNote !== null) {
        const nextNote = music.melody[(stepIndex + 1) % music.melody.length];
        const noteLen = nextNote === null ? stepSec * 3.4 : stepSec * 1.9;
        const pan = stepIndex % 4 < 2 ? -0.22 : 0.22;
        this.playMelodyVoice(
          melodyNote,
          when,
          noteLen,
          music.style === 'dreamy' ? 0.16 : 0.175,
          music.style === 'chime' ? 2350 : 1850,
          pan,
          true
        );
      }

      // 4. Delicate Sparkle Shimmer Harmonics
      const shimmerNote = music.shimmer[stepIndex % music.shimmer.length];
      if (shimmerNote !== null) {
        const shimmerPan = stepIndex % 2 === 0 ? 0.38 : -0.38;
        this.playMelodyVoice(shimmerNote, when, stepSec * 2.8, 0.045, 2200, shimmerPan, true);
      }

      // 5. Soft Lo-Fi Pulse
      if (music.style === 'lofi' && (beatInBar === 0 || beatInBar === 4)) {
        const kick = this.ctx.createOscillator();
        const kickGain = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(86, when);
        kick.frequency.exponentialRampToValueAtTime(42, when + 0.11);
        kickGain.gain.setValueAtTime(0.14, when);
        kickGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.15);
        kick.connect(kickGain);
        kickGain.connect(this.dryBus);
        kick.start(when);
        kick.stop(when + 0.17);
      }
    };

    const runScheduler = () => {
      if (!this.ctx || myToken !== this.sessionToken) return;
      const lookaheadEnd = this.ctx.currentTime + 0.22;
      while (this.nextNoteTime < lookaheadEnd) {
        scheduleStep(this.step, this.nextNoteTime);
        onBeat(this.step);
        this.nextNoteTime += stepSec;
        this.step += 1;
      }
    };

    runScheduler();
    this.schedulerTimer = window.setInterval(runScheduler, 80);
    return true;
  }

  setVolume(volume: number): void {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        Math.max(0, Math.min(1, volume)) * 0.95,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  stop(): void {
    this.sessionToken += 1;
    if (this.schedulerTimer !== null) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }

    const oldNodes: Array<AudioNode | null> = [
      this.delayFeedbackL,
      this.delayFeedbackR,
      this.delayPanL,
      this.delayPanR,
      this.delayLeft,
      this.delayRight,
      this.convolver,
      this.wetBus,
      this.dryBus,
      this.subHighpass,
      this.warmLowpass,
      this.compressor,
      this.masterGain,
    ];

    if (this.masterGain && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
        this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.04);
      } catch {
        // Ignore ramp failure
      }
    }

    const disconnectAll = () => {
      for (const node of oldNodes) {
        if (node) {
          try {
            node.disconnect();
          } catch {
            // Ignore disconnect failure
          }
        }
      }
    };

    window.setTimeout(disconnectAll, 50);

    this.delayFeedbackL = null;
    this.delayFeedbackR = null;
    this.delayPanL = null;
    this.delayPanR = null;
    this.delayLeft = null;
    this.delayRight = null;
    this.convolver = null;
    this.wetBus = null;
    this.dryBus = null;
    this.subHighpass = null;
    this.warmLowpass = null;
    this.compressor = null;
    this.masterGain = null;
  }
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
      // Fresh key v3 ensures default is strictly 100% (1.0)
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
  const [bars, setBars] = useState<number[]>([32, 62, 46, 78, 52, 66]);

  const synthRef = useRef<DreamySynthEngine | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const userPausedRef = useRef(false);
  const playingRef = useRef(false);
  const startingRef = useRef(false);
  const volumeRef = useRef(volume);
  const selectedIdRef = useRef(selectedId);
  const allTracksRef = useRef<SynthTrack[]>(PRESET_TRACKS);

  if (!synthRef.current) {
    synthRef.current = new DreamySynthEngine();
  }

  const allTracks = [...PRESET_TRACKS, ...customTracks];
  const currentTrack = allTracks.find((t) => t.id === selectedId) || PRESET_TRACKS[0];
  const volumePercent = Math.round(volume * 100);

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
      if (startingRef.current) return false;
      startingRef.current = true;
      try {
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
            Math.floor(Math.random() * 52) + 30,
            Math.floor(Math.random() * 64) + 28,
            Math.floor(Math.random() * 58) + 32,
            Math.floor(Math.random() * 72) + 24,
            Math.floor(Math.random() * 54) + 30,
            Math.floor(Math.random() * 62) + 28,
          ]);
        });
        setPlaying(Boolean(started));
        return Boolean(started);
      } finally {
        startingRef.current = false;
      }
    },
    [stopAll]
  );

  // Sync admin-uploaded custom audio tracks & auto-start on load or first visitor interaction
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
      if (userPausedRef.current || playingRef.current || startingRef.current) return;
      const track =
        allTracksRef.current.find((t) => t.id === selectedIdRef.current) || PRESET_TRACKS[0];
      void startTrack(track);
    };

    tryAutoplay();

    const onFirstGesture = () => {
      tryAutoplay();
    };

    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });
    window.addEventListener('wheel', onFirstGesture, { passive: true });

    return () => {
      window.removeEventListener('portfolio-files-updated', onFilesUpdated);
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
      window.removeEventListener('wheel', onFirstGesture);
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
      localStorage.setItem('selected_music_track_v3', id);
    } catch {
      // Ignore storage error
    }
    const next = allTracks.find((t) => t.id === id) || PRESET_TRACKS[0];
    userPausedRef.current = false;
    void startTrack(next);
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
    synthRef.current?.setVolume(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
  };

  return (
    <div className="fixed bottom-3 right-3 z-40 sm:bottom-5 sm:right-5 print:hidden">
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
