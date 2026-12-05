import './style.css';
import { Autosave } from './autosave';
import { createCameraPanel } from './camera-panel';
import { suggestedTags } from './cameras';
import { CaptionEditor, FILM_SIMULATIONS, MONTHS, buildCaption, type CaptionData } from './caption';
import { compararLineas, lineasNuevas } from './compare';
import { MAX_PHOTOS, admit, moveSelected, removeSelected, type Carousel } from './carousel';
import { develop, elapsed, markFresh } from './develop';
import { advanceFilm, calm, measure, pilotLamp, setCounter, slideFrom } from './motion';
import { DraftStore, type DraftState } from './draft';
import { createDropZone } from './dropzone';
import {
  MARGIN_MAX, MARGIN_MIN, MARGIN_STEP, canReframe, clampMargin, dragPosition, drawFrame, geometry,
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
const filmSelect = byId<HTMLSelectElement>('film');
const captionArea = byId<HTMLTextAreaElement>('caption');

let carousel: Carousel<Photo> = { items: [], selected: 0 };
/** Única foto descodificada a tamaño de trabajo: la que se está viendo. */
let shown: { id: string; image: HTMLImageElement } | null = null;
/** v0.5.0: avisos para la capa «Luz ambiente», que vive al final del archivo. */
const ganchos = { antesDePintar: [] as (() => void)[], trasPintar: [] as (() => void)[], trasCampos: [] as (() => void)[] };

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
  context.fillStyle = '#8e8e93';
  context.font = '500 44px -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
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
      canvas.height = 149;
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
  for (const gancho of ganchos.antesDePintar) gancho();
  renderBase();
  for (const gancho of ganchos.trasPintar) gancho();
}

