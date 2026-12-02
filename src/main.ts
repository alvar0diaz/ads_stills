import '@fontsource/jost/latin-400.css';
import '@fontsource/jost/latin-500.css';
import '@fontsource/jost/latin-600.css';
import '@fontsource/michroma/latin-400.css';
import './style.css';
import { Autosave } from './autosave';
import { createCameraPanel } from './camera-panel';
import { suggestedTags } from './cameras';
import { CaptionEditor, MONTHS, buildCaption, type CaptionData } from './caption';
import { compararLineas, lineasNuevas } from './compare';
import { MAX_PHOTOS, admit, moveSelected, removeSelected, type Carousel } from './carousel';
import { develop, elapsed, markFresh } from './develop';
import { advanceFilm, calm, measure, pilotLamp, setCounter, sheen, shutter, slideFrom } from './motion';
import { DraftStore, type DraftState } from './draft';
import { createDropZone } from './dropzone';
import {
  MARGIN_MAX, MARGIN_MIN, MARGIN_STEP, canReframe, clampMargin, dragPosition, drawFrame,
  type FrameOptions,
} from './frame';
import { decode, fromDraftImage, loadPhoto, openError, toDraftImage, type Photo } from './images';
import { reframeKey, stripAction } from './keys';
import { startServiceWorker } from './pwa';
import { createSavePanel } from './save-panel';
import { startTheme } from './theme';
import { recall, remember } from './settings';

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Falta #${id}`);
  return element as T;
}

const input = (id: string) => byId<HTMLInputElement>(id);
const view = byId<HTMLCanvasElement>('view');
const marginInput = input('margin');
const positionInput = input('position');
const monthSelect = byId<HTMLSelectElement>('month');
const captionArea = byId<HTMLTextAreaElement>('caption');

let carousel: Carousel<Photo> = { items: [], selected: 0 };
/** Única foto descodificada a tamaño de trabajo: la que se está viendo. */
let shown: { id: string; image: HTMLImageElement } | null = null;

const current = () => carousel.items[carousel.selected];
const margin = () => clampMargin(Number(marginInput.value));
const optionsFor = (photo: Photo): FrameOptions => ({
  margin: margin(),
  original: photo.original,
  position: photo.position,
});

const savePanel = createSavePanel({ photos: () => carousel.items, margin });

/** Cambio en las fotos o el marco: lo preparado deja de valer. */
function photosChanged(): void {
  savePanel.invalidate();
  autosave.schedule();
}

/* ---------- Vista previa y tira ---------- */

function drawPlaceholder(text: string): void {
  drawFrame(view, null, { margin: margin(), original: false, position: 0.5 });
  const context = view.getContext('2d')!;
  context.fillStyle = '#777';
  context.font = '44px Jost, -apple-system, sans-serif';
  context.textAlign = 'center';
  context.fillText(text, view.width / 2, view.height / 2);
}

/** Foto cuyo revelado está puesto en la vista grande. */
let developingView: string | null = null;
view.addEventListener('animationend', () => develop(view, null));

function developView(id: string | null): void {
  if (id === developingView) return;
  developingView = id;
  develop(view, null);
  void view.offsetWidth; // reinicia la animación
  if (id) develop(view, elapsed(id));
}

function drawView(): void {
  const photo = current();
  developView(photo?.id ?? null);
  if (!photo) {
    shown = null;
    drawPlaceholder('Aquí verás tu foto con el marco');
    return;
  }
  if (shown?.id === photo.id) {
    drawFrame(view, shown.image, optionsFor(photo));
    return;
  }
  // Mientras se descodifica la copia de trabajo se pinta la miniatura.
  drawFrame(view, photo.thumb, optionsFor(photo));
  decode(photo.blob).then(
    (image) => {
      if (current()?.id !== photo.id) return;
      shown = { id: photo.id, image };
      drawFrame(view, image, optionsFor(photo));
    },
    () => drawPlaceholder('No se pudo mostrar esta foto'),
  );
}

