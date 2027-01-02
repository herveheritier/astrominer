/* Astro-Mineur — configuration partagée (aucune dépendance externe) */
(function () {
  'use strict';

  const A = (window.Astro = window.Astro || {});

  // Le secteur est un tore : largeur et hauteur sont divisibles par la grille de 200 u.
  A.W = 4400;
  A.H = 3200;
  A.TAU = Math.PI * 2;

  A.BASE = {
    cargo: 25,
    cargoPerLevel: 15,
    fuel: 70,
    fuelPerTank: 30,
    hull: 100,
    damage: 12,
    damagePerLevel: 1.35,
    cooldown: 0.22,
    cooldownPerLevel: 0.93,
    thrust: 500,
    thrustPerLevel: 1.15,
    speed: 330,
    speedPerLevel: 1.08,
    fuelUse: 1.25,
    fuelUsePerLevel: 0.9,
    // Champ tracteur : absent au niveau 0, rayon et force croissants ensuite.
    tractorRadius: 170,
    tractorRadiusPerLevel: 1.3,
    tractorPull: 1300,
    tractorPullPerLevel: 1.2,
    // Système de freinage : absent au niveau 0, puissance croissante ensuite.
    brake: 340,
    brakePerLevel: 1.2
  };

  A.hex = function (h, a) {
    const n = parseInt(h.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, a === undefined ? 1 : a];
  };

  A.wrap = function (v, max) {
    v %= max;
    return v < 0 ? v + max : v;
  };

  A.wrapDelta = function (d, max) {
    d %= max;
    if (d > max / 2) d -= max;
    else if (d < -max / 2) d += max;
    return d;
  };

  A.clamp = function (v, a, b) {
    return Math.max(a, Math.min(b, v));
  };

  A.rand = function (a, b) {
    return a + Math.random() * (b - a);
  };

  A.randInt = function (a, b) {
    return Math.floor(a + Math.random() * (b - a + 1));
  };

  A.formatCr = function (n) {
    return Math.round(n).toLocaleString('fr-FR');
  };

  // Minerais : prix de vente à l'unité, apparence et caractéristiques des météores.
  A.ORES = {
    fer: {
      name: 'Fer', price: 12,
      light: '#b9c9dd', deep: '#3f5068', glow: '#7fb2ff', radar: '#a9bfd8',
      hpMin: 26, hpMax: 38, yieldMin: 8, yieldMax: 13, pieces: [3, 4],
      rMin: 48, rMax: 84, swing: 11
    },
    titane: {
      name: 'Titane', price: 34,
      light: '#7bdcff', deep: '#195d85', glow: '#35c9ff', radar: '#5fdcff',
      hpMin: 62, hpMax: 84, yieldMin: 6, yieldMax: 9, pieces: [2, 3],
      rMin: 38, rMax: 64, swing: 18
    },
    ether: {
      name: 'Éther', price: 92,
      light: '#ffe091', deep: '#9b5a22', glow: '#ffb23e', radar: '#ffc95c',
      hpMin: 118, hpMax: 152, yieldMin: 4, yieldMax: 6, pieces: [1, 2],
      rMin: 32, rMax: 50, swing: 24
    }
  };
  A.ORE_ORDER = ['fer', 'titane', 'ether'];

  Object.keys(A.ORES).forEach(function (key) {
    const o = A.ORES[key];
    const d = A.hex(o.deep);
    o.c = {
      light: A.hex(o.light),
      deep: d,
      glow: A.hex(o.glow),
      glowSoft: A.hex(o.glow, 0.12),
      glowHealth: A.hex(o.glow, 0.85),
      crater: A.hex(o.deep, 0.9),
      craterEdge: [d[0] * 0.55, d[1] * 0.55, d[2] * 0.55, 0.9],
      hot: A.hex('#fff7e8'),
      hotEdge: A.hex(o.light)
    };
  });

  // Améliorations achetées à la station.
  A.UPGRADES = {
    cargo: { name: 'Soute magnétique', max: 4, costs: [240, 560, 1150, 2100] },
    drill: { name: 'Foreuse à plasma', max: 4, costs: [200, 480, 1050, 2000] },
    engine: { name: 'Réacteur ionique', max: 4, costs: [180, 420, 880, 1650] },
    tank: { name: 'Réservoir auxiliaire', max: 3, costs: [150, 360, 760] },
    tractor: { name: 'Champ tracteur', max: 4, costs: [160, 400, 850, 1700] },
    brake: { name: 'Système de freinage', max: 4, costs: [120, 320, 700, 1400] }
  };
  A.UPGRADE_ORDER = ['cargo', 'drill', 'engine', 'tank', 'tractor', 'brake'];

  A.FUEL_PRICE = 1.2;
  A.REPAIR_PRICE = 0.9;
})();