function renderBase(): void {
  const photo = current();
  byId('marginOut').textContent = `${String(margin()).replace('.', ',')} % del ancho`;
  byId('tools').hidden = !photo;
  byId('fitTools').hidden = !photo; // v0.4.0: Recortar / Foto entera va en el grupo Marco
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
filmSelect.replaceChildren(
  new Option('Sin simulación', ''),
  ...FILM_SIMULATIONS.map((name) => new Option(name, name)),
);

const cameraPanel = createCameraPanel(() => dataChanged());

/** Campos de una publicación nueva, con la cámara predeterminada. */
function emptyFields(): CaptionData {
  const now = new Date();
  return {
    phrase: '', city: '', country: 'España', month: now.getMonth() + 1, year: String(now.getFullYear()),
    ...cameraPanel.initial(), film: '', placeTag: '', extraTags: '',
  };
}

const TEXT_FIELDS = ['phrase', 'city', 'country', 'year', 'placeTag', 'extraTags'] as const;

function writeFields(data: CaptionData): void {
  for (const id of TEXT_FIELDS) input(id).value = data[id];
  monthSelect.value = String(data.month);
  cameraPanel.write(data);
  // Una simulación que ya no está en la lista se conserva como opción.
  if (data.film && ![...filmSelect.options].some((o) => o.value === data.film)) filmSelect.add(new Option(data.film, data.film));
  filmSelect.value = data.film;
  for (const gancho of ganchos.trasCampos) gancho();
}
writeFields(emptyFields());

const readData = (): CaptionData => ({
  phrase: input('phrase').value,
  city: input('city').value,
  country: input('country').value,
  month: Number(monthSelect.value),
  year: input('year').value,
  ...cameraPanel.read(),
  film: filmSelect.value,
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
filmSelect.addEventListener('change', dataChanged);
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
  writeFields({ ...fields, cameraTags: fields.cameraTags ?? suggestedTags(fields.camera), film: fields.film ?? '' });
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
  byId('hojaDentro').scrollTo({ top: 0 });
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

startTheme(byId<HTMLButtonElement>('themeSwitch'));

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
const CAMPOS_DE_DATOS = new Set<string>([...TEXT_FIELDS, 'month', 'cameraSelect', 'camera', 'film']);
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

/* ===== v0.4.0: «Estudio» (propuestas/fase6-liquid-glass.html, alternativa B) =====
   Barra de pestañas de vidrio, botón redondo de preparar, hoja de contactos y
   reflejo del vidrio. Solo lee y pulsa lo que ya existe; no toca ningún cálculo. */

/* --- El reflejo del vidrio sigue al dedo o al ratón --- */
document.addEventListener(
  'pointermove',
  (event) => {
    const vidrio = (event.target as Element | null)?.closest?.<HTMLElement>('.vidrio');
    if (!vidrio) return;
    const caja = vidrio.getBoundingClientRect();
    vidrio.style.setProperty('--lx', `${((event.clientX - caja.left) / caja.width) * 100}%`);
    vidrio.style.setProperty('--ly', `${((event.clientY - caja.top) / caja.height) * 100}%`);
  },
  { passive: true },
);

/* --- Pestañas: llevan a su grupo y la gota de vidrio se estira de una a otra --- */
const pestanas = [...document.querySelectorAll<HTMLAnchorElement>('.pestanas a')];
const gota = document.querySelector<HTMLElement>('.gota')!;
let pestanaActual: HTMLAnchorElement | null = null;
/** Mientras dura el desplazamiento suave, la pestaña pulsada manda sobre el scroll. */
let pestanaFijaHasta = 0;

function colocarGota(): void {
  if (!pestanaActual) return;
  gota.style.left = `${pestanaActual.offsetLeft}px`;
  gota.style.width = `${pestanaActual.offsetWidth}px`;
}

function marcarPestana(pestana: HTMLAnchorElement): void {
  if (pestana === pestanaActual) return;
  const antes = pestanaActual ? { izquierda: gota.offsetLeft, ancho: gota.offsetWidth } : null;
  pestanaActual = pestana;
  for (const p of pestanas) {
    if (p === pestana) p.setAttribute('aria-current', 'true');
    else p.removeAttribute('aria-current');
  }
  colocarGota();
  if (!antes || calm()) return;
  // La gota se alarga hasta cubrir las dos pestañas y luego se recoge en la nueva.
  const despues = { izquierda: pestana.offsetLeft, ancho: pestana.offsetWidth };
  const desde = Math.min(antes.izquierda, despues.izquierda);
  const hasta = Math.max(antes.izquierda + antes.ancho, despues.izquierda + despues.ancho);
  gota.animate(
    [
      { left: `${antes.izquierda}px`, width: `${antes.ancho}px`, transform: 'scaleY(1)' },
      { left: `${desde}px`, width: `${hasta - desde}px`, transform: 'scaleY(.86)', offset: 0.45 },
      { left: `${despues.izquierda}px`, width: `${despues.ancho}px`, transform: 'scaleY(1)' },
    ],
    { duration: 480, easing: 'cubic-bezier(.32, .72, 0, 1)' },
  );
}

for (const pestana of pestanas) {
  pestana.onclick = (event) => {
    event.preventDefault();
    marcarPestana(pestana);
    pestanaFijaHasta = performance.now() + 900;
    const comportamiento: ScrollBehavior = calm() ? 'auto' : 'smooth';
    // v0.5.0: los grupos están en la hoja; «Fotos» lleva a su principio.
    const grupo = byId(pestana.dataset.grupo!);
    abrirHoja(true);
    if (grupo.classList.contains('stage')) byId('hojaDentro').scrollTo({ top: 0, behavior: comportamiento });
    else grupo.scrollIntoView({ block: 'start', behavior: comportamiento });
  };
}

const anchoGrande = window.matchMedia('(min-width: 700px) and (min-height: 500px)');
/** La pestaña sigue a lo que se está viendo al desplazarse. */
function pestanaPorScroll(): void {
  if (performance.now() < pestanaFijaHasta) return;
  const umbral = byId('hojaDentro').getBoundingClientRect().top + 90;
  const llegado = (id: string) => byId(id).getBoundingClientRect().top <= umbral;
  const id = llegado('gTexto') ? 'gTexto' : llegado('gMarco') ? 'gMarco' : 'gVista';
  marcarPestana(pestanas.find((p) => p.dataset.grupo === id)!);
}
let scrollPendiente = false;
byId('hojaDentro').addEventListener(
  'scroll',
  () => {
    if (scrollPendiente) return;
    scrollPendiente = true;
    requestAnimationFrame(() => {
      scrollPendiente = false;
      pestanaPorScroll();
    });
  },
  { passive: true },
);
new ResizeObserver(colocarGota).observe(document.querySelector('.pestanas')!);
pestanaPorScroll();

/* --- Botón redondo: prepara las fotos y su anillo se llena con el progreso --- */
const redondo = byId<HTMLButtonElement>('prepareRound');
const progreso = byId<HTMLProgressElement>('progress');
const resultados = byId('results');

function copiarEstado(): void {
  const n = carousel.items.length;
  const listas = !resultados.hidden;
  redondo.disabled = prepareButton.disabled && !listas;
  redondo.classList.toggle('listo', listas);
  const texto = listas ? 'Fotos listas: ir a Guardar' : n === 0 ? 'Preparar fotos' : n === 1 ? 'Preparar 1 foto' : `Preparar ${n} fotos`;
  redondo.setAttribute('aria-label', texto);
  redondo.title = texto;
}

function seguirProgreso(): void {
  redondo.classList.add('cargando');
  const paso = () => {
    redondo.style.setProperty('--falta', String(100 - progreso.value * 100));
    if (!progreso.hidden) {
      requestAnimationFrame(paso);
      return;
    }
    // Se queda lleno un instante y se apaga.
    setTimeout(() => {
      redondo.classList.remove('cargando');
      redondo.style.removeProperty('--falta');
    }, 500);
  };
  requestAnimationFrame(paso);
}

redondo.onclick = () => {
  if (resultados.hidden) prepareButton.click();
  abrirHoja(true);
  byId('gGuardar').scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
};
// Vale para los dos botones: el anillo sigue al progreso se pulse el que se pulse.
prepareButton.addEventListener('click', () => {
  if (!progreso.hidden && !redondo.classList.contains('cargando')) seguirProgreso();
});

new MutationObserver(() => {
  copiarEstado();
  // Si «Preparar» late, el botón redondo late con él.
  if (prepareButton.classList.contains('pulso') && !redondo.classList.contains('pulso')) {
    redondo.classList.add('pulso');
  }
}).observe(prepareButton, { attributes: true, attributeFilter: ['disabled', 'class'] });
redondo.addEventListener('animationend', () => redondo.classList.remove('pulso'));

/* --- Brillo de papel fotográfico sobre la foto cuando quedan listas --- */
const visor = document.querySelector<HTMLElement>('.visor')!;
visor.addEventListener('animationend', () => visor.classList.remove('brillo'));
new MutationObserver(() => {
  copiarEstado();
  if (resultados.hidden || calm()) return;
  visor.classList.remove('brillo');
  void visor.offsetWidth; // reinicia la animación
  visor.classList.add('brillo');
}).observe(resultados, { attributes: true, attributeFilter: ['hidden'] });
copiarEstado();

/* --- Hoja de contactos: la foto grande viaja a su miniatura y vuelve --- */
const escenario = document.querySelector<HTMLElement>('.stage')!;
const verTodas = byId<HTMLButtonElement>('contactSheet');

/** Solo un elemento puede llamarse «foto» a la vez: la foto grande o su miniatura. */
function nombrarFoto(enContactos: boolean): void {
  view.style.viewTransitionName = enContactos ? '' : 'foto';
  for (const boton of strip.querySelectorAll<HTMLElement>('button')) boton.style.viewTransitionName = '';
  const elegida = strip.querySelector<HTMLElement>('[aria-pressed="true"]');
  if (enContactos && elegida) elegida.style.viewTransitionName = 'foto';
}
function olvidarNombres(): void {
  view.style.viewTransitionName = '';
  for (const boton of strip.querySelectorAll<HTMLElement>('button')) boton.style.viewTransitionName = '';
}

function ponerContactos(activar: boolean): void {
  if (escenario.classList.contains('contactos') === activar) return;
  const cambiar = () => {
    escenario.classList.toggle('contactos', activar);
    verTodas.setAttribute('aria-pressed', String(activar));
    const texto = activar ? 'Ver de una en una' : 'Ver todas juntas';
    verTodas.setAttribute('aria-label', texto);
    verTodas.title = texto;
    nombrarFoto(activar);
  };
  if (calm() || !document.startViewTransition) {
    cambiar();
    olvidarNombres();
    return;
  }
  nombrarFoto(!activar);
  document.startViewTransition(cambiar).finished.finally(olvidarNombres);
}

verTodas.onclick = () => ponerContactos(!escenario.classList.contains('contactos'));
// En la hoja de contactos, tocar una foto la abre en grande.
strip.addEventListener('click', (event) => {
  if (escenario.classList.contains('contactos') && (event.target as Element).closest('button')) ponerContactos(false);
});
escenario.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && escenario.classList.contains('contactos')) ponerContactos(false);
});
new MutationObserver(() => {
  verTodas.hidden = strip.children.length < 2 || strip.hidden;
  if (verTodas.hidden && escenario.classList.contains('contactos')) ponerContactos(false);
  copiarEstado();
}).observe(strip, { childList: true, attributes: true, attributeFilter: ['hidden'] });
/* ===== fin v0.4.0 ===== */

