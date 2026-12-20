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
import { NgTemplateOutlet } from '@angular/common';

import { PixelSnow } from '../pixel-snow/pixel-snow';
import { NavidadAudioService } from '../Services/navidad-audio.service';
import { RuletaStorageService } from '../Services/ruleta-storage.service';

import { PARTICIPANTES_INICIALES } from '../Services/ruleta.datos';
import { EstadoRuleta, OpcionNavidad, Tema, crearOpciones, extraerNombres } from '../Services/ruleta.models';
import { RuletaRenderer } from '../Services/ruleta.render';

@Component({
  selector: 'app-ruleta',
  standalone: true,
  imports: [PixelSnow, NgTemplateOutlet],
  templateUrl: './ruleta.html',
  styleUrl: './ruleta.css',
})
export class Ruleta implements AfterViewInit, OnDestroy {

  // --------------------------------------------------
  // DEPENDENCIAS
  // --------------------------------------------------

  private readonly audio = inject(NavidadAudioService);
  private readonly storage = inject(RuletaStorageService);

  @ViewChild('wheelCanvas', { static: true })
  private canvasRef!: ElementRef<HTMLCanvasElement>;

  private renderer?: RuletaRenderer;

  // --------------------------------------------------
  // CONFIGURACIÓN
  // --------------------------------------------------

  private readonly DURACION_MS = 6500;
  private readonly VUELTAS_EXTRA = 8;
  private readonly TICK_MIN_MS = 45;

  // --------------------------------------------------
  // ESTADO DEL SORTEO
  // --------------------------------------------------

  opciones = signal<OpcionNavidad[]>([]);
  textoParticipantes = signal('');
  totalParticipantes = signal(0);
  numerosAsignados = signal<number[]>([]);
  ganador = signal<OpcionNavidad | null>(null);

  // --------------------------------------------------
  // ESTADO DE LA INTERFAZ
  // --------------------------------------------------

  mostrarEditor = signal(false);
  mostrarModalReinicio = signal(false);
  girando = signal(false);
  sonidoActivo = signal(true);

  tema = signal<Tema>(this.storage.cargarTema());
  esOscuro = computed(() => this.tema() === 'oscuro');

  // --------------------------------------------------
  // VALORES DERIVADOS
  // --------------------------------------------------

  /** Logo según el tema (el "B" es la versión para fondo oscuro). */
  logoUrl = computed(() =>
    this.esOscuro() ? 'assets/img/emenetLogoB.webp' : 'assets/img/emenetLogo.webp'
  );

  /** Reduce el tamaño del nombre del ganador cuando es muy largo. */
  claseNombre = computed(() => {
    const largo = this.ganador()?.etiqueta.length ?? 0;

    if (largo > 36) return 'name-long';
    if (largo > 22) return 'name-medium';
    return '';
  });

  /** Número asignado al ganador, con ceros a la izquierda según el total (07 / 66). */
  numeroGanador = computed(() => {
    const numero = this.ganador()?.numeroAsignado;

    return numero === undefined
      ? null
      : String(numero).padStart(String(this.totalParticipantes()).length, '0');
  });

  /** Cantidad de nombres escritos en el editor (se actualiza mientras se escribe). */
  nombresEnEditor = computed(() => extraerNombres(this.textoParticipantes()).length);

  // --------------------------------------------------
  // DECORACIÓN
  // --------------------------------------------------

  readonly luces = Array.from({ length: 28 }, (_, i) => i);
  readonly confeti = Array.from({ length: 36 }, (_, i) => i);

  // --------------------------------------------------
  // ANIMACIÓN
  // --------------------------------------------------

  private anguloActual = 0;
  private indiceGanador = -1;
  private animacionId: number | null = null;
  private ultimoIndiceTick = -1;
  private ultimoTickMs = 0;

  // --------------------------------------------------
  // CICLO DE VIDA
  // --------------------------------------------------

  constructor() {
    effect(() => {
      this.audio.activo = this.sonidoActivo();
    });

    // Se redibuja solo cuando cambian los participantes o el tema
    effect(() => this.redibujar());

    this.restaurarSesion();
  }

  ngAfterViewInit(): void {
    this.renderer = new RuletaRenderer(this.canvasRef.nativeElement);
    this.redibujar();
  }