function renderStrip(): void {
  const strip = byId('strip');
  const scroll = strip.scrollLeft;
  const hadFocus = strip.contains(document.activeElement);
  strip.hidden = !carousel.items.length;
  strip.replaceChildren(
    ...carousel.items.map((photo, i) => {
      const button = document.createElement('button');
      const canvas = document.createElement('canvas');
      button.type = 'button';
      button.dataset.id = photo.id;
      button.setAttribute('aria-label', `Foto ${i + 1}: ${photo.name}`);
      button.setAttribute('aria-pressed', String(i === carousel.selected));
      // Un solo alto en el tabulador: dentro de la tira se va con las flechas.
      button.tabIndex = i === carousel.selected ? 0 : -1;
      canvas.width = 120;
      canvas.height = 150;
      drawFrame(canvas, photo.thumb, optionsFor(photo));
      develop(canvas, elapsed(photo.id));
      button.append(canvas);
      button.onclick = () => selectPhoto(i);
      return button;
    }),
  );
  strip.scrollLeft = scroll;
  if (hadFocus) focusSelected();
}

function focusSelected(): void {
  const button = byId('strip').children[carousel.selected] as HTMLElement | undefined;
  button?.focus({ preventScroll: true });
  button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function selectPhoto(index: number): void {
  const step = index - carousel.selected;
  carousel = { ...carousel, selected: index };
  render();
  advanceFilm(byId('strip'), step);
  // Safari no da el foco a un botón al pulsarlo y el teclado no respondería.
  focusSelected();
  autosave.schedule();
}

function renderReframe(): void {
  const photo = current();
  const possible = !!photo && canReframe(photo.thumb, optionsFor(photo));
  byId('positionField').hidden = !possible;
  view.classList.toggle('draggable', possible);
  if (photo) positionInput.value = String(Math.round(photo.position * 100));
}

function render(): void {
  const photo = current();
  byId('marginOut').textContent = `${String(margin()).replace('.', ',')} % del ancho`;
  byId('tools').hidden = !photo;
  byId('counter').hidden = !photo;
  const two = (n: number) => String(n).padStart(2, '0');
  setCounter(
    byId('counter'),
    `${two(carousel.selected + 1)} / ${two(carousel.items.length)}`,
    `Foto ${carousel.selected + 1} de ${carousel.items.length}`,
  );
  drawView();
  renderStrip();
  renderReframe();
  if (!photo) return;
  byId<HTMLButtonElement>('moveBefore').disabled = carousel.selected === 0;
  byId<HTMLButtonElement>('moveAfter').disabled = carousel.selected === carousel.items.length - 1;
  byId('fitCrop').setAttribute('aria-pressed', String(!photo.original));
  byId('fitOriginal').setAttribute('aria-pressed', String(photo.original));
}

/* ---------- Fotos ---------- */

const countText = () => {
  const n = carousel.items.length;
  return n === 1 ? '1 foto en el carrusel.' : `${n} fotos en el carrusel.`;
};

let queue = Promise.resolve();
/** Tandas de carga pendientes. */
let loading = 0;

function setLoading(step: 1 | -1): void {
  loading += step;
  savePanel.setBusy(loading > 0);
  byId<HTMLButtonElement>('newPost').disabled = loading > 0;
  byId<HTMLButtonElement>('update').disabled = loading > 0;
}

async function addFiles(files: File[]): Promise<void> {
  const { accepted, rejected } = admit(carousel.items.length, files);
  const errors = byId('loadErrors');
  const status = byId('loadStatus');
  errors.replaceChildren();
  // De una en una para no disparar la memoria en el iPhone.
  for (const [i, file] of accepted.entries()) {
    status.textContent = `Cargando ${i + 1} de ${accepted.length}…`;
    try {
      const photo = await loadPhoto(file);
      markFresh(photo.id);
      carousel = { ...carousel, items: [...carousel.items, photo] };
      render();
      photosChanged();
    } catch {
      const item = document.createElement('li');
      item.textContent = openError(file);
      errors.append(item);
    }
  }
  const over = rejected
    ? ` Instagram admite ${MAX_PHOTOS} como máximo: ${rejected === 1 ? 'se ha quedado fuera 1' : `se han quedado fuera ${rejected}`}.`
    : '';
  status.textContent = countText() + over;
}

function enqueue(files: File[]): void {
  if (!files.length) return;
  setLoading(1);
  queue = queue.then(() => addFiles(files)).finally(() => setLoading(-1));
}

input('files').onchange = (event) => {
  const field = event.target as HTMLInputElement;
  const files = [...(field.files ?? [])];
  field.value = '';
  enqueue(files);
};

// Mientras se recupera el borrador la página está inactiva y no admite fotos.
createDropZone(byId('dropOverlay'), (files) => {
  if (!document.querySelector('main')!.inert) enqueue(files);
});

function move(step: -1 | 1): void {
  const next = moveSelected(carousel, step);
  if (next === carousel) return;
  const places = measure(byId('strip'));
  carousel = next;
  render();
  slideFrom(byId('strip'), places);
  photosChanged();
}

function remove(): void {
  if (!current()) return;
  carousel = removeSelected(carousel);
  byId('loadStatus').textContent = countText();
  render();
  photosChanged();
}

byId('moveBefore').onclick = () => move(-1);
byId('moveAfter').onclick = () => move(1);
byId('remove').onclick = remove;

byId('strip').onkeydown = (event) => {
  const action = stripAction(event, carousel.selected, carousel.items.length);
  if (!action) return;
  event.preventDefault();
  if (action.type === 'select') selectPhoto(action.index);
  else if (action.type === 'move') move(action.step);
  else remove();
  focusSelected();
};

function setOriginal(original: boolean): void {
  const photo = current();
  if (!photo) return;
  if (photo.original === original) return;
  photo.original = original;
  render();
  photosChanged();
}
byId('fitCrop').onclick = () => setOriginal(false);
byId('fitOriginal').onclick = () => setOriginal(true);

/* ---------- Encuadre y margen ---------- */

positionInput.oninput = () => {
  const photo = current();
  if (!photo) return;
  photo.position = Number(positionInput.value) / 100;
  drawView();
  photosChanged();
};
positionInput.onchange = renderStrip;

let drag: { pointer: number; x: number; y: number; position: number } | null = null;

view.onpointerdown = (event) => {
  const photo = current();
  if (!photo || drag || !view.classList.contains('draggable')) return;
  drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, position: photo.position };
  view.setPointerCapture(event.pointerId);
};
view.onpointermove = (event) => {
  const photo = current();
  if (!drag || !photo || event.pointerId !== drag.pointer) return;
  const position = dragPosition(
    photo.thumb,
    view.clientWidth,
    { ...optionsFor(photo), position: drag.position },
    event.clientX - drag.x,
    event.clientY - drag.y,
  );
  if (position === photo.position) return;
  photo.position = position;
  positionInput.value = String(Math.round(photo.position * 100));
  drawView();
  photosChanged();
};
view.onkeydown = (event) => {
  const photo = current();
  if (!photo || !view.classList.contains('draggable')) return;
  const position = reframeKey(event, photo.position);
  if (position === null) return;
  event.preventDefault();
  if (position === photo.position) return;
  photo.position = position;
  positionInput.value = String(Math.round(position * 100));
  drawView();
  renderStrip();
  photosChanged();
};