/* ===== v0.5.0: «Luz ambiente» (propuestas/fase8-niveles.html, alternativa A) =====
   La foto tiñe el fondo, las fotos se apilan como copias en papel y se pasan con el
   dedo, y los ajustes viven en una hoja de vidrio. No toca ningún cálculo: escucha
   los ganchos de render() y writeFields() y envuelve los gestos de la foto. */

/* --- La hoja: baja o alta en el teléfono; en iPad y Mac es la columna derecha --- */
const hoja = byId('hoja');
const hojaDentro = byId('hojaDentro');
const asa = byId<HTMLButtonElement>('asa');
const hojaAlta = () => document.body.classList.contains('hoja-alta');

function abrirHoja(alta: boolean): void {
  if (anchoGrande.matches || hojaAlta() === alta) return;
  document.body.classList.toggle('hoja-alta', alta);
  asa.setAttribute('aria-expanded', String(alta));
  asa.setAttribute('aria-label', alta ? 'Ver la foto' : 'Mostrar todos los ajustes');
}

let arrastreHoja: { id: number; y: number; alto: number; t: number; movio: boolean } | null = null;
const asaZona = byId('asaZona');
asaZona.addEventListener('pointerdown', (event) => {
  if (anchoGrande.matches) return;
  arrastreHoja = { id: event.pointerId, y: event.clientY, alto: hoja.offsetHeight, t: performance.now(), movio: false };
});
asaZona.addEventListener('pointermove', (event) => {
  if (!arrastreHoja || event.pointerId !== arrastreHoja.id) return;
  const dy = event.clientY - arrastreHoja.y;
  if (!arrastreHoja.movio && Math.abs(dy) < 5) return;
  if (!arrastreHoja.movio) asaZona.setPointerCapture(event.pointerId);
  arrastreHoja.movio = true;
  hoja.style.transition = 'none';
  hoja.style.height = `${Math.max(160, Math.min(innerHeight - 60, arrastreHoja.alto - dy))}px`;
});
const soltarHoja = (event: PointerEvent) => {
  if (!arrastreHoja || event.pointerId !== arrastreHoja.id) return;
  const { movio, y, alto, t } = arrastreHoja;
  arrastreHoja = null;
  if (!movio) return; // fue un toque: lo atiende el clic del asa
  const dy = event.clientY - y;
  const velocidad = dy / Math.max(1, performance.now() - t); // px/ms, positivo hacia abajo
  const destino = Math.abs(velocidad) > 0.5 ? velocidad < 0 : alto - dy > innerHeight * 0.55;
  hoja.style.transition = '';
  hoja.style.removeProperty('height');
  if (destino === hojaAlta()) return;
  abrirHoja(destino);
  asa.dataset.ignorar = '1';
};
asaZona.addEventListener('pointerup', soltarHoja);
asaZona.addEventListener('pointercancel', soltarHoja);
// El clic llega a la zona (con el puntero capturado, no siempre al botón).
asaZona.addEventListener('click', () => {
  if (asa.dataset.ignorar) {
    delete asa.dataset.ignorar;
    return;
  }
  abrirHoja(!hojaAlta());
});
// Desplazar o escribir dentro de la hoja baja la abre del todo.
hojaDentro.addEventListener('scroll', () => {
  if (hojaDentro.scrollTop > 8) abrirHoja(true);
}, { passive: true });
hoja.addEventListener('focusin', (event) => {
  if ((event.target as Element).matches('input, select, textarea')) abrirHoja(true);
});
// Tocar la foto con la hoja alta la vuelve a bajar.
escenario.addEventListener('click', () => abrirHoja(false));
anchoGrande.addEventListener('change', () => {
  document.body.classList.remove('hoja-alta');
  asa.setAttribute('aria-expanded', 'false');
});

