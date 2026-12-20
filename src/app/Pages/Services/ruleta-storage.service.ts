import { Injectable } from '@angular/core';
import { EstadoRuleta, OpcionNavidad, PALETA_RULETA, Tema } from './ruleta.models';

/**
 * Persistencia de la ruleta en localStorage.
 * Todas las operaciones son seguras: si el almacenamiento no está disponible no lanzan error.
 */
@Injectable({ providedIn: 'root' })
export class RuletaStorageService {

  private readonly KEY_ESTADO = 'emenet_ruleta_participantes';
  private readonly KEY_INICIAL = 'emenet_ruleta_participantes_iniciales';
  private readonly KEY_TEMA = 'ruleta-tema';

  // ---------- Estado actual ----------

  cargarEstado(): EstadoRuleta | null {
    return this.leer(this.KEY_ESTADO);
  }

  guardarEstado(estado: EstadoRuleta): void {
    this.escribir(this.KEY_ESTADO, estado);
  }

  // ---------- Configuración inicial (para "Reiniciar sorteo") ----------

  existeInicial(): boolean {
    try {
      return localStorage.getItem(this.KEY_INICIAL) !== null;
    } catch {
      return false;
    }
  }

  cargarInicial(): EstadoRuleta | null {
    return this.leer(this.KEY_INICIAL);
  }

  guardarInicial(estado: EstadoRuleta): void {
    this.escribir(this.KEY_INICIAL, estado);
  }

  // ---------- Tema ----------

  cargarTema(): Tema {
    try {
      return localStorage.getItem(this.KEY_TEMA) === 'claro' ? 'claro' : 'oscuro';
    } catch {
      return 'oscuro';
    }
  }

  guardarTema(tema: Tema): void {
    try {
      localStorage.setItem(this.KEY_TEMA, tema);
    } catch { /* sin almacenamiento */ }
  }

  // ---------- Internos ----------

  private leer(key: string): EstadoRuleta | null {
    try {
      const raw = localStorage.getItem(key);
      return raw ? this.normalizar(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }

  private escribir(key: string, valor: EstadoRuleta): void {
    try {
      localStorage.setItem(key, JSON.stringify(valor));
    } catch { /* sin almacenamiento */ }
  }

  private numerosValidos(valor: unknown): number[] {
    if (!Array.isArray(valor)) return [];

    return [...new Set(
      valor.filter((n): n is number => Number.isInteger(n) && n > 0)
    )];
  }

  /** Acepta el formato actual y el anterior (premioChico / premioGrande). */
  private normalizar(datos: any): EstadoRuleta | null {

    // Formato actual
    if (Array.isArray(datos?.participantes)) {
      const participantes: OpcionNavidad[] = datos.participantes;
      const numeros = this.numerosValidos(datos.numerosAsignados);

      return {
        participantes,
        numerosAsignados: numeros,
        totalParticipantes: Number.isInteger(datos.totalParticipantes)
          ? Math.max(0, datos.totalParticipantes)
          : participantes.length + numeros.length,
      };
    }

    // Formato anterior
    if (Array.isArray(datos?.premioChico) && Array.isArray(datos?.premioGrande)) {
      const participantes: OpcionNavidad[] = [
        ...datos.premioChico,
        ...datos.premioGrande,
      ].map((p: OpcionNavidad, i: number) => ({
        etiqueta: p.etiqueta,
        color: p.color || PALETA_RULETA[i % PALETA_RULETA.length],
      }));

      const anteriores = [
        ...(Array.isArray(datos.numerosPremioChico) ? datos.numerosPremioChico : []),
        ...(Array.isArray(datos.numerosPremioGrande) ? datos.numerosPremioGrande : []),
      ];

      return {
        participantes,
        numerosAsignados: this.numerosValidos(anteriores),
        totalParticipantes: participantes.length + anteriores.length,
      };
    }

    return null;
  }
}