view.onpointerup = view.onpointercancel = (event) => {
  if (!drag || event.pointerId !== drag.pointer) return;
  drag = null;
  renderStrip();
};

marginInput.min = String(MARGIN_MIN);
marginInput.max = String(MARGIN_MAX);
marginInput.step = String(MARGIN_STEP);
const storedMargin = recall('margin');
marginInput.value = String(clampMargin(storedMargin === null ? NaN : Number(storedMargin)));
marginInput.oninput = () => {
  remember('margin', marginInput.value);
  render();
  savePanel.invalidate();
};

/* ---------- Descripción ---------- */

monthSelect.replaceChildren(
  new Option('Sin mes', '0'),
  ...MONTHS.map((name, i) => new Option(name, String(i + 1))),
);

const cameraPanel = createCameraPanel(() => dataChanged());

/** Campos de una publicación nueva, con la cámara predeterminada. */
function emptyFields(): CaptionData {
  const now = new Date();
  return {
    phrase: '', city: '', country: 'España', month: now.getMonth() + 1, year: String(now.getFullYear()),
    ...cameraPanel.initial(), placeTag: '', extraTags: '',
  };
}

const TEXT_FIELDS = ['phrase', 'city', 'country', 'year', 'placeTag', 'extraTags'] as const;

function writeFields(data: CaptionData): void {
  for (const id of TEXT_FIELDS) input(id).value = data[id];
  monthSelect.value = String(data.month);
  cameraPanel.write(data);
}
writeFields(emptyFields());

