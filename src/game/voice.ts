import type { VoiceStyle } from '../shared/types';

export type VoiceEvent =
  | 'fire'
  | 'diva'
  | 'hit'
  | 'crit'
  | 'splash'
  | 'miss'
  | 'jump'
  | 'victory'
  | 'turn'
  | 'taunt'
  | 'shield'
  | 'teleport';

const LINES: Record<VoiceStyle, Record<VoiceEvent, string[]>> = {
  commander: {
    fire: ['Firing for effect!', 'Special delivery, darling.', 'Sending greetings from orbit!', 'Try dodging this!'],
    diva: ['Behold... perfection!', 'Queue the dramatic choir!'],
    hit: ['Ow! Watch the jacket!', 'Excuse me, that was tailored!', 'Not the hair!'],
    crit: ['Textbook demolition.', 'Flawless arc. You are welcome.', 'Ooh, right in the ego!'],
    splash: ['Ugh, cold water!', 'My boots are ruined!'],
    miss: ['Warning shot. Totally intentional.', 'The wind sabotaged me.'],
    jump: ['Hop!', 'Tactical elegance!'],
    victory: ['Mission accomplished. Brunch time.', 'Did anyone doubt me?'],
    turn: ['My stage.', 'Clear the runway.'],
    taunt: ['Watch this shot!', 'Run away, darling!'],
    shield: ['Barrier online. Good luck scratching this.', 'Aegis perimeter engaged!'],
    teleport: ['Quantum reposition complete.', 'Right behind you, darling.'],
  },
  firecracker: {
    fire: ['Kaboom baby!', 'Catch! No backsies!', 'Light it up!', 'Spicy rocket inbound!'],
    diva: ['Time for maximum sparkles!', 'Mama said make it huge!'],
    hit: ['Rude! Totally rude!', 'Hey! I just fixed my lashes!', 'Okay, ow!'],
    crit: ['Boom-shaka-laka!', 'Did you see that?! Amazing!', 'Oops, did I do that?'],
    splash: ['Blub blub, unfair!', 'Somebody toss a towel!'],
    miss: ['Who put that island there?!', 'Definitely meant to trim the grass.'],
    jump: ['Whee!', 'Coming through!'],
    victory: ['Give me the trophy already!', 'Undefeated and fabulous!'],
    turn: ['Ooh, my turn!', 'Let me blow stuff up!'],
    taunt: ['Is that all you got?', 'Oops, wind got me!'],
    shield: ['Bubble up! Try hitting me now!', 'Sparkle dome activated!'],
    teleport: ['Peek-a-boo!', 'Catch me if you can!'],
  },
  deadpan: {
    fire: ['Calculated.', 'Say cheese.', 'Mild inconvenience approaching.', 'Do hold still.'],
    diva: ['Overkill is a valid aesthetic.', 'How terribly dramatic.'],
    hit: ['Dreadfully clumsy.', 'Really? On a Tuesday?', 'How bold of you.'],
    crit: ['Precision is effortless.', 'Mathematics wins again.', 'You may applaud now.'],
    splash: ['I dislike swimming.', 'Tragic.'],
    miss: ['Statistical anomaly.', 'I was aiming for morale.'],
    jump: ['Elevated.', 'Up.'],
    victory: ['Predictable outcome.', 'That concluded swiftly.'],
    turn: ['Proceeding.', 'Try not to blink.'],
    taunt: ['Direct hit, gorgeous!', 'Interesting strategy...'],
    shield: ['Deflection field nominal.', 'Please aim elsewhere.'],
    teleport: ['Displaced.', 'Walking is overrated.'],
  },
  diva: {
    fire: ['Lights, camera, detonation!', 'Kiss the sky, honey!', 'Serve explosion realness!', 'Incoming masterpiece!'],
    diva: ['Hallelujah, darling!', 'Standing ovation time!'],
    hit: ['Drama! Betrayal! Ouch!', 'My manicure!', 'Call my agent!'],
    crit: ['Encore! Encore!', 'She is the moment!', 'Iconic behavior!'],
    splash: ['Not the designer silk!', 'Someone get a yacht!'],
    miss: ['That was abstract art!', 'Oops, wrong zip code!'],
    jump: ['Gliding!', 'Graceful!'],
    victory: ['And the Oscar goes to us!', 'Too glamorous to lose!'],
    turn: ['Spotlight on me!', 'Let us dazzle them.'],
    taunt: ['Watch this shot!', 'Direct hit, gorgeous!'],
    shield: ['VIP velvet rope is up!', 'No paparazzi near the glow!'],
    teleport: ['Grand entrance, Act Two!', 'Starlight express, darling!'],
  },
};

