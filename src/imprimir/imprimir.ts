/** Pantalla «Imprimir»: fotos a su tamaño real en hojas A4, listas para cortar. */
import '../style.css';
import './imprimir.css';
import { Autosave } from '../autosave';
import { DraftStore, type DraftImage } from '../draft';
import { decode, fitWithin, openError, release, scaled, toJpeg } from '../images';
import { canShareFiles, prefersShare, shareFiles } from '../share';
import {
  A4, ENCUADRE_INICIAL, RESOLUCION_MINIMA, TAMANOS, TAMANO_INICIAL, capacidad, formaDerecha, maquetar, marcasDeCorte,
  mmAPx, recorte, rejillaPara, resolucion, tamano, type Caja, type Colocacion, type Encuadre, type Hoja,
} from './maqueta';
import { paginaDeComprobacion } from './comprobacion';
import { Pagina, crearPdf, type ImagenPdf } from './pdf';
import { BASE_DE_DATOS, MAX_COPIAS, leerTrabajo, type Trabajo } from './trabajo';

/** Las fotos se guardan con este lado mayor: de sobra para 20 × 25 cm a 300 ppp. */
const LADO_TRABAJO = 3200;
const LADO_MINIATURA = 360;
const MAX_FOTOS = 40;
/** Gris de las líneas de corte en el papel y su grosor en mm. */
const GRIS_CORTE = 0.35;
const GROSOR_CORTE = 0.12;

interface Foto {
  id: string;
  nombre: string;
  blob: Blob;
  miniatura: HTMLCanvasElement;
  ancho: number;
  alto: number;
  tamanoId: string;
  copias: number;
  encuadre: Encuadre;
}

const porId = <T extends HTMLElement>(id: string) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Falta #${id}`);
  return el as T;
};

const archivos = porId<HTMLInputElement>('archivos');
const paraTodas = porId('paraTodas');
const tamanoTodas = porId<HTMLSelectElement>('tamanoTodas');
const copiasTodas = porId<HTMLOutputElement>('copiasTodas');
const listaPedidos = porId<HTMLUListElement>('pedidos');
const estadoCarga = porId('estadoCarga');
const errores = porId<HTMLUListElement>('errores');
const resumen = porId('resumen');
const hojasEl = porId('hojas');
const preparar = porId<HTMLButtonElement>('preparar');
const progreso = porId<HTMLProgressElement>('progreso');
const estado = porId('estado');
const listo = porId('listo');
const botonImprimir = porId<HTMLButtonElement>('imprimir');
const botonGuardar = porId<HTMLButtonElement>('guardar');
const quitarTodas = porId<HTMLButtonElement>('quitarTodas');
const errorGuardado = porId('errorGuardado');

let fotos: Foto[] = [];
let cargando = 0;
let preparando = false;
/** Cambia con cada cambio: un PDF a medio hacer de antes se abandona. */
let version = 0;
let urlPdf: string | null = null;

const nuevoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/* ---------- Tamaños ---------- */

function opcionesDeTamano(select: HTMLSelectElement, elegido: string): void {
  select.replaceChildren(...TAMANOS.map((t) => {
    const o = document.createElement('option');
    o.value = t.id;
    o.textContent = t.nombre;
    o.selected = t.id === elegido;
    return o;
  }));
}

/* ---------- Cargar fotos ---------- */

async function cargar(archivo: File): Promise<Foto> {
  const imagen = await decode(archivo);
  const medida = fitWithin(imagen.naturalWidth, imagen.naturalHeight, LADO_TRABAJO);
  const trabajo = scaled(imagen, medida);
  try {
    const blob = await toJpeg(trabajo, 0.95);
    const miniatura = scaled(trabajo, fitWithin(medida.width, medida.height, LADO_MINIATURA));
    return {
      id: nuevoId(), nombre: archivo.name, blob, miniatura, ancho: medida.width, alto: medida.height,
      tamanoId: tamanoTodas.value || TAMANO_INICIAL, copias: 1, encuadre: { ...ENCUADRE_INICIAL },
    };
  } finally {
    release(trabajo);
  }
}

/* ---------- Recordar el trabajo ---------- */

