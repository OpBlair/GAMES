import * as THREE from 'three';

const DEFAULT_AUDIO_FILES = {
  engineLoopUrl: './audio/diesel-engine-loop.wav', // or .mp3 / .ogg
  airHissUrl: './audio/air-brake-hiss.wav',
  buzzerUrl: './audio/low-air-buzzer.wav',
};

export function createAudioSystem(fileConfig = DEFAULT_AUDIO_FILES) {
  let audioCtx = null;
  let masterGain = null;
  let cabinFilter = null;
  let hasRequestedFiles = false;

  // Fallback synthesized nodes
  let engineSubOsc = null;
  let engineLowOsc = null;
  let engineHarmOsc = null;
  let engineFilter = null;
  let engineGain = null;

  let buzzerOsc = null;
  let buzzerGain = null;
  let hissNoiseBuffer = null;

  // Custom audio file buffers & active loop nodes
  const customBuffers = {
    engineLoop: null,
    airHiss: null,
    buzzer: null,
  };
  let customEngineSource = null;
  let customEngineGain = null;
  let customBuzzerSource = null;
  let customBuzzerGain = null;

  function createHissNoiseBuffer(ctx) {
    const durationSec = 0.52;
    const sampleCount = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.pow(1 - i / sampleCount, 1.8);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    return buffer;
  }

  async function decodeFile(url) {
    if (!url || !audioCtx) return null;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
      const arrayBuffer = await response.arrayBuffer();
      return await audioCtx.decodeAudioData(arrayBuffer);
    } catch (err) {
      console.warn('Could not load custom audio file, using fallback:', url, err);
      return null;
    }
  }

  async function loadAudioFiles({ engineLoopUrl, airHissUrl, buzzerUrl } = fileConfig) {
    if (!audioCtx) return;

    if (engineLoopUrl) {
      const buf = await decodeFile(engineLoopUrl);
      if (buf) {
        customBuffers.engineLoop = buf;
        if (customEngineSource) {
          customEngineSource.stop();
          customEngineSource.disconnect();
        }
        customEngineSource = audioCtx.createBufferSource();
        customEngineSource.buffer = buf;
        customEngineSource.loop = true;

        customEngineGain = audioCtx.createGain();
        customEngineGain.gain.setValueAtTime(0, audioCtx.currentTime);

        customEngineSource.connect(customEngineGain);
        customEngineGain.connect(cabinFilter);
        customEngineSource.start();
      }
    }

    if (airHissUrl) {
      const buf = await decodeFile(airHissUrl);
      if (buf) customBuffers.airHiss = buf;
    }

    if (buzzerUrl) {
      const buf = await decodeFile(buzzerUrl);
      if (buf) {
        customBuffers.buzzer = buf;
        if (customBuzzerSource) {
          customBuzzerSource.stop();
          customBuzzerSource.disconnect();
        }
        customBuzzerSource = audioCtx.createBufferSource();
        customBuzzerSource.buffer = buf;
        customBuzzerSource.loop = true;

        customBuzzerGain = audioCtx.createGain();
        customBuzzerGain.gain.setValueAtTime(0, audioCtx.currentTime);

        customBuzzerSource.connect(customBuzzerGain);
        customBuzzerGain.connect(cabinFilter);
        customBuzzerSource.start();
      }
    }
  }

  function unlock() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      audioCtx = new AudioContextClass();

      masterGain = audioCtx.createGain();
      masterGain.gain.setValueAtTime(0.9, audioCtx.currentTime);

      // Exterior sound is open; cab view low-passes external sound through the bus body
      cabinFilter = audioCtx.createBiquadFilter();
      cabinFilter.type = 'lowpass';
      cabinFilter.frequency.setValueAtTime(5200, audioCtx.currentTime);
      cabinFilter.Q.setValueAtTime(0.7, audioCtx.currentTime);

      cabinFilter.connect(masterGain);
      masterGain.connect(audioCtx.destination);

      // Fallback synth engine
      engineSubOsc = audioCtx.createOscillator();
      engineLowOsc = audioCtx.createOscillator();
      engineHarmOsc = audioCtx.createOscillator();
      engineFilter = audioCtx.createBiquadFilter();
      engineGain = audioCtx.createGain();

      engineSubOsc.type = 'sine';
      engineLowOsc.type = 'sawtooth';
      engineHarmOsc.type = 'triangle';

      engineSubOsc.frequency.setValueAtTime(24, audioCtx.currentTime);
      engineLowOsc.frequency.setValueAtTime(34, audioCtx.currentTime);
      engineHarmOsc.frequency.setValueAtTime(68, audioCtx.currentTime);

      engineFilter.type = 'lowpass';
      engineFilter.frequency.setValueAtTime(220, audioCtx.currentTime);
      engineFilter.Q.setValueAtTime(1.3, audioCtx.currentTime);

      engineGain.gain.setValueAtTime(0, audioCtx.currentTime);

      engineSubOsc.connect(engineFilter);
      engineLowOsc.connect(engineFilter);
      engineHarmOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(cabinFilter);

      engineSubOsc.start();
      engineLowOsc.start();
      engineHarmOsc.start();

      // Fallback synth buzzer
      buzzerOsc = audioCtx.createOscillator();
      buzzerGain = audioCtx.createGain();
      buzzerOsc.type = 'sawtooth';
      buzzerOsc.frequency.setValueAtTime(500, audioCtx.currentTime);
      buzzerGain.gain.setValueAtTime(0, audioCtx.currentTime);
      buzzerOsc.connect(buzzerGain);
      buzzerGain.connect(cabinFilter);
      buzzerOsc.start();

      hissNoiseBuffer = createHissNoiseBuffer(audioCtx);

      // Load custom audio files from inside audioSystem.js on first unlock
      if (!hasRequestedFiles) {
        hasRequestedFiles = true;
        loadAudioFiles(fileConfig);
      }
    }

    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function playAirHiss({
    duration = 0.28,
    volume = 0.22,
    startFreq = 2900,
    endFreq = 1350,
    distanceAttenuation = 1,
  } = {}) {
    if (!audioCtx || audioCtx.state !== 'running') return;

    const now = audioCtx.currentTime;
    const scaledVol = Math.max(0.001, volume * distanceAttenuation);

    if (customBuffers.airHiss) {
      const src = audioCtx.createBufferSource();
      src.buffer = customBuffers.airHiss;
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(scaledVol, now);
      src.connect(g);
      g.connect(cabinFilter);
      src.start(now);
      return;
    }

    if (!hissNoiseBuffer) {
      hissNoiseBuffer = createHissNoiseBuffer(audioCtx);
    }

    const noiseSrc = audioCtx.createBufferSource();
    noiseSrc.buffer = hissNoiseBuffer;

    const bandpass = audioCtx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(startFreq, now);
    bandpass.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    bandpass.Q.setValueAtTime(1.15, now);

    const highpass = audioCtx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.setValueAtTime(950, now);

    const hissGain = audioCtx.createGain();
    hissGain.gain.setValueAtTime(0.001, now);
    hissGain.gain.linearRampToValueAtTime(scaledVol, now + 0.015);
    hissGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noiseSrc.connect(bandpass);
    bandpass.connect(highpass);
    highpass.connect(hissGain);
    hissGain.connect(cabinFilter);

    noiseSrc.start(now);
    noiseSrc.stop(now + duration + 0.02);
  }

  function update({
    isEngineOn,
    rpm,
    throttlePressed,
    shouldBuzz,
    nowSec,
    distanceToBus = 10,
    cabView = false,
  }) {
    if (!audioCtx || audioCtx.state !== 'running') return;

    const distAtten = cabView
      ? 0.55
      : THREE.MathUtils.clamp(1 / (1 + Math.max(0, distanceToBus - 4) * 0.055), 0.12, 1.0);
    const targetCutoff = cabView ? 850 : 5200;
    cabinFilter.frequency.setTargetAtTime(targetCutoff, audioCtx.currentTime, 0.08);

    // Custom engine loop vs fallback synth engine
    if (customEngineSource && customEngineGain) {
      engineGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.06);
      if (!isEngineOn) {
        customEngineGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.08);
      } else {
        const rpmRatio = THREE.MathUtils.clamp(rpm / 2800, 0.25, 1.3);
        customEngineSource.playbackRate.setTargetAtTime(0.7 + rpmRatio * 0.7, audioCtx.currentTime, 0.06);
        const baseVol = throttlePressed ? 0.35 : 0.22;
        customEngineGain.gain.setTargetAtTime(baseVol * distAtten, audioCtx.currentTime, 0.06);
      }
    } else if (!isEngineOn) {
      engineGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.08);
    } else {
      const baseFreq = THREE.MathUtils.clamp((rpm / 60) * 1.9, 20, 105);
      engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, audioCtx.currentTime, 0.05);
      engineLowOsc.frequency.setTargetAtTime(baseFreq, audioCtx.currentTime, 0.05);
      engineHarmOsc.frequency.setTargetAtTime(baseFreq * 2, audioCtx.currentTime, 0.05);
      engineFilter.frequency.setTargetAtTime(throttlePressed ? 410 : 200, audioCtx.currentTime, 0.06);
      const extVol = throttlePressed ? 0.14 : 0.08;
      engineGain.gain.setTargetAtTime(extVol * distAtten, audioCtx.currentTime, 0.06);
    }

    // Custom buzzer vs fallback synth buzzer
    if (customBuzzerSource && customBuzzerGain) {
      buzzerGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.04);
      const targetBuzzVol = shouldBuzz ? 0.25 * distAtten : 0;
      customBuzzerGain.gain.setTargetAtTime(targetBuzzVol, audioCtx.currentTime, 0.03);
    } else if (!shouldBuzz) {
      buzzerGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.03);
    } else {
      const pulse = Math.sin(nowSec * 14) > 0 ? 0.055 * distAtten : 0.006 * distAtten;
      buzzerOsc.frequency.setValueAtTime(Math.sin(nowSec * 14) > 0 ? 540 : 440, audioCtx.currentTime);
      buzzerGain.gain.setTargetAtTime(pulse, audioCtx.currentTime, 0.02);
    }
  }

  return { unlock, loadAudioFiles, playAirHiss, update };
}