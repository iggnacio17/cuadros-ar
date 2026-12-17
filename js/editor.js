import { Compiler } from "https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-image.prod.js";

const $ = id => document.getElementById(id);
const lista = $("lista");
const audio = $("audio-prueba");
const tplCuadro = $("tpl-cuadro");
const tplCancion = $("tpl-cancion");
const COLORES = ["#ff4f8b", "#7a50ff", "#3cdcc8", "#ffc83c", "#ff7828", "#4fa3ff", "#b6ff4f"];

let catalogo = [];
let firmaTargets = "";
let servidorOk = false;
let probando = null;

const nuevoId = texto => {
  const base = (texto || "cuadro").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "cuadro";
  return `${base}-${Date.now().toString(36).slice(-5)}`;
};

const marcaTiempo = () => Date.now().toString(36);

const resumen = () => {
  const canciones = catalogo.reduce((n, c) => n + c.canciones.length, 0);
  $("resumen").textContent = `${catalogo.length} cuadro${catalogo.length === 1 ? "" : "s"} · ${canciones} canci${canciones === 1 ? "ón" : "ones"}`;
};

const reducirImagen = async (archivo, maximo, cuadrada) => {
  let bmp;
  try {
    bmp = await createImageBitmap(archivo);
  } catch {
    throw new Error("No pude abrir esa imagen. Usa JPG o PNG (las fotos HEIC del iPhone no sirven).");
  }
  let sx = 0, sy = 0, sw = bmp.width, sh = bmp.height;
  if (cuadrada) {
    const lado = Math.min(sw, sh);
    sx = (sw - lado) / 2;
    sy = (sh - lado) / 2;
    sw = sh = lado;
  }
  const escala = Math.min(1, maximo / Math.max(sw, sh));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(sw * escala);
  lienzo.height = Math.round(sh * escala);
  lienzo.getContext("2d").drawImage(bmp, sx, sy, sw, sh, 0, 0, lienzo.width, lienzo.height);
  return new Promise(r => lienzo.toBlob(r, "image/jpeg", 0.9));
};

const avisoEnlace = (li, cancion) => {
  const aviso = li.querySelector(".c-aviso");
  const r = window.revisarEnlace(cancion.cancion);
  aviso.textContent = cancion.cancion ? (r.ok ? `✓ ${r.texto}. Toca ▶ para probar que suene.` : `✗ ${r.texto}`) : "";
  aviso.className = `c-aviso ${cancion.cancion ? (r.ok ? "ok" : "mal") : ""}`;
};

const pararPrueba = () => {
  audio.pause();
  audio.removeAttribute("src");
  document.querySelectorAll(".icono.sonando").forEach(b => { b.classList.remove("sonando"); b.textContent = "▶"; });
  probando = null;
};

const probarCancion = (li, cancion, boton) => {
  if (probando === boton) { pararPrueba(); return; }
  pararPrueba();
  const aviso = li.querySelector(".c-aviso");
  if (!window.revisarEnlace(cancion.cancion).ok) { avisoEnlace(li, cancion); return; }
  probando = boton;
  boton.classList.add("sonando");
  boton.textContent = "■";
  aviso.textContent = "Probando…";
  aviso.className = "c-aviso";
  audio.onplaying = () => { aviso.textContent = "✓ Suena bien desde Drive"; aviso.className = "c-aviso ok"; };
  audio.onerror = () => {
    aviso.textContent = "✗ No se pudo reproducir. Revisa que en Drive esté compartido como \"Cualquier persona con el enlace\" y que sea un archivo de audio (mp3, m4a, wav).";
    aviso.className = "c-aviso mal";
    boton.classList.remove("sonando");
    boton.textContent = "▶";
    probando = null;
  };
  const tocar = src => {
    if (probando !== boton) return;
    audio.src = src;
    audio.play().catch(() => {});
  };
  if (/google\.com/.test(cancion.cancion)) {
    aviso.textContent = "Bajando la canción desde Drive…";
    traer(cancion.cancion)
      .then(ruta => { cancion.archivo = ruta; tocar(ruta); })
      .catch(e => {
        aviso.textContent = `✗ ${e.message}`;
        aviso.className = "c-aviso mal";
        boton.classList.remove("sonando");
        boton.textContent = "▶";
        probando = null;
      });
  } else {
    tocar(cancion.cancion);
  }
};

