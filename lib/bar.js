// =====================================================================
//  The dog bar around the snooker table (three.js r128, built from simple shapes)
//
//  window.buildBar(THREE, scene, table) -> { update(dt, time, cueWorldPos) }
//    table = { W, H, floorY }   cloth is W x H, centred at the origin, cloth top at y = 0
//
//  Everything here is drawn from primitives: original cartoon dogs, a wooden room,
//  a lamp canopy, a bar with a bartender, smoke, and a pair of drunk dogs held up by a friend.
// =====================================================================
(function () {
"use strict";

window.buildBar = function (THREE, scene, table) {
  const W = table.W, H = table.H, FLOOR = table.floorY;
  const STYLE = table.style || "classic";
  const FANCY = STYLE === "pixar" || STYLE === "anime" || STYLE === "clay";   // expressive faces
  const dogs = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const mats = {};
  const mat = (color, opts) => {
    const key = color + JSON.stringify(opts || {});
    if (!mats[key]) mats[key] = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.8 }, opts || {}));
    return mats[key];
  };
  const updaters = [];
  const lookers = [];

  // ------------------------------------------------------------ textures
  function planks(base, dark, w, h, n, vertical) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const step = (vertical ? w : h) / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = `rgba(0,0,0,${rnd(0, 0.18)})`;
      if (vertical) g.fillRect(i * step, 0, step, h); else g.fillRect(0, i * step, w, step);
      g.fillStyle = dark;
      if (vertical) g.fillRect(i * step, 0, 2, h); else g.fillRect(0, i * step, w, 2);
      for (let k = 0; k < 6; k++) {              // grain
        g.strokeStyle = `rgba(0,0,0,${rnd(0.05, 0.12)})`; g.beginPath();
        if (vertical) { const x = i * step + rnd(4, step - 4); g.moveTo(x, 0); g.bezierCurveTo(x + rnd(-6, 6), h / 3, x + rnd(-6, 6), h * 2 / 3, x, h); }
        else { const y = i * step + rnd(4, step - 4); g.moveTo(0, y); g.bezierCurveTo(w / 3, y + rnd(-6, 6), w * 2 / 3, y + rnd(-6, 6), w, y); }
        g.stroke();
      }
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  function softDot() {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }
  function spotsTex(base, spot) {
    const c = document.createElement("canvas"); c.width = 256; c.height = 128;
    const g = c.getContext("2d"); g.fillStyle = base; g.fillRect(0, 0, 256, 128);
    g.fillStyle = spot; for (let i = 0; i < 40; i++) { g.beginPath(); g.ellipse(rnd(0, 256), rnd(0, 128), rnd(4, 9), rnd(3, 7), rnd(0, 3), 0, 7); g.fill(); }
    return new THREE.CanvasTexture(c);
  }
  function signTex(text) {
    const c = document.createElement("canvas"); c.width = 1024; c.height = 256;
    const g = c.getContext("2d");
    let fs = 150; do { g.font = "bold " + fs + "px 'Segoe UI', Arial, sans-serif"; fs -= 6; } while (g.measureText(text).width > 920 && fs > 40);
    g.textAlign = "center"; g.textBaseline = "middle";
    g.shadowColor = "#ff5fa8"; g.shadowBlur = 40; g.fillStyle = "#ffd6ec";
    g.fillText(text, 512, 135); g.fillText(text, 512, 135);
    return new THREE.CanvasTexture(c);
  }

  // ------------------------------------------------------------ room
  const RW = 46, RD = 60, RH = 16;           // room width (x), depth (z), height
  const floorTex = planks("#5b3a22", "#2a180c", 512, 512, 8, true); floorTex.repeat.set(6, 8);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.75 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR; floor.receiveShadow = true; scene.add(floor);
  const wallTex = planks("#6b3f1f", "#2b160a", 512, 512, 10, true); wallTex.repeat.set(5, 1);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85 });
  const wainMat = mat(0x3a1e0d, { roughness: 0.6 });
  for (const [x, z, ry, len] of [[0, -RD / 2, 0, RW], [0, RD / 2, Math.PI, RW], [-RW / 2, 0, Math.PI / 2, RD], [RW / 2, 0, -Math.PI / 2, RD]]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(len, RH), wallMat);
    wall.position.set(x, FLOOR + RH / 2, z); wall.rotation.y = ry; scene.add(wall);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.4, 0.3), wainMat);   // chair rail
    rail.position.set(x, FLOOR + 4.2, z); rail.rotation.y = ry; rail.translateZ(0.15); scene.add(rail);
  }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), mat(0x1c120b));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = FLOOR + RH; scene.add(ceil);

  // table body under the cloth: skirt + legs
  const tableWood = mat(0x4a240f, { roughness: 0.5 });
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 1.2, 1.4, H + 1.2), tableWood);
  skirt.position.y = -0.75; scene.add(skirt);
  for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.35, -FLOOR - 1.4, 12), tableWood);
    leg.position.set(sx * (W / 2 - 0.2), FLOOR + (-FLOOR - 1.4) / 2, sz * (H / 2 - 1)); scene.add(leg);
  }

  // lamp canopy over the table (open at the bottom, glowing inside)
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0x1f5a2e, roughness: 0.5, side: THREE.DoubleSide });
  const shade = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, H * 0.8), shadeMat); top.position.y = 0.6; shade.add(top);
  for (const sx of [-1, 1]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, H * 0.8), shadeMat); s.position.set(sx * 1.6, 0, 0); s.rotation.z = sx * 0.35; shade.add(s); }
  for (const sz of [-1, 1]) { const s = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.2, 0.1), shadeMat); s.position.set(0, 0, sz * H * 0.4); shade.add(s); }
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  for (const z of [-H * 0.27, 0, H * 0.27]) { const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), glow); bulb.position.set(0, 0.25, z); shade.add(bulb); }
  shade.position.y = 6.4; scene.add(shade);
  for (const sz of [-1, 1]) { const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, FLOOR + RH - 7), mat(0x222222)); ch.position.set(0, 7 + (FLOOR + RH - 7) / 2, sz * H * 0.35); scene.add(ch); }

  // warm room lights
  for (const [x, z] of [[-14, -18], [14, -18], [-14, 18], [14, 18], [0, -26]]) {
    const l = new THREE.PointLight(0xffb070, 0.5, 30, 2); l.position.set(x, FLOOR + RH - 3, z); scene.add(l);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); b.position.copy(l.position); scene.add(b);
  }

  // neon sign on the far wall
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), new THREE.MeshBasicMaterial({ map: signTex("THE BONE YARD"), transparent: true }));
  sign.position.set(0, FLOOR + 12, -RD / 2 + 0.05); scene.add(sign);
  const signLight = new THREE.PointLight(0xff5fa8, 0.8, 18, 2); signLight.position.set(0, FLOOR + 11, -RD / 2 + 2); scene.add(signLight);
  updaters.push((dt, t) => { const f = Math.random() < 0.01 ? 0.2 : 1; sign.material.opacity = f; signLight.intensity = 0.8 * f; });

  // framed pictures on the side walls (simple original art: bones, a ball, a paw)
  function picture(draw, x, y, z, ry) {
    const c = document.createElement("canvas"); c.width = 256; c.height = 320; const g = c.getContext("2d");
    draw(g); const p = new THREE.Mesh(new THREE.PlaneGeometry(3, 3.75), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c), roughness: 0.6 }));
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.5, 4.25, 0.15), mat(0xb08d4a, { metalness: 0.5, roughness: 0.4 }));
    const grp = new THREE.Group(); grp.add(frame); p.position.z = 0.09; grp.add(p);
    grp.position.set(x, y, z); grp.rotation.y = ry; scene.add(grp);
  }
  const bg = (g, col) => { g.fillStyle = col; g.fillRect(0, 0, 256, 320); };
  picture(g => { bg(g, "#2d4a6b"); g.fillStyle = "#f4efe0"; g.beginPath(); g.ellipse(128, 160, 70, 18, -0.6, 0, 7); g.fill(); for (const [x, y] of [[70, 215], [90, 230], [168, 92], [188, 107]]) { g.beginPath(); g.arc(x, y, 22, 0, 7); g.fill(); } }, -RW / 2 + 0.1, FLOOR + 9, -10, Math.PI / 2);
  picture(g => { bg(g, "#6b2d2d"); g.fillStyle = "#151515"; g.beginPath(); g.arc(128, 160, 80, 0, 7); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(128, 160, 32, 0, 7); g.fill(); g.fillStyle = "#151515"; g.font = "bold 40px Arial"; g.textAlign = "center"; g.fillText("7", 128, 174); }, -RW / 2 + 0.1, FLOOR + 9, 8, Math.PI / 2);
  picture(g => { bg(g, "#2d5a3a"); g.fillStyle = "#e8c35a"; g.beginPath(); g.ellipse(128, 190, 52, 44, 0, 0, 7); g.fill(); for (const [x, y] of [[72, 120], [108, 96], [150, 96], [186, 120]]) { g.beginPath(); g.ellipse(x, y, 20, 26, 0, 0, 7); g.fill(); } }, RW / 2 - 0.1, FLOOR + 9, 12, -Math.PI / 2);

  // cue rack with cues on a side wall
  const rack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6, 4), mat(0x3a1e0d, { roughness: 0.5 })); rack.position.set(RW / 2 - 0.2, FLOOR + 5, -6); scene.add(rack);
  for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 7, 8), mat(i % 2 ? 0xd9bf8a : 0x6a3a1a)); c.position.set(RW / 2 - 0.5, FLOOR + 4.2, -7.6 + i * 0.65); scene.add(c); }

  // bar counter with bottles at the far end
  const BZ = -RD / 2 + 4;
  const counter = new THREE.Mesh(new THREE.BoxGeometry(18, 4, 2.4), mat(0x4a240f, { roughness: 0.45 })); counter.position.set(0, FLOOR + 2, BZ + 2.5); scene.add(counter);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.3, 2.9), mat(0x2a140a, { roughness: 0.3, metalness: 0.1 })); counterTop.position.set(0, FLOOR + 4.1, BZ + 2.5); scene.add(counterTop);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(16, 0.25, 1.2), mat(0x3a1e0d)); shelf.position.set(0, FLOOR + 7, -RD / 2 + 0.7); scene.add(shelf);
  const bottleCols = [0x2e7d32, 0x8d6e63, 0xc62828, 0xf9a825, 0x1565c0, 0x6a1b9a, 0xeeeeee];
  for (let i = 0; i < 18; i++) {
    const col = bottleCols[i % bottleCols.length];
    const bm = new THREE.MeshStandardMaterial({ color: col, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 });
    const b = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.1, 12), bm); body.position.y = 0.55; b.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.2, 0.6, 10), bm); neck.position.y = 1.4; b.add(neck);
    b.position.set(-7.3 + i * 0.86, FLOOR + 7.15, -RD / 2 + 0.7); scene.add(b);
  }
  for (let i = 0; i < 5; i++) {    // stools
    const st = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.3, 16), mat(0x7a1c1c, { roughness: 0.5 })); seat.position.y = 3; st.add(seat);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3, 8), mat(0x888888, { metalness: 0.7, roughness: 0.3 })); pole.position.y = 1.5; st.add(pole);
    st.position.set(-6 + i * 3, FLOOR, BZ + 5); scene.add(st);
  }

  // ------------------------------------------------------------ smoke
  const dotTex = softDot();
  const smokeMat = new THREE.SpriteMaterial({ map: dotTex, color: 0xd8d2c8, transparent: true, opacity: 0.4, depthWrite: false });
  const puffs = [];
  for (let i = 0; i < 120; i++) { const s = new THREE.Sprite(smokeMat.clone()); s.visible = false; scene.add(s); puffs.push({ s, life: 0, max: 1, vx: 0, vz: 0 }); }
  let puffIdx = 0;
  const _v = new THREE.Vector3();
  function puff(obj, strong) {
    obj.getWorldPosition(_v);
    const p = puffs[puffIdx++ % puffs.length];
    p.s.position.copy(_v); p.s.visible = true; p.life = 0; p.max = rnd(2.5, 4) * (strong ? 1.3 : 1);
    p.vx = rnd(-0.15, 0.15); p.vz = rnd(-0.15, 0.15); p.big = strong ? 1.6 : 1;
  }
  updaters.push(dt => {
    for (const p of puffs) {
      if (!p.s.visible) continue;
      p.life += dt; const k = p.life / p.max;
      if (k >= 1) { p.s.visible = false; continue; }
      p.s.position.x += p.vx * dt + Math.sin(p.life * 2) * 0.004; p.s.position.y += (0.55 + k * 0.3) * dt; p.s.position.z += p.vz * dt;
      const sc = (0.25 + k * 1.6) * p.big; p.s.scale.set(sc, sc, sc);
      p.s.material.opacity = 0.38 * (1 - k) * Math.min(1, p.life * 4);
    }
  });

  // ------------------------------------------------------------ dogs
  // a dog stands upright on its hind legs; local +z = where it faces; feet at y = 0
  function dog(o) {
    const fur = o.fur, light = o.belly || o.fur;
    const furMat = o.furTex ? new THREE.MeshStandardMaterial({ map: o.furTex, roughness: 0.9 }) : mat(fur, { roughness: 0.95 });
    const lightMat = mat(light, { roughness: 0.95 });
    const g = new THREE.Group();
    const body = new THREE.Group(); g.add(body);           // body leans/sways as a unit
    // legs
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 2.6, 10), o.pants ? mat(o.pants) : furMat);
      leg.position.set(sx * 0.5, 1.3, 0); body.add(leg);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), lightMat); foot.scale.set(1, 0.5, 1.4); foot.position.set(sx * 0.5, 0.2, 0.3); body.add(foot);
    }
    // torso
    const torso = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), furMat); torso.scale.set(1.25 * (o.wide || 1), 1.85, 1.0); torso.position.y = 3.9; body.add(torso);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), lightMat); belly.scale.set(0.85 * (o.wide || 1), 1.4, 0.6); belly.position.set(0, 3.8, 0.48); body.add(belly);
    if (o.vest) {
      const vest = new THREE.Mesh(new THREE.SphereGeometry(1.03, 20, 14, 0, Math.PI * 2, 0.35, 1.95), mat(o.vest, { roughness: 0.7 }));
      vest.scale.copy(torso.scale); vest.position.copy(torso.position); body.add(vest);
      for (let i = 0; i < 4; i++) { const bt = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mat(0xe0d080, { metalness: 0.6 })); bt.position.set(0, 4.6 - i * 0.45, 1.02); body.add(bt); }
    }
    // tail
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 1.4, 8), furMat); tail.position.set(0, 2.6, -1); tail.rotation.x = -0.9; body.add(tail);
    // head
    const head = new THREE.Group(); head.position.set(0, 6.55, 0.1); body.add(head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.95, 20, 14), furMat); skull.scale.set(1, 0.95, 0.95); head.add(skull);
    const muzzleLen = o.muzzle || 0.75;
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), lightMat); muzzle.scale.set(0.95 * (o.wide || 1), 0.75, muzzleLen * 1.25); muzzle.position.set(0, -0.3, 0.55 + muzzleLen * 0.35); head.add(muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), mat(0x111111, { roughness: 0.3 })); nose.position.set(0, -0.15, 0.55 + muzzleLen * 0.95); head.add(nose);
    const eyes = [], brows = [];
    let mouthOpen = null;
    if (!FANCY) {
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8), mat(0xffffff, { roughness: 0.3 })); eye.position.set(sx * 0.36, 0.18, 0.74); head.add(eye);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), mat(0x2a1505, { roughness: 0.2 })); pupil.position.set(0, 0, 0.13); eye.add(pupil);
        eyes.push(eye);
      }
    } else {
      // big expressive eyes: white, coloured iris, pupil, two catch-lights; eyebrows; a mouth
      const anime = STYLE === "anime";
      const iris = o.iris || [0x7a4a1c, 0x3c6e9c, 0x5a7d2a, 0x9c5a1c][Math.floor(Math.random() * 4)];
      for (const sx of [-1, 1]) {
        const eye = new THREE.Group(); eye.position.set(sx * 0.37, 0.16, 0.66); head.add(eye);
        const white = new THREE.Mesh(new THREE.SphereGeometry(0.27, 24, 18), mat(0xffffff, { roughness: 0.25 })); white.scale.set(1, anime ? 1.4 : 1.12, 0.62); eye.add(white);
        const ir = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 16), mat(iris, { roughness: 0.3 })); ir.scale.set(1, anime ? 1.35 : 1.05, 0.4); ir.position.set(-sx * 0.02, -0.01, 0.12); eye.add(ir);
        const pu = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 12), mat(0x0a0503, { roughness: 0.2 })); pu.scale.set(1, anime ? 1.4 : 1, 0.3); pu.position.set(-sx * 0.02, -0.01, 0.175); eye.add(pu);
        const hl = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const h1 = new THREE.Mesh(new THREE.SphereGeometry(anime ? 0.06 : 0.045, 10, 8), hl); h1.position.set(sx * 0.05, anime ? 0.1 : 0.07, 0.2); eye.add(h1);
        const h2 = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), hl); h2.position.set(-sx * 0.06, -0.07, 0.2); eye.add(h2);
        eyes.push(eye);
        const brow = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 10), mat(o.browColor || 0x2a1a10)); brow.scale.set(1.7, 0.42, 0.5);
        const bp = new THREE.Group(); bp.position.set(sx * 0.37, anime ? 0.58 : 0.5, 0.72); bp.add(brow); bp.rotation.z = sx * 0.12; head.add(bp);
        bp.userData.base = { y: bp.position.y, rz: bp.rotation.z, sx };
        brows.push(bp);
      }
      // mouth: a smile under the nose, and an open mouth for cheering
      const smile = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 20, Math.PI * 0.8), mat(0x2a0f0a));
      smile.rotation.z = Math.PI + Math.PI * 0.1; smile.position.set(0, -0.42, 0.55 + muzzleLen * 0.85); head.add(smile);
      mouthOpen = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), mat(0x5a1018, { roughness: 0.6 })); mouthOpen.scale.set(1.1, 0.8, 0.5); mouthOpen.position.set(0, -0.5, 0.5 + muzzleLen * 0.85); mouthOpen.visible = false; head.add(mouthOpen);
      const tg = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), mat(0xe06080)); tg.scale.set(1, 0.5, 0.8); tg.position.set(0, -0.08, 0.05); mouthOpen.add(tg);
      mouthOpen.userData.smile = smile;
      head.scale.setScalar(1.2);                       // big heads read better
      head.position.y += 0.15;
    }
    if (o.ears === "pointy") {
      for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 10), furMat); e.position.set(sx * 0.55, 0.95, -0.05); e.rotation.z = -sx * 0.3; head.add(e); }
    } else {
      for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), o.earColor ? mat(o.earColor) : furMat); e.scale.set(0.35, o.longEars ? 1.6 : 1.0, 0.7); e.position.set(sx * 0.95, o.longEars ? -0.55 : -0.05, -0.05); e.rotation.z = sx * 0.15; head.add(e); }
    }
    if (o.tongue) { const tg = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), mat(0xe06080)); tg.scale.set(1, 0.4, 1.3); tg.position.set(0, -0.62, 0.55 + muzzleLen * 0.75); head.add(tg); }
    if (o.cheeks) for (const sx of [-1, 1]) { const ch = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff6f8a, transparent: true, opacity: 0.7 })); ch.position.set(sx * 0.55, -0.15, 0.68); head.add(ch); }
    // hats & accessories
    if (o.hat === "bowler") {
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x333333, { roughness: 0.5 })); crown.position.y = 0.75; head.add(crown);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.06, 20), mat(0x333333, { roughness: 0.5 })); brim.position.y = 0.76; head.add(brim);
    }
    if (o.hat === "visor") {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.07, 6, 24), mat(0x2e8b3a)); band.rotation.x = Math.PI / 2; band.position.y = 0.55; head.add(band);
      const bill = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.05, 20, 1, false, -Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ color: 0x3fbf5a, transparent: true, opacity: 0.8 })); bill.position.set(0, 0.52, 0.55); bill.rotation.x = 0.15; head.add(bill);
    }
    if (o.hat === "cap") {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.4), mat(0x6d5a44)); cap.position.y = 0.3; cap.rotation.x = -0.25; head.add(cap);
    }
    if (o.glasses) for (const sx of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 6, 20), mat(0xc9a64a, { metalness: 0.8, roughness: 0.3 })); r.position.set(sx * 0.36, 0.18, 0.92); head.add(r); }
    if (o.bow) {
      const bm = mat(o.bow);
      for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.5, 8), bm); w.rotation.z = sx * Math.PI / 2; w.position.set(sx * 0.25, 5.65, 0.75); body.add(w); }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), bm); knot.position.set(0, 5.65, 0.8); body.add(knot);
    }
    // arms: pivot at the shoulder, hanging down along -y
    const arms = [];
    for (const sx of [-1, 1]) {
      const a = new THREE.Group(); a.position.set(sx * 1.15 * (o.wide || 1), 5.25, 0.1); body.add(a);
      const up = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.26, 1.9, 10), furMat); up.position.y = -0.95; a.add(up);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), lightMat); paw.position.y = -1.95; a.add(paw);
      const hand = new THREE.Group(); hand.position.y = -2.05; a.add(hand);      // props go here
      a.userData.hand = hand;
      arms.push(a);
    }
    g.scale.setScalar(o.size || 1);
    g.position.set(o.x, FLOOR, o.z);
    g.rotation.y = o.face !== undefined ? o.face : Math.atan2(-o.x, -o.z);   // face the table
    scene.add(g);
    const d = { g, body, head, arms, eyes, brows, mouthOpen, phase: rnd(0, 10), mouth: new THREE.Vector3(0, -0.4, 0.55 + muzzleLen), throwKind: o.throwKind || "cigar", noThrow: !!o.noThrow };
    if (o.look !== false) lookers.push(d);
    dogs.push(d);
    return d;
  }

  // ------------------------------------------------------------ props
  function cigarette() {
    const c = new THREE.Group();
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.55, 8), mat(0xf5f5f0)); p.rotation.x = Math.PI / 2; p.position.z = 0.27; c.add(p);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff5a1a })); tip.position.z = 0.56; c.add(tip);
    c.userData.tip = tip; return c;
  }
  function pipe() {
    const c = new THREE.Group(), wood = mat(0x5a3010, { roughness: 0.5 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.6, 8), mat(0x111111)); stem.rotation.x = Math.PI / 2; stem.position.z = 0.3; c.add(stem);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.3, 10), wood); bowl.position.set(0, 0.1, 0.62); c.add(bowl);
    const ember = new THREE.Mesh(new THREE.CircleGeometry(0.1, 10), new THREE.MeshBasicMaterial({ color: 0xff6a1a })); ember.rotation.x = -Math.PI / 2; ember.position.set(0, 0.26, 0.62); c.add(ember);
    c.userData.tip = ember; return c;
  }
  function cocktail(liquid, garnish) {
    const c = new THREE.Group();
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, roughness: 0.05 });
    const bowl = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.45, 16, 1, true), glassMat); bowl.rotation.x = Math.PI; bowl.position.y = 0.72; c.add(bowl);
    const liq = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.34, 16), new THREE.MeshStandardMaterial({ color: liquid, transparent: true, opacity: 0.8, roughness: 0.1 })); liq.rotation.x = Math.PI; liq.position.y = 0.66; c.add(liq);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), glassMat); stem.position.y = 0.25; c.add(stem);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 16), glassMat); c.add(base);
    if (garnish === "olive") { const ol = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), mat(0x6b8e23)); ol.position.set(0.08, 0.78, 0); c.add(ol); }
    if (garnish === "umbrella") {
      const u = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.14, 10), mat(0xff4fa0)); u.position.set(0.15, 1.15, 0); u.rotation.z = -0.4; c.add(u);
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 4), mat(0xffffff)); s.position.set(0.1, 0.92, 0); s.rotation.z = -0.4; c.add(s);
    }
    if (garnish === "lime") { const l = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.04, 6, 12), mat(0x7ccf3a)); l.position.set(0.32, 0.92, 0); c.add(l); }
    c.position.y = -0.1;
    return c;
  }
  function cue(len) {
    const c = new THREE.Group();
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, len * 0.62, 10), mat(0xe2cc98, { roughness: 0.45 })); sh.position.y = len * 0.31; c.add(sh);
    const bt = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, len * 0.38, 10), mat(0x2a1a10, { roughness: 0.4 })); bt.position.y = -len * 0.19; c.add(bt);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), mat(0x3b6fb0)); tip.position.y = len * 0.62 + 0.04; c.add(tip);
    return c;
  }
  function chalk() { return new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), mat(0x3d7fd1, { roughness: 0.9 })); }

  // ------------------------------------------------------------ the cast
  const X = W / 2 + 4.2, Z = H / 2 + 4.2;          // standing distance from the table
  // the old cast drawn from simple shapes (?cast=shapes, or when the 3D characters can't load)
  function shapesCast() {

  // 1) bulldog with a cigarette, watching
  {
    const d = dog({ x: -X, z: -5, fur: 0xf2ede4, belly: 0xffffff, earColor: 0x7a5a40, wide: 1.25, muzzle: 0.45, size: 1.05 });
    const cig = cigarette(); cig.position.set(0.35, -0.45, 1.0); cig.rotation.y = 0.5; d.head.add(cig);
    d.prop = cig; d.throwKind = "cigarette";
    d.arms[0].rotation.x = -0.3; d.arms[1].rotation.set(-0.2, 0, 0.25);
    let next = 0;
    updaters.push((dt, t) => { if (t > next) { puff(cig.userData.tip); next = t + rnd(0.25, 0.6); } d.body.rotation.y = Math.sin(t * 0.4 + d.phase) * 0.05; });
  }
  // 2) corgi-ish dog in a striped vest, chalking a cue
  function chalker(o) {
    const d = dog(o);
    const c = cue(5.8); c.position.set(-0.75, 0.2, 1.35); c.rotation.set(-0.06, 0, 0.05); d.body.add(c);
    d.arms[0].rotation.set(-0.55, 0, 0.35);                                  // holding the cue
    const ch = chalk(); d.arms[1].userData.hand.add(ch);
    d.prop = ch; d.throwKind = "chalk";
    updaters.push((dt, t) => {
      const k = t * 7 + d.phase;
      d.arms[1].rotation.set(-2.15 + Math.sin(k) * 0.07, 0, 0.55 + Math.cos(k) * 0.07);   // rub, rub
      d.head.rotation.x = 0.25;                                              // looking at the tip
    });
    d.busy = true;
    return d;
  }
  chalker({ x: X, z: -6.5, fur: 0xd2763a, belly: 0xffffff, ears: "pointy", vest: 0x3a6fb5, muzzle: 0.8, size: 0.95 });
  // 3) dalmatian chalking too, on the other side
  chalker({ x: -X, z: 6.5, fur: 0xffffff, furTex: spotsTex("#f6f6f2", "#1a1a1a"), belly: 0xffffff, earColor: 0x222222, muzzle: 0.8 });

  // 4) cocktail drinkers: lift, sip, lower
  function drinker(o, liquid, garnish) {
    const d = dog(o);
    const glass = cocktail(liquid, garnish); d.arms[1].userData.hand.add(glass);
    d.prop = glass; d.throwKind = "drink"; d.drinkColor = liquid;
    d.arms[0].rotation.set(-0.2, 0, 0.2);
    let sipStart = rnd(0, 4);
    updaters.push((dt, t) => {
      const s = t - sipStart;
      let lift = 0;
      if (s > 0 && s < 2.2) lift = Math.sin(Math.min(1, s / 0.6) * Math.PI / 2) * (s > 1.6 ? (2.2 - s) / 0.6 : 1);
      if (s > 2.2) sipStart = t + rnd(3, 7);
      d.arms[1].rotation.set(-0.9 - lift * 1.55, 0, -0.35 + lift * 0.25);
      glass.rotation.x = 0.9 + lift * 1.1;            // keep the glass upright, tip it to drink
      d.head.rotation.x = -lift * 0.35;
      d.busy = lift > 0.05;
    });
    return d;
  }
  drinker({ x: X, z: 5, fur: 0xf3e6ee, belly: 0xffffff, longEars: true, muzzle: 0.85, bow: 0x9c27b0, size: 0.95 }, 0xff8fb8, "umbrella");
  drinker({ x: -X - 1, z: 0.5, fur: 0xd9a05b, belly: 0xf3d7a8, longEars: true, earColor: 0xb87a3a, hat: "bowler", bow: 0xd83a3a, muzzle: 0.8 }, 0x9be06b, "olive");
  drinker({ x: 3.5, z: Z + 1, fur: 0x9b9b9b, belly: 0xdedede, ears: "pointy", muzzle: 0.9, hat: "cap" }, 0xffb347, "lime");

  // 5) great dane with a pipe and a visor
  {
    const d = dog({ x: X + 0.5, z: 0.8, fur: 0xd8b48a, belly: 0xe8cfa8, muzzle: 1.0, hat: "visor", size: 1.15 });
    const p = pipe(); p.position.set(-0.2, -0.5, 1.2); d.head.add(p);
    d.prop = p; d.throwKind = "pipe";
    d.arms[0].rotation.set(-0.9, 0, 0.5); d.arms[1].rotation.set(-0.9, 0, -0.5);   // arms folded
    let next = 0;
    updaters.push((dt, t) => { if (t > next) { puff(p.userData.tip, true); next = t + rnd(0.5, 1.2); } });
  }
  // 6) basset with glasses, smoking, near the baulk end
  {
    const d = dog({ x: -3.5, z: Z + 0.8, fur: 0xf1e9dc, earColor: 0x5a3a24, longEars: true, glasses: true, muzzle: 0.85, size: 0.85, tongue: true });
    const cig = cigarette(); d.arms[1].userData.hand.add(cig);
    d.prop = cig; d.throwKind = "cigarette";
    let next = 0, lift = 0;
    updaters.push((dt, t) => {
      lift = (Math.sin(t * 0.7 + d.phase) > 0.75) ? Math.min(1, lift + dt * 3) : Math.max(0, lift - dt * 3);
      d.arms[1].rotation.set(-0.7 - lift * 1.6, 0, -0.3 + lift * 0.3);
      if (t > next) { puff(cig.userData.tip, lift > 0.5); next = t + (lift > 0.5 ? 0.12 : 0.6); }
    });
  }

  // 7) the drunk pair, held up by a big friend (at the far end, in view during the break)
  {
    const zc = -Z - 1.5;
    const helper = dog({ x: 0, z: zc, fur: 0xa0522d, belly: 0xffffff, earColor: 0x6b3417, muzzle: 0.8, size: 1.2, face: 0, look: false });
    const drunkL = dog({ x: -2.6, z: zc + 0.2, fur: 0xc8a165, belly: 0xffffff, earColor: 0x6b4a2a, longEars: true, tongue: true, cheeks: true, muzzle: 0.8, face: 0.15, look: false });
    const drunkR = dog({ x: 2.6, z: zc + 0.2, fur: 0x5a6470, belly: 0xffffff, ears: "pointy", tongue: true, cheeks: true, muzzle: 0.85, face: -0.15, look: false });
    // the helper's arms reach out sideways around them
    helper.arms[0].rotation.set(-0.3, 0, -1.25);
    helper.arms[1].rotation.set(-0.3, 0, 1.25);
    // drunk dogs: one arm over the helper's shoulder, the other dangling with an empty glass
    drunkL.arms[1].rotation.set(0, 0, 2.3);
    drunkR.arms[0].rotation.set(0, 0, -2.3);
    const g1 = cocktail(0xff8fb8, null); g1.children[1].visible = false; drunkL.arms[0].userData.hand.add(g1); g1.rotation.z = 2.2;
    const g2 = cocktail(0x9be06b, "olive"); drunkR.arms[1].userData.hand.add(g2); g2.rotation.z = -0.9;
    helper.noThrow = true; drunkL.throwKind = "glass"; drunkR.prop = g2; drunkR.throwKind = "drink"; drunkR.drinkColor = 0x9be06b;
    for (const dd of [drunkL, drunkR]) for (const e of dd.eyes) e.scale.y = 0.35;   // sleepy eyes
    updaters.push((dt, t) => {
      const s = Math.sin(t * 1.3), s2 = Math.sin(t * 1.9 + 1);
      drunkL.body.rotation.z = -0.22 + s * 0.12;  drunkL.body.rotation.x = 0.08 + s2 * 0.05;
      drunkR.body.rotation.z = 0.22 + Math.sin(t * 1.3 + 2) * 0.12; drunkR.body.rotation.x = 0.06 + Math.sin(t * 1.7) * 0.05;
      drunkL.head.rotation.set(0.35 + s2 * 0.15, Math.sin(t * 0.9) * 0.3, Math.sin(t * 1.1) * 0.3);
      drunkR.head.rotation.set(0.3 + Math.sin(t * 1.5) * 0.15, Math.sin(t * 0.8 + 1) * 0.3, -Math.sin(t * 1.2) * 0.3);
      drunkL.arms[0].rotation.set(Math.sin(t * 2.1) * 0.25, 0, -0.1);
      drunkR.arms[1].rotation.set(Math.sin(t * 1.8 + 1) * 0.25, 0, 0.3);
      helper.body.rotation.z = -s * 0.04;                              // bracing
      helper.head.rotation.set(0.1, Math.sin(t * 0.5) * 0.25, Math.sin(t * 0.7) * 0.08);
      // knees buckle now and then
      drunkL.body.position.y = -Math.max(0, Math.sin(t * 0.8)) * 0.25;
      drunkR.body.position.y = -Math.max(0, Math.sin(t * 0.8 + 2.5)) * 0.25;
    });
  }

  // 8) bartender behind the counter, polishing a glass
  {
    const d = dog({ noThrow: true, x: 0, z: BZ, fur: 0x3b2a20, belly: 0xc9a27a, earColor: 0x2a1a12, longEars: true, vest: 0x111111, bow: 0xb0b0b0, muzzle: 0.8, face: 0, look: false });
    const gl = cocktail(0xffffff, null); gl.children[1].visible = false; d.arms[0].userData.hand.add(gl);
    const rag = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.5), mat(0xffffff)); d.arms[1].userData.hand.add(rag);
    updaters.push((dt, t) => {
      d.arms[0].rotation.set(-1.4, 0, 0.6); gl.rotation.x = 1.4;
      d.arms[1].rotation.set(-1.4 + Math.sin(t * 6) * 0.12, 0, -0.55 + Math.cos(t * 6) * 0.12);
      d.head.rotation.y = Math.sin(t * 0.3) * 0.4;
    });
  }

  // a couple of dogs at the bar stools, chatting with drinks
  drinker({ x: -6, z: BZ + 5.2, fur: 0x2b2b2b, belly: 0xc49a6c, ears: "pointy", muzzle: 0.9, face: Math.PI, look: false }, 0xd94040, "lime");
  drinker({ x: 6, z: BZ + 5.2, fur: 0xe8e0d0, belly: 0xffffff, longEars: true, earColor: 0xc98a4a, muzzle: 0.8, face: Math.PI, look: false }, 0x64b5f6, "umbrella");

  }   // end shapesCast

  // a beer mug (world units, base at y = 0)
  function mug() {
    const c = new THREE.Group();
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, roughness: 0.05 });
    const g = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.27, 0.8, 14, 1, true), glassMat); g.position.y = 0.4; c.add(g);
    const beer = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.25, 0.62, 14), new THREE.MeshStandardMaterial({ color: 0xf2a516, transparent: true, opacity: 0.9, roughness: 0.2 })); beer.position.y = 0.33; c.add(beer);
    const foam = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.28, 0.16, 14), mat(0xfff6e0, { roughness: 0.9 })); foam.position.y = 0.72; c.add(foam);
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 6, 12, Math.PI), glassMat); h.position.set(0.3, 0.42, 0); h.rotation.z = -Math.PI / 2; c.add(h);
    return c;
  }

  // ------------------------------------------------------------ the cast: 28 rigged 3D characters + 2 waitresses
  //   assets/dogs/r*.glb  = shared rigged models (geometry + skeleton + clips, no textures)
  //   assets/dogs/tex/*.webp = one recoloured texture per character (fur kept, clothes and drinks recoloured)
  //   clips: idle, cheer, throw, angry, walk, serve, sip, chalk, drunk
  function glbCast() {
    const DIR = "assets/dogs/";
    const H0 = 7.4;                                         // a character's height in world units
    const TALL = { r3: 0.9, r5: 1.03, r6: 1.08 };           // bulldog a bit shorter, horse a bit taller
    // variant -> [model, width, height]   (the 28 options the user picked from, same numbers)
    const V = { 1: ["r0"], 2: ["r0", 1.2], 3: ["r0", 0.85, 1.1], 4: ["r0", 1.1], 5: ["r1"], 6: ["r1"], 7: ["r1", 1.2], 8: ["r1"],
      9: ["r2"], 10: ["r2b"], 11: ["r2"], 12: ["r2"], 13: ["r3"], 14: ["r3"], 15: ["r3", 1.1], 16: ["r3", 0.9, 1.05],
      17: ["r4"], 18: ["r4"], 19: ["r4"], 20: ["r4"], 21: ["r5"], 22: ["r5"], 23: ["r5"], 24: ["r5", 1.15],
      25: ["r6"], 26: ["r6"], 27: ["r6", 1.15], 28: ["r6"], w1: ["r2b"], w2: ["r2b"] };
    const X2 = X + 4.3, ZF = -Z - 1.5;
    // [variant, role, x, z, facing]   (facing omitted = towards the table)
    const ROLES = [
      [1, "chalk", X, -6.5], [9, "cocktail", X, -2], [13, "cigar", X, 2.5], [17, "money", X, 7],
      [5, "chalk", -X, 6.5], [11, "cocktail", -X, 2], [14, "cigar", -X, -2.5], [25, "horse", -X, -7],
      [2, "smoke", X2, -4], [12, "cocktail", X2, 0.5], [18, "money", X2, 5], [26, "horse", X2, -9.5],
      [6, "smoke", -X2, 4], [15, "cigar", -X2, 0], [28, "horse", -X2, -4.5], [20, "money", -X2, 9],
      [4, "drink", -3.5, Z + 1], [16, "cigar", 3.5, Z + 1], [8, "beer", 0, Z + 3.2],
      [22, "helper", 0, ZF, 0], [3, "drunk", -2.7, ZF + 0.3, 0.2], [7, "drunk", 2.7, ZF + 0.3, -0.2], [10, "pint", -7.5, ZF + 0.5], [23, "watch", 7.5, ZF],
      [21, "bartender", 0, BZ, 0], [24, "watch", -6, BZ + 5.6, Math.PI], [19, "drunk", -1.5, BZ + 5.6, Math.PI + 0.3], [27, "drunk", 4.5, BZ + 5.6, Math.PI - 0.3],
    ];
    const CLIP = { chalk: "chalk", cocktail: "sip", drink: "sip", beer: "sip", pint: "sip", cigar: "sip", smoke: "sip", horse: "sip", drunk: "drunk" };
    const KIND = { chalk: "chalk", cocktail: "drink", drink: "drink", beer: "drink", pint: "drink", horse: "drink", cigar: "cigar", smoke: "cigar", money: "bill", drunk: "glass" };
    const NOTHROW = { helper: 1, watch: 1, bartender: 1 };
    const files = [...new Set(Object.values(V).map(v => v[0]))];
    const loader = new THREE.GLTFLoader(), tl = new THREE.TextureLoader();
    const load = f => new Promise((ok, no) => loader.load(DIR + f + ".glb", ok, undefined, no));
    const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
    const crew = [], upright = [];
    const gradient = STYLE === "toon" ? toonGradient() : animeGradient();

    return Promise.all(files.map(load)).then(list => {
      const G = {}; files.forEach((f, i) => { G[f] = list[i]; });
      const make = (v, x, z, face) => {
        const [f, sx = 1, sy = 1] = V[v], gl = G[f];
        const tex = tl.load(DIR + "tex/" + v + ".webp"); tex.flipY = false;
        const model = THREE.SkeletonUtils.clone(gl.scene);
        model.traverse(o => {
          if (o.isSkinnedMesh) {
            o.material = STYLE === "classic" || STYLE === "pixar"
              ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, skinning: true })
              : new THREE.MeshToonMaterial({ map: tex, gradientMap: gradient, skinning: true });
            o.frustumCulled = false;
          }
          o.castShadow = false;
        });
        const k = H0 * (TALL[f] || 1);
        model.rotation.y = -Math.PI / 2;                    // the models look along +x; turn them to look along +z
        model.scale.set(k * sx, k * sy, k * sx);
        const g = new THREE.Group(); g.add(model);
        g.position.set(x, FLOOR, z);
        g.rotation.y = face !== undefined ? face : Math.atan2(-x, -z);
        scene.add(g); g.updateMatrixWorld(true);
        const bones = {}; model.traverse(o => { if (o.isBone) bones[o.name.replace(/[^a-zA-Z]/g, "")] = o; });
        const mixer = new THREE.AnimationMixer(model), acts = {};
        for (const c of gl.animations) acts[c.name] = mixer.clipAction(c);
        const d = { glb: true, g, model, bones, mixer, acts, cur: null, phase: rnd(0, 10), scale: k * sx };
        d.play = (name, loop) => {
          const a = acts[name] || acts.idle; if (a === d.cur && loop) return;
          a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce); a.clampWhenFinished = true;
          if (d.cur && d.cur !== a) { a.play(); d.cur.crossFadeTo(a, 0.4, false); } else a.fadeIn(0.3).play(); d.cur = a;
        };
        // a point given in model space (x forward, y left->right, z up; height 1) as a world position
        d.at = (mx, my, mz) => model.localToWorld(new THREE.Vector3(mx, mz, -my));
        // hold an object in a bone; "level" keeps it upright in the world (drinks, trays)
        d.hold = (boneName, obj, level, off) => {
          const b = bones[boneName]; b.getWorldScale(_s);
          obj.scale.multiplyScalar(1 / _s.x);
          if (off) obj.position.copy(off); else obj.position.set(0, 0.07, 0);
          b.add(obj); if (level) upright.push({ obj, b, d });
          return obj;
        };
        // pin an empty object to a bone at a model-space point (a cigar tip in the mouth)
        d.pin = (boneName, mx, my, mz) => { const o = new THREE.Object3D(); const b = bones[boneName]; b.add(o); o.position.copy(b.worldToLocal(d.at(mx, my, mz))); return o; };
        crew.push(d);
        return d;
      };

      for (const [v, role, x, z, face] of ROLES) {
        const d = make(v, x, z, face);
        d.base = CLIP[role] || "idle";
        d.play(d.base, true);
        d.cur.time = rnd(0, d.cur.getClip().duration); d.cur.timeScale = rnd(0.85, 1.12);
        d.throwKind = KIND[role] || "cigar"; d.noThrow = !!NOTHROW[role];
        const hs = (v >= 25 && v <= 28) ? "L" : "R";     // the horse holds its mug in the left hand
        d.handObj = d.bones["hand" + hs];
        if (role === "chalk") {
          // the cue stands on the floor, held in the left hand at chest height; the right hand rubs chalk on its tip
          const F = d.at(0.243, -0.213, 0), T = d.at(0.34, -0.02, 0.58);
          const len = F.distanceTo(T), c = cue(len); c.position.y = len * 0.38;   // cue() is centred on its joint
          const grp = new THREE.Group(); grp.add(c); grp.position.copy(F);
          grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), T.clone().sub(F).normalize()); scene.add(grp);
          d.prop = d.hold("handR", chalk(), false);
        } else if (role === "cocktail" || role === "drink") {
          if (role === "drink") { d.drinkColor = [0xff8fb8, 0x9be06b, 0x64b5f6][v % 3]; d.prop = d.hold("handR", cocktail(d.drinkColor, "lime"), true); }
          else d.drinkColor = [0xff8fb8, 0xffb347, 0x9be06b, 0x64b5f6][v % 4];
        } else if (role === "beer") {
          d.prop = d.hold("handR", mug(), true); d.mug = true; d.drinkColor = 0xf2a516;
        } else if (role === "pint" || role === "horse") {
          d.mug = true; d.drinkColor = 0xf2a516;
        } else if (role === "smoke") {
          const c = cigar(); c.rotation.y = Math.PI / 2; d.prop = d.hold("handR", c, false);
          const tip = c.userData.tip; let next = rnd(0, 1);
          updaters.push((dt, t) => { if (t > next) { puff(tip, false); next = t + rnd(0.35, 0.7); } });
        } else if (role === "cigar") {
          // the bulldog's cigar is part of the model: smoke from its end, a big puff after each drag
          const tip = d.pin("head", 0.2, 0.09, 0.73); let next = rnd(0, 1), was = 0;
          updaters.push((dt, t) => {
            if (t > next) { puff(tip, false); next = t + rnd(0.5, 0.9); }
            const ph = d.cur === d.acts.sip ? d.cur.time : 0; if (ph > 1.9 && was <= 1.9) for (let i = 0; i < 4; i++) puff(tip, true); was = ph;
          });
        } else if (role === "drunk" && (v <= 8)) {
          const gl = cocktail(0xffffff, null); gl.children[1].visible = false; d.prop = d.hold("handR", gl, false); gl.rotation.z = 2.2;
        }
        dogs.push(d);
      }

      // two waitresses carrying trays around the room
      const PATH = [[17.5, -18.5], [17.5, 19], [-17.5, 19], [-17.5, -18.5]];
      const seg = PATH.map((p, i) => { const q = PATH[(i + 1) % PATH.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); });
      const per = seg.reduce((a, b) => a + b, 0), SPEED = 3.2;
      ["w1", "w2"].forEach((v, n) => {
        const w = make(v, 0, 0, 0);
        w.model.traverse(o => { if (o.name === "pint") o.visible = false; });
        w.play("serve", true); w.cur.timeScale = 0.8;
        const tray = new THREE.Group();
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.06, 24), mat(0xe4e7ec, { metalness: 0.25, roughness: 0.35 })); tray.add(plate);
        const a = mug(); a.position.set(-0.4, 0.03, 0.15); tray.add(a);
        const b = cocktail([0xff8fb8, 0x64b5f6][n], "umbrella"); b.scale.setScalar(0.8); b.position.set(0.35, 0.11, -0.2); tray.add(b);
        const c = cocktail([0x9be06b, 0xffb347][n], "olive"); c.scale.setScalar(0.8); c.position.set(0.3, 0.11, 0.4); tray.add(c);
        w.hold("handR", tray, true, new THREE.Vector3(0, 0.05, 0.06));
        let s = n * per / 2, yaw = 0;
        updaters.push(dt => {
          s = (s + SPEED * dt) % per;
          let r = s, i = 0; while (r > seg[i]) { r -= seg[i]; i++; }
          const p = PATH[i], q = PATH[(i + 1) % PATH.length], k = r / seg[i];
          w.g.position.set(p[0] + (q[0] - p[0]) * k, FLOOR, p[1] + (q[1] - p[1]) * k);
          let want = Math.atan2(q[0] - p[0], q[1] - p[1]), dy = want - yaw;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yaw += dy * Math.min(1, dt * 4);
          w.g.rotation.y = yaw;
        });
      });

      // every frame: run the clips, then turn held drinks and trays upright
      updaters.push(dt => {
        for (const d of crew) d.mixer.update(dt);
        for (const u of upright) {
          u.b.getWorldQuaternion(_q); u.d.g.getWorldQuaternion(_q2);
          u.obj.quaternion.copy(_q.invert().multiply(_q2));
        }
      });
    });
  }

  // ------------------------------------------------------------ crowd reactions
  // cheer(): every dog jumps with paws in the air
  // jeer(cameraPos): every dog throws what it holds (drinks, cigarettes, cigars, chalk) at the camera
  let hitCallback = null;
  const flying = [];
  const GRAV = -14;
  const _h = new THREE.Vector3();
  function cigar() {
    const c = new THREE.Group();
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.8, 10), mat(0x6b3a1a)); b.rotation.x = Math.PI / 2; c.add(b);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.1, 10), mat(0xd4af37, { metalness: 0.5 })); band.rotation.x = Math.PI / 2; band.position.z = -0.2; c.add(band);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff5a1a })); tip.position.z = 0.4; c.add(tip);
    c.userData.tip = tip; return c;
  }
  function projectile(d) {
    switch (d.throwKind) {
      case "drink": return d.mug ? mug() : cocktail(d.drinkColor || 0xff8fb8, null);
      case "glass": { const g = cocktail(0xffffff, null); g.children[1].visible = false; return g; }
      case "cigarette": { const c = cigarette(); c.scale.setScalar(1.6); return c; }
      case "pipe": return pipe();
      case "chalk": return chalk();
      case "bill": { const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.45), mat(0x5fae5a)); return b; }
      default: return cigar();
    }
  }
  function cheer() {
    for (const d of dogs) d.react = { type: "cheer", t: -rnd(0, 0.3), dur: rnd(2.2, 2.8) };
  }
  function jeer(cameraPos) {
    for (const d of dogs) {
      if (d.noThrow && !d.glb) { d.react = { type: "cheer", t: 0, dur: 0.01 }; continue; }
      d.react = { type: "jeer", t: -rnd(0, 1.0), dur: 1.1, thrown: false, target: cameraPos.clone() };
    }
  }
  function throwFrom(d) {
    const obj = projectile(d);
    if (STYLE !== "classic") stylize(obj, STYLE);
    const hand = d.handObj || d.arms[1].userData.hand; hand.getWorldPosition(_h);
    obj.position.copy(_h); scene.add(obj);
    const target = d.react.target.clone().add(new THREE.Vector3(rnd(-0.35, 0.35), rnd(-0.25, 0.2), rnd(-0.35, 0.35)));
    const T = rnd(0.75, 1.05);
    const v = target.clone().sub(_h).multiplyScalar(1 / T); v.y -= 0.5 * GRAV * T;
    flying.push({ obj, p0: _h.clone(), v, t: 0, T, kind: d.throwKind, color: d.drinkColor, spin: new THREE.Vector3(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)) });
    if (d.prop) { d.prop.visible = false; setTimeout(() => { d.prop.visible = true; }, 3500); }
  }
  function face(d, mood) {
    if (d.mouthOpen) { d.mouthOpen.visible = mood === "cheer" || mood === "jeer"; d.mouthOpen.userData.smile.visible = !d.mouthOpen.visible; }
    for (const b of d.brows) {
      const k = b.userData.base;
      b.position.y = k.y + (mood === "cheer" ? 0.12 : mood === "jeer" ? -0.05 : 0);
      b.rotation.z = mood === "jeer" ? -k.sx * 0.45 : mood === "cheer" ? k.sx * 0.3 : k.rz;
    }
  }
  function updateReactions(dt) {
    for (const d of dogs) {
      const r = d.react; if (!r) continue;
      r.t += dt;
      if (r.t < 0) continue;
      if (d.glb) {          // rigged character: play its own clips
        if (r.t > r.dur) { d.react = null; d.play(d.base, true); continue; }
        if (!r.started) { r.started = true; d.play(r.type === "cheer" ? "cheer" : d.noThrow ? "angry" : "throw", r.type === "cheer" || d.noThrow); }
        if (r.type === "jeer" && !d.noThrow && !r.thrown && r.t >= 0.45) { r.thrown = true; throwFrom(d); }
        continue;
      }
      if (r.t > r.dur) { d.react = null; d.g.position.y = FLOOR; face(d, null); continue; }
      face(d, r.type);
      const k = r.t;
      if (r.type === "cheer") {
        const fade = 1 - k / r.dur;
        d.g.position.y = FLOOR + Math.abs(Math.sin(k * 8 + d.phase)) * 0.8 * fade;
        d.arms[0].rotation.set(-2.9 + Math.sin(k * 14) * 0.25, 0, 0.35);
        d.arms[1].rotation.set(-2.9 + Math.cos(k * 14) * 0.25, 0, -0.35);
        d.head.rotation.x = -0.3;
      } else {
        // wind up behind the head, then hurl
        const a = k < 0.35 ? -0.9 - (k / 0.35) * 2.5 : k < 0.55 ? -3.4 + ((k - 0.35) / 0.2) * 2.6 : -0.8;
        d.arms[1].rotation.set(a, 0, -0.2);
        d.body.rotation.x = k < 0.35 ? -0.12 * (k / 0.35) : 0.15;
        if (!r.thrown && k >= 0.45) { r.thrown = true; throwFrom(d); }
        if (k > 0.8) d.body.rotation.x = 0;
      }
    }
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i];
      f.t += dt;
      const t = Math.min(f.t, f.T);
      f.obj.position.set(f.p0.x + f.v.x * t, f.p0.y + f.v.y * t + 0.5 * GRAV * t * t, f.p0.z + f.v.z * t);
      f.obj.rotation.x += f.spin.x * dt; f.obj.rotation.y += f.spin.y * dt; f.obj.rotation.z += f.spin.z * dt;
      if (f.t >= f.T) {
        scene.remove(f.obj); flying.splice(i, 1);
        if (hitCallback) hitCallback(f.kind, f.color);
      }
    }
  }

  // ------------------------------------------------------------ visual styles for the dogs
  //   classic | toon | lowpoly | voxel | clay | paper
  let gradTex = null;
  function toonGradient() {
    if (gradTex) return gradTex;
    const data = new Uint8Array([90, 90, 90, 170, 170, 170, 255, 255, 255]);
    gradTex = new THREE.DataTexture(data, 3, 1, THREE.RGBFormat);
    gradTex.minFilter = gradTex.magFilter = THREE.NearestFilter; gradTex.needsUpdate = true;
    return gradTex;
  }
  let animeTex = null;
  function animeGradient() {
    if (animeTex) return animeTex;
    const data = new Uint8Array([150, 150, 150, 255, 255, 255]);
    animeTex = new THREE.DataTexture(data, 2, 1, THREE.RGBFormat);
    animeTex.minFilter = animeTex.magFilter = THREE.NearestFilter; animeTex.needsUpdate = true;
    return animeTex;
  }
  let clayBump = null;
  function clayBumpTex() {
    if (clayBump) return clayBump;
    const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
    g.fillStyle = "#808080"; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 700; i++) {         // thumb prints and smudges
      g.strokeStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,255,255"},${rnd(0.05, 0.15)})`; g.lineWidth = rnd(1, 3);
      g.beginPath(); g.arc(rnd(0, 256), rnd(0, 256), rnd(3, 14), rnd(0, 6), rnd(0, 6) + rnd(1, 3)); g.stroke();
    }
    clayBump = new THREE.CanvasTexture(c); clayBump.wrapS = clayBump.wrapT = THREE.RepeatWrapping;
    return clayBump;
  }
  function jitter(geo, amp, freq) {
    geo.computeVertexNormals();
    const pos = geo.attributes.position, nor = geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const k = Math.sin(x * freq + 1.7) * Math.sin(y * freq * 1.3 + 0.4) * Math.sin(z * freq * 0.9 + 2.1) + 0.5 * Math.sin(x * freq * 2.7 + y * freq * 1.9 + z);
      pos.setXYZ(i, x + nor.getX(i) * amp * k, y + nor.getY(i) * amp * k, z + nor.getZ(i) * amp * k);
    }
    pos.needsUpdate = true; geo.computeVertexNormals();
    return geo;
  }
  function remakeGeometry(geo, style) {
    const p = geo.parameters || {}, t = geo.type;
    const seg = style === "lowpoly" ? 0 : (style === "clay" || style === "pixar" || style === "anime") ? 2 : 1;
    if (t === "SphereGeometry") {
      if (style === "voxel") {
        const partial = p.thetaLength < Math.PI - 0.01;
        const b = new THREE.BoxGeometry(p.radius * 1.8, partial ? p.radius * 0.9 : p.radius * 1.8, p.radius * 1.8);
        if (partial) b.translate(0, p.radius * 0.45, 0);
        return b;
      }
      const g = new THREE.SphereGeometry(p.radius, [7, 20, 40][seg], [5, 14, 30][seg], p.phiStart, p.phiLength, p.thetaStart, p.thetaLength);
      return style === "clay" ? jitter(g, p.radius * 0.05, 3.2 / Math.max(0.2, p.radius)) : g;
    }
    if (t === "ConeGeometry") {
      if (style === "voxel") return new THREE.BoxGeometry(p.radius * 1.3, p.height, p.radius * 1.3);
      return new THREE.ConeGeometry(p.radius, p.height, [5, 12, 24][seg], 1, p.openEnded, p.thetaStart, p.thetaLength);
    }
    if (t === "CylinderGeometry") {
      const r = Math.max(p.radiusTop, p.radiusBottom);
      if (style === "voxel") return new THREE.BoxGeometry(r * 1.8, p.height, r * 1.8);
      const g = new THREE.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, [6, 12, 28][seg], style === "clay" ? 8 : 1, p.openEnded, p.thetaStart, p.thetaLength);
      return style === "clay" ? jitter(g, r * 0.06, 3 / Math.max(0.1, r)) : g;
    }
    if (t === "TorusGeometry") return new THREE.TorusGeometry(p.radius, p.tube, style === "voxel" || style === "lowpoly" ? 4 : 8, style === "voxel" ? 4 : style === "lowpoly" ? 8 : 24);
    return geo;
  }
  function stylize(root, style) {
    const meshes = []; root.traverse(o => { if (o.isMesh) meshes.push(o); });
    for (const m of meshes) {
      const old = m.material;
      const col = old.color ? old.color.clone() : new THREE.Color(0xffffff);
      const common = { color: col, map: old.map || null, transparent: !!old.transparent, opacity: old.opacity, side: old.side };
      if (old.isMeshBasicMaterial) continue;                       // glowing bits stay as they are
      m.geometry = remakeGeometry(m.geometry, style);
      m.geometry.computeBoundingSphere();
      const size = m.geometry.boundingSphere.radius;
      let outline = null;
      if (style === "toon") {
        col.offsetHSL(0, 0.12, 0.04);
        m.material = new THREE.MeshToonMaterial(Object.assign(common, { gradientMap: toonGradient() }));
        if (!common.transparent && size > 0.12) outline = { color: 0x140a04, k: 1 + Math.min(0.12, 0.06 / size) };
      } else if (style === "lowpoly") {
        col.offsetHSL(0, 0.08, 0);
        m.material = new THREE.MeshStandardMaterial(Object.assign(common, { flatShading: true, roughness: 0.75 }));
      } else if (style === "voxel") {
        m.material = new THREE.MeshLambertMaterial(common);
      } else if (style === "clay") {
        col.offsetHSL(0, 0.15, -0.02);
        m.material = new THREE.MeshStandardMaterial(Object.assign(common, { roughness: 1, metalness: 0, bumpMap: clayBumpTex(), bumpScale: 0.03 }));
      } else if (style === "pixar") {
        // soft, rich, slightly velvety: warm bounce in the shadows
        col.offsetHSL(0, 0.1, 0.02);
        m.material = new THREE.MeshPhysicalMaterial(Object.assign(common, { roughness: 0.62, metalness: 0, clearcoat: 0.05, emissive: col.clone().multiplyScalar(0.07) }));
        if (old.roughness !== undefined && old.roughness < 0.35) { m.material.roughness = 0.15; m.material.clearcoat = 0.8; }   // eyes, noses, glass stay glossy
        m.castShadow = true;
      } else if (style === "anime") {
        col.offsetHSL(0, 0.06, 0.07);
        m.material = new THREE.MeshToonMaterial(Object.assign(common, { gradientMap: animeGradient() }));
        if (!common.transparent && size > 0.06) outline = { color: 0x1b1020, k: 1 + Math.min(0.06, 0.022 / size) };
      } else if (style === "paper") {
        m.material = new THREE.MeshBasicMaterial(common);
        if (!common.transparent && size > 0.1) outline = { color: 0xfffdf5, k: 1 + Math.min(0.14, 0.07 / size) };
      }
      if (outline) {
        const o = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: outline.color, side: THREE.BackSide }));
        o.scale.setScalar(outline.k); m.add(o);
      }
      if (style !== "pixar") m.castShadow = false;
    }
  }
  if (STYLE === "pixar") {
    // rim lights from both ends of the room, so the dogs stand out from the walls
    for (const z of [-1, 1]) { const rim = new THREE.DirectionalLight(0xa8c8ff, 0.45); rim.position.set(z * 6, 10, z * 30); scene.add(rim); }
    const fill = new THREE.HemisphereLight(0xffe6c8, 0x3a2414, 0.35); scene.add(fill);
  }
  function shapesCastStyled() {
    const n0 = dogs.length; shapesCast();
    if (STYLE !== "classic") for (const d of dogs.slice(n0)) {
      stylize(d.g, STYLE);
      if (STYLE === "paper") { d.g.scale.z *= 0.3; d.billboard = true; }
    }
  }
  const CAST = (new URLSearchParams(location.search).get("cast") || "3d").toLowerCase();
  if (CAST === "shapes" || !THREE.GLTFLoader || !THREE.SkeletonUtils) shapesCastStyled();
  else glbCast().catch(e => { console.warn("3D cast failed, using shapes", e); shapesCastStyled(); });

  // ------------------------------------------------------------ update
  const _local = new THREE.Vector3();
  return {
    style: STYLE,
    cheer, jeer,
    onHit(fn) { hitCallback = fn; },
    update(dt, t, cueWorld, camPos) {
      for (const u of updaters) u(dt, t);
      // idle dogs follow the cue ball with their eyes and head
      for (const d of lookers) {
        if (d.busy) continue;
        _local.copy(cueWorld); d.g.worldToLocal(_local);
        const want = Math.max(-0.9, Math.min(0.9, Math.atan2(_local.x, _local.z)));
        d.head.rotation.y += (want - d.head.rotation.y) * Math.min(1, dt * 3);
        d.head.rotation.x += (0.28 - d.head.rotation.x) * Math.min(1, dt * 2);   // looking down at the table
        d.body.scale.y = 1 + Math.sin(t * 2 + d.phase) * 0.012;                  // breathing
      }
      updateReactions(dt);
      if (camPos) for (const d of dogs) if (d.billboard) d.g.rotation.y = Math.atan2(camPos.x - d.g.position.x, camPos.z - d.g.position.z);
    },
  };
};
})();
