/**
 * Colocación de fotos en hojas A4, en milímetros y con el origen arriba a la
 * izquierda. Aquí no se dibuja nada: solo se calculan posiciones y líneas de
 * corte, para poder comprobarlas con pruebas.
 */

export const A4 = { ancho: 210, alto: 297 } as const;
/** Distancia mínima de cualquier foto al borde del papel. */
export const MARGEN = 5;
/** Hueco entre fotos: deja sitio a las líneas de corte. */
export const SEPARACION = 4;
/** Las líneas de corte empiezan a esta distancia de la foto y miden, como mucho, LARGO_MARCA. */
export const DISTANCIA_MARCA = 1;
export const LARGO_MARCA = 3;

export interface Tamano {
  id: string;
  nombre: string;
  /** En vertical: ancho ≤ alto, en mm. */
  ancho: number;
  alto: number;
  nota?: string;
}

export const TAMANOS: readonly Tamano[] = [
  { id: 'dni', nombre: 'Carnet DNI', ancho: 26, alto: 32 },
  { id: 'visado', nombre: 'Carnet grande', ancho: 35, alto: 45 },
  { id: '6x9', nombre: '6 × 9 cm', ancho: 60, alto: 90 },
  { id: '9x13', nombre: '9 × 13 cm', ancho: 90, alto: 130 },
  { id: '10x15', nombre: '10 × 15 cm', ancho: 100, alto: 150 },
  { id: '13x18', nombre: '13 × 18 cm', ancho: 130, alto: 180 },
  { id: '15x20', nombre: '15 × 20 cm', ancho: 150, alto: 200 },
  { id: '18x24', nombre: '18 × 24 cm', ancho: 180, alto: 240 },
  {
    id: '20x25', nombre: '20 × 25 cm', ancho: 200, alto: 250,
    nota: 'Llega a 5 mm del borde del papel: solo si tu impresora imprime tan cerca del borde.',
  },
];

export const TAMANO_INICIAL = '10x15';

export function tamano(id: string): Tamano {
  const encontrado = TAMANOS.find((t) => t.id === id);
  if (!encontrado) throw new Error(`Tamaño desconocido: ${id}`);
  return encontrado;
}

export interface Rejilla {
  columnas: number;
  filas: number;
  /** Medidas de cada hueco tal como queda en el papel (puede ir tumbado). */
  celdaAncho: number;
  celdaAlto: number;
  /** Esquina superior izquierda del bloque, centrado en la hoja. */
  x: number;
  y: number;
}

const cabenEn = (espacio: number, medida: number) => Math.max(0, Math.floor((espacio + SEPARACION + 1e-9) / (medida + SEPARACION)));

function rejillaCon(celdaAncho: number, celdaAlto: number): Rejilla {
  const libreAncho = A4.ancho - 2 * MARGEN;
  const libreAlto = A4.alto - 2 * MARGEN;
  const columnas = cabenEn(libreAncho, celdaAncho);
  const filas = cabenEn(libreAlto, celdaAlto);
  const bloqueAncho = columnas * celdaAncho + (columnas - 1) * SEPARACION;
  const bloqueAlto = filas * celdaAlto + (filas - 1) * SEPARACION;
  return { columnas, filas, celdaAncho, celdaAlto, x: (A4.ancho - bloqueAncho) / 2, y: (A4.alto - bloqueAlto) / 2 };
}

export const capacidad = (r: Rejilla) => r.columnas * r.filas;

/**
 * La rejilla en la que caben más copias. Si de pie y tumbadas caben las
 * mismas, gana la orientación de la mayoría de las fotos, para girar menos.
 */
export function rejillaPara(t: Tamano, mayoriaHorizontal = false): Rejilla {
  const dePie = rejillaCon(t.ancho, t.alto);
  const tumbada = rejillaCon(t.alto, t.ancho);
  if (capacidad(tumbada) > capacidad(dePie)) return tumbada;
  if (capacidad(dePie) > capacidad(tumbada)) return dePie;
  return mayoriaHorizontal ? tumbada : dePie;
}

export interface Pedido {
  fotoId: string;
  tamanoId: string;
  copias: number;
  /** La foto es más ancha que alta. */
  horizontal: boolean;
}

export interface Colocacion {
  fotoId: string;
  tamanoId: string;
  x: number;
  y: number;
  ancho: number;
  alto: number;
  /** La foto va girada 90° para encajar en el hueco. */
  girada: boolean;
}

export interface Hoja {
  tamanoId: string;
  colocaciones: Colocacion[];
}