const traer = async enlace => {
  const r = await fetch(`/api/traer?url=${encodeURIComponent(enlace)}`, { method: "POST" });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok || !datos.ok) throw new Error(datos.error || "No pude bajar la canción desde Drive");
  return datos.ruta;
};

const pintarCancion = (c, cancion, ol) => {
  const li = tplCancion.content.firstElementChild.cloneNode(true);
  const titulo = li.querySelector(".c-titulo");
  const link = li.querySelector(".c-link");
  titulo.value = cancion.titulo || "";
  link.value = cancion.cancion || "";
  titulo.addEventListener("input", () => { cancion.titulo = titulo.value; });
  link.addEventListener("input", () => { cancion.cancion = link.value.trim(); delete cancion.archivo; avisoEnlace(li, cancion); });
  li.querySelector('[data-accion="probar"]').addEventListener("click", e => probarCancion(li, cancion, e.currentTarget));
  li.querySelector('[data-accion="quitar"]').addEventListener("click", () => {
    c.canciones.splice(c.canciones.indexOf(cancion), 1);
    pararPrueba();
    li.remove();
    resumen();
  });
  avisoEnlace(li, cancion);
  ol.appendChild(li);
  return li;
};

const pintarCuadro = (c, i) => {
  const t = tplCuadro.content.firstElementChild.cloneNode(true);
  const imgCuadro = t.querySelector(".foto.cuadro img");
  const imgPortada = t.querySelector(".foto.portada img");
  imgCuadro.src = c._vistaImagen || c.imagen || "";
  imgPortada.src = c._vistaPortada || c.portada || "";

  t.querySelectorAll('input[type="file"]').forEach(input => {
    input.addEventListener("change", async () => {
      const archivo = input.files[0];
      if (!archivo) return;
      const esPortada = input.dataset.campo === "portada";
      try {
        const blob = await reducirImagen(archivo, esPortada ? 512 : 1000, esPortada);
        const url = URL.createObjectURL(blob);
        if (esPortada) { c._nuevaPortada = blob; c._vistaPortada = url; imgPortada.src = url; }
        else { c._nuevaImagen = blob; c._vistaImagen = url; imgCuadro.src = url; t.classList.remove("error"); }
      } catch (e) {
        alert(e.message);
      }
      input.value = "";
    });
  });

  t.querySelectorAll("input[data-campo]:not([type=file])").forEach(input => {
    input.value = c[input.dataset.campo] || "";
    input.addEventListener("input", () => { c[input.dataset.campo] = input.value; });
  });

  const ol = t.querySelector(".canciones");
  c.canciones.forEach(cancion => pintarCancion(c, cancion, ol));

  t.querySelector('[data-accion="agregar-cancion"]').addEventListener("click", () => {
    const cancion = { titulo: "", cancion: "" };
    c.canciones.push(cancion);
    pintarCancion(c, cancion, ol).querySelector(".c-titulo").focus();
    resumen();
  });

  t.querySelector('[data-accion="eliminar"]').addEventListener("click", () => {
    if (!confirm(`¿Eliminar "${c.titulo || "este cuadro"}" del catálogo?`)) return;
    catalogo.splice(catalogo.indexOf(c), 1);
    pintar();
  });

  const mover = d => {
    const j = i + d;
    if (j < 0 || j >= catalogo.length) return;
    [catalogo[i], catalogo[j]] = [catalogo[j], catalogo[i]];
    pintar();
  };
  t.querySelector('[data-accion="subir"]').addEventListener("click", () => mover(-1));
  t.querySelector('[data-accion="bajar"]').addEventListener("click", () => mover(1));

  return t;
};

