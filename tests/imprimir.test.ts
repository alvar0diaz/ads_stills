import { describe, expect, it } from 'vitest';
import {
  A4, DISTANCIA_MARCA, MARGEN, SEPARACION, TAMANOS, capacidad, formaDerecha, maquetar, marcasDeCorte, recorte,
  rejillaPara, resolucion, tamano, type Colocacion, type Hoja, type Pedido,
} from '../src/imprimir/maqueta';
import { Pagina, crearPdf } from '../src/imprimir/pdf';

const pedido = (tamanoId: string, copias: number, horizontal = false, fotoId = 'a'): Pedido =>
  ({ fotoId, tamanoId, copias, horizontal });

describe('cuántas caben en un A4', () => {
  const esperadas: Record<string, number> = {
    dni: 48, visado: 28, '6x9': 9, polaroid: 4, '9x13': 4, '10x15': 2, '13x18': 2, '15x20': 1, '18x24': 1, '20x25': 1,
  };
  for (const t of TAMANOS) {
    it(t.nombre, () => expect(capacidad(rejillaPara(t))).toBe(esperadas[t.id]));
  }
});

describe('colocación', () => {
  const todas = TAMANOS.flatMap((t) => maquetar([pedido(t.id, 60), pedido(t.id, 7, true, 'b')]));

  it('el tamaño en el papel es exactamente el elegido', () => {
    for (const c of todas.flatMap((h) => h.colocaciones)) {
      const t = tamano(c.tamanoId);
      expect([c.ancho, c.alto].sort((a, b) => a - b)).toEqual([t.ancho, t.alto]);
    }
  });

  it('nada se acerca al borde del papel a menos del margen', () => {
    for (const c of todas.flatMap((h) => h.colocaciones)) {
      expect(c.x).toBeGreaterThanOrEqual(MARGEN - 1e-9);
      expect(c.y).toBeGreaterThanOrEqual(MARGEN - 1e-9);
      expect(c.x + c.ancho).toBeLessThanOrEqual(A4.ancho - MARGEN + 1e-9);
      expect(c.y + c.alto).toBeLessThanOrEqual(A4.alto - MARGEN + 1e-9);
    }
  });

  it('entre fotos queda siempre el hueco para cortar', () => {
    for (const hoja of todas) {
      const cs = hoja.colocaciones;
      for (const [i, a] of cs.entries()) {
        for (const b of cs.slice(i + 1)) {
          const separadas =
            a.x + a.ancho + SEPARACION <= b.x + 1e-9 || b.x + b.ancho + SEPARACION <= a.x + 1e-9 ||
            a.y + a.alto + SEPARACION <= b.y + 1e-9 || b.y + b.alto + SEPARACION <= a.y + 1e-9;
          expect(separadas).toBe(true);
        }
      }
    }
  });

  it('reparte las copias en las hojas necesarias', () => {
    const hojas = maquetar([pedido('10x15', 3), pedido('9x13', 2, false, 'b'), pedido('10x15', 2, true, 'c')]);
    // Dos hojas llenas de 10×15 y, en la tercera, la 10×15 que sobra con las dos 9×13.
    expect(hojas.map((h) => [h.tamanos, h.colocaciones.length])).toEqual([
      [['10x15'], 2], [['10x15'], 2], [['10x15', '9x13'], 3],
    ]);
    expect(hojas.flatMap((h) => h.colocaciones).map((c) => c.fotoId).sort()).toEqual(['a', 'a', 'a', 'b', 'b', 'c', 'c']);
  });

  it('gira solo las fotos que no tienen la orientación del hueco', () => {
    // 10×15: el hueco va tumbado (dos de 15×10 una encima de otra).
    const [hoja] = maquetar([pedido('10x15', 1, true), pedido('10x15', 1, false, 'b')]);
    expect(hoja!.colocaciones.map((c) => [c.ancho, c.alto, c.girada])).toEqual([[150, 100, false], [150, 100, true]]);
  });

  it('sin copias no hay hojas', () => expect(maquetar([pedido('10x15', 0)])).toEqual([]));
});