const readData = (): CaptionData => ({
  phrase: input('phrase').value,
  city: input('city').value,
  country: input('country').value,
  month: Number(monthSelect.value),
  year: input('year').value,
  ...cameraPanel.read(),
  placeTag: input('placeTag').value,
  extraTags: input('extraTags').value,
});

const editor = new CaptionEditor(buildCaption(readData()));

function renderCaption(): void {
  // Reasignar el mismo valor movería el cursor.
  if (captionArea.value !== editor.text) captionArea.value = editor.text;
  byId('staleBox').hidden = !editor.stale;
  byId('regenerate').hidden = !editor.edited;
  showCaptionPreview(); // v0.2.0
}

function dataChanged(): void {
  editor.update(buildCaption(readData()));
  byId('copyStatus').textContent = '';
  renderCaption();
  autosave.schedule();
}

for (const id of TEXT_FIELDS) {
  input(id).addEventListener('input', dataChanged);
}
monthSelect.addEventListener('change', dataChanged);
captionArea.oninput = () => {
  editor.edit(captionArea.value);
  byId('copyStatus').textContent = '';
  renderCaption();
  autosave.schedule();
};
byId('regenerate').onclick = () => {
  editor.regenerate();
  byId('copyStatus').textContent = 'Descripción rehecha.';
  renderCaption();
  autosave.schedule();
};
byId('copy').onclick = async () => {
  const status = byId('copyStatus');
  try {
    await navigator.clipboard.writeText(captionArea.value);
    status.textContent = 'Copiada. Pégala en Instagram.';
  } catch {
    captionArea.focus();
    captionArea.setSelectionRange(0, captionArea.value.length);
    status.textContent = 'No se pudo copiar sola. El texto está seleccionado: usa «Copiar».';
  }
};

/* ---------- Borrador ---------- */

const store = new DraftStore();
/** Falso hasta haber leído el borrador: así nunca se pisa sin querer. */
let canSave = false;

const draftState = (): DraftState => ({
  photos: carousel.items.map(({ id, name, original, position }) => ({ id, name, original, position })),
  selected: carousel.selected,
  fields: readData(),
  caption: editor.snapshot(),
});

const lamp = pilotLamp(document.querySelector<HTMLElement>('.lamp'));
const autosave = new Autosave(
  async () => {
    if (!canSave) throw new Error('Borrador no disponible');
    const items = carousel.items;
    await store.save(draftState(), (id) => toDraftImage(items.find((p) => p.id === id)!));
  },
  (ok) => {
    lamp.done(ok);
    byId('draftStatus').textContent = ok
      ? ''
      : 'No se está guardando el borrador (puede faltar espacio). Si cierras la app, se perderá.';
  },
);
autosave.onPending = () => lamp.busy();

/** Devuelve cuántas fotos del borrador no se han podido abrir. */
async function restoreDraft(): Promise<number> {
  const draft = await store.load();
  if (!draft) return 0;
  const photos: Photo[] = [];
  let lost = 0;
  for (const saved of draft.state.photos) {
    const image = draft.images.get(saved.id);
    try {
      if (!image) throw new Error('sin imagen');
      photos.push(await fromDraftImage(saved, image));
    } catch {
      lost++;
    }
  }
  carousel = {
    items: photos,
    selected: Math.max(0, Math.min(draft.state.selected, photos.length - 1)),
  };
  const { fields } = draft.state;
  // Los borradores antiguos no guardaban las etiquetas de la cámara.
  writeFields({ ...fields, cameraTags: fields.cameraTags ?? suggestedTags(fields.camera) });
  editor.restore(buildCaption(readData()), draft.state.caption);
  if (photos.length) byId('loadStatus').textContent = countText();
  return lost;
}