/* --- Luz ambiente: la foto elegida, desenfocada, es el fondo de toda la app --- */
const luces = [...document.querySelectorAll<HTMLCanvasElement>('.ambiente canvas')];
let luz = 0;
let luzDe: string | null | undefined;

function pintarAmbiente(): void {
  const photo = current();
  const id = photo?.id ?? null;
  if (id === luzDe) return;
  luzDe = id;
  luz ^= 1;
  const lienzo = luces[luz]!;
  if (photo) {
    const contexto = lienzo.getContext('2d')!;
    const escala = Math.max(lienzo.width / photo.thumb.width, lienzo.height / photo.thumb.height);
    const ancho = photo.thumb.width * escala;
    const alto = photo.thumb.height * escala;
    contexto.drawImage(photo.thumb, (lienzo.width - ancho) / 2, (lienzo.height - alto) / 2, ancho, alto);
  }
  lienzo.classList.toggle('encendida', !!photo);
  luces[luz ^ 1]!.classList.remove('encendida');
}

/* --- Copias apiladas: las siguientes fotos asoman detrás de la grande --- */
const copias = [...visor.querySelectorAll<HTMLCanvasElement>('.copia')];
function pintarCopias(): void {
  const total = carousel.items.length;
  copias.forEach((copia, k) => {
    const photo = total > k + 1 ? carousel.items[(carousel.selected + k + 1) % total] : undefined;
    copia.hidden = !photo;
    if (photo) drawFrame(copia, photo.thumb, optionsFor(photo));
  });
}

