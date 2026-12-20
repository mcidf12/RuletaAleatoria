
import { Component, ElementRef, ViewChild, AfterViewInit, OnDestroy, signal, computed, effect, inject } from '@angular/core';
import { PixelSnow } from '../pixel-snow/pixel-snow';
import { NavidadAudioService } from '../Services/navidad-audio.service';
import { NgClass } from '@angular/common';
export type TipoPremio = 'chico' | 'grande';

export interface OpcionNavidad {
  etiqueta: string;
  color: string;
  tipoPremio: TipoPremio;
  numeroAsignado?: number;

}

type Tema = 'oscuro' | 'claro';

@Component({
  selector: 'app-ruleta',
  standalone: true,
  imports: [PixelSnow, NgClass],
  templateUrl: './ruleta.html',
  styleUrl: './ruleta.css',
})
export class Ruleta implements AfterViewInit, OnDestroy {

  private readonly audio = inject(NavidadAudioService);
  private readonly STORAGE_KEY = 'emenet_ruleta_participantes';
  private readonly STORAGE_INICIAL_KEY = 'emenet_ruleta_participantes_iniciales';
  mostrarModalReinicio = signal(false);


  @ViewChild('wheelCanvas', { static: true })
  canvasRef!: ElementRef<HTMLCanvasElement>;

  participantesPremioChico = signal<OpcionNavidad[]>([]);
  participantesPremioGrande = signal<OpcionNavidad[]>([]);
  // Números que ya fueron entregados en cada categoría.
  numerosPremioChico = signal<number[]>([]);
  numerosPremioGrande = signal<number[]>([]);

  textoPremioChico = signal<string>(`
AARON JOSUE ORTEGA ACERO
ALVARO HERNANDEZ RAMOS
ANAYELI MARLEM CASTRO MENDOZA
BRENDA OCAMPO ROSALES
CESAR CAZARES DOROTEO
CLARA TEPETLA VALERO
CRISTIAN FERREYRA HINOJOSA
EMANUEL SENOBIO BARTOLO
HECTOR RAMON GARCIA ZAMORA
HELEN VANESSA NESTOR IBARRA
ISAAC GREGORIO PALMA ACERO
JORGE ANGEL DE LOS SANTOS REYES
JOSE LUIS SEGURA ORDOÑEZ
JUAN JOSE PALMA ACERO
JULIO CESAR CERVANTES LOPEZ
KEVIN ALEXIS VILLA ROMERO
LIZETH HERNANDEZ ANDRADE
MIGUEL ANGEL HERNANDEZ SERRANO
RICARDO SERAFIN GARCIA
ROSENDO ENRIQUEZ FRIAS
RUBEN GOMEZ TORRES
RUBEN JADIEL CONTRERAS PULIDO
ULISES SANCHEZ LAGUNAS
YORMAN SANCHEZ ARELLANO
`);

  textoPremioGrande = signal<string>(`
ALDO ROMERO ITURBE
ALFREDO AURELIANO MANUEL
ANAID PADILLA GARCIA
AXEL YUNUAN FERRUSQUILLA CRUZ
BRAYAN SAMANIEGO AGUILAR
CESAR IVAN RIVERA CASTRO
CHRISTIAN GEOVANNY HUERTAS NOLASCO
DANA SHERLYN BELTRAN SOSA
DANIEL ORTEGA SANCHEZ
DANIEL ROSAS RODRIGUEZ
DULCE LORENA REYES ARMAS
EDMUNDO MELO CAMPOS
EMMANUEL GUZMAN SALINAS
GEOVANI MEDINA SALAZAR
GUSTAVO MICHUA CORTES
HANS OWEN MORALES
HERMENEGILDO PEÑA CARBAJAL
IVONNE GARCIA NUNEZ
JESUS ALEXIS BARRERA ROSAS
JESUS BELTRAN LOPEZ
JESUS MICHUA CORTES
JOSE ANTONIO MELO GONZALEZ
JOSUE ORDOÑEZ VALENCIA
JUAN ALBERTO NAVA GARDUÑO
JUAN ANTONIO ROSAS MOLINA
JUAN MANUEL MUNGUIA LOPEZ
JUDITH JIMENEZ CASTAÑEDA
LEANDRO SEGURA SILES
LEONARDO MORA BLANCARTE
LUCIO ROSAS MOLINA
LUIS ADRIAN HERNANDEZ HERNANDEZ
LUIS ANTHUAN BERNAL MARCIAL
LUIS FELIPE LOPEZ MELO
LUIS NATONIO BANDERA MENDOZA
MARCOS CID FLORES
MARIA GUADALUPE LUCIO GUILLERMO
MAX VARGAS SANTIAGO
MIGUEL ANGEL MEJIA GARCIA
MIGUEL ANGEL ROMERO ITURBE
MILTON GEOVANNI HUERTAS NOLASCO
OSCAR OCAMPO RIVERA
OSCAR SORIANO JUAREZ
OSVALDO REYNOSO AGUILAR
ULISES CUEVAS MELO
URIEL MELO GONZALEZ
`);