const almacen = new DraftStore<Trabajo>(() => indexedDB, BASE_DE_DATOS);
let restaurando = true;
/** Se enseña hasta el primer cambio. */
let avisoRecuperado = '';

function trabajoActual(): Trabajo {
  return {
    photos: fotos.map(({ id, nombre, ancho, alto, tamanoId, copias, encuadre }) =>
      ({ id, nombre, ancho, alto, tamanoId, copias, encuadre: { ...encuadre } })),
    tamanoTodas: tamanoTodas.value,
  };
}

async function bytesDe(id: string): Promise<DraftImage> {
  const foto = fotos.find((f) => f.id === id);
  if (!foto) throw new Error(`Falta la foto ${id}`);
  const thumb = await toJpeg(foto.miniatura, 0.9);
  return { id, full: await foto.blob.arrayBuffer(), thumb: await thumb.arrayBuffer() };
}

const autosave = new Autosave(
  () => almacen.save(trabajoActual(), bytesDe),
  (ok) => {
    errorGuardado.hidden = ok;
  },
);

async function restaurar(): Promise<void> {
  try {
    const guardado = await almacen.load();
    if (!guardado) return;
    const trabajo = leerTrabajo(guardado.state, (id) => guardado.images.has(id));
    tamanoTodas.value = trabajo.tamanoTodas;
    const tipo = 'image/jpeg';
    for (const f of trabajo.photos) {
      const imagen = guardado.images.get(f.id)!;
      const pequena = await decode(new Blob([imagen.thumb], { type: tipo }));
      const miniatura = scaled(pequena, { width: pequena.naturalWidth, height: pequena.naturalHeight });
      fotos.push({ ...f, blob: new Blob([imagen.full], { type: tipo }), miniatura });
    }
    if (fotos.length) avisoRecuperado = `Siguen aquí las ${plural(fotos.length, 'foto', 'fotos')} de la última vez.`;
  } catch (error) {
    console.error(error);
    errorGuardado.hidden = false;
  }
}

// Al salir de la app se guarda en el momento, sin esperar.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && !restaurando) void autosave.flush();
});

archivos.onchange = async () => {
  const elegidos = [...(archivos.files ?? [])];
  archivos.value = '';
  if (!elegidos.length) return;
  errores.replaceChildren();
  const sitio = MAX_FOTOS - fotos.length - cargando;
  const fallos: string[] = [];
  if (elegidos.length > sitio) fallos.push(`Caben ${MAX_FOTOS} fotos a la vez: se han dejado fuera ${elegidos.length - Math.max(0, sitio)}.`);
  const tanda = elegidos.slice(0, Math.max(0, sitio));
  cargando += tanda.length;
  pintarEstado();
  for (const archivo of tanda) {
    try {
      fotos.push(await cargar(archivo));
      cambio();
    } catch {
      fallos.push(openError(archivo));
    } finally {
      cargando--;
      pintarEstado();
    }
  }
  errores.replaceChildren(...fallos.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
};

/* ---------- Lista de fotos ---------- */

function paso(etiqueta: string, texto: string, alPulsar: () => void, desactivado: boolean): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = texto;
  b.setAttribute('aria-label', etiqueta);
  b.disabled = desactivado;
  b.onclick = alPulsar;
  return b;
}

