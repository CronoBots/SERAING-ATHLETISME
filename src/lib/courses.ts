/**
 * Parcours officiels, redessinés à la main d'après les plans publiés par les clubs organisateurs.
 * Coordonnées en pixels du plan. Une course se reconnaît à sa distance officielle : elle donne les boucles et les tours.
 */
export type Pt = [number, number];
/** Fond de carte OpenStreetMap, dans le même repère que les points (voir scripts/plans.mjs). */
export type Ground = Record<'wood' | 'grass' | 'water' | 'track' | 'building' | 'stream' | 'path' | 'road', number[][][]>;
export type GroundLoader = () => Promise<{ default: Ground }>;
export type Course = { points: Pt[]; laps: string; source: string; official: true; gps?: true; ground?: GroundLoader } | { points: Pt[]; official: false };

interface Plan {
  source: string;
  /** Relevé par GPS, faute de plan publié : la forme seule, sans lieu, heure ni allure. */
  gps?: true;
  /** Vrai plan sous le tracé, quand le parcours est calé dessus. */
  ground?: GroundLoader;
  /** Boucle, du départ au point où l'on tourne vers l'arrivée. */
  loops: Record<string, Pt[]>;
  /** De la fin d'une boucle au tour suivant ; `skip` : points du départ que le tour suivant ne reprend pas. */
  link: Pt[];
  skip: number;
  finish: Pt[];
  /** Distance officielle → boucles dans l'ordre. */
  runs: Record<number, string[]>;
  /** Pour écrire les tours comme l'organisateur. */
  label?: (laps: string[]) => string;
}

/** 2 × C + 3 × B : les boucles identiques qui se suivent sont comptées. */
const count = (laps: string[]) =>
  laps
    .reduce<[string, number][]>((out, l) => {
      const last = out[out.length - 1];
      if (last?.[0] === l) last[1]++;
      else out.push([l, 1]);
      return out;
    }, [])
    .map(([l, n]) => (n > 1 ? `${n}\u00a0×\u00a0${l}` : l))
    .join(' + ');
const times = (n: number, l: string) => Array<string>(n).fill(l);

// ---- Seraing, 22 novembre 2026
const serStart: Pt[] = [[757, 268], [800, 585], [845, 703], [965, 723], [1047, 860], [1122, 857], [1148, 902], [1065, 910], [980, 897], [870, 911], [678, 910]];
const serWest: Pt[] = [[683, 1160], [525, 1150], [497, 1126], [472, 1118], [380, 1146], [300, 1130], [224, 1087], [219, 1050], [212, 1037], [130, 1020], [97, 997], [91, 965], [108, 870], [100, 835], [105, 797], [123, 764], [143, 755], [241, 595], [220, 498], [242, 462], [466, 578], [469, 610], [467, 780], [540, 805], [585, 835], [670, 831]];
const serD: Pt[] = [[680, 995], [728, 1028], [885, 1011], [968, 1007], [1052, 1027], [1172, 1012], [1225, 990], [1278, 957], [1322, 912], [1330, 955], [1350, 1100], [1360, 1140], [1358, 1200], [1348, 1253], [1188, 1222], [1110, 1216], [985, 1198], [945, 1183], [910, 1187], [865, 1182], [825, 1186], [795, 1177], [750, 1179], [707, 1162]];
const seraing: Plan = {
  source: 'https://www.seraingathle.com/post/cross-de-seraing-2026',
  ground: () => import('../plans/seraing.json'),
  loops: {
    B: [...serStart, [493, 916], [462, 909], [449, 882], [467, 780], [540, 812], [585, 838], [670, 838]],
    C: [...serStart, ...serWest],
    CD: [...serStart, ...serD, ...serWest],
  },
  // La boucle A, dans la pelouse de la piste
  link: [[650, 735], [635, 632], [600, 520], [573, 390], [566, 305], [600, 290], [645, 295], [645, 335], [628, 375], [628, 490], [640, 550], [675, 605], [715, 608], [765, 585], [750, 500], [725, 410], [683, 325], [677, 285], [705, 282], [762, 308]],
  skip: 1,
  finish: [[650, 735], [635, 632], [600, 520], [573, 390], [560, 290]],
  runs: { 650: ['B'], 1150: ['C'], 1550: ['CD'], 2550: ['C', 'C'], 3000: ['C', 'CD'], 4650: ['C', ...times(2, 'CD')], 6550: ['C', ...times(3, 'CD')], 8150: ['C', ...times(4, 'CD')] },
  label: ([first, ...next]) => [first, next.length && count(next.map((l) => `A${l}`))].filter(Boolean).join(' + '),
};