const pintar = () => {
  pararPrueba();
  lista.replaceChildren(...catalogo.map(pintarCuadro));
  if (!catalogo.length) {
    const p = document.createElement("p");
    p.className = "vacio";
    p.textContent = "No hay cuadros todavía. Toca \"+ Agregar cuadro\".";
    lista.appendChild(p);
  }
  resumen();
};

const agregarCuadro = () => {
  const c = {
    id: nuevoId(""),
    titulo: "",
    artista: "",
    color: COLORES[catalogo.length % COLORES.length],
    imagen: "",
    portada: "",
    canciones: [{ titulo: "", cancion: "" }]
  };
  catalogo.push(c);
  pintar();
  const ultima = lista.lastElementChild;
  ultima.scrollIntoView({ behavior: "smooth", block: "center" });
  ultima.querySelector(".t-titulo").focus();
};

const validar = () => {
  const problemas = [];
  const tarjetas = [...lista.querySelectorAll(".tarjeta")];
  catalogo.forEach((c, i) => {
    const nombre = c.titulo || `Cuadro ${i + 1}`;
    const malos = [];
    if (!c.imagen && !c._nuevaImagen) malos.push("falta la foto del cuadro");
    if (!c.titulo.trim()) malos.push("falta el nombre");
    const canciones = c.canciones.filter(s => s.cancion || s.titulo);
    if (!canciones.length) malos.push("no tiene canciones");
    canciones.forEach((s, k) => { if (!window.revisarEnlace(s.cancion).ok) malos.push(`la canción ${k + 1} no tiene un link válido`); });
    tarjetas[i]?.classList.toggle("error", malos.length > 0);
    if (malos.length) problemas.push(`${nombre}: ${malos.join(", ")}`);
  });
  if (!catalogo.length) problemas.push("El catálogo está vacío.");
  return problemas;
};

const panel = {
  abrir(titulo, pasos) {
    $("panel-titulo").textContent = titulo;
    $("panel-pasos").replaceChildren(...pasos.map(p => Object.assign(document.createElement("li"), { textContent: p })));
    $("panel-barra").style.width = "0%";
    $("panel-salida").classList.add("oculto");
    $("panel-cerrar").classList.add("oculto");
    $("panel").classList.remove("oculto");
  },
  paso(n, clase, texto) {
    const li = $("panel-pasos").children[n];
    li.className = clase;
    if (texto) li.textContent = texto;
  },
  barra(f) { $("panel-barra").style.width = `${Math.round(f * 100)}%`; },
  fin(titulo, salida) {
    $("panel-titulo").textContent = titulo;
    if (salida) { $("panel-salida").textContent = salida; $("panel-salida").classList.remove("oculto"); }
    $("panel-cerrar").classList.remove("oculto");
  }
};

const enviar = async (url, cuerpo, tipo) => {
  const r = await fetch(url, { method: "POST", body: cuerpo, headers: tipo ? { "Content-Type": tipo } : {} });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok || datos.ok === false) throw Object.assign(new Error(datos.error || `Error ${r.status}`), { salida: datos.salida });
  return datos;
};

const cargarImagen = src => new Promise((ok, mal) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => mal(new Error(`No pude cargar ${src}`));
  img.src = `${src}?t=${Date.now()}`;
});

