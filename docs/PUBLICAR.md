# Publicar una versión

GitHub Pages publica la rama `main` tal cual. Los teléfonos reciben la versión nueva así:

1. `app.js` revisa `version.json` al abrir, al volver a la app y cada 30 min.
2. Si la versión publicada es distinta de su `APP_VERSION`, muestra arriba **"Hay una versión nueva · Actualizar"**.
3. Al actualizar, la app recarga (el service worker pide los archivos "sin caché" con revalidación).
4. Después de recargar, si la versión cambió desde la última vista en ese teléfono (`futari-version` en
   localStorage), muestra **Novedades**: todas las notas de `history` desde esa versión hasta la actual (acumulado).

## Número de versión (desde 1.0.0, noviembre 2026)

`MAYOR.MENOR.ARREGLO`, como texto (`'1.0.0'`):
- **ARREGLO** (1.0.0 → 1.0.1): solo arreglos o ajustes chicos.
- **MENOR** (1.0.1 → 1.1.0): una tanda con cosas nuevas o mejoras visibles; el arreglo vuelve a 0.
- **MAYOR** (1.4.2 → 2.0.0): un cambio grande (rediseño, algo que cambia cómo se usa la app).

Las de antes eran un número suelto (`'1'` a `'76'`) y siguen así en `history`. `vnum()` de core.js las toma como
0.N.0 para comparar y `vlabel()` las muestra como «0.N». Para comparar versiones usa siempre `vnum`, nunca `Number`.
La versión se ve al final de Ajustes y en el título de Novedades.

## Pasos (siempre los tres iguales)

1. `app.js`: `export const APP_VERSION = 'X.Y.Z';`
2. `sw.js`: `const CACHE = 'nosotros-vX.Y.Z';` (y agrega a `FILES` cualquier archivo nuevo).
3. `version.json`:
   ```json
   {
     "version": "X.Y.Z",
     "notes": ["…notas de esta versión…"],
     "history": [
       { "version": "X.Y.Z", "notes": ["…las mismas notas…"] },
       { "version": "la anterior", "notes": ["…"] }
     ]
   }
   ```
   - `notes` (arriba) = las de la versión actual; la primera se muestra en la barrita de "Hay una versión nueva".
   - `history`: agrega la nueva **al principio**, no borres las anteriores.
   - Notas cortas, en español, pensadas para la pareja (qué pueden hacer ahora), no técnicas.
   - **Lo de Administración no va en las novedades** (la pareja también las ve). Si la versión solo trae cambios de
     Administración o internos, deja `notes: []` (y así en `history`): no sale la ventana de Novedades y la barrita
     dice «Mejoras y arreglos».
   - Guárdalo como UTF-8 **sin BOM** y verifica que es JSON válido.
4. Probar en el emulador (docs/PRUEBAS.md).
5. Commit y push:
   ```bash
   git add -A
   git -c user.email="SebasChaves@users.noreply.github.com" commit -m "Descripción en español

   Co-Authored-By: ..."
   git push origin main
   ```
   Si el push pide credenciales, que el usuario lo haga en una terminal (Git Credential Manager).
6. Confirmar que está en vivo (1–2 min): `https://sebaschaves.github.io/nosotros/version.json` debe mostrar la versión nueva.
7. Contarle al usuario qué cambió y qué falta comprobar en los teléfonos.

## Publicar sin avisos (1.78.0)

Si el dueño pide que no salga «Hay una versión nueva» ni Novedades: sube `app.js` y `sw.js` como siempre, pero en
`version.json` deja `version` y `notes` como estaban y pon `"latest": "X.Y.Z"` con la versión publicada, y en `history` la
nueva con `notes: []`. No agregues paso en `tour.js`. Los teléfonos la reciben solos la próxima vez que **abren** la app (el
service worker pide primero a la red). `version` tiene que seguir siendo la última anunciada: las copias viejas solo miran ese campo.
**La siguiente versión normal:** sube `version` y quita `latest`.

## Notas

- Archivos de diseño o maquetas sueltas (`*-futari.html`, `propuestas-diseno.html`) no son parte de la app. Hay varios
  en `.gitignore`; si creas otro, agrégalo ahí para no publicarlo.
- Administración tiene "Forzar actualización" (borra caché y service worker de ese teléfono) por si alguno se queda pegado.
- Si cambias `manifest.json` (por ejemplo accesos directos), Android puede tardar hasta un día en aplicarlo a la app instalada.

## Guía «✨ Lo nuevo en Futari» (tour.js)

Además de las notas de Novedades, cada tanda con algo nuevo y visible lleva su paso en la guía:
1. En `tour.js`, crea el paso (`{ screen, emoji, title, text, list }`; `screen` lleva a esa pantalla).
2. Agrégalo en `NEW_BY_VERSION` bajo el número siguiente y sube `TOUR_VERSION` a ese número. Si ya subiste la guía en
   esa misma tanda sin publicar, agrégalo al mismo número.
3. Si es algo importante para alguien que recién instala, súmalo también a `STEPS` (la guía completa).
A quien ya conocía la app le sale una vez solo lo que no ha visto, después de cerrar Novedades.