byId('newPost').onclick = async () => {
  if (!confirm('¿Empezar otra publicación? Se borran las fotos y los textos actuales.')) return;
  carousel = { items: [], selected: 0 };
  writeFields(emptyFields());
  editor.restore(buildCaption(readData()), { text: '', base: null });
  byId('loadErrors').replaceChildren();
  byId('loadStatus').textContent = 'Puedes elegir hasta 20. Se ordenan como irán en el carrusel.';
  byId('copyStatus').textContent = '';
  render();
  renderCaption();
  savePanel.invalidate();
  // También sirve para salir de un borrador que no se pudo leer.
  canSave = true;
  await autosave.flush();
  window.scrollTo({ top: 0 });
};

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && canSave) void autosave.flush();
});
window.addEventListener('pagehide', () => {
  if (canSave) void autosave.flush();
});

async function start(): Promise<void> {
  try {
    const lost = await restoreDraft();
    // Si falta alguna, no se guarda: se borraría del borrador y quizá el fallo sea pasajero.
    canSave = lost === 0;
    if (lost) {
      byId('draftStatus').textContent =
        `Fotos del borrador sin recuperar: ${lost}. Cierra y vuelve a abrir la app, o pulsa «Empezar otra publicación». Mientras tanto no se guarda nada.`;
    }
  } catch (error) {
    console.error(error);
    byId('draftStatus').textContent =
      'No se pudo leer el borrador. No se guardará nada hasta que cierres y abras la app, o pulses «Empezar otra publicación».';
  }
  render();
  renderCaption();
  savePanel.invalidate();
  document.querySelector('main')!.inert = false;
  // Pide que el sistema no borre el borrador; puede denegarlo.
  navigator.storage?.persist?.().catch(() => {});
}

// El texto del lienzo vacío se repinta cuando llega la letra.
document.fonts.load('44px Jost').then(() => current() || drawView(), () => {});

startTheme(byId<HTMLButtonElement>('themeSwitch'));
byId('themeSwitch').addEventListener('click', () => sheen(document.querySelector('header')!));
byId('prepare').addEventListener('click', () => shutter(view));

// La vista previa se queda fija justo debajo de la cabecera, mida lo que mida.
const cap = document.querySelector<HTMLElement>('.cap')!;
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--cap-h', `${cap.offsetHeight}px`);
}).observe(cap);
startServiceWorker(() => autosave.flush());

/* ===== v0.2.0: dirección A con la descripción de C =====
   Envuelve funciones existentes; no cambia ningún cálculo. */

/** La descripción tal como saldrá, bajo la foto. */
function showCaptionPreview(): void {
  pintarVistaPrevia(); // v0.3.0: resalta la línea que cambia
}
byId('editCaption').onclick = () => {
  captionArea.focus({ preventScroll: true });
  captionArea.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
};

/** «Preparar N fotos»: confirma cuántas saldrán antes de pulsar. */
function labelPrepare(): void {
  const n = carousel.items.length;
  byId('prepare').textContent = n === 0 ? 'Preparar fotos' : n === 1 ? 'Preparar 1 foto' : `Preparar ${n} fotos`;
}
const invalidateBase = savePanel.invalidate;
savePanel.invalidate = () => {
  invalidateBase();
  labelPrepare();
};
/* ===== fin v0.2.0 ===== */

/* ===== v0.3.0: ideas de Magic UI que dicen qué ha cambiado =====
   Envuelve manejadores existentes y vigila el DOM; no toca ningún cálculo. */

