/* Astro-Mineur — logique du jeu, interface et boucle principale */
(function () {
  'use strict';

  const A = window.Astro;
  const W = A.W, H = A.H, TAU = A.TAU, BASE = A.BASE;
  const ORES = A.ORES, ORE_ORDER = A.ORE_ORDER;
  const UPGRADES = A.UPGRADES, UPGRADE_ORDER = A.UPGRADE_ORDER;
  const wrap = A.wrap, wrapDelta = A.wrapDelta, clamp = A.clamp, rand = A.rand, randInt = A.randInt, hex = A.hex;
  const formatCr = A.formatCr;
  const $ = function (id) { return document.getElementById(id); };

  const els = {
    gl: $('gl'), hud: $('hud'), statusPanel: $('statusPanel'), radarPanel: $('radarPanel'),
    titleOverlay: $('titleOverlay'), stationOverlay: $('stationOverlay'),
    pauseOverlay: $('pauseOverlay'), webglError: $('webglError'), errorText: $('errorText'),
    continueBtn: $('continueBtn'), newBtn: $('newBtn'), launchBtn: $('launchBtn'), resumeBtn: $('resumeBtn'),
    pauseSoundBtn: $('pauseSoundBtn'), soundBtn: $('soundBtn'),
    hullBar: $('hullBar'), hullVal: $('hullVal'), barHull: $('barHull'),
    fuelBar: $('fuelBar'), fuelVal: $('fuelVal'), barFuel: $('barFuel'),
    cargoBar: $('cargoBar'), cargoVal: $('cargoVal'), barCargo: $('barCargo'),
    cargoBreak: $('cargoBreak'), creditsVal: $('creditsVal'),
    radar: $('radar'), radarCanvas: $('radar'), stationMarker: $('stationMarker'), markerLabel: $('markerLabel'),
    markerText: $('markerText'), markerDockPad: $('markerDockPad'), markerDockKey: $('markerDockKey'),
    towAlert: $('towAlert'), toast: $('toast'), controlsBar: $('controlsBar'),
    padDockKey: $('padDockKey'), padDockKeyPause: $('padDockKeyPause'), padDockKeyTitle: $('padDockKeyTitle'),
    touchStick: $('touchStick'), touchKnob: $('touchKnob'), touchFire: $('touchFire'), touchBoost: $('touchBoost'),
    touchDock: $('touchDock'), touchPause: $('touchPause'),
    stationCredits: $('stationCredits'), stationNotice: $('stationNotice'), stationBody: $('stationBody')
  };
  els.radarCtx = els.radar.getContext('2d');

  let renderer;
  try {
    renderer = new A.Renderer(els.gl);
  } catch (err) {
    els.titleOverlay.classList.add('hidden');
    els.webglError.classList.remove('hidden');
    if (els.errorText) els.errorText.textContent = (err && err.message ? err.message : 'WebGL n’est pas disponible.') + ' Activez l’accélération matérielle ou utilisez un navigateur récent.';
    return;
  }
  const sfx = new A.Sfx();

  // ---------- Constantes de jeu ----------
  const TARGET_METEORS = 74;
  const DOCK_RADIUS = 205;
  const DOCK_SPEED = 235;
  const STATION_R = 136;
  const SHIP_R = 15;
  const LAUNCH_OFFSET = 178;
  const SHIP_SCALE = 27;
  const STATION_X = W / 2;
  const STATION_Y = H / 2;
  const MAX_PARTICLES = 320;
  const SAVE_KEY = 'astro-mineur-save-v1';

  // ---------- État sauvegardé ----------
  const state = {
    credits: 0, fuel: BASE.fuel, hull: BASE.hull,
    cargo: { fer: 0, titane: 0, ether: 0 },
    upgrades: { cargo: 0, drill: 0, engine: 0, tank: 0, tractor: 0, brake: 0 },
    started: false
  };

  // ---------- Monde (non sauvegardé, réinitialisé au lancement) ----------
  const world = {
    mode: 'title',
    time: 0, bgTime: 0,
    station: { x: STATION_X, y: STATION_Y, angle: 0 },
    ship: {
      x: STATION_X + LAUNCH_OFFSET, y: STATION_Y, vx: 0, vy: 0, angle: 0,
      invuln: 0, fireCd: 0, thrusting: false, boosting: false, steer: 0
    },
    cam: { x: STATION_X, y: STATION_Y },
    view: { halfW: 900, halfH: 520, aspect: 16 / 9 },
    shake: 0, shakeX: 0, shakeY: 0,
    meteors: [], chunks: [], projectiles: [], particles: [], dust: [], respawnTimers: [],
    fullAnnounced: false,
    shipBlink: 0
  };

  // Couleurs précalculées.
  const COL = {
    white: hex('#ffffff'),
    cyan: hex('#66e3ff'),
    cyanSoft: hex('#66e3ff', 0.16),
    cyanMid: hex('#66e3ff', 0.5),
    cyanBright: hex('#d7fbff'),
    amber: hex('#ffb454'),
    amberSoft: hex('#ffb454', 0.12),
    amberGlow: hex('#ff9a3d'),
    danger: hex('#ff6372'),
    steelLight: hex('#d4e6fa'),
    steelMid: hex('#6f8cb1'),
    steelDeep: hex('#223b5a'),
    stationLight: hex('#547aa3'),
    stationDeep: hex('#13243e'),
    stationHullLight: hex('#bfd4ea'),
    stationHullDeep: hex('#536f93'),
    boltGlow: hex('#4fd8ff'),
    boltCore: hex('#ffffff'),
    thrustHot: hex('#ffb454'),
    thrustBoost: hex('#7fe9ff'),
    dustCool: hex('#a8c9ea'),
    dustWarm: hex('#f0d9b4')
  };

  function getStats() {
    const u = state.upgrades;
    return {
      cargoCap: BASE.cargo + BASE.cargoPerLevel * u.cargo,
      maxFuel: BASE.fuel + BASE.fuelPerTank * u.tank,
      maxHull: BASE.hull,
      damage: BASE.damage * Math.pow(BASE.damagePerLevel, u.drill),
      cooldown: BASE.cooldown * Math.pow(BASE.cooldownPerLevel, u.drill),
      thrust: BASE.thrust * Math.pow(BASE.thrustPerLevel, u.engine),
      maxSpeed: BASE.speed * Math.pow(BASE.speedPerLevel, u.engine),
      fuelUse: BASE.fuelUse * Math.pow(BASE.fuelUsePerLevel, u.engine),
      tractorRadius: u.tractor > 0 ? BASE.tractorRadius * Math.pow(BASE.tractorRadiusPerLevel, u.tractor - 1) : 0,
      tractorPull: u.tractor > 0 ? BASE.tractorPull * Math.pow(BASE.tractorPullPerLevel, u.tractor - 1) : 0,
      brakeForce: u.brake > 0 ? BASE.brake * Math.pow(BASE.brakePerLevel, u.brake - 1) : 0
    };
  }

  function cargoUsed() {
    return state.cargo.fer + state.cargo.titane + state.cargo.ether;
  }

  function newState() {
    state.credits = 120;
    state.cargo.fer = 0;
    state.cargo.titane = 0;
    state.cargo.ether = 0;
    UPGRADE_ORDER.forEach(function (k) { state.upgrades[k] = 0; });
    state.fuel = BASE.fuel;
    state.hull = BASE.hull;
    state.started = false;
  }

  function sanitizeSave(d) {
    if (!d || d.v !== 1) return null;
    const up = {};
    UPGRADE_ORDER.forEach(function (k) {
      const lvl = Math.floor(Number(d.upgrades && d.upgrades[k]) || 0);
      up[k] = clamp(lvl, 0, UPGRADES[k].max);
    });
    const maxFuel = BASE.fuel + BASE.fuelPerTank * up.tank;
    const cargo = {};
    ORE_ORDER.forEach(function (k) {
      cargo[k] = clamp(Math.floor(Number(d.cargo && d.cargo[k]) || 0), 0, 9999);
    });
    return {
      v: 1,
      credits: clamp(Math.floor(Number(d.credits) || 0), 0, 99999999),
      fuel: clamp(Number.isFinite(Number(d.fuel)) ? Number(d.fuel) : maxFuel, 0, maxFuel),
      hull: clamp(Number.isFinite(Number(d.hull)) ? Number(d.hull) : BASE.hull, 1, BASE.hull),
      cargo: cargo,
      upgrades: up
    };
  }

  function readSave() {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      return sanitizeSave(JSON.parse(raw));
    } catch (e) {
      return null;
    }
  }

  function applySave(d) {
    state.credits = d.credits;
    state.fuel = d.fuel;
    state.hull = d.hull;
    state.cargo.fer = d.cargo.fer;
    state.cargo.titane = d.cargo.titane;
    state.cargo.ether = d.cargo.ether;
    UPGRADE_ORDER.forEach(function (k) { state.upgrades[k] = d.upgrades[k]; });
  }

  function saveGame() {
    if (!state.started) return;
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify({
        v: 1, credits: state.credits, fuel: state.fuel, hull: state.hull,
        cargo: { fer: state.cargo.fer, titane: state.cargo.titane, ether: state.cargo.ether },
        upgrades: {
          cargo: state.upgrades.cargo, drill: state.upgrades.drill,
          engine: state.upgrades.engine, tank: state.upgrades.tank,
          tractor: state.upgrades.tractor, brake: state.upgrades.brake
        }
      }));
    } catch (e) { /* stockage indisponible : le jeu reste jouable */ }
  }

  // ---------- Meshes ----------
  const M = {
    circle: renderer.circle,
    circleLow: renderer.circleLow,
    square: renderer.square,
    diamond: renderer.diamond
  };

  function polyMesh(pts) {
    const v = [];
    for (let i = 1; i < pts.length - 1; i++) {
      v.push(pts[0][0], pts[0][1], pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    }
    return renderer.createMesh(v);
  }

  function mirrorY(pts) {
    return pts.map(function (p) { return [p[0], -p[1]]; });
  }

  function buildShipParts() {
    const SC = {
      hullLight: hex('#f0f7ff'), hullDeep: hex('#7e98bb'),
      wingLight: hex('#8fb4dc'), wingDeep: hex('#2b4869'),
      stripe: hex('#ffb454'), stripeDeep: hex('#ff8d3d'),
      nozzle: hex('#4d678a'), nozzleDeep: hex('#1d2f49')
    };
    const wingTop = [[0.22, 0.2], [-0.28, 0.8], [-0.7, 0.76], [-0.46, 0.2]];
    const stripeTop = [[0.02, 0.3], [-0.21, 0.6], [-0.35, 0.58], [-0.24, 0.29]];
    const nozzleTop = [[-0.56, 0.1], [-0.82, 0.15], [-0.82, 0.27], [-0.56, 0.24]];
    const hull = [[1.02, 0], [0.34, 0.29], [-0.45, 0.26], [-0.64, 0], [-0.45, -0.26], [0.34, -0.29]];
    const nose = [[0.9, 0], [0.64, 0.115], [0.55, 0.055], [0.72, 0]];
    return [
      { mesh: polyMesh(nozzleTop), lx: 0, ly: 0, color: SC.nozzle, color2: SC.nozzleDeep },
      { mesh: polyMesh(mirrorY(nozzleTop)), lx: 0, ly: 0, color: SC.nozzle, color2: SC.nozzleDeep },
      { mesh: polyMesh(wingTop), lx: 0, ly: 0, color: SC.wingLight, color2: SC.wingDeep },
      { mesh: polyMesh(mirrorY(wingTop)), lx: 0, ly: 0, color: SC.wingLight, color2: SC.wingDeep },
      { mesh: polyMesh(stripeTop), lx: 0, ly: 0, color: SC.stripe, color2: SC.stripeDeep },
      { mesh: polyMesh(mirrorY(stripeTop)), lx: 0, ly: 0, color: SC.stripe, color2: SC.stripeDeep },
      { mesh: polyMesh(hull), lx: 0, ly: 0, color: SC.hullLight, color2: SC.hullDeep },
      { mesh: polyMesh(nose), lx: 0, ly: 0, color: SC.stripe, color2: SC.stripeDeep },
      { mesh: M.circleLow, lx: 0.38, ly: 0, color: COL.cyanBright, color2: hex('#1c88b3'), circle: true }
    ];
  }
  const SHIP_PARTS = buildShipParts();

  // ---------- Utilitaires du monde ----------
  function torusDist(ax, ay, bx, by) {
    const dx = wrapDelta(ax - bx, W);
    const dy = wrapDelta(ay - by, H);
    return Math.hypot(dx, dy);
  }

  function addShake(n) {
    world.shake = Math.min(17, Math.max(world.shake, n));
  }

  function addParticle(x, y, vx, vy, life, size, color, drag, alpha) {
    world.particles.push({
      x: wrap(x, W), y: wrap(y, H), vx: vx, vy: vy,
      life: life, max: life, size: size, color: color, drag: drag, alpha: alpha
    });
    if (world.particles.length > MAX_PARTICLES) world.particles.splice(0, world.particles.length - MAX_PARTICLES);
  }

  function spawnBurst(x, y, count, spMin, spMax, lifeMin, lifeMax, sizeMin, sizeMax, colors, drag, alpha) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const sp = rand(spMin, spMax);
      const col = colors[randInt(0, colors.length - 1)];
      addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(lifeMin, lifeMax), rand(sizeMin, sizeMax), col, drag, alpha);
    }
  }

  // ---------- Poussière spatiale ----------
  // Couche de grains lents : le passage des objets les entraîne dans leur sillage.
  const DUST_COUNT = 900;

  function initDust() {
    world.dust.length = 0;
    for (let i = 0; i < DUST_COUNT; i++) {
      world.dust.push({
        x: rand(0, W), y: rand(0, H), vx: 0, vy: 0,
        size: rand(2.4, 6.5), alpha: rand(0.16, 0.5),
        tw: rand(0, TAU), sp: rand(0.6, 2.1), warm: Math.random() < 0.22
      });
    }
  }

  function pushDust(x, y, vx, vy, radius, strength, dt) {
    const r2 = radius * radius;
    const gain = strength * dt;
    for (let i = 0; i < world.dust.length; i++) {
      const d = world.dust[i];
      const dx = wrapDelta(d.x - x, W);
      const dy = wrapDelta(d.y - y, H);
      const d2 = dx * dx + dy * dy;
      if (d2 >= r2) continue;
      const f = 1 - Math.sqrt(d2) / radius;
      const g = gain * f * f;
      d.vx += (vx - d.vx) * g;
      d.vy += (vy - d.vy) * g;
    }
  }

  function updateDust(dt) {
    if (world.mode === 'space') {
      const s = world.ship;
      pushDust(s.x, s.y, s.vx, s.vy, s.boosting ? 270 : 170, 5.5, dt);
    }
    for (let i = 0; i < world.meteors.length; i++) {
      const m = world.meteors[i];
      pushDust(m.x, m.y, m.vx, m.vy, m.r * 2.4, 3.4, dt);
    }
    for (let i = 0; i < world.chunks.length; i++) {
      const c = world.chunks[i];
      pushDust(c.x, c.y, c.vx, c.vy, 80, 3.2, dt);
    }
    for (let i = 0; i < world.projectiles.length; i++) {
      const p = world.projectiles[i];
      pushDust(p.x, p.y, p.vx, p.vy, 60, 4.5, dt);
    }
    const k = Math.exp(-1.35 * dt);
    const t = world.bgTime;
    for (let i = 0; i < world.dust.length; i++) {
      const d = world.dust[i];
      // Courant lent de fond : après une perturbation, la poussière reprend sa dérive.
      const ax = Math.cos(d.y * 0.0029 + t * 0.17) * 9;
      const ay = Math.sin(d.x * 0.0023 + t * 0.13) * 9;
      d.vx = ax + (d.vx - ax) * k;
      d.vy = ay + (d.vy - ay) * k;
      d.x = wrap(d.x + d.vx * dt, W);
      d.y = wrap(d.y + d.vy * dt, H);
    }
  }

  // ---------- Météores ----------
  function pickMeteorType(distStation) {
    const far = clamp((distStation - 650) / 1400, 0, 1);
    const wEther = 0.075 + far * 0.115;
    const wTitane = 0.29 + far * 0.035;
    const r = Math.random();
    if (r < wEther) return 'ether';
    if (r < wEther + wTitane) return 'titane';
    return 'fer';
  }

  function findMeteorSpot(minStation, minShip) {
    for (let attempt = 0; attempt < 70; attempt++) {
      const x = rand(0, W);
      const y = rand(0, H);
      if (torusDist(x, y, STATION_X, STATION_Y) < minStation) continue;
      if (minShip > 0 && torusDist(x, y, world.ship.x, world.ship.y) < minShip) continue;
      let ok = true;
      for (let i = 0; i < world.meteors.length; i++) {
        const m = world.meteors[i];
        if (Math.abs(wrapDelta(x - m.x, W)) < 115 && Math.abs(wrapDelta(y - m.y, H)) < 115) { ok = false; break; }
      }
      if (ok) return { x: x, y: y };
    }
    return { x: wrap(STATION_X + rand(700, 1400), W), y: wrap(STATION_Y + rand(-900, 900), H) };
  }

  function createMeteorAt(type, x, y) {
    const o = ORES[type];
    const r = rand(o.rMin, o.rMax);
    const n = randInt(9, 13);
    const verts = [];
    const shape = [];
    for (let i = 0; i < n; i++) shape.push(rand(0.78, 1.05));
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU;
      const a1 = ((i + 1) / n) * TAU;
      const r0 = shape[i];
      const r1 = shape[(i + 1) % n];
      verts.push(0, 0, Math.cos(a0) * r0, Math.sin(a0) * r0, Math.cos(a1) * r1, Math.sin(a1) * r1);
    }
    const mesh = renderer.createMesh(verts);
    const t = (r - o.rMin) / Math.max(1, o.rMax - o.rMin);
    const maxHp = Math.round(rand(o.hpMin, o.hpMax) * (0.88 + 0.24 * t));
    const speed = rand(7, 27);
    const dir = rand(0, TAU);
    const craters = [];
    const craterCount = randInt(2, 4);
    for (let i = 0; i < craterCount; i++) {
      const a = rand(0, TAU);
      const rad = rand(0.08, 0.5);
      craters.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad, s: rand(0.11, 0.23) });
    }
    return {
      type: type, x: wrap(x, W), y: wrap(y, H), vx: Math.cos(dir) * speed, vy: Math.sin(dir) * speed,
      r: r, hp: maxHp, maxHp: maxHp, angle: rand(0, TAU), spin: rand(-0.3, 0.3),
      flash: 0, mesh: mesh, craters: craters, dead: false
    };
  }

  function spawnMeteor(avoidShip) {
    const spot = findMeteorSpot(avoidShip ? 640 : 560, avoidShip ? 480 : 0);
    const type = pickMeteorType(torusDist(spot.x, spot.y, STATION_X, STATION_Y));
    const m = createMeteorAt(type, spot.x, spot.y);
    world.meteors.push(m);
    return m;
  }

  // ---------- Éclats de minerai ----------
  function spawnChunks(m) {
    const o = ORES[m.type];
    const total = randInt(o.yieldMin, o.yieldMax);
    const count = randInt(o.pieces[0], o.pieces[1]);
    const base = Math.floor(total / count);
    const rem = total % count;
    for (let i = 0; i < count; i++) {
      const qty = base + (i < rem ? 1 : 0);
      const a = (i / count) * TAU + rand(-0.5, 0.5);
      const sp = rand(26, 72);
      const dist = rand(0, m.r * 0.3);
      world.chunks.push({
        type: m.type, qty: qty, x: wrap(m.x + Math.cos(a) * dist, W), y: wrap(m.y + Math.sin(a) * dist, H),
        vx: m.vx * 0.3 + Math.cos(a) * sp, vy: m.vy * 0.3 + Math.sin(a) * sp,
        r: 6.5 + qty * 1.6, rot: rand(0, TAU), spin: rand(-2.4, 2.4), age: 0, life: 75, pulled: false
      });
    }
  }

  function destroyMeteor(m) {
    if (m.dead) return;
    m.dead = true;
    const idx = world.meteors.indexOf(m);
    if (idx >= 0) world.meteors.splice(idx, 1);
    renderer.deleteMesh(m.mesh);
    const o = ORES[m.type];
    spawnChunks(m);
    spawnBurst(m.x, m.y, 18, 55, 310, 0.3, 0.85, 5, 11, [o.c.light, o.c.glow, o.c.hot], 1.8, 0.9);
    spawnBurst(m.x, m.y, 7, 15, 100, 0.65, 1.25, 15, 26, [o.c.glow, o.c.light], 1.0, 0.42);
    world.respawnTimers.push(rand(4, 10));
    addShake(7);
    sfx.explosion(m.type);
  }

  function damageMeteor(m, dmg, hx, hy) {
    if (m.dead) return;
    const o = ORES[m.type];
    m.hp -= dmg;
    m.flash = 0.12;
    spawnBurst(hx, hy, 5, 35, 150, 0.16, 0.34, 3, 6, [o.c.glow, o.c.light, COL.white], 2.4, 0.85);
    addShake(1.1);
    sfx.hit();
    if (m.hp <= 0) destroyMeteor(m);
  }

  // ---------- Collisions entre météores ----------
  // Rebond élastique amorti : chaque météore repousse l’autre selon sa masse (∝ r²).
  function collideMeteors() {
    const ms = world.meteors;
    for (let i = 0; i < ms.length; i++) {
      const a = ms[i];
      for (let j = i + 1; j < ms.length; j++) {
        const b = ms[j];
        const dx = wrapDelta(b.x - a.x, W);
        const dy = wrapDelta(b.y - a.y, H);
        const rr = (a.r + b.r) * 0.92;
        const d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr) continue;
        const d = Math.sqrt(d2) || 0.001;
        const nx = dx / d, ny = dy / d;
        const overlap = rr - d;
        const ma = a.r * a.r, mb = b.r * b.r, tm = ma + mb;
        const sa = mb / tm, sb = ma / tm;
        a.x = wrap(a.x - nx * overlap * sa, W);
        a.y = wrap(a.y - ny * overlap * sa, H);
        b.x = wrap(b.x + nx * overlap * sb, W);
        b.y = wrap(b.y + ny * overlap * sb, H);
        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vn >= 0) continue;
        const imp = -(1 + 0.85) * vn / (1 / ma + 1 / mb);
        a.vx -= imp * nx / ma;
        a.vy -= imp * ny / ma;
        b.vx += imp * nx / mb;
        b.vy += imp * ny / mb;
        const impact = -vn;
        if (impact > 22) {
          const cx = wrap(a.x + nx * a.r, W), cy = wrap(a.y + ny * a.r, H);
          const oa = ORES[a.type].c, ob = ORES[b.type].c;
          const n = Math.min(7, Math.round(impact * 0.12));
          spawnBurst(cx, cy, n, 25, 130, 0.18, 0.42, 3, 7, [oa.light, oa.glow, ob.light, COL.white], 2.2, 0.8);
          a.flash = 0.12;
          b.flash = 0.12;
        }
      }
    }
  }

  // ---------- Réinitialisation ----------
  function resetWorld() {
    for (let i = 0; i < world.meteors.length; i++) renderer.deleteMesh(world.meteors[i].mesh);
    world.meteors.length = 0;
    world.chunks.length = 0;
    world.projectiles.length = 0;
    world.particles.length = 0;
    initDust();
    world.respawnTimers.length = 0;
    world.station.angle = 0;
    world.time = 0;
    world.shake = 0;
    world.shakeX = 0;
    world.shakeY = 0;
    world.fullAnnounced = false;
    world.brakeHint = false;
    world.shipBlink = 0;
    const s = world.ship;
    s.x = wrap(STATION_X + LAUNCH_OFFSET, W);
    s.y = STATION_Y;
    s.vx = 0; s.vy = 0; s.angle = 0;
    s.invuln = 0; s.fireCd = 0; s.thrusting = false; s.boosting = false; s.steer = 0;
    world.cam.x = STATION_X;
    world.cam.y = STATION_Y;
    for (let i = 0; i < TARGET_METEORS; i++) spawnMeteor(false);
  }

  // ---------- Entrées clavier ----------
  const keys = Object.create(null);
  function clearKeys() {
    for (const k in keys) keys[k] = false;
    resetTouch();
  }

  window.addEventListener('keydown', function (e) {
    const c = e.code;
    if (c === 'Escape' || c === 'KeyP') {
      if (world.mode === 'space' || world.mode === 'paused') {
        e.preventDefault();
        if (!e.repeat) togglePause();
      }
      return;
    }
    if (world.mode !== 'space') return;
    if (c === 'Space' || c === 'ArrowUp' || c === 'ArrowDown' || c === 'ArrowLeft' || c === 'ArrowRight') e.preventDefault();
    keys[c] = true;
    if (e.repeat) return;
    if (c === 'KeyE') tryDock();
    else if (c === 'KeyR') tryTow();
  });

  window.addEventListener('keyup', function (e) { keys[e.code] = false; });
  window.addEventListener('blur', clearKeys);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && world.mode === 'space') togglePause();
  });

  // ---------- Entrées manette (Gamepad API, mappage standard) ----------
  const PAD_DEAD = 0.22, PAD_NAV = 0.6;
  // Glyphes des boutons selon la famille de la manette (mappage standard W3C).
  const PAD_GLYPHS = {
    xbox: { south: 'A', east: 'B', west: 'X', north: 'Y' },
    ps: { south: '✕', east: '○', west: '□', north: '△' },
    nintendo: { south: 'B', east: 'A', west: 'Y', north: 'X' }
  };
  function padFamily(id) {
    const n = String(id || '');
    if (/dualsense|dualshock|playstation|sony|054c/i.test(n)) return 'ps';
    if (/nintendo|switch|joy-?con|pro controller|057e/i.test(n)) return 'nintendo';
    return 'xbox';
  }
  const pad = {
    connected: false, family: 'xbox', westGlyph: 'X', ax: 0, ay: 0, fire: false, boost: false,
    dock: false, tow: false, pause: false, confirm: false, back: false, navX: 0, navY: 0
  };
  const padPrev = { dock: false, tow: false, pause: false, confirm: false, back: false, navX: 0, navY: 0 };
  let padNavAt = 0;

  function pollGamepad() {
    let gp = null;
    const pads = navigator.getGamepads ? navigator.getGamepads() : null;
    if (pads) {
      for (let i = 0; i < pads.length; i++) {
        if (pads[i] && pads[i].connected) { gp = pads[i]; break; }
      }
    }
    pad.connected = !!gp;
    pad.family = gp ? padFamily(gp.id) : 'xbox';
    pad.westGlyph = gp ? PAD_GLYPHS[pad.family].west : 'X';
    setText(els.padDockKey, pad.westGlyph);
    setText(els.padDockKeyPause, pad.westGlyph);
    setText(els.padDockKeyTitle, pad.westGlyph);
    setText(els.markerDockPad, pad.westGlyph);
    pad.ax = 0; pad.ay = 0; pad.fire = false; pad.boost = false;
    pad.dock = false; pad.tow = false; pad.pause = false; pad.confirm = false; pad.back = false;
    pad.navX = 0; pad.navY = 0;
    if (!gp) return;
    const btn = function (i) { return !!(gp.buttons[i] && gp.buttons[i].pressed); };
    let ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    if (Math.hypot(ax, ay) < PAD_DEAD) { ax = 0; ay = 0; }
    if (btn(14)) ax = -1; else if (btn(15)) ax = 1;
    if (btn(12)) ay = -1; else if (btn(13)) ay = 1;
    pad.ax = clamp(ax, -1, 1);
    pad.ay = clamp(ay, -1, 1);
    pad.fire = btn(7) || btn(0);      // gâchette droite ou A
    pad.boost = btn(5) || btn(1);     // gâchette haute ou B
    pad.dock = btn(2);                // X
    pad.tow = btn(3);                 // Y
    pad.pause = btn(9);               // Start
    pad.confirm = btn(0);             // A
    pad.back = btn(1);                // B
    pad.navX = pad.ax > PAD_NAV ? 1 : pad.ax < -PAD_NAV ? -1 : 0;
    pad.navY = pad.ay > PAD_NAV ? 1 : pad.ay < -PAD_NAV ? -1 : 0;
  }

  // Fait défiler le conteneur pour rendre le bouton focalisé visible.
  function padFocusScroll(el) {
    if (!el) return;
    let p = el.parentElement;
    while (p && p !== document.body) {
      const oy = window.getComputedStyle(p).overflowY;
      if (/(auto|scroll)/.test(oy) && p.scrollHeight > p.clientHeight + 1) {
        const er = el.getBoundingClientRect(), pr = p.getBoundingClientRect();
        const margin = 12;
        if (er.top < pr.top + margin) p.scrollTop -= (pr.top + margin - er.top);
        else if (er.bottom > pr.bottom - margin) p.scrollTop += (er.bottom - pr.bottom + margin);
        return;
      }
      p = p.parentElement;
    }
  }

  // Déplace le focus vers le bouton visible le plus proche dans la direction demandée.
  function padFocusMove(dx, dy) {
    let root = null;
    if (world.mode === 'docked') root = els.stationOverlay;
    else if (world.mode === 'title') root = els.titleOverlay;
    else if (world.mode === 'paused') root = els.pauseOverlay;
    if (!root) return;
    const list = Array.prototype.slice.call(root.querySelectorAll('button')).filter(function (el) {
      return !el.disabled && el.offsetParent !== null;
    });
    if (!list.length) return;
    let cur = list.indexOf(document.activeElement);
    if (cur < 0) { list[0].focus({ preventScroll: true }); padFocusScroll(list[0]); return; }
    const cr = list[cur].getBoundingClientRect();
    const cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2;
    let best = -1, bestScore = Infinity;
    for (let i = 0; i < list.length; i++) {
      if (i === cur) continue;
      const r = list[i].getBoundingClientRect();
      const vx = r.left + r.width / 2 - cx, vy = r.top + r.height / 2 - cy;
      const along = vx * dx + vy * dy;
      if (along <= 8) continue;
      const score = along + Math.abs(vx * dy - vy * dx) * 2;
      if (score < bestScore) { bestScore = score; best = i; }
    }
    if (best < 0) best = (cur + (dx + dy > 0 ? 1 : -1) + list.length) % list.length;
    list[best].focus({ preventScroll: true });
    padFocusScroll(list[best]);
  }

  function startWithPrimary() {
    if (els.continueBtn.classList.contains('hidden')) els.newBtn.click();
    else els.continueBtn.click();
  }

  function updateGamepad() {
    pollGamepad();
    const pauseEdge = pad.pause && !padPrev.pause;
    const confirmEdge = pad.confirm && !padPrev.confirm;
    const backEdge = pad.back && !padPrev.back;

    if (world.mode === 'space') {
      if (pad.dock && !padPrev.dock) tryDock();
      if (pad.tow && !padPrev.tow) tryTow();
    }
    if (pauseEdge) {
      if (world.mode === 'space' || world.mode === 'paused') togglePause();
      else if (world.mode === 'title') startWithPrimary();
    }
    if (backEdge) {
      if (world.mode === 'paused') togglePause();
      else if (world.mode === 'docked') launch();
    }
    if (world.mode === 'title' || world.mode === 'paused' || world.mode === 'docked') {
      const now = performance.now();
      const chX = pad.navX && pad.navX !== padPrev.navX;
      const chY = pad.navY && pad.navY !== padPrev.navY;
      let dx = 0, dy = 0;
      if (chX || chY) {
        dx = chX ? pad.navX : 0;
        dy = chX ? 0 : (chY ? pad.navY : 0);
        padNavAt = now + 380;
      } else if (pad.navX || pad.navY) {
        // Maintien du stick : répétition lente pour parcourir les listes.
        if (padNavAt && now >= padNavAt) {
          dx = pad.navX; dy = pad.navX ? 0 : pad.navY;
          padNavAt = now + 150;
        }
      } else {
        padNavAt = 0;
      }
      if (dx || dy) padFocusMove(dx, dy);
      if (confirmEdge) {
        const ae = document.activeElement;
        if (ae && ae.tagName === 'BUTTON' && !ae.disabled && ae.offsetParent !== null) ae.click();
        else if (world.mode === 'title') startWithPrimary();
        else if (world.mode === 'paused') els.resumeBtn.click();
        else padFocusMove(1, 0);
      }
    }

    padPrev.dock = pad.dock; padPrev.tow = pad.tow; padPrev.pause = pad.pause;
    padPrev.confirm = pad.confirm; padPrev.back = pad.back; padPrev.navX = pad.navX; padPrev.navY = pad.navY;
  }

  // ---------- Entrées tactiles (mobile) ----------
  const isTouch = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints || 0) > 0;
  const touch = { x: 0, y: 0, fire: false, boost: false };
  let stickPointer = null;
  function resetTouch() {
    touch.x = 0; touch.y = 0; touch.fire = false; touch.boost = false;
    stickPointer = null;
    if (els.touchKnob) els.touchKnob.style.transform = '';
    if (els.touchStick) els.touchStick.classList.remove('active');
    if (els.touchFire) els.touchFire.classList.remove('down');
    if (els.touchBoost) els.touchBoost.classList.remove('down');
  }
  function setupTouch() {
    if (!isTouch) return;
    document.body.classList.add('touch');
    const stick = els.touchStick, knob = els.touchKnob;
    function stickMove(e) {
      const r = stick.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const max = Math.min(r.width, r.height) * 0.34;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > max) { dx *= max / d; dy *= max / d; }
      touch.x = clamp(dx / max, -1, 1);
      touch.y = clamp(dy / max, -1, 1);
      knob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
    }
    stick.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      stickPointer = e.pointerId;
      try { stick.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      stick.classList.add('active');
      stickMove(e);
    });
    stick.addEventListener('pointermove', function (e) {
      if (e.pointerId !== stickPointer) return;
      e.preventDefault();
      stickMove(e);
    });
    function stickEnd(e) {
      if (e.pointerId !== stickPointer) return;
      stickPointer = null;
      touch.x = 0; touch.y = 0;
      knob.style.transform = '';
      stick.classList.remove('active');
    }
    stick.addEventListener('pointerup', stickEnd);
    stick.addEventListener('pointercancel', stickEnd);
    stick.addEventListener('lostpointercapture', stickEnd);

    function hold(el, key) {
      if (!el) return;
      el.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        touch[key] = true;
        el.classList.add('down');
        try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      });
      const end = function () { touch[key] = false; el.classList.remove('down'); };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      el.addEventListener('lostpointercapture', end);
    }
    hold(els.touchFire, 'fire');
    hold(els.touchBoost, 'boost');
    if (els.touchDock) {
      els.touchDock.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        try { els.touchDock.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        tryDock();
      });
    }
    if (els.touchPause) {
      els.touchPause.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        if (world.mode === 'space' || world.mode === 'paused') togglePause();
      });
    }
  }

  // ---------- Notifications ----------
  let toastTimer = 0;
  function toast(text, duration) {
    els.toast.textContent = text;
    els.toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { els.toast.classList.remove('show'); }, duration || 2600);
  }

  function setText(el, txt) {
    if (el && el.textContent !== txt) el.textContent = txt;
  }

  // ---------- HUD ----------
  function updateHUD() {
    const s = getStats();
    const hull = Math.max(0, state.hull);
    const fuel = Math.max(0, state.fuel);
    const used = cargoUsed();
    const hp = clamp(hull / s.maxHull, 0, 1);
    const fp = clamp(fuel / s.maxFuel, 0, 1);
    const cp = clamp(used / s.cargoCap, 0, 1);

    els.hullBar.style.width = (hp * 100).toFixed(1) + '%';
    els.fuelBar.style.width = (fp * 100).toFixed(1) + '%';
    els.cargoBar.style.width = (cp * 100).toFixed(1) + '%';
    els.barHull.classList.toggle('low', hp < 0.3);
    els.barFuel.classList.toggle('low', fp < 0.25);
    els.barCargo.classList.toggle('full', used >= s.cargoCap - 0.001);

    setText(els.hullVal, Math.ceil(hull) + ' / ' + s.maxHull);
    setText(els.fuelVal, Math.ceil(fuel) + ' / ' + s.maxFuel);
    setText(els.cargoVal, used + ' / ' + s.cargoCap + ' u');
    setText(els.creditsVal, formatCr(state.credits) + ' cr');

    const parts = [];
    ORE_ORDER.forEach(function (k) {
      if (state.cargo[k] > 0) parts.push(ORES[k].name + ' ' + state.cargo[k]);
    });
    setText(els.cargoBreak, parts.length ? parts.join(' · ') : 'Soute vide');
    els.towAlert.classList.toggle('hidden', !(world.mode === 'space' && state.fuel <= 0.6));
  }

  // ---------- Carte radar (canvas 2D, toile de fond du HUD) ----------
  const radarCtx = els.radarCtx;
  const RW = els.radar.width, RH = els.radar.height;
  const radarBg = radarCtx.createLinearGradient(0, 0, RW, RH);
  radarBg.addColorStop(0, '#061426');
  radarBg.addColorStop(1, '#02070f');

  function drawRadar() {
    const ctx = radarCtx;
    ctx.clearRect(0, 0, RW, RH);
    ctx.fillStyle = radarBg;
    ctx.fillRect(0, 0, RW, RH);

    // Éclats de minerai en vol.
    ctx.fillStyle = 'rgba(255,205,130,0.65)';
    for (let i = 0; i < world.chunks.length; i++) {
      const c = world.chunks[i];
      ctx.beginPath();
      ctx.arc((c.x / W) * RW, (c.y / H) * RH, 1.25, 0, TAU);
      ctx.fill();
    }

    // Météores.
    for (let i = 0; i < world.meteors.length; i++) {
      const m = world.meteors[i];
      ctx.globalAlpha = m.hp < m.maxHp ? 1 : 0.72;
      ctx.fillStyle = ORES[m.type].radar;
      ctx.beginPath();
      ctx.arc((m.x / W) * RW, (m.y / H) * RH, 1.3 + m.r * 0.026, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Station Kepler-7 au centre du tore.
    const sx = (STATION_X / W) * RW, sy = (STATION_Y / H) * RH;
    const pulse = 0.5 + 0.5 * Math.sin(world.bgTime * 2.2);
    ctx.strokeStyle = 'rgba(255,180,84,' + (0.5 - pulse * 0.3).toFixed(3) + ')';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(sx, sy, 7 + pulse * 8, 0, TAU);
    ctx.stroke();
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffb454';
    ctx.shadowColor = '#ffb454';
    ctx.shadowBlur = 9;
    ctx.fillRect(-4.2, -4.2, 8.4, 8.4);
    ctx.fillStyle = '#241505';
    ctx.fillRect(-1.7, -1.7, 3.4, 3.4);
    ctx.restore();

    // Vaisseau du joueur.
    const ship = world.ship;
    ctx.save();
    ctx.translate((ship.x / W) * RW, (ship.y / H) * RH);
    ctx.rotate(ship.angle);
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-7, 6.5);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-7, -6.5);
    ctx.closePath();
    ctx.fillStyle = '#f2fbff';
    ctx.shadowColor = '#66e3ff';
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.restore();
  }

  // ---------- Marqueur de station à l’écran ----------
  function updateMarker() {
    const st = world.station, cam = world.cam, view = world.view, ship = world.ship;
    const dx = wrapDelta(st.x - cam.x, W);
    const dy = wrapDelta(st.y - cam.y, H);
    const vw = window.innerWidth, vh = window.innerHeight;
    let x = vw / 2 + (dx / view.halfW) * (vw / 2);
    let y = vh / 2 + (dy / view.halfH) * (vh / 2);
    const mx = Math.min(96, vw * 0.2);
    const mt = Math.min(120, vh * 0.22);
    const mb = Math.min(94, vh * 0.18);
    x = clamp(x, mx, Math.max(mx, vw - mx));
    y = clamp(y, mt, Math.max(mt, vh - mb));
    // Le marqueur ne doit jamais recouvrir les panneaux du HUD.
    const sp = els.statusPanel.getBoundingClientRect();
    if (sp.width > 0 && x < sp.right + 100) y = Math.max(y, sp.bottom + 42);
    const rp = els.radarPanel.getBoundingClientRect();
    if (rp.width > 0 && x > rp.left - 100) y = Math.max(y, rp.bottom + 42);
    y = Math.min(y, Math.max(mt, vh - mb));
    els.stationMarker.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) translate(-50%,-50%)';

    const d = torusDist(ship.x, ship.y, st.x, st.y);
    const speed = Math.hypot(ship.vx, ship.vy);
    const inRange = d <= DOCK_RADIUS;
    const slow = speed <= DOCK_SPEED;
    els.stationMarker.classList.toggle('in-range', inRange && slow);
    els.stationMarker.classList.toggle('too-fast', inRange && !slow);
    els.stationMarker.classList.toggle('dockable', inRange && slow);
    const dockable = inRange && slow;
    els.markerDockPad.classList.toggle('hidden', !(dockable && pad.connected));
    els.markerDockKey.classList.toggle('hidden', !dockable);
    let label;
    if (inRange) label = slow ? 'Accoster à Kepler-7' : 'Ralentissez pour accoster';
    else label = 'Kepler-7 · ' + Math.round(d) + ' m';
    setText(els.markerText, label);
  }

  // ---------- Tir minier ----------
  function fireProjectile() {
    const ship = world.ship;
    const s = getStats();
    const c = Math.cos(ship.angle), sn = Math.sin(ship.angle);
    world.projectiles.push({
      x: wrap(ship.x + c * SHIP_SCALE * 1.0, W),
      y: wrap(ship.y + sn * SHIP_SCALE * 1.0, H),
      vx: ship.vx + c * 1080, vy: ship.vy + sn * 1080,
      life: 0.84, dmg: s.damage
    });
    ship.fireCd = s.cooldown;
    addShake(0.5);
    sfx.laser();
  }

  // ---------- Mise à jour du vol ----------
  function updateCamera(dt) {
    const k = 1 - Math.exp(-dt * 6.5);
    world.cam.x = wrap(world.cam.x + wrapDelta(world.ship.x - world.cam.x, W) * k, W);
    world.cam.y = wrap(world.cam.y + wrapDelta(world.ship.y - world.cam.y, H) * k, H);
  }

  function updateSpace(dt) {
    world.time += dt;
    world.bgTime += dt;
    world.station.angle += dt * 0.05;
    const ship = world.ship;
    const st = world.station;
    const s = getStats();
    ship.invuln = Math.max(0, ship.invuln - dt);
    ship.fireCd = Math.max(0, ship.fireCd - dt);
    ship.thrusting = false;
    ship.boosting = false;

    // Rotation et poussée (clavier, manette et tactile).
    const touchX = Math.abs(touch.x) < 0.18 ? 0 : touch.x;
    const touchY = Math.abs(touch.y) < 0.22 ? 0 : touch.y;
    const turn = (keys.KeyA || keys.ArrowLeft ? -1 : 0) + (keys.KeyD || keys.ArrowRight ? 1 : 0) + pad.ax + touchX;
    if (turn) ship.angle += clamp(turn, -1, 1) * 3.05 * dt;
    const padUp = pad.ay < -PAD_DEAD || touchY < -0.35, padDown = pad.ay > PAD_DEAD || touchY > 0.35;
    const cos = Math.cos(ship.angle), sin = Math.sin(ship.angle);
    let fuelBurn = 0;
    if (state.fuel > 0) {
      const boostKey = keys.ShiftLeft || keys.ShiftRight || pad.boost || touch.boost;
      if (keys.KeyW || keys.ArrowUp || padUp) {
        const boosting = !!boostKey;
        ship.thrusting = true;
        ship.boosting = boosting;
        const mult = boosting ? 1.58 : 1;
        ship.vx += cos * s.thrust * mult * dt;
        ship.vy += sin * s.thrust * mult * dt;
        fuelBurn += s.fuelUse * (boosting ? 2.35 : 1) * dt;
      }
      if (keys.KeyS || keys.ArrowDown || padDown) {
        if (s.brakeForce > 0) {
          const sp = Math.hypot(ship.vx, ship.vy);
          if (sp > 12) {
            ship.vx -= (ship.vx / sp) * s.brakeForce * dt;
            ship.vy -= (ship.vy / sp) * s.brakeForce * dt;
          } else {
            ship.vx -= cos * s.thrust * 0.4 * dt;
            ship.vy -= sin * s.thrust * 0.4 * dt;
          }
          fuelBurn += s.fuelUse * 0.32 * dt;
        } else if (!world.brakeHint) {
          world.brakeHint = true;
          toast('Aucun système de freinage. Achetez-le à Kepler-7.', 3200);
        }
      }
    }

    // Frottement faible : le vaisseau dérive dans l’espace.
    const dragK = Math.exp(-0.17 * dt);
    ship.vx *= dragK;
    ship.vy *= dragK;

    // Vitesse maximale (la postcombustion relève le plafond).
    const maxSpeed = s.maxSpeed * (ship.boosting ? 1.3 : 1);
    const spNow = Math.hypot(ship.vx, ship.vy);
    if (spNow > maxSpeed) {
      const k = Math.max(maxSpeed, spNow - (spNow - maxSpeed) * (1 - Math.exp(-dt * 4.5)));
      ship.vx *= k / spNow;
      ship.vy *= k / spNow;
    }

    if (fuelBurn > 0) {
      state.fuel = Math.max(0, state.fuel - fuelBurn);
      if (state.fuel <= 0) {
        state.fuel = 0;
        ship.thrusting = false;
        ship.boosting = false;
      }
    }

    // Traînée du réacteur.
    if (ship.thrusting) {
      world.trailAcc = (world.trailAcc || 0) + dt;
      while (world.trailAcc > 0.02) {
        world.trailAcc -= 0.02;
        const side = Math.random() < 0.5 ? 1 : -1;
        const perpX = -sin, perpY = cos;
        const bx = ship.x - cos * SHIP_SCALE * 0.86 + perpX * side * SHIP_SCALE * 0.18;
        const by = ship.y - sin * SHIP_SCALE * 0.86 + perpY * side * SHIP_SCALE * 0.18;
        addParticle(bx, by, ship.vx - cos * rand(80, 170) + rand(-24, 24), ship.vy - sin * rand(80, 170) + rand(-24, 24), rand(0.2, 0.4), rand(5, 9), ship.boosting ? COL.thrustBoost : COL.thrustHot, 1.2, 0.7);
      }
    } else {
      world.trailAcc = 0;
    }

    ship.x = wrap(ship.x + ship.vx * dt, W);
    ship.y = wrap(ship.y + ship.vy * dt, H);

    if ((keys.Space || pad.fire || touch.fire) && ship.fireCd <= 0) fireProjectile();

    // Collision avec la coque de la station (rebond sans dégât).
    {
      let dx = wrapDelta(ship.x - st.x, W);
      let dy = wrapDelta(ship.y - st.y, H);
      let d = Math.hypot(dx, dy);
      const minD = STATION_R + SHIP_R * 0.8;
      if (d < minD) {
        if (d < 0.001) { dx = 1; dy = 0; d = 1; }
        const nx = dx / d, ny = dy / d;
        ship.x = wrap(st.x + nx * minD, W);
        ship.y = wrap(st.y + ny * minD, H);
        const vn = ship.vx * nx + ship.vy * ny;
        if (vn < 0) {
          ship.vx -= 1.4 * vn * nx;
          ship.vy -= 1.4 * vn * ny;
          ship.vx *= 0.86;
          ship.vy *= 0.86;
        }
      }
    }

    // Collision avec les météores : rebond et dégâts selon le choc.
    for (let i = world.meteors.length - 1; i >= 0; i--) {
      const m = world.meteors[i];
      const dx = wrapDelta(ship.x - m.x, W);
      const dy = wrapDelta(ship.y - m.y, H);
      const rr = m.r * 0.86 + SHIP_R;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 0.001;
      const nx = dx / d, ny = dy / d;
      ship.x = wrap(m.x + nx * rr, W);
      ship.y = wrap(m.y + ny * rr, H);
      const vn = (ship.vx - m.vx) * nx + (ship.vy - m.vy) * ny;
      const impact = Math.max(0, -vn);
      if (vn < 0) {
        ship.vx -= 1.35 * vn * nx;
        ship.vy -= 1.35 * vn * ny;
      }
      if (impact > 40 && ship.invuln <= 0) {
        const dmg = clamp((impact - 28) * 0.058, 2, 38);
        state.hull = Math.max(0, state.hull - dmg);
        ship.invuln = 0.95;
        addShake(5 + Math.min(8, dmg * 0.28));
        spawnBurst(ship.x - nx * SHIP_R, ship.y - ny * SHIP_R, 9, 50, 200, 0.22, 0.48, 4, 8, [COL.amber, COL.cyanBright, COL.white], 2, 0.85);
        sfx.hit();
        if (state.hull <= 0) {
          emergencyTow('wreck');
          return;
        }
      }
    }

    // Déplacement des météores et réapparition progressive.
    for (let i = 0; i < world.meteors.length; i++) {
      const m = world.meteors[i];
      m.x = wrap(m.x + m.vx * dt, W);
      m.y = wrap(m.y + m.vy * dt, H);
      m.angle += m.spin * dt;
      if (m.flash > 0) m.flash = Math.max(0, m.flash - dt);
    }
    collideMeteors();
    for (let i = world.respawnTimers.length - 1; i >= 0; i--) {
      world.respawnTimers[i] -= dt;
      if (world.respawnTimers[i] <= 0) {
        world.respawnTimers.splice(i, 1);
        spawnMeteor(true);
      }
    }
    while (world.meteors.length + world.respawnTimers.length < TARGET_METEORS) spawnMeteor(true);

    // Tirs miniers : avance et collision avec les météores.
    for (let i = world.projectiles.length - 1; i >= 0; i--) {
      const p = world.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) { world.projectiles.splice(i, 1); continue; }
      p.x = wrap(p.x + p.vx * dt, W);
      p.y = wrap(p.y + p.vy * dt, H);
      let hit = null;
      for (let j = world.meteors.length - 1; j >= 0; j--) {
        const m = world.meteors[j];
        const dx = wrapDelta(p.x - m.x, W);
        const dy = wrapDelta(p.y - m.y, H);
        const rr = m.r * 0.86 + 5;
        if (dx * dx + dy * dy < rr * rr) { hit = m; break; }
      }
      if (hit) {
        world.projectiles.splice(i, 1);
        damageMeteor(hit, p.dmg, p.x, p.y);
      }
    }

    // Éclats de minerai : attraction par le champ tracteur et chargement.
    const freeStart = s.cargoCap - cargoUsed();
    let free = freeStart;
    for (let i = world.chunks.length - 1; i >= 0; i--) {
      const c = world.chunks[i];
      c.age += dt;
      if (c.age >= c.life) { world.chunks.splice(i, 1); continue; }
      let dx = wrapDelta(ship.x - c.x, W);
      let dy = wrapDelta(ship.y - c.y, H);
      let d = Math.hypot(dx, dy) || 0.001;
      c.pulled = false;
      const trRadius = s.tractorRadius;
      if (free > 0 && trRadius > 0 && d < trRadius) {
        c.pulled = true;
        const pull = s.tractorPull * (1 - 0.45 * d / trRadius);
        c.vx += (dx / d) * pull * dt;
        c.vy += (dy / d) * pull * dt;
        const k = Math.exp(-2.8 * dt);
        c.vx *= k;
        c.vy *= k;
        const cs = Math.hypot(c.vx, c.vy);
        if (cs > 620) { c.vx *= 620 / cs; c.vy *= 620 / cs; }
      } else {
        const k = Math.exp(-0.5 * dt);
        c.vx *= k;
        c.vy *= k;
      }
      c.x = wrap(c.x + c.vx * dt, W);
      c.y = wrap(c.y + c.vy * dt, H);
      c.rot += c.spin * dt;
      dx = wrapDelta(ship.x - c.x, W);
      dy = wrapDelta(ship.y - c.y, H);
      d = Math.hypot(dx, dy) || 0.001;
      if (free > 0 && d < 28 + c.r * 0.25) {
        const take = Math.min(free, c.qty);
        state.cargo[c.type] += take;
        c.qty -= take;
        free -= take;
        const oc = ORES[c.type].c;
        spawnBurst(c.x, c.y, 5, 30, 120, 0.2, 0.4, 3, 6, [oc.light, oc.glow, COL.white], 2, 0.9);
        sfx.pickup(c.type);
        if (c.qty <= 0) world.chunks.splice(i, 1);
      }
    }
    if (cargoUsed() >= s.cargoCap - 0.001 && !world.fullAnnounced) {
      world.fullAnnounced = true;
      toast('Soute pleine. Retournez à Kepler-7 pour vendre votre minerai.', 3200);
    }

    // Particules.
    for (let i = world.particles.length - 1; i >= 0; i--) {
      const p = world.particles[i];
      p.life -= dt;
      if (p.life <= 0) { world.particles.splice(i, 1); continue; }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vy *= k;
      p.x = wrap(p.x + p.vx * dt, W);
      p.y = wrap(p.y + p.vy * dt, H);
    }

    // Poussière spatiale entraînée par les objets en mouvement.
    updateDust(dt);

    world.shake = Math.max(0, world.shake - dt * 24);
    updateCamera(dt);

    updateHUD();
    updateMarker();
    world.radarAcc = (world.radarAcc || 0) + dt;
    if (world.radarAcc >= 0.08) {
      world.radarAcc = 0;
      drawRadar();
    }
  }

  // ---------- Accostage, lancement, remorquage ----------
  function dockingInfo() {
    const ship = world.ship, st = world.station;
    const d = torusDist(ship.x, ship.y, st.x, st.y);
    const speed = Math.hypot(ship.vx, ship.vy);
    return { d: d, speed: speed, inRange: d <= DOCK_RADIUS, slow: speed <= DOCK_SPEED };
  }

  function tryDock() {
    if (world.mode !== 'space') return;
    const info = dockingInfo();
    if (!info.inRange) {
      toast('Rapprochez-vous de Kepler-7 pour accoster.');
      return;
    }
    if (!info.slow) {
      sfx.deny();
      if (getStats().brakeForce > 0) toast('Trop rapide : freinez avec S avant d’accoster.');
      else toast('Trop rapide : achetez le système de freinage à Kepler-7, ou laissez le vaisseau ralentir.');
      return;
    }
    dock(null, 'info');
  }

  function tryTow() {
    if (world.mode !== 'space') return;
    if (state.fuel > 0.6) {
      toast('Le remorquage d’urgence sert quand le carburant est épuisé.');
      return;
    }
    emergencyTow('fuel');
  }

  function emergencyTow(reason) {
    if (world.mode !== 'space') return;
    const ship = world.ship;
    const s = getStats();
    const loss = reason === 'wreck' ? 0.3 : 0.25;
    ORE_ORDER.forEach(function (k) {
      const q = state.cargo[k];
      if (q > 0) state.cargo[k] = Math.max(0, q - Math.ceil(q * loss));
    });
    let msg;
    if (reason === 'wreck') {
      spawnBurst(ship.x, ship.y, 42, 60, 380, 0.5, 1.4, 8, 18, [COL.amber, COL.danger, COL.cyanBright, COL.white], 1.4, 0.85);
      addShake(16);
      sfx.wreck();
      state.hull = Math.ceil(s.maxHull * 0.4);
      state.fuel = Math.max(state.fuel, 25);
      msg = 'Coque détruite. Kepler-7 vous a récupéré : 30 % de la cargaison est perdue. La coque est réparée à 40 %.';
    } else {
      sfx.tow();
      state.fuel = Math.max(state.fuel, 20);
      msg = 'Remorquage réussi : 25 % de la cargaison est perdue. Réserve de 20 u de carburant offerte.';
    }
    dock(msg, reason === 'wreck' ? 'error' : 'warn', true);
  }

  function dock(notice, kind, silent) {
    world.mode = 'docked';
    clearKeys();
    const ship = world.ship;
    ship.vx = 0; ship.vy = 0; ship.angle = 0;
    ship.x = wrap(STATION_X + LAUNCH_OFFSET, W);
    ship.y = STATION_Y;
    ship.thrusting = false;
    ship.boosting = false;
    ship.fireCd = 0;
    ship.invuln = 0;
    world.projectiles.length = 0;
    world.shake = 0;
    world.shakeX = 0;
    world.shakeY = 0;
    world.fullAnnounced = false;
    world.cam.x = STATION_X;
    world.cam.y = STATION_Y;
    world.camInit = false;
    stationNotice = notice || null;
    stationNoticeKind = kind || 'info';
    world.pausedFrom = null;
    els.titleOverlay.classList.add('hidden');
    els.pauseOverlay.classList.add('hidden');
    els.stationOverlay.classList.remove('hidden');
    els.hud.classList.add('hidden');
    els.hud.setAttribute('aria-hidden', 'true');
    renderStation(null);
    updateSoundLabels();
    els.launchBtn.focus({ preventScroll: true });
    saveGame();
    if (!silent) sfx.dock();
  }

  function launch() {
    if (world.mode !== 'docked') return;
    const ship = world.ship;
    world.mode = 'space';
    stationNotice = null;
    stationNoticeKind = 'info';
    world.station.angle = world.station.angle || 0;
    ship.x = wrap(STATION_X + LAUNCH_OFFSET, W);
    ship.y = STATION_Y;
    ship.vx = 0; ship.vy = 0; ship.angle = 0;
    ship.invuln = 2.2;
    ship.fireCd = 0;
    ship.thrusting = false;
    ship.boosting = false;
    world.cam.x = ship.x;
    world.cam.y = ship.y;
    world.camInit = true;
    world.shake = 0;
    world.fullAnnounced = false;
    world.trailAcc = 0;
    world.radarAcc = 1;
    world.time = 0;
    clearKeys();
    els.stationOverlay.classList.add('hidden');
    els.pauseOverlay.classList.add('hidden');
    els.hud.classList.remove('hidden');
    els.hud.setAttribute('aria-hidden', 'false');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    saveGame();
    updateHUD();
    updateMarker();
    drawRadar();
    lastTime = performance.now();
    sfx.launch();
    toast('Foreuse prête. Détruisez les météores avec ESPACE, puis revenez vendre.', 3400);
    if (getStats().tractorRadius <= 0) {
      window.setTimeout(function () {
        if (world.mode === 'space') toast('Champ tracteur absent : approchez-vous des éclats pour les charger.', 3800);
      }, 4200);
    }
  }

  function togglePause() {
    if (world.mode === 'space') {
      world.mode = 'paused';
      clearKeys();
      world.ship.thrusting = false;
      world.ship.boosting = false;
      els.pauseOverlay.classList.remove('hidden');
      els.resumeBtn.focus({ preventScroll: true });
      updateSoundLabels();
    } else if (world.mode === 'paused') {
      world.mode = 'space';
      els.pauseOverlay.classList.add('hidden');
      clearKeys();
      lastTime = performance.now();
      updateHUD();
    }
  }

  function startGame(withSave) {
    sfx.init();
    const save = withSave ? readSave() : null;
    if (save) applySave(save);
    else newState();
    state.started = true;
    resetWorld();
    els.titleOverlay.classList.add('hidden');
    const notice = save ? 'Vaisseau et cargaison restaurés. Vérifiez le carburant et la coque avant de repartir.' : null;
    dock(notice, 'info', false);
    els.launchBtn.focus({ preventScroll: true });
    updateSoundLabels();
  }

  // ---------- Interface de la station ----------
  let stationNotice = null;
  let stationNoticeKind = 'info';

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '"' ? '&quot;' : '&#39;';
    });
  }

  function updateSoundLabels() {
    const txt = 'Son · ' + (sfx.enabled ? 'oui' : 'non');
    setText(els.soundBtn, 'Son · ' + (sfx.enabled ? 'oui' : 'non'));
    els.soundBtn.classList.toggle('off', !sfx.enabled);
    els.soundBtn.setAttribute('aria-pressed', String(sfx.enabled));
    setText(els.pauseSoundBtn, txt);
  }

  function toggleSound() {
    sfx.init();
    sfx.setEnabled(!sfx.enabled);
    updateSoundLabels();
  }

  function fuelOfferView() {
    const s = getStats();
    const missing = Math.max(0, s.maxFuel - state.fuel);
    if (missing <= 0.05) return { full: true, units: 0, cost: 0, fullCost: 0, can10: false, canFull: false };
    const part = Math.min(10, missing);
    const cost10 = Math.ceil(part * A.FUEL_PRICE - 1e-9);
    const fullCost = Math.ceil(missing * A.FUEL_PRICE - 1e-9);
    return {
      full: false, units: Math.ceil(part - 1e-6), cost: cost10, fullCost: fullCost,
      can10: state.credits >= cost10, canFull: state.credits >= fullCost
    };
  }

  function upgradeDetail(key, lvl) {
    const up = UPGRADES[key];
    const maxed = lvl >= up.max;
    if (key === 'cargo') {
      const cap = BASE.cargo + BASE.cargoPerLevel * lvl;
      return maxed ? 'Soute au maximum : ' + cap + ' unités de minerai.' : 'Capacité de la soute : ' + cap + ' → ' + (cap + BASE.cargoPerLevel) + ' unités.';
    }
    if (key === 'drill') {
      return maxed ? 'Foreuse au maximum : dégâts ×' + Math.pow(BASE.damagePerLevel, up.max).toFixed(2).replace('.', ',') + '.' : 'Dégâts +35 % et cadence +7 % (niveau ' + (lvl + 1) + ').';
    }
    if (key === 'engine') {
      return maxed ? 'Réacteur au maximum : consommation minimale.' : 'Poussée +15 %, vitesse +8 %, consommation -10 % (niveau ' + (lvl + 1) + ').';
    }
    if (key === 'tractor') {
      if (lvl === 0) return 'Non installé. Attire les éclats de minerai proches dans la soute.';
      const cur = Math.round(BASE.tractorRadius * Math.pow(BASE.tractorRadiusPerLevel, lvl - 1));
      return maxed ? 'Champ tracteur au maximum : rayon ' + cur + ' u.' : 'Rayon d’attraction : ' + cur + ' → ' + Math.round(cur * BASE.tractorRadiusPerLevel) + ' u, aimantation renforcée.';
    }
    if (key === 'brake') {
      if (lvl === 0) return 'Non installé. Le vaisseau dérive sans pouvoir freiner.';
      return maxed ? 'Freinage au maximum : arrêt quasi instantané avec S.' : 'Puissance de freinage +20 % avec S et ↓ (niveau ' + (lvl + 1) + ').';
    }
    const cur = BASE.fuel + BASE.fuelPerTank * lvl;
    return maxed ? 'Réservoir au maximum : ' + cur + ' u de carburant.' : 'Carburant maximal : ' + cur + ' → ' + (cur + BASE.fuelPerTank) + ' u. +' + BASE.fuelPerTank + ' u offerts.';
  }

  function renderMarket() {
    let rows = '';
    ORE_ORDER.forEach(function (key) {
      const o = ORES[key];
      const qty = state.cargo[key];
      const gain = qty * o.price;
      const btn = qty > 0
        ? '<button type="button" class="btn sell-btn" data-action="sell" data-ore="' + key + '" data-focus="sell-' + key + '">Vendre<span class="gain">+' + formatCr(gain) + ' cr</span></button>'
        : '<button type="button" class="btn sell-btn" disabled>Aucun stock</button>';
      rows += '<div class="market-row" style="--ore-light:' + o.light + ';--ore-deep:' + o.deep + ';--ore-glow:' + o.glow + '">' +
        '<span class="ore-chip"><span class="ore-gem"></span></span>' +
        '<div class="ore-info"><strong>' + o.name + '</strong><span>' + qty + ' u en soute · ' + o.price + ' cr / u</span></div>' +
        btn + '</div>';
    });
    const totalValue = ORE_ORDER.reduce(function (sum, k) { return sum + state.cargo[k] * ORES[k].price; }, 0);
    const sellAllBtn = totalValue > 0
      ? '<button type="button" class="btn small" data-action="sellall" data-focus="sellall">Tout vendre</button>'
      : '<button type="button" class="btn small" disabled>Tout vendre</button>';
    return '<section class="panel market" aria-label="Marché aux minerais">' +
      '<div class="panel-title"><h2>Marché aux minerais</h2><span class="tag">Cours du jour</span></div>' +
      rows +
      '<div class="market-total"><div><span class="total-label">Valeur de la soute</span><strong>' + formatCr(totalValue) + ' cr</strong></div>' + sellAllBtn + '</div>' +
      '</section>';
  }

  function renderUpgrades() {
    const rows = UPGRADE_ORDER.map(function (key) {
      const up = UPGRADES[key];
      const lvl = state.upgrades[key];
      const maxed = lvl >= up.max;
      const cost = maxed ? 0 : up.costs[lvl];
      const can = !maxed && state.credits >= cost;
      let pips = '';
      for (let i = 0; i < up.max; i++) pips += '<i class="pip' + (i < lvl ? ' on' : '') + '"></i>';
      const btn = maxed
        ? '<button type="button" class="btn upgrade-btn" disabled>Niveau max</button>'
        : '<button type="button" class="btn upgrade-btn" data-action="upgrade" data-upgrade="' + key + '" data-focus="upgrade-' + key + '"' + (can ? '' : ' disabled') + '>Améliorer · ' + formatCr(cost) + ' cr</button>';
      return '<div class="upgrade-row"><div class="upgrade-name"><strong>' + up.name + '</strong><span class="pips' + (maxed ? ' max' : '') + '">' + pips + '</span></div>' +
        btn + '<div class="upgrade-desc">' + upgradeDetail(key, lvl) + '</div></div>';
    }).join('');
    return '<section class="panel upgrades" aria-label="Améliorations du vaisseau">' +
      '<div class="panel-title"><h2>Atelier du vaisseau</h2><span class="tag">6 modules</span></div>' + rows + '</section>';
  }

  function renderServices() {
    const s = getStats();
    const fuel = fuelOfferView();
    const fuelPct = clamp(state.fuel / s.maxFuel, 0, 1) * 100;
    let fuelBtns;
    if (fuel.full) {
      fuelBtns = '<button type="button" class="btn small" disabled>Réservoir plein</button>';
    } else {
      fuelBtns = '<button type="button" class="btn small" data-action="fuel10" data-focus="fuel10"' + (fuel.can10 ? '' : ' disabled') + '>+' + fuel.units + ' u · ' + formatCr(fuel.cost) + ' cr</button>' +
        '<button type="button" class="btn small" data-action="fuelfull" data-focus="fuelfull"' + (fuel.canFull ? '' : ' disabled') + '>Plein · ' + formatCr(fuel.fullCost) + ' cr</button>';
    }
    const missing = Math.max(0, s.maxHull - state.hull);
    const repairCost = missing > 0.05 ? Math.ceil(missing * A.REPAIR_PRICE - 1e-9) : 0;
    const canRepair = repairCost > 0 && state.credits >= repairCost;
    const repairBtn = repairCost > 0
      ? '<button type="button" class="btn small" data-action="repair" data-focus="repair"' + (canRepair ? '' : ' disabled') + '>Réparer · ' + formatCr(repairCost) + ' cr</button>'
      : '<button type="button" class="btn small" disabled>Coque intacte</button>';
    const hullPct = clamp(state.hull / s.maxHull, 0, 1) * 100;
    return '<section class="panel services" aria-label="Carburant et réparation">' +
      '<div class="service"><div class="service-head"><h3>Carburant</h3><span class="val">' + Math.ceil(Math.max(0, state.fuel)) + ' / ' + s.maxFuel + ' u</span></div>' +
      '<div class="bar fuel' + (state.fuel / s.maxFuel < 0.25 ? ' low' : '') + '"><i style="width:' + fuelPct.toFixed(1) + '%"></i></div>' +
      '<div class="service-actions">' + fuelBtns + '</div>' +
      '<p class="service-note">' + A.FUEL_PRICE.toFixed(1).replace('.', ',') + ' cr par unité · la postcombustion consomme plus vite.</p></div>' +
      '<div class="service"><div class="service-head"><h3>Coque</h3><span class="val">' + Math.ceil(state.hull) + ' / ' + s.maxHull + '</span></div>' +
      '<div class="bar hull' + (state.hull / s.maxHull < 0.3 ? ' low' : '') + '"><i style="width:' + hullPct.toFixed(1) + '%"></i></div>' +
      '<div class="service-actions">' + repairBtn + '</div>' +
      '<p class="service-note">Réparation : ' + A.REPAIR_PRICE.toFixed(1).replace('.', ',') + ' cr par point de coque. Les chocs violents abîment la coque.</p></div>' +
      '</section>';
  }

  function renderStation(focusKey) {
    const credits = formatCr(state.credits) + ' cr';
    setText(els.stationCredits, credits);
    els.stationBody.innerHTML = renderMarket() + renderUpgrades() + renderServices();
    if (stationNotice) {
      els.stationNotice.innerHTML = '<span class="notice-mark">' + (stationNoticeKind === 'error' ? '!' : 'i') + '</span><p>' + escapeHtml(stationNotice) + '</p>';
      els.stationNotice.classList.remove('hidden');
      els.stationNotice.classList.toggle('error', stationNoticeKind === 'error');
    } else {
      els.stationNotice.classList.add('hidden');
      els.stationNotice.innerHTML = '';
    }
    if (focusKey) {
      const target = els.stationBody.querySelector('[data-focus="' + focusKey + '"]');
      if (target && !target.disabled) {
        target.focus({ preventScroll: true });
        padFocusScroll(target);
      } else {
        // Le bouton d’origine a disparu ou est désactivé : on reste dans les
        // transactions, sans jamais déplacer le focus sur le décollage.
        const alt = els.stationBody.querySelector('button:not([disabled])');
        if (alt) { alt.focus({ preventScroll: true }); padFocusScroll(alt); }
        else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      }
    }
    updateSoundLabels();
  }

  // ---------- Transactions et actions de la station ----------
  function failAction(msg) {
    sfx.deny();
    stationNotice = msg;
    stationNoticeKind = 'error';
    return false;
  }

  function sellOre(key) {
    const qty = state.cargo[key];
    if (qty <= 0) return failAction('Vous n’avez pas de ' + ORES[key].name.toLowerCase() + ' à vendre.');
    state.credits += qty * ORES[key].price;
    state.cargo[key] = 0;
    sfx.sell();
    return true;
  }

  function sellAll() {
    let gain = 0;
    let units = 0;
    ORE_ORDER.forEach(function (k) {
      gain += state.cargo[k] * ORES[k].price;
      units += state.cargo[k];
      state.cargo[k] = 0;
    });
    if (units <= 0) return failAction('La soute est vide : il n’y a rien à vendre.');
    state.credits += gain;
    sfx.sell();
    return true;
  }

  function buyFuel(limit) {
    const s = getStats();
    const missing = Math.max(0, s.maxFuel - state.fuel);
    if (missing <= 0.05) return failAction('Le réservoir est déjà plein.');
    const units = Math.min(limit, missing);
    const cost = Math.ceil(units * A.FUEL_PRICE - 1e-9);
    if (state.credits < cost) return failAction('Crédits insuffisants pour acheter ce carburant.');
    state.credits -= cost;
    state.fuel = units >= missing - 1e-6 ? s.maxFuel : Math.min(s.maxFuel, state.fuel + units);
    sfx.buy();
    return true;
  }

  function repairHull() {
    const s = getStats();
    const missing = Math.max(0, s.maxHull - state.hull);
    if (missing <= 0.05) return failAction('La coque est déjà intacte.');
    const cost = Math.ceil(missing * A.REPAIR_PRICE - 1e-9);
    if (state.credits < cost) return failAction('Crédits insuffisants pour réparer la coque.');
    state.credits -= cost;
    state.hull = s.maxHull;
    sfx.buy();
    return true;
  }

  function buyUpgrade(key) {
    const up = UPGRADES[key];
    const lvl = state.upgrades[key];
    if (lvl >= up.max) return failAction('Ce module est déjà au niveau maximal.');
    const cost = up.costs[lvl];
    if (state.credits < cost) return failAction('Crédits insuffisants pour ce module.');
    state.credits -= cost;
    state.upgrades[key] = lvl + 1;
    if (key === 'tank') state.fuel = Math.min(getStats().maxFuel, state.fuel + BASE.fuelPerTank);
    sfx.buy();
    return true;
  }

  els.stationBody.addEventListener('click', function (e) {
    const btn = e.target.closest('[data-action]');
    if (!btn || btn.disabled) return;
    sfx.init();
    const action = btn.dataset.action;
    let ok = false;
    if (action === 'sell') ok = sellOre(btn.dataset.ore);
    else if (action === 'sellall') ok = sellAll();
    else if (action === 'fuel10') ok = buyFuel(10);
    else if (action === 'fuelfull') ok = buyFuel(Infinity);
    else if (action === 'repair') ok = repairHull();
    else if (action === 'upgrade') ok = buyUpgrade(btn.dataset.upgrade);
    if (ok) {
      stationNotice = null;
      stationNoticeKind = 'info';
      saveGame();
    }
    renderStation(btn.dataset.focus);
  });

  els.launchBtn.addEventListener('click', function () {
    sfx.init();
    launch();
  });
  els.newBtn.addEventListener('click', function () { startGame(false); });
  els.continueBtn.addEventListener('click', function () { startGame(true); });
  els.resumeBtn.addEventListener('click', function () { togglePause(); });
  els.pauseSoundBtn.addEventListener('click', toggleSound);
  els.soundBtn.addEventListener('click', toggleSound);
  els.towAlert.addEventListener('click', function () { sfx.init(); tryTow(); });
  window.addEventListener('resize', resize);

  // ---------- Rendu WebGL ----------
  const STC = {
    armLight: hex('#7c9fc7'), armDeep: hex('#233b5c'),
    moduleLight: hex('#d5e6f8'), moduleDeep: hex('#5878a0'),
    discLight: hex('#5b83ad'), discDeep: hex('#13243e'),
    panelLight: hex('#3c5e86'), panelDeep: hex('#0f2038'),
    hubLight: hex('#e0efff'), hubDeep: hex('#5a7ba2'),
    ringDark: hex('#0d2036'), ringCyan: hex('#8fe9ff', 0.72),
    teal: hex('#7fe9ff'), warm: hex('#ffd28a')
  };
  const rs = { camX: 0, camY: 0, halfW: 900, halfH: 520, ox: 0, oy: 0 };

  function dxAt(x) { return wrapDelta(x - rs.camX, W) - rs.ox; }
  function dyAt(y) { return wrapDelta(y - rs.camY, H) - rs.oy; }

  function drawStation(r) {
    const st = world.station;
    const dx = dxAt(st.x), dy = dyAt(st.y);
    if (Math.abs(dx) > rs.halfW + 470 || Math.abs(dy) > rs.halfH + 470) return;
    const a = st.angle;
    const pulse = 0.5 + 0.5 * Math.sin(world.bgTime * 1.5);

    r.setAdditive(true);
    r.draw(M.circle, dx, dy, 450, 450, 0, 3, COL.cyan, null, 0, 0, 0.2 + 0.03 * pulse);
    r.draw(M.circle, dx, dy, 230, 230, 0, 3, COL.amberGlow, null, 0, 0, 0.09);
    r.setAdditive(false);

    // Anneau orbital.
    r.draw(M.circle, dx, dy, 152, 152, 0, 2, STC.ringDark, null, 0.045, 1, 0.95);
    r.draw(M.circle, dx, dy, 150, 150, 0, 2, STC.ringCyan, null, 0.02, 1, 0.85);

    // Bras et modules en rotation lente.
    for (let i = 0; i < 6; i++) {
      const ang = a + (i * TAU) / 6;
      const c = Math.cos(ang), s = Math.sin(ang);
      r.draw(M.square, dx + c * 84, dy + s * 84, 56, 3.4, ang, 4, STC.armLight, STC.armDeep);
      r.draw(M.square, dx + c * 128, dy + s * 128, 11, 9, ang, 4, STC.moduleLight, STC.moduleDeep);
    }

    // Coque principale et anneau.
    r.draw(M.circle, dx, dy, 82, 82, 0, 1, STC.discLight, STC.discDeep);
    r.draw(M.circle, dx, dy, 86, 86, 0, 2, COL.cyanMid, null, 0.03, 1, 0.55);
    r.draw(M.square, dx, dy, 50, 50, -a * 0.6 + 0.35, 4, STC.panelLight, STC.panelDeep);
    r.draw(M.square, dx, dy, 35, 35, -a * 0.6 + 0.35 + Math.PI / 4, 4, STC.discLight, STC.discDeep);

    // Moyeu et cœur lumineux.
    r.draw(M.circle, dx, dy, 29, 29, 0, 1, STC.hubLight, STC.hubDeep);
    r.draw(M.circle, dx, dy, 17, 17, 0, 1, STC.discDeep, STC.discLight);
    r.setAdditive(true);
    r.draw(M.circle, dx, dy, 27, 27, 0, 3, COL.amberGlow, null, 0, 0, 0.5 + 0.18 * pulse);
    r.draw(M.circle, dx + Math.cos(a) * 84, dy + Math.sin(a) * 84, 26, 26, 0, 3, COL.amberGlow, null, 0, 0, 0.22);
    r.setAdditive(false);
    r.draw(M.circle, dx, dy, 8 + 2 * pulse, 8 + 2 * pulse, 0, 1, STC.hubLight, COL.amber);

    // Balises des modules et fenêtres.
    for (let i = 0; i < 6; i++) {
      const ang = a + (i * TAU) / 6;
      const c = Math.cos(ang), s = Math.sin(ang);
      const lit = i % 2 === 0 ? COL.amber : STC.teal;
      const tw = 0.65 + 0.35 * Math.sin(world.bgTime * 2.2 + i * 1.7);
      r.setAdditive(true);
      r.draw(M.circle, dx + c * 128, dy + s * 128, 17, 17, 0, 3, lit, null, 0, 0, 0.55 * tw);
      r.setAdditive(false);
      r.draw(M.circleLow, dx + c * 128, dy + s * 128, 3.4, 3.4, 0, 1, STC.hubLight, lit, 0, 0, 0.95);
    }
  }

  function drawMeteors(r) {
    for (let i = 0; i < world.meteors.length; i++) {
      const m = world.meteors[i];
      const dx = dxAt(m.x), dy = dyAt(m.y);
      const pad = m.r * 1.7 + 34;
      if (Math.abs(dx) > rs.halfW + pad || Math.abs(dy) > rs.halfH + pad) continue;
      const oc = ORES[m.type].c;

      r.setAdditive(true);
      r.draw(M.circle, dx, dy, m.r * 2.1, m.r * 2.1, 0, 3, oc.glow, null, 0, 0, m.flash > 0 ? 0.3 : 0.11);
      r.setAdditive(false);

      if (m.flash > 0) r.draw(m.mesh, dx, dy, m.r, m.r, m.angle, 4, oc.hot, oc.hotEdge);
      else r.draw(m.mesh, dx, dy, m.r, m.r, m.angle, 4, oc.light, oc.deep);

      const c = Math.cos(m.angle), s = Math.sin(m.angle);
      for (let j = 0; j < m.craters.length; j++) {
        const cr = m.craters[j];
        const lx = cr.x * m.r, ly = cr.y * m.r;
        const wx = dx + lx * c - ly * s, wy = dy + lx * s + ly * c;
        r.draw(M.circleLow, wx, wy, cr.s * m.r, cr.s * m.r, m.angle, 1, oc.crater, oc.craterEdge, 0, 0, 0.92);
      }

      if (m.hp < m.maxHp) {
        const ratio = clamp(m.hp / m.maxHp, 0, 1);
        r.setAdditive(true);
        r.draw(M.circle, dx, dy, m.r * 1.56, m.r * 1.56, 0, 2, oc.glowHealth, null, 0.055, ratio, 0.9);
        r.setAdditive(false);
      }
    }
  }

  function drawChunks(r) {
    for (let i = 0; i < world.chunks.length; i++) {
      const c = world.chunks[i];
      const dx = dxAt(c.x), dy = dyAt(c.y);
      if (Math.abs(dx) > rs.halfW + 80 || Math.abs(dy) > rs.halfH + 80) continue;
      if (c.age > c.life - 8 && Math.sin(c.age * 22) < -0.15) continue;
      const oc = ORES[c.type].c;
      const pulse = 0.82 + 0.18 * Math.sin(world.time * 5 + c.rot);
      r.setAdditive(true);
      r.draw(M.circleLow, dx, dy, c.r * 3.8 * pulse, c.r * 3.8 * pulse, 0, 3, oc.glow, null, 0, 0, c.pulled ? 0.64 : 0.42);
      r.setAdditive(false);
      r.draw(M.diamond, dx, dy, c.r * 1.25, c.r * 1.35, c.rot, 4, oc.light, oc.deep);
      r.draw(M.circleLow, dx, dy, c.r * 0.34, c.r * 0.34, 0, 1, COL.white, oc.light, 0, 0, 0.96);
    }
  }

  function drawProjectiles(r) {
    r.setAdditive(true);
    for (let i = 0; i < world.projectiles.length; i++) {
      const p = world.projectiles[i];
      const dx = dxAt(p.x), dy = dyAt(p.y);
      const ang = Math.atan2(p.vy, p.vx);
      r.draw(M.circleLow, dx, dy, 30, 6.2, ang, 3, COL.boltGlow, null, 0, 0, 0.82);
      r.draw(M.circleLow, dx, dy, 11, 3.4, ang, 3, COL.boltCore, null, 0, 0, 0.96);
    }
    r.setAdditive(false);
  }

  function drawShip(r) {
    const ship = world.ship;
    const S = SHIP_SCALE;
    const dx = dxAt(ship.x), dy = dyAt(ship.y);
    const a = ship.angle, c = Math.cos(a), s = Math.sin(a);
    let alpha = 1;
    if (ship.invuln > 0) alpha = Math.floor(world.time * 18) % 2 === 0 ? 0.5 : 1;

    // Traînée des réacteurs.
    r.setAdditive(true);
    const flick = 0.8 + 0.3 * Math.sin(world.time * 55 + ship.x * 0.05);
    for (let side = -1; side <= 1; side += 2) {
      const lx = -0.89 * S, ly = side * 0.19 * S;
      const wx = dx + lx * c - ly * s, wy = dy + lx * s + ly * c;
      if (ship.thrusting) {
        const col = ship.boosting ? COL.thrustBoost : COL.thrustHot;
        const len = (ship.boosting ? 1.75 : 1.2) * S * flick;
        r.draw(M.circle, wx, wy, len, 0.22 * S, a, 3, col, null, 0, 0, 0.9);
        r.draw(M.circle, wx, wy, len * 0.45, 0.1 * S, a, 3, COL.white, null, 0, 0, 0.62);
      } else {
        r.draw(M.circle, wx, wy, 0.3 * S, 0.11 * S, a, 3, COL.cyan, null, 0, 0, 0.32);
      }
    }
    r.setAdditive(false);

    // Bouclier de récupération après un choc ou un lancement.
    if (ship.invuln > 0) {
      r.setAdditive(true);
      r.draw(M.circle, dx, dy, S * 1.5, S * 1.5, 0, 2, COL.cyan, null, 0.045, 1, 0.38 * Math.min(1, ship.invuln));
      r.setAdditive(false);
    }

    // Coque, ailes, cockpit.
    for (let i = 0; i < SHIP_PARTS.length; i++) {
      const part = SHIP_PARTS[i];
      if (part.circle) {
        const lx = part.lx * S, ly = part.ly * S;
        r.draw(part.mesh, dx + lx * c - ly * s, dy + lx * s + ly * c, S * 0.18, S * 0.18, a, 1, part.color, part.color2, 0, 0, alpha);
      } else {
        r.draw(part.mesh, dx, dy, S, S, a, 4, part.color, part.color2, 0, 0, alpha);
      }
    }

    // Feux de navigation aux extrémités des ailes.
    r.setAdditive(true);
    for (let side = -1; side <= 1; side += 2) {
      const lx = -0.67 * S, ly = side * 0.75 * S;
      const wx = dx + lx * c - ly * s, wy = dy + lx * s + ly * c;
      r.draw(M.circleLow, wx, wy, S * 0.34, S * 0.34, 0, 3, side > 0 ? COL.amber : COL.amberGlow, null, 0, 0, 0.55 * alpha);
    }
    r.setAdditive(false);
  }

  function drawTractorRing(r) {
    const ship = world.ship;
    const dx = dxAt(ship.x), dy = dyAt(ship.y);
    const s = getStats();
    if (s.tractorRadius <= 0) return;
    const full = cargoUsed() >= s.cargoCap - 0.001;
    const scale = s.tractorRadius / 0.84;
    const pulse = 0.5 + 0.5 * Math.sin(world.time * 3);
    r.setAdditive(true);
    r.draw(M.circle, dx, dy, scale, scale, 0, 2, full ? COL.amber : COL.cyan, null, 0.008, 1, full ? 0.22 : 0.12 + 0.035 * pulse);
    r.setAdditive(false);
  }

  function drawDust(r) {
    r.setAdditive(true);
    for (let i = 0; i < world.dust.length; i++) {
      const d = world.dust[i];
      const dx = dxAt(d.x), dy = dyAt(d.y);
      if (Math.abs(dx) > rs.halfW + 20 || Math.abs(dy) > rs.halfH + 20) continue;
      const tw = 0.7 + 0.3 * Math.sin(world.bgTime * d.sp + d.tw);
      r.draw(M.circleLow, dx, dy, d.size, d.size, 0, 3, d.warm ? COL.dustWarm : COL.dustCool, null, 0, 0, d.alpha * tw);
    }
    r.setAdditive(false);
  }

  function drawParticles(r) {
    r.setAdditive(true);
    for (let i = 0; i < world.particles.length; i++) {
      const p = world.particles[i];
      const dx = dxAt(p.x), dy = dyAt(p.y);
      if (Math.abs(dx) > rs.halfW + 80 || Math.abs(dy) > rs.halfH + 80) continue;
      const t = clamp(p.life / p.max, 0, 1);
      const size = p.size * (0.45 + 0.55 * t);
      r.draw(M.circleLow, dx, dy, size, size, 0, 3, p.color, null, 0, 0, p.alpha * t);
    }
    r.setAdditive(false);
  }

  function render() {
    const view = world.view, cam = world.cam, r = renderer;
    let ox = 0, oy = 0;
    if (world.shake > 0.02) {
      ox = (Math.random() * 2 - 1) * world.shake;
      oy = (Math.random() * 2 - 1) * world.shake;
    }
    world.shakeX = ox; world.shakeY = oy;
    rs.camX = cam.x; rs.camY = cam.y; rs.halfW = view.halfW; rs.halfH = view.halfH; rs.ox = ox; rs.oy = oy;
    r.beginFrame(world.bgTime, cam.x + ox, cam.y + oy, view.halfW, view.halfH, W, H);
    drawStation(r);
    drawChunks(r);
    drawMeteors(r);
    drawDust(r);
    if (world.mode === 'space' || world.mode === 'paused') {
      drawTractorRing(r);
      drawProjectiles(r);
      drawShip(r);
    }
    drawParticles(r);
  }

  // ---------- Ambiance (titre, station, pause) ----------
  function driftMeteors(dt) {
    for (let i = 0; i < world.meteors.length; i++) {
      const m = world.meteors[i];
      m.x = wrap(m.x + m.vx * dt, W);
      m.y = wrap(m.y + m.vy * dt, H);
      m.angle += m.spin * dt;
      if (m.flash > 0) m.flash = Math.max(0, m.flash - dt);
    }
    collideMeteors();
  }

  function fadeParticles(dt) {
    for (let i = world.particles.length - 1; i >= 0; i--) {
      const p = world.particles[i];
      p.life -= dt;
      if (p.life <= 0) { world.particles.splice(i, 1); continue; }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vy *= k;
      p.x = wrap(p.x + p.vx * dt, W);
      p.y = wrap(p.y + p.vy * dt, H);
    }
  }

  function update(dt) {
    updateGamepad();
    if (world.mode === 'space') {
      updateSpace(dt);
      return;
    }
    world.bgTime += dt;
    if (world.mode === 'paused') return;
    world.station.angle += dt * 0.06;
    driftMeteors(dt);
    fadeParticles(dt);
    updateDust(dt);
    if (world.mode === 'title') {
      world.cam.x = wrap(STATION_X + Math.cos(world.bgTime * 0.05) * 170, W);
      world.cam.y = wrap(STATION_Y + Math.sin(world.bgTime * 0.07) * 110, H);
      world.shake = 0;
    } else if (world.mode === 'docked') {
      world.cam.x = STATION_X;
      world.cam.y = STATION_Y;
      world.shake = 0;
    }
  }

  // ---------- Dimensions et boucle principale ----------
  function resize() {
    const w = Math.max(320, window.innerWidth || 320);
    const h = Math.max(240, window.innerHeight || 240);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    // Limite le nombre de pixels WebGL pour garder un rendu fluide sur les grands écrans.
    // L’interface HTML reste nette : seule la scène est rendue à une résolution interne plus basse.
    const maxPixels = 3400000;
    while (w * h * dpr * dpr > maxPixels && dpr > 0.6) dpr *= 0.94;
    const cw = Math.max(1, Math.round(w * dpr));
    const ch = Math.max(1, Math.round(h * dpr));
    if (els.gl.width !== cw || els.gl.height !== ch) {
      els.gl.width = cw;
      els.gl.height = ch;
    }
    const aspect = w / h;
    let halfW, halfH;
    if (aspect >= 1.25) {
      halfH = 520;
      halfW = Math.min(520 * aspect, 2050);
      halfH = halfW / aspect;
    } else {
      halfW = 650;
      halfH = Math.min(halfW / aspect, 1300);
      halfW = halfH * aspect;
    }
    world.view.aspect = aspect;
    world.view.halfW = halfW;
    world.view.halfH = halfH;
  }

  let lastTime = performance.now();

  function frame(now) {
    window.requestAnimationFrame(frame);
    let dt = (now - lastTime) / 1000;
    lastTime = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.05) dt = 0.05;
    if (dt > 0) update(dt);
    render();
  }

  function init() {
    resize();
    newState();
    resetWorld();
    world.mode = 'title';
    if (readSave()) {
      els.continueBtn.classList.remove('hidden');
      els.newBtn.classList.remove('primary');
      els.newBtn.classList.add('ghost');
      els.newBtn.textContent = 'Nouvelle partie';
    } else {
      els.continueBtn.classList.add('hidden');
      els.newBtn.classList.add('primary');
      els.newBtn.textContent = 'Lancer la mission';
    }
    updateSoundLabels();
    setupTouch();
    (els.continueBtn.classList.contains('hidden') ? els.newBtn : els.continueBtn).focus({ preventScroll: true });

    A.game = {
      state: state, world: world, pad: pad, getStats: getStats, torusDist: torusDist,
      startGame: startGame, launch: launch, dock: dock, resetWorld: resetWorld,
      damageMeteor: damageMeteor, destroyMeteor: destroyMeteor, emergencyTow: emergencyTow,
      tryDock: tryDock, fireProjectile: fireProjectile, saveGame: saveGame, readSave: readSave,
      renderNow: render,
      step: function (dt, n) {
        const stepDt = dt || 1 / 60;
        const count = Math.max(1, n || 1);
        for (let i = 0; i < count; i++) update(stepDt);
        render();
      }
    };

    lastTime = performance.now();
    window.requestAnimationFrame(frame);
  }

  init();
})();
