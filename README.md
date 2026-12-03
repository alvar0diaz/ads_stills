# ads_stills: marco y texto

App web instalable (PWA) para preparar publicaciones de fotografía en iPhone, iPad y Mac: marco 4:5, descripción y guardado de las imágenes. La publicación se termina a mano en Instagram.

**Web:** <https://alvar0diaz.github.io/ads_stills/>

Las fotos y los textos se quedan en el dispositivo. No hay servidor propio, cuentas, analítica, claves ni servicios de pago.

## Instalar

La primera vez hace falta conexión. Espera a que abajo ponga «Lista para usar sin conexión».

| Dispositivo | Pasos |
|---|---|
| iPhone y iPad | Abrir la web en Safari → Compartir → **Añadir a pantalla de inicio** |
| Mac | Abrir la web en Safari → Archivo → **Añadir al Dock** |

Usa la app desde su icono. Cada instalación (y Safari por separado) tiene su propio borrador y su propia lista de cámaras; no se sincronizan.

## Usar

1. **Mis cámaras** (en «Texto», dentro de «Datos de la publicación»): añade tus cámaras, con sus etiquetas si quieres, y marca la predeterminada. «Otra» permite escribir una sin guardarla.
2. **Elegir fotos** (en el Mac, también arrastrándolas). Hasta 20.
3. Ordena, elige «Recortar» o «Foto entera», encuadra y ajusta el grosor del marco. Para revisar un detalle, mantén pulsada la foto (en el Mac, ⌥ con el ratón encima): sale una lupa.
4. Escribe la frase y los datos. Si retocas la descripción, no se pisa hasta que pulses «Rehacer descripción», que antes te enseña qué líneas se pierden y cuáles entran. Bajo la película ves cómo quedará; «Editar texto» te lleva al campo.
5. **Preparar N fotos** y después guardarlas.

Las imágenes salen a 2160 × 2700, JPEG, como `ads_stills_01.jpg`, `02`…

Para publicar, guarda las imágenes y súbelas a mano en Instagram.

### Tema

El botón del sol o la luna, arriba a la derecha, cambia entre claro y oscuro. Mientras no lo toques, o si lo devuelves al tema del dispositivo, la app sigue al sistema.

### Borrador y actualizaciones

- El borrador se guarda solo y sobrevive a cerrar la app. «Empezar otra publicación» lo borra.
- No es una copia de seguridad: borrar los datos del sitio, desinstalar la app o la falta de espacio pueden eliminarlo, junto con la lista de cámaras.
- Cuando haya versión nueva aparece un aviso; «Actualizar» conserva el borrador.
- El icono de la pantalla de inicio no cambia solo: para renovarlo hay que quitar la app y volver a añadirla, lo que **borra el borrador y las cámaras** de esa instalación.

### Si algo falla

| Problema | Qué hacer |
|---|---|
| Una foto HEIC no abre | Usar Safari o convertirla a JPEG |
| No aparece «Guardar imágenes» | Mantener pulsada cada foto preparada, o guardar de una en una |
| Safari del Mac solo baja una foto | Permitir las descargas múltiples para la web |
| No aparece el aviso de actualización | Cerrar la app del todo y abrirla con conexión |

## Versiones

- **0.4.0** (diciembre de 2026): nuevo diseño «Estudio», al estilo de iOS 26 con Liquid Glass. Título grande, la foto como protagonista, ajustes en listas agrupadas y una barra de pestañas de vidrio flotante (Fotos, Marco, Texto) con un botón redondo para preparar las fotos, cuyo anillo se llena con el progreso. Hoja de contactos para ver todas las fotos juntas, brillo de papel cuando quedan listas y revelado tipo Polaroid. Letra del sistema (SF Pro); fuera Michroma, Jost y las texturas de cuero. «Empezar otra publicación» pasa a ser el botón del lápiz. Bloques `v0.4.0` en `src/main.ts`; `src/style.css` se reescribe entero.
- **0.3.0** (diciembre de 2026): la app dice qué ha cambiado. Fotos nuevas marcadas en la tira, que avisa si hay más; lupa sobre la vista previa; la línea de la descripción que cambia se resalta; «Rehacer descripción» enseña qué se pierde y qué entra; «Copiada ✓» en el botón; «Preparar» late si hay que repetir y su cifra rueda; la cámara guardada se señala. **Corrige** que la frase, la ciudad, el país, el mes y el año no se aplicaran a la descripción después de abrir la app (fallo desde la 0.1.0). Bloques `v0.3.0`.
- **0.2.1** (diciembre de 2026): arreglos de la auditoría. Campos con filo claro en tema oscuro, contador «Foto 2 de 3» para lector de pantalla y revelado sin desenfoque (más ligero con muchas fotos). Bloques `v0.2.1`.
- **0.2.0** (diciembre de 2026): la cámara se reduce a la tapa y el visor; los ajustes van sin placas. La descripción se ve bajo la foto. Textos más precisos en los botones. Código nuevo marcado con `v0.2.0` en `src/style.css` y `src/main.ts`.
- **0.1.0** (noviembre de 2026): primera versión publicada.

## Desarrollo

Requiere Node 22.12 o posterior (en este Mac, `~/.local/node/bin`).

```bash
npm ci
npm run dev
```

- En el Mac basta con hacer doble clic en `probar.command`.
- `npm test`: pruebas automáticas.
- Con `npm run dev`, abrir `/tests/browser.html`: tamaño de salida, márgenes y orientación EXIF en un navegador real.
- `npm run build` y `npm run preview`: la versión con service worker, en `/ads_stills/`.
- `python3 scripts/icons.py` y `python3 scripts/textures.py`: regeneran iconos y texturas.

| Archivo | Contenido |
|---|---|
| `src/frame.ts` | Geometría y dibujo del marco |
| `src/caption.ts` | Descripción y etiquetas |
| `src/cameras.ts`, `src/camera-panel.ts` | Cámaras guardadas |
| `src/draft.ts`, `src/autosave.ts` | Borrador en IndexedDB |
| `src/share.ts`, `src/save-panel.ts` | Compartir y descargar |
| `src/style.css`, `src/develop.ts` | Aspecto (diseño «Estudio», claro y oscuro) y animación de revelado |

La app usa la letra del sistema (SF Pro en iPhone, iPad y Mac); no incluye letras propias.

## Despliegue

Cada envío a `main` ejecuta `.github/workflows/pages.yml`: instala, prueba, compila y publica en GitHub Pages. Si una prueba falla, no se publica.

```bash
git push origin main
```

Para publicarlo desde cero en otro repositorio:

1. Crear un repositorio **público** (el plan gratuito de GitHub lo exige para Pages).
2. Cambiar `PAGES_BASE` en `vite.config.ts` por `/<nombre-del-repositorio>/`.
3. En el repositorio: Settings → Pages → Source → **GitHub Actions**.
4. Enviar `main`.

Cambiar de dirección obliga a reinstalar la app y se pierden borradores y cámaras.

Límites de GitHub Pages (consultados en noviembre de 2026): sitio de hasta 1 GB y 100 GB de tráfico al mes como límite orientativo. [Condiciones vigentes](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).
