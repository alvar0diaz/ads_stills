/**
 * PDF mínimo escrito a mano: páginas A4 exactas con fotos JPEG, líneas y algo
 * de texto. Sin bibliotecas: así las medidas son exactamente las que se piden
 * (1 mm = 72 / 25,4 puntos) y nada se reescala por el camino.
 */
import { A4, type Segmento } from './maqueta';

export const PUNTOS_POR_MM = 72 / 25.4;
const pt = (mm: number) => mm * PUNTOS_POR_MM;
/** Cuatro decimales en puntos: menos de una milésima de milímetro. */
const n = (v: number) => {
  const s = (Math.round(v * 10000) / 10000).toFixed(4).replace(/\.?0+$/, '');
  return s === '-0' ? '0' : s;
};

export interface ImagenPdf {
  /** JPEG en RGB. */
  jpeg: Uint8Array;
  ancho: number;
  alto: number;
}

/** Contenido de una página en milímetros, con el origen arriba a la izquierda. */
export class Pagina {
  readonly imagenes = new Set<number>();
  private partes: string[] = [];
  usaTexto = false;

  /** Coloca la imagen número `indice` ocupando exactamente el rectángulo dado. */
  imagen(indice: number, x: number, y: number, ancho: number, alto: number): void {
    this.imagenes.add(indice);
    const bajo = A4.alto - y - alto;
    this.partes.push(`q ${n(pt(ancho))} 0 0 ${n(pt(alto))} ${n(pt(x))} ${n(pt(bajo))} cm /Im${indice} Do Q`);
  }

  /** Grosor en mm; gris de 0 (negro) a 1 (blanco). */
  lineas(segmentos: readonly Segmento[], grosor: number, gris: number): void {
    if (!segmentos.length) return;
    const trazos = segmentos.map((s) =>
      `${n(pt(s.x1))} ${n(pt(A4.alto - s.y1))} m ${n(pt(s.x2))} ${n(pt(A4.alto - s.y2))} l`);
    this.partes.push(`q ${n(pt(grosor))} w 0 J ${n(gris)} G`, ...trazos, 'S Q');
  }

  rectangulo(x: number, y: number, ancho: number, alto: number, grosor: number, gris: number): void {
    this.partes.push(`q ${n(pt(grosor))} w ${n(gris)} G ${n(pt(x))} ${n(pt(A4.alto - y - alto))} ${n(pt(ancho))} ${n(pt(alto))} re S Q`);
  }

  /** Texto en Helvetica; `y` es la línea base. Tamaño en puntos. */
  texto(x: number, y: number, tamano: number, contenido: string, gris = 0): void {
    this.usaTexto = true;
    this.partes.push(`BT /F1 ${n(tamano)} Tf ${n(gris)} g ${n(pt(x))} ${n(pt(A4.alto - y))} Td (${cadena(contenido)}) Tj ET`);
  }

  get contenido(): string {
    return this.partes.join('\n');
  }
}

/** Texto en WinAnsi (vale para el español) con los caracteres especiales escapados. */
function cadena(texto: string): string {
  let salida = '';
  for (const c of texto) {
    const code = c.codePointAt(0)!;
    if (c === '(' || c === ')' || c === '\\') salida += '\\' + c;
    else if (code >= 32 && code < 127) salida += c;
    else if (code >= 160 && code < 256) salida += '\\' + code.toString(8).padStart(3, '0');
    else if (c === '×') salida += '\\327';
    else if (c === '–' || c === '—') salida += '\\226';
    else salida += '?';
  }
  return salida;
}

const ascii = (s: string) => {
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i) & 0xff;
  return bytes;
};

/** `titulo` es el nombre que enseñan el visor y la cola de impresión. */
export function crearPdf(imagenes: readonly ImagenPdf[], paginas: readonly Pagina[], titulo?: string): Uint8Array {
  const partes: Uint8Array[] = [];
  const posiciones: number[] = [];
  let largo = 0;
  const escribir = (p: Uint8Array | string) => {
    const bytes = typeof p === 'string' ? ascii(p) : p;
    partes.push(bytes);
    largo += bytes.length;
  };

  // Números de objeto: 1 catálogo, 2 árbol de páginas, 3 fuente, luego imágenes y páginas.
  const primeraImagen = 4;
  const primeraPagina = primeraImagen + imagenes.length;
  const numPagina = (i: number) => primeraPagina + i * 2;
  const info = primeraPagina + paginas.length * 2;
  const total = info + 1;

  const objeto = (num: number, cuerpo: string, flujo?: Uint8Array) => {
    posiciones[num] = largo;
    escribir(`${num} 0 obj\n${cuerpo}\n`);
    if (flujo) {
      escribir('stream\n');
      escribir(flujo);
      escribir('\nendstream\n');
    }
    escribir('endobj\n');
  };

  escribir('%PDF-1.4\n');
  escribir(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // marca binaria

  // PrintScaling /None pide al visor que imprima a tamaño real, sin ajustar a la página.
  objeto(1, '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None /PickTrayByPDFSize true >> >>');
  const kids = paginas.map((_, i) => `${numPagina(i)} 0 R`).join(' ');
  objeto(2, `<< /Type /Pages /Kids [${kids}] /Count ${paginas.length} >>`);
  objeto(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');

  imagenes.forEach((img, i) => {
    objeto(primeraImagen + i,
      `<< /Type /XObject /Subtype /Image /Width ${img.ancho} /Height ${img.alto} /ColorSpace /DeviceRGB ` +
      `/BitsPerComponent 8 /Filter /DCTDecode /Length ${img.jpeg.length} >>`, img.jpeg);
  });

  const caja = `[0 0 ${n(pt(A4.ancho))} ${n(pt(A4.alto))}]`;
  paginas.forEach((pagina, i) => {
    const xobjetos = [...pagina.imagenes].map((k) => `/Im${k} ${primeraImagen + k} 0 R`).join(' ');
    const recursos = `<< ${pagina.usaTexto ? '/Font << /F1 3 0 R >> ' : ''}${xobjetos ? `/XObject << ${xobjetos} >> ` : ''}>>`;
    objeto(numPagina(i),
      `<< /Type /Page /Parent 2 0 R /MediaBox ${caja} /CropBox ${caja} /Resources ${recursos} /Contents ${numPagina(i) + 1} 0 R >>`);
    const contenido = ascii(pagina.contenido);
    objeto(numPagina(i) + 1, `<< /Length ${contenido.length} >>`, contenido);
  });

  objeto(info, `<< /Title (${cadena(titulo ?? 'Fotos para imprimir')}) /Creator (ads_stills) /Producer (ads_stills) >>`);

  const inicioXref = largo;
  let xref = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let num = 1; num < total; num++) xref += `${String(posiciones[num]).padStart(10, '0')} 00000 n \n`;
  escribir(xref);
  escribir(`trailer\n<< /Size ${total} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`);

  const salida = new Uint8Array(largo);
  let desde = 0;
  for (const p of partes) {
    salida.set(p, desde);
    desde += p.length;
  }
  return salida;
}