function filaDe(foto: Foto, indice: number): HTMLLIElement {
  const li = document.createElement('li');
  li.className = 'fila pedido';

  // La miniatura enseña la copia tal como saldrá; al tocarla se ajusta el encuadre.
  const mini = document.createElement('button');
  mini.type = 'button';
  mini.className = 'mini';
  mini.setAttribute('aria-label', `Encuadre de ${foto.nombre}`);
  mini.title = 'Ajustar el encuadre';
  const lienzoMini = document.createElement('canvas');
  pintarCopia(lienzoMini, foto, foto.miniatura, 120);
  mini.append(lienzoMini);
  mini.onclick = () => abrirEditor(foto);

  const datos = document.createElement('div');
  datos.className = 'datos';
  const nombre = document.createElement('span');
  nombre.className = 'nombre';
  nombre.textContent = foto.nombre;
  const select = document.createElement('select');
  select.setAttribute('aria-label', `Tamaño de la foto ${indice + 1}`);
  opcionesDeTamano(select, foto.tamanoId);
  select.onchange = () => {
    foto.tamanoId = select.value;
    cambio();
  };
  datos.append(nombre, select);

  const t = tamano(foto.tamanoId);
  const forma = formaDerecha(t, horizontal(foto));
  const ppp = resolucion(foto.ancho, foto.alto, forma.ancho, forma.alto);
  if (foto.encuadre.ajuste === 'rellenar' && ppp < RESOLUCION_MINIMA) {
    const aviso = document.createElement('small');
    aviso.className = 'aviso';
    aviso.textContent = `Tiene poca resolución para ${t.nombre}: puede salir algo borrosa.`;
    datos.append(aviso);
  }
  if (t.nota) {
    const nota = document.createElement('small');
    nota.textContent = t.nota;
    datos.append(nota);
  }

  const pasos = document.createElement('div');
  pasos.className = 'pasos';
  pasos.setAttribute('role', 'group');
  pasos.setAttribute('aria-label', `Copias de la foto ${indice + 1}`);
  const cifra = document.createElement('output');
  cifra.textContent = String(foto.copias);
  cifra.setAttribute('aria-label', plural(foto.copias, 'copia', 'copias'));
  pasos.append(
    paso('Una copia menos', '−', () => { foto.copias--; cambio(); }, foto.copias <= 1),
    cifra,
    paso('Una copia más', '+', () => { foto.copias++; cambio(); }, foto.copias >= MAX_COPIAS),
  );

  const quitar = paso(`Quitar ${foto.nombre}`, '', () => {
    fotos = fotos.filter((f) => f !== foto);
    cambio();
  }, false);
  quitar.className = 'quitar';
  quitar.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  li.append(mini, datos, pasos, quitar);
  return li;
}

/* ---------- Hojas ---------- */

const horizontal = (f: Foto) => f.ancho > f.alto;

function hojasActuales(): Hoja[] {
  return maquetar(fotos.map((f) => ({ fotoId: f.id, tamanoId: f.tamanoId, copias: f.copias, horizontal: horizontal(f) })));
}

/**
 * Dibuja la foto en su zona (en px del lienzo) con su encuadre. Si va girada,
 * se gira 90° a la derecha para encajar.
 */
function dibujarFoto(ctx: CanvasRenderingContext2D, imagen: CanvasImageSource, iw: number, ih: number,
  zona: Caja, girada: boolean, encuadre: Encuadre): void {
  ctx.save();
  ctx.translate(zona.x, zona.y);
  let w = zona.ancho, h = zona.alto;
  if (girada) {
    ctx.translate(zona.ancho, 0);
    ctx.rotate(Math.PI / 2);
    [w, h] = [zona.alto, zona.ancho];
  }
  const r = recorte(iw, ih, w, h, encuadre);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(imagen, r.sx, r.sy, r.sw, r.sh, r.dx, r.dy, r.dw, r.dh);
  ctx.restore();
}

const escalar = (c: Caja, k: number, dx = 0, dy = 0): Caja => ({ x: (c.x - dx) * k, y: (c.y - dy) * k, ancho: c.ancho * k, alto: c.alto * k });

/** Copia derecha y sola (con su marco, si lo tiene) para la miniatura y el editor. */
function copiaDerecha(foto: Foto): { exterior: { ancho: number; alto: number }; zona: Caja } {
  const t = tamano(foto.tamanoId);
  const forma = formaDerecha(t, horizontal(foto));
  if (!t.marco) return { exterior: forma, zona: { x: 0, y: 0, ...forma } };
  return { exterior: { ancho: t.ancho, alto: t.alto }, zona: { x: t.marco.lados, y: t.marco.arriba, ...forma } };
}

function pintarCopia(lienzo: HTMLCanvasElement, foto: Foto, imagen: CanvasImageSource & { width: number; height: number },
  lado: number, iw = imagen.width, ih = imagen.height): Caja {
  const { exterior, zona } = copiaDerecha(foto);
  const k = lado / Math.max(exterior.ancho, exterior.alto);
  lienzo.width = Math.round(exterior.ancho * k);
  lienzo.height = Math.round(exterior.alto * k);
  const ctx = lienzo.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  const z = escalar(zona, k);
  dibujarFoto(ctx, imagen, iw, ih, z, false, foto.encuadre);
  return z;
}

