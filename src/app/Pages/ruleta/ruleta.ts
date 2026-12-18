import {
  Component,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
  signal,
  computed,
  effect,
  inject,
} from '@angular/core';
import { PixelSnow } from '../pixel-snow/pixel-snow';
// Ajusta la ruta según dónde guardes el servicio
import { NavidadAudioService } from '../Services/navidad-audio.service';
export interface OpcionNavidad {
  etiqueta: string;
  color: string;
}

export interface ImagenLateral {
  url: string;
  alt: string;
}

type Tema = 'oscuro' | 'claro';

@Component({
  selector: 'app-ruleta',
  standalone: true,
  imports: [PixelSnow],
  templateUrl: './ruleta.html',
  styleUrl: './ruleta.css',
})
export class Ruleta implements AfterViewInit, OnDestroy {

  private readonly audio = inject(NavidadAudioService);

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

  // Imágenes laterales (arriba del árbol y del muñeco).
  // Deja url vacía para ver el recuadro de ejemplo, o pon null para ocultar el espacio.
  imagenIzquierda = signal<ImagenLateral | null>({
    url: 'assets/img/lateral-izquierda.webp',
    alt: 'Imagen izquierda',
  });

  imagenDerecha = signal<ImagenLateral | null>({
    url: 'assets/img/lateral-derecha.webp',
    alt: 'Imagen derecha',
  });

  // Tema claro / oscuro (se recuerda en localStorage)
  tema = signal<Tema>(this.temaGuardado());
  esOscuro = computed(() => this.tema() === 'oscuro');

  // Decoración (guirnalda de luces y confeti del modal)
  readonly luces = Array.from({ length: 28 }, (_, i) => i);
  readonly confeti = Array.from({ length: 36 }, (_, i) => i);

  // Configuración visual
  private readonly TAMANO = 720;

  // Rojo, verde, azul emenet y dorado
  private readonly PALETA = ['#C8102E', '#0F7B4F', '#0B4E94', '#E0A526'];

  // Símbolos que acompañan a cada nombre
  private readonly SIMBOLOS = ['❄\uFE0E', '✦', '❅'];

  private anguloActual = 0;
  private indiceGanador = -1;

  private animacionId: number | null = null;
  private ultimoIndiceTick = -1;
  private ultimoTickMs = 0;

  constructor() {
    // Sincroniza el botón de sonido con el servicio de audio
    effect(() => {
      this.audio.activo = this.sonidoActivo();
    });

    // Redibuja la rueda al cambiar de tema
    effect(() => {
      this.tema();
      if (this.canvasRef) this.dibujarRuleta();
    });

    this.aplicarListaDesdeTexto(this.textoNombres());
  }

  // --------------------------------------------------
  // TEMA
  // --------------------------------------------------

  alternarTema(): void {
    const nuevo: Tema = this.esOscuro() ? 'claro' : 'oscuro';
    this.tema.set(nuevo);

    try {
      localStorage.setItem('ruleta-tema', nuevo);
    } catch { /* sin almacenamiento disponible */ }
  }