/* --- Al cambiar de foto, la de delante sale volando y la siguiente avanza --- */
const APPLE = 'cubic-bezier(.32, .72, 0, 1)';
let ultima: { id: string; index: number } | null = null;
let vuelo: { lienzo: HTMLCanvasElement; desde: string } | null = null;
let direccionGesto: number | null = null;

ganchos.antesDePintar.push(() => {
  if (!ultima || current()?.id === ultima.id || calm() || escenario.classList.contains('contactos')) return;
  const lienzo = document.createElement('canvas');
  lienzo.width = view.width;
  lienzo.height = view.height;
  lienzo.getContext('2d')!.drawImage(view, 0, 0);
  lienzo.className = 'vuelo';
  lienzo.setAttribute('aria-hidden', 'true');
  vuelo = { lienzo, desde: view.style.transform || 'none' };
  view.style.transform = '';
});

ganchos.trasPintar.push(() => {
  const photo = current();
  pintarAmbiente();
  pintarCopias();
  if (vuelo && photo && ultima) {
    const anterior = ultima;
    const sigue = carousel.items.some((p) => p.id === anterior.id);
    const sentido = direccionGesto ?? (!sigue ? 0 : carousel.selected > anterior.index ? 1 : -1);
    const { lienzo, desde } = vuelo;
    lienzo.style.width = `${view.offsetWidth}px`;
    visor.append(lienzo);
    const hasta = sentido
      ? `translateX(${sentido * -125}%) rotate(${sentido * -16}deg)`
      : 'translateY(40px) scale(.85)';
    lienzo
      .animate([{ transform: desde, opacity: 1 }, { transform: hasta, opacity: 0 }], { duration: 460, easing: 'cubic-bezier(.4, 0, .9, .6)', fill: 'forwards' })
      .finished.finally(() => lienzo.remove());
    view.animate(
      [
        { transform: 'translateY(14px) scale(.93) rotate(4deg)', filter: 'brightness(.6)' },
        { transform: 'none', filter: 'brightness(1)' },
      ],
      { duration: 620, easing: APPLE },
    );
  }
  vuelo = null;
  direccionGesto = null;
  ultima = photo ? { id: photo.id, index: carousel.selected } : null;
});

