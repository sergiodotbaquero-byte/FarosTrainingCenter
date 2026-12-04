# Modelo 3D de la Zona Virtual — licencias

## Modelo anatómico

Archivos: `human-muscle-rig.lite.meshopt.glb`, `cuerpo3d.json`.

human-muscle-rig © 2026 Robin Neubauer, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Adapted from BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International (https://dbarchive.biosciencedbc.jp/en/bodyparts3d/).

Origen: https://github.com/robin38n/human-muscle-rig, versión 0.2.0-alpha.1 (commit 62cbd52), construido por FAROS con el pipeline del propio repositorio.

Cambios de FAROS: `cuerpo3d.json` es un recorte de `human-muscle-rig.json` con solo los campos que usa la app (`scripts/cuerpo3d.mjs`). El GLB va sin cambios. La app repinta la paleta de colores para resaltar músculos y posa el esqueleto con sus propios ángulos.

El aviso completo del modelo está en `human-muscle-rig.NOTICE.md`, en esta misma carpeta.

## Código del rig

`src/components/virtual/animaciones/cuerpo3d/rig.ts` está adaptado de `viewer/src/engine/rig.ts` de human-muscle-rig, con esta licencia:

```
MIT License

Copyright (c) 2026 Robin Neubauer

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
