# ads_stills: notas para Claude

PWA para preparar publicaciones de fotografía (marco 4:5, descripción y guardado). Uso y desarrollo: ver `README.md`. Requisitos originales: `PROYECTO.md` en la carpeta de iCloud (no se publica).

## Cómo trabajar

- Todo en español: código, nombres, textos y commits.
- Node en `~/.local/node/bin` (no está en el PATH).
- Pruebas: `npm test`, `npm run typecheck` y `tests/browser.html` con `npm run dev`.
- Antes de recargar la versión compilada, borra cachés y desregistra el service worker, o verás la vieja.
- No desplegar (push a `main`) sin preguntar: cada push publica en GitHub Pages.
- Sin IA, servicios de pago ni nada que genere gastos.

## Mejora de la interfaz (diciembre de 2026)

Se aplican tres fuentes: skill `frontend-design`, skill `impeccable` (sin ejecutar su lanzador; contexto leído a mano) e ideas de Magic UI rehechas en CSS/TS (la app no usa React ni Tailwind, así que no se instala). Se trabaja por fases y cada una necesita el visto bueno del usuario.

Modo de impeccable: **Operate** (herramienta de edición). Precisión antes que expresión.

### Fase 1 · Entender (hecha, 2026-12-02)

- Stack: Vite + TypeScript sin framework, CSS propio, `vite-plugin-pwa` (registro en modo «prompt»).
- Una sola pantalla: secciones Fotos, vista previa y orden, Marco y orden, Frase, Datos, Descripción y Guardar, más el diálogo «Mis cámaras». Dos columnas a partir de 700 px de ancho.
- Sistema de diseño en `src/style.css`: cámara retro (carbón de noche, plata de día), variables de color por material, Michroma para rótulos y Jost para texto. **No hay variables de radio ni de escala de letra**: hay valores sueltos.
- Ya cumple: mundo visual propio, dos temas, `:focus-visible`, «reducir movimiento» (`motion.ts`, `calm()`), animaciones que explican lo que pasa (obturador, contador, película).
- El encargo original era para una app de inversiones; el usuario pidió adaptarlo a ads_stills: no aplican las reglas de colores de ganancia/pérdida ni las de modo privado.

### Fase 2 · Propuestas (hecha, 2026-12-02)

- `propuestas/fase2-diseno.html`, abrir con `npm run dev` en `/propuestas/fase2-diseno.html` (usa letras y texturas de la app). No se despliega: Vite solo compila `index.html`.
- Diagnóstico: las siete secciones son la misma placa con la misma sombra; nada destaca y el visor pesa igual que los datos.
- Plan común: 6 colores con nombre (Cuero, Placa, Tinta, Fechador, Aviso, Papel), escala de letra 14/15/17/20/24 px, radios por jerarquía 2/4/8/12/22 px, todo a la izquierda salvo visor y contador. Michroma solo para la marca y el contador.
- Direcciones: A «Cuerpo y visor» (refinamiento, recomendada), B «Mesa de luz» (pasos y hoja de contactos), C «La publicación» (vista del resultado y ficha técnica).
- Repaso de textos: «Recortar a 4:5 / Foto entera», «Quitar foto», «Preparar 3 fotos», «Rehacer descripción», «Empezar otra publicación» y errores que dicen cómo arreglarlo.

- Elegida: **A con la descripción de C**.

### Fase 3 · Aplicar (hecha, 2026-12-02, versión 0.2.0)

- Código nuevo en bloques `v0.2.0` al final de `src/style.css` y de `src/main.ts`. No toca cálculos: `savePanel.invalidate` se envuelve para poner «Preparar N fotos»; `renderCaption` solo gana una llamada a `showCaptionPreview()`.
- Variables nuevas: `--r-*` (radios) y `--t-*` (letra). Úsalas en vez de valores sueltos.
- Ajustes sin placa: en oscuro sobre el cuero, en claro sobre una superficie plateada continua (`--trasera`), con líneas finas (`--trasera-linea`). La tapa y el visor conservan la placa: ahí va la audacia.
- Títulos en Jost 600 20 px; Michroma solo en la marca y el contador. Fuera el flash y el visor falsos; el piloto se queda porque informa.
- Descripción bajo la película (6 líneas en móvil, 3 en Mac/iPad, con «Editar texto»). En pantallas anchas el visor descuenta 100 px más de alto para que quepa.
- «Mi formato» pasó a «Recortar», no «Recortar a 4:5»: las horizontales salen a 5:4 (`LANDSCAPE_RATIO`), así que «4:5» habría mentido.
- Textos: «Quitar foto», «Empezar otra publicación», «Rehacer descripción», «Preparar N fotos», cancelado → «No se ha guardado nada…», cámara «borrada de tus cámaras».
- Versión: `package.json` 0.2.0, visible en el pie (`__APP_VERSION__` = versión + fecha). Workbox renueva la caché solo por el hash de los archivos.
- No se cambió el texto del lienzo «No se pudo mostrar esta foto»: en el lienzo no cabe una frase larga.