  opciones = signal<OpcionNavidad[]>([]);
  mostrarEditor = signal(false);

  girando = signal(false);
  ganador = signal<OpcionNavidad | null>(null);
  sonidoActivo = signal(true);

  tema = signal<Tema>(this.temaGuardado());
  esOscuro = computed(() => this.tema() === 'oscuro');

  readonly luces = Array.from({ length: 28 }, (_, i) => i);
  readonly confeti = Array.from({ length: 36 }, (_, i) => i);

  private readonly TAMANO = 720;
  private readonly PALETA = ['#C8102E', '#0F7B4F', '#0B4E94', '#E0A526'];

  private readonly SIMBOLOS = ['❄\uFE0E', '✦', '❅'];

  private anguloActual = 0;
  private indiceGanador = -1;
  private animacionId: number | null = null;
  private ultimoIndiceTick = -1;
  private ultimoTickMs = 0;

  constructor() {

    effect(() => { this.audio.activo = this.sonidoActivo(); });

    effect(() => {
      this.tema();
      if (this.canvasRef) { this.dibujarRuleta(); }
    });

    const existeGuardado = this.cargarParticipantesGuardados();

    if (existeGuardado) {
      this.actualizarRuleta();
    } else {
      this.aplicarListaPremioChico(this.textoPremioChico());
      this.aplicarListaPremioGrande(this.textoPremioGrande());
    }

    if (!localStorage.getItem(this.STORAGE_INICIAL_KEY)) {
      localStorage.setItem(
        this.STORAGE_INICIAL_KEY,
        JSON.stringify({
          premioChico: this.participantesPremioChico(),
          premioGrande: this.participantesPremioGrande()
        })
      );
    }
  }

  alternarTema(): void {
    const nuevo: Tema = this.esOscuro() ? 'claro' : 'oscuro';
    this.tema.set(nuevo);
    try {
      localStorage.setItem('ruleta-tema', nuevo);
    } catch { }
  }

  private temaGuardado(): Tema {
    try {
      return localStorage.getItem('ruleta-tema') === 'claro' ? 'claro' : 'oscuro';
    } catch {
      return 'oscuro';
    }
  }



