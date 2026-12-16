(() => {
  const SILENCIO = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQQAAACAgICA";
  const GRACIA_MS = 700;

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
    progreso: $("ficha-progreso"),
    estado: $("ficha-estado"),
    boton: $("btn-empezar")
  };

  const estado = {
    cuadros: [],
    vinilos: [],
    visible: null,
    sonando: null,
    temporizador: null
  };

  const mostrar = (el, si) => el.classList.toggle("oculto", !si);

  const enlaceDirecto = url => {
    if (!url || !/google\.com/.test(url)) return url;
    const m = url.match(/\/d\/([\w-]{10,})/) || url.match(/[?&]id=([\w-]{10,})/);
    return m ? `https://drive.usercontent.google.com/download?id=${m[1]}&export=download&confirm=t` : url;
  };

  const vinilo = i => estado.vinilos[i]?.components.vinilo;

  const ponerFicha = (c, texto) => {
    ui.titulo.textContent = c.titulo || "";
    ui.artista.textContent = c.artista || "";
    ui.portada.src = c.portada || "";
    ui.estado.textContent = texto;
    document.documentElement.style.setProperty("--acento", c.color || "#ff4f8b");
    mostrar(ui.ficha, true);
  };

  const encontrado = i => {
    clearTimeout(estado.temporizador);
    estado.visible = i;
    const c = estado.cuadros[i];
    mostrar(ui.buscando, false);
    vinilo(i)?.mostrar(true);

    if (estado.sonando !== i) {
      if (estado.sonando !== null) {
        vinilo(estado.sonando)?.setSonando(false);
        vinilo(estado.sonando)?.mostrar(false);
      }
      estado.sonando = i;
      ui.progreso.style.width = "0%";
      reproductor.src = enlaceDirecto(c.cancion);
      vinilo(i)?.setCargando(true);
      ponerFicha(c, "Descargando…");
    } else {
      ponerFicha(c, reproductor.readyState >= 3 ? "Sonando" : "Descargando…");
    }
    reproductor.play().catch(() => {});
  };

  const perdido = i => {
    if (estado.visible !== i) return;
    clearTimeout(estado.temporizador);
    estado.temporizador = setTimeout(() => {
      estado.visible = null;
      reproductor.pause();
      vinilo(i)?.mostrar(false);
      mostrar(ui.ficha, false);
      mostrar(ui.buscando, true);
    }, GRACIA_MS);
  };

  reproductor.addEventListener("waiting", () => {
    if (estado.sonando === null) return;
    vinilo(estado.sonando)?.setCargando(true);
    ui.estado.textContent = "Descargando…";
  });

  reproductor.addEventListener("playing", () => {
    if (estado.sonando === null) return;
    vinilo(estado.sonando)?.setCargando(false);
    vinilo(estado.sonando)?.setSonando(true);
    ui.estado.textContent = "Sonando";
  });

  reproductor.addEventListener("pause", () => {
    if (estado.sonando === null) return;
    vinilo(estado.sonando)?.setSonando(false);
    if (estado.visible !== null) ui.estado.textContent = "En pausa";
  });

  reproductor.addEventListener("timeupdate", () => {
    if (reproductor.duration) ui.progreso.style.width = `${(reproductor.currentTime / reproductor.duration) * 100}%`;
  });

  reproductor.addEventListener("error", () => {
    if (estado.sonando === null || reproductor.src.startsWith("data:")) return;
    vinilo(estado.sonando)?.setCargando(false);
    ui.estado.textContent = "No se pudo cargar";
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
    escena.systems["mindar-image-system"].start();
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

  fetch("cuadros.json")
    .then(r => r.json())
    .then(datos => {
      estado.cuadros = datos.cuadros;
      crearAnclas();
      ui.boton.textContent = "Tocar para empezar";
      ui.boton.disabled = false;
    })
    .catch(() => {
      ui.boton.textContent = "No se pudo cargar la lista de cuadros";
    });

  window.cuadrosAR = { estado, enlaceDirecto };
})();