/* --- D1: la línea de la descripción que cambia se tiñe un instante --- */
let vistaAnterior = '';
/** Verdadero mientras se atiende un cambio de los datos (no del texto retocado). */
let cambioDeDatos = false;
const CAMPOS_DE_DATOS = new Set<string>([...TEXT_FIELDS, 'month', 'cameraSelect', 'camera']);
const marcarCambioDeDatos = (event: Event) => {
  if (!CAMPOS_DE_DATOS.has((event.target as HTMLElement).id)) return;
  cambioDeDatos = true;
  // Un microtask se ejecutaría antes que el oyente del propio campo.
  setTimeout(() => (cambioDeDatos = false));
};
document.addEventListener('input', marcarCambioDeDatos, true);
document.addEventListener('change', marcarCambioDeDatos, true);

function pintarVistaPrevia(): void {
  const texto = captionArea.value;
  const lineas = texto.split('\n');
  const nuevas = cambioDeDatos ? lineasNuevas(vistaAnterior, texto) : new Set<number>();
  // Si cambia todo (texto nuevo), no se resalta nada.
  if (nuevas.size === lineas.length) nuevas.clear();
  vistaAnterior = texto;
  const destino = byId('captionPreviewText');
  destino.replaceChildren(
    ...lineas.flatMap((linea, i) => {
      const span = document.createElement('span');
      span.textContent = linea;
      if (nuevas.has(i)) span.className = 'cambia';
      return i < lineas.length - 1 ? [span, '\n'] : [span];
    }),
  );
  if (nuevas.size) {
    setTimeout(() => destino.querySelectorAll('.cambia').forEach((el) => el.classList.remove('cambia')), calm() ? 900 : 350);
  }
  // Cualquier cambio del texto deja vieja la comparación de «Rehacer descripción».
  byId('compareBox').hidden = true;
}

/* --- D2: ver qué cambia antes de rehacer la descripción --- */
const regenerateButton = byId<HTMLButtonElement>('regenerate');
const regenerateBase = regenerateButton.onclick!;
regenerateButton.onclick = (event) => {
  const pasos = compararLineas(captionArea.value, buildCaption(readData()));
  if (pasos.every((paso) => paso.tipo === 'igual')) {
    regenerateBase.call(regenerateButton, event);
    return;
  }
  byId('compareLines').replaceChildren(
    ...pasos.map((paso) => {
      const linea = document.createElement('p');
      if (paso.tipo !== 'igual') {
        linea.className = paso.tipo;
        const signo = document.createElement('b');
        signo.setAttribute('aria-hidden', 'true');
        signo.textContent = paso.tipo === 'sale' ? '−' : '+';
        const leido = document.createElement('span');
        leido.className = 'solo-lector';
        leido.textContent = paso.tipo === 'sale' ? 'Se quita: ' : 'Entra: ';
        linea.append(signo, leido);
      }
      linea.append(paso.linea || ' ');
      return linea;
    }),
  );
  byId('compareBox').hidden = false;
  regenerateButton.hidden = true;
  byId('copyStatus').textContent = 'Estas líneas cambiarían. ¿Sustituyes tu texto?';
  byId('compareYes').focus();
};
byId('compareYes').onclick = (event) => {
  byId('compareBox').hidden = true;
  regenerateBase.call(regenerateButton, event);
  byId('copy').focus();
};
byId('compareNo').onclick = () => {
  byId('compareBox').hidden = true;
  regenerateButton.hidden = false;
  byId('copyStatus').textContent = 'Se mantiene tu texto.';
  regenerateButton.focus();
};

/* --- D3: el botón confirma que ha copiado --- */
const copyButton = byId<HTMLButtonElement>('copy');
const copyBase = copyButton.onclick!;
let copiadaHasta: number | undefined;
copyButton.onclick = async (event) => {
  await copyBase.call(copyButton, event);
  if (!byId('copyStatus').textContent?.startsWith('Copiada')) return;
  copyButton.classList.add('ok');
  clearTimeout(copiadaHasta);
  copiadaHasta = window.setTimeout(() => copyButton.classList.remove('ok'), 2000);
};

