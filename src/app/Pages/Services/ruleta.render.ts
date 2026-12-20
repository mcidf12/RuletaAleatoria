import { OpcionNavidad } from './ruleta.models';

interface Geometria {
  size: number;
  k: number;
  centro: number;
  radioExterior: number;
  radioInterior: number;
  banda: number;
}

const TAMANO = 720;
const SIMBOLOS = ['❄\uFE0E', '✦', '❅'];

function crearGeometria(size: number): Geometria {
  const k = size / 620; // factor para mantener proporciones
  const centro = size / 2;

  return {
    size,
    k,
    centro,
    radioExterior: centro - 6 * k,
    radioInterior: 70 * k,
    banda: 16 * k,
  };
}

/** Mezcla un color hex con un tono (0 = negro, 255 = blanco). */
function mezclar(hex: string, tono: number, factor: number): string {
  const n = parseInt(hex.slice(1), 16);
  const m = (c: number) => Math.round(c + (tono - c) * factor);

  return `rgb(${m((n >> 16) & 255)}, ${m((n >> 8) & 255)}, ${m(n & 255)})`;
}

/** Indica si el color es claro (para usar texto oscuro encima). */
function esColorClaro(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;

  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
}

/**
 * Dibuja la ruleta en un canvas.
 *
 * La parte que gira (sectores y banda de luces) se renderiza UNA sola vez en un canvas
 * en memoria y en cada frame solo se rota esa imagen. Se vuelve a renderizar cuando cambia
 * la lista de participantes o el tema. Así la animación se mantiene fluida con muchos
 * participantes.
 */
export class RuletaRenderer {

  private readonly g = crearGeometria(TAMANO);

  private cache: HTMLCanvasElement | null = null;
  private cacheItems: readonly OpcionNavidad[] | null = null;
  private cacheOscuro = false;
  private cacheDpr = 0;

  constructor(private readonly canvas: HTMLCanvasElement) { }

  dibujar(items: readonly OpcionNavidad[], angulo: number, oscuro: boolean): void {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    const { size, centro } = this.g;
    const dpr = window.devicePixelRatio || 1;
    const px = Math.round(size * dpr);

    if (this.canvas.width !== px) {
      this.canvas.width = px;
      this.canvas.height = px;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    if (items.length === 0) {
      this.dibujarVacio(ctx, oscuro);
      return;
    }

    if (
      !this.cache ||
      this.cacheItems !== items ||
      this.cacheOscuro !== oscuro ||
      this.cacheDpr !== dpr
    ) {
      this.cache = this.crearCache(items, oscuro, dpr);
      this.cacheItems = items;
      this.cacheOscuro = oscuro;
      this.cacheDpr = dpr;
    }

    ctx.save();
    ctx.translate(centro, centro);
    ctx.rotate(angulo * Math.PI / 180);
    ctx.drawImage(this.cache, -centro, -centro, size, size);
    ctx.restore();

    this.dibujarCapasFijas(ctx, oscuro);
  }

  // --------------------------------------------------
  // CAPA GIRATORIA (se cachea)
  // --------------------------------------------------

  private crearCache(
    items: readonly OpcionNavidad[],
    oscuro: boolean,
    dpr: number
  ): HTMLCanvasElement {
    const { size, centro } = this.g;

    const cache = document.createElement('canvas');
    cache.width = cache.height = Math.round(size * dpr);

    const ctx = cache.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(centro, centro);

    const arco = (Math.PI * 2) / items.length;

    items.forEach((item, i) => this.dibujarSector(ctx, item, i, arco));
    this.dibujarBanda(ctx, items.length, arco, oscuro);

    return cache;
  }

  private dibujarSector(
    ctx: CanvasRenderingContext2D,
    item: OpcionNavidad,
    i: number,
    arco: number
  ): void {
    const { k, radioExterior, radioInterior, banda } = this.g;

    const inicio = i * arco - Math.PI / 2;
    const fin = inicio + arco;

    // Relleno con degradado radial
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radioExterior, inicio, fin);
    ctx.closePath();

    const grad = ctx.createRadialGradient(0, 0, radioInterior, 0, 0, radioExterior);
    grad.addColorStop(0, mezclar(item.color, 0, 0.35));
    grad.addColorStop(0.6, item.color);
    grad.addColorStop(1, mezclar(item.color, 255, 0.14));

    ctx.fillStyle = grad;
    ctx.fill();

    // Separador
    ctx.beginPath();
    ctx.moveTo(Math.cos(inicio) * radioInterior, Math.sin(inicio) * radioInterior);
    ctx.lineTo(Math.cos(inicio) * radioExterior, Math.sin(inicio) * radioExterior);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5 * k;
    ctx.stroke();

    // Símbolo y nombre
    ctx.save();
    ctx.rotate(inicio + arco / 2);
    ctx.textBaseline = 'middle';

    const claro = esColorClaro(item.color);

    ctx.textAlign = 'center';
    ctx.font = `${Math.round(17 * k)}px Arial`;
    ctx.fillStyle = claro ? 'rgba(58,36,0,0.75)' : 'rgba(255,255,255,0.8)';
    ctx.fillText(SIMBOLOS[i % SIMBOLOS.length], radioExterior - banda - 14 * k, 0);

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

    ctx.fillText(this.ajustarTexto(ctx, item.etiqueta.toUpperCase(), maxAncho), xFin, 0);
    ctx.restore();
  }

