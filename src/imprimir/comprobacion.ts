/** Hoja para comprobar que la impresora no reduce ni amplía: un rectángulo de 15 × 10 cm y una regla. */
import { Pagina } from './pdf';

export function paginaDeComprobacion(): Pagina {
  const p = new Pagina();
  const x = 30, y = 40, ancho = 150, alto = 100;
  p.texto(x, 22, 16, 'Comprobación de medidas');
  p.texto(x, 30, 10, 'Imprímela en A4 con escala 100 % (tamaño real) y mide con una regla.', 0.3);
  p.rectangulo(x, y, ancho, alto, 0.3, 0);
  p.texto(x + 4, y + 9, 11, 'Este rectángulo mide 15 × 10 cm.');
  p.texto(x + 4, y + 15, 9, 'Mide los dos lados: deben dar exactamente 15 cm y 10 cm.', 0.3);

  // Regla de 18 cm con marcas cada milímetro.
  const ry = 175;
  const marcas = [];
  for (let mm = 0; mm <= 180; mm++) {
    const largo = mm % 10 === 0 ? 6 : mm % 5 === 0 ? 4 : 2;
    marcas.push({ x1: 15 + mm, y1: ry, x2: 15 + mm, y2: ry + largo });
  }
  p.lineas([{ x1: 15, y1: ry, x2: 195, y2: ry }], 0.2, 0);
  p.lineas(marcas, 0.12, 0);
  for (let cm = 0; cm <= 18; cm++) p.texto(15 + cm * 10 - (cm >= 10 ? 1.6 : 0.8), ry + 10, 7, String(cm));
  p.texto(15, ry + 17, 9, 'Regla de 18 cm: pon el 0 de tu regla en el 0 de esta.', 0.3);

  p.texto(x, 215, 11, 'Si mide menos (por ejemplo 14,4 cm en vez de 15):');
  p.texto(x, 221, 10, 'la impresora está reduciendo la hoja. Al imprimir, elige «Tamaño real» o', 0.3);
  p.texto(x, 226, 10, '«Escala 100 %» y quita «Ajustar a la página» o «Ajustar al área imprimible».', 0.3);
  p.texto(x, 236, 11, 'Si coincide:');
  p.texto(x, 242, 10, 'imprime tus fotos con esos mismos ajustes y saldrán a su tamaño.', 0.3);
  return p;
}
