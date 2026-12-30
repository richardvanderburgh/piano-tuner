// Reads and writes 16-bit mono WAV files, for test recordings.

export function encodeWav(samples, sampleRate) {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (at, s) => { for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i); };
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  // Quiet recordings are scaled up so 16 bits are enough.
  let peak = 1e-6;
  for (const v of samples) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, Math.round((samples[i] / peak) * 32000), true);
  return bytes;
}

export function decodeWav(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('Not a WAV file');
  let format = null;
  for (let at = 12; at + 8 <= bytes.length;) {
    const size = view.getUint32(at + 4, true);
    if (tag(at) === 'fmt ') {
      format = {
        kind: view.getUint16(at + 8, true),
        channels: view.getUint16(at + 10, true),
        sampleRate: view.getUint32(at + 12, true),
        bits: view.getUint16(at + 22, true),
      };
    } else if (tag(at) === 'data') {
      if (!format || format.kind !== 1 || format.bits !== 16) throw new Error('Only 16-bit PCM WAV files are supported');
      const step = 2 * format.channels;
      const samples = new Float32Array(Math.floor(Math.min(size, bytes.length - at - 8) / step));
      for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(at + 8 + i * step, true) / 32768;
      return { samples, sampleRate: format.sampleRate };
    }
    at += 8 + size + (size % 2);
  }
  throw new Error('No sound in file');
}
