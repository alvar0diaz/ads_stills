import { describe, expect, it } from 'vitest';
import {
  A4, DISTANCIA_MARCA, MARGEN, SEPARACION, TAMANOS, capacidad, maquetar, marcasDeCorte, rejillaPara,
  resolucion, tamano, type Colocacion, type Pedido,
} from '../src/imprimir/maqueta';
import { Pagina, crearPdf } from '../src/imprimir/pdf';

const pedido = (tamanoId: string, copias: number, horizontal = false, fotoId = 'a'): Pedido =>
  ({ fotoId, tamanoId, copias, horizontal });

describe('cuántas caben en un A4', () => {
  const esperadas: Record<string, number> = {
    dni: 48, visado: 28, '6x9': 9, '9x13': 4, '10x15': 2, '13x18': 2, '15x20': 1, '18x24': 1, '20x25': 1,
  };
  for (const t of TAMANOS) {
    it(t.nombre, () => expect(capacidad(rejillaPara(t))).toBe(esperadas[t.id]));
  }
});

describe('colocación', () => {
  const todas = TAMANOS.flatMap((t) => maquetar([pedido(t.id, 60), pedido(t.id, 7, true, 'b')]));

  it('el tamaño en el papel es exactamente el elegido', () => {
    for (const hoja of todas) {
      const t = tamano(hoja.tamanoId);
      for (const c of hoja.colocaciones) {
        expect([c.ancho, c.alto].sort((a, b) => a - b)).toEqual([t.ancho, t.alto]);
      }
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
    expect(hojas.map((h) => [h.tamanoId, h.colocaciones.length])).toEqual([
      ['10x15', 2], ['10x15', 2], ['10x15', 1], ['9x13', 2],
    ]);
    expect(hojas.flatMap((h) => h.colocaciones).map((c) => c.fotoId)).toEqual(['a', 'a', 'a', 'c', 'c', 'b', 'b']);
  });

  it('gira solo las fotos que no tienen la orientación del hueco', () => {
    // 10×15: el hueco va tumbado (dos de 15×10 una encima de otra).
    const [hoja] = maquetar([pedido('10x15', 1, true), pedido('10x15', 1, false, 'b')]);
    expect(hoja!.colocaciones.map((c) => [c.ancho, c.alto, c.girada])).toEqual([[150, 100, false], [150, 100, true]]);
  });

  it('sin copias no hay hojas', () => expect(maquetar([pedido('10x15', 0)])).toEqual([]));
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

  it('cada borde de cada foto tiene su línea, alineada con el borde', () => {
    const [hoja] = maquetar([pedido('9x13', 4)]);
    const marcas = marcasDeCorte(hoja!.colocaciones);
    for (const c of hoja!.colocaciones) {
      for (const x of [c.x, c.x + c.ancho]) expect(marcas.some((s) => s.x1 === x && s.x2 === x)).toBe(true);
      for (const y of [c.y, c.y + c.alto]) expect(marcas.some((s) => s.y1 === y && s.y2 === y)).toBe(true);
    }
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
