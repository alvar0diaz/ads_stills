/**
 * v0.3.0: comparación de textos por líneas (sin dependencias).
 * La usan «Rehacer descripción», que enseña qué se pierde y qué entra, y la
 * vista bajo la foto, que resalta la línea que acaba de cambiar.
 */

export interface Paso {
  tipo: 'igual' | 'sale' | 'entra';
  linea: string;
}

/** Diferencias mínimas entre dos textos, línea a línea (subsecuencia común más larga). */
export function compararLineas(antes: string, despues: string): Paso[] {
  const a = antes.split('\n');
  const b = despues.split('\n');
  // largo[i][j] = longitud de la subsecuencia común de a[i..] y b[j..]
  const largo = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      largo[i]![j] = a[i] === b[j] ? largo[i + 1]![j + 1]! + 1 : Math.max(largo[i + 1]![j]!, largo[i]![j + 1]!);
    }
  }
  const pasos: Paso[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      pasos.push({ tipo: 'igual', linea: a[i]! });
      i++;
      j++;
    } else if (largo[i + 1]![j]! >= largo[i]![j + 1]!) {
      pasos.push({ tipo: 'sale', linea: a[i++]! });
    } else {
      pasos.push({ tipo: 'entra', linea: b[j++]! });
    }
  }
  while (i < a.length) pasos.push({ tipo: 'sale', linea: a[i++]! });
  while (j < b.length) pasos.push({ tipo: 'entra', linea: b[j++]! });
  return pasos;
}

/** Índices de las líneas de `despues` que no estaban en `antes`. */
export function lineasNuevas(antes: string, despues: string): Set<number> {
  const nuevas = new Set<number>();
  let j = 0;
  for (const paso of compararLineas(antes, despues)) {
    if (paso.tipo === 'sale') continue;
    if (paso.tipo === 'entra') nuevas.add(j);
    j++;
  }
  return nuevas;
}
