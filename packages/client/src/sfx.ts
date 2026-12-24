/**
 * Sounds. Effects are made in code with the Web Audio API (an oscillator = a pure tone, noise = hiss),
 * so there is nothing to download. Music loops are .ogg files made by art/make_music.py.
 */
export type SfxName = "pick" | "drop" | "stash" | "steal" | "bonk" | "wake" | "caught" | "bark" | "golden" | "tick" | "over" | "robbed" | "click" | "safe" | "twang" | "leaves" | "whiff" | "clang" | "honk" | "angrier" | "calmer" | "buy" | "spot" | "yelp" | "nope" | "shake" | "bang" | "slip" | "gulp" | "fuse" | "offer" | "thunder" | "wind" | "bell" | "ripe" | "sold" | "streak" | "dadi";

export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicGain!: GainNode;
  private noiseBuf!: AudioBuffer;
  private tracks = new Map<string, AudioBuffer>();
  private playing: { name: string; src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private wanted: string | null = null;
  private duckUntil = 0;
  on = localStorage.getItem("aam.sound") !== "0";

  /** Browsers only allow sound after a tap, so call this from a tap handler. */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.on ? 0.5 : 0;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.5;
    this.musicGain.connect(this.master);
    this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    for (const name of ["calm", "chase"]) {
      const get = (ext: string): Promise<AudioBuffer> =>
        fetch(`${import.meta.env.BASE_URL}audio/${name}.${ext}`)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
          .then((b) => this.ctx!.decodeAudioData(b));
      get("ogg")
        .catch(() => get("mp3")) // iPhones can't play .ogg
        .then((buf) => {
          this.tracks.set(name, buf);
          if (this.wanted === name) this.music(name);
        })
        .catch(() => undefined);
    }
  }

  /** Turn a sound file into something playable (for voices). Null until the first tap has unlocked sound. */
  decode(data: ArrayBuffer): Promise<AudioBuffer> | null {
    return this.ctx ? this.ctx.decodeAudioData(data) : null;
  }

  /** Play a voice clip. The music dips while somebody talks. Returns a function that cuts the voice off. */
  voice(buf: AudioBuffer, vol: number, rate = 1): () => void {
    if (!this.ctx || !this.on) return () => undefined;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = Math.min(1.6, vol * 1.5);
    src.connect(g).connect(this.master);
    src.start();
    const end = now + buf.duration / rate;
    if (end > this.duckUntil) {
      this.duckUntil = end;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(0.2, now, 0.05);
      this.musicGain.gain.setTargetAtTime(0.5, end, 0.25);
    }
    return () => {
      g.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.03);
      src.stop(this.ctx!.currentTime + 0.12);
    };
  }

  setOn(v: boolean): void {
    this.on = v;
    localStorage.setItem("aam.sound", v ? "1" : "0");
    if (this.ctx) this.master.gain.value = v ? 0.5 : 0;
  }

  /** Cross-fade to a music loop ("calm" or "chase"), or stop with null. */
  music(name: string | null): void {
    this.wanted = name;
    if (!this.ctx || this.playing?.name === name) return;
    const now = this.ctx.currentTime;
    if (this.playing) {
      const old = this.playing;
      old.gain.gain.setTargetAtTime(0, now, 0.25);
      old.src.stop(now + 1.2);
      this.playing = null;
    }
    const buf = name ? this.tracks.get(name) : null;
    if (!name || !buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, now, 0.3);
    src.connect(gain).connect(this.musicGain);
    src.start();
    this.playing = { name, src, gain };
  }

  private tone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number, at = 0): void {
    const c = this.ctx!;
    const t = c.currentTime + at;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private hiss(freq: number, q: number, dur: number, vol: number, at = 0, f1 = freq): void {
    const c = this.ctx!;
    const t = c.currentTime + at;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + dur + 0.02);
  }

  /** vol 0..1 lets far-away things be quieter. */
  play(name: SfxName, vol = 1): void {
    if (!this.ctx || !this.on || vol < 0.03) return;
    const v = vol;
    switch (name) {
      case "pick":
        this.tone(520, 880, 0.09, "triangle", 0.35 * v);
        this.tone(880, 1320, 0.08, "triangle", 0.25 * v, 0.06);
        break;
      case "twang": // the rubber snapping forward
        this.tone(190 + Math.random() * 40, 520, 0.09, "sawtooth", 0.22 * v);
        this.hiss(3200, 1.5, 0.12, 0.3 * v, 0.02, 900);
        break;
      case "leaves": // a stone going through the leaves and knocking something loose
        for (let i = 0; i < 3; i++) this.hiss(2600 + Math.random() * 2600, 0.7, 0.12, 0.26 * v, i * 0.05);
        this.tone(300, 160, 0.07, "square", 0.14 * v);
        break;
      case "shake": {
        // branches thrashing: a couple of leafy swishes and a low creak, never quite the same twice
        const p = 0.85 + Math.random() * 0.4;
        this.hiss(2400 * p, 0.6, 0.16, 0.3 * v, 0, 4200 * p);
        this.hiss(3600 * p, 0.8, 0.12, 0.2 * v, 0.07, 2000 * p);
        this.tone(120 * p, 80 * p, 0.09, "triangle", 0.25 * v);
        break;
      }
      case "bang": // firecracker
        this.hiss(700, 0.4, 0.35, 1.0 * v, 0, 120);
        this.tone(190, 40, 0.3, "square", 0.5 * v);
        for (let i = 1; i <= 3; i++) this.hiss(3000, 1, 0.05, 0.4 * v, 0.1 + i * 0.07 + Math.random() * 0.03);
        break;
      case "fuse":
        this.hiss(5200, 1.2, 0.5, 0.16 * v, 0, 6800);
        break;
      case "slip": // slide whistle down, then a bump
        this.tone(1300, 240, 0.32, "sine", 0.3 * v);
        this.tone(150, 50, 0.16, "sine", 0.6 * v, 0.33);
        this.hiss(700, 0.8, 0.1, 0.5 * v, 0.33, 250);
        break;
      case "gulp":
        for (let i = 0; i < 3; i++) this.tone(260 + i * 40, 520 + i * 60, 0.09, "sine", 0.3 * v, i * 0.11);
        this.tone(784, 1568, 0.25, "triangle", 0.22 * v, 0.36);
        break;
      case "whiff":
        this.hiss(1800, 1.2, 0.18, 0.22 * v, 0, 500);
        break;
      case "clang": // stone on the tin roof
        for (const f of [523, 811, 1307, 1723]) this.tone(f, f * 0.985, 0.5, "square", 0.07 * v);
        this.hiss(4200, 2, 0.08, 0.5 * v);
        break;
      case "honk":
        this.tone(460, 330, 0.14, "sawtooth", 0.22 * v);
        this.tone(480, 300, 0.2, "sawtooth", 0.22 * v, 0.17);
        break;
      case "angrier":
        [220, 277, 330].forEach((f, i) => this.tone(f, f * 1.5, 0.13, "sawtooth", 0.2 * v, i * 0.11));
        break;
      case "calmer":
        this.tone(660, 440, 0.22, "sine", 0.2 * v);
        this.tone(440, 330, 0.3, "sine", 0.2 * v, 0.18);
        break;
      case "buy":
        [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, f, 0.12, "triangle", 0.26 * v, i * 0.06));
        break;
      case "spot":
        this.tone(880, 1320, 0.07, "square", 0.16 * v);
        this.tone(1320, 1760, 0.12, "square", 0.16 * v, 0.08);
        break;
      case "yelp":
        this.tone(900, 500, 0.12, "sawtooth", 0.22 * v);
        this.tone(700, 380, 0.16, "sawtooth", 0.2 * v, 0.13);
        break;
      case "nope":
        this.tone(200, 150, 0.1, "square", 0.1 * v);
        break;
      case "drop":
        this.tone(170, 70, 0.12, "sine", 0.5 * v);
        break;
      case "stash":
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.16, "triangle", 0.3 * v, i * 0.07));
        break;
      case "steal":
        this.tone(700, 350, 0.1, "square", 0.12 * v);
        this.tone(900, 500, 0.1, "square", 0.1 * v, 0.07);
        break;
      case "bonk":
        this.hiss(900, 0.8, 0.12, 0.7 * v, 0, 250);
        this.tone(160, 55, 0.16, "sine", 0.6 * v);
        break;
      case "wake":
        this.tone(330, 660, 0.14, "sawtooth", 0.22 * v);
        this.tone(330, 660, 0.14, "sawtooth", 0.22 * v, 0.17);
        this.tone(440, 880, 0.3, "sawtooth", 0.24 * v, 0.34);
        break;
      case "caught":
        [392, 370, 349, 262].forEach((f, i) => this.tone(f, f * 0.94, i === 3 ? 0.5 : 0.2, "sawtooth", 0.2 * v, i * 0.2));
        break;
      case "bark":
        for (let i = 0; i < 2; i++) {
          this.tone(420, 230, 0.11, "sawtooth", 0.28 * v, i * 0.19);
          this.hiss(1100, 1.2, 0.1, 0.35 * v, i * 0.19, 600);
        }
        break;
      case "golden":
        [1319, 1568, 2093, 2637].forEach((f, i) => this.tone(f, f, 0.3, "sine", 0.22 * v, i * 0.09));
        break;
      case "tick":
        this.tone(1000, 900, 0.05, "square", 0.12 * v);
        break;
      case "over":
        [523, 523, 523, 659, 784].forEach((f, i) => this.tone(f, f, i === 4 ? 0.5 : 0.13, "triangle", 0.3 * v, i * 0.15));
        break;
      case "robbed":
        this.tone(880, 660, 0.12, "square", 0.14 * v);
        this.tone(880, 660, 0.12, "square", 0.14 * v, 0.16);
        break;
      case "safe":
        this.tone(392, 523, 0.12, "triangle", 0.25 * v);
        this.tone(523, 784, 0.2, "triangle", 0.25 * v, 0.1);
        break;
      case "click":
        this.tone(660, 880, 0.05, "triangle", 0.2 * v);
        break;
      case "thunder": // a crack, then a long low roll
        this.hiss(2600, 0.5, 0.18, 0.75 * v, 0, 700);
        this.hiss(170, 0.35, 1.9, 1.0 * v, 0.05, 55);
        this.tone(70, 32, 1.4, "sine", 0.55 * v, 0.06);
        break;
      case "wind": // eight seconds of gusts
        for (let i = 0; i < 6; i++) this.hiss(380 + Math.random() * 300, 0.5, 2.2, 0.26 * v, i * 1.3, 900 + Math.random() * 700);
        break;
      case "bell": // the hawker's hand bell
        for (let i = 0; i < 3; i++) {
          this.tone(1760, 1745, 0.22, "sine", 0.2 * v, i * 0.16);
          this.tone(2637, 2620, 0.16, "sine", 0.09 * v, i * 0.16);
        }
        break;
      case "ripe":
        [1047, 1319, 1568, 2093].forEach((f, i) => this.tone(f, f, 0.22, "triangle", 0.2 * v, i * 0.07));
        break;
      case "sold": // coins
        this.tone(1200, 1800, 0.05, "square", 0.12 * v);
        this.tone(2093, 2093, 0.22, "sine", 0.26 * v, 0.06);
        this.tone(2637, 2637, 0.3, "sine", 0.22 * v, 0.14);
        break;
      case "streak":
        [659, 784, 988, 1319].forEach((f, i) => this.tone(f, f * 1.04, 0.1, "triangle", 0.24 * v, i * 0.06));
        break;
      case "dadi": // somebody banging a plate with a spoon
        for (let i = 0; i < 4; i++) this.tone(1480, 1400, 0.07, "square", 0.1 * v, i * 0.11);
        break;
      case "offer": // "you can buy something now": two soft rising blips
        this.tone(988, 1175, 0.07, "sine", 0.2 * v);
        this.tone(1319, 1568, 0.1, "sine", 0.2 * v, 0.08);
        break;
    }
  }
}