  private dibujarBanda(
    ctx: CanvasRenderingContext2D,
    total: number,
    arco: number,
    oscuro: boolean
  ): void {
    const { k, radioExterior, banda } = this.g;

    // Anillo exterior
    ctx.beginPath();
    ctx.arc(0, 0, radioExterior, 0, Math.PI * 2);
    ctx.arc(0, 0, radioExterior - banda, 0, Math.PI * 2, true);
    ctx.fillStyle = oscuro ? '#06182b' : '#ffffff';
    ctx.fill();

    // Luces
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

      // Luz pequeña en medio del sector
      const m = a + arco / 2;

      ctx.beginPath();
      ctx.arc(Math.cos(m) * rLuz, Math.sin(m) * rLuz, 1.8 * k, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.shadowBlur = 0;
      ctx.fill();
    }

    ctx.shadowBlur = 0;
  }

  // --------------------------------------------------
  // CAPAS FIJAS (no giran)
  // --------------------------------------------------

  private dibujarCapasFijas(ctx: CanvasRenderingContext2D, oscuro: boolean): void {
    const { k, centro, radioExterior, radioInterior } = this.g;

    // Borde dorado
    ctx.beginPath();
    ctx.arc(centro, centro, radioExterior, 0, Math.PI * 2);
    ctx.strokeStyle = oscuro ? '#FCD34D' : '#D4A017';
    ctx.lineWidth = 3 * k;
    ctx.stroke();

    // Brillo de cristal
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

    // Centro (queda detrás del botón GIRAR)
    ctx.beginPath();
    ctx.arc(centro, centro, radioInterior - 4 * k, 0, Math.PI * 2);
    ctx.fillStyle = oscuro ? '#0b1626' : '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(252,211,77,0.7)';
    ctx.lineWidth = 2 * k;
    ctx.stroke();
  }

  private dibujarVacio(ctx: CanvasRenderingContext2D, oscuro: boolean): void {
    const { k, centro, radioExterior } = this.g;

    ctx.beginPath();
    ctx.arc(centro, centro, radioExterior, 0, Math.PI * 2);
    ctx.fillStyle = oscuro ? '#172337' : '#e2e8f0';
    ctx.fill();

    ctx.fillStyle = '#64748b';
    ctx.font = `bold ${22 * k}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SIN PARTICIPANTES', centro, centro);
  }

  private ajustarTexto(
    ctx: CanvasRenderingContext2D,
    texto: string,
    maxAncho: number
  ): string {
    if (ctx.measureText(texto).width <= maxAncho) return texto;

    let resultado = texto;

    while (resultado.length > 3 && ctx.measureText(resultado + '…').width > maxAncho) {
      resultado = resultado.slice(0, -1);
    }

    return resultado + '…';
  }
}