  ngOnDestroy(): void {
    if (this.animacionId !== null) {
      cancelAnimationFrame(this.animacionId);
    }
  }

  private redibujar(): void {
    this.renderer?.dibujar(this.opciones(), this.anguloActual, this.esOscuro());
  }

  // --------------------------------------------------
  // SESIÓN Y PERSISTENCIA
  // --------------------------------------------------

  private restaurarSesion(): void {
    const guardado = this.storage.cargarEstado();

    if (guardado) {
      this.aplicarEstado(guardado);
    } else {
      const participantes = crearOpciones(extraerNombres(PARTICIPANTES_INICIALES));

      this.aplicarEstado({
        participantes,
        numerosAsignados: [],
        totalParticipantes: participantes.length,
      });
    }

    // La configuración inicial se guarda solo la primera vez (sirve para reiniciar)
    if (!this.storage.existeInicial()) {
      this.guardarComoInicial();
    }
  }

  private aplicarEstado(estado: EstadoRuleta): void {
    this.opciones.set(estado.participantes);
    this.numerosAsignados.set(estado.numerosAsignados);
    this.totalParticipantes.set(estado.totalParticipantes);
    this.textoParticipantes.set(this.aTexto(estado.participantes));

    this.reiniciarVista();
  }

  /** Vuelve la rueda a su posición inicial y guarda el estado. */
  private reiniciarVista(): void {
    this.anguloActual = 0;
    this.indiceGanador = -1;
    this.ganador.set(null);

    this.persistir();
  }

  private persistir(): void {
    this.storage.guardarEstado({
      participantes: this.opciones(),
      numerosAsignados: this.numerosAsignados(),
      totalParticipantes: this.totalParticipantes(),
    });
  }

  private guardarComoInicial(): void {
    this.storage.guardarInicial({
      participantes: this.opciones(),
      numerosAsignados: [],
      totalParticipantes: this.opciones().length,
    });
  }

  private aTexto(participantes: OpcionNavidad[]): string {
    return participantes.map(p => p.etiqueta).join('\n');
  }

  // --------------------------------------------------
  // TEMA
  // --------------------------------------------------

  alternarTema(): void {
    const nuevo: Tema = this.esOscuro() ? 'claro' : 'oscuro';

    this.tema.set(nuevo);
    this.storage.guardarTema(nuevo);
  }

  // --------------------------------------------------
  // EDITOR DE PARTICIPANTES
  // --------------------------------------------------

  abrirEditor(): void {
    if (this.girando()) return;

    // Siempre se abre con la lista actual (descarta ediciones no guardadas)
    this.textoParticipantes.set(this.aTexto(this.opciones()));
    this.mostrarEditor.set(true);
  }

  cerrarEditor(): void {
    this.mostrarEditor.set(false);
  }

  actualizarTexto(evento: Event): void {
    this.textoParticipantes.set((evento.target as HTMLTextAreaElement).value);
  }

  guardarYCerrarEditor(): void {
    this.aplicarListaParticipantes(this.textoParticipantes());
    this.mostrarEditor.set(false);
  }

  private aplicarListaParticipantes(raw: string): void {
    if (this.girando()) return;

    const nombres = extraerNombres(raw);
    const actuales = this.opciones().map(p => p.etiqueta);

    // Si no cambió nada, no se reinicia la numeración
    const sinCambios =
      nombres.length === actuales.length &&
      nombres.every((nombre, i) => nombre === actuales[i]);

    if (sinCambios) return;

    // Una lista nueva comienza un sorteo nuevo
    this.opciones.set(crearOpciones(nombres));
    this.numerosAsignados.set([]);
    this.totalParticipantes.set(nombres.length);

    this.reiniciarVista();
    this.guardarComoInicial();
  }

  // --------------------------------------------------
  // REINICIO DEL SORTEO
  // --------------------------------------------------

  abrirModalReinicio(): void {
    if (this.girando()) return;

    this.mostrarModalReinicio.set(true);
  }

  cerrarModalReinicio(): void {
    this.mostrarModalReinicio.set(false);
  }

  reiniciarSorteo(): void {
    const iniciales = this.storage.cargarInicial();

    if (iniciales) {
      this.aplicarEstado({
        participantes: iniciales.participantes,
        numerosAsignados: [],
        totalParticipantes: iniciales.participantes.length,
      });
    }

    this.mostrarModalReinicio.set(false);
  }

