import http.server
import os
import socketserver
import sys

RAIZ = os.path.dirname(os.path.abspath(__file__))
PUERTO = int(sys.argv[1]) if len(sys.argv) > 1 else 8090


class Manejador(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=RAIZ, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        if self.path != "/guardar-targets":
            self.send_error(404)
            return
        largo = int(self.headers.get("Content-Length", 0))
        datos = self.rfile.read(largo)
        destino = os.path.join(RAIZ, "cuadros", "targets.mind")
        os.makedirs(os.path.dirname(destino), exist_ok=True)
        with open(destino, "wb") as f:
            f.write(datos)
        self.send_response(200)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.end_headers()
        self.wfile.write(f"Guardado ({len(datos)} bytes)".encode("utf-8"))


socketserver.TCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(("", PUERTO), Manejador) as servidor:
    print(f"Cuadros AR en http://localhost:{PUERTO}")
    servidor.serve_forever()