- El usuario dio el visto bueno a la 0.2.0 para seguir.

### Fase 4 · Auditoría (hecha, 2026-12-02)

- Informe en `propuestas/fase4-auditoria.md`: **15/20**, 0 P0, 1 P1, 4 P2, 5 P3. Sin el detector de impeccable (no se ejecuta su lanzador).
- Medido con un script en la página: contraste de texto (contra el peor punto de cada degradado y el gris 42 del cuero), toques ≥ 44 px, nombres, foco, desbordamiento a 320 px y espaciado WCAG 1.4.12. Todo el texto pasa.
- P1 sin aplicar porque cambia el aspecto: en oscuro el borde de los campos se confunde con el cuero (1,1:1).
- No se probó: táctil real, Safari ni lector de pantalla.

- Aplicado en la **0.2.1** (bloques `v0.2.1` en `style.css`, `motion.ts` y `save-panel.ts`): `--campo-borde` (#8a847a en oscuro, 3,8:1 frente al cuero), contador con texto `.solo-lector` y revelado sin `blur` y con `decoding="async"`. `setCounter` se tocó por dentro porque el fallo estaba en él; no afecta a ningún cálculo.

### Fase 5 · Ideas de Magic UI (hecha, 2026-12-02, versión 0.3.0)

- `propuestas/fase5-magicui.html` (con `npm run dev`): demos que funcionan, con interruptores de tema y de «reducir movimiento».
- Criterio: solo lo que dice qué ha cambiado o qué acabas de hacer; 150–250 ms; nada se dispara al abrir la app.
- Ideas: F1 la foto que entra se nota (Animated List), F2 lupa (Lens), F3 la tira avisa de que hay más (Progressive Blur como máscara), D1 resaltar la línea que cambia (Highlighter), D2 comparar antes de rehacer (Code Comparison), D3 el botón confirma que copió (Animated Subscribe Button), G1 «Preparar» late dos veces al invalidarse (Pulsating Button), G2 la cifra de «Preparar N fotos» rueda (Number Ticker), K1 la cámara añadida se señala (Animated List).
- Recomendadas: D3, G1, F3, F1, D1 (coste bajo). F2 choca con el arrastre del encuadre en el móvil.
- Ya tenía equivalentes: contador de tambor, revelado, reordenado, avance de película, obturador, piloto, luz de laboratorio, dial con reflejo.
- Descartado: fondos, texto que se mueve solo, botones con brillo, resplandores, confeti, maquetas de marketing y cursores.
- El cuero es negro en los dos temas: el texto encima usa `--sobre-cuero` (corregido también en `fase2-diseno.html`).
- Las versiones 0.2.0 y 0.2.1 no están desplegadas ni guardadas en git.

- El usuario eligió **todas**. Aplicadas en la 0.3.0:
  - Bloques `v0.3.0` al final de `main.ts` y `style.css`, y módulo nuevo `src/compare.ts` (comparación por líneas, con pruebas).
  - Se envuelven los manejadores existentes: `view.onpointer*` (lupa), `#copy.onclick`, `#regenerate.onclick` y `savePanel.invalidate`. La tira y la lista de cámaras se vigilan con `MutationObserver`. `showCaptionPreview` delega en `pintarVistaPrevia`.
  - F1: «nueva» = miniatura que se está revelando y no se había visto. Lleva filo discontinuo, distinto del continuo de la elegida, y «(nueva)» en su nombre accesible. Se olvida al tocar la tira.
  - F2: la lupa amplía el lienzo de la vista previa (1080 px), no la foto final. Con el dedo: pulsación larga de 450 ms sin moverse más de 8 px; si te mueves antes, es arrastrar el encuadre. Mientras la lupa está abierta no se reencuadra.
  - D1: solo resalta cuando el cambio viene de un campo de datos (oyente en fase de captura + `setTimeout`, porque un microtask llegaría tarde).
  - G1: late solo si había fotos preparadas. G2: rueda solo al cambiar el número, nunca al abrir.
- **Fallo corregido de paso (existía desde la 0.1.0):** `cameraPanel.write(data)` copiaba todos los campos en `choice` y `readData()` los volvía a esparcir. La frase, la ciudad, el país, el mes y el año se quedaban con el valor de cuando se abrió la app. Ahora `write` guarda solo la cámara (`camera-panel.ts`).
- Probado en el navegador: todas las ideas, en móvil y escritorio. El gesto táctil de la lupa se probó con eventos sintéticos, no en un iPhone.

### Pendiente

- Que el usuario pruebe la 0.3.0 en el iPhone, el iPad y el Mac, sobre todo la lupa con el dedo.
- P2 sin aplicar porque cambian el aspecto: el foco de la miniatura elegida y `--mark` algo más oscuro en claro. P3 en `propuestas/fase4-auditoria.md`.
- Desplegado el 2026-12-02 (commit f98e3d6, versión 0.3.0), con el visto bueno del usuario.

### Fase 6 · Rediseño Liquid Glass (propuesta, 2026-12-03)

- El usuario ve la 0.3.0 anticuada y pide estética Apple moderna con Liquid Glass, fácil de usar y con animaciones de fotografía. Es un **rediseño**: se sustituye el mundo cámara retro (cuero, Michroma, Jost).
- `propuestas/fase6-liquid-glass.html` (con `npm run dev`): tres teléfonos interactivos. A «Visor» (app Cámara: modos y obturador, recomendada), B «Estudio» (Fotos/Ajustes de iOS 26, pestañas flotantes), C «Mesa de luz» (diapositivas, lupa de vidrio, cápsula que se expande).
- Común: SF Pro del sistema, vidrio = desenfoque + saturación + filo de luz + reflejo que sigue al dedo. La refracción real no se promete (Safari no la permite).
- Elegida: **B «Estudio»** (2026-12-03).

### Fase 7 · Aplicar «Estudio» (hecha, 2026-12-03, versión 0.4.0)

- Rediseño: `src/style.css` reescrito entero (ya no hay bloques v0.2/v0.3 de CSS; las clases que usa el TS se conservan). `index.html` reordenado con los mismos `id`. Fuera `@fontsource/jost`, `@fontsource/michroma`, `src/assets/leather.png` y `grain.png`, y en `motion.ts` `shutter` y `sheen`.
- Estructura: título grande «Publicación» con @ads_stills y el piloto (punto) debajo; botones de vidrio para tema y «Empezar otra publicación» (lápiz, con `aria-label`). Foto, tira y descripción; grupos Fotos, Marco, Texto (con «Datos de la publicación»), Descripción y Guardar en listas de iOS. Barra de pestañas `sticky` al final de `.columns` (columna derecha en Mac/iPad).
- Tokens: `--fondo`, `--tarjeta`, `--tinta`, `--tinta-2` (#6c6c70 / #98989f, pasan 4,5:1), `--acento` #0071e3 (blanco encima 4,6:1), `--acento-texto`, `--rojo`, vidrio `--g-*`; radios `--r-papel/mini/campo/lista/hoja`; letra 15/17/22/34.
- Bloque `v0.4.0` al final de `main.ts`: reflejo del vidrio (`--lx`/`--ly`), pestañas con gota y seguimiento del scroll, botón redondo `#prepareRound` que pulsa `#prepare` y sigue `progress.value` con un anillo, brillo sobre la foto cuando `#results` se muestra, hoja de contactos con View Transitions (`view-transition-name: foto` solo durante la transición). En `render()` se añadió `fitTools.hidden`.
- Probado en el navegador del Mac a 375 × 812 y 1280 × 800, claro y oscuro: pestañas, contactos, preparar, hoja de cámaras. `npm test`, `typecheck` y `build` en verde. Sin probar en iPhone real ni con lector de pantalla.
- Desplegada el 2026-12-03 (commit 3edc1dc), con el visto bueno del usuario. Falta que la pruebe en iPhone, iPad y Mac.

### 0.4.1 · Lienzo a la medida de Instagram (2026-12-05)
- Medido en @ads_stills: Instagram guarda las verticales a 0,8066 (2160×2678). Con 2160×2700 recortaba unos 22 px de arriba y abajo y el blanco quedaba más fino que en los lados. Las fotos de la app anterior (≈1612×2000) ya tenían esa proporción.
- `OUTPUT_HEIGHT` = 2678; vista previa 1080×1339, miniaturas 120×149, `aspect-ratio: 2160 / 2678`. Margen igual (2 % del ancho = 43 px en los cuatro lados); la vertical queda en 4:5 casi exacto y la horizontal sigue a 5:4.

### 0.4.2 · Simulación de película (2026-12-05)
- Selector «Simulación de película» en Datos de la publicación (tras «Mis cámaras») con las 13 de la Fujifilm X half según su manual (`FILM_SIMULATIONS` en `caption.ts`). En la descripción va `🎞️ <simulación>` debajo de `📷`. Sin etiquetas nuevas. Cada publicación nueva empieza «Sin simulación»; los borradores antiguos sin el campo cargan vacío.
- 0.4.3: la línea 🎞️ va sangrada con dos U+2800 (`FILM_INDENT`), porque Instagram quita los espacios normales al principio de línea.

### 0.4.4 · Sin recuadros de foco en los campos (2026-12-05)
- El usuario veía un recuadro azul al tocar listas y campos («parece de pruebas»). Ahora `:focus { outline: none }` y el anillo solo en `:focus-visible:not(input, select, textarea)` (botones y enlaces con teclado). Los campos solo sombrean la fila (`.fila:focus-within`). Fuera también el filo discontinuo de las fotos recién añadidas (`.recien`); la animación de entrada se queda. No volver a poner contornos en campos.

### Fase 8 · Subir de nivel (propuestas, 2026-12-05)
- El usuario ve la 0.4.x correcta pero simple: quiere que se note mucho trabajo de interfaz y animación sin perder sencillez.
- `propuestas/fase8-niveles.html` (abrir con `npm run dev`). Usa fotos del usuario en `propuestas/fotos/` (fuera de git). A «Luz ambiente» (fondo con la foto desenfocada, copias apiladas que se pasan con el dedo, hoja de vidrio con detenciones), B «Carrete» (tira de película, contador que rueda, cajas de simulación), C «Así se verá» (editar sobre la publicación). Recomendada: A con las cajas de B. El usuario eligió **la A sola**.

### Fase 9 · Aplicar «Luz ambiente» (hecha, 2026-12-05, versión 0.5.0)
- Bloques `v0.5.0` al final de `main.ts` y `style.css`. No toca cálculos: `render()` ahora llama a `renderBase()` entre `ganchos.antesDePintar` y `ganchos.trasPintar`; `writeFields()` avisa con `ganchos.trasCampos`.
- Fondo: `.ambiente` (dos lienzos de 36×45 con la miniatura de la foto elegida, desenfocados por CSS, se cruzan al cambiar) bajo un velo (`--velo`). `body` es transparente.
- Visor: dos `.copia` detrás de `#view` con las fotos siguientes; al cambiar de foto, una captura (`.vuelo`) sale volando y `#view` avanza desde atrás. Pasar con el dedo en `#view` (umbral 60 px), salvo si la foto se encuadra en horizontal: entonces el arrastre sigue moviendo el encuadre. Con ratón, inclinación y `.reflejo`. Al preparar, `.destello`.
- Hoja `#hoja` con `#hojaDentro` (todos los grupos y el pie) y la barra de pestañas. En teléfono es fija abajo, baja (`--hoja-baja`) o alta (`body.hoja-alta`), con asa que se arrastra; se abre al desplazar, al escribir o al tocar una pestaña, y se baja al tocar la foto. En iPad y Mac es la columna derecha. La página ya no se desplaza: lo hace `#hojaDentro` (las pestañas lo escuchan).
- Película: fichas `#filmChips` (radio) que mueven el `<select id="film">` oculto.

### 0.6.0 · Imprimir fotos en A4 (fase 1, 2026-12-07)
- Página aparte `imprimir.html` (segunda entrada en `vite.config.ts`), enlazada desde la cabecera con un botón redondo de impresora (`#irImprimir`). Código en `src/imprimir/`: `maqueta.ts` (cálculo puro en mm), `pdf.ts` (PDF escrito a mano, sin bibliotecas), `comprobacion.ts` (hoja con rectángulo de 15 × 10 cm y regla), `imprimir.ts` (pantalla) e `imprimir.css`. Pruebas en `tests/imprimir.test.ts`.
- Tamaños: carnet DNI 26×32 mm, carnet grande 35×45, 6×9, 9×13, 10×15, 13×18, 15×20, 18×24 y 20×25 cm (este, con aviso: queda a 5 mm del borde). Margen mínimo 5 mm, hueco entre fotos 4 mm; cada tamaño en sus hojas, en la orientación en que caben más; las fotos que no coinciden se giran 90°. Se recortan centradas para rellenar.
- Exactitud: hoja A4 de 595,2756 × 841,8898 pt, foto colocada con su medida en puntos (mm × 72 / 25,4), imágenes a 300 ppp y `/PrintScaling /None`. Comprobado con PDFKit: 210,00 × 297,00 mm. Lo que la app no controla es la ventana de imprimir: hay que elegir escala 100 % / tamaño real; por eso existe la hoja de comprobación.
- Líneas de corte: prolongan cada borde desde las esquinas (empiezan a 1 mm de la foto, hasta 3 mm) y nunca tocan otra foto; en el hueco entre dos fotos alineadas forman una sola línea. Gris 0,35, 0,12 mm.
- iPhone/iPad: «Imprimir…» abre el menú de compartir con el PDF (allí está «Imprimir»). Ordenador: abre el PDF en otra pestaña; también «Guardar PDF».
- No guarda nada entre visitas. Pendiente (fases 2 y 3): mezclar tamaños en una hoja, mover el encuadre de cada foto y «Foto entera».

### 0.7.0 · Imprimir, fase 2: Polaroid, hojas mezcladas y encuadre (2026-12-07)
- Tamaño **Polaroid** (clásica 600 / i-Type): copia de 88 × 107 mm con la foto cuadrada de 79 × 79 y marco blanco (arriba 6, lados 4,5, abajo 22 mm). `Tamano.marco`; las copias con marco van siempre de pie y su foto cuadrada nunca se gira. El marco es el propio papel: no se dibuja en el PDF; en la vista previa lleva un contorno gris muy claro solo en pantalla. Caben 4 por A4.
- `Colocacion` tiene ahora `foto` (dónde va la imagen dentro de la copia) y `Hoja.tamanos` (lista) en vez de `tamanoId`.
- **Hojas mezcladas**: primero hojas llenas de cada tamaño en rejilla; lo que sobra de cada tamaño se coloca junto con MaxRects (mejor ajuste por el lado corto, con giro salvo marcos) y se centra. Solo se usa si gasta menos hojas que dejar cada resto en su hoja. Probado con 150 combinaciones al azar.
- **Encuadre** por foto (`Encuadre`: `rellenar` con posición x/y de 0 a 1, o `entera`), editable tocando la miniatura: diálogo con la copia derecha (con su marco), arrastre con el dedo o flechas, «Recortar / Foto entera» y «Centrar». `recorte()` en `maqueta.ts` decide qué trozo se dibuja; lo usan la vista previa, la miniatura y el PDF.
- Pendiente (fase 3): recordar el trabajo entre visitas y pulir la impresión.

- Desplegada la 0.7.0 el 2026-12-07 (commit d70c88a), con el visto bueno del usuario. Falta que pruebe la impresión en el iPhone y con su impresora.
- 2026-12-07: el usuario imprimió la hoja de comprobación y las medidas salieron exactas con su impresora.

### 0.8.0 · Imprimir, fase 3: recuerda el trabajo (2026-12-07)
- `DraftStore` es genérico (`DraftStore<S extends { photos: { id }[] }>`); «Imprimir» usa su propia base de datos `ads_stills_imprimir` y no toca el borrador de la publicación. Estado en `src/imprimir/trabajo.ts` (`Trabajo`, `leerTrabajo` corrige lo dañado o de versiones viejas y descarta fotos sin imagen). Guarda con `Autosave` en cada cambio y al ocultar la página; al volver, «Siguen aquí las N fotos de la última vez».
- «Quitar todas las fotos» (pide confirmación). Aviso rojo si no se puede guardar.
- El PDF lleva título (`/Info`): «Fotos para imprimir: N hojas A4», que es lo que enseña la cola de impresión. El botón dice «Preparar N hojas».
- Probado en el navegador: recargar conserva tamaño, copias y «Foto entera»; quitar todas y recargar deja la página vacía.
- Desplegada la 0.8.0 el 2026-12-07 (commit f7104e8). El push dio «startup_failure» y la siguiente ejecución se quedó en cola; una nueva ejecución manual (`gh workflow run "Publicar en GitHub Pages" --ref main`) publicó bien.
