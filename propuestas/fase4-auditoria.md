# Auditoría técnica de ads_stills 0.2.0

Fecha: 2 de diciembre de 2026. Método: skill `impeccable`, modo `audit`, sin su lanzador (descarga un binario externo), así que no se ejecutó el detector automático ni `audit-storage`. Todo lo medido sale de la app real en Chromium (panel del navegador de Claude), con un script que recorre la página.

**Qué se midió**

- Anchos: 320, 375, 501 y 1280 px.
- Los dos temas: carbón (oscuro) y plata (claro).
- Estados: con 3 fotos, fotos preparadas, diálogo «Mis cámaras» abierto, aviso de actualización, error de carga, aviso de texto desfasado y error del borrador.

**Qué no se probó:** gestos táctiles reales en iPhone o iPad (solo hubo viewport emulado), Safari y lector de pantalla real.

## Nota

| # | Dimensión | Nota | Hallazgo principal |
|---|---|---|---|
| 1 | Accesibilidad | 3 | En oscuro, el borde de los campos no se distingue del cuero (1,1:1) |
| 2 | Rendimiento | 3 | El revelado anima `filter` con `blur` sobre hasta 20 imágenes de 2160 × 2700 |
| 3 | Temas | 3 | Dos temas completos; 23 colores escritos a mano, casi todos a propósito (película negra) |
| 4 | Adaptación | 3 | Sin desbordamiento ni toques pequeños; gestos táctiles sin probar en un dispositivo |
| 5 | Coherencia | 3 | Mundo propio y coherente; un aviso con barra lateral |
| **Total** | | **15/20** | **Bien** |

## Coherencia: aprobada

La app expresa un sistema propio (cámara de carrete: cuero, metal, fechador naranja) y no se puede confundir con otra. La versión 0.2.0 concentra ese mundo en la tapa y el visor, y deja los ajustes como controles normales, que es lo que pide el modo «Operate». Los colores tienen papel fijo: el naranja marca lo elegido, el foco y el contador; el rojo claro, los errores.

## Resumen

- 0 P0, 1 P1, 4 P2, 5 P3.
- Contraste de texto: **ningún fallo** en ningún ancho, tema ni estado. Se midió contra el peor punto de cada degradado y contra el tono más claro de la textura de cuero (gris 42).
- Tamaño de lo que se toca: **todo ≥ 44 × 44 px** en móvil y escritorio.
- Nombres accesibles: **todos los controles tienen nombre**.
- Foco de teclado: **visible en todos** (contorno de 2 px). La cabecera fija no tapa el foco al ir hacia atrás con ⇧ Tab (23 pasos comprobados).
- Desbordamiento horizontal: **ninguno** a 320 px, ni con el espaciado de texto ampliado de WCAG 1.4.12.
- «Reducir movimiento»: cubierto en CSS y en JS (`calm()`), incluido el desplazamiento nuevo de «Editar texto».

## Fallos

### P1

