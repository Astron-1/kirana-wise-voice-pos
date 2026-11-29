// Mono PCM WAV works with both speech providers.
export async function record(
  onPartial: (s: string) => void,
  onLimit: () => void,
  options?: { autoEndOnSilence?: boolean }
) {
  if (!navigator.mediaDevices?.getUserMedia) throw Error('Open the counter over HTTPS or localhost to use the mic.');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const ctx = new AudioContext();
  const input = ctx.createMediaStreamSource(stream),
    processor = ctx.createScriptProcessor(4096, 1, 1);
  const frames: Float32Array[] = [];

  let hasSpoken = false;
  let lastVoiceAt = Date.now();
  let endedBySilence = false;

  processor.onaudioprocess = (e) => {
    const channel = e.inputBuffer.getChannelData(0);
    frames.push(channel.slice());
    if (options?.autoEndOnSilence && !endedBySilence) {
      let sumSq = 0;
      for (let i = 0; i < channel.length; i++) sumSq += channel[i] * channel[i];
      const rms = Math.sqrt(sumSq / channel.length);
      const now = Date.now();
      if (rms > 0.015) {
        hasSpoken = true;
        lastVoiceAt = now;
      } else if (hasSpoken && now - lastVoiceAt > 1500) {
        endedBySilence = true;
        onLimit();
      }
    }
  };
  input.connect(processor);
  processor.connect(ctx.destination);
  const Speech = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  const caption = Speech ? new Speech() : null;
  if (caption) {
    caption.lang = 'hi-IN';
    caption.interimResults = true;
    caption.continuous = true;
    caption.onresult = (e: any) => onPartial(Array.from(e.results, (r: any) => r[0].transcript).join(' '));
    try {
      caption.start();
    } catch {
      /* Final audio still goes to the selected provider. */
    }
  }
  const timeout = setTimeout(onLimit, 25000);
  return async () => {
    clearTimeout(timeout);
    caption?.abort();
    processor.disconnect();
    input.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    const rate = ctx.sampleRate;
    await ctx.close();
    const count = frames.reduce((n, f) => n + f.length, 0);
    if (!count) throw Error('Recording was empty. Please try again.');
    const samples = new Float32Array(count);
    let pos = 0;
    for (const f of frames) {
      samples.set(f, pos);
      pos += f.length;
    }
    const length = Math.floor((count * 16000) / rate),
      buf = new ArrayBuffer(44 + length * 2),
      v = new DataView(buf);
    const tag = (offset: number, s: string) => [...s].forEach((c, i) => v.setUint8(offset + i, c.charCodeAt(0)));
    tag(0, 'RIFF');
    v.setUint32(4, 36 + length * 2, true);
    tag(8, 'WAVE');
    tag(12, 'fmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, 16000, true);
    v.setUint32(28, 32000, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    tag(36, 'data');
    v.setUint32(40, length * 2, true);
    for (let i = 0; i < length; i++)
      v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[Math.floor((i * rate) / 16000)])) * 32767, true);
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(new Blob([buf]));
    });
  };
}
