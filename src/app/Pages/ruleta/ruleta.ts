
import { Component, ElementRef, ViewChild, AfterViewInit, OnDestroy, signal, } from '@angular/core';
import { PixelSnow } from '../pixel-snow/pixel-snow';

export interface OpcionNavidad {
  etiqueta: string;
  color: string;
}

export interface BannerPublicidad {
  imagenUrl: string;
  titulo: string;
  enlace?: string;
}

@Component({
  selector: 'app-ruleta',
  standalone: true,
  imports: [PixelSnow],
  templateUrl: './ruleta.html',
  styleUrl: './ruleta.css',
})
export class Ruleta implements AfterViewInit, OnDestroy {

  @ViewChild('wheelCanvas', { static: true })
  canvasRef!: ElementRef<HTMLCanvasElement>;

  // Participantes
  opciones = signal<OpcionNavidad[]>([]);

  textoNombres = signal<string>(`marcos
max
cesar
ruen
rigo
diego
lui
emmaneuel
juan
alfredo
lalo
edna
ivonne
marlem`);

  mostrarEditor = signal(false);

  // Estado de la ruleta
  girando = signal(false);
  ganador = signal<OpcionNavidad | null>(null);
  sonidoActivo = signal(true);

  // Publicidad
  publicidadIzquierda = signal<BannerPublicidad>({
    imagenUrl: '',
    titulo: 'Patrocinador',
  });

  publicidadDerecha = signal<BannerPublicidad>({
    imagenUrl: '',
    titulo: 'Oferta destacada',
  });

  // Configuración visual
  private readonly TAMANO = 620;

  private readonly PALETA = [
    '#1769AA',
    '#123B70',
    '#087E9B',
    '#263C85',
    '#155E75',
    '#334A9B',
    '#0E7490',
    '#1E40AF',
  ];

  private anguloActual = 0;
  private indiceGanador = -1;

  private animacionId: number | null = null;
  private ultimoIndiceTick = -1;

  private audioCtx: AudioContext | null = null;

  constructor() {
    this.aplicarListaDesdeTexto(this.textoNombres());
  }

  // --------------------------------------------------
  // CICLO DE VIDA
  // --------------------------------------------------

  ngAfterViewInit(): void {
    this.dibujarRuleta();
  }

  ngOnDestroy(): void {
    if (this.animacionId !== null) {
      cancelAnimationFrame(this.animacionId);
    }

    this.audioCtx?.close();
  }

  // --------------------------------------------------
  // PARTICIPANTES
  // --------------------------------------------------

  aplicarListaDesdeTexto(raw: string): void {
    if (this.girando()) return;

    this.textoNombres.set(raw);

    const nombres = raw
      .split(/[\n,]+/)
      .map(nombre => nombre.trim())
      .filter(nombre => nombre.length > 0);

    this.cargarNombres(nombres);
  }

  cargarNombres(nombres: string[]): void {
    if (this.girando()) return;

    const lista = nombres
      .map(nombre => nombre.trim())
      .filter(nombre => nombre.length > 0)
      .map((nombre, i) => ({
        etiqueta: nombre,
        color: this.PALETA[i % this.PALETA.length],
      }));

    this.opciones.set(lista);

    this.anguloActual = 0;
    this.indiceGanador = -1;

    this.ganador.set(null);

    if (this.canvasRef) {
      this.dibujarRuleta();
    }
  }

  quitarGanadorActual(): void {
    if (this.girando() || this.indiceGanador < 0) return;

    const restantes = [...this.opciones()];

    restantes.splice(this.indiceGanador, 1);

    this.textoNombres.set(
      restantes.map(opcion => opcion.etiqueta).join('\n')
    );

    this.cargarNombres(
      restantes.map(opcion => opcion.etiqueta)
    );
  }

  // --------------------------------------------------
  // DIBUJAR RULETA
  // --------------------------------------------------

  private dibujarRuleta(): void {
    const canvas = this.canvasRef.nativeElement;
    const ctx = canvas.getContext('2d');

    if (!ctx) return;

    const items = this.opciones();
    const total = items.length;
    const size = this.TAMANO;

    const dpr = window.devicePixelRatio || 1;

    canvas.width = size * dpr;
    canvas.height = size * dpr;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, size, size);

    const centro = size / 2;
    const radioExterior = centro - 12;
    const radioInterior = 65;

    if (total === 0) {
      ctx.beginPath();
      ctx.arc(centro, centro, radioExterior, 0, Math.PI * 2);
      ctx.fillStyle = '#172337';
      ctx.fill();

      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SIN PARTICIPANTES', centro, centro);

      return;
    }

    const arco = (Math.PI * 2) / total;

    ctx.save();

    ctx.translate(centro, centro);
    ctx.rotate(this.anguloActual * Math.PI / 180);

