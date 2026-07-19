export class ProceduralAudio {
	private ctx: AudioContext | null = null;
	private masterGain: GainNode | null = null;
	private volume = 0.7;
	private droneOsc1: OscillatorNode | null = null;
	private droneOsc2: OscillatorNode | null = null;
	private droneGain: GainNode | null = null;

	private getCtx(): AudioContext {
		if (!this.ctx) {
			this.ctx = new AudioContext();
			this.masterGain = this.ctx.createGain();
			this.masterGain.gain.value = this.volume;
			this.masterGain.connect(this.ctx.destination);
		}
		if (this.ctx.state === 'suspended') this.ctx.resume();
		return this.ctx;
	}

	private master(): GainNode {
		this.getCtx();
		return this.masterGain!;
	}

	setVolume(v: number) {
		this.volume = Math.max(0, Math.min(1, v));
		if (this.masterGain) this.masterGain.gain.value = this.volume;
	}

	getVolume(): number {
		return this.volume;
	}

	playToggleOn() {
		const ctx = this.getCtx();
		const t = ctx.currentTime;
		const osc = ctx.createOscillator();
		const g = ctx.createGain();
		osc.type = 'sine';
		osc.frequency.setValueAtTime(440, t);
		osc.frequency.exponentialRampToValueAtTime(880, t + 0.08);
		g.gain.setValueAtTime(0.25, t);
		g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
		osc.connect(g);
		g.connect(this.master());
		osc.start(t);
		osc.stop(t + 0.12);
	}

	playToggleOff() {
		const ctx = this.getCtx();
		const t = ctx.currentTime;
		const osc = ctx.createOscillator();
		const g = ctx.createGain();
		osc.type = 'sine';
		osc.frequency.setValueAtTime(660, t);
		osc.frequency.exponentialRampToValueAtTime(330, t + 0.08);
		g.gain.setValueAtTime(0.25, t);
		g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
		osc.connect(g);
		g.connect(this.master());
		osc.start(t);
		osc.stop(t + 0.12);
	}

	playWin() {
		const ctx = this.getCtx();
		const t = ctx.currentTime;
		const notes = [523.25, 659.25, 783.99, 1046.5];
		for (let i = 0; i < notes.length; i++) {
			const osc = ctx.createOscillator();
			const g = ctx.createGain();
			osc.type = 'sine';
			osc.frequency.value = notes[i];
			const start = t + i * 0.12;
			g.gain.setValueAtTime(0, start);
			g.gain.linearRampToValueAtTime(0.2, start + 0.02);
			g.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
			osc.connect(g);
			g.connect(this.master());
			osc.start(start);
			osc.stop(start + 0.3);
		}
	}

	playClick() {
		const ctx = this.getCtx();
		const t = ctx.currentTime;
		const osc = ctx.createOscillator();
		const g = ctx.createGain();
		osc.type = 'square';
		osc.frequency.value = 1200;
		g.gain.setValueAtTime(0.12, t);
		g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
		osc.connect(g);
		g.connect(this.master());
		osc.start(t);
		osc.stop(t + 0.04);
	}

	playError() {
		const ctx = this.getCtx();
		const t = ctx.currentTime;
		const osc = ctx.createOscillator();
		const g = ctx.createGain();
		osc.type = 'sawtooth';
		osc.frequency.setValueAtTime(200, t);
		osc.frequency.exponentialRampToValueAtTime(100, t + 0.2);
		g.gain.setValueAtTime(0.15, t);
		g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
		osc.connect(g);
		g.connect(this.master());
		osc.start(t);
		osc.stop(t + 0.25);
	}

	startAmbient() {
		if (this.droneOsc1) return;
		const ctx = this.getCtx();
		this.droneGain = ctx.createGain();
		this.droneGain.gain.value = 0.035;
		this.droneGain.connect(this.master());
		this.droneOsc1 = ctx.createOscillator();
		this.droneOsc1.type = 'sine';
		this.droneOsc1.frequency.value = 55;
		this.droneOsc1.connect(this.droneGain);
		this.droneOsc1.start();
		this.droneOsc2 = ctx.createOscillator();
		this.droneOsc2.type = 'sine';
		this.droneOsc2.frequency.value = 82.5;
		const g2 = ctx.createGain();
		g2.gain.value = 0.5;
		this.droneOsc2.connect(g2);
		g2.connect(this.droneGain);
		this.droneOsc2.start();
	}

	stopAmbient() {
		try { this.droneOsc1?.stop(); } catch (_) { /* */ }
		try { this.droneOsc2?.stop(); } catch (_) { /* */ }
		this.droneOsc1 = null;
		this.droneOsc2 = null;
		this.droneGain = null;
	}
}
