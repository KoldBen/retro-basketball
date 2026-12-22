'use strict';
// =====================================================================
//  Sound: synthesized retro SFX, crowd ambience and chiptune music
// =====================================================================

const Snd = (() => {
  let ac = null, master = null, sfxBus = null, musicBus = null, crowdBus = null;
  let noiseBuf = null, pulse25 = null, pulse12 = null;
  let vol = { sfx: 0.8, music: 0.5 };
  let crowdSrc = null, crowdGain = null, crowdLevel = 0;
  let muted = false;

  function unlock() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { ac = new AC(); } catch (e) { ac = null; return; }
      master = ac.createGain(); master.gain.value = 1; master.connect(ac.destination);
      sfxBus = ac.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(master);
      musicBus = ac.createGain(); musicBus.gain.value = vol.music * 0.55; musicBus.connect(master);
      crowdBus = ac.createGain(); crowdBus.gain.value = vol.sfx; crowdBus.connect(master);
      // noise buffer
      const len = ac.sampleRate * 2;
      noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      pulse25 = makePulse(0.25);
      pulse12 = makePulse(0.125);
      if (pendingMusic) { const m = pendingMusic; pendingMusic = null; playMusic(m); }
    }
    if (ac && ac.state === 'suspended') ac.resume();
  }

  function makePulse(duty) {
    const N = 40;
    const real = new Float32Array(N), imag = new Float32Array(N);
    for (let n = 1; n < N; n++) {
      real[n] = Math.sin(2 * Math.PI * n * duty) / (Math.PI * n);
      imag[n] = (1 - Math.cos(2 * Math.PI * n * duty)) / (Math.PI * n);
    }
    return ac.createPeriodicWave(real, imag);
  }

  function ok() { return ac && ac.state === 'running' && !muted; }

  // ---------- primitives ----------
  function tone(o) {
    if (!ok()) return;
    const t0 = ac.currentTime + (o.delay || 0);
    const dur = o.dur || 0.1;
    const osc = ac.createOscillator();
    if (o.wave === 'p25') osc.setPeriodicWave(pulse25);
    else if (o.wave === 'p12') osc.setPeriodicWave(pulse12);
    else osc.type = o.wave || 'square';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t0 + (o.slide || dur));
    if (o.detune) osc.detune.value = o.detune;
    const g = ac.createGain();
    const v = o.vol == null ? 0.2 : o.vol;
    const a = o.attack || 0.004;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(v, t0 + a);
    if (o.hold) g.gain.setValueAtTime(v, t0 + a + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = osc;
    if (o.vibrato) {
      const lfo = ac.createOscillator(); const lg = ac.createGain();
      lfo.frequency.value = o.vibrato[0]; lg.gain.value = o.vibrato[1];
      lfo.connect(lg); lg.connect(osc.frequency);
      lfo.start(t0); lfo.stop(t0 + dur + 0.05);
    }
    if (o.lp) {
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp;
      node.connect(f); node = f;
    }
    node.connect(g);
    g.connect(o.bus || sfxBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(o) {
    if (!ok()) return;
    const t0 = ac.currentTime + (o.delay || 0);
    const dur = o.dur || 0.1;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ac.createBiquadFilter();
    f.type = o.filter || 'bandpass';
    f.frequency.setValueAtTime(o.f || 1000, t0);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t0 + dur);
    f.Q.value = o.q == null ? 1 : o.q;
    const g = ac.createGain();
    const v = o.vol == null ? 0.2 : o.vol;
    const a = o.attack || 0.003;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(v, t0 + a);
    if (o.hold) g.gain.setValueAtTime(v, t0 + a + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(o.bus || sfxBus);
    src.start(t0, Math.random() * 1.5);
    src.stop(t0 + dur + 0.05);
  }

  // ---------- game SFX ----------
  const S = {
    bounce(v = 1) {
      tone({ wave: 'sine', f: 170, f2: 60, dur: 0.11, vol: 0.42 * v });
      tone({ wave: 'triangle', f: 330, f2: 180, dur: 0.05, vol: 0.12 * v });
      noise({ filter: 'lowpass', f: 1200, dur: 0.03, vol: 0.12 * v });
    },
    swish() {
      noise({ filter: 'bandpass', f: 2500, f2: 6500, q: 0.7, dur: 0.32, attack: 0.03, vol: 0.32 });
      noise({ filter: 'highpass', f: 5000, dur: 0.18, attack: 0.02, vol: 0.12, delay: 0.04 });
    },
    rim(v = 1) {
      const r = U.rand(0.92, 1.08);
      tone({ wave: 'square', f: 420 * r, dur: 0.35, vol: 0.08 * v, lp: 3000 });
      tone({ wave: 'triangle', f: 1040 * r, dur: 0.3, vol: 0.12 * v });
      tone({ wave: 'sine', f: 1770 * r, dur: 0.22, vol: 0.08 * v });
      noise({ filter: 'highpass', f: 2500, dur: 0.03, vol: 0.18 * v });
    },
    board() {
      tone({ wave: 'triangle', f: 110, f2: 70, dur: 0.16, vol: 0.4 });
      noise({ filter: 'lowpass', f: 700, dur: 0.08, vol: 0.25 });
    },
    whistle(double = false) {
      tone({ wave: 'sine', f: 2900, dur: 0.32, vol: 0.16, hold: 0.22, vibrato: [32, 140] });
      noise({ filter: 'bandpass', f: 3000, q: 2, dur: 0.3, vol: 0.05, hold: 0.2 });
      if (double) tone({ wave: 'sine', f: 2900, dur: 0.45, vol: 0.16, hold: 0.35, vibrato: [32, 140], delay: 0.36 });
    },
    buzzer() {
      tone({ wave: 'sawtooth', f: 196, dur: 1.15, vol: 0.18, hold: 1.0, lp: 1600 });
      tone({ wave: 'square', f: 197.6, dur: 1.15, vol: 0.10, hold: 1.0, lp: 1300 });
      tone({ wave: 'sawtooth', f: 98, dur: 1.15, vol: 0.10, hold: 1.0, lp: 800 });
    },
    squeak() {
      const f = U.rand(2000, 2600);
      tone({ wave: 'sine', f, f2: f * 1.35, dur: 0.07, vol: 0.05 });
    },
    swipe() { noise({ filter: 'bandpass', f: 1800, f2: 600, q: 1.2, dur: 0.12, vol: 0.12 }); },
    catchBall() { noise({ filter: 'lowpass', f: 900, dur: 0.04, vol: 0.18 }); tone({ wave: 'sine', f: 120, f2: 80, dur: 0.05, vol: 0.15 }); },
    dunk() {
      S.rim(1.4);
      tone({ wave: 'sine', f: 90, f2: 40, dur: 0.3, vol: 0.5 });
      noise({ filter: 'lowpass', f: 500, dur: 0.25, vol: 0.3 });
      tone({ wave: 'square', f: 240, f2: 160, dur: 0.25, vol: 0.06, delay: 0.02 });
    },
    block() {
      tone({ wave: 'sine', f: 120, f2: 45, dur: 0.16, vol: 0.5 });
      noise({ filter: 'bandpass', f: 900, f2: 300, dur: 0.15, vol: 0.25 });
    },
    steal() { S.swipe(); tone({ wave: 'square', f: 660, f2: 990, dur: 0.08, vol: 0.05, delay: 0.03 }); },
    cheer(level = 1, dur = 2.2) {
      noise({ filter: 'bandpass', f: 1100, q: 0.5, dur, attack: 0.15, vol: 0.20 * level, hold: dur * 0.25, bus: crowdBus });
      noise({ filter: 'bandpass', f: 2600, q: 0.8, dur: dur * 0.8, attack: 0.2, vol: 0.08 * level, bus: crowdBus });
      noise({ filter: 'lowpass', f: 500, dur: dur * 0.9, attack: 0.2, vol: 0.12 * level, bus: crowdBus });
      const n = Math.round(2 + level * 3);
      for (let i = 0; i < n; i++) {
        const f = U.rand(900, 1500);
        tone({ wave: 'sine', f, f2: f * U.rand(1.2, 1.6), dur: U.rand(0.25, 0.5), vol: 0.015 * level, delay: U.rand(0.05, 0.8), bus: crowdBus });
      }
    },
    ooh() {
      noise({ filter: 'bandpass', f: 650, f2: 380, q: 2.2, dur: 1.1, attack: 0.12, vol: 0.18, bus: crowdBus });
      tone({ wave: 'sawtooth', f: 233, f2: 196, dur: 1.0, vol: 0.02, attack: 0.15, lp: 700, bus: crowdBus });
      tone({ wave: 'sawtooth', f: 294, f2: 247, dur: 1.0, vol: 0.015, attack: 0.15, lp: 700, bus: crowdBus });
    },
    boo() {
      tone({ wave: 'sawtooth', f: 147, f2: 131, dur: 1.4, vol: 0.03, attack: 0.2, lp: 500, bus: crowdBus });
      tone({ wave: 'sawtooth', f: 156, f2: 139, dur: 1.4, vol: 0.03, attack: 0.25, lp: 500, bus: crowdBus });
      noise({ filter: 'bandpass', f: 300, q: 1.5, dur: 1.4, attack: 0.2, vol: 0.10, bus: crowdBus });
    },
    // UI
    move() { tone({ wave: 'p25', f: 784, dur: 0.035, vol: 0.06 }); },
    click() { tone({ wave: 'p25', f: 1046, dur: 0.05, vol: 0.09 }); tone({ wave: 'p25', f: 1568, dur: 0.06, vol: 0.06, delay: 0.035 }); },
    back() { tone({ wave: 'p25', f: 587, dur: 0.05, vol: 0.08 }); tone({ wave: 'p25', f: 392, dur: 0.07, vol: 0.07, delay: 0.04 }); },
    error() { tone({ wave: 'square', f: 140, dur: 0.2, vol: 0.1 }); },
    coin() { tone({ wave: 'p25', f: 988, dur: 0.08, vol: 0.09 }); tone({ wave: 'p25', f: 1319, dur: 0.28, vol: 0.09, delay: 0.07 }); },
    fanfare() {
      const notes = [523, 659, 784, 1047, 784, 1047];
      const times = [0, 0.09, 0.18, 0.27, 0.42, 0.5];
      notes.forEach((f, i) => tone({ wave: 'p25', f, dur: i === 5 ? 0.6 : 0.12, vol: 0.09, delay: times[i] }));
      [262, 330, 392, 523].forEach((f, i) => tone({ wave: 'triangle', f, dur: 0.2, vol: 0.12, delay: i * 0.09 }));
    },
    sad() {
      [392, 370, 349, 330].forEach((f, i) => tone({ wave: 'p25', f, dur: i === 3 ? 0.7 : 0.25, vol: 0.08, delay: i * 0.25 }));
    },
    tick() { tone({ wave: 'square', f: 1200, dur: 0.02, vol: 0.04 }); },
    meterGreen() { tone({ wave: 'p25', f: 1568, dur: 0.06, vol: 0.06 }); },
    organCharge() {
      // classic stadium bugle call, played on a cheesy organ
      const seq = [[392, 0], [523, 0.16], [659, 0.32], [784, 0.48], [659, 0.72], [784, 0.84]];
      seq.forEach(([f, d], i) => {
        const dur = i === 5 ? 0.55 : 0.15;
        tone({ wave: 'sine', f, dur, vol: 0.10, delay: d, bus: crowdBus, hold: dur * 0.6 });
        tone({ wave: 'sine', f: f * 2, dur, vol: 0.04, delay: d, bus: crowdBus, hold: dur * 0.6 });
        tone({ wave: 'square', f: f / 2, dur, vol: 0.02, delay: d, bus: crowdBus, lp: 900, hold: dur * 0.6 });
      });
      S.cheer(0.8, 1.2);
    },
    defenseChant() {
      // "DE-FENSE" clap pattern
      for (let r = 0; r < 2; r++) {
        const b = r * 0.9;
        noise({ filter: 'bandpass', f: 500, q: 1.2, dur: 0.28, attack: 0.03, vol: 0.12, delay: b, bus: crowdBus });
        noise({ filter: 'bandpass', f: 700, q: 1.2, dur: 0.32, attack: 0.03, vol: 0.12, delay: b + 0.3, bus: crowdBus });
        noise({ filter: 'highpass', f: 1500, dur: 0.04, vol: 0.1, delay: b + 0.6, bus: crowdBus });
        noise({ filter: 'highpass', f: 1500, dur: 0.04, vol: 0.1, delay: b + 0.75, bus: crowdBus });
      }
    },
  };

  // ---------- crowd ambience ----------
  function startCrowd() {
    if (!ac || crowdSrc) return;
    crowdSrc = ac.createBufferSource();
    crowdSrc.buffer = noiseBuf; crowdSrc.loop = true;
    const f1 = ac.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 750; f1.Q.value = 0.45;
    const f2 = ac.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 2400;
    crowdGain = ac.createGain(); crowdGain.gain.value = 0.0001;
    // slow "murmur" modulation
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.35;
    const lg = ac.createGain(); lg.gain.value = 0.012;
    lfo.connect(lg); lg.connect(crowdGain.gain);
    lfo.start();
    crowdSrc.connect(f1); f1.connect(f2); f2.connect(crowdGain); crowdGain.connect(crowdBus);
    crowdSrc.start();
    crowdSrc._lfo = lfo;
    setCrowd(0.3);
  }
  function setCrowd(level) {
    crowdLevel = level;
    if (!crowdGain || !ac) return;
    crowdGain.gain.setTargetAtTime(0.025 + level * 0.09, ac.currentTime, 0.35);
  }
  function stopCrowd() {
    if (!crowdSrc) return;
    try {
      crowdGain.gain.setTargetAtTime(0.0001, ac.currentTime, 0.2);
      const s = crowdSrc;
      setTimeout(() => { try { s.stop(); s._lfo.stop(); } catch (e) { /* ignore */ } }, 600);
    } catch (e) { /* ignore */ }
    crowdSrc = null; crowdGain = null;
  }

  // ---------- music sequencer ----------
  const BPM = 132;
  const STEP = 60 / BPM / 4;
  const _ = -1; // hold
  const SONGS = {};
  // Main theme, F major. Melody in 8th notes (8 per bar), 0 = rest, -1 = hold
  SONGS.theme = {
    bars: 16,
    chords: ['Bb', 'C', 'Am', 'Dm', 'Bb', 'C', 'F', 'F', 'Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'C'],
    bass: [46, 48, 45, 50, 46, 48, 41, 41, 50, 46, 41, 48, 50, 46, 43, 48],
    lead: [
      74, 77, _, 74, 72, 74, 77, 79,
      76, _, 72, _, 67, 69, 72, 76,
      76, _, 81, 79, 76, _, 72, 74,
      77, _, 76, 74, _, _, 69, 72,
      74, 77, _, 74, 72, 74, 77, 81,
      79, _, 76, _, 72, 74, 76, 79,
      81, _, 79, 77, _, 76, 77, _,
      77, _, _, _, 0, 72, 74, 76,
      81, _, 77, _, 74, 77, 81, 84,
      82, _, 81, 77, _, 74, 77, _,
      77, 81, 84, _, 81, _, 77, 79,
      79, _, 76, _, 72, _, 76, 79,
      81, _, 77, _, 74, 77, 81, 84,
      86, _, 84, 82, _, 81, 82, _,
      79, _, 82, _, 86, _, 82, 79,
      76, _, 79, _, 84, _, _, 0,
    ],
  };
  // Calm menu loop (same harmony, sparse)
  SONGS.menu = {
    bars: 8,
    chords: ['F', 'Am', 'Bb', 'C', 'F', 'Am', 'Bb', 'C'],
    bass: [41, 45, 46, 48, 41, 45, 46, 48],
    lead: [
      77, _, _, 76, 77, _, 72, _,
      76, _, _, 74, 72, _, 69, _,
      70, _, 74, _, 77, _, 74, _,
      72, _, _, _, 0, 0, 0, 0,
      77, _, _, 76, 77, _, 81, _,
      79, _, _, 77, 76, _, 72, _,
      74, _, 77, _, 82, _, 81, _,
      79, _, _, _, 0, 0, 0, 0,
    ],
    calm: true,
  };
  // Second menu loop: laid-back D dorian groove
  SONGS.menu2 = {
    bars: 8,
    chords: ['Dm', 'G', 'Dm', 'G', 'Bb', 'C', 'Dm', 'A'],
    bass: [50, 43, 50, 43, 46, 48, 50, 45],
    lead: [
      74, _, 72, 69, _, 67, 69, _,
      71, _, _, 67, 69, _, 0, 0,
      74, _, 76, 77, _, 76, 74, 72,
      71, _, 67, _, 0, 0, 0, 0,
      70, _, 74, 77, _, 74, 72, 70,
      72, _, 76, 79, _, 76, 74, 72,
      74, _, 69, _, 72, 74, 76, 77,
      76, _, _, 73, _, _, 0, 0,
    ],
    calm: true,
  };
  // Third menu loop: sunny F major
  SONGS.menu3 = {
    bars: 8,
    chords: ['F', 'Dm', 'Gm', 'C', 'F', 'Dm', 'Bb', 'C'],
    bass: [41, 50, 43, 48, 41, 50, 46, 48],
    lead: [
      72, _, 77, _, 76, 77, 79, _,
      77, _, 74, _, 0, 74, 76, 77,
      79, _, 77, 74, _, 70, 74, _,
      72, _, _, _, 0, 0, 67, 69,
      72, _, 77, _, 76, 77, 81, _,
      79, _, 77, _, 74, _, 77, 79,
      81, _, 79, 77, _, 74, 77, _,
      76, _, _, _, 0, 0, 0, 0,
    ],
    calm: true,
  };
  // Playoff hub loop: driving D minor
  SONGS.playoffs = {
    bars: 8,
    chords: ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Dm', 'Gm', 'A'],
    bass: [50, 50, 46, 48, 50, 50, 43, 45],
    lead: [
      74, 74, _, 77, _, 74, 81, _,
      79, 77, _, 76, 77, _, 74, _,
      74, 77, _, 82, _, 81, 77, _,
      79, _, 76, _, 72, 74, 76, 79,
      81, _, 77, 81, 86, _, 84, 81,
      81, _, 77, _, 74, _, 77, 81,
      82, _, 79, 82, 86, _, 82, 79,
      81, _, _, 76, 73, _, 76, 81,
    ],
  };
  // menu screens rotate through these, two loops each
  const MENU_SET = ['menu', 'menu2', 'menu3'];
  let menuRot = 0, loops = 0;
  const CHORD = {
    Bb: [58, 62, 65, 70], C: [60, 64, 67, 72], Am: [57, 60, 64, 69], Dm: [62, 65, 69, 74],
    F: [60, 65, 69, 72], Gm: [62, 67, 70, 74], G: [59, 62, 67, 71], A: [57, 61, 64, 69],
  };
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  let cur = null, step = 0, nextT = 0, timer = null, pendingMusic = null;

  function playMusic(name) {
    if (S.resolve) name = S.resolve(name) || name;
    if (!ac) { pendingMusic = name; return; }
    if (cur && cur.name === name) return;
    // any menu loop already playing carries on between menu screens
    if (name === 'menu' && cur && MENU_SET.includes(cur.name)) return;
    if (name === 'menu') { name = MENU_SET[menuRot % MENU_SET.length]; menuRot++; }
    stopMusic();
    const song = SONGS[name];
    if (!song) return;
    cur = { name, song };
    step = 0; loops = 0;
    nextT = ac.currentTime + 0.08;
    timer = setInterval(schedule, 25);
  }
  function stopMusic() {
    if (timer) clearInterval(timer);
    timer = null; cur = null; pendingMusic = null;
  }

  function note(wave, f, t, dur, v) {
    const osc = ac.createOscillator();
    if (wave === 'p25') osc.setPeriodicWave(pulse25);
    else if (wave === 'p12') osc.setPeriodicWave(pulse12);
    else osc.type = wave;
    osc.frequency.value = f;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.006);
    g.gain.setValueAtTime(v * 0.75, t + Math.min(0.05, dur * 0.4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(musicBus);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  function drum(kind, t) {
    if (kind === 'k') {
      const o = ac.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      const g = ac.createGain(); g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.2);
    } else {
      const src = ac.createBufferSource(); src.buffer = noiseBuf;
      const f = ac.createBiquadFilter();
      const g = ac.createGain();
      let dur = 0.04, v = 0.08;
      if (kind === 's') { f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.7; dur = 0.13; v = 0.22; }
      else if (kind === 'o') { f.type = 'highpass'; f.frequency.value = 6500; dur = 0.14; v = 0.06; }
      else { f.type = 'highpass'; f.frequency.value = 7500; dur = 0.03; v = 0.06; }
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(musicBus);
      src.start(t, Math.random()); src.stop(t + dur + 0.02);
    }
  }

  function schedule() {
    if (!cur || !ac) return;
    while (nextT < ac.currentTime + 0.15) {
      playStep(cur.song, step, nextT);
      nextT += STEP;
      step = (step + 1) % (cur.song.bars * 16);
      if (step === 0 && ++loops >= 2 && MENU_SET.includes(cur.name)) {
        // hand over to the next menu loop on the bar line
        const next = MENU_SET[menuRot % MENU_SET.length]; menuRot++;
        cur = { name: next, song: SONGS[next] }; loops = 0;
      }
    }
  }

  function playStep(song, s, t) {
    const bar = Math.floor(s / 16), st = s % 16;
    const calm = !!song.calm;
    // lead: one entry per 8th note
    if (st % 2 === 0) {
      const idx = bar * 8 + st / 2;
      const n = song.lead[idx];
      if (n > 0) {
        let len = 1;
        while (song.lead[idx + len] === _ && (idx + len) % 8 !== 0) len++;
        note('p25', mtof(n), t, len * STEP * 2 * 0.95, calm ? 0.07 : 0.085);
      }
      // bass
      const r = song.bass[bar];
      const pat = calm ? [0, 12, 7, 12] : [0, 12, 0, 12, 0, 12, 7, 12];
      const bn = calm ? (st % 4 === 0 ? r + pat[(st / 4) % 4] : null) : r + pat[st / 2];
      if (bn) note('triangle', mtof(bn), t, STEP * (calm ? 3.6 : 1.8), 0.22);
    }
    // arp sparkle
    const ch = CHORD[song.chords[bar]];
    if (ch && (!calm ? (bar >= 8 || st % 2 === 0) : st % 4 === 2)) {
      note('p12', mtof(ch[st % 4] + 12), t, STEP * 0.9, calm ? 0.025 : 0.03);
    }
    // drums
    if (!calm) {
      if (st === 0 || st === 8 || st === 10) drum('k', t);
      if (st === 4 || st === 12) drum('s', t);
      if (st === 14) drum('o', t);
      else if (st % 2 === 0 || bar >= 8) drum('h', t);
    } else if (st === 0 || st === 8) {
      drum('h', t);
    }
  }

  function setVolumes(sfx, music) {
    vol.sfx = sfx; vol.music = music;
    if (sfxBus) sfxBus.gain.value = sfx;
    if (crowdBus) crowdBus.gain.value = sfx;
    if (musicBus) musicBus.gain.value = music * 0.55;
  }

  Object.assign(S, { unlock, startCrowd, stopCrowd, setCrowd, playMusic, stopMusic, setVolumes });
  // live getters (Object.assign would freeze them at their first value)
  Object.defineProperties(S, {
    ready: { get: () => !!ok() },
    musicName: { get: () => (cur ? cur.name : null) },
  });
  return S;
})();