/* --- G1 y G2: «Preparar» late si hay que repetir y su cifra rueda --- */
const prepareButton = byId<HTMLButtonElement>('prepare');
let fotosAntes: number | undefined;
function latir(): void {
  prepareButton.classList.remove('pulso');
  void prepareButton.offsetWidth; // reinicia la animación
  prepareButton.classList.add('pulso');
}
prepareButton.addEventListener('click', () => prepareButton.classList.remove('pulso'));
prepareButton.addEventListener('animationend', () => prepareButton.classList.remove('pulso'));

function contarFotos(): void {
  const n = carousel.items.length;
  const antes = fotosAntes;
  fotosAntes = n;
  // Solo rueda al cambiar, nunca al abrir la app ni al vaciar.
  if (!n || !antes || antes === n || calm()) return;
  const rueda = document.createElement('span');
  rueda.className = n > antes ? 'rueda' : 'rueda baja';
  const [arriba, abajo] = n > antes ? [antes, n] : [n, antes];
  for (const valor of [arriba, abajo]) rueda.append(Object.assign(document.createElement('span'), { textContent: String(valor) }));
  const cifra = Object.assign(document.createElement('span'), { className: 'cifra' });
  cifra.setAttribute('aria-hidden', 'true');
  cifra.append(rueda);
  const leido = Object.assign(document.createElement('span'), { className: 'solo-lector', textContent: String(n) });
  prepareButton.replaceChildren('Preparar ', cifra, leido, n === 1 ? ' foto' : ' fotos');
}

const invalidate020 = savePanel.invalidate;
savePanel.invalidate = () => {
  const habiaPreparadas = !byId('results').hidden;
  invalidate020();
  if (habiaPreparadas && carousel.items.length) latir();
  contarFotos();
};

/* --- F1 y F3: la foto que entra se nota; la tira avisa de que hay más --- */
const strip = byId('strip');
const conocidas = new Set<string>();
const recientes = new Set<string>();

function bordesTira(): void {
  const izquierda = strip.scrollLeft > 2;
  const derecha = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 2;
  strip.style.setProperty('--izq', izquierda ? '32px' : '0px');
  strip.style.setProperty('--der', derecha ? '32px' : '0px');
}

new MutationObserver(() => {
  for (const button of strip.querySelectorAll<HTMLButtonElement>('button')) {
    const id = button.dataset.id!;
    if (!conocidas.has(id)) {
      conocidas.add(id);
      // Recién cargada = se está revelando (las del borrador no se revelan).
      if (button.querySelector('canvas')?.classList.contains('developing')) {
        recientes.add(id);
        button.classList.add('entra');
      }
    }
    if (recientes.has(id)) {
      button.classList.add('recien');
      button.setAttribute('aria-label', `${button.getAttribute('aria-label')} (nueva)`);
    }
  }
  bordesTira();
}).observe(strip, { childList: true });

// En cuanto tocas la tira, las nuevas dejan de serlo.
const olvidarRecientes = () => {
  recientes.clear();
  strip.querySelectorAll('.recien').forEach((el) => el.classList.remove('recien'));
};
strip.addEventListener('click', olvidarRecientes, true);
strip.addEventListener('keydown', olvidarRecientes, true);
strip.addEventListener('scroll', bordesTira, { passive: true });
new ResizeObserver(bordesTira).observe(strip);

/* --- F2: lupa sobre la vista previa (pulsación larga, o ⌥ con el ratón) --- */
const LUPA_LADO = 140;
const LUPA_AUMENTO = 3;
const lupa = document.createElement('canvas');
lupa.className = 'lupa';
lupa.hidden = true;
lupa.setAttribute('aria-hidden', 'true');
view.parentElement!.append(lupa);

