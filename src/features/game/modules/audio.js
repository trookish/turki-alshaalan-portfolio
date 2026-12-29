/**
 * Synthesised combat audio. Steel, impacts, the Warden's voice and the score are built from
 * oscillators and filtered noise, so nothing has to download and every hit can vary.
 */
export class GameAudio {
    constructor(enabled = true) {
        this.enabled = enabled;
        this.ctx = null;
        this.score = null;
        this.level = 0;
    }

    /** Browsers only allow sound after a click or key press; call this from one. */
    unlock() {
        if (!this.ctx) {
            const Context = window.AudioContext || window.webkitAudioContext;
            if (!Context) return;
            this.ctx = new Context();
            const c = this.ctx;
            this.out = c.createGain();
            this.out.gain.value = this.enabled ? 0.8 : 0;
            const limiter = c.createDynamicsCompressor();
            limiter.threshold.value = -14;
            limiter.ratio.value = 6;
            this.out.connect(limiter).connect(c.destination);
            // Cathedral tail: a decaying noise impulse.
            const length = Math.floor(c.sampleRate * 2.4);
            const impulse = c.createBuffer(2, length, c.sampleRate);
            for (let ch = 0; ch < 2; ch++) {
                const d = impulse.getChannelData(ch);
                for (let i = 0; i < length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3.2);
            }
            this.hall = c.createConvolver();
            this.hall.buffer = impulse;
            const wet = c.createGain();
            wet.gain.value = 0.32;
            this.hall.connect(wet).connect(this.out);
            const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
            const nd = n.getChannelData(0);
            for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
            this.noiseBuffer = n;
        }
        if (this.ctx.state === 'suspended') void this.ctx.resume();
    }

