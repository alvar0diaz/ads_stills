/**
 * Lo que se recuerda de «Imprimir» entre visitas: las fotos (en su propia base
 * de datos) y, de cada una, el tamaño, las copias y el encuadre.
 */
import { ENCUADRE_INICIAL, TAMANOS, TAMANO_INICIAL, type Encuadre } from './maqueta';

export const BASE_DE_DATOS = 'ads_stills_imprimir';
export const MAX_COPIAS = 99;

export interface FotoGuardada {
  id: string;
  nombre: string;
  ancho: number;
  alto: number;
  tamanoId: string;
  copias: number;
  encuadre: Encuadre;
}

export interface Trabajo {
  /** `photos` porque así lo espera el almacén del borrador (draft.ts). */
  photos: FotoGuardada[];
  tamanoTodas: string;
}

const tamanoValido = (id: unknown) => (typeof id === 'string' && TAMANOS.some((t) => t.id === id) ? id : TAMANO_INICIAL);
const numero = (v: unknown, defecto: number) => (typeof v === 'number' && Number.isFinite(v) ? v : defecto);
const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * Lo guardado puede venir de una versión anterior o estar dañado: se toma lo
 * que tenga sentido y lo demás vuelve a su valor inicial. Las fotos sin
 * imagen guardada se descartan.
 */
export function leerTrabajo(crudo: unknown, conImagen: (id: string) => boolean): Trabajo {
  const t = (crudo ?? {}) as Partial<Record<keyof Trabajo, unknown>>;
  const lista = Array.isArray(t.photos) ? t.photos : [];
  const photos: FotoGuardada[] = [];
  for (const f of lista as Partial<Record<keyof FotoGuardada, unknown>>[]) {
    if (!f || typeof f.id !== 'string' || !conImagen(f.id)) continue;
    const e = (f.encuadre ?? {}) as Partial<Record<keyof Encuadre, unknown>>;
    photos.push({
      id: f.id,
      nombre: typeof f.nombre === 'string' ? f.nombre : 'foto',
      ancho: Math.max(1, numero(f.ancho, 1)),
      alto: Math.max(1, numero(f.alto, 1)),
      tamanoId: tamanoValido(f.tamanoId),
      copias: entre(Math.round(numero(f.copias, 1)), 1, MAX_COPIAS),
      encuadre: {
        ajuste: e.ajuste === 'entera' ? 'entera' : 'rellenar',
        x: entre(numero(e.x, ENCUADRE_INICIAL.x), 0, 1),
        y: entre(numero(e.y, ENCUADRE_INICIAL.y), 0, 1),
      },
    });
  }
  return { photos, tamanoTodas: tamanoValido(t.tamanoTodas) };
}