describe('Polaroid', () => {
  const [hoja] = maquetar([pedido('polaroid', 3, true), pedido('polaroid', 1, false, 'b')]);

  it('mide 88 × 107 mm, siempre de pie, con la foto cuadrada de 79 mm', () => {
    for (const c of hoja!.colocaciones) {
      expect([c.ancho, c.alto]).toEqual([88, 107]);
      expect(c.foto).toEqual({ x: c.x + 4.5, y: c.y + 6, ancho: 79, alto: 79 });
      expect(c.girada).toBe(false); // la foto cuadrada nunca se gira, aunque sea horizontal
    }
  });

  it('el editor la enseña cuadrada', () => expect(formaDerecha(tamano('polaroid'), true)).toEqual({ ancho: 79, alto: 79 }));
});

/** Generador pseudoaleatorio con semilla: las pruebas salen siempre iguales. */
function azar(semilla: number) {
  return () => ((semilla = (semilla * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
}

describe('hojas mezcladas', () => {
  const casos: Pedido[][] = [];
  const r = azar(7);
  for (let k = 0; k < 150; k++) {
    const n = 1 + Math.floor(r() * 5);
    casos.push(Array.from({ length: n }, (_, i) => pedido(
      TAMANOS[Math.floor(r() * TAMANOS.length)]!.id, 1 + Math.floor(r() * 7), r() < 0.5, `f${i}`)));
  }
  const separadas = (ps: Pedido[]) => {
    const n = new Map<string, number>();
    for (const p of ps) n.set(p.tamanoId, (n.get(p.tamanoId) ?? 0) + p.copias);
    return [...n].reduce((s, [id, c]) => s + Math.ceil(c / capacidad(rejillaPara(tamano(id)))), 0);
  };
  const comprobar = (hoja: Hoja) => {
    const cs = hoja.colocaciones;
    for (const [i, a] of cs.entries()) {
      const t = tamano(a.tamanoId);
      expect([a.ancho, a.alto].sort((x, y) => x - y)).toEqual([t.ancho, t.alto]);
      if (t.marco) expect(a.alto).toBe(t.alto);
      expect(a.x).toBeGreaterThanOrEqual(MARGEN - 1e-9);
      expect(a.y).toBeGreaterThanOrEqual(MARGEN - 1e-9);
      expect(a.x + a.ancho).toBeLessThanOrEqual(A4.ancho - MARGEN + 1e-9);
      expect(a.y + a.alto).toBeLessThanOrEqual(A4.alto - MARGEN + 1e-9);
      for (const b of cs.slice(i + 1)) {
        expect(a.x + a.ancho + SEPARACION <= b.x + 1e-9 || b.x + b.ancho + SEPARACION <= a.x + 1e-9 ||
          a.y + a.alto + SEPARACION <= b.y + 1e-9 || b.y + b.alto + SEPARACION <= a.y + 1e-9).toBe(true);
      }
    }
  };

  it('no se pisan, respetan márgenes y medidas, y nunca gastan más hojas', () => {
    for (const ps of casos) {
      const hojas = maquetar(ps);
      hojas.forEach(comprobar);
      expect(hojas.flatMap((h) => h.colocaciones).length).toBe(ps.reduce((s, p) => s + p.copias, 0));
      expect(hojas.length).toBeLessThanOrEqual(separadas(ps));
    }
  });

  it('alguna vez ahorran papel', () => {
    expect(casos.some((ps) => maquetar(ps).length < separadas(ps))).toBe(true);
  });
});

describe('líneas de corte', () => {
  const tocaFoto = (s: { x1: number; y1: number; x2: number; y2: number }, c: Colocacion) => {
    const d = DISTANCIA_MARCA - 1e-6;
    return Math.max(s.x1, s.x2) > c.x - d && Math.min(s.x1, s.x2) < c.x + c.ancho + d &&
      Math.max(s.y1, s.y2) > c.y - d && Math.min(s.y1, s.y2) < c.y + c.alto + d;
  };

  for (const t of TAMANOS) {
    it(`no tocan ninguna foto (${t.nombre})`, () => {
      const [hoja] = maquetar([pedido(t.id, 100)]);
      const marcas = marcasDeCorte(hoja!.colocaciones);
      expect(marcas.length).toBeGreaterThan(0);
      for (const s of marcas) for (const c of hoja!.colocaciones) expect(tocaFoto(s, c)).toBe(false);
    });
  }

  it('tampoco tocan nada en las hojas mezcladas', () => {
    const r = azar(3);
    for (let k = 0; k < 60; k++) {
      const ps = Array.from({ length: 4 }, (_, i) =>
        pedido(TAMANOS[Math.floor(r() * TAMANOS.length)]!.id, 1 + Math.floor(r() * 4), r() < 0.5, `f${i}`));
      for (const hoja of maquetar(ps)) {
        for (const s of marcasDeCorte(hoja.colocaciones)) for (const c of hoja.colocaciones) expect(tocaFoto(s, c)).toBe(false);
      }
    }
  });

  it('cada borde de cada foto tiene su línea, alineada con el borde', () => {
    const [hoja] = maquetar([pedido('9x13', 4)]);
    const marcas = marcasDeCorte(hoja!.colocaciones);
    for (const c of hoja!.colocaciones) {
      for (const x of [c.x, c.x + c.ancho]) expect(marcas.some((s) => s.x1 === x && s.x2 === x)).toBe(true);
      for (const y of [c.y, c.y + c.alto]) expect(marcas.some((s) => s.y1 === y && s.y2 === y)).toBe(true);
    }
  });
});

describe('encuadre', () => {
  it('al recortar, 0 y 1 llevan a cada extremo', () => {
    // Foto 3000 × 2000 en un hueco cuadrado: se ven 2000 × 2000.
    expect(recorte(3000, 2000, 100, 100, { ajuste: 'rellenar', x: 0, y: 0.5 }).sx).toBe(0);
    expect(recorte(3000, 2000, 100, 100, { ajuste: 'rellenar', x: 1, y: 0.5 }).sx).toBe(1000);
    expect(recorte(3000, 2000, 100, 100, { ajuste: 'rellenar', x: 0.5, y: 0.5 }).sx).toBe(500);
  });

  it('la foto entera cabe centrada, con blanco arriba y abajo', () => {
    const r = recorte(3000, 2000, 150, 150, { ajuste: 'entera', x: 0, y: 0 });
    expect([r.sw, r.sh, r.dx, r.dy, r.dw, r.dh]).toEqual([3000, 2000, 0, 25, 150, 100]);
  });
});

describe('resolución', () => {
  it('3000 px en 10 cm son 762 ppp', () => expect(Math.round(resolucion(3000, 4500, 100, 150))).toBe(762));
  it('manda el lado más justo', () => expect(Math.round(resolucion(1000, 3000, 100, 150))).toBe(254));
});

describe('PDF', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const hacer = () => {
    const p = new Pagina();
    p.imagen(0, 30, 48.5, 150, 100);
    p.lineas([{ x1: 10, y1: 20, x2: 10, y2: 25 }], 0.1, 0.4);
    p.texto(10, 290, 9, 'Comprobación (10 × 15)');
    return new TextDecoder('latin1').decode(crearPdf([{ jpeg, ancho: 1772, alto: 1181 }], [p, new Pagina()]));
  };

  it('las páginas son A4 exacto', () => {
    const pdf = hacer();
    expect(pdf.match(/\/MediaBox \[0 0 595\.2756 841\.8898\]/g)).toHaveLength(2);
  });

  it('pide imprimir a tamaño real', () => expect(hacer()).toContain('/PrintScaling /None'));

  it('la foto mide en puntos exactamente sus milímetros', () => {
    // 150 mm = 425,1969 pt; 100 mm = 283,4646 pt; arriba a 48,5 mm → abajo a 148,5 mm = 420,9449 pt.
    expect(hacer()).toContain('q 425.1969 0 0 283.4646 85.0394 420.9449 cm /Im0 Do Q');
  });

  it('la tabla de referencias apunta a cada objeto', () => {
    const pdf = hacer();
    const inicio = Number(/startxref\n(\d+)/.exec(pdf)![1]);
    const filas = pdf.slice(inicio).split('\n').slice(3).filter((l) => / n $/.test(l));
    filas.forEach((fila, i) => expect(pdf.slice(Number(fila.slice(0, 10)))).toMatch(new RegExp(`^${i + 1} 0 obj`)));
    expect(filas.length).toBe(Number(/\/Size (\d+)/.exec(pdf)![1]) - 1);
  });

  it('escribe los acentos en WinAnsi', () => expect(hacer()).toContain('(Comprobaci\\363n \\(10 \\327 15\\))'));
});