  // --------------------------------------------------
  // GANADOR
  // --------------------------------------------------

  quitarGanadorActual(): void {
    if (this.girando() || this.indiceGanador < 0) return;

    const restantes = this.opciones()
      .filter((_, i) => i !== this.indiceGanador)
      .map(p => p.etiqueta);

    // Se recrean los sectores para que los colores sigan alternándose bien.
    // totalParticipantes no cambia: el total original se mantiene durante el sorteo.
    this.opciones.set(crearOpciones(restantes));
    this.textoParticipantes.set(restantes.join('\n'));

    this.reiniciarVista();
  }

  // --------------------------------------------------
  // GIRO
  // --------------------------------------------------

  girar(): void {
    if (this.girando()) return;

    const total = this.opciones().length;

    // Sin suficientes participantes o con todos los números ya asignados no hay giro
    if (total < 2 || this.numerosAsignados().length >= this.totalParticipantes()) return;

    const indice = Math.floor(Math.random() * total);

    // Se llama dentro del click, así el navegador permite el audio
    this.audio.inicioGiro();

    this.ganador.set(null);
    this.indiceGanador = -1;
    this.ultimoIndiceTick = -1;
    this.girando.set(true);

    const inicio = this.anguloActual;
    const destino = inicio + this.calcularRecorrido(indice, total);

    this.animarGiro(inicio, destino, total, () => this.finalizarGiro(indice));
  }

  /** Grados que debe avanzar la rueda para que el sector elegido quede bajo el puntero. */
  private calcularRecorrido(indice: number, total: number): number {
    const paso = 360 / total;
    const centroSector = indice * paso + paso / 2;
    const anguloBase = ((this.anguloActual % 360) + 360) % 360;
    const delta = (360 - centroSector - anguloBase + 360) % 360;

    return 360 * this.VUELTAS_EXTRA + delta;
  }

  private animarGiro(
    inicio: number,
    destino: number,
    total: number,
    alTerminar: () => void
  ): void {
    const paso = 360 / total;
    const t0 = performance.now();

    const frame = (ahora: number): void => {
      const progreso = Math.min((ahora - t0) / this.DURACION_MS, 1);

      // Desaceleración progresiva
      const ease = 1 - Math.pow(1 - progreso, 4);

      this.anguloActual = inicio + (destino - inicio) * ease;

      this.sonarTick(ahora, paso);
      this.redibujar();

      if (progreso < 1) {
        this.animacionId = requestAnimationFrame(frame);
      } else {
        this.animacionId = null;
        this.anguloActual = destino;
        alTerminar();
      }
    };

    this.animacionId = requestAnimationFrame(frame);
  }

  /** Suena un "tic" cada vez que el puntero cambia de sector (limitado para no saturar). */
  private sonarTick(ahora: number, paso: number): void {
    const anguloNormalizado = ((360 - (this.anguloActual % 360)) + 360) % 360;
    const indiceActual = Math.floor(anguloNormalizado / paso);

    if (indiceActual === this.ultimoIndiceTick) return;

    this.ultimoIndiceTick = indiceActual;

    if (ahora - this.ultimoTickMs > this.TICK_MIN_MS) {
      this.ultimoTickMs = ahora;
      this.audio.tick();
    }
  }

  private finalizarGiro(indice: number): void {
    this.girando.set(false);
    this.indiceGanador = indice;

    const numero = this.asignarNumero();

    if (numero === null) return;

    this.ganador.set({ ...this.opciones()[indice], numeroAsignado: numero });
    this.audio.ganador();
  }

  // --------------------------------------------------
  // ASIGNACIÓN DE NÚMEROS
  // --------------------------------------------------

  /** Elige al azar un número entre 1 y el total que todavía no se haya entregado. */
  private asignarNumero(): number | null {
    const usados = new Set(this.numerosAsignados());

    const disponibles = Array.from(
      { length: this.totalParticipantes() },
      (_, i) => i + 1
    ).filter(n => !usados.has(n));

    if (disponibles.length === 0) return null;

    const numero = disponibles[Math.floor(Math.random() * disponibles.length)];

    this.numerosAsignados.update(actuales => [...actuales, numero]);
    this.persistir();

    return numero;
  }
}