/** Cada tamaño en sus propias hojas, en el orden en que aparece por primera vez. */
export function maquetar(pedidos: readonly Pedido[]): Hoja[] {
  const porTamano = new Map<string, Pedido[]>();
  for (const p of pedidos) {
    if (p.copias < 1) continue;
    const lista = porTamano.get(p.tamanoId) ?? [];
    lista.push(p);
    porTamano.set(p.tamanoId, lista);
  }

  const hojas: Hoja[] = [];
  for (const [tamanoId, lista] of porTamano) {
    const copias = lista.flatMap((p) => Array.from({ length: Math.floor(p.copias) }, () => p));
    const horizontales = copias.filter((p) => p.horizontal).length;
    const r = rejillaPara(tamano(tamanoId), horizontales * 2 > copias.length);
    const porHoja = capacidad(r);
    if (!porHoja) throw new Error(`${tamanoId} no cabe en un A4`);
    const huecoHorizontal = r.celdaAncho > r.celdaAlto;

    for (let inicio = 0; inicio < copias.length; inicio += porHoja) {
      const colocaciones = copias.slice(inicio, inicio + porHoja).map((p, i) => ({
        fotoId: p.fotoId,
        tamanoId,
        x: r.x + (i % r.columnas) * (r.celdaAncho + SEPARACION),
        y: r.y + Math.floor(i / r.columnas) * (r.celdaAlto + SEPARACION),
        ancho: r.celdaAncho,
        alto: r.celdaAlto,
        girada: p.horizontal !== huecoHorizontal,
      }));
      hojas.push({ tamanoId, colocaciones });
    }
  }
  return hojas;
}

export interface Segmento {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface Caja { x: number; y: number; ancho: number; alto: number }

/**
 * Hasta dónde puede avanzar una marca que sale de (x, y) en la dirección
 * (dx, dy) sin acercarse a menos de DISTANCIA_MARCA de otra foto.
 */
function alcance(x: number, y: number, dx: number, dy: number, otras: readonly Caja[]): number {
  let largo = DISTANCIA_MARCA + LARGO_MARCA;
  const d = DISTANCIA_MARCA;
  for (const o of otras) {
    const izq = o.x - d, der = o.x + o.ancho + d, arr = o.y - d, aba = o.y + o.alto + d;
    if (dy === 0) {
      if (y <= arr || y >= aba) continue;
      const entrada = dx > 0 ? izq - x : x - der;
      if (entrada >= 0) largo = Math.min(largo, entrada);
    } else {
      if (x <= izq || x >= der) continue;
      const entrada = dy > 0 ? arr - y : y - aba;
      if (entrada >= 0) largo = Math.min(largo, entrada);
    }
  }
  return largo;
}

/**
 * Líneas de corte: prolongan los bordes de cada foto hacia fuera desde sus
 * esquinas, sin tocar nunca una foto. En el hueco entre dos fotos alineadas
 * forman una sola línea que marca por dónde cortar.
 */
export function marcasDeCorte(colocaciones: readonly Caja[]): Segmento[] {
  const marcas: Segmento[] = [];
  const vistas = new Set<string>();
  const anadir = (s: Segmento) => {
    const r = (n: number) => Math.round(n * 1000) / 1000;
    const a = [r(s.x1), r(s.y1)], b = [r(s.x2), r(s.y2)];
    const clave = (a[0]! < b[0]! || (a[0] === b[0] && a[1]! <= b[1]!) ? [...a, ...b] : [...b, ...a]).join(',');
    if (vistas.has(clave)) return;
    vistas.add(clave);
    marcas.push(s);
  };

  colocaciones.forEach((c, i) => {
    const otras = colocaciones.filter((_, j) => j !== i);
    const esquinas: [number, number, number, number][] = [
      [c.x, c.y, -1, -1],
      [c.x + c.ancho, c.y, 1, -1],
      [c.x, c.y + c.alto, -1, 1],
      [c.x + c.ancho, c.y + c.alto, 1, 1],
    ];
    for (const [x, y, sx, sy] of esquinas) {
      for (const [dx, dy] of [[sx, 0], [0, sy]] as const) {
        const hasta = alcance(x, y, dx, dy, otras);
        if (hasta <= DISTANCIA_MARCA + 0.3) continue; // no queda sitio para una marca visible
        anadir({
          x1: x + dx * DISTANCIA_MARCA, y1: y + dy * DISTANCIA_MARCA,
          x2: x + dx * hasta, y2: y + dy * hasta,
        });
      }
    }
  });
  return marcas;
}

/** Píxeles por pulgada que tendrá la foto impresa al rellenar el hueco. */
export function resolucion(pxAncho: number, pxAlto: number, mmAncho: number, mmAlto: number): number {
  // La foto se recorta para rellenar: manda el lado que menos sobra.
  const escala = Math.max(mmAncho / pxAncho, mmAlto / pxAlto);
  return 25.4 / escala;
}

/** Por debajo de esto se nota borrosa en papel a distancia de lectura. */
export const RESOLUCION_MINIMA = 150;
/** Resolución a la que se preparan las fotos del PDF. */
export const PPP = 300;

export const mmAPx = (mm: number, ppp = PPP) => Math.round((mm / 25.4) * ppp);
