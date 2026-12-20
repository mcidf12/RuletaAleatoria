export interface OpcionNavidad {
  etiqueta: string;
  color: string;
  numeroAsignado?: number;
}

export type Tema = 'oscuro' | 'claro';

export interface EstadoRuleta {
  participantes: OpcionNavidad[];
  numerosAsignados: number[];
  totalParticipantes: number;
}

/** Rojo, verde, azul emenet y dorado. */
export const PALETA_RULETA = ['#C8102E', '#0F7B4F', '#0B4E94', '#E0A526'] as const;

/** Convierte el texto del editor (un nombre por línea o separados por comas) en una lista. */
export function extraerNombres(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map(nombre => nombre.trim())
    .filter(nombre => nombre.length > 0);
}

/**
 * Crea los sectores asignando colores de forma cíclica.
 * Evita que el último sector tenga el mismo color que el primero (se tocan en la rueda).
 */
export function crearOpciones(nombres: string[]): OpcionNavidad[] {
  const lista: OpcionNavidad[] = nombres.map((etiqueta, i) => ({
    etiqueta,
    color: PALETA_RULETA[i % PALETA_RULETA.length],
  }));

  if (lista.length > 2) {
    const ultimo = lista.length - 1;

    if (lista[ultimo].color === lista[0].color) {
      lista[ultimo].color = PALETA_RULETA.find(
        c => c !== lista[0].color && c !== lista[ultimo - 1].color
      )!;
    }
  }

  return lista;
}