window.enlaceDirecto = url => {
  if (!url || !/google\.com/.test(url)) return url;
  const m = url.match(/\/d\/([\w-]{10,})/) || url.match(/[?&]id=([\w-]{10,})/);
  return m ? `https://drive.usercontent.google.com/download?id=${m[1]}&export=download&confirm=t` : url;
};

window.revisarEnlace = url => {
  const u = (url || "").trim();
  if (!u) return { ok: false, texto: "Falta el link" };
  if (/drive\.google\.com\/drive\/(u\/\d+\/)?folders/.test(u)) return { ok: false, texto: "Ese es el link de una carpeta. Necesito el link de la canción." };
  if (/google\.com/.test(u)) {
    return /\/d\/[\w-]{10,}|[?&]id=[\w-]{10,}/.test(u) ? { ok: true, texto: "Link de Drive" } : { ok: false, texto: "No reconozco este link de Drive" };
  }
  if (/^https?:\/\//.test(u) || /^audio\//.test(u)) return { ok: true, texto: "Link" };
  return { ok: false, texto: "Link no reconocido" };
};

window.normalizarCuadro = c => ({
  ...c,
  canciones: c.canciones?.length ? c.canciones : c.cancion ? [{ titulo: c.titulo, cancion: c.cancion }] : []
});
