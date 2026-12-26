"use strict";
/* Cadence : animations dessinées des mouvements (silhouette de profil, sans réseau).
   Ajouter un exercice : une entrée dans MOVES, avec pose(k) qui rend les articulations pour k de 0 (départ) à 1 (fin de la 1re phase).
   Repère : 240 × 190, sol à y = 180. Angles en degrés depuis la verticale, positifs vers la droite. */
const L = { shin: 40, thigh: 42, torso: 50, upper: 28, fore: 26, neck: 21 };
const rad = d => d * Math.PI / 180;
const up = (p, len, a) => ({ x: p.x + len * Math.sin(rad(a)), y: p.y - len * Math.cos(rad(a)) });
/* Valeur intermédiaire entre plusieurs positions clés réparties de 0 à 1 */
function keys(list, k) {
  const n = list.length - 1, i = Math.min(n - 1, Math.floor(k * n)), t = k * n - i;
  return list[i].map((v, j) => v + (list[i + 1][j] - v) * t);
}
/* Articulation intermédiaire (coude) entre deux points ; side = 1 ou -1 pour le sens du pli */
function joint(a, b, la, lb, side) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.min(Math.hypot(dx, dy), la + lb - 0.01) || 0.01, m = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - m * m)) * side;
  return { x: a.x + (dx * m - dy * h) / d, y: a.y + (dy * m + dx * h) / d };
}
/* Position debout, pieds au sol : angles du tibia, de la cuisse et du buste */
function standing(shin, thigh, torso) {
  const ankle = { x: 112, y: 173 }, knee = up(ankle, L.shin, shin), hip = up(knee, L.thigh, thigh), sho = up(hip, L.torso, torso);
  return { heel: { x: 107, y: 176 }, toe: { x: 131, y: 176 }, ankle, knee, hip, sho, head: up(sho, L.neck, torso * 0.8) };
}
const MOVES = {
  squat: {
    muscles: "Cuisses et fessiers", hot: ["thigh"], down: "Descends, inspire", up: "Remonte, souffle",
    tips: ["Pieds à largeur d’épaules, pointes légèrement ouvertes.", "Recule les hanches et plie les genoux en même temps, dos droit.", "Descends jusqu’à avoir les cuisses à l’horizontale si c’est confortable, puis pousse dans tout le pied."],
    avoid: "Genoux qui rentrent vers l’intérieur, talons qui se décollent.",
    pose(k) {
      const [s, t, b, a] = keys([[2, -2, 2, 8], [24, -88, 38, 92]], k), p = standing(s, t, b);
      p.elb = up(p.sho, L.upper, 180 - a); p.hand = up(p.elb, L.fore, 180 - a); return p;
    }
  },
  pompe: {
    muscles: "Pectoraux, triceps, épaules", hot: ["chest", "upper"], box: "14 84 206 106", down: "Descends, inspire", up: "Pousse, souffle",
    tips: ["Mains un peu plus larges que les épaules, sous la poitrine.", "Corps gainé et aligné, de la tête aux talons.", "Coudes à environ 45° du buste ; descends la poitrine près du sol. Plus facile : genoux au sol."],
    avoid: "Bassin qui s’affaisse ou fesses trop hautes, coudes très écartés.",
    pose(k) {
      const toe = { x: 34, y: 177 }, a = 90 - (21 - 15 * k), ankle = up(toe, 9, a - 48), knee = up(ankle, L.shin, a + 2), hip = up(knee, L.thigh, a), sho = up(hip, L.torso, a), hand = { x: 163, y: 176 };
      return { heel: up(toe, 13, a - 70), toe, ankle, knee, hip, sho, head: up(sho, L.neck, a - 4), elb: joint(sho, hand, L.upper, L.fore, 1), hand, palm: true };
    }
  },
  deadlift: {
    muscles: "Fessiers, arrière des cuisses, dos", hot: ["thigh", "torso"], first: "up", down: "Repose, inspire", up: "Soulève, souffle",
    tips: ["Barre au-dessus du milieu du pied, contre les tibias, bras tendus.", "Dos plat et ventre serré avant de décoller la barre.", "Pousse dans le sol, garde la barre près des jambes, finis debout sans te cambrer."],
    avoid: "Dos qui s’arrondit, barre qui s’éloigne du corps. Commence léger.",
    pose(k) {
      const [s, t, b] = keys([[12, -72, 70], [2, -40, 62], [0, 0, 0]], k), p = standing(s, t, b), x = 125, len = L.upper + L.fore;
      p.hand = { x, y: p.sho.y + Math.sqrt(len * len - (x - p.sho.x) ** 2) };
      p.elb = { x: p.sho.x + (x - p.sho.x) * L.upper / len, y: p.sho.y + (p.hand.y - p.sho.y) * L.upper / len }; p.bar = p.hand; return p;
    }
  }
};
/* Avancement dans une répétition : 1re phase, tenue, 2e phase, tenue (secondes) */
function phaseAt(m, sec) {
  const first = m.first === "up" ? 1.3 : 1.7, second = m.first === "up" ? 1.7 : 1.3, hold = 0.45, t = sec % (first + second + 2 * hold), ease = x => (1 - Math.cos(Math.PI * x)) / 2;
  if (t < hold) return { k: 0, first: true };
  if (t < hold + first) return { k: ease((t - hold) / first), first: true };
  if (t < 2 * hold + first) return { k: 1, first: false };
  return { k: 1 - ease((t - 2 * hold - first) / second), first: false };
}
const SEGS = [["foot", "heel", "toe", 9], ["shin", "ankle", "knee", 11], ["thigh", "knee", "hip", 16], ["torso", "hip", "sho", 20], ["chest", "mid", "sho", 20], ["neck", "sho", "head", 9]];
const ARM = [["upper", "sho", "elb", 10], ["fore", "elb", "hand", 8]];
function figureHTML(id, name) {
  const m = MOVES[id]; if (!m) return "";
  const line = s => '<line data-s="' + s[0] + '" stroke-width="' + s[3] + '"' + (m.hot.includes(s[0]) ? ' class="hot"' : "") + "/>";
  return '<svg class="fig" data-fig="' + id + '" viewBox="' + (m.box || "14 8 206 182") + '" role="img" aria-label="Animation : ' + name + '"><path class="sol" d="M20 182H214"/>' +
    SEGS.filter(s => s[0] !== "chest" || m.hot.includes("chest")).map(line).join("") + '<circle data-c="head" r="11"/>' +
    (id === "deadlift" ? '<circle data-c="bar" class="disque" r="20"/><circle data-c="bar" class="moyeu" r="4"/>' : "") + '<g class="bras">' + ARM.map(line).join("") + "</g></svg>";
}
function drawFigure(svg, k) {
  const p = MOVES[svg.dataset.fig].pose(k), f = v => v.toFixed(1);
  p.mid = { x: p.sho.x + (p.hip.x - p.sho.x) * 0.4, y: p.sho.y + (p.hip.y - p.sho.y) * 0.4 };
  for (const [n, a, b] of SEGS.concat(ARM)) { const e = svg.querySelector('[data-s="' + n + '"]'); if (e) { e.setAttribute("x1", f(p[a].x)); e.setAttribute("y1", f(p[a].y)); e.setAttribute("x2", f(p[b].x)); e.setAttribute("y2", f(p[b].y)); } }
  svg.querySelectorAll("[data-c]").forEach(e => { const c = p[e.dataset.c]; e.setAttribute("cx", f(c.x)); e.setAttribute("cy", f(c.y)); });
}
/* Anime toutes les silhouettes présentes sous root ; s'arrête seul quand elles quittent la page. */
function animate(root) {
  root.querySelectorAll("svg[data-fig]").forEach(svg => {
    const m = MOVES[svg.dataset.fig], cap = svg.parentNode.querySelector("[data-cap]"), calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
    let sec = 0, last = null;
    svg.paused = calm;
    const show = () => { const s = phaseAt(m, sec); drawFigure(svg, s.k); if (cap) { const t = s.first === (m.first === "up") ? m.up : m.down; if (cap.textContent !== t) cap.textContent = t; } };
    const loop = now => { if (!svg.isConnected) return; if (last != null && !svg.paused) { sec += Math.min(0.1, (now - last) / 1000); show(); } last = now; requestAnimationFrame(loop); };
    if (calm) sec = 2.2;   // animations réduites sur l'appareil : position basse ou haute, lecture à la demande
    show(); requestAnimationFrame(loop);
  });
}
/* Passage à vitesse normale des vidéos tuto kettlebell, joué en boucle pendant la série : [début, fin, durée du fichier] en secondes.
   Début et fin montrent la même position : le raccord ne se voit pas. Une vidéo d'une autre durée est lue en entier. */
const BOUCLES = {
  "kb-rowing": [11.867, 15.0, 16.77],
  "kb-clean": [12.5, 18.4, 20.8],
  "kb-swing": [13.567, 18.3, 19.17],
  "kb-goblet": [12.933, 18.433, 22.27],
  "kb-curl": [14.833, 19.833, 20.87],
  "kb-triceps": [11.667, 16.333, 20.67],
  "kb-pullover": [19.967, 28.767, 33.17],
  "kb-halo": [19.533, 25.367, 27.93],
  "kb-pompe": [12.867, 19.167, 23.1]
};
if (typeof module !== "undefined") module.exports = { MOVES, phaseAt, L, BOUCLES };
