// Microphone input, kept in a ring buffer, plus reference tone playback.
// Sound stays in memory on this device: nothing is saved or sent.
import { loadSample, samplePartial, sampleRateFor } from './samples.js';

const SIZE = 1 << 19; // about 11 seconds at 48 kHz

export class Audio {
  constructor() {
    this.ring = new Float32Array(SIZE);
    this.total = 0; // samples received since start
    this.views = new Map();
    this.ctx = null;
    this.stream = null;
    this.tone = null;
    this.mutedUntil = 0;
    this.clock = 1; // correction for a device whose audio clock runs fast or slow
  }

  get sampleRate() {
    return this.ctx.sampleRate * this.clock;
  }

  context() {
    this.ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state !== 'running') this.ctx.resume();
    return this.ctx;
  }

  // `demo` is an optional list of [midi, [cents for each string]] to listen to instead of the microphone.
  async start(demo, curve) {
    const ctx = this.context(); // created first, while the tap still counts as a user gesture
    if (!ctx.audioWorklet || (!demo && !navigator.mediaDevices?.getUserMedia)) {
      throw Object.assign(new Error('Microphone unavailable'), { name: 'InsecureError' });
    }
    let source;
    if (demo) {
      source = await this.demoSource(demo, curve);
    } else {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      source = ctx.createMediaStreamSource(this.stream);
    }
    if (!this.capture) {
      await ctx.audioWorklet.addModule(new URL('./capture-worklet.js', import.meta.url));
      this.capture = new AudioWorkletNode(ctx, 'capture', { channelCount: 1, channelCountMode: 'explicit' });
      this.capture.port.onmessage = ({ data }) => this.push(data);
      const silent = ctx.createGain();
      silent.gain.value = 0;
      this.capture.connect(silent).connect(ctx.destination);
    }
    this.source?.disconnect();
    this.source = source;
    source.connect(this.capture);
  }

  // The microphone can be taken away while a phone is locked or on a call.
  get lost() {
    return !!this.stream && this.stream.getAudioTracks().every((t) => t.readyState === 'ended');
  }

  push(chunk) {
    const at = this.total % SIZE;
    const head = Math.min(chunk.length, SIZE - at);
    this.ring.set(chunk.subarray(0, head), at);
    if (head < chunk.length) this.ring.set(chunk.subarray(head), 0);
    this.total += chunk.length;
  }

  // The most recent n samples, oldest first. The array is reused between calls.
  latest(n) {
    return this.window(this.total, n);
  }

  // The n samples before position `end`, counted from the start of listening.
  window(end, n) {
    let view = this.views.get(n);
    if (!view) this.views.set(n, (view = new Float32Array(n)));
    const from = (((end - n) % SIZE) + SIZE) % SIZE;
    const head = Math.min(n, SIZE - from);
    view.set(this.ring.subarray(from, from + head), 0);
    if (head < n) view.set(this.ring.subarray(0, n - head), head);
    return view;
  }

  async playTone(midi, curve, onEnd) {
    this.stopTone();
    const ctx = this.context();
    const play = {};
    this.tone = { pending: play, onEnd };
    let buffer;
    try {
      buffer = await loadSample(ctx, midi);
    } catch (e) {
      if (this.tone?.pending === play) this.tone = null;
      throw e;
    }
    if (this.tone?.pending !== play) return; // stopped while the sample was loading
    const rate = sampleRateFor(midi, curve.partial(midi, samplePartial(midi)));
    const seconds = Math.min(5, buffer.duration / rate);
    const node = ctx.createBufferSource();
    const gain = ctx.createGain();
    node.buffer = buffer;
    node.playbackRate.value = rate;
    gain.gain.setValueAtTime(0.9, ctx.currentTime);
    gain.gain.setValueAtTime(0.9, ctx.currentTime + Math.max(0, seconds - 0.35));
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + seconds);
    node.connect(gain).connect(ctx.destination);
    node.onended = () => {
      if (this.tone?.node !== node) return;
      this.tone = null;
      this.mutedUntil = performance.now() + 400;
      onEnd();
    };
    node.start();
    node.stop(ctx.currentTime + seconds);
    this.tone = { node, gain, onEnd };
  }

  stopTone() {
    if (!this.tone) return;
    const { node, gain, onEnd } = this.tone;
    this.tone = null;
    if (node) {
      const now = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, 0.03);
      node.stop(now + 0.2);
    }
    this.mutedUntil = performance.now() + 500;
    onEnd();
  }

  // Stops listening for a while, for sounds the app makes itself.
  mute(ms) {
    this.mutedUntil = performance.now() + ms;
  }

  // True while our own reference tone or voice would be picked up by the microphone.
  get muted() {
    return !!this.tone || performance.now() < this.mutedUntil;
  }

  async demoSource(notes, curve) {
    const ctx = this.ctx;
    const each = 4;
    const rate = ctx.sampleRate;
    const offline = new OfflineAudioContext(1, Math.ceil(notes.length * each * rate), rate);
    await Promise.all(notes.map(async ([midi, strings], i) => {
      const sample = await loadSample(offline, midi);
      const base = sampleRateFor(midi, curve.partial(midi, samplePartial(midi)));
      strings.forEach((cents) => {
        const node = offline.createBufferSource();
        const gain = offline.createGain();
        const speed = base * 2 ** (cents / 1200);
        node.buffer = sample;
        node.playbackRate.value = speed;
        const start = i * each;
        const length = Math.min(each - 0.05, sample.duration / speed);
        gain.gain.setValueAtTime(0.9 / strings.length, start);
        gain.gain.setValueAtTime(0.9 / strings.length, start + Math.max(0, length - 0.08));
        gain.gain.linearRampToValueAtTime(0.0001, start + length);
        node.connect(gain).connect(offline.destination);
        node.start(start);
        node.stop(start + length);
      });
    }));
    const node = ctx.createBufferSource();
    node.buffer = await offline.startRendering();
    node.loop = true;
    node.start();
    return node;
  }
}
