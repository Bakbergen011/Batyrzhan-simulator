import { ElectricalState, MechanicalState } from '../core/Types';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private masterGain: GainNode | null = null;
  private motorOsc: OscillatorNode | null = null;
  private motorGain: GainNode | null = null;
  private txOsc: OscillatorNode | null = null;
  private txGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private lastCrankSector = -1;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.38 : 0.0, this.ctx.currentTime, 0.08);
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  resumeOnGesture(): void {
    if (!this.ctx) {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.enabled ? 0.38 : 0.0;
        this.masterGain.connect(this.ctx.destination);
        this.setupContinuousBeds();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private setupContinuousBeds(): void {
    if (!this.ctx || !this.masterGain) return;

    // 1. Motor electromagnetic hum (pitch & volume follow RPM)
    this.motorOsc = this.ctx.createOscillator();
    this.motorOsc.type = 'sawtooth';
    this.motorOsc.frequency.value = 50;
    const motorFilter = this.ctx.createBiquadFilter();
    motorFilter.type = 'lowpass';
    motorFilter.frequency.value = 260;
    this.motorGain = this.ctx.createGain();
    this.motorGain.gain.value = 0;
    this.motorOsc.connect(motorFilter);
    motorFilter.connect(this.motorGain);
    this.motorGain.connect(this.masterGain);
    this.motorOsc.start();

    // 2. 50Hz Transformer substation hum
    this.txOsc = this.ctx.createOscillator();
    this.txOsc.type = 'triangle';
    this.txOsc.frequency.value = 100;
    this.txGain = this.ctx.createGain();
    this.txGain.gain.value = 0.02;
    this.txOsc.connect(this.txGain);
    this.txGain.connect(this.masterGain);
    this.txOsc.start();

    // 3. Subtle steppe wind noise bed
    const bufSize = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.25;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.4;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.04;
    noise.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    noise.start();
  }

  update(elec: Readonly<ElectricalState>, mech: Readonly<MechanicalState>): void {
    if (!this.ctx || !this.motorOsc || !this.motorGain || !this.txGain || !this.enabled) return;

    const now = this.ctx.currentTime;
    const speedRatio = Math.min(1.2, elec.motorSpeedRpm / 1480);
    const targetFreq = 42 + speedRatio * 96;
    const targetVol = elec.motorSpeedRpm > 5 ? 0.05 + speedRatio * 0.14 : 0.0;

    this.motorOsc.frequency.setTargetAtTime(targetFreq, now, 0.1);
    this.motorGain.gain.setTargetAtTime(targetVol, now, 0.1);
    this.txGain.gain.setTargetAtTime(elec.transformerSupplyAvailable ? 0.025 : 0.0, now, 0.15);

    // Subtle mechanical stroke thump at bottom/top dead center of crank
    if (mech.isMoving) {
      const sector = Math.floor((mech.crankAngleRad / Math.PI) % 2);
      if (sector !== this.lastCrankSector) {
        this.lastCrankSector = sector;
        this.playTone(68, 0.09, 'sine', 0.08);
      }
    }
  }

  playTone(freq: number, durationSec: number, type: OscillatorType = 'sine', gainVal = 0.15): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + durationSec);
  }

  playContactorClack(): void {
    this.playTone(135, 0.06, 'square', 0.22);
  }

  playBeep(): void {
    this.playTone(1680, 0.07, 'sine', 0.1);
  }

  playWarning(): void {
    this.playTone(420, 0.14, 'sawtooth', 0.16);
    setTimeout(() => this.playTone(310, 0.18, 'sawtooth', 0.16), 140);
  }
}