**[P1] Borde de los campos invisible en tema oscuro**
- **Dónde:** `src/style.css`, campos (`input[type="text"]`, `textarea`, `select`) y el bloque `v0.2.0`, que quitó la placa de detrás.
- **Categoría:** accesibilidad.
- **Efecto:** el campo (#211f1d) y su borde (#171514) quedan a 1,1:1 del cuero. Un campo vacío solo se reconoce por su etiqueta y el texto de ejemplo. Antes de la 0.2.0, sobre la placa, era 1,6:1: ya fallaba, pero menos.
- **Norma:** WCAG 2.2, 1.4.11 (contraste de elementos que no son texto, AA).
- **Arreglo:** en oscuro, borde de 1 px con ≥ 3:1 frente al cuero, por ejemplo `rgb(255 255 255 / .35)`. **Cambia el aspecto** (los campos ganan un filo claro), así que no lo he aplicado.
- **Comando:** `/impeccable polish`.

### P2

**[P2] El contador no llega al lector de pantalla**
- **Dónde:** `src/motion.ts`, `setCounter`, que pone `aria-label` en un `<span>` sin rol, con las cifras en `aria-hidden`.
- **Efecto:** «Foto 2 de 3» no se anuncia. La tira sí dice qué miniatura está elegida, así que hay alternativa.
- **Norma:** WCAG 4.1.2 (el `aria-label` no vale en un elemento genérico).
- **Arreglo:** texto oculto visualmente con «Foto 2 de 3» en lugar del `aria-label`. No cambia el aspecto.
- **Comando:** `/impeccable harden`.

**[P2] El foco de la miniatura elegida no se distingue de la selección**
- **Dónde:** `.strip button[aria-pressed="true"]`, con contorno naranja de 3 px. El foco es otro contorno naranja.
- **Efecto:** al llegar con Tab a la tira no cambia nada visible.
- **Norma:** WCAG 2.4.7 (foco visible).
- **Arreglo:** un foco con otra forma (doble contorno o separación mayor). Cambia el aspecto.
- **Comando:** `/impeccable polish`.

**[P2] Foco justo en el límite en tema claro, en la parte baja del visor**
- **Dónde:** el contorno #a64700 sobre la placa plateada en su tono más bajo (#bbb7b0), alrededor de «Editar texto» y la tira.
- **Efecto:** 2,98:1, una décima por debajo de 3:1. Sobre el resto de la plata da 3,87:1.
- **Norma:** WCAG 1.4.11.
- **Arreglo:** oscurecer `--mark` en claro (por ejemplo, #8f3d00) o subir el contorno a 3 px.
- **Comando:** `/impeccable colorize`.

**[P2] Revelado costoso con muchas fotos**
- **Dónde:** `.developing` (`filter` con `blur`, `sepia` y `contrast` durante 2,4 s) sobre cada imagen preparada. Además, las `<img>` de resultados no llevan `decoding="async"`.
- **Efecto:** con 20 fotos de 2160 × 2700 en un iPhone, posibles tirones y picos de memoria al mostrar los resultados.
- **Arreglo:** `decoding="async"` en las imágenes y quitar el `blur` del revelado (el `sepia` y el `contrast` bastan para el efecto).
- **Comando:** `/impeccable optimize`.

### P3

- **[P3] Barra lateral en el aviso «Has cambiado datos…».** `.notice` usa `border-left: 3px`, un recurso que `craft-floor` prohíbe. Lo mejor es un borde completo o un fondo tintado. Comando: `/impeccable polish`.
- **[P3] Pista de los deslizadores casi invisible en oscuro.** #100f0e sobre el cuero, a 1,33:1. El mando estriado sí se ve, por eso es P3.
- **[P3] Colores escritos a mano.** Hay 23 valores sueltos: película #0c0b0a, pista #100f0e, luz roja del progreso #d6331f, dial y flash. Son a propósito (no cambian con el tema), pero conviene pasarlos a variables (`--pelicula`, `--laboratorio`). Comando: `/impeccable document`.
- **[P3] Letra en px.** Las escalas nuevas (`--t-*`) y el cuerpo de 17 px no siguen el tamaño de letra que elija el usuario en el navegador. En iOS, el tamaño de texto del sistema no afecta a una web, así que el impacto es pequeño.
- **[P3] Orden del tabulador en Mac e iPad.** Se pasa por «Fotos» (derecha) antes que por el visor (izquierda). El orden lógico se mantiene, pero no coincide con el visual.

## Patrones

- Las variables de color están completas para los dos temas, pero el «negro de película» y los adornos de la tapa siguen sueltos.
- Los fallos que quedan son de **contraste de elementos que no son texto** (bordes, pistas, foco), no de texto: el sistema cuida la letra mejor que los contornos.

## Lo que funciona

- Todo el texto pasa 4,5:1, también sobre placas con grano y sobre el cuero, en los dos temas.
- Todos los controles miden ≥ 44 px, y no hay desbordamiento a 320 px.
- «Reducir movimiento» está pensado y no es un apagado general: el contador muestra la cifra final y el obturador no se dispara.
- Avisos con `role="status"` y `role="alert"`, diálogo nativo, `<main inert>` mientras se carga el borrador y campos de 17 px, que evitan el zoom de iOS.
- La cabecera fija no tapa el foco.

## Acciones recomendadas

1. **[P1] `/impeccable polish`:** borde de los campos en tema oscuro (necesita tu visto bueno porque cambia el aspecto).
2. **[P2] `/impeccable harden`:** texto oculto para el contador.
3. **[P2] `/impeccable polish`:** foco distinto de la selección en la tira.
4. **[P2] `/impeccable colorize`:** `--mark` algo más oscuro en tema claro.
5. **[P2] `/impeccable optimize`:** `decoding="async"` y revelado sin `blur`.
6. **[P3] `/impeccable document`:** pasar a variables los colores sueltos y quitar la barra lateral del aviso.
7. `/impeccable polish` como repaso final.

## Arreglos aplicados (versión 0.2.1, con el visto bueno del usuario)

- **P1, borde de los campos en oscuro:** `--campo-borde: #8a847a`, con 3,8:1 frente al cuero más claro y 4,3:1 frente al interior del campo. En claro sigue `--edge`.
- **P2, contador:** `setCounter` pone «Foto 2 de 3» como texto oculto (`.solo-lector`) en lugar del `aria-label`.
- **P2, revelado:** se quita el `blur` de `@keyframes develop` y las imágenes llevan `decoding="async"`.

Quedan como lista: el foco de la tira (P2), el contorno del foco en claro (P2) y los P3.