// ---- Spa, 8 novembre 2026 : plan tourné d'un quart de tour pour tenir dans la largeur
const spaStart: Pt[] = [[240, 1312], [320, 1330], [400, 1350], [455, 1352], [520, 1328], [556, 1300], [568, 1240], [550, 1190], [528, 1155], [490, 1115], [440, 1085], [380, 1070], [320, 1068], [280, 1073], [330, 1062], [400, 1073], [460, 1093], [510, 1120], [550, 1155], [580, 1168], [612, 1163], [636, 1110], [662, 1055], [702, 953], [738, 850]];
const spaWest: Pt[] = [[175, 795], [140, 840], [107, 930], [90, 1020], [85, 1095], [107, 1148], [158, 1182], [200, 1238]];
const turn = (pts: Pt[]) => pts.map(([x, y]): Pt => [1530 - y, x]);
const spa: Plan = {
  source: 'https://rcaspa.be/wp-content/uploads/2026/11/Parcours-2026.pdf',
  loops: {
    A: turn([[240, 1293], [320, 1320], [400, 1342], [470, 1345], [540, 1310], [550, 1270], [543, 1215], [520, 1165], [470, 1120], [420, 1100], [330, 1083], [255, 1080], [222, 1060], [210, 1020], [209, 960], [213, 880], [213, 800], [200, 783], ...spaWest]),
    B: turn([...spaStart, [738, 825], [715, 815], [695, 830], [680, 880], [655, 960], [642, 973], [636, 950], [640, 860], [637, 780], [620, 760], [560, 760], [525, 758], [518, 735], [530, 700], [530, 610], [548, 510], [548, 482], [538, 478], [518, 505], [505, 580], [497, 660], [488, 735], [475, 752], [420, 762], [330, 768], [240, 775], [205, 783], ...spaWest]),
    C: turn([...spaStart, [755, 760], [790, 630], [830, 500], [860, 400], [873, 365], [860, 340], [815, 318], [805, 295], [815, 260], [835, 220], [850, 170], [880, 110], [905, 93], [950, 88], [970, 65], [940, 45], [905, 32], [850, 38], [720, 60], [600, 80], [480, 105], [410, 120], [370, 135], [340, 165], [325, 250], [312, 330], [290, 385], [275, 440], [262, 460], [230, 458], [180, 430], [120, 385], [70, 350], [40, 340], [22, 365], [25, 420], [50, 470], [50, 530], [28, 575], [25, 610], [50, 628], [95, 635], [135, 665], [175, 705], [190, 740], [194, 770], ...spaWest]),
  },
  link: turn([[250, 1262], [310, 1292]]),
  skip: 2,
  finish: turn([[190, 1275], [175, 1330], [160, 1395], [160, 1440], [175, 1463], [240, 1482], [310, 1505]]),
  runs: { 615: ['A'], 1075: ['B'], 1500: ['C'], 2500: ['C', 'B'], 3000: times(2, 'C'), 4500: times(3, 'C'), 4880: [...times(2, 'C'), ...times(2, 'B')], 5835: [...times(2, 'C'), ...times(3, 'B')], 6000: times(4, 'C'), 7500: times(5, 'C') },
};

// ---- WACO, 6 décembre 2026 : parcours des minimes relevé par GPS, tourné d'un quart de tour. Les autres distances restent à relever.
const waco: Plan = {
  source: '',
  gps: true,
  loops: { minimes: [[241, 179], [136, 110], [86, 69], [80, 40], [88, 12], [97, 13], [144, 40], [160, 43], [175, 39], [221, 14], [236, 10], [250, 13], [291, 53], [365, 113], [447, 173], [453, 181], [449, 191], [335, 289], [300, 328], [285, 339], [275, 341], [202, 274], [145, 228], [26, 124], [15, 112], [12, 104], [71, 81], [86, 68], [102, 38], [111, 36], [136, 64], [164, 86], [174, 91], [196, 91], [205, 118], [213, 130], [249, 159], [268, 169], [275, 166], [278, 160], [283, 123], [282, 97], [274, 92], [249, 105], [241, 104], [241, 94], [249, 74], [222, 91], [203, 94], [198, 85], [194, 59], [184, 58], [162, 64], [133, 58], [99, 33], [86, 16], [118, 34], [148, 42], [169, 38], [225, 12], [236, 11], [248, 14], [313, 71], [449, 177], [450, 182], [443, 192], [411, 216], [376, 257], [330, 303], [293, 337], [278, 341], [244, 307], [43, 142], [12, 111], [11, 103], [16, 100], [33, 103], [59, 118], [70, 131], [85, 157], [103, 176], [186, 241]] },
  link: [],
  skip: 0,
  finish: [],
  runs: { 1740: ['minimes'] },
  label: () => '',
};