  private guardarParticipantes(): void {
    const datos = {
      premioChico: this.participantesPremioChico(),
      premioGrande: this.participantesPremioGrande(),
      numerosPremioChico: this.numerosPremioChico(),
      numerosPremioGrande: this.numerosPremioGrande()
    };

    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(datos));
  }

  private cargarParticipantesGuardados(): boolean {
    const guardado = localStorage.getItem(this.STORAGE_KEY);
    if (!guardado) return false;
    try {
      const datos = JSON.parse(guardado);
      if (
        !Array.isArray(datos.premioChico) ||
        !Array.isArray(datos.premioGrande)
      ) {
        return false;
      }

      this.participantesPremioChico.set(datos.premioChico);
      this.participantesPremioGrande.set(datos.premioGrande);
      this.textoPremioChico.set(
        datos.premioChico.map((p: OpcionNavidad) => p.etiqueta).join('\n')
      );
      this.textoPremioGrande.set(
        datos.premioGrande.map((p: OpcionNavidad) => p.etiqueta).join('\n')
      );
      this.numerosPremioChico.set(
        Array.isArray(datos.numerosPremioChico)
          ? datos.numerosPremioChico
          : []
      );

      this.numerosPremioGrande.set(
        Array.isArray(datos.numerosPremioGrande)
          ? datos.numerosPremioGrande
          : []
      );
      return true;
    } catch {
      return false;
    }
  }

  abrirModalReinicio(): void {
    if (this.girando()) return;
    this.mostrarModalReinicio.set(true);
  }

  cerrarModalReinicio(): void {
    this.mostrarModalReinicio.set(false);
  }

  reiniciarSorteo(): void {
    const iniciales = localStorage.getItem(this.STORAGE_INICIAL_KEY);
    if (!iniciales) return;
    const datos = JSON.parse(iniciales);
    this.participantesPremioChico.set(datos.premioChico);
    this.participantesPremioGrande.set(datos.premioGrande);
    this.textoPremioChico.set(
      datos.premioChico.map((p: OpcionNavidad) => p.etiqueta).join('\n')
    );
    this.textoPremioGrande.set(
      datos.premioGrande.map((p: OpcionNavidad) => p.etiqueta).join('\n')
    );
    this.ganador.set(null);
    this.numerosPremioChico.set([]);
this.numerosPremioGrande.set([]);
    this.mostrarModalReinicio.set(false);
    
    this.actualizarRuleta();
  }

  ngAfterViewInit(): void {
    this.dibujarRuleta();
  }

  ngOnDestroy(): void {
    if (this.animacionId !== null) {
      cancelAnimationFrame(this.animacionId);
    }
  }

  private obtenerNombres(raw: string): string[] {
    return raw
      .split(/[\n,]+/)
      .map(nombre => nombre.trim())
      .filter(nombre => nombre.length > 0);
  }

  private crearOpciones(nombres: string[], tipoPremio: TipoPremio): OpcionNavidad[] {
    return nombres
      .map(nombre => nombre.trim())
      .filter(nombre => nombre.length > 0)
      .map((nombre, i) => ({
        etiqueta: nombre, color: this.PALETA[i % this.PALETA.length], tipoPremio
      }));
  }

  aplicarListaPremioChico(raw: string): void {
    if (this.girando()) return;
    this.textoPremioChico.set(raw);
    const nombres = this.obtenerNombres(raw);
    this.participantesPremioChico.set(
      this.crearOpciones(nombres, 'chico')
    );
    this.actualizarRuleta();
  }
  aplicarListaPremioGrande(raw: string): void {
    if (this.girando()) return;
    this.textoPremioGrande.set(raw);
    const nombres = this.obtenerNombres(raw);
    this.participantesPremioGrande.set(
      this.crearOpciones(nombres, 'grande')
    );
    this.actualizarRuleta();
  }

  private actualizarRuleta(): void {
    const todosLosParticipantes = [
      ...this.participantesPremioChico(),
      ...this.participantesPremioGrande()
    ];
    this.opciones.set(todosLosParticipantes);
    this.anguloActual = 0;
    this.indiceGanador = -1;
    this.ganador.set(null);
    if (this.canvasRef) { this.dibujarRuleta(); }
    this.guardarParticipantes();
  }

  quitarGanadorActual(): void {
    if (this.girando()) return;
    if (this.indiceGanador < 0) return;
    const ganadorActual = this.opciones()[this.indiceGanador];
    if (!ganadorActual) return;
    if (ganadorActual.tipoPremio === 'chico') {
      const restantes = this.participantesPremioChico()
        .filter(participante => participante !== ganadorActual);
      this.participantesPremioChico.set(restantes);
      this.textoPremioChico.set(
        restantes.map(participante => participante.etiqueta).join('\n')
      );
    } else {

      const restantes = this.participantesPremioGrande()
        .filter(participante => participante !== ganadorActual);
      this.participantesPremioGrande.set(restantes);
      this.textoPremioGrande.set(
        restantes.map(participante => participante.etiqueta).join('\n')
      );
    }
    this.actualizarRuleta();
  }

  private dibujarRuleta(): void {
    const canvas = this.canvasRef.nativeElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const oscuro = this.esOscuro();
    const items = this.opciones();
    const total = items.length;
    const size = this.TAMANO;
    const k = size / 620;
    const dpr = window.devicePixelRatio || 1;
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
      ctx.beginPath();
      ctx.moveTo(
        Math.cos(inicio) * radioInterior,
        Math.sin(inicio) * radioInterior
      );
      ctx.lineTo(
        Math.cos(inicio) * radioExterior,
        Math.sin(inicio) * radioExterior
      );
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5 * k;
      ctx.stroke();
      ctx.save();
      ctx.rotate(inicio + arco / 2);
      ctx.textBaseline = 'middle';
      const claro = this.esColorClaro(item.color);
      ctx.textAlign = 'center';
      ctx.font = `${Math.round(17 * k)}px Arial`;
      ctx.fillStyle = claro
        ? 'rgba(58,36,0,0.75)'
        : 'rgba(255,255,255,0.8)';
      ctx.fillText(
        this.SIMBOLOS[i % this.SIMBOLOS.length],
        radioExterior - banda - 14 * k, 0
      );
      const fontSize = Math.max(
        10 * k, Math.min(24 * k, Math.floor(arco * radioExterior * 0.4))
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
        this.ajustarTexto(ctx, item.etiqueta.toUpperCase(), maxAncho), xFin, 0
      );
      ctx.restore();
    });

    ctx.beginPath();
    ctx.arc(0, 0, radioExterior, 0, Math.PI * 2);
    ctx.arc(0, 0, radioExterior - banda, 0, Math.PI * 2, true);
    ctx.fillStyle = oscuro ? '#06182b' : '#ffffff';
    ctx.fill();
    const rLuz = radioExterior - banda / 2;
    for (let i = 0; i < total; i++) {
      const a = i * arco - Math.PI / 2;
      const color = i % 2 === 0
        ? '#FDE68A'
        : '#FCA5A5';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rLuz, Math.sin(a) * rLuz, 3.4 * k, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8 * k;
      ctx.fill();
      const m = a + arco / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(m) * rLuz, Math.sin(m) * rLuz, 1.8 * k, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.shadowBlur = 0;
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.restore();
    ctx.beginPath();
    ctx.arc(centro, centro, radioExterior, 0, Math.PI * 2);
    ctx.strokeStyle = oscuro ? '#FCD34D' : '#D4A017';
    ctx.lineWidth = 3 * k;
    ctx.stroke();
    const brillo = ctx.createRadialGradient(
      centro * 0.72,
      centro * 0.6,
      0,
      centro * 0.72,
      centro * 0.6,
      radioExterior * 0.95
    );

    brillo.addColorStop(0, 'rgba(255,255,255,0.22)');
    brillo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.beginPath();
    ctx.arc(centro, centro, radioExterior, 0, Math.PI * 2);
    ctx.fillStyle = brillo;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(centro, centro, radioInterior - 4 * k, 0, Math.PI * 2);
    ctx.fillStyle = oscuro ? '#0b1626' : '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(252,211,77,0.7)';
    ctx.lineWidth = 2 * k;
    ctx.stroke();
  }

  private mezclar(hex: string, tono: number, factor: number): string {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    const m = (c: number) =>
      Math.round(c + (tono - c) * factor);
    return `rgb(${m(r)}, ${m(g)}, ${m(b)})`;
  }

  private esColorClaro(hex: string): boolean {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return (
      (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6
    );
  }

  private ajustarTexto(ctx: CanvasRenderingContext2D, texto: string, maxAncho: number): string {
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

  girar(): void {
  if (this.girando()) return;

  const items = this.opciones();

  if (items.length < 2) return;

  // Participantes que todavía pueden recibir un número.
  const elegibles = items
    .map((item, indice) => ({ item, indice }))
    .filter(({ item }) => this.hayNumerosDisponibles(item.tipoPremio));

  if (elegibles.length === 0) {
    return;
  }

  // Seleccionamos un ganador entre los participantes elegibles.
  const seleccionado = elegibles[
    Math.floor(Math.random() * elegibles.length)
  ];

  const indice = seleccionado.indice;

  this.audio.inicioGiro();

  const total = items.length;
  const pasoGrados = 360 / total;

  const centroSegmento = indice * pasoGrados + pasoGrados / 2;
  const vueltasExtra = 360 * 8;

  const anguloBase = ((this.anguloActual % 360) + 360) % 360;
  const delta = (360 - centroSegmento - anguloBase + 360) % 360;

  const inicio = this.anguloActual;
  const destino = inicio + vueltasExtra + delta;

  const duracion = 6500;
  const tiempoInicio = performance.now();

  this.ganador.set(null);
  this.indiceGanador = -1;
  this.girando.set(true);
  this.ultimoIndiceTick = -1;

  const animar = (ahora: number): void => {
    const progreso = Math.min((ahora - tiempoInicio) / duracion, 1);
    const ease = 1 - Math.pow(1 - progreso, 4);

    this.anguloActual = inicio + (destino - inicio) * ease;

    const anguloNormalizado =
      ((360 - (this.anguloActual % 360)) + 360) % 360;

    const indiceActual = Math.floor(anguloNormalizado / pasoGrados);

    if (indiceActual !== this.ultimoIndiceTick) {
      this.ultimoIndiceTick = indiceActual;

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

      const numero = this.asignarNumero(
        seleccionado.item.tipoPremio
      );

      if (numero === null) return;

      this.ganador.set({
        ...seleccionado.item,
        numeroAsignado: numero
      });

      this.audio.ganador();
    }
  };

  this.animacionId = requestAnimationFrame(animar);
}

  private hayNumerosDisponibles(tipo: TipoPremio): boolean {
    const usados = tipo === 'chico'
      ? this.numerosPremioChico()
      : this.numerosPremioGrande();

    const limite = tipo === 'chico' ? 24 : 45;

    return usados.length < limite;
  }

  private asignarNumero(tipo: TipoPremio): number | null {
    const usados = tipo === 'chico'
      ? this.numerosPremioChico()
      : this.numerosPremioGrande();

    const limite = tipo === 'chico' ? 24 : 45;

    const disponibles = Array.from(
      { length: limite },
      (_, i) => i + 1
    ).filter(numero => !usados.includes(numero));

    if (disponibles.length === 0) return null;

    const indice = Math.floor(Math.random() * disponibles.length);
    const numero = disponibles[indice];

    if (tipo === 'chico') {
      this.numerosPremioChico.update(actuales => [...actuales, numero]);
    } else {
      this.numerosPremioGrande.update(actuales => [...actuales, numero]);
    }

    this.guardarParticipantes();

    return numero;
  }

}
