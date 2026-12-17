(() => {
  const SILENCIO = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQQAAACAgICA";
  const GRACIA_MS = 1200;
  const SALTO = 10;

  const $ = id => document.getElementById(id);
  const escena = $("escena");
  const reproductor = $("reproductor");
  const ui = {
    inicio: $("inicio"),
    cargando: $("cargando-camara"),
    buscando: $("buscando"),
    error: $("error"),
    ficha: $("ficha"),
    portada: $("ficha-portada"),
    titulo: $("ficha-titulo"),
    artista: $("ficha-artista"),
    estado: $("ficha-estado"),
    barra: $("ficha-barra"),
    actual: $("t-actual"),
    total: $("t-total"),
    play: $("c-play"),
    anterior: $("c-anterior"),
    siguiente: $("c-siguiente"),
    atras: $("c-atras"),
    adelante: $("c-adelante"),
    boton: $("btn-empezar")
  };

  const estado = {
    cuadros: [],
    vinilos: [],
    visible: null,
    actual: null,
    pista: 0,
    temporizador: null,
    arrastrando: false
  };

  const mostrar = (el, si) => el.classList.toggle("oculto", !si);
  const vinilo = i => (i === null ? null : estado.vinilos[i]?.components.vinilo);
  const cuadroActual = () => estado.cuadros[estado.actual];
  const reloj = s => {
    if (!isFinite(s) || s < 0) return "0:00";
    const m = Math.floor(s / 60);
    return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  };

  const ponerEstado = texto => { ui.estado.textContent = texto; };

  const pintarBarra = fraccion => {
    ui.barra.style.setProperty("--p", `${Math.max(0, Math.min(1, fraccion)) * 100}%`);
  };

  const actualizarFicha = () => {
    const c = cuadroActual();
    if (!c) return;
    const cancion = c.canciones[estado.pista] || {};
    const varias = c.canciones.length > 1;
    ui.titulo.textContent = cancion.titulo || c.titulo || "";
    ui.artista.textContent = [c.artista, varias ? `${c.titulo} · ${estado.pista + 1}/${c.canciones.length}` : null].filter(Boolean).join(" · ");
    if (c.portada) ui.portada.src = c.portada;
    else ui.portada.removeAttribute("src");
    ui.anterior.disabled = ui.siguiente.disabled = !varias;
    document.documentElement.style.setProperty("--acento", c.color || "#ff4f8b");
    mostrar(ui.ficha, true);
  };

  const reproducir = () => reproductor.play().catch(() => {});

  const cargarPista = (i, pista, sonar = true) => {
    const c = estado.cuadros[i];
    if (!c || !c.canciones.length) return;
    if (estado.actual !== null && estado.actual !== i) {
      vinilo(estado.actual)?.setSonando(false);
      vinilo(estado.actual)?.setCargando(false);
    }
    estado.actual = i;
    estado.pista = (pista + c.canciones.length) % c.canciones.length;
    const elegida = c.canciones[estado.pista];
    reproductor.src = elegida.archivo || window.enlaceDirecto(elegida.cancion);
    ui.actual.textContent = "0:00";
    ui.total.textContent = "0:00";
    ui.barra.value = 0;
    pintarBarra(0);
    actualizarFicha();
    vinilo(i)?.setCargando(true);
    ponerEstado("Descargando…");
    if (sonar) reproducir();
  };

  const encontrado = i => {
    clearTimeout(estado.temporizador);
    if (estado.visible !== null && estado.visible !== i) vinilo(estado.visible)?.mostrar(false);
    estado.visible = i;
    mostrar(ui.buscando, false);
    vinilo(i)?.mostrar(true);
    if (estado.actual !== i) {
      cargarPista(i, 0);
    } else {
      actualizarFicha();
      vinilo(i)?.setSonando(!reproductor.paused);
      reproducir();
    }
  };

  const perdido = i => {
    if (estado.visible !== i) return;
    clearTimeout(estado.temporizador);
    estado.temporizador = setTimeout(() => {
      estado.visible = null;
      vinilo(i)?.mostrar(false);
      reproductor.pause();
      mostrar(ui.buscando, true);
      ponerEstado("Vuelve a apuntar al cuadro o toca ▶");
    }, GRACIA_MS);
  };

  const esSilencio = () => reproductor.src.startsWith("data:");

  reproductor.addEventListener("waiting", () => {
    if (esSilencio()) return;
    vinilo(estado.actual)?.setCargando(true);
    ponerEstado("Descargando…");
  });

  reproductor.addEventListener("playing", () => {
    if (esSilencio()) return;
    vinilo(estado.actual)?.setCargando(false);
    vinilo(estado.actual)?.setSonando(true);
    ui.ficha.classList.add("sonando");
    ponerEstado("Sonando");
  });

  reproductor.addEventListener("pause", () => {
    if (esSilencio()) return;
    vinilo(estado.actual)?.setSonando(false);
    ui.ficha.classList.remove("sonando");
    if (estado.visible !== null) ponerEstado("En pausa");
  });

  reproductor.addEventListener("loadedmetadata", () => {
    ui.total.textContent = reloj(reproductor.duration);
  });

  reproductor.addEventListener("timeupdate", () => {
    if (estado.arrastrando || !reproductor.duration) return;
    const f = reproductor.currentTime / reproductor.duration;
    ui.barra.value = Math.round(f * 1000);
    pintarBarra(f);
    ui.actual.textContent = reloj(reproductor.currentTime);
  });

  reproductor.addEventListener("ended", () => {
    const c = cuadroActual();
    if (!c) return;
    if (c.canciones.length > 1) cargarPista(estado.actual, estado.pista + 1);
    else { reproductor.currentTime = 0; reproducir(); }
  });

  reproductor.addEventListener("error", () => {
    if (estado.actual === null || esSilencio()) return;
    vinilo(estado.actual)?.setCargando(false);
    ponerEstado("No se pudo cargar la canción");
  });

  ui.play.addEventListener("click", () => {
    if (estado.actual === null) return;
    if (reproductor.paused) reproducir();
    else reproductor.pause();
  });

  ui.siguiente.addEventListener("click", () => {
    if (estado.actual !== null) cargarPista(estado.actual, estado.pista + 1);
  });

  ui.anterior.addEventListener("click", () => {
    if (estado.actual === null) return;
    if (reproductor.currentTime > 3) reproductor.currentTime = 0;
    else cargarPista(estado.actual, estado.pista - 1);
  });

  const saltar = s => {
    if (!reproductor.duration) return;
    reproductor.currentTime = Math.max(0, Math.min(reproductor.duration - 0.25, reproductor.currentTime + s));
  };
  ui.atras.addEventListener("click", () => saltar(-SALTO));
  ui.adelante.addEventListener("click", () => saltar(SALTO));

  ui.barra.addEventListener("input", () => {
    estado.arrastrando = true;
    const f = ui.barra.value / 1000;
    pintarBarra(f);
    ui.actual.textContent = reloj(f * (reproductor.duration || 0));
  });

  ui.barra.addEventListener("change", () => {
    if (reproductor.duration) reproductor.currentTime = (ui.barra.value / 1000) * reproductor.duration;
    estado.arrastrando = false;
  });

  const crearAnclas = () => {
    estado.cuadros.forEach((c, i) => {
      const ancla = document.createElement("a-entity");
      ancla.setAttribute("mindar-image-target", `targetIndex: ${i}`);
      const v = document.createElement("a-entity");
      v.setAttribute("vinilo", { portada: c.portada || "", color: c.color || "#ff4f8b", titulo: c.titulo || "" });
      ancla.appendChild(v);
      ancla.addEventListener("targetFound", () => encontrado(i));
      ancla.addEventListener("targetLost", () => perdido(i));
      escena.appendChild(ancla);
      estado.vinilos.push(v);
    });
  };

  const escenaLista = () => new Promise(r => (escena.hasLoaded ? r() : escena.addEventListener("loaded", r, { once: true })));

  const empezar = async () => {
    ui.boton.disabled = true;
    reproductor.src = SILENCIO;
    try { await reproductor.play(); } catch {}
    reproductor.pause();
    mostrar(ui.inicio, false);
    mostrar(ui.cargando, true);
    await escenaLista();
    const sistema = escena.systems["mindar-image-system"];
    if (estado.version && typeof sistema.imageTargetSrc === "string") sistema.imageTargetSrc = `cuadros/targets.mind?v=${estado.version}`;
    sistema.start();
  };

  escena.addEventListener("arReady", () => {
    mostrar(ui.cargando, false);
    mostrar(ui.buscando, true);
  });

  escena.addEventListener("arError", () => {
    mostrar(ui.cargando, false);
    mostrar(ui.error, true);
  });

  ui.boton.addEventListener("click", empezar);

  fetch("cuadros.json", { cache: "no-cache" })
    .then(r => r.json())
    .then(datos => {
      estado.cuadros = datos.cuadros.map(window.normalizarCuadro);
      estado.version = encodeURIComponent((datos.targetsFirma || "").length + "-" + estado.cuadros.length + "-" + [...(datos.targetsFirma || "")].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7));
      crearAnclas();
      ui.boton.textContent = "Tocar para empezar";
      ui.boton.disabled = false;
    })
    .catch(() => {
      ui.boton.textContent = "No se pudo cargar la lista de cuadros";
    });

  window.cuadrosAR = { estado };
})();
