import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { DraftStore, type DraftImage } from '../src/draft';
import { crearPdf, Pagina } from '../src/imprimir/pdf';
import { BASE_DE_DATOS, leerTrabajo, type Trabajo } from '../src/imprimir/trabajo';

const foto = (id: string, extra: object = {}) => ({
  id, nombre: `${id}.jpg`, ancho: 3000, alto: 2000, tamanoId: 'polaroid', copias: 3,
  encuadre: { ajuste: 'rellenar' as const, x: 0.2, y: 0.8 }, ...extra,
});
const todas = () => true;

describe('leer el trabajo guardado', () => {
  it('deja igual lo que está bien', () => {
    const t: Trabajo = { photos: [foto('a'), foto('b', { encuadre: { ajuste: 'entera', x: 0.5, y: 0.5 } })], tamanoTodas: '9x13' };
    expect(leerTrabajo(t, todas)).toEqual(t);
  });

  it('vacío o dañado, empieza de cero', () => {
    expect(leerTrabajo(undefined, todas)).toEqual({ photos: [], tamanoTodas: '10x15' });
    expect(leerTrabajo('basura', todas)).toEqual({ photos: [], tamanoTodas: '10x15' });
  });

  it('corrige valores imposibles', () => {
    const [f] = leerTrabajo({ photos: [foto('a', { tamanoId: 'a3', copias: 500, encuadre: { ajuste: 'x', x: 9, y: -1 } })] }, todas).photos;
    expect(f).toMatchObject({ tamanoId: '10x15', copias: 99, encuadre: { ajuste: 'rellenar', x: 1, y: 0 } });
  });

  it('descarta las fotos cuya imagen no está', () => {
    const t = leerTrabajo({ photos: [foto('a'), foto('b')] }, (id) => id === 'b');
    expect(t.photos.map((f) => f.id)).toEqual(['b']);
  });
});

describe('almacén de «Imprimir»', () => {
  const imagen = async (id: string): Promise<DraftImage> => ({ id, full: new Uint8Array([7]).buffer, thumb: new Uint8Array([8]).buffer });

  it('sobrevive a cerrar la página y no se mezcla con el borrador de la publicación', async () => {
    const factory = new IDBFactory();
    const t: Trabajo = { photos: [foto('a')], tamanoTodas: 'polaroid' };
    await new DraftStore<Trabajo>(() => factory, BASE_DE_DATOS).save(t, imagen);
    const leido = (await new DraftStore<Trabajo>(() => factory, BASE_DE_DATOS).load())!;
    expect(leerTrabajo(leido.state, (id) => leido.images.has(id))).toEqual(t);
    expect(await new DraftStore(() => factory).load()).toBeNull();
  });
});

describe('PDF', () => {
  it('lleva el título que verá la cola de impresión', () => {
    const pdf = new TextDecoder('latin1').decode(crearPdf([], [new Pagina()], 'Fotos para imprimir: 2 hojas A4'));
    expect(pdf).toContain('/Title (Fotos para imprimir: 2 hojas A4)');
    expect(pdf).toMatch(/trailer\n<< \/Size \d+ \/Root 1 0 R \/Info \d+ 0 R >>/);
  });
});
