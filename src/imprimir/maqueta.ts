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

/** Borde blanco alrededor de la foto, en mm, con la copia de pie. */
export interface Marco {
  arriba: number;
  lados: number;
  abajo: number;
}

export interface Tamano {
  id: string;
  nombre: string;
  /** Lo que se recorta, de pie: ancho ≤ alto, en mm. */
  ancho: number;
  alto: number;
  /** Con marco, la copia siempre va de pie: el borde grueso queda abajo. */
  marco?: Marco;
  nota?: string;
}

export const TAMANOS: readonly Tamano[] = [
  { id: 'dni', nombre: 'Carnet DNI', ancho: 26, alto: 32 },
  { id: 'visado', nombre: 'Carnet grande', ancho: 35, alto: 45 },
  { id: '6x9', nombre: '6 × 9 cm', ancho: 60, alto: 90 },
  {
    // Medidas de la Polaroid clásica (600 / i-Type): 88 × 107 mm con la foto de 79 × 79.
    id: 'polaroid', nombre: 'Polaroid', ancho: 88, alto: 107, marco: { arriba: 6, lados: 4.5, abajo: 22 },
    nota: 'Foto cuadrada de 7,9 cm con su borde blanco (8,8 × 10,7 cm).',
  },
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

/** Parte de la copia que ocupa la foto, de pie y sin girar. */
export function zonaDeFoto(t: Tamano): { ancho: number; alto: number } {
  const m = t.marco;
  return m ? { ancho: t.ancho - 2 * m.lados, alto: t.alto - m.arriba - m.abajo } : { ancho: t.ancho, alto: t.alto };
}

/**
 * Forma de la foto tal como se ve derecha (para el editor de encuadre): las
 * horizontales se tumban, salvo si la zona es cuadrada o lleva marco.
 */
export function formaDerecha(t: Tamano, horizontal: boolean): { ancho: number; alto: number } {
  const z = zonaDeFoto(t);
  if (t.marco || z.ancho === z.alto || !horizontal) return z;
  return { ancho: z.alto, alto: z.ancho };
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
 * Las copias con marco van siempre de pie.
 */
export function rejillaPara(t: Tamano, mayoriaHorizontal = false): Rejilla {
  const dePie = rejillaCon(t.ancho, t.alto);
  if (t.marco) return dePie;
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

export interface Caja {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

export interface Colocacion extends Caja {
  fotoId: string;
  tamanoId: string;
  /** Dónde va la imagen dentro de la copia (igual a la copia si no hay marco). */
  foto: Caja;
  /** La imagen va girada 90° a la derecha para encajar en su zona. */
  girada: boolean;
}

export interface Hoja {
  /** Tamaños que lleva, sin repetir y en orden de aparición. */
  tamanos: string[];
  colocaciones: Colocacion[];
}

/** Copia colocada en (x, y), de pie o tumbada, con su zona de foto y su giro. */
function colocar(p: Pedido, t: Tamano, x: number, y: number, tumbada: boolean): Colocacion {
  const ancho = tumbada ? t.alto : t.ancho;
  const alto = tumbada ? t.ancho : t.alto;
  const m = t.marco;
  const foto = m
    ? { x: x + m.lados, y: y + m.arriba, ancho: t.ancho - 2 * m.lados, alto: t.alto - m.arriba - m.abajo }
    : { x, y, ancho, alto };
  const cuadrada = Math.abs(foto.ancho - foto.alto) < 1e-9;
  return { fotoId: p.fotoId, tamanoId: t.id, x, y, ancho, alto, foto, girada: !cuadrada && p.horizontal !== foto.ancho > foto.alto };
}

/* ---------- Hojas mezcladas: MaxRects ---------- */

interface Libre { x: number; y: number; ancho: number; alto: number }

/** Una hoja que se va llenando: los huecos libres se miden con la separación ya sumada. */
class Bandeja {
  libres: Libre[] = [{ x: 0, y: 0, ancho: A4.ancho - 2 * MARGEN + SEPARACION, alto: A4.alto - 2 * MARGEN + SEPARACION }];
  colocaciones: Colocacion[] = [];

  /** El hueco que deja menos sobrante por su lado más corto (Best Short Side Fit). */
  buscar(t: Tamano): { libre: Libre; tumbada: boolean; puntuacion: number } | null {
    let mejor: { libre: Libre; tumbada: boolean; puntuacion: number } | null = null;
    for (const tumbada of t.marco ? [false] : [false, true]) {
      const w = (tumbada ? t.alto : t.ancho) + SEPARACION;
      const h = (tumbada ? t.ancho : t.alto) + SEPARACION;
      for (const libre of this.libres) {
        if (w > libre.ancho + 1e-9 || h > libre.alto + 1e-9) continue;
        const puntuacion = Math.min(libre.ancho - w, libre.alto - h) * 1e4 + Math.max(libre.ancho - w, libre.alto - h);
        if (!mejor || puntuacion < mejor.puntuacion) mejor = { libre, tumbada, puntuacion };
      }
    }
    return mejor;
  }

  poner(p: Pedido, t: Tamano, libre: Libre, tumbada: boolean): void {
    const usado = {
      x: libre.x, y: libre.y,
      ancho: (tumbada ? t.alto : t.ancho) + SEPARACION, alto: (tumbada ? t.ancho : t.alto) + SEPARACION,
    };
    this.colocaciones.push(colocar(p, t, MARGEN + usado.x, MARGEN + usado.y, tumbada));
    const nuevos: Libre[] = [];
    for (const f of this.libres) {
      const corta = usado.x < f.x + f.ancho && usado.x + usado.ancho > f.x && usado.y < f.y + f.alto && usado.y + usado.alto > f.y;
      if (!corta) { nuevos.push(f); continue; }
      if (usado.x > f.x) nuevos.push({ x: f.x, y: f.y, ancho: usado.x - f.x, alto: f.alto });
      if (usado.x + usado.ancho < f.x + f.ancho) nuevos.push({ x: usado.x + usado.ancho, y: f.y, ancho: f.x + f.ancho - usado.x - usado.ancho, alto: f.alto });
      if (usado.y > f.y) nuevos.push({ x: f.x, y: f.y, ancho: f.ancho, alto: usado.y - f.y });
      if (usado.y + usado.alto < f.y + f.alto) nuevos.push({ x: f.x, y: usado.y + usado.alto, ancho: f.ancho, alto: f.y + f.alto - usado.y - usado.alto });
    }
    // Fuera los huecos que caben enteros dentro de otro.
    this.libres = nuevos.filter((a, i) => !nuevos.some((b, j) => j !== i &&
      a.x >= b.x - 1e-9 && a.y >= b.y - 1e-9 && a.x + a.ancho <= b.x + b.ancho + 1e-9 && a.y + a.alto <= b.y + b.alto + 1e-9 &&
      (j < i || a.x !== b.x || a.y !== b.y || a.ancho !== b.ancho || a.alto !== b.alto)));
  }
}

/** Coloca copias sueltas de varios tamaños en las menos hojas posible. */
function mezclar(copias: readonly Pedido[]): Colocacion[][] {
  const orden = copias
    .map((p, i) => ({ p, t: tamano(p.tamanoId), i }))
    .sort((a, b) => b.t.ancho * b.t.alto - a.t.ancho * a.t.alto || a.i - b.i);
  const bandejas: Bandeja[] = [];
  for (const { p, t } of orden) {
    let puesto = false;
    for (const b of bandejas) {
      const sitio = b.buscar(t);
      if (sitio) { b.poner(p, t, sitio.libre, sitio.tumbada); puesto = true; break; }
    }
    if (!puesto) {
      const b = new Bandeja();
      const sitio = b.buscar(t);
      if (!sitio) throw new Error(`${t.id} no cabe en un A4`);
      b.poner(p, t, sitio.libre, sitio.tumbada);
      bandejas.push(b);
    }
  }
  return bandejas.map((b) => centrar(b.colocaciones));
}

/** Mueve el conjunto para que quede centrado en la hoja (los márgenes se mantienen). */
function centrar(cs: Colocacion[]): Colocacion[] {
  const izq = Math.min(...cs.map((c) => c.x)), der = Math.max(...cs.map((c) => c.x + c.ancho));
  const arr = Math.min(...cs.map((c) => c.y)), aba = Math.max(...cs.map((c) => c.y + c.alto));
  const dx = (A4.ancho - (der - izq)) / 2 - izq, dy = (A4.alto - (aba - arr)) / 2 - arr;
  return cs.map((c) => ({ ...c, x: c.x + dx, y: c.y + dy, foto: { ...c.foto, x: c.foto.x + dx, y: c.foto.y + dy } }));
}

function hojaDe(colocaciones: Colocacion[]): Hoja {
  return { tamanos: [...new Set(colocaciones.map((c) => c.tamanoId))], colocaciones };
}

/**
 * Primero, las hojas llenas de cada tamaño en rejilla (lo más ordenado). Lo
 * que sobra de cada tamaño se junta en hojas mezcladas si así se gasta menos
 * papel; si no, cada resto va en su propia hoja.
 */
export function maquetar(pedidos: readonly Pedido[]): Hoja[] {
  const porTamano = new Map<string, Pedido[]>();
  for (const p of pedidos) {
    if (p.copias < 1) continue;
    const lista = porTamano.get(p.tamanoId) ?? [];
    for (let k = 0; k < Math.floor(p.copias); k++) lista.push(p);
    porTamano.set(p.tamanoId, lista);
  }

  const llenas: Hoja[] = [];
  const restos: { copias: Pedido[]; hoja: Hoja }[] = [];
  for (const [tamanoId, copias] of porTamano) {
    const t = tamano(tamanoId);
    const horizontales = copias.filter((p) => p.horizontal).length;
    const r = rejillaPara(t, horizontales * 2 > copias.length);
    const porHoja = capacidad(r);
    if (!porHoja) throw new Error(`${tamanoId} no cabe en un A4`);
    const tumbada = r.celdaAncho > r.celdaAlto;
    for (let inicio = 0; inicio < copias.length; inicio += porHoja) {
      const tanda = copias.slice(inicio, inicio + porHoja);
      const hoja = hojaDe(tanda.map((p, i) => colocar(p, t,
        r.x + (i % r.columnas) * (r.celdaAncho + SEPARACION),
        r.y + Math.floor(i / r.columnas) * (r.celdaAlto + SEPARACION), tumbada)));
      if (tanda.length === porHoja) llenas.push(hoja);
      else restos.push({ copias: tanda, hoja });
    }
  }

  if (restos.length < 2) return [...llenas, ...restos.map((r) => r.hoja)];
  const mezcladas = mezclar(restos.flatMap((r) => r.copias));
  return mezcladas.length < restos.length
    ? [...llenas, ...mezcladas.map(hojaDe)]
    : [...llenas, ...restos.map((r) => r.hoja)];
}

export interface Segmento {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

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
 * Líneas de corte: prolongan los bordes de cada copia hacia fuera desde sus
 * esquinas, sin tocar nunca una copia. En el hueco entre dos copias alineadas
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

/* ---------- Encuadre ---------- */

export type Ajuste = 'rellenar' | 'entera';

export interface Encuadre {
  ajuste: Ajuste;
  /** Qué parte se ve al recortar: 0 = izquierda/arriba, 1 = derecha/abajo. */
  x: number;
  y: number;
}

export const ENCUADRE_INICIAL: Encuadre = { ajuste: 'rellenar', x: 0.5, y: 0.5 };

/**
 * Qué trozo de la imagen (en sus píxeles) se dibuja y dónde dentro de una
 * zona de ancho × alto, ya derecha. Al rellenar se recorta; con la foto
 * entera queda blanco a los lados o arriba y abajo.
 */
export function recorte(iw: number, ih: number, ancho: number, alto: number, e: Encuadre) {
  if (e.ajuste === 'entera') {
    const s = Math.min(ancho / iw, alto / ih);
    const w = iw * s, h = ih * s;
    return { sx: 0, sy: 0, sw: iw, sh: ih, dx: (ancho - w) / 2, dy: (alto - h) / 2, dw: w, dh: h };
  }
  const s = Math.max(ancho / iw, alto / ih);
  const sw = ancho / s, sh = alto / s;
  const limita = (v: number) => Math.min(1, Math.max(0, v));
  return { sx: (iw - sw) * limita(e.x), sy: (ih - sh) * limita(e.y), sw, sh, dx: 0, dy: 0, dw: ancho, dh: alto };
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