const guardarYPublicar = async () => {
  pararPrueba();
  const problemas = validar();
  if (problemas.length) {
    alert(`Antes de publicar, corrige esto:\n\n• ${problemas.join("\n• ")}`);
    return;
  }
  catalogo.forEach(c => { c.canciones = c.canciones.filter(s => s.cancion); });

  const pasos = ["Subir fotos nuevas y bajar canciones de Drive", "Preparar el reconocimiento de cuadros", "Guardar el catálogo", "Publicar en internet"];
  panel.abrir("Guardando…", pasos);
  $("btn-publicar").disabled = true;
  let paso = 0;
  try {
    const sello = marcaTiempo();
    for (const c of catalogo) {
      if (c._nuevaImagen) {
        const ruta = `cuadros/imagenes/${c.id}-${sello}.jpg`;
        await enviar(`/api/archivo?ruta=${encodeURIComponent(ruta)}`, c._nuevaImagen);
        c.imagen = ruta;
        delete c._nuevaImagen;
      }
      if (c._nuevaPortada) {
        const ruta = `cuadros/portadas/${c.id}-${sello}.jpg`;
        await enviar(`/api/archivo?ruta=${encodeURIComponent(ruta)}`, c._nuevaPortada);
        c.portada = ruta;
        delete c._nuevaPortada;
      }
      for (const s of c.canciones) {
        if (/google\.com/.test(s.cancion)) {
          try {
            s.archivo = await traer(s.cancion);
          } catch (e) {
            throw new Error(`"${s.titulo || c.titulo}": ${e.message}`);
          }
        } else {
          delete s.archivo;
        }
      }
    }
    panel.paso(paso++, "hecho");
    panel.barra(0.15);

    const firma = catalogo.map(c => c.imagen).join("|");
    if (firma !== firmaTargets) {
      const imagenes = await Promise.all(catalogo.map(c => cargarImagen(c.imagen)));
      const compilador = new Compiler();
      await compilador.compileImageTargets(imagenes, p => {
        panel.paso(1, "", `Preparar el reconocimiento de cuadros (${Math.round(p)}%)`);
        panel.barra(0.15 + (p / 100) * 0.6);
      });
      await enviar("/api/targets", await compilador.exportData());
      firmaTargets = firma;
    }
    panel.paso(paso++, "hecho", "Preparar el reconocimiento de cuadros");
    panel.barra(0.8);

    const limpio = catalogo.map(({ id, imagen, titulo, artista, portada, color, canciones }) => ({
      id, imagen, titulo: titulo.trim(), artista: artista.trim(), portada, color,
      canciones: canciones.map(s => ({ titulo: (s.titulo || "").trim(), cancion: s.cancion, ...(s.archivo ? { archivo: s.archivo } : {}) }))
    }));
    await enviar("/api/catalogo", JSON.stringify({ targetsFirma: firmaTargets, cuadros: limpio }, null, 2), "application/json");
    panel.paso(paso++, "hecho");
    panel.barra(0.85);

    const r = await enviar("/api/publicar", "");
    panel.paso(paso++, "hecho");
    panel.barra(1);
    panel.fin("¡Publicado! En 1 o 2 minutos se actualiza la página en tu celular.", r.salida);
  } catch (e) {
    panel.paso(Math.min(paso, pasos.length - 1), "fallo");
    panel.fin("Algo falló", `${e.message}${e.salida ? `\n\n${e.salida}` : ""}`);
  } finally {
    $("btn-publicar").disabled = false;
  }
};

$("btn-agregar").addEventListener("click", agregarCuadro);
$("btn-publicar").addEventListener("click", guardarYPublicar);
$("panel-cerrar").addEventListener("click", () => { $("panel").classList.add("oculto"); pintar(); });

window.addEventListener("beforeunload", e => {
  if (catalogo.some(c => c._nuevaImagen || c._nuevaPortada)) e.preventDefault();
});

try {
  servidorOk = (await fetch("/api/estado").then(r => r.json())).ok === true;
} catch {
  servidorOk = false;
}
if (!servidorOk) {
  $("aviso-servidor").classList.remove("oculto");
  $("btn-publicar").disabled = true;
}

const datos = await fetch("cuadros.json", { cache: "no-store" }).then(r => r.json());
firmaTargets = datos.targetsFirma || "";
catalogo = datos.cuadros.map(c => {
  const n = window.normalizarCuadro(c);
  delete n.cancion;
  return { titulo: "", artista: "", color: "#ff4f8b", portada: "", ...n, canciones: n.canciones.map(s => ({ ...s })) };
});
pintar();
