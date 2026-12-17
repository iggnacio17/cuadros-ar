import http.server
import json
import os
import re
import shutil
import socketserver
import subprocess
import sys
import urllib.request
from urllib.parse import parse_qs, urlparse

RAIZ = os.path.dirname(os.path.abspath(__file__))
PUERTO = int(sys.argv[1]) if len(sys.argv) > 1 else 8090
CARPETAS_FOTOS = ("cuadros/imagenes/", "cuadros/portadas/")
EXTENSIONES = (".jpg", ".jpeg", ".png", ".webp")


def ruta_segura(relativa):
    relativa = relativa.replace("\\", "/").lstrip("/")
    if not relativa.startswith(CARPETAS_FOTOS) or not relativa.lower().endswith(EXTENSIONES):
        return None
    completa = os.path.normpath(os.path.join(RAIZ, relativa))
    base = os.path.normpath(os.path.join(RAIZ, "cuadros"))
    return completa if completa.startswith(base + os.sep) else None


def git():
    encontrado = shutil.which("git")
    if encontrado:
        return encontrado
    for candidato in (r"C:\Program Files\Git\cmd\git.exe", r"C:\Program Files (x86)\Git\cmd\git.exe"):
        if os.path.exists(candidato):
            return candidato
    return None


def correr(*args):
    p = subprocess.run([git(), *args], cwd=RAIZ, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return p.returncode, (p.stdout + p.stderr).strip()


TIPOS_AUDIO = {"audio/mpeg": ".mp3", "audio/mp3": ".mp3", "audio/mp4": ".m4a", "audio/x-m4a": ".m4a", "audio/aac": ".aac", "audio/wav": ".wav", "audio/x-wav": ".wav", "audio/ogg": ".ogg", "audio/webm": ".webm", "audio/flac": ".flac"}
LIMITE_AUDIO = 95 * 1024 * 1024


def traer_drive(url):
    m = re.search(r"/d/([\w-]{10,})", url) or re.search(r"[?&]id=([\w-]{10,})", url)
    if not m:
        raise ValueError("No reconozco ese link de Drive")
    ident = m.group(1)
    os.makedirs(os.path.join(RAIZ, "audio"), exist_ok=True)
    for ext in set(TIPOS_AUDIO.values()):
        existente = os.path.join(RAIZ, "audio", ident + ext)
        if os.path.exists(existente):
            return f"audio/{ident}{ext}"
    pedido = urllib.request.Request(
        f"https://drive.usercontent.google.com/download?id={ident}&export=download&confirm=t",
        headers={"User-Agent": "Mozilla/5.0"},
    )
    with urllib.request.urlopen(pedido, timeout=120) as r:
        tipo = r.headers.get("Content-Type", "").split(";")[0].strip().lower()
        if tipo not in TIPOS_AUDIO:
            raise ValueError("Drive no entregó un audio. Revisa que esté compartido como 'Cualquier persona con el enlace' y que sea mp3, m4a o wav.")
        datos = r.read(LIMITE_AUDIO + 1)
    if len(datos) > LIMITE_AUDIO:
        raise ValueError("La canción pesa más de 95 MB, GitHub no la acepta.")
    relativa = f"audio/{ident}{TIPOS_AUDIO[tipo]}"
    with open(os.path.join(RAIZ, relativa), "wb") as f:
        f.write(datos)
    return relativa


def limpiar_fotos(catalogo):
    usadas = set()
    for c in catalogo.get("cuadros", []):
        for clave in ("imagen", "portada"):
            if c.get(clave):
                usadas.add(os.path.normpath(os.path.join(RAIZ, c[clave])))
        for s in c.get("canciones", []):
            for clave in ("archivo", "cancion"):
                if s.get(clave) and not s[clave].startswith("http"):
                    usadas.add(os.path.normpath(os.path.join(RAIZ, s[clave])))
    borradas = 0
    carpeta_audio = os.path.join(RAIZ, "audio")
    if os.path.isdir(carpeta_audio):
        for nombre in os.listdir(carpeta_audio):
            completa = os.path.normpath(os.path.join(carpeta_audio, nombre))
            if completa not in usadas:
                os.remove(completa)
                borradas += 1
    for carpeta in CARPETAS_FOTOS:
        ruta = os.path.join(RAIZ, carpeta)
        if not os.path.isdir(ruta):
            continue
        for nombre in os.listdir(ruta):
            completa = os.path.normpath(os.path.join(ruta, nombre))
            if nombre.lower().endswith(EXTENSIONES) and completa not in usadas:
                os.remove(completa)
                borradas += 1
    return borradas


class Manejador(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=RAIZ, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def responder(self, codigo, datos):
        cuerpo = json.dumps(datos, ensure_ascii=False).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def leer(self):
        return self.rfile.read(int(self.headers.get("Content-Length", 0)))

    def do_GET(self):
        if urlparse(self.path).path == "/api/estado":
            self.responder(200, {"ok": True, "git": bool(git())})
            return
        rango = self.headers.get("Range", "")
        ruta = self.translate_path(self.path)
        if rango.startswith("bytes=") and os.path.isfile(ruta):
            self.enviar_rango(ruta, rango)
            return
        super().do_GET()

    def enviar_rango(self, ruta, rango):
        total = os.path.getsize(ruta)
        inicio_txt, _, fin_txt = rango[6:].split(",")[0].partition("-")
        if inicio_txt:
            inicio = int(inicio_txt)
            fin = int(fin_txt) if fin_txt else total - 1
        else:
            inicio = max(0, total - int(fin_txt))
            fin = total - 1
        fin = min(fin, total - 1)
        if inicio > fin:
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{total}")
            self.end_headers()
            return
        largo = fin - inicio + 1
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(ruta))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Range", f"bytes {inicio}-{fin}/{total}")
        self.send_header("Content-Length", str(largo))
        self.end_headers()
        with open(ruta, "rb") as f:
            f.seek(inicio)
            restante = largo
            while restante > 0:
                trozo = f.read(min(65536, restante))
                if not trozo:
                    break
                self.wfile.write(trozo)
                restante -= len(trozo)

    def do_POST(self):
        url = urlparse(self.path)
        try:
            if url.path == "/api/archivo":
                ruta = ruta_segura(parse_qs(url.query).get("ruta", [""])[0])
                if not ruta:
                    self.responder(400, {"ok": False, "error": "Ruta no permitida"})
                    return
                os.makedirs(os.path.dirname(ruta), exist_ok=True)
                with open(ruta, "wb") as f:
                    f.write(self.leer())
                self.responder(200, {"ok": True})
            elif url.path == "/api/traer":
                enlace = parse_qs(url.query).get("url", [""])[0]
                try:
                    self.responder(200, {"ok": True, "ruta": traer_drive(enlace)})
                except Exception as e:
                    self.responder(400, {"ok": False, "error": str(e)})
            elif url.path == "/api/targets":
                with open(os.path.join(RAIZ, "cuadros", "targets.mind"), "wb") as f:
                    f.write(self.leer())
                self.responder(200, {"ok": True})
            elif url.path == "/api/catalogo":
                catalogo = json.loads(self.leer().decode("utf-8"))
                with open(os.path.join(RAIZ, "cuadros.json"), "w", encoding="utf-8") as f:
                    json.dump(catalogo, f, ensure_ascii=False, indent=2)
                    f.write("\n")
                self.responder(200, {"ok": True, "borradas": limpiar_fotos(catalogo)})
            elif url.path == "/api/publicar":
                if not git():
                    self.responder(500, {"ok": False, "salida": "No encontré git instalado."})
                    return
                salida = []
                for args in (("add", "-A"), ("commit", "-m", "Catálogo actualizado"), ("push",)):
                    codigo, texto = correr(*args)
                    salida.append(f"$ git {' '.join(args)}\n{texto}")
                    if codigo != 0 and args[0] != "commit":
                        self.responder(500, {"ok": False, "salida": "\n\n".join(salida)})
                        return
                self.responder(200, {"ok": True, "salida": "\n\n".join(salida)})
            else:
                self.responder(404, {"ok": False, "error": "No existe"})
        except Exception as e:
            self.responder(500, {"ok": False, "error": str(e)})


socketserver.TCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(("127.0.0.1", PUERTO), Manejador) as servidor:
    print(f"Cuadros AR en http://localhost:{PUERTO}")
    print(f"Editor del catálogo: http://localhost:{PUERTO}/editor.html")
    print("Deja esta ventana abierta mientras usas el editor.")
    servidor.serve_forever()