function pintarHojas(hojas: Hoja[]): void {
  const porId = new Map(fotos.map((f) => [f.id, f]));
  const escala = Math.min(3, window.devicePixelRatio || 1) * 1.6; // px de lienzo por mm
  hojasEl.replaceChildren(...hojas.map((hoja, i) => {
    const figura = document.createElement('figure');
    figura.className = 'hoja-a4';
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(A4.ancho * escala);
    lienzo.height = Math.round(A4.alto * escala);
    const ctx = lienzo.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    for (const c of hoja.colocaciones) {
      const foto = porId.get(c.fotoId)!;
      const m = foto.miniatura;
      dibujarFoto(ctx, m, m.width, m.height, escalar(c.foto, escala), c.girada, foto.encuadre);
      // Solo en pantalla: el contorno de las copias con marco, que en papel blanco no se vería.
      if (tamano(c.tamanoId).marco) {
        const e = escalar(c, escala);
        ctx.strokeStyle = 'rgb(0 0 0 / .14)';
        ctx.lineWidth = 1;
        ctx.strokeRect(e.x + .5, e.y + .5, e.ancho - 1, e.alto - 1);
      }
    }
    ctx.strokeStyle = '#7a7a7a';
    ctx.lineWidth = Math.max(1, 0.25 * escala);
    ctx.beginPath();
    for (const s of marcasDeCorte(hoja.colocaciones)) {
      ctx.moveTo(s.x1 * escala, s.y1 * escala);
      ctx.lineTo(s.x2 * escala, s.y2 * escala);
    }
    ctx.stroke();
    lienzo.setAttribute('role', 'img');
    const nombres = hoja.tamanos.map((id) => tamano(id).nombre).join(' + ');
    lienzo.setAttribute('aria-label', `Hoja ${i + 1}: ${plural(hoja.colocaciones.length, 'copia', 'copias')} (${nombres})`);
    const pie = document.createElement('figcaption');
    const unico = hoja.tamanos.length === 1 ? tamano(hoja.tamanos[0]!) : null;
    pie.textContent = unico
      ? `Hoja ${i + 1} · ${unico.nombre} · ${hoja.colocaciones.length} de ${capacidad(rejillaPara(unico))}`
      : `Hoja ${i + 1} · ${nombres}`;
    figura.append(lienzo, pie);
    return figura;
  }));
}

/* ---------- Estado general ---------- */

function pintarEstado(): void {
  if (cargando) estadoCarga.textContent = `Abriendo ${plural(cargando, 'foto', 'fotos')}…`;
  else if (avisoRecuperado) estadoCarga.textContent = `${avisoRecuperado} Toca una miniatura para cambiar el encuadre.`;
  else if (!fotos.length) estadoCarga.textContent = 'Elige las fotos y, para cada una, el tamaño y cuántas copias quieres.';
  else estadoCarga.textContent = `${plural(fotos.length, 'foto', 'fotos')}. Toca una miniatura para elegir qué parte se imprime.`;
  preparar.disabled = preparando || cargando > 0 || !fotos.length;
  const hojas = fotos.length ? hojasActuales().length : 0;
  preparar.textContent = hojas > 1 ? `Preparar ${hojas} hojas` : 'Preparar hoja';
  if (!hojas) preparar.textContent = 'Preparar hojas';
}

function cambio(): void {
  version++;
  descartarPdf();
  if (!restaurando) {
    avisoRecuperado = '';
    autosave.schedule();
  }
  quitarTodas.hidden = !fotos.length;

  listaPedidos.hidden = !fotos.length;
  paraTodas.hidden = fotos.length < 2;
  listaPedidos.replaceChildren(...fotos.map(filaDe));
  const iguales = fotos.every((f) => f.copias === fotos[0]?.copias);
  copiasTodas.textContent = iguales && fotos.length ? String(fotos[0]!.copias) : '';

  const hojas = hojasActuales();
  pintarHojas(hojas);
  const copias = fotos.reduce((s, f) => s + f.copias, 0);
  resumen.textContent = fotos.length
    ? `${plural(copias, 'copia', 'copias')} en ${plural(hojas.length, 'hoja A4', 'hojas A4')}.`
    : 'Aquí verás cómo quedan las fotos en cada A4, con las líneas por donde cortar.';
  pintarEstado();
}