  private temaGuardado(): Tema {
    try {
      return localStorage.getItem('ruleta-tema') === 'claro' ? 'claro' : 'oscuro';
    } catch {
      return 'oscuro';
    }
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
      .map((nombre, i, arr) => {
        let color = this.PALETA[i % this.PALETA.length];

        // Evita que el último y el primer sector tengan el mismo color
        if (i === arr.length - 1 && arr.length > 1 && i % this.PALETA.length === 0) {
          color = this.PALETA[1];
        }

        return { etiqueta: nombre, color };
      });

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

    const oscuro = this.esOscuro();
    const items = this.opciones();
    const total = items.length;
    const size = this.TAMANO;
    const k = size / 620; // factor de escala para mantener proporciones

    const dpr = window.devicePixelRatio || 1;

    // Solo redimensiona si cambió (evita trabajo extra en cada frame)
    if (canvas.width !== Math.round(size * dpr)) {
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const centro = size / 2;
    const radioExterior = centro - 6 * k;
    const radioInterior = 70 * k;
    const banda = 16 * k;

    if (total === 0) {
      ctx.beginPath();
      ctx.arc(centro, centro, radioExterior, 0, Math.PI * 2);
      ctx.fillStyle = oscuro ? '#172337' : '#e2e8f0';
      ctx.fill();

      ctx.fillStyle = '#64748b';
      ctx.font = `bold ${22 * k}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SIN PARTICIPANTES', centro, centro);

      return;
    }

    const arco = (Math.PI * 2) / total;

    ctx.save();

    ctx.translate(centro, centro);
    ctx.rotate(this.anguloActual * Math.PI / 180);

    // ---- Sectores ----
    items.forEach((item, i) => {

      const inicio = i * arco - Math.PI / 2;
      const fin = inicio + arco;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radioExterior, inicio, fin);
      ctx.closePath();

      const grad = ctx.createRadialGradient(0, 0, radioInterior, 0, 0, radioExterior);
      grad.addColorStop(0, this.mezclar(item.color, 0, 0.35));
      grad.addColorStop(0.6, item.color);
      grad.addColorStop(1, this.mezclar(item.color, 255, 0.14));

      ctx.fillStyle = grad;
      ctx.fill();

      // Separador
      ctx.beginPath();
      ctx.moveTo(Math.cos(inicio) * radioInterior, Math.sin(inicio) * radioInterior);
      ctx.lineTo(Math.cos(inicio) * radioExterior, Math.sin(inicio) * radioExterior);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5 * k;
      ctx.stroke();

      // Contenido del sector
      ctx.save();
      ctx.rotate(inicio + arco / 2);
      ctx.textBaseline = 'middle';

      const claro = this.esColorClaro(item.color);

      // Símbolo navideño
      ctx.textAlign = 'center';
      ctx.font = `${Math.round(17 * k)}px Arial`;
      ctx.fillStyle = claro ? 'rgba(58,36,0,0.75)' : 'rgba(255,255,255,0.8)';
      ctx.fillText(
        this.SIMBOLOS[i % this.SIMBOLOS.length],
        radioExterior - banda - 14 * k,
        0
      );

      // Nombre
      const fontSize = Math.max(
        10 * k,
        Math.min(24 * k, Math.floor(arco * radioExterior * 0.4))
      );

      ctx.textAlign = 'right';
      ctx.font = `bold ${fontSize}px Arial`;
      ctx.fillStyle = claro ? '#3a2400' : '#ffffff';

      if (!claro) {
        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = 3 * k;
      }

      const xFin = radioExterior - banda - 34 * k;
      const maxAncho = xFin - (radioInterior + 14 * k);

      ctx.fillText(
        this.ajustarTexto(ctx, item.etiqueta.toUpperCase(), maxAncho),
        xFin,
        0
      );

      ctx.restore();
    });

    // ---- Banda exterior con "luces" ----
    ctx.beginPath();
    ctx.arc(0, 0, radioExterior, 0, Math.PI * 2);
    ctx.arc(0, 0, radioExterior - banda, 0, Math.PI * 2, true);
    ctx.fillStyle = oscuro ? '#06182b' : '#ffffff';
    ctx.fill();

    const rLuz = radioExterior - banda / 2;

    for (let i = 0; i < total; i++) {
      const a = i * arco - Math.PI / 2;
      const color = i % 2 === 0 ? '#FDE68A' : '#FCA5A5';

      ctx.beginPath();
      ctx.arc(Math.cos(a) * rLuz, Math.sin(a) * rLuz, 3.4 * k, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8 * k;
      ctx.fill();

      // Luz pequeña en medio de cada sector
      const m = a + arco / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(m) * rLuz, Math.sin(m) * rLuz, 1.8 * k, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.shadowBlur = 0;
      ctx.fill();
    }

    ctx.shadowBlur = 0;
    ctx.restore();

    // ---- Borde dorado ----
    ctx.beginPath();
    ctx.arc(centro, centro, radioExterior, 0, Math.PI * 2);
    ctx.strokeStyle = oscuro ? '#FCD34D' : '#D4A017';
    ctx.lineWidth = 3 * k;
    ctx.stroke();

    // ---- Brillo de cristal (fijo, no gira) ----
    const brillo = ctx.createRadialGradient(
      centro * 0.72, centro * 0.6, 0,
      centro * 0.72, centro * 0.6, radioExterior * 0.95
    );
    brillo.addColorStop(0, 'rgba(255,255,255,0.22)');
    brillo.addColorStop(1, 'rgba(255,255,255,0)');

    ctx.beginPath();
    ctx.arc(centro, centro, radioExterior, 0, Math.PI * 2);
    ctx.fillStyle = brillo;
    ctx.fill();

    // ---- Centro (queda detrás del botón GIRAR) ----
    ctx.beginPath();
    ctx.arc(centro, centro, radioInterior - 4 * k, 0, Math.PI * 2);
    ctx.fillStyle = oscuro ? '#0b1626' : '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(252,211,77,0.7)';
    ctx.lineWidth = 2 * k;
    ctx.stroke();
  }

  /** Mezcla un color hex con un tono (0 = negro, 255 = blanco). */
  private mezclar(hex: string, tono: number, factor: number): string {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;

    const m = (c: number) => Math.round(c + (tono - c) * factor);

    return `rgb(${m(r)}, ${m(g)}, ${m(b)})`;
  }

  /** Indica si el color es claro (para usar texto oscuro encima). */
  private esColorClaro(hex: string): boolean {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;

    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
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

    // Se llama dentro del click, así el navegador permite el audio
    this.audio.inicioGiro();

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

      // Detectar cambio de sector bajo el puntero
      const anguloNormalizado =
        ((360 - (this.anguloActual % 360)) + 360) % 360;

      const indiceActual =
        Math.floor(anguloNormalizado / pasoGrados);

      if (indiceActual !== this.ultimoIndiceTick) {
        this.ultimoIndiceTick = indiceActual;

        // Limita a un tick cada 45 ms para que no suene a ruido al inicio
        if (ahora - this.ultimoTickMs > 45) {
          this.ultimoTickMs = ahora;
          this.audio.tick();
        }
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

        this.audio.ganador();
      }
    };

    this.animacionId = requestAnimationFrame(animar);
  }
}