    // Dibujar segmentos
    items.forEach((item, i) => {

      const inicio = i * arco - Math.PI / 2;
      const fin = inicio + arco;

      // Segmento
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radioExterior, inicio, fin);
      ctx.closePath();

      ctx.fillStyle = item.color;
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Separadores
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(
        Math.cos(inicio) * radioExterior,
        Math.sin(inicio) * radioExterior
      );

      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Nombre
      ctx.save();

      ctx.rotate(inicio + arco / 2);

      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      const fontSize = Math.max(
        7,
        Math.min(13, Math.floor((arco * radioExterior) * 0.42))
      );

      ctx.font = `bold ${fontSize}px Arial`;

      ctx.fillStyle = '#ffffff';

      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 3;

      const maxAncho = radioExterior - radioInterior - 15;

      const nombre = this.ajustarTexto(
        ctx,
        item.etiqueta,
        maxAncho
      );

      ctx.fillText(nombre, radioExterior - 15, 0);

      ctx.restore();
    });

    ctx.restore();

    // Borde exterior
    ctx.beginPath();
    ctx.arc(centro, centro, radioExterior, 0, Math.PI * 2);

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Centro decorativo
    ctx.beginPath();
    ctx.arc(centro, centro, radioInterior - 5, 0, Math.PI * 2);

    ctx.fillStyle = '#101827';
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  private ajustarTexto(
    ctx: CanvasRenderingContext2D,
    texto: string,
    maxAncho: number
  ): string {

    if (ctx.measureText(texto).width <= maxAncho) {
      return texto;
    }

    let resultado = texto;

    while (
      resultado.length > 3 &&
      ctx.measureText(resultado + '…').width > maxAncho
    ) {
      resultado = resultado.slice(0, -1);
    }

    return resultado + '…';
  }

  // --------------------------------------------------
  // GIRAR RULETA
  // --------------------------------------------------

  girar(): void {

    if (this.girando()) return;

    const items = this.opciones();
    const total = items.length;

    if (total < 2) return;

    this.iniciarAudio();

    const pasoGrados = 360 / total;

    const indice = Math.floor(Math.random() * total);

    const centroSegmento = indice * pasoGrados + pasoGrados / 2;

    const vueltasExtra = 360 * 8;

    const anguloBase =
      ((this.anguloActual % 360) + 360) % 360;

    const delta =
      (360 - centroSegmento - anguloBase + 360) % 360;

    const inicio = this.anguloActual;

    const destino = inicio + vueltasExtra + delta;

    const duracion = 6500;

    const tiempoInicio = performance.now();

    this.ganador.set(null);
    this.indiceGanador = -1;

    this.girando.set(true);

    this.ultimoIndiceTick = -1;

    const animar = (ahora: number): void => {

      const progreso = Math.min(
        (ahora - tiempoInicio) / duracion,
        1
      );

      // Desaceleración progresiva
      const ease = 1 - Math.pow(1 - progreso, 4);

      this.anguloActual =
        inicio + (destino - inicio) * ease;

      // Detectar movimiento de segmentos
      const anguloNormalizado =
        ((360 - (this.anguloActual % 360)) + 360) % 360;

      const indiceActual =
        Math.floor(anguloNormalizado / pasoGrados);

      if (indiceActual !== this.ultimoIndiceTick) {
        this.ultimoIndiceTick = indiceActual;
        this.tocarTick();
      }

      this.dibujarRuleta();

      if (progreso < 1) {

        this.animacionId = requestAnimationFrame(animar);

      } else {

        this.animacionId = null;

        this.anguloActual = destino;

        this.girando.set(false);

        this.indiceGanador = indice;

        this.ganador.set(items[indice]);

        this.tocarResultado();
      }
    };

    this.animacionId = requestAnimationFrame(animar);
  }

  // --------------------------------------------------
  // SONIDOS
  // --------------------------------------------------

  private iniciarAudio(): void {

    if (!this.sonidoActivo()) return;

    if (!this.audioCtx) {
      this.audioCtx = new AudioContext();
    }

    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
  }

  private reproducirTono(
    frecuencia: number,
    duracion: number,
    volumen: number
  ): void {

    if (!this.sonidoActivo() || !this.audioCtx) return;

    const ahora = this.audioCtx.currentTime;

    const oscilador = this.audioCtx.createOscillator();
    const ganancia = this.audioCtx.createGain();

    oscilador.type = 'sine';

    oscilador.frequency.setValueAtTime(
      frecuencia,
      ahora
    );

    ganancia.gain.setValueAtTime(volumen, ahora);

    ganancia.gain.exponentialRampToValueAtTime(
      0.001,
      ahora + duracion
    );

    oscilador.connect(ganancia);
    ganancia.connect(this.audioCtx.destination);

    oscilador.start(ahora);
    oscilador.stop(ahora + duracion);
  }

  private tocarTick(): void {
    this.reproducirTono(1100, 0.045, 0.025);
  }

  private tocarResultado(): void {

    this.reproducirTono(660, 0.25, 0.12);

    setTimeout(() => {
      this.reproducirTono(880, 0.35, 0.12);
    }, 150);
  }

}