quitarTodas.onclick = () => {
  if (!confirm(`¿Quitar ${plural(fotos.length, 'foto', 'las fotos')} de «Imprimir»? Las originales no se tocan.`)) return;
  fotos = [];
  cambio();
};

tamanoTodas.onchange = () => {
  for (const f of fotos) f.tamanoId = tamanoTodas.value;
  cambio();
};
porId<HTMLButtonElement>('menosTodas').onclick = () => {
  for (const f of fotos) f.copias = Math.max(1, f.copias - 1);
  cambio();
};
porId<HTMLButtonElement>('masTodas').onclick = () => {
  for (const f of fotos) f.copias = Math.min(MAX_COPIAS, f.copias + 1);
  cambio();
};

/* ---------- PDF ---------- */

function descartarPdf(): void {
  const habia = !listo.hidden || preparando;
  if (urlPdf) URL.revokeObjectURL(urlPdf);
  urlPdf = null;
  listo.hidden = true;
  botonImprimir.onclick = botonGuardar.onclick = null;
  estado.textContent = habia && fotos.length ? 'Has cambiado algo: prepara las hojas de nuevo.' : '';
}

async function fotoParaPdf(imagen: HTMLImageElement, c: Colocacion, encuadre: Encuadre): Promise<ImagenPdf> {
  const lienzo = document.createElement('canvas');
  lienzo.width = mmAPx(c.foto.ancho);
  lienzo.height = mmAPx(c.foto.alto);
  try {
    const ctx = lienzo.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    dibujarFoto(ctx, imagen, imagen.naturalWidth, imagen.naturalHeight,
      { x: 0, y: 0, ancho: lienzo.width, alto: lienzo.height }, c.girada, encuadre);
    const jpeg = new Uint8Array(await (await toJpeg(lienzo, 0.93)).arrayBuffer());
    return { jpeg, ancho: lienzo.width, alto: lienzo.height };
  } finally {
    release(lienzo);
  }
}

