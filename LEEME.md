# Cuadros AR

Página web de realidad aumentada: apuntas la cámara a un cuadro, sale un vinilo girando encima y suena su canción. Funciona en iPhone (Safari) y Android (Chrome), sin instalar nada.

## Cómo probarlo en el computador

```powershell
python CuadrosAR/servidor.py 8090
```

Abre http://localhost:8090 (la página) o http://localhost:8090/compilar.html (el compilador).

## Agregar un cuadro

1. Saca una foto del cuadro de frente, sin reflejos y recortada al borde. Guárdala en `cuadros/imagenes/`.
2. (Opcional) Pon la portada del álbum (cuadrada) en `cuadros/portadas/`.
3. Sube la canción a Google Drive → Compartir → "Cualquier persona con el enlace" → Copiar enlace.
4. Agrega una ficha en `cuadros.json`:

```json
{
  "id": "ariana",
  "imagen": "cuadros/imagenes/ariana.jpg",
  "titulo": "Nombre de la canción",
  "artista": "Artista",
  "portada": "cuadros/portadas/ariana.jpg",
  "cancion": "https://drive.google.com/file/d/XXXXXXXX/view?usp=sharing",
  "color": "#ff4f8b"
}
```

5. Con el servidor corriendo, abre `compilar.html` y aprieta **Compilar cuadros**. Así se regenera `cuadros/targets.mind`.

`cancion` acepta un enlace de Drive tal cual lo copias o una ruta local (por ejemplo, `audio/prueba.wav`).

## Publicarlo

La cámara del celular solo funciona con **https**. Sube la carpeta `CuadrosAR` completa a GitHub Pages, Netlify o Cloudflare Pages. `servidor.py` y `compilar.html` son solo para usarlos en tu computador.
