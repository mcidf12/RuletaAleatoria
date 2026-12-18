import { Injectable } from '@angular/core';

/**
 * Sonidos navideños sintetizados con Web Audio (sin archivos de audio).
 * Se crea el AudioContext en el primer uso (tras un click), así el navegador no lo bloquea.
 */
@Injectable({ providedIn: 'root' })
export class NavidadAudioService {
    activo = true;

    private ctx?: AudioContext;
    private master?: GainNode;

    private get c(): AudioContext {
        if (!this.ctx) {
            this.ctx = new AudioContext();
            this.master = this.ctx.createGain();
            this.master.gain.value = 0.5;
            this.master.connect(this.ctx.destination);
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return this.ctx;
    }

    /** Campanita: dos parciales inarmónicos con decaimiento exponencial. */
    private campana(freq: number, t0: number, dur = 0.7, vol = 0.22) {
        const c = this.c;
        [1, 2.76].forEach((mult, i) => {
            const osc = c.createOscillator();
            const g = c.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq * mult;
            const v = i === 0 ? vol : vol * 0.35;
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(v, t0 + 0.005);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            osc.connect(g).connect(this.master!);
            osc.start(t0);
            osc.stop(t0 + dur + 0.05);
        });
    }

    /** Cascabeles de trineo: ráfaga de ruido filtrado. */
    private cascabeles(t0: number, dur = 0.25, vol = 0.12) {
        const c = this.c;
        const buffer = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

        const src = c.createBufferSource();
        src.buffer = buffer;
        const hp = c.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = 6500;
        hp.Q.value = 1.2;
        const g = c.createGain();
        g.gain.setValueAtTime(vol, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(hp).connect(g).connect(this.master!);
        src.start(t0);
    }

    /** Un "tic" por cada sector que pasa bajo el puntero. */
    tick() {
        if (!this.activo) return;
        const t = this.c.currentTime;
        this.campana(1900, t, 0.12, 0.09);
    }

    /** Destello ascendente al iniciar el giro. */
    inicioGiro() {
        if (!this.activo) return;
        const t = this.c.currentTime;
        [1046.5, 1318.5, 1568, 2093].forEach((f, i) => this.campana(f, t + i * 0.07, 0.5, 0.16));
        this.cascabeles(t, 0.5, 0.14);
    }

    /** Jingle Bells (estribillo, dominio público) + cascabeles al salir el ganador. */
    ganador() {
        if (!this.activo) return;
        const t0 = this.c.currentTime + 0.05;
        const E = 659.25, G = 783.99, C = 523.25, D = 587.33, F = 698.46;
        const u = 0.2; // duración de una corchea

        const melodia: [number, number][] = [
            [E, 1], [E, 1], [E, 2],
            [E, 1], [E, 1], [E, 2],
            [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4],
            [F, 1], [F, 1], [F, 1.5], [F, 0.5],
            [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5],
            [E, 1], [D, 1], [D, 1], [E, 1], [D, 2], [G, 2],
        ];

        let t = t0;
        melodia.forEach(([f, d]) => {
            this.campana(f * 2, t, Math.max(0.5, d * u * 2), 0.2);
            if (d >= 1) this.cascabeles(t, 0.12, 0.06);
            t += d * u;
        });
    }
}