/* --- Pasar de foto con el dedo, salvo si ese gesto ya mueve el encuadre --- */
function encuadraEnHorizontal(): boolean {
  const photo = current();
  if (!photo || !view.classList.contains('draggable')) return false;
  const g = geometry(photo.thumb, view.clientWidth, optionsFor(photo));
  return g.freeX >= g.freeY;
}
const bajaAntes = view.onpointerdown;
const mueveAntes = view.onpointermove;
const subeAntes = view.onpointerup;
const cancelaAntes = view.onpointercancel;
let gesto: { id: number; x: number; y: number; activo: boolean } | null = null;

view.onpointerdown = (event) => {
  gesto = carousel.items.length > 1 && event.button === 0 && !encuadraEnHorizontal()
    ? { id: event.pointerId, x: event.clientX, y: event.clientY, activo: false }
    : null;
  bajaAntes?.call(view, event);
};
view.onpointermove = (event) => {
  if (gesto && event.pointerId === gesto.id) {
    const dx = event.clientX - gesto.x;
    const dy = event.clientY - gesto.y;
    if (!gesto.activo && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      gesto.activo = true;
      cancelaAntes?.call(view, event); // corta la lupa y el arrastre del encuadre
      view.setPointerCapture(event.pointerId);
    }
    if (gesto.activo) {
      view.style.transform = `translateX(${dx}px) rotate(${dx / 22}deg)`;
      return;
    }
  }
  mueveAntes?.call(view, event);
};
const soltarFoto = (base: typeof subeAntes) => (event: PointerEvent) => {
  if (gesto?.activo && event.pointerId === gesto.id) {
    const dx = event.clientX - gesto.x;
    gesto = null;
    const total = carousel.items.length;
    if (Math.abs(dx) > 60 && total > 1) {
      direccionGesto = dx < 0 ? 1 : -1;
      selectPhoto((carousel.selected + direccionGesto + total) % total);
      return;
    }
    const desde = view.style.transform;
    view.style.transform = '';
    if (!calm()) view.animate([{ transform: desde }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.34, 1.4, .5, 1)' });
    return;
  }
  gesto = null;
  base?.call(view, event);
};
view.onpointerup = soltarFoto(subeAntes);
view.onpointercancel = soltarFoto(cancelaAntes);
// Arrastrar no es tocar: que no baje la hoja.
view.addEventListener('click', (event) => {
  if (view.style.transform) event.stopPropagation();
});

/* --- Con el ratón, la copia se inclina y la luz resbala por el papel --- */
visor.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse' || event.buttons || calm()) return;
  const caja = view.getBoundingClientRect();
  const x = (event.clientX - caja.left) / caja.width;
  const y = (event.clientY - caja.top) / caja.height;
  visor.style.setProperty('--ry', `${(x - 0.5) * 8}deg`);
  visor.style.setProperty('--rx', `${(0.5 - y) * 6}deg`);
  visor.style.setProperty('--bx', `${x * 100}%`);
  visor.style.setProperty('--by', `${y * 100}%`);
  visor.classList.add('inclinado');
});
visor.addEventListener('pointerleave', () => {
  visor.classList.remove('inclinado');
  visor.style.removeProperty('--rx');
  visor.style.removeProperty('--ry');
});

