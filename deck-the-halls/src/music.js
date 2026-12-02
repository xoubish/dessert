// A tiny music box: public-domain carols synthesized with Web Audio,
// so there are no audio files to host and nothing to license.

const NOTE = {
  B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, 'F#4': 369.99,
  G4: 392.0, A4: 440.0, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46,
};

// "E4:1 G4:.5" -> [[freq, beats], ...]
const tune = (s) => s.trim().split(/\s+/).map((t) => {
  const [n, b] = t.split(':');
  return [NOTE[n], parseFloat(b)];
});

const DECK_A = 'G4:1.5 F4:.5 E4:1 D4:1 C4:1 D4:1 E4:1 C4:1 D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 C4:1 B3:1 C4:2';

const TUNES = [
  {
    title: 'Deck the Halls',
    bpm: 132,
    notes: tune(`${DECK_A} ${DECK_A}
      D4:1.5 E4:.5 F4:1 D4:1 E4:1.5 F4:.5 G4:1 D4:1
      E4:.5 F#4:.5 G4:1 A4:.5 B4:.5 C5:1 B4:1 A4:1 G4:2
      G4:1.5 F4:.5 E4:1 D4:1 C4:1 D4:1 E4:1 C4:1
      A4:.5 A4:.5 A4:.5 A4:.5 G4:1.5 F4:.5 E4:1 D4:1 C4:2`),
  },
  {
    title: 'Jingle Bells',
    bpm: 152,
    notes: tune(`E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:.5 E4:4
      F4:1 F4:1 F4:1.5 F4:.5 F4:1 E4:1 E4:1 E4:.5 E4:.5 E4:1 D4:1 D4:1 E4:1 D4:2 G4:2
      E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:.5 E4:4
      F4:1 F4:1 F4:1.5 F4:.5 F4:1 E4:1 E4:1 E4:.5 E4:.5 G4:1 G4:1 F4:1 D4:1 C4:4`),
  },
  {
    title: 'We Wish You a Merry Christmas',
    bpm: 144,
    notes: tune(`G4:1 C5:1 C5:.5 D5:.5 C5:.5 B4:.5 A4:1 A4:1 A4:1
      D5:1 D5:.5 E5:.5 D5:.5 C5:.5 B4:1 G4:1 G4:1
      E5:1 E5:.5 F5:.5 E5:.5 D5:.5 C5:1 A4:1 G4:.5 G4:.5
      A4:1 D5:1 B4:1 C5:3`),
  },
];

let ctx = null;
let master = null;
let timer = null;
let index = 0;

const bell = (freq, at, dur) => {
  // fundamental + a quiet octave gives a music-box / chime colour
  [[1, 0.5, 'triangle'], [2, 0.14, 'sine'], [3, 0.05, 'sine']].forEach(([mult, level, type]) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq * mult;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(dur * 1.6, 0.5));
    osc.connect(gain).connect(master);
    osc.start(at);
    osc.stop(at + Math.max(dur * 1.6, 0.5) + 0.05);
  });
};

const playNext = (onTitle) => {
  if (!ctx) return;
  const t = TUNES[index % TUNES.length];
  index += 1;
  onTitle?.(t.title);
  const beat = 60 / t.bpm;
  let at = ctx.currentTime + 0.15;
  for (const [freq, beats] of t.notes) {
    bell(freq, at, beats * beat);
    at += beats * beat;
  }
  const totalMs = (at - ctx.currentTime + 1.5) * 1000;
  timer = setTimeout(() => playNext(onTitle), totalMs);
};

export const startMusic = (onTitle) => {
  stopMusic();
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.22;
  master.connect(ctx.destination);
  playNext(onTitle);
  return true;
};

export const stopMusic = () => {
  if (timer) clearTimeout(timer);
  timer = null;
  if (ctx) {
    try { ctx.close(); } catch {}
  }
  ctx = null;
  master = null;
};
