(() => {
  const THREE = AFRAME.THREE;
  const VUELTA = Math.PI * 2;
  const RPM = 33.3;

  const lienzo = (tam, dibujar) => {
    const c = document.createElement("canvas");
    c.width = c.height = tam;
    dibujar(c.getContext("2d"), tam);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };

  let surcos = null;
  let brillo = null;
  const notasTex = [];

  const texturaSurcos = () => surcos || (surcos = lienzo(1024, (g, t) => {
    const r = t / 2;
    g.fillStyle = "#0c0b0f";
    g.beginPath();
    g.arc(r, r, r, 0, VUELTA);
    g.fill();
    for (let i = 160; i < 500; i += 2.5) {
      g.strokeStyle = `rgba(255,255,255,${0.025 + Math.random() * 0.05})`;
      g.lineWidth = 1;
      g.beginPath();
      g.arc(r, r, i, 0, VUELTA);
      g.stroke();
    }
    for (const borde of [230, 330, 420]) {
      g.strokeStyle = "rgba(0,0,0,0.9)";
      g.lineWidth = 5;
      g.beginPath();
      g.arc(r, r, borde, 0, VUELTA);
      g.stroke();
    }
    g.strokeStyle = "rgba(255,255,255,0.3)";
    g.lineWidth = 6;
    g.beginPath();
    g.arc(r, r, 508, 0, VUELTA);
    g.stroke();
  }));

  const texturaBrillo = () => brillo || (brillo = lienzo(512, (g, t) => {
    const r = t / 2;
    g.save();
    g.beginPath();
    g.arc(r, r, r, 0, VUELTA);
    g.arc(r, r, r * 0.33, 0, VUELTA, true);
    g.clip("evenodd");
    if (g.createConicGradient) {
      const cg = g.createConicGradient(-0.6, r, r);
      for (const base of [0, 0.5]) {
        cg.addColorStop(base, "rgba(255,255,255,0)");
        cg.addColorStop(base + 0.07, "rgba(255,255,255,0.13)");
        cg.addColorStop(base + 0.14, "rgba(255,255,255,0)");
      }
      cg.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = cg;
    } else {
      const lg = g.createLinearGradient(0, 0, t, t);
      lg.addColorStop(0, "rgba(255,255,255,0)");
      lg.addColorStop(0.5, "rgba(255,255,255,0.15)");
      lg.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = lg;
    }
    g.fillRect(0, 0, t, t);
    g.restore();
  }));

  const texturaHalo = color => lienzo(256, (g, t) => {
    const r = t / 2;
    const rg = g.createRadialGradient(r, r, r * 0.6, r, r, r);
    rg.addColorStop(0, color);
    rg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = rg;
    g.fillRect(0, 0, t, t);
  });

  const texturaNota = (simbolo, color) => lienzo(128, (g, t) => {
    g.font = "bold 96px 'Segoe UI Symbol', 'Apple Symbols', 'Noto Music', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.shadowColor = color;
    g.shadowBlur = 18;
    g.fillStyle = "#fff";
    g.fillText(simbolo, t / 2, t / 2 + 6);
  });

  const texturaEtiqueta = (color, titulo) => lienzo(512, (g, t) => {
    const r = t / 2;
    g.fillStyle = color;
    g.beginPath();
    g.arc(r, r, r, 0, VUELTA);
    g.fill();
    g.fillStyle = "rgba(255,255,255,0.92)";
    g.font = "bold 44px system-ui, sans-serif";
    g.textAlign = "center";
    g.fillText(titulo.slice(0, 18), r, r - 90);
  });

  const suave = (actual, meta, k, dt) => actual + (meta - actual) * Math.min(1, k * dt);

  AFRAME.registerComponent("vinilo", {
    schema: {
      portada: { type: "string", default: "" },
      color: { type: "color", default: "#ff4f8b" },
      titulo: { type: "string", default: "" },
      radio: { type: "number", default: 0.42 }
    },

    init() {
      const d = this.data;
      const R = d.radio;
      this.raiz = new THREE.Group();
      this.flotar = new THREE.Group();
      this.giro = new THREE.Group();
      this.raiz.add(this.flotar);
      this.flotar.add(this.giro);

      const basico = opciones => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...opciones });
      const solido = opciones => new THREE.MeshBasicMaterial(opciones);

      this.halo = new THREE.Mesh(new THREE.PlaneGeometry(R * 3, R * 3), basico({ map: texturaHalo(d.color), blending: THREE.AdditiveBlending, opacity: 0 }));
      this.halo.position.z = -0.02;
      this.flotar.add(this.halo);

      const sombra = new THREE.Mesh(new THREE.CircleGeometry(R * 1.02, 64), basico({ color: 0x000000, opacity: 0.45 }));
      sombra.position.set(0.015, -0.02, -0.012);
      this.flotar.add(sombra);

      const canto = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.012, 96, 1, true), new THREE.MeshBasicMaterial({ color: 0x1b1a20, side: THREE.DoubleSide }));
      canto.rotation.x = Math.PI / 2;
      canto.position.z = -0.006;
      this.giro.add(canto);

      const disco = new THREE.Mesh(new THREE.CircleGeometry(R, 128), solido({ map: texturaSurcos() }));
      this.giro.add(disco);

      this.etiqueta = new THREE.Mesh(new THREE.CircleGeometry(R * 0.33, 64), solido({ map: texturaEtiqueta(d.color, d.titulo) }));
      this.etiqueta.position.z = 0.001;
      this.giro.add(this.etiqueta);
      if (d.portada) {
        new THREE.TextureLoader().load(d.portada, tex => {
          tex.colorSpace = THREE.SRGBColorSpace;
          this.etiqueta.material.map = tex;
          this.etiqueta.material.needsUpdate = true;
        });
      }

      const eje = new THREE.Mesh(new THREE.CircleGeometry(R * 0.025, 24), solido({ color: 0x0a0a0a }));
      eje.position.z = 0.002;
      this.giro.add(eje);

      const reflejo = new THREE.Mesh(new THREE.CircleGeometry(R, 96), basico({ map: texturaBrillo(), blending: THREE.AdditiveBlending }));
      reflejo.position.z = 0.003;
      this.flotar.add(reflejo);

      this.anillo = new THREE.Mesh(new THREE.RingGeometry(R * 1.06, R * 1.11, 64, 1, 0, Math.PI * 1.3), basico({ color: 0xffffff, opacity: 0 }));
      this.anillo.position.z = 0.004;
      this.flotar.add(this.anillo);

      if (!notasTex.length) {
        for (const s of ["♪", "♫", "♬", "♩"]) notasTex.push(texturaNota(s, d.color));
      }
      this.notas = [];
      for (let i = 0; i < 7; i++) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), basico({ map: notasTex[i % notasTex.length], opacity: 0 }));
        this.raiz.add(m);
        const lado = i % 2 ? 1 : -1;
        this.notas.push({ m, vida: i / 7, lado, x0: (R * 1.05 + Math.random() * R * 0.35) * lado });
      }

      [this.halo, sombra, canto, disco, this.etiqueta, eje, reflejo, this.anillo, ...this.notas.map(n => n.m)]
        .forEach((m, i) => { m.renderOrder = 10 + i; });

      this.aparicion = 0;
      this.mostrarObjetivo = 0;
      this.velocidad = 0;
      this.velocidadObjetivo = 0;
      this.cargando = false;
      this.sonando = false;
      this.nivelNotas = 0;
      this.base = new THREE.Group();
      this.base.add(this.raiz);
      this.base.visible = false;
      this.el.sceneEl.object3D.add(this.base);
      this.metaPos = new THREE.Vector3();
      this.metaRot = new THREE.Quaternion();
      this.metaEsc = new THREE.Vector3();
      this.raiz.visible = false;
    },

    remove() {
      this.el.sceneEl.object3D.remove(this.base);
    },

    seguirAncla(dt) {
      const ancla = this.el.object3D;
      ancla.updateWorldMatrix(true, false);
      ancla.matrixWorld.decompose(this.metaPos, this.metaRot, this.metaEsc);
      if (this.metaEsc.x < 1e-6) return;
      const b = this.base;
      if (!b.visible) {
        b.position.copy(this.metaPos);
        b.quaternion.copy(this.metaRot);
        b.scale.copy(this.metaEsc);
        b.visible = true;
        return;
      }
      const salto = b.position.distanceTo(this.metaPos) / Math.max(this.metaEsc.x, 1e-6);
      const k = 1 - Math.exp(-dt * (salto > 0.6 ? 30 : 11));
      b.position.lerp(this.metaPos, k);
      b.quaternion.slerp(this.metaRot, k);
      b.scale.lerp(this.metaEsc, k);
    },

    mostrar(si) { this.mostrarObjetivo = si ? 1 : 0; },

    setCargando(si) { this.cargando = si; },

    setSonando(si) {
      this.sonando = si;
      this.velocidadObjetivo = si ? (RPM / 60) * VUELTA : 0;
    },

    tick(t, dtMs) {
      const dt = Math.min(dtMs / 1000, 0.05);
      const seg = t / 1000;

      this.aparicion = suave(this.aparicion, this.mostrarObjetivo, this.mostrarObjetivo ? 5 : 9, dt);
      const a = this.aparicion;
      this.raiz.visible = a > 0.01;
      if (!this.raiz.visible) {
        this.base.visible = false;
        return;
      }
      if (this.mostrarObjetivo) this.seguirAncla(dt);

      const rebote = a < 1 ? 1 + Math.sin(a * Math.PI) * 0.12 : 1;
      this.raiz.scale.setScalar(Math.max(0.001, a * rebote));
      this.raiz.position.z = 0.16 * a;
      this.flotar.position.y = Math.sin(seg * 1.6) * 0.012;
      this.flotar.rotation.x = -0.18 + Math.sin(seg * 0.9) * 0.04;
      this.flotar.rotation.y = Math.sin(seg * 0.7) * 0.06;

      this.velocidad = suave(this.velocidad, this.velocidadObjetivo, 1.6, dt);
      this.giro.rotation.z -= this.velocidad * dt;

      this.anillo.material.opacity = suave(this.anillo.material.opacity, this.cargando ? 0.9 : 0, 8, dt);
      this.anillo.rotation.z -= dt * 5;

      const pulso = this.sonando ? 0.55 + Math.sin(seg * 4.2) * 0.2 : 0.15;
      this.halo.material.opacity = suave(this.halo.material.opacity, pulso * a, 4, dt);

      this.nivelNotas = suave(this.nivelNotas, this.sonando ? 1 : 0, 2, dt);
      const R = this.data.radio;
      for (const n of this.notas) {
        n.vida += dt * 0.32;
        if (n.vida >= 1) {
          n.vida -= 1;
          n.lado = Math.random() < 0.5 ? -1 : 1;
          n.x0 = (R * 1.05 + Math.random() * R * 0.35) * n.lado;
        }
        const v = n.vida;
        n.m.position.set(n.x0 + Math.sin(v * 9 + n.lado) * 0.05, -R * 0.6 + v * R * 2.4, 0.05 + v * 0.1);
        n.m.rotation.z = Math.sin(v * 6) * 0.35;
        n.m.scale.setScalar(0.6 + v * 0.7);
        n.m.material.opacity = Math.sin(v * Math.PI) * this.nivelNotas;
      }
    }
  });
})();