    setEnabled(on) {
        this.enabled = on;
        if (this.ctx) this.out.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, 0.05);
    }

    get live() { return Boolean(this.ctx && this.enabled && this.ctx.state === 'running'); }

    /** Envelope gain that connects to the dry bus and the hall. */
    env(at, peak, attack, decay, send = 0.5) {
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
        g.connect(this.out);
        if (send > 0) {
            const s = this.ctx.createGain();
            s.gain.value = send;
            g.connect(s).connect(this.hall);
        }
        return g;
    }

    noise(at, duration, { type = 'bandpass', from = 1000, to = from, q = 1, peak = 0.3, attack = 0.01, send = 0.3 } = {}) {
        const s = this.ctx.createBufferSource();
        s.buffer = this.noiseBuffer;
        s.loop = true;
        const f = this.ctx.createBiquadFilter();
        f.type = type;
        f.Q.value = q;
        f.frequency.setValueAtTime(from, at);
        f.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + duration);
        s.connect(f).connect(this.env(at, peak, attack, duration, send));
        s.start(at, Math.random());
        s.stop(at + duration + attack + 0.05);
    }

    tone(at, duration, { type = 'sine', from = 100, to = from, peak = 0.3, attack = 0.005, send = 0.3 } = {}) {
        const o = this.ctx.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(from, at);
        o.frequency.exponentialRampToValueAtTime(Math.max(10, to), at + duration);
        o.connect(this.env(at, peak, attack, duration, send));
        o.start(at);
        o.stop(at + duration + attack + 0.05);
    }

    // ---- one-shots ----
    swing(heavy = false) {
        if (!this.live) return;
        const t = this.ctx.currentTime;
        const k = 0.9 + Math.random() * 0.2;
        this.noise(t, heavy ? 0.34 : 0.2, { from: (heavy ? 420 : 900) * k, to: (heavy ? 1500 : 2600) * k, q: 1.6, peak: heavy ? 0.4 : 0.22, attack: heavy ? 0.09 : 0.05, send: 0.2 });
    }
    clang(bright = 1) {
        if (!this.live) return;
        const t = this.ctx.currentTime;
        const base = (410 + Math.random() * 60) * bright;
        for (const [r, g] of [[1, 0.2], [2.76, 0.15], [5.4, 0.1], [8.93, 0.06]]) this.tone(t, 0.7 / Math.sqrt(r), { from: base * r, to: base * r * 0.995, peak: g, attack: 0.002, send: 0.7 });
        this.noise(t, 0.07, { type: 'highpass', from: 3200, peak: 0.3, attack: 0.002, send: 0.4 });
    }
    parry() {
        if (!this.live) return;
        this.clang(1.9);
        const t = this.ctx.currentTime;
        this.tone(t, 1.5, { type: 'triangle', from: 1568, to: 1560, peak: 0.13, send: 1 });
        this.tone(t, 0.3, { from: 120, to: 42, peak: 0.6 });
    }
    flesh(heavy = false) {
        if (!this.live) return;
        const t = this.ctx.currentTime;
        this.tone(t, heavy ? 0.32 : 0.18, { from: heavy ? 150 : 190, to: 45, peak: heavy ? 0.75 : 0.5, send: 0.2 });
        this.noise(t, heavy ? 0.2 : 0.12, { type: 'lowpass', from: 2200, to: 300, peak: 0.42, attack: 0.002, send: 0.2 });
    }
    crit() {
        if (!this.live) return;
        const t = this.ctx.currentTime;
        this.flesh(true);
        this.noise(t, 0.5, { from: 5200, to: 700, q: 2, peak: 0.35, attack: 0.004, send: 0.8 });
        this.tone(t, 1.1, { from: 82, to: 30, peak: 0.8, send: 0.6 });
    }
    slam() {
        if (!this.live) return;
        const t = this.ctx.currentTime;
        this.tone(t, 0.9, { from: 95, to: 24, peak: 1, send: 0.7 });
        this.noise(t, 0.75, { type: 'lowpass', from: 1500, to: 80, peak: 0.6, attack: 0.004, send: 0.7 });
    }
    flame(duration = 0.7, peak = 0.35) {
        if (!this.live) return;
        const t = this.ctx.currentTime;
        this.noise(t, duration, { type: 'lowpass', from: 300, to: 1800, peak, attack: 0.12, send: 0.4 });
    }
    roll() {
        if (!this.live) return;
        this.noise(this.ctx.currentTime, 0.28, { type: 'lowpass', from: 900, to: 200, peak: 0.3, attack: 0.04, send: 0.1 });
    }
    warn() {
        if (!this.live) return;
        const t = this.ctx.currentTime;
        this.tone(t, 0.55, { type: 'sawtooth', from: 233, to: 220, peak: 0.13, attack: 0.02, send: 0.8 });
        this.tone(t, 0.55, { type: 'sawtooth', from: 247, to: 233, peak: 0.11, attack: 0.02, send: 0.8 });
    }
    heal() {
        if (!this.live) return;
        const t = this.ctx.currentTime;
        [523, 659, 784].forEach((f, i) => this.tone(t + i * 0.08, 0.9, { from: f, peak: 0.09, attack: 0.04, send: 0.9 }));
    }
    bell(freq = 98, peak = 0.4) {
        if (!this.live) return;
        const t = this.ctx.currentTime;
        for (const [r, g, d] of [[1, 1, 5], [2, 0.6, 3.6], [2.4, 0.45, 2.8], [3, 0.3, 2.2], [4.5, 0.2, 1.3]]) this.tone(t, d, { from: freq * r, peak: peak * g * 0.5, attack: 0.004, send: 1 });
    }
    roar() {
        if (!this.live) return;
        const c = this.ctx;
        const t = c.currentTime;
        const mouth = c.createBiquadFilter();
        mouth.type = 'bandpass';
        mouth.Q.value = 1.1;
        mouth.frequency.setValueAtTime(260, t);
        mouth.frequency.linearRampToValueAtTime(820, t + 0.35);
        mouth.frequency.linearRampToValueAtTime(240, t + 1.6);
        const grit = c.createWaveShaper();
        grit.curve = Float32Array.from({ length: 256 }, (_, i) => Math.tanh((i / 128 - 1) * 5));
        mouth.connect(grit).connect(this.env(t, 0.42, 0.16, 1.6, 0.9));
        for (const f of [58, 61.5, 87, 116]) {
            const o = c.createOscillator();
            o.type = 'sawtooth';
            o.frequency.setValueAtTime(f * 0.8, t);
            o.frequency.linearRampToValueAtTime(f * 1.35, t + 0.3);
            o.frequency.linearRampToValueAtTime(f * 0.7, t + 1.7);
            const wobble = c.createOscillator();
            wobble.frequency.value = 21 + Math.random() * 9;
            const depth = c.createGain();
            depth.gain.value = f * 0.2;
            wobble.connect(depth).connect(o.frequency);
            o.connect(mouth);
            for (const n of [o, wobble]) { n.start(t); n.stop(t + 1.9); }
        }
        this.noise(t, 1.5, { from: 500, to: 260, q: 0.8, peak: 0.35, attack: 0.15, send: 0.8 });
    }

    // ---- score: a low choir over war drums, thicker in every phase ----
    startScore() {
        if (!this.ctx || this.score) return;
        const c = this.ctx;
        const bus = c.createGain();
        bus.gain.value = 0.0001;
        const tone = c.createBiquadFilter();
        tone.type = 'lowpass';
        tone.frequency.value = 520;
        tone.connect(bus);
        bus.connect(this.out);
        bus.connect(this.hall);
        const voices = [55, 82.4, 110, 130.8, 164.8].map((f, i) => {
            const g = c.createGain();
            g.gain.value = 0;
            g.connect(tone);
            const nodes = [-4, 5].map((detune) => {
                const o = c.createOscillator();
                o.type = 'sawtooth';
                o.frequency.value = f;
                o.detune.value = detune + i;
                o.connect(g);
                o.start();
                return o;
            });
            return { g, nodes, f };
        });
        this.score = { bus, tone, voices, beat: 0, next: c.currentTime + 0.3, timer: 0 };
        this.score.timer = window.setInterval(() => this.schedule(), 120);
        this.setIntensity(this.level);
    }
    /** 0 cinematic hush, 1..3 boss phases. */
    setIntensity(level) {
        this.level = level;
        if (!this.score) return;
        const t = this.ctx.currentTime;
        const { bus, tone, voices } = this.score;
        bus.gain.setTargetAtTime([0.05, 0.05, 0.065, 0.08][level] ?? 0.05, t, 1.2);
        tone.frequency.setTargetAtTime([360, 480, 760, 1150][level] ?? 480, t, 1.5);
        voices.forEach((v, i) => v.g.gain.setTargetAtTime(i < 2 + level ? 0.5 / (1 + i * 0.35) : 0, t, 1.4));
    }
    schedule() {
        const s = this.score;
        const c = this.ctx;
        if (!s || !this.live) { if (s) s.next = c.currentTime + 0.2; return; }
        const spacing = [0, 0.42, 0.36, 0.31][this.level] || 0;
        // Minor sway: the choir moves every sixteen beats.
        const roots = [1, 1, 0.8909, 0.9439];
        while (spacing && s.next < c.currentTime + 0.3) {
            const b = s.beat % 16;
            if (b === 0) {
                const k = roots[Math.floor(s.beat / 16) % 4];
                s.voices.forEach((v) => v.nodes.forEach((o) => o.frequency.setTargetAtTime(v.f * k, s.next, 0.5)));
            }
            const hits = this.level >= 3 ? [0, 3, 4, 6, 8, 11, 12, 14] : this.level === 2 ? [0, 3, 6, 8, 11, 14] : [0, 6, 8];
            if (hits.includes(b)) {
                const accent = b % 8 === 0;
                this.tone(s.next, accent ? 0.42 : 0.24, { from: accent ? 105 : 140, to: 40, peak: accent ? 0.34 : 0.18, send: 0.4 });
                this.noise(s.next, 0.06, { type: 'lowpass', from: 1300, to: 300, peak: 0.08, attack: 0.002 });
            }
            s.beat++;
            s.next += spacing;
        }
    }
    stopScore(fade = 1.2) {
        const s = this.score;
        if (!s) return;
        this.score = null;
        window.clearInterval(s.timer);
        const t = this.ctx.currentTime;
        s.bus.gain.cancelScheduledValues(t);
        s.bus.gain.setTargetAtTime(0.0001, t, fade / 3);
        s.voices.forEach((v) => v.nodes.forEach((o) => o.stop(t + fade + 0.3)));
    }
    pause(on) {
        if (!this.ctx) return;
        if (on) void this.ctx.suspend();
        else void this.ctx.resume();
    }
    dispose() {
        this.stopScore(0.1);
        void this.ctx?.close();
        this.ctx = null;
    }
}
