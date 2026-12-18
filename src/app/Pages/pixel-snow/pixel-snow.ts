
import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  OnDestroy,
  ViewChild,
  NgZone,
} from '@angular/core';

interface Copo {
  x: number;
  y: number;
  size: number;
  speed: number;
  wind: number;
  sway: number;
  phase: number;
  opacity: number;
  sparkle: number;
}


@Component({
  selector: 'app-pixel-snow',
  imports: [],
  templateUrl: './pixel-snow.html',
  styleUrl: './pixel-snow.css',
})
export class PixelSnow implements AfterViewInit, OnDestroy {

  @ViewChild('snowCanvas', { static: true })
  canvasRef!: ElementRef<HTMLCanvasElement>;

  @Input() color = '#ffffff';
  @Input() density = 100;
  @Input() speed = 1;
  @Input() wind = 0.5;
  @Input() pixelSize = 3;
  @Input() glow = true;
  @Input() mouseInteraction = true;
  @Input() paused = false;

  private ctx!: CanvasRenderingContext2D;

  private copos: Copo[] = [];

  private animationId = 0;
  private resizeObserver?: ResizeObserver;

  private width = 0;
  private height = 0;

  private mouse = {
    x: -1000,
    y: -1000,
    active: false,
  };

  private ultimoTiempo = 0;

  constructor(private zone: NgZone) {}

  ngAfterViewInit(): void {
    const canvas = this.canvasRef.nativeElement;
    const ctx = canvas.getContext('2d');

    if (!ctx) return;

    this.ctx = ctx;

    this.resizeObserver = new ResizeObserver(() => {
      this.redimensionar();
    });

    this.resizeObserver.observe(canvas.parentElement!);

    window.addEventListener('pointermove', this.moverMouse, {
      passive: true,
    });

    window.addEventListener('pointerleave', this.salirMouse);

    this.redimensionar();

    this.zone.runOutsideAngular(() => {
      this.animar(0);
    });
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.animationId);

    this.resizeObserver?.disconnect();

    window.removeEventListener('pointermove', this.moverMouse);
    window.removeEventListener('pointerleave', this.salirMouse);
  }

  private redimensionar(): void {
    const canvas = this.canvasRef.nativeElement;
    const parent = canvas.parentElement;

    if (!parent) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.width = parent.clientWidth;
    this.height = parent.clientHeight;

    canvas.width = this.width * dpr;
    canvas.height = this.height * dpr;

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.generarCopos();
  }

  private generarCopos(): void {
    this.copos = Array.from({ length: this.density }, () => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height,

      size: Math.floor(Math.random() * 3) + 2,

      speed: 15 + Math.random() * 35,

      wind: (Math.random() - 0.5) * 12,

      sway: 5 + Math.random() * 12,

      phase: Math.random() * Math.PI * 2,

      opacity: 0.25 + Math.random() * 0.65,

      sparkle: Math.random() * Math.PI * 2,
    }));
  }

  private moverMouse = (event: PointerEvent): void => {
    if (!this.mouseInteraction) return;

    const rect = this.canvasRef.nativeElement.getBoundingClientRect();

    this.mouse.x = event.clientX - rect.left;
    this.mouse.y = event.clientY - rect.top;

    this.mouse.active =
      this.mouse.x >= 0 &&
      this.mouse.y >= 0 &&
      this.mouse.x <= rect.width &&
      this.mouse.y <= rect.height;
  };

  private salirMouse = (): void => {
    this.mouse.active = false;
  };

  private animar = (tiempo: number): void => {

    const dt = this.ultimoTiempo
      ? Math.min((tiempo - this.ultimoTiempo) / 1000, 0.05)
      : 0.016;

    this.ultimoTiempo = tiempo;

    this.ctx.clearRect(0, 0, this.width, this.height);

    if (!this.paused) {
      this.copos.forEach((copo) => {

        const oscilacion =
          Math.sin(tiempo * 0.001 + copo.phase) * copo.sway;

        copo.x += (copo.wind + this.wind * 10 + oscilacion) * dt;
        copo.y += copo.speed * this.speed * dt;

        // Interacción con el cursor
        if (this.mouse.active) {

          const dx = copo.x - this.mouse.x;
          const dy = copo.y - this.mouse.y;

          const distancia = Math.hypot(dx, dy);

          if (distancia < 110 && distancia > 0) {

            const fuerza = (1 - distancia / 110) * 2;

            copo.x += (dx / distancia) * fuerza;
            copo.y += (dy / distancia) * fuerza;
          }
        }

        // Reiniciar copos
        if (copo.y > this.height + 20) {
          copo.y = -20;
          copo.x = Math.random() * this.width;
        }

        if (copo.x > this.width + 20) {
          copo.x = -20;
        }

        if (copo.x < -20) {
          copo.x = this.width + 20;
        }

        this.dibujarCopo(copo, tiempo);
      });
    }

    this.animationId = requestAnimationFrame(this.animar);
  };

  private dibujarCopo(copo: Copo, tiempo: number): void {

    const ctx = this.ctx;

    const size = copo.size * this.pixelSize / 3;

    const brillo = 0.75 +
      Math.sin(tiempo * 0.002 + copo.sparkle) * 0.25;

    ctx.save();

    ctx.globalAlpha = copo.opacity * brillo;
    ctx.fillStyle = this.color;

    if (this.glow) {
      ctx.shadowColor = this.color;
      ctx.shadowBlur = size * 2;
    }

    const x = Math.round(copo.x);
    const y = Math.round(copo.y);

    // Copo pixelado de 5x5
    const patron = [
      [0, 0, 1, 0, 0],
      [0, 1, 1, 1, 0],
      [1, 1, 1, 1, 1],
      [0, 1, 1, 1, 0],
      [0, 0, 1, 0, 0],
    ];

    for (let fila = 0; fila < patron.length; fila++) {
      for (let columna = 0; columna < patron[fila].length; columna++) {

        if (patron[fila][columna]) {
          ctx.fillRect(
            x + columna * size - size * 2,
            y + fila * size - size * 2,
            size,
            size
          );
        }
      }
    }

    ctx.restore();
  }
}