// ---- Hautes-Fagnes, 1er novembre 2026 : même méthode
const fagnes: Plan = { ...waco, loops: { minimes: [[369, 23], [311, 63], [225, 115], [218, 115], [204, 109], [184, 89], [170, 80], [144, 75], [32, 86], [15, 92], [10, 99], [16, 107], [43, 112], [81, 112], [171, 100], [183, 102], [188, 110], [185, 116], [171, 124], [91, 130], [40, 143], [132, 131], [161, 133], [173, 144], [175, 152], [176, 201], [184, 213], [198, 220], [223, 216], [233, 201], [232, 178], [209, 155], [227, 158], [237, 171], [239, 179], [234, 220], [225, 232], [167, 248], [137, 248], [72, 224], [41, 217], [30, 220], [22, 232], [22, 259], [31, 289], [46, 310], [70, 319], [97, 315], [106, 307], [112, 287], [107, 275], [91, 270], [45, 280], [36, 278], [35, 247], [43, 223], [53, 219], [60, 221], [106, 241], [154, 254], [179, 252], [225, 238], [241, 228], [247, 215], [246, 162], [249, 155], [255, 163], [255, 181], [241, 230], [218, 288], [216, 310], [221, 315], [237, 320], [280, 318], [296, 309], [301, 298], [303, 195], [309, 172], [324, 168], [343, 178], [360, 216], [362, 206], [360, 172], [367, 163], [389, 165], [430, 181], [442, 182], [445, 179], [443, 167], [433, 154], [396, 143], [374, 143], [288, 166], [266, 166], [260, 159], [274, 146], [340, 123], [395, 108], [435, 87], [443, 75], [445, 60], [435, 23], [427, 10]] }, runs: { 1500: ['minimes'] } };

/** Compétition AB Timing → plan. À compléter quand un organisateur publie le sien. */
export const PLANS: Record<string, Plan> = {
  'e43cea6d-ed40-4a6e-9253-3a6bd414896c': seraing,
  'bb17200f-0ba4-4d53-9374-5b364875c3ff': waco,
  '31eff7a4-2660-477a-8c9d-e99eee5d074f': fagnes,
  'a5d01d5b-a873-400a-af7b-24ceee4af396': spa,
};

/** Boucle dessinée, pour les cross dont le plan n'est pas publié. */
const DRAWN: Pt[] = [[40, 128], [28, 92], [44, 52], [86, 34], [126, 40], [150, 58], [178, 62], [214, 48], [238, 28], [272, 24], [308, 42], [322, 80], [306, 116], [272, 130], [236, 120], [200, 122], [162, 140], [112, 154], [68, 150], [40, 128]];

export function courseOf(compId: string, meters: number | null): Course {
  const plan = PLANS[compId];
  const laps = meters == null ? undefined : plan?.runs[meters];
  if (!laps) return { points: DRAWN, official: false };
  const points = laps.flatMap((l, i) => (i ? [...plan.link, ...plan.loops[l].slice(plan.skip)] : plan.loops[l]));
  return { points: [...points, ...plan.finish], laps: (plan.label ?? count)(laps), source: plan.source, official: true, ...(plan.gps && { gps: true }), ...(plan.ground && { ground: plan.ground }) };
}

export const lengthOf = (pts: Pt[]) => pts.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - pts[i][0], y - pts[i][1]), 0);

/** Coins arrondis : chaque sommet devient une petite courbe entre les milieux de ses deux côtés. */
export function rounded(pts: Pt[], steps = 6): Pt[] {
  const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = out[out.length - 1];
    const [b, n] = [pts[i], pts[i + 1]];
    const c: Pt = i === pts.length - 2 ? n : [(b[0] + n[0]) / 2, (b[1] + n[1]) / 2];
    for (let k = 1; k <= steps; k++) {
      const [t, u] = [k / steps, 1 - k / steps];
      out.push([u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]);
    }
  }
  return out;
}

/** `n` + 1 points à distance égale le long du tracé, en un seul passage (getPointAtLength fige le téléphone sur cinq tours). */
export function evenly(pts: Pt[], n: number): Pt[] {
  const total = lengthOf(pts);
  const out: Pt[] = [];
  let i = 0;
  let before = 0;
  for (let k = 0; k <= n; k++) {
    const want = (total * k) / n;
    for (;;) {
      const [a, b] = [pts[i], pts[i + 1]];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (before + d >= want || i === pts.length - 2) {
        const f = d ? Math.min(1, (want - before) / d) : 1;
        out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
        break;
      }
      before += d;
      i++;
    }
  }
  return out;
}
