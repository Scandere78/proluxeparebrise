let audio: AudioContext | undefined;

const TONES = { ready: [0, 0], yes: [1250, 0.07], shelf: [780, 0.16], no: [220, 0.28] } as const;

/** Un bip par scan : dans la réserve, on regarde la boîte et pas l'écran, et l'iPhone ne vibre pas. */
export function beep(kind: keyof typeof TONES) {
  try {
    audio ??= new AudioContext();
    // Le navigateur n'ouvre le son qu'après un appui : « ready » l'ouvre avec le lecteur.
    void audio.resume();
    const [pitch, seconds] = TONES[kind];
    if (!pitch) return;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = pitch;
    volume.gain.value = 0.12;
    tone.connect(volume).connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + seconds);
  } catch {
    // Sans son, le scan reste visible à l'écran.
  }
}