const VOICE_TUNING: Record<VoiceStyle, { pitch: number; rate: number }> = {
  commander: { pitch: 1.05, rate: 1.04 },
  firecracker: { pitch: 1.32, rate: 1.18 },
  deadpan: { pitch: 0.92, rate: 0.96 },
  diva: { pitch: 1.24, rate: 1.06 },
};

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastSpeechTime = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.muted && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    return this.muted;
  }

  public pickLine(style: VoiceStyle, event: VoiceEvent): string {
    const bucket = LINES[style]?.[event] || LINES.commander.fire;
    return bucket[Math.floor(Math.random() * bucket.length)];
  }

  public speak(style: VoiceStyle, text: string, priority = false): void {
    if (this.muted || !('speechSynthesis' in window)) return;
    const now = performance.now();
    if (!priority && now - this.lastSpeechTime < 1400) return;
    this.lastSpeechTime = now;

    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const tuning = VOICE_TUNING[style] || VOICE_TUNING.commander;
      u.pitch = tuning.pitch;
      u.rate = tuning.rate;
      u.volume = 0.85;

      const voices = window.speechSynthesis.getVoices();
      const femaleHint = voices.find((v) =>
        /samantha|victoria|karen|zira|ava|allison|google us english|aria|jenny|sonia|natasha|female/i.test(v.name)
      );
      if (femaleHint) u.voice = femaleHint;

      window.speechSynthesis.speak(u);
    } catch {
      // Speech synthesis gracefully skipped on restricted browsers
    }
  }

  public playLaunch(power: number): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160 + power * 120, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.24);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.27);
  }

  public playRailgun(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1280, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.22);
    gain.gain.setValueAtTime(0.24, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  public playExplosion(intensity = 1): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dur = Math.min(0.95, 0.36 + intensity * 0.28);

    // Filtered noise burst
    const bufSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 1.8);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920 + intensity * 500, t);
    filter.frequency.exponentialRampToValueAtTime(110, t + dur);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(Math.min(0.42, 0.24 * intensity), t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.ctx.destination);
    noise.start(t);

    // Sub punch
    const sub = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125, t);
    sub.frequency.exponentialRampToValueAtTime(30, t + dur * 0.7);
    sGain.gain.setValueAtTime(Math.min(0.38, 0.24 * intensity), t);
    sGain.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.75);
    sub.connect(sGain);
    sGain.connect(this.ctx.destination);
    sub.start(t);
    sub.stop(t + dur * 0.78);
  }

  public playDivaChoir(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + idx * 0.04);
      gain.gain.setValueAtTime(0.001, t + idx * 0.04);
      gain.gain.linearRampToValueAtTime(0.09, t + idx * 0.04 + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.05);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t + idx * 0.04);
      osc.stop(t + 1.1);
    });
  }

  public playBounce(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.08);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  public playJump(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(480, t + 0.12);
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  public playSplash(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(460, t);
    osc.frequency.exponentialRampToValueAtTime(110, t + 0.25);
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  public playTurnChime(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freqs = [440, 554.37, 659.25];
    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.06);
      gain.gain.setValueAtTime(0.06, t + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.06 + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t + idx * 0.06);
      osc.stop(t + idx * 0.06 + 0.2);
    });
  }

  public playVictory(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const melody = [523.25, 659.25, 783.99, 1046.5];
    melody.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + idx * 0.11);
      gain.gain.setValueAtTime(0.14, t + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.11 + 0.42);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t + idx * 0.11);
      osc.stop(t + idx * 0.11 + 0.45);
    });
  }

  public playChargeTick(power: number): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260 + power * 520, t);
    gain.gain.setValueAtTime(0.03, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  public playShieldActivate(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freqs = [330, 495, 660, 880];
    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.045);
      gain.gain.setValueAtTime(0.08, t + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.045 + 0.25);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t + idx * 0.045);
      osc.stop(t + idx * 0.045 + 0.28);
    });
  }

  public playTeleport(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(1420, t + 0.14);
    osc.frequency.exponentialRampToValueAtTime(480, t + 0.26);
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  public playCratePickup(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = [587.33, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.055);
      gain.gain.setValueAtTime(0.09, t + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.055 + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t + idx * 0.055);
      osc.stop(t + idx * 0.055 + 0.24);
    });
  }

  public playRopeLatch(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(980, t + 0.06);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  public playThunder(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.55);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.62);
  }

  public playTorch(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220 + Math.random() * 80, t);
    gain.gain.setValueAtTime(0.035, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  public playWeatherAlert(kind: 'acid_rain' | 'sandstorm' | 'ion_storm'): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const duration = 0.68;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * duration), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = kind === 'sandstorm' ? 1.8 : 3.2;

    if (kind === 'sandstorm') {
      filter.frequency.setValueAtTime(240, t);
      filter.frequency.exponentialRampToValueAtTime(640, t + 0.34);
      filter.frequency.exponentialRampToValueAtTime(220, t + duration);
    } else if (kind === 'acid_rain') {
      filter.frequency.setValueAtTime(1600, t);
      filter.frequency.exponentialRampToValueAtTime(3200, t + 0.4);
      filter.frequency.exponentialRampToValueAtTime(1400, t + duration);
    } else {
      filter.frequency.setValueAtTime(520, t);
      filter.frequency.exponentialRampToValueAtTime(1950, t + 0.28);
      filter.frequency.exponentialRampToValueAtTime(320, t + duration);
    }

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, t);
    gain.gain.linearRampToValueAtTime(0.14, t + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(t);
    noise.stop(t + duration);
  }

  public playAcidSizzle(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const duration = 0.22;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * duration), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(2400, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(t);
    noise.stop(t + duration);
  }
}

export const gameAudio = new GameAudioEngine();