async function crearPdfDeFotos(hojas: Hoja[], alAvanzar: (fraccion: number) => void, sigue: () => boolean): Promise<Blob | null> {
  const porId = new Map(fotos.map((f) => [f.id, f]));
  const imagenes: ImagenPdf[] = [];
  /** Cada foto se prepara una vez por tamaño y giro, aunque tenga muchas copias. */
  const indices = new Map<string, number>();
  const pendientes = hojas.flatMap((h) => h.colocaciones)
    .filter((c, i, todas) => todas.findIndex((o) => clave(o) === clave(c)) === i);

  let hechas = 0;
  // Se agrupan por foto para descodificar cada una solo una vez.
  for (const foto of fotos) {
    const suyas = pendientes.filter((c) => c.fotoId === foto.id);
    if (!suyas.length) continue;
    const imagen = await decode(porId.get(foto.id)!.blob);
    for (const c of suyas) {
      indices.set(clave(c), imagenes.length);
      imagenes.push(await fotoParaPdf(imagen, c, foto.encuadre));
      if (!sigue()) return null;
      alAvanzar(++hechas / pendientes.length);
    }
  }

  const paginas = hojas.map((hoja) => {
    const p = new Pagina();
    for (const c of hoja.colocaciones) p.imagen(indices.get(clave(c))!, c.foto.x, c.foto.y, c.foto.ancho, c.foto.alto);
    p.lineas(marcasDeCorte(hoja.colocaciones), GROSOR_CORTE, GRIS_CORTE);
    return p;
  });
  const titulo = `Fotos para imprimir: ${plural(hojas.length, 'hoja A4', 'hojas A4')}`;
  return new Blob([crearPdf(imagenes, paginas, titulo) as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
}

const clave = (c: Colocacion) => `${c.fotoId}|${c.tamanoId}|${c.girada}`;

const nombrePdf = (base: string) => {
  const d = new Date();
  const fecha = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `${base}_${fecha}.pdf`;
};

/** En iPhone e iPad se abre el menú de compartir (allí está «Imprimir»); en el ordenador, el PDF en otra pestaña. */
function ofrecer(blob: Blob, base: string, avisoListo: string): void {
  const archivo = new File([blob], nombrePdf(base), { type: 'application/pdf' });
  if (urlPdf) URL.revokeObjectURL(urlPdf);
  urlPdf = URL.createObjectURL(archivo);
  const url = urlPdf;
  const compartir = prefersShare(navigator) && canShareFiles([archivo], navigator);

  botonImprimir.textContent = compartir ? 'Imprimir…' : 'Abrir para imprimir';
  botonImprimir.onclick = async () => {
    if (compartir) {
      const r = await shareFiles([archivo], navigator);
      if (r.status === 'shared') estado.textContent = 'Recuerda: A4 y escala 100 % al imprimir.';
      else if (r.status === 'failed') estado.textContent = r.message;
      return;
    }
    const ventana = window.open(url, '_blank');
    estado.textContent = ventana
      ? 'Se ha abierto el PDF en otra pestaña. Imprímelo desde allí (⌘P) con escala 100 %.'
      : 'El navegador ha bloqueado la pestaña nueva. Usa «Guardar PDF» y ábrelo.';
  };
  botonGuardar.onclick = () => {
    const a = document.createElement('a');
    a.href = url;
    a.download = archivo.name;
    document.body.append(a);
    a.click();
    a.remove();
    estado.textContent = `Descarga iniciada: ${archivo.name}.`;
  };
  listo.hidden = false;
  estado.textContent = avisoListo + (compartir ? ' Pulsa «Imprimir…» y elige «Imprimir» en el menú.' : '');
}

preparar.onclick = async () => {
  descartarPdf();
  const mia = ++version;
  const hojas = hojasActuales();
  preparando = true;
  progreso.value = 0;
  progreso.hidden = false;
  pintarEstado();
  estado.textContent = 'Preparando las fotos a 300 ppp…';
  try {
    const pdf = await crearPdfDeFotos(hojas, (f) => { progreso.value = f; }, () => mia === version);
    if (pdf && mia === version) ofrecer(pdf, 'fotos_a4', `${plural(hojas.length, 'hoja lista', 'hojas listas')}.`);
  } catch {
    if (mia === version) estado.textContent = 'No se pudieron preparar las hojas. Cierra otras apps y vuelve a probar, o elige menos fotos.';
  } finally {
    preparando = false;
    progreso.hidden = true;
    pintarEstado();
  }
};

/* ---------- Hoja para comprobar las medidas ---------- */

porId<HTMLButtonElement>('comprobar').onclick = () => {
  descartarPdf();
  version++;
  const pdf = new Blob([crearPdf([], [paginaDeComprobacion()], 'Comprobación de medidas') as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
  ofrecer(pdf, 'comprobar_medidas', 'Hoja de comprobación lista.');
};

/* ---------- Editor de encuadre ---------- */

const editor = porId<HTMLDialogElement>('editor');
const lienzoEditor = porId<HTMLCanvasElement>('editorLienzo');
const botonRellenar = porId<HTMLButtonElement>('ajRellenar');
const botonEntera = porId<HTMLButtonElement>('ajEntera');
const notaEditor = porId('editorNota');
let editando: { foto: Foto; imagen: CanvasImageSource & { width: number; height: number }; iw: number; ih: number; zona: Caja } | null = null;

function pintarEditor(): void {
  if (!editando) return;
  const { foto, imagen, iw, ih } = editando;
  editando.zona = pintarCopia(lienzoEditor, foto, imagen, 1400, iw, ih);
  const rellenar = foto.encuadre.ajuste === 'rellenar';
  botonRellenar.setAttribute('aria-pressed', String(rellenar));
  botonEntera.setAttribute('aria-pressed', String(!rellenar));
  const t = tamano(foto.tamanoId);
  notaEditor.textContent = rellenar
    ? `Arrastra la foto para elegir qué parte entra en ${t.nombre}.`
    : `Se imprime la foto entera, sin recortar; el espacio que sobra queda en blanco.`;
  lienzoEditor.classList.toggle('movible', rellenar);
  lienzoEditor.setAttribute('aria-label', `Encuadre de ${foto.nombre} en ${t.nombre}`);
}

function abrirEditor(foto: Foto): void {
  const m = foto.miniatura;
  editando = { foto, imagen: m, iw: m.width, ih: m.height, zona: { x: 0, y: 0, ancho: 1, alto: 1 } };
  pintarEditor();
  editor.showModal();
  // La miniatura sirve mientras llega la foto grande.
  void decode(foto.blob).then((imagen) => {
    if (editando?.foto !== foto) return;
    Object.assign(editando, { imagen, iw: imagen.naturalWidth, ih: imagen.naturalHeight });
    pintarEditor();
  }).catch(() => {});
}

/** Mueve el encuadre como si se arrastrara la foto (dx, dy en px de pantalla). */
function moverEncuadre(dx: number, dy: number): void {
  if (!editando || editando.foto.encuadre.ajuste !== 'rellenar') return;
  const { foto, iw, ih, zona } = editando;
  const k = lienzoEditor.width / lienzoEditor.getBoundingClientRect().width; // px de lienzo por px de pantalla
  const r = recorte(iw, ih, zona.ancho, zona.alto, foto.encuadre);
  const porPx = r.sw / zona.ancho; // px de imagen por px de lienzo
  const e = foto.encuadre;
  if (iw - r.sw > 0.5) e.x = Math.min(1, Math.max(0, e.x - (dx * k * porPx) / (iw - r.sw)));
  if (ih - r.sh > 0.5) e.y = Math.min(1, Math.max(0, e.y - (dy * k * porPx) / (ih - r.sh)));
  pintarEditor();
}

let arrastre: { id: number; x: number; y: number } | null = null;
lienzoEditor.addEventListener('pointerdown', (ev) => {
  arrastre = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
  lienzoEditor.setPointerCapture(ev.pointerId);
});
lienzoEditor.addEventListener('pointermove', (ev) => {
  if (arrastre?.id !== ev.pointerId) return;
  moverEncuadre(ev.clientX - arrastre.x, ev.clientY - arrastre.y);
  arrastre.x = ev.clientX;
  arrastre.y = ev.clientY;
});
const soltar = () => { arrastre = null; };
lienzoEditor.addEventListener('pointerup', soltar);
lienzoEditor.addEventListener('pointercancel', soltar);
lienzoEditor.addEventListener('keydown', (ev) => {
  const paso = ev.shiftKey ? 40 : 8;
  const mov: Record<string, [number, number]> = { ArrowLeft: [paso, 0], ArrowRight: [-paso, 0], ArrowUp: [0, paso], ArrowDown: [0, -paso] };
  const m = mov[ev.key];
  if (!m) return;
  ev.preventDefault();
  moverEncuadre(m[0], m[1]);
});

botonRellenar.onclick = () => { if (editando) { editando.foto.encuadre.ajuste = 'rellenar'; pintarEditor(); } };
botonEntera.onclick = () => { if (editando) { editando.foto.encuadre.ajuste = 'entera'; pintarEditor(); } };
porId<HTMLButtonElement>('editorCentrar').onclick = () => {
  if (!editando) return;
  Object.assign(editando.foto.encuadre, { x: 0.5, y: 0.5 });
  pintarEditor();
};
porId<HTMLButtonElement>('editorListo').onclick = () => editor.close();
editor.addEventListener('close', () => {
  if (!editando) return;
  editando = null;
  cambio();
});
// Tocar fuera de la hoja la cierra.
editor.addEventListener('click', (ev) => { if (ev.target === editor) editor.close(); });

/* ---------- Inicio ---------- */

opcionesDeTamano(tamanoTodas, TAMANO_INICIAL);
cambio();
void restaurar().finally(() => {
  cambio(); // aún sin guardar: lo recuperado ya está en la base de datos
  restaurando = false;
});
// Arrastrar fotos a la ventana (Mac).
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => {
  e.preventDefault();
  const lista = new DataTransfer();
  for (const f of e.dataTransfer?.files ?? []) if (f.type.startsWith('image/') || /\.hei[cf]$/i.test(f.name)) lista.items.add(f);
  if (!lista.files.length) return;
  archivos.files = lista.files;
  archivos.dispatchEvent(new Event('change'));
});