function mostrarLupa(x: number, y: number, dedo: boolean): void {
  const caja = view.getBoundingClientRect();
  const px = x - caja.left;
  const py = y - caja.top;
  if (px < 0 || py < 0 || px > caja.width || py > caja.height) {
    lupa.hidden = true;
    return;
  }
  const ratio = devicePixelRatio || 1;
  if (lupa.width !== LUPA_LADO * ratio) lupa.width = lupa.height = LUPA_LADO * ratio;
  const contexto = lupa.getContext('2d')!;
  // Se amplía el lienzo de la vista previa (1080 px de ancho), no la foto final.
  const escala = view.width / caja.width;
  const fuente = (LUPA_LADO / LUPA_AUMENTO) * escala;
  contexto.fillStyle = getComputedStyle(lupa).backgroundColor;
  contexto.fillRect(0, 0, lupa.width, lupa.height);
  contexto.drawImage(view, px * escala - fuente / 2, py * escala - fuente / 2, fuente, fuente, 0, 0, lupa.width, lupa.height);
  // Con el dedo, la lupa sube para que el dedo no la tape.
  lupa.style.left = `${view.offsetLeft + px - LUPA_LADO / 2}px`;
  lupa.style.top = `${view.offsetTop + py - LUPA_LADO / 2 - (dedo ? 90 : 0)}px`;
  lupa.hidden = false;
}

const downBase = view.onpointerdown;
const moveBase = view.onpointermove;
const upBase = view.onpointerup;
const cancelBase = view.onpointercancel;
let pulsacion: { id: number; x: number; y: number; timer: number; lupa: boolean; arrastra: boolean } | null = null;

view.onpointerdown = (event) => {
  if (event.pointerType !== 'mouse') {
    const id = event.pointerId;
    pulsacion = {
      id, x: event.clientX, y: event.clientY, lupa: false, arrastra: false,
      timer: window.setTimeout(() => {
        if (!pulsacion || pulsacion.id !== id || pulsacion.arrastra) return;
        pulsacion.lupa = true;
        mostrarLupa(pulsacion.x, pulsacion.y, true);
      }, 450),
    };
  }
  downBase?.call(view, event);
};
view.onpointermove = (event) => {
  if (event.pointerType === 'mouse') {
    if (event.altKey && !event.buttons) mostrarLupa(event.clientX, event.clientY, false);
    else lupa.hidden = true;
    moveBase?.call(view, event);
    return;
  }
  if (!pulsacion || event.pointerId !== pulsacion.id) {
    moveBase?.call(view, event);
    return;
  }
  if (pulsacion.lupa) {
    mostrarLupa(event.clientX, event.clientY, true);
    return;
  }
  // Por debajo de 8 px aún puede ser una pulsación larga; después, es arrastrar.
  if (!pulsacion.arrastra && Math.hypot(event.clientX - pulsacion.x, event.clientY - pulsacion.y) < 8) return;
  pulsacion.arrastra = true;
  clearTimeout(pulsacion.timer);
  moveBase?.call(view, event);
};
const terminarPulsacion = (base: typeof upBase) => (event: PointerEvent) => {
  if (pulsacion && event.pointerId === pulsacion.id) {
    clearTimeout(pulsacion.timer);
    pulsacion = null;
    lupa.hidden = true;
  }
  base?.call(view, event);
};
view.onpointerup = terminarPulsacion(upBase);
view.onpointercancel = terminarPulsacion(cancelBase);
view.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'mouse') lupa.hidden = true;
});
window.addEventListener('keyup', (event) => {
  if (event.key === 'Alt') lupa.hidden = true;
});

/* --- K1: la cámara añadida o editada se señala en la lista --- */
let camaraGuardada: string | null = null;
byId('cameraForm').addEventListener('submit', () => (camaraGuardada = input('cameraName').value.trim()), true);
byId('manageCameras').addEventListener('click', () => (camaraGuardada = null), true);
new MutationObserver(() => {
  const nombre = camaraGuardada;
  camaraGuardada = null;
  if (!nombre) return;
  for (const item of byId('cameraList').children) {
    if (item.querySelector('strong')?.textContent?.trim() !== nombre) continue;
    item.classList.add('nueva');
    item.scrollIntoView({ block: 'nearest' });
    requestAnimationFrame(() => requestAnimationFrame(() => item.classList.remove('nueva')));
  }
}).observe(byId('cameraList'), { childList: true });
/* ===== fin v0.3.0 ===== */

void start();