/* --- Al preparar, cada foto hace un destello, como un flash --- */
function destello(): void {
  if (calm() || escenario.classList.contains('contactos')) return;
  const luzFlash = document.createElement('span');
  luzFlash.className = 'destello';
  luzFlash.setAttribute('aria-hidden', 'true');
  visor.append(luzFlash);
  luzFlash.addEventListener('animationend', () => luzFlash.remove());
}
prepareButton.addEventListener('click', () => {
  if (progreso.hidden) return;
  const total = carousel.items.length;
  let hechas = 0;
  destello();
  const mirar = () => {
    const ahora = Math.floor(progreso.value * total + 0.001);
    if (ahora > hechas && ahora < total) destello();
    hechas = Math.max(hechas, ahora);
    if (!progreso.hidden) requestAnimationFrame(mirar);
  };
  requestAnimationFrame(mirar);
});

/* --- Simulación de película: fichas con su color en vez de una lista --- */
const COLOR_PELICULA: Record<string, string> = {
  Provia: '#2f8a57', Velvia: '#b52e6b', Astia: '#6b6fc0', 'Classic Chrome': '#7c7166', 'Reala Ace': '#23888a',
  'Classic Neg.': '#c8602b', 'Nostalgic Neg.': '#c79232', Eterna: '#2b5964', Acros: '#3a3a3c', 'Acros + Ye': '#b39a1f',
  'Acros + R': '#9b2a24', 'Acros + G': '#3e6b33', Sepia: '#8a6741',
};
const fichas = byId('filmChips');
function pintarPeliculas(): void {
  const valores = [...filmSelect.options].map((opcion) => opcion.value);
  if ([...fichas.children].map((b) => (b as HTMLElement).dataset.valor).join('|') !== valores.join('|')) {
    fichas.replaceChildren(
      ...valores.map((valor) => {
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'pelicula';
        boton.dataset.valor = valor;
        boton.setAttribute('role', 'radio');
        if (valor) {
          const muestra = document.createElement('i');
          muestra.style.setProperty('--c', COLOR_PELICULA[valor] ?? '#8e8e93');
          boton.append(muestra);
        }
        boton.append(valor || 'Ninguna');
        return boton;
      }),
    );
  }
  for (const boton of fichas.children as HTMLCollectionOf<HTMLElement>) {
    const elegida = boton.dataset.valor === filmSelect.value;
    boton.setAttribute('aria-checked', String(elegida));
    boton.tabIndex = elegida ? 0 : -1;
  }
}
function elegirPelicula(boton: HTMLElement, foco: boolean): void {
  filmSelect.value = boton.dataset.valor ?? '';
  filmSelect.dispatchEvent(new Event('input', { bubbles: true }));
  filmSelect.dispatchEvent(new Event('change', { bubbles: true }));
  pintarPeliculas();
  if (foco) boton.focus({ preventScroll: true });
  fichas.scrollTo({ left: boton.offsetLeft - (fichas.clientWidth - boton.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' });
}
fichas.addEventListener('click', (event) => {
  const boton = (event.target as Element).closest<HTMLElement>('.pelicula');
  if (boton) elegirPelicula(boton, false);
});
fichas.addEventListener('keydown', (event) => {
  const paso = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
  if (!paso) return;
  event.preventDefault();
  const botones = [...fichas.children] as HTMLElement[];
  const i = botones.findIndex((b) => b.getAttribute('aria-checked') === 'true');
  const siguiente = botones[Math.min(botones.length - 1, Math.max(0, i + paso))];
  if (siguiente) elegirPelicula(siguiente, true);
});
ganchos.trasCampos.push(pintarPeliculas);
pintarPeliculas();
requestAnimationFrame(() => {
  const elegida = fichas.querySelector<HTMLElement>('[aria-checked="true"]');
  if (elegida) fichas.scrollLeft = elegida.offsetLeft - (fichas.clientWidth - elegida.offsetWidth) / 2;
});
/* ===== fin v0.5.0 ===== */

void start();
