"use strict";
/* Cadence : affichage et déroulé des séances. Les calculs sont dans core.js. Données : uniquement sur l'appareil. */
const KEY = "cadence.v2", OLDKEY = "cadence.v1", RUNKEY = "cadence.encours", BACKKEY = "cadence.sauvegarde";
const $ = id => document.getElementById(id);
const view = $("view"), runEl = $("run");
let TAB = "seances", SUB = "bilan", ED = null, PROG = { exo: null, m: null }, IMPORT = null, RUN = null, saveOk = true;

/* ---------- Stockage ---------- */
function store(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v)); return true; } catch (e) { return false; } }
function fetchStore(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function parse(t) { try { return t ? JSON.parse(t) : null; } catch (e) { return null; } }
function load() {
  const raw = fetchStore(KEY) || fetchStore(OLDKEY), d = parse(raw);
  if (raw && !d) store("cadence.illisible", raw);   // données abîmées : copie gardée avant de repartir de zéro
  return d ? migrate(d) : defaults();
}
let DB = load();
function save() {
  const ok = store(KEY, DB);
  if (!ok && saveOk) toast("Attention : enregistrement impossible sur cet appareil");
  saveOk = ok; return ok;
}

/* ---------- Vidéos de l'appareil : base du navigateur (IndexedDB), jamais dans le dépôt, qui est public ---------- */
let VIDS = new Set(), vidUrl = null;   // VIDS : exercices ayant une vidéo ici
function vdb(mode, fn) {
  return new Promise((ok, ko) => {
    const o = indexedDB.open("cadence-videos", 1);
    o.onupgradeneeded = () => o.result.createObjectStore("v"); o.onerror = () => ko(o.error);
    o.onsuccess = () => { const db = o.result, t = db.transaction("v", mode), q = fn(t.objectStore("v")); t.oncomplete = () => { db.close(); ok(q && q.result); }; t.onerror = t.onabort = () => { db.close(); ko(t.error); }; };
  });
}
async function vidPut(list) { await vdb("readwrite", s => { for (const [id, b] of list) s.put(b, id); }); for (const [id] of list) VIDS.add(id); }
async function vidDel(id) { await vdb("readwrite", s => id ? s.delete(id) : s.clear()); if (id) VIDS.delete(id); else VIDS.clear(); }

/* Mouvement en continu (séance et fiche). Deux lecteurs se relaient : l'un attend au début du passage, sans temps mort à chaque tour. */
let loopUrl = { id: null, url: null };
async function playLoop(root) {
  const box = root.querySelector("[data-loop]"); if (!box) return;
  const id = box.dataset.loop, fail = () => { if (box.isConnected) box.textContent = "Vidéo illisible"; };
  if (loopUrl.id !== id) {
    let b = null; try { b = await vdb("readonly", s => s.get(id)); } catch (e) {}
    if (!box.isConnected) return; if (!b) return fail();
    if (loopUrl.id !== id) { if (loopUrl.url) URL.revokeObjectURL(loopUrl.url); loopUrl = { id, url: URL.createObjectURL(b) }; }
  }
  const mk = () => { const v = document.createElement("video"); v.muted = v.playsInline = true; v.preload = "auto"; v.tabIndex = -1; v.src = loopUrl.url; box.append(v); return v; };
  let on = mk(), off = null; on.onerror = fail; on.className = "on";
  on.onloadedmetadata = () => {
    const L = BOUCLES[id], cut = L && on.videoWidth === 720 && Math.abs(on.duration - L[2]) < 0.15;
    if (cut) { box.classList.add("tuto"); on.currentTime = L[0]; off = mk(); off.currentTime = L[0]; } else { box.style.aspectRatio = on.videoWidth + "/" + on.videoHeight; on.loop = true; }
    const step = () => {
      if (!box.isConnected) return; requestAnimationFrame(step);
      if (box.hold || (mvEl.open && !mvEl.contains(box))) return on.pause();
      if (cut && on.currentTime >= L[1] - 0.02 && off.readyState >= 2 && !off.seeking) {
        off.play().catch(() => {}); off.className = "on"; on.className = ""; on.pause(); on.currentTime = L[0]; [on, off] = [off, on];
      } else if (on.paused && !on.seeking) on.play().catch(() => {});
    };
    step();
  };
}

/* ---------- Utilitaires ---------- */
function esc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function nf(v, d) { return Number(v).toLocaleString("fr-FR", { maximumFractionDigits: d == null ? 1 : d }); }
function fmt(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
function fmtMin(s) { return Math.round(s / 60) + " min"; }
function today() { return isoOf(new Date()); }
function dateFR(i) { return i.slice(8) + "/" + i.slice(5, 7) + "/" + i.slice(0, 4); }
function dateS(i) { return i.slice(8) + "/" + i.slice(5, 7); }
function pl(n, w) { return n + " " + w + (n > 1 ? "s" : ""); }
function setTxt(s) { return s.r ? s.r + " × " + (s.l ? nf(s.l) + " kg" : "poids du corps") : s.l ? nf(s.l) + " kg" : ""; }
function lastTxt(id) {
  const l = lastTime(DB.history, id); if (!l) return "";
  const d = l.d; let t;
  if (d.list && d.list.length) {
    const a = d.list[0], same = d.list.every(x => x.r === a.r && x.l === a.l);
    if (!a.r) t = d.list.map(x => x.s + " s").join(" · ");
    else if (same) t = pl(d.list.length, "série") + " de " + setTxt(a);
    else t = d.list.map(x => x.r ? x.r + (x.l ? "×" + nf(x.l) + " kg" : "") : x.s + " s").join(" · ");
  } else t = pl(d.sets, "série") + (d.reps ? ", " + d.reps + " répétitions" : "") + (d.maxLoad ? ", " + nf(d.maxLoad) + " kg max" : "");
  return "Dernière fois (" + dateS(l.date) + ") : " + t;
}
function recTxt(r) { return r.type === "best" ? setTxt(r.val) : r.type === "hold" ? "tenue de " + r.val.s + " s" : "volume de " + nf(r.val.v) + " kg"; }
function toast(m) { const t = $("toast"); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, 2800); }
function sure(t) { if (t.dataset.sure) return true; t.dataset.sure = "1"; t.textContent = "Confirmer ?"; setTimeout(() => { if (t.isConnected && t.dataset.sure) { delete t.dataset.sure; t.textContent = t.dataset.txt; } }, 4000); return false; }
function mqAll() { return DB.settings.link ? parse(fetchStore(MQ_KEY)) : null; }

/* ---------- Son, voix, vibration ---------- */
let actx = null, wake = null;
function unlockAudio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); } catch (e) {} }
function beep(f, ms) {
  if (!DB.settings.sound || !actx) return;
  try {
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
    o.frequency.value = f; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
    o.connect(g); g.connect(actx.destination); o.start(); o.stop(t + ms / 1000);
  } catch (e) {}
}
function buzz(p) { if (DB.settings.vib) try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} }
function say(txt, force) {
  if (!DB.settings.voice && !force) return false;
  try {
    const S = window.speechSynthesis; if (!S) return false;
    S.cancel();
    const u = new SpeechSynthesisUtterance(txt); u.lang = "fr-FR"; u.rate = 1.05;
    const v = S.getVoices().find(x => /^fr/i.test(x.lang)); if (v) u.voice = v;
    S.speak(u); return true;
  } catch (e) { return false; }
}
function sayStep(st) {
  if (st.kind === "tapis") return st.phase === "work" ? "course, " + st.dur + " secondes" : "marche, " + st.dur + " secondes";
  return st.label + ", " + (st.dur != null ? st.dur + " secondes" : st.reps + " répétitions" + (st.load ? ", " + nf(st.load) + " kilos" : ""));
}
async function wakeOn() { try { if (navigator.wakeLock && RUN && !RUN.done) { wake = await navigator.wakeLock.request("screen"); } } catch (e) {} }
function wakeOff() { try { if (wake) wake.release(); } catch (e) {} wake = null; }

/* ---------- Vue : séances ---------- */
function weekCard() {
  const wk = weekKey(today()), w = DB.history.filter(h => weekKey(h.date) === wk), g = DB.settings.goal;
  const sec = w.reduce((a, h) => a + h.sec, 0), kc = w.reduce((a, h) => a + h.kcal, 0);
  let goal = "";
  if (g) {
    const st = goalStreak(DB.history, g, today()), dots = Array.from({ length: Math.max(g, w.length) }, (_, i) => '<i class="' + (i < w.length ? "on" : "") + '"></i>').join("");
    goal = '<div class="goal"><div><span class="lab">Objectif de la semaine</span><b>' + w.length + " / " + pl(g, "séance") + '</b></div><div class="dots" aria-hidden="true">' + dots + "</div>" +
      '<p class="note">' + (w.length >= g ? "Objectif atteint." : "Encore " + pl(g - w.length, "séance") + " pour l’atteindre.") + (st > 1 ? " " + st + " semaines d’affilée." : "") + "</p></div>";
  }
  return '<section class="card week">' + goal + '<div class="mini"><div><span class="lab">Durée</span><b>' + fmtMin(sec) + '</b></div><div><span class="lab">Calories estimées</span><b>' + nf(kc, 0) + " kcal</b></div></div></section>";
}
function mqStrip() {
  const a = mqAll(), l = a && mqSummary(a[today()]);
  return l && l.length ? '<div class="mq"><b>Mon quotidien, aujourd’hui</b><div class="chips">' + l.map(x => '<span class="chip">' + esc(x) + "</span>").join("") + "</div></div>" : "";
}
function renderSeances() {
  if (ED) return renderEditor();
  const pend = parse(fetchStore(RUNKEY));
  let h = "";
  if (pend && pend.steps && !RUN) h += '<div class="banner"><span><b>Séance interrompue :</b> ' + esc(pend.name) + ", étape " + (pend.i + 1) + "/" + pend.steps.length + '</span><div class="row"><button class="btn sm pri" data-act="resume">Reprendre</button><button class="btn sm" data-act="resumeend">Enregistrer ce qui est fait</button><button class="btn sm danger" data-act="dropRun">Abandonner</button></div></div>';
  if (!DB.profile.set) h += '<div class="banner"><span>Renseigne ton profil pour des calories justes (valeurs par défaut : homme, 35 ans, 175 cm, 75 kg).</span><button class="btn sm pri" data-tab="reglages">Mon profil</button></div>';
  h += mqStrip() + weekCard() + '<div class="spread mid"><h2>Mes séances</h2><button class="btn pri" data-act="new">Nouvelle séance</button></div><div class="grid">' +
    (DB.sessions.map(s => {
      const e = estimate(s, DB), n = s.blocks.reduce((a, b) => a + (b.type === "force" ? 1 : b.type === "circuit" ? b.items.length : 0), 0);
      return '<article class="card"><div class="spread"><h3>' + esc(s.name) + "</h3>" + (s.example ? '<span class="example">exemple</span>' : "") + '</div><div class="chips"><span class="chip acc">' + fmtMin(e.sec) + '</span><span class="chip acc">≈ ' + e.kcal + ' kcal</span><span class="chip">' + pl(n, "exercice") + "</span>" +
        (s.blocks.some(b => b.type === "tapis") ? '<span class="chip">tapis</span>' : "") + (s.blocks.some(b => b.type === "circuit") ? '<span class="chip">circuit</span>' : "") +
        '</div><div class="row"><button class="btn pri" data-act="run" data-id="' + s.id + '">Lancer</button><button class="btn" data-act="edit" data-id="' + s.id + '">Modifier</button><button class="btn" data-act="dup" data-id="' + s.id + '">Dupliquer</button><button class="btn danger" data-act="del" data-id="' + s.id + '" data-txt="Supprimer">Supprimer</button></div></article>';
    }).join("") || '<p class="muted">Aucune séance. Crée la première.</p>') + "</div>";
  view.innerHTML = h;
}

/* ---------- Éditeur ---------- */
function fld(label, f, v, i, j, step) { return "<label>" + label + '<input type="number" inputmode="decimal" min="0" step="' + (step || 1) + '" data-f="' + f + '" data-i="' + i + '"' + (j == null ? "" : ' data-j="' + j + '"') + ' value="' + v + '"></label>'; }
function itemFields(b, i, j, last) {
  const at = ' data-i="' + i + '"' + (j == null ? "" : ' data-j="' + j + '"');
  const opts = DB.exercises.filter(e => e.kind === "force").map(e => '<option value="' + e.id + '"' + (e.id === b.exo ? " selected" : "") + ">" + esc(e.name) + "</option>").join("");
  return '<label class="wide">Exercice<select data-f="exo"' + at + ">" + opts + "</select></label>" + (j == null ? fld("Séries", "sets", b.sets, i) : "") +
    '<label>Mode<select data-f="mode"' + at + '><option value="reps"' + (b.mode === "reps" ? " selected" : "") + '>Répétitions</option><option value="time"' + (b.mode === "time" ? " selected" : "") + ">Durée</option></select></label>" +
    (b.mode === "reps" ? fld("Répétitions", "reps", b.reps, i, j) : fld("Travail (s)", "work", b.work, i, j)) + (last ? "" : fld(j == null ? "Repos (s)" : "Repos après (s)", "rest", b.rest, i, j)) + fld("Charge (kg)", "load", b.load, i, j, 0.5);
}
function metNote(b) { return "MET : " + nf(metInterp(RUN_PTS, b.runKmh)) + " en course, " + nf(metInterp(WALK_PTS, b.walkKmh)) + " en marche. Table valable de 8 à 11,3 km/h (course) et de 5,6 à 7,2 km/h (marche)."; }
function blockHTML(b, i) {
  const t = { tapis: "Échauffement tapis", circuit: "Circuit", force: "Exercice" }[b.type];
  let h = '<div class="block"><div class="spread mid"><span class="tag ' + b.type + '">' + t + '</span><span class="row"><button class="btn sm" data-act="up" data-i="' + i + '" aria-label="Monter">↑</button><button class="btn sm" data-act="down" data-i="' + i + '" aria-label="Descendre">↓</button><button class="btn sm danger" data-act="rmblock" data-i="' + i + '">Retirer</button></span></div><div class="fields">';
  if (b.type === "tapis") return h + fld("Tours", "rounds", b.rounds, i) + fld("Course (s)", "run", b.run, i) + fld("Course (km/h)", "runKmh", b.runKmh, i, null, 0.1) + fld("Marche (s)", "walk", b.walk, i) + fld("Marche (km/h)", "walkKmh", b.walkKmh, i, null, 0.1) + '</div><p class="note" id="met' + i + '">' + metNote(b) + "</p></div>";
  if (b.type === "circuit") {
    h += fld("Nombre de tours", "rounds", b.rounds, i) + fld("Repos entre tours (s)", "restRound", b.restRound, i) + "</div>";
    b.items.forEach((it, j) => { h += '<div class="sub-item"><div class="spread mid"><b>' + (j + 1) + '.</b><button class="btn sm danger" data-act="rmitem" data-i="' + i + '" data-j="' + j + '" aria-label="Retirer cet exercice du circuit">×</button></div><div class="fields">' + itemFields(it, i, j, j === b.items.length - 1) + "</div></div>"; });
    return h + '<button class="btn sm" data-act="additem" data-i="' + i + '">+ Exercice dans le circuit</button></div>';
  }
  return h + itemFields(b, i) + "</div></div>";
}
function edTotal() { const e = estimate(ED, DB); return fmtMin(e.sec) + " · ≈ " + e.kcal + " kcal"; }
function renderEditor() {
  view.innerHTML = '<div class="card"><div class="spread mid"><h2>Éditeur de séance</h2><span class="chip acc" id="ed-tot">' + edTotal() + '</span></div><label>Nom de la séance<input id="ed-name" type="text" maxlength="80" value="' + esc(ED.name) + '"></label><div class="blocks">' + ED.blocks.map(blockHTML).join("") +
    '</div><div class="row"><button class="btn" data-act="add" data-t="force">+ Exercice</button><button class="btn" data-act="add" data-t="circuit">+ Circuit</button><button class="btn" data-act="add" data-t="tapis">+ Échauffement tapis</button></div><div class="row end"><button class="btn pri" data-act="saveed">Enregistrer</button><button class="btn" data-act="cancel">Annuler</button></div></div>';
}

/* ---------- Vue : historique ---------- */
function renderHistorique() {
  const seg = '<div class="seg">' + [["bilan", "Bilan"], ["progression", "Progression"], ["records", "Records"]].map(([k, l]) => '<button data-sub="' + k + '" aria-pressed="' + (SUB === k) + '">' + l + "</button>").join("") + "</div>";
  view.innerHTML = "<h2>Historique</h2>" + seg + ({ bilan: bilanHTML, progression: progHTML, records: recordsHTML })[SUB]();
}
function bilanHTML() {
  const h = sortHistory(DB.history).reverse();
  if (!h.length) return '<div class="card"><p class="muted">Ton historique apparaîtra ici après ta première séance enregistrée.</p></div>';
  const S = f => h.reduce((a, x) => a + f(x), 0), r = h.filter(x => x.rpe);
  const wk = weekKey(today()), weeks = Array.from({ length: 8 }, (_, i) => addDays(wk, -7 * (7 - i)));
  const val = weeks.map(k => h.filter(x => weekKey(x.date) === k).reduce((a, x) => a + x.sec, 0) / 60), max = Math.max(1, ...val);
  const bars = weeks.map((k, i) => '<div title="Semaine du ' + dateFR(k) + " : " + Math.round(val[i]) + ' min"><span>' + (val[i] ? Math.round(val[i]) : "") + '</span><i style="height:' + (val[i] ? Math.max(3, val[i] / max * 74) : 0) + '%"></i><span>' + dateS(k) + "</span></div>").join("");
  return '<div class="kpis"><div class="kpi"><span>Séances</span><b>' + h.length + '</b></div><div class="kpi"><span>Durée totale</span><b>' + nf(S(x => x.sec) / 60, 0) + '<small>min</small></b></div><div class="kpi"><span>Calories estimées</span><b>' + nf(S(x => x.kcal), 0) + '<small>kcal</small></b></div><div class="kpi"><span>Effort moyen</span><b>' + (r.length ? nf(r.reduce((a, x) => a + x.rpe, 0) / r.length) : "–") + '<small>/10</small></b></div></div>' +
    '<div class="card gap"><h3>Minutes par semaine</h3><div class="bars">' + bars + '</div><p class="note">8 dernières semaines, date du lundi.</p></div>' +
    '<div class="card scroll"><h3>Séances réalisées</h3><table><thead><tr><th>Date</th><th>Séance</th><th>Durée</th><th>kcal totales</th><th>kcal nettes</th><th>Effort</th><th>Note</th><th></th></tr></thead><tbody>' +
    h.map(x => '<tr><td class="mono">' + dateFR(x.date) + "</td><td>" + esc(x.session) + (x.partial ? ' <span class="example">partielle</span>' : "") + '</td><td class="mono">' + fmt(x.sec) + '</td><td class="mono">' + x.kcal + '</td><td class="mono">' + (x.net == null ? "–" : x.net) + '</td><td class="mono">' + (x.rpe ? x.rpe + "/10" : "–") + "</td><td>" + (esc(x.note) || "–") + '</td><td><button class="btn sm danger" data-act="delh" data-id="' + x.id + '" data-txt="Supprimer">Supprimer</button></td></tr>').join("") +
    '</tbody></table></div><p class="note">Durée : hors pauses. kcal totales : repos inclus. kcal nettes : uniquement ce qui dépasse le repos.</p>';
}
const METRICS = { load: ["Charge max", "kg", d => d.maxLoad], vol: ["Volume", "kg", d => d.vol], reps: ["Répétitions", "rép.", d => d.reps], sec: ["Temps", "s", d => d.sec] };
function progHTML() {
  const ids = {};
  for (const x of sortHistory(DB.history)) for (const [k, d] of Object.entries(x.detail)) { ids[k] = ids[k] || { name: findExo(k, DB).name === "Exercice supprimé" ? d.name : findExo(k, DB).name, pts: [] }; ids[k].pts.push({ date: x.date, d }); }
  const keys = Object.keys(ids).sort((a, b) => ids[b].pts.length - ids[a].pts.length);
  if (!keys.length) return '<div class="card"><p class="muted">Les courbes apparaîtront après ta première séance enregistrée.</p></div>';
  if (!ids[PROG.exo]) PROG.exo = keys[0];
  const X = ids[PROG.exo], av = Object.keys(METRICS).filter(m => X.pts.some(p => METRICS[m][2](p.d) > 0) && !(m === "sec" && X.pts.some(p => p.d.reps > 0)));
  if (!av.includes(PROG.m)) PROG.m = av[0] || "sec";
  const [name, unit, f] = METRICS[PROG.m], pts = X.pts.slice(-20).map(p => ({ date: p.date, v: f(p.d) }));
  return '<div class="card gap"><label>Exercice<select id="pg-exo">' + keys.map(k => '<option value="' + k + '"' + (k === PROG.exo ? " selected" : "") + ">" + esc(ids[k].name) + "</option>").join("") + '</select></label><div class="seg in">' + av.map(m => '<button data-metric="' + m + '" aria-pressed="' + (m === PROG.m) + '">' + METRICS[m][0] + "</button>").join("") + "</div>" + chartHTML(pts, name, unit) + "</div>" +
    '<div class="card scroll"><h3>Détail</h3><table><thead><tr><th>Date</th><th>Séries / tours</th><th>Répétitions</th><th>Charge max</th><th>Volume</th><th>Temps</th></tr></thead><tbody>' +
    X.pts.slice().reverse().map(p => '<tr><td class="mono">' + dateFR(p.date) + '</td><td class="mono">' + p.d.sets + '</td><td class="mono">' + (p.d.reps || "–") + '</td><td class="mono">' + (p.d.maxLoad ? nf(p.d.maxLoad) + " kg" : "–") + '</td><td class="mono">' + (p.d.vol ? nf(p.d.vol) + " kg" : "–") + '</td><td class="mono">' + fmt(p.d.sec) + "</td></tr>").join("") + '</tbody></table></div><p class="note">Volume = répétitions × charge. Temps en répétitions estimé à ' + SEC_PER_REP + " s par répétition.</p>";
}
let CH = null;
function chartHTML(pts, name, unit) {
  if (pts.length < 2) return '<p class="muted" style="margin-top:14px">' + name + " : <b>" + nf(pts[0].v) + " " + unit + "</b> le " + dateFR(pts[0].date) + ". La courbe se dessine à partir de deux séances.</p>";
  const W = 340, H = 190, l = 40, r = 14, t = 24, b = 26, mx = Math.max(...pts.map(p => p.v)), raw = (mx || 1) / 3, p10 = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * p10).find(k => k >= raw), top = step * 3;
  const x = i => l + (W - l - r) * i / (pts.length - 1), y = v => t + (H - t - b) * (1 - v / top);
  CH = { pts, unit, W, H, x, y };
  let s = "";
  for (let k = 0; k <= 3; k++) s += '<line class="g" x1="' + l + '" x2="' + (W - r) + '" y1="' + y(step * k) + '" y2="' + y(step * k) + '"/><text x="' + (l - 7) + '" y="' + (y(step * k) + 4) + '" text-anchor="end">' + nf(step * k) + "</text>";
  const n = pts.length - 1, L = pts[n];
  s += '<path class="l" d="' + pts.map((p, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(p.v).toFixed(1)).join("") + '"/>' + pts.map((p, i) => '<circle cx="' + x(i) + '" cy="' + y(p.v) + '" r="4"/>').join("") +
    '<text class="v" x="' + (W - r) + '" y="' + (y(L.v) - 10) + '" text-anchor="end">' + nf(L.v) + " " + unit + '</text><text x="' + l + '" y="' + (H - 6) + '">' + dateS(pts[0].date) + '</text><text x="' + (W - r) + '" y="' + (H - 6) + '" text-anchor="end">' + dateS(L.date) + "</text>";
  return '<div class="chart" id="chart"><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(name) + ' par séance, valeurs dans le tableau Détail">' + s + '<line id="ch-x" class="cross" y1="' + t + '" y2="' + (H - b) + '" visibility="hidden"/></svg><div id="ch-t" class="tip" hidden></div></div><p class="note">Une valeur par séance, 20 dernières au plus. Touche la courbe pour lire une valeur.</p>';
}
function chartMove(ev) {
  const c = ev.target.closest && ev.target.closest("#chart"); if (!c || !CH) return;
  const R = c.querySelector("svg").getBoundingClientRect(), px = (ev.clientX - R.left) / R.width * CH.W;
  let i = 0; CH.pts.forEach((p, k) => { if (Math.abs(CH.x(k) - px) < Math.abs(CH.x(i) - px)) i = k; });
  const p = CH.pts[i], cx = CH.x(i), tip = $("ch-t"), ln = $("ch-x");
  ln.setAttribute("x1", cx); ln.setAttribute("x2", cx); ln.setAttribute("visibility", "visible");
  tip.innerHTML = "<b>" + nf(p.v) + " " + CH.unit + "</b> " + dateFR(p.date); tip.hidden = false;
  tip.style.left = Math.min(80, Math.max(20, cx / CH.W * 100)) + "%";
}
function recordsHTML() {
  const R = records(DB.history), ids = Object.keys(R);
  if (!ids.length) return '<div class="card"><p class="muted">Tes records apparaîtront après ta première séance enregistrée.</p></div>';
  const cum = {};
  for (const h of DB.history) for (const [k, d] of Object.entries(h.detail)) { const c = cum[k] || (cum[k] = { n: 0, sets: 0, reps: 0, vol: 0 }); c.n++; c.sets += d.sets; c.reps += d.reps; c.vol += d.vol; }
  const ln = (l, v, d) => '<div class="rec"><span>' + l + "</span><b>" + v + '</b><span class="muted">' + (d ? dateFR(d) : "") + "</span></div>";
  return '<div class="grid">' + ids.sort((a, b) => cum[b].n - cum[a].n).map(k => { const r = R[k], c = cum[k];
    return '<article class="card"><h3>' + esc(findExo(k, DB).name === "Exercice supprimé" ? r.name : findExo(k, DB).name) + "</h3>" + (r.best ? ln("Meilleure série", setTxt(r.best), r.best.date) : "") + (r.hold ? ln("Plus longue tenue", r.hold.s + " s", r.hold.date) : "") + (r.vol ? ln("Volume en une séance", nf(r.vol.v) + " kg", r.vol.date) : "") +
      '<p class="note">Cumul : ' + pl(c.n, "séance") + ", " + pl(c.sets, "série") + (c.reps ? ", " + nf(c.reps, 0) + " répétitions" : "") + (c.vol ? ", " + nf(c.vol, 0) + " kg soulevés" : "") + "</p></article>"; }).join("") +
    '</div><p class="note">Meilleure série : la charge d’abord, puis les répétitions à charge égale.</p>';
}

/* ---------- Vue : exercices ---------- */
function k10(e) { return Math.round(kcalFor(e.met, 600, DB.profile)); }
function renderExercices() {
  view.innerHTML = '<h2>Exercices</h2><div class="card gap"><h3>Ajouter un exercice</h3><div class="fields"><label class="wide">Nom<input id="nx-name" type="text" maxlength="60" placeholder="Ex. Hip thrust"></label><label>MET<input id="nx-met" type="number" step="0.1" min="1" value="3.5"></label></div><div class="row end"><button class="btn pri" data-act="addexo">Ajouter</button></div></div>' +
    '<div class="card scroll"><table><thead><tr><th>Exercice</th><th>Code Compendium</th><th>MET</th><th>kcal / 10 min</th><th></th></tr></thead><tbody>' + DB.exercises.map(e => { const c = e.kind === "cardio";
      return "<tr><td><div><b>" + esc(e.name) + '</b><div class="note">' + esc(e.desc || "Exercice personnalisé") + '</div></div></td><td class="mono">' + esc(e.code || "–") + "</td><td>" + (c ? '<span class="muted">selon la vitesse</span>' : '<input type="number" step="0.1" min="1" max="25" aria-label="MET de ' + esc(e.name) + '" data-exmet="' + e.id + '" value="' + e.met + '">') + '</td><td class="mono" id="k10-' + e.id + '">' + (c ? "–" : k10(e)) + "</td><td>" + (c ? '<span class="note">requis</span>' : '<div class="row fin"><button class="btn sm" data-act="mv" data-id="' + e.id + '">' + (MOVES[e.id] || e.video || VIDS.has(e.id) ? "Voir le mouvement" : "Ajouter une vidéo") + '</button><button class="btn sm danger" data-act="delexo" data-id="' + e.id + '" data-txt="Supprimer">Supprimer</button></div>') + "</td></tr>"; }).join("") +
    '</tbody></table></div><p class="note">Effort continu, calculé avec ton profil. Source des MET : Compendium of Physical Activities 2024. Chaque exercice est rattaché à la ligne la plus proche ; tu peux corriger le MET.</p>';
}

/* ---------- Fiche d'un mouvement : animation, consignes, vidéo ---------- */
const mvEl = $("mv");
/* Le message court passe sous une fiche ouverte : l'erreur s'affiche dans la fiche */
function mvErr(m) { let p = $("mv-err"); if (!p) { p = document.createElement("p"); p.id = "mv-err"; p.className = "err"; p.setAttribute("role", "alert"); mvEl.querySelector("details").append(p); } p.textContent = m; }
const mmss = s => s ? fmt(s) : "";
function openMove(id) {
  const e = DB.exercises.find(x => x.id === id); if (!e) return;
  const m = MOVES[id], v = e.video, loc = VIDS.has(id);
  mvEl.dataset.id = id;
  mvEl.innerHTML = '<div class="spread mid"><h2>' + esc(e.name) + '</h2><button class="btn sm" data-act="mvclose">Fermer</button></div>' +
    (m ? '<div class="figbox">' + figureHTML(id, esc(e.name)) + '<div class="spread mid"><b data-cap></b><button class="btn sm" data-act="mvplay">Pause</button></div></div><p class="mus"><i></i>' + m.muscles + '</p><ol class="tips">' + m.tips.map(t => "<li>" + t + "</li>").join("") + '</ol><p class="avoid"><b>À éviter :</b> ' + m.avoid + "</p>" : loc ? "" : '<p class="note">Pas encore d’animation pour cet exercice.</p>') +
    (loc ? '<div id="mv-local" class="local"></div>' : "") +
    '<div id="mv-video">' + (v ? '<button class="btn pri" data-act="mvvideo">Lire la vidéo YouTube' + (v.end ? " (" + fmt(v.start) + " à " + fmt(v.end) + ")" : "") + "</button>" : "") + "</div>" +
    (RUN ? "" : "<details" + (m || v || loc ? "" : " open") + "><summary>" + (v || loc ? "Modifier la vidéo" : "Ajouter une vidéo") + '</summary><p class="note">Vidéo de l’appareil : gardée dans Cadence, lisible sans réseau, à ajouter sur chaque appareil.</p><div class="row end">' + (loc ? '<button class="btn danger" data-act="mvldel" data-txt="Retirer">Retirer</button>' : "") + '<label class="btn filebtn">Choisir une vidéo<input id="mv-file" type="file" accept="video/*"></label></div><label>Ou lien YouTube<input id="mv-url" type="url" placeholder="https://www.youtube.com/shorts/…" value="' + (v ? "https://youtu.be/" + v.id : "") + '"></label><div class="fields"><label>Début (min:s)<input id="mv-a" type="text" placeholder="0:00" value="' + (v ? mmss(v.start) : "") + '"></label><label>Fin (min:s)<input id="mv-b" type="text" placeholder="facultatif" value="' + (v ? mmss(v.end) : "") + '"></label></div><p class="note">La vidéo reste sur YouTube : il faut du réseau pour la lire.</p><div class="row end">' + (v ? '<button class="btn danger" data-act="mvdel">Retirer</button>' : "") + '<button class="btn pri" data-act="mvsave">Enregistrer</button></div></details>');
  if (!mvEl.open) mvEl.showModal();
  mvEl.scrollTop = 0; animate(mvEl); if (loc) showLocal(id, BOUCLES[id] && !RUN ? "boucle" : "tuto");
  const f = mvEl.querySelector(".fig"); if (f && f.paused) mvEl.querySelector('[data-act="mvplay"]').textContent = "Lire";
}
/* mode : "boucle" (vitesse normale, en continu) ou "tuto" (vidéo entière : ralenti et consignes) */
async function showLocal(id, mode) {
  const zone = $("mv-local"), choix = (v, l) => '<button data-act="mvmode" data-v="' + v + '" aria-pressed="' + (v === mode) + '">' + l + "</button>";
  const seg = BOUCLES[id] ? '<div class="seg in">' + choix("boucle", "En continu") + choix("tuto", "Tuto au ralenti") + "</div>" : "";
  zone.dataset.mode = mode;
  if (mode === "boucle") { zone.innerHTML = seg + '<div class="loop"><span data-loop="' + id + '"></span></div><button class="btn sm" data-act="mvhold">Pause</button>'; return playLoop(zone); }
  let b = null; try { b = await vdb("readonly", s => s.get(id)); } catch (e) {}
  const box = $("mv-local"); if (!box || mvEl.dataset.id !== id || box.dataset.mode !== mode) return;
  if (!b) { box.innerHTML = '<p class="err" role="alert">Vidéo illisible sur cet appareil : ajoute-la de nouveau.</p>'; return; }
  if (vidUrl) URL.revokeObjectURL(vidUrl);
  const v = document.createElement("video"); v.loop = v.muted = v.playsInline = true; v.autoplay = !matchMedia("(prefers-reduced-motion:reduce)").matches;
  v.setAttribute("aria-label", "Vidéo du mouvement"); v.onerror = () => { box.innerHTML = '<p class="err" role="alert">Ce format de vidéo n’est pas lu par le navigateur. Utilise un MP4.</p>'; };
  v.src = vidUrl = URL.createObjectURL(b);
  /* Pas de barre de lecture : elle cacherait les consignes en bas de l'image */
  const k = document.createElement("button"); k.className = "btn sm"; k.textContent = v.autoplay ? "Pause" : "Lire";
  k.onclick = v.onclick = () => { if (v.paused) v.play().catch(() => {}); else v.pause(); }; v.onplay = () => { k.textContent = "Pause"; }; v.onpause = () => { k.textContent = "Lire"; };
  box.innerHTML = seg; box.append(v, k);
}
function setVideo(v) { const e = findExo(mvEl.dataset.id, DB); if (v) e.video = v; else delete e.video; if (save()) toast(v ? "Vidéo enregistrée" : "Vidéo retirée"); render(); openMove(e.id); }
mvEl.addEventListener("close", () => { mvEl.innerHTML = ""; if (vidUrl) { URL.revokeObjectURL(vidUrl); vidUrl = null; } });   // arrête aussi la vidéo
mvEl.addEventListener("click", ev => { if (ev.target === mvEl) mvEl.close(); });

/* ---------- Vue : réglages ---------- */
function tog(k, l, n) { return '<label class="tog"><span><b>' + l + "</b>" + (n ? "<small>" + n + "</small>" : "") + '</span><input type="checkbox" role="switch" data-set="' + k + '"' + (DB.settings[k] ? " checked" : "") + "></label>"; }
function rmrTxt() { return '<span class="chip acc">Repos : ' + nf(rmr(DB.profile), 0) + ' kcal/jour</span><span class="chip">1 MET = ' + nf(perMet(DB.profile)) + " kcal/h</span>"; }
function renderReglages() {
  const p = DB.profile, s = DB.settings, o = (v, l) => '<option value="' + v + '"' + (p.sex === v ? " selected" : "") + ">" + l + "</option>", mq = parse(fetchStore(MQ_KEY));
  const last = fetchStore(BACKKEY);
  view.innerHTML = '<h2>Réglages</h2><div class="grid"><div class="card"><h3>Pendant la séance</h3>' + tog("voice", "Annonces vocales", "Exercice, repos et suite, avec la voix du téléphone") + tog("sound", "Bips") + tog("vib", "Vibrations") + tog("anim", "Animation des mouvements", "En continu pendant la série ; pendant le repos, montre l’exercice suivant") +
    '<div class="fields"><label>Compte à rebours de départ (s)<input type="number" min="0" max="60" data-set="prep" value="' + s.prep + '"></label><label>Objectif : séances par semaine<input type="number" min="0" max="14" data-set="goal" value="' + s.goal + '"></label></div><p class="note">0 pour désactiver.</p><div class="row end"><button class="btn" data-act="testvoice">Tester la voix</button></div></div>' +
    '<div class="card"><h3>Lien avec Mon quotidien</h3>' + tog("link", "Relier les deux applications", "Affiche ton état du jour et propose de noter ta séance") + '<p class="note">' + (mq ? "Données de Mon quotidien trouvées sur cet appareil." : "Mon quotidien n’est pas visible ici. Le lien marche sur le téléphone, quand les deux applis sont ouvertes depuis la même adresse GitHub et le même navigateur.") + " Rien ne quitte l’appareil.</p></div>" +
    '<div class="card"><h3>Profil (calcul des calories)</h3><div class="fields"><label>Sexe<select data-pf="sex">' + o("H", "Homme") + o("F", "Femme") + o("N", "Non précisé") + '</select></label><label>Âge (ans)<input data-pf="age" type="number" min="14" max="99" value="' + p.age + '"></label><label>Taille (cm)<input data-pf="height" type="number" min="120" max="230" value="' + p.height + '"></label><label>Poids (kg)<input data-pf="weight" type="number" step="0.1" min="30" max="300" value="' + p.weight + '"></label><label>MET du repos<input data-pf="restMet" type="number" step="0.1" min="1" max="3" value="' + p.restMet + '"></label></div><div class="chips" id="pf-chips">' + rmrTxt() + '</div><p class="note">kcal = MET × (métabolisme de repos ÷ 24) × heures. Repos : formule de Mifflin-St Jeor. Estimation à ± 20-30 %.</p></div>' +
    '<div class="card"><h3>PC → téléphone et sauvegarde</h3><p class="note">Le code ou le fichier contient tes séances, ton profil et ton historique. L’import ajoute sans rien effacer. Les vidéos de l’appareil n’y sont pas.' + (last ? " Dernière sauvegarde : " + dateFR(last) + "." : "") + '</p><div class="row end"><button class="btn pri" data-act="backup">Enregistrer un fichier</button><button class="btn" data-act="copy">Copier un code</button></div><label style="margin-top:14px">Coller un code ici<textarea id="imp" rows="3"></textarea></label><div class="row end"><button class="btn pri" data-act="import">Importer le code</button><label class="btn filebtn">Importer un fichier<input id="impfile" type="file" accept=".json,.txt,application/json,text/plain"></label></div><div id="impres"></div></div>' +
    '<div class="card"><h3>Données</h3><p class="note">Tout reste dans ce navigateur. Effacer les données de Chrome efface aussi Cadence : garde un fichier de sauvegarde.</p><div class="row end"><button class="btn" data-act="examples">Remettre les séances d’exemple</button><button class="btn danger" data-act="wipe" data-txt="Tout effacer">Tout effacer</button></div><p class="note" id="ver"></p></div></div>';
  if (window.caches) caches.keys().then(k => { const v = k.find(n => /^cadence-v\d+$/.test(n)); if (v && $("ver")) $("ver").textContent = "Version " + v.replace("cadence-v", ""); }).catch(() => {});
}
function render() {
  document.querySelectorAll("#tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === TAB ? "true" : "false"));
  ({ seances: renderSeances, historique: renderHistorique, exercices: renderExercices, reglages: renderReglages })[TAB]();
  view.querySelectorAll("table").forEach(t => { const H = [...t.querySelectorAll("thead th")].map(x => x.textContent); t.querySelectorAll("tbody tr").forEach(tr => [...tr.children].forEach((td, i) => td.setAttribute("data-label", H[i] || ""))); });
}

/* ---------- Déroulé d'une séance ---------- */
function elapsed() { return RUN.el + (RUN.paused ? 0 : (Date.now() - RUN.since) / 1000); }
function durOf(st) { return st.dur + (RUN.adj || 0); }
function persist() { if (RUN) store(RUNKEY, Object.assign({}, RUN, { el: elapsed(), timer: null })); }
function startRun(id) {
  const s = DB.sessions.find(x => x.id === id), steps = s ? buildSteps(s, DB) : [];
  if (!steps.length) return toast("Séance vide : ajoute un exercice");
  const p = parse(fetchStore(RUNKEY));
  if (p && p.steps && !confirm("Une séance interrompue (" + p.name + ") n’est pas enregistrée. La remplacer ?")) return;
  if (DB.settings.prep > 0) steps.unshift({ phase: "prep", kind: "prep", label: "Prépare-toi", sub: s.name, dur: DB.settings.prep, met: 1 });
  unlockAudio();
  RUN = { name: s.name, steps, i: 0, log: [], active: 0, el: 0, adj: 0, since: Date.now(), paused: false, done: false };
  openRun(); announce(true); persist();
}
function openRun() { runEl.hidden = false; document.body.classList.add("lock"); clearInterval(openRun.t); openRun.t = setInterval(tick, 200); wakeOn(); drawRun(); }
function closeRun() { clearInterval(openRun.t); wakeOff(); RUN = null; store(RUNKEY, null); runEl.hidden = true; document.body.classList.remove("lock"); render(); }
function announce(first) {
  const st = RUN.steps[RUN.i], nx = RUN.steps[RUN.i + 1];
  if (!first) { beep(880, 300); buzz([200]); }
  if (st.kind === "prep") say("Prépare-toi. Pour commencer, " + sayStep(nx));
  else if (st.kind === "repos") say("Repos, " + st.dur + " secondes." + (nx ? " Ensuite, " + sayStep(nx) : ""));
  else say(sayStep(st));
}
/* Quitte l'étape en cours. o : { skipped, el } */
function leave(o) {
  const st = RUN.steps[RUN.i], el = o.el != null ? o.el : elapsed();
  if (st.kind !== "prep") RUN.active += el;
  const a = { elapsed: el, skipped: o.skipped, reps: st.reps, load: st.load };
  if (st.kind === "force" && st.dur == null && $("rn-reps")) {
    a.reps = num($("rn-reps").value, 0, 0, 1000); a.load = num($("rn-load").value, 0, 0, 1000);
    if (!o.skipped && a.load !== st.load) for (const x of RUN.steps.slice(RUN.i + 1)) if (x.bid === st.bid && x.load === st.load) x.load = a.load;   // la nouvelle charge suit pour les séries restantes
  }
  RUN.log[RUN.i] = logEntry(st, a);
}
function go(i, carry) { RUN.i = i; RUN.el = carry || 0; RUN.since = Date.now(); RUN.adj = 0; RUN.lastBeep = null; RUN.ten = false; }
function nextStep(o) {
  leave(o || {});
  if (RUN.i >= RUN.steps.length - 1) return endRun(false);
  RUN.paused = false; go(RUN.i + 1); announce(); drawRun(); persist();
}
function tick() {
  if (!RUN || RUN.done || RUN.paused) return;
  let moved = false, st;
  /* Rattrapage si le téléphone a mis la page en veille : les étapes minutées s'enchaînent à l'heure prévue */
  while ((st = RUN.steps[RUN.i]).dur != null && elapsed() >= durOf(st)) {
    const over = elapsed() - durOf(st);
    leave({ el: durOf(st) });
    if (RUN.i >= RUN.steps.length - 1) return endRun(false);
    go(RUN.i + 1, over); moved = true;
  }
  if (moved) { announce(); drawRun(); persist(); return; }
  if (st.dur != null) {
    const s = Math.ceil(durOf(st) - elapsed());
    if (s <= 3 && s > 0 && RUN.lastBeep !== s) { RUN.lastBeep = s; beep(520, 130); }
    if (s === 10 && !RUN.ten && st.kind === "repos" && durOf(st) >= 25) { RUN.ten = true; say("Dix secondes"); }
  }
  drawClock();
  if (Date.now() - (tick.p || 0) > 3000) { tick.p = Date.now(); persist(); }
}
function endRun(partial) {
  clearInterval(openRun.t); wakeOff();
  RUN.done = true; RUN.partial = !!partial; RUN.res = summarize(RUN.log, RUN.active, DB); RUN.rpe = 0; RUN.note = ""; RUN.paused = true; RUN.el = 0;
  RUN.recs = newRecords(DB.history, RUN.res.detail);
  if (!partial) { beep(660, 600); buzz([300, 100, 300]); say("Séance terminée, bravo." + (RUN.recs.length ? " " + (RUN.recs.length > 1 ? RUN.recs.length + " nouveaux records." : "Nouveau record : " + RUN.recs[0].name + ".") : "")); }
  persist(); runEl.hidden = false; document.body.classList.add("lock"); drawRun();
}
function drawClock() {
  const st = RUN.steps[RUN.i], c = $("rn-clock"); if (!c || st.dur == null) return;
  c.textContent = fmt(Math.ceil(durOf(st) - elapsed())); $("rn-bar").style.width = Math.min(100, elapsed() / durOf(st) * 100) + "%";
}
function dayTotal() { return DB.history.filter(h => h.date === today()).reduce((a, h) => a + h.sec, 0) + RUN.res.sec; }
function mqEnd() {
  const a = mqAll(); if (!a) return "";
  const e = a[today()] || {}, S = { repos: "Repos", marche: "Marche", doux: "Doux", intense: "Intense" };
  if (RUN.mq == null) { RUN.mq = !e.sport; RUN.mqi = null; }
  const v = RUN.mqi || (RUN.rpe && RUN.rpe < 6 ? "doux" : "intense");
  return '<div class="card gap"><label class="tog"><span><b>Noter dans Mon quotidien</b><small>' + (e.sport ? "Déjà noté : " + esc(S[e.sport] || e.sport) + ". Coche pour remplacer." : "Sport du jour : renfo, " + { court: "moins de 30 min", moyen: "30 à 60 min", long: "plus d’1 h" }[mqDuration(dayTotal())]) + '</small></span><input type="checkbox" role="switch" id="rn-mq"' + (RUN.mq ? " checked" : "") + '></label><div class="seg in"><button data-act="mqi" data-v="doux" aria-pressed="' + (v === "doux") + '">Doux</button><button data-act="mqi" data-v="intense" aria-pressed="' + (v === "intense") + '">Intense</button></div></div>';
}
function drawRun() {
  if (mvEl.open) mvEl.close();
  if (RUN.done) {
    const r = RUN.res; runEl.dataset.phase = "done";
    runEl.innerHTML = '<div class="phase">' + (RUN.partial ? "Séance arrêtée" : "Séance terminée") + '</div><div class="kpis" style="margin-top:16px"><div class="kpi"><span>Durée (hors pauses)</span><b>' + fmt(r.sec) + '</b></div><div class="kpi"><span>kcal totales</span><b>≈ ' + r.kcal + '</b></div><div class="kpi"><span>kcal nettes</span><b>≈ ' + r.net + "</b></div></div>" +
      (RUN.recs.length ? '<div class="card gap"><h3>' + (RUN.recs.length > 1 ? "Nouveaux records" : "Nouveau record") + "</h3>" + RUN.recs.map(x => '<div class="rec"><span>' + esc(x.name) + "</span><b>" + recTxt(x) + "</b></div>").join("") + "</div>" : "") +
      '<div class="card gap"><h3>Effort ressenti</h3><p class="note">1 = très facile, 10 = maximal</p><div class="rpe">' + Array.from({ length: 10 }, (_, k) => '<button class="btn" data-act="rpe" data-v="' + (k + 1) + '" aria-pressed="' + (RUN.rpe === k + 1) + '">' + (k + 1) + "</button>").join("") + '</div><label style="margin-top:12px">Note<textarea id="rn-note" rows="2" placeholder="Sensations, charges…">' + esc(RUN.note) + "</textarea></label></div>" + mqEnd() +
      '<div class="ctrls"><button class="btn pri" data-act="savehist">Enregistrer</button><button class="btn" data-act="discard" data-txt="Ne pas enregistrer">Ne pas enregistrer</button></div>';
    return;
  }
  const st = RUN.steps[RUN.i], nx = RUN.steps[RUN.i + 1], man = st.dur == null, pr = RUN.steps[0].kind === "prep" ? 1 : 0;
  const nw = st.phase === "work" ? st : (st.kind === "repos" || st.kind === "prep") ? nx : null, lt = nw && nw.kind === "force" ? lastTxt(nw.exoId) : "";
  const film = DB.settings.anim && nw && VIDS.has(nw.exoId) ? '<button class="loop" data-act="mv" data-id="' + nw.exoId + '" aria-label="Mouvement en continu : ' + esc(nw.label) + '. Toucher pour les consignes"><span data-loop="' + nw.exoId + '"></span></button>' : "", duo = film && man;
  const mini = film ? (duo ? "" : film) : DB.settings.anim && nw && MOVES[nw.exoId] ? '<button class="mini-fig" data-act="mv" data-id="' + nw.exoId + '" aria-label="Voir le mouvement : ' + esc(nw.label) + '">' + figureHTML(nw.exoId, esc(nw.label)) + "</button>" : "";
  const ex = nw && nw.kind === "force" && findExo(nw.exoId, DB), voir = !mini && !film && ex && (MOVES[ex.id] || ex.video || VIDS.has(ex.id)) ? '<div class="row center"><button class="btn sm voir" data-act="mv" data-id="' + ex.id + '">Voir le mouvement</button></div>' : "";
  runEl.dataset.phase = st.phase;
  runEl.innerHTML = '<div class="spread mid"><span class="mono muted">' + (st.kind === "prep" ? "Départ" : "Étape " + (RUN.i + 1 - pr) + "/" + (RUN.steps.length - pr)) + '</span><button class="btn sm danger" data-act="quit">Arrêter</button></div><div class="bar"><i id="rn-bar"></i></div><div class="phase">' + { prep: "Départ", work: st.kind === "tapis" ? "Course" : "Travail", rest: st.kind === "tapis" ? "Marche" : "Repos" }[st.phase] + '</div><div class="exo">' + esc(st.label) + '</div><div class="next">' + esc(st.sub) + "</div>" +
    (duo ? '<div class="duo">' + film + "<div>" : "") + (man ? '<div class="clock txt">' + st.reps + "<small> × </small>" + (st.load ? nf(st.load) + "<small> kg</small>" : "<small>poids du corps</small>") + '</div><div class="row center"><label>Répétitions faites<input id="rn-reps" type="number" inputmode="numeric" min="0" value="' + st.reps + '"></label><label>Charge (kg)<input id="rn-load" type="number" inputmode="decimal" min="0" step="0.5" value="' + st.load + '"></label></div>' : '<div class="clock" id="rn-clock"></div>') + (duo ? "</div></div>" : "") +
    (st.kind === "repos" ? '<div class="row center"><button class="btn" data-act="adj" data-v="-15">−15 s</button><button class="btn" data-act="adj" data-v="15">+15 s</button></div>' : "") +
    (nx ? '<div class="next">Ensuite : ' + esc(nx.label) + (nx.phase === "work" ? " · " + esc(nx.dur == null ? nx.reps + " × " + (nx.load ? nf(nx.load) + " kg" : "poids du corps") : nx.dur + " s") : "") + "</div>" : '<div class="next">Dernière étape</div>') + (lt ? '<div class="last">' + esc(lt) + "</div>" : "") + mini + voir +
    '<div class="ctrls"><button class="btn" data-act="prev"' + (RUN.i <= pr ? " disabled" : "") + '>Précédent</button><button class="btn" data-act="skip">Passer</button>' + (man ? '<button class="btn pri" data-act="next">Série faite</button>' : '<button class="btn pri" data-act="pause">' + (RUN.paused ? "Reprendre" : "Pause") + "</button>") + "</div>";
  animate(runEl); playLoop(runEl); drawClock();
}
function quitMenu() {
  if (!RUN.paused) { RUN.el = elapsed(); RUN.paused = true; } persist();
  runEl.dataset.phase = "prep";
  runEl.innerHTML = '<div class="exo" style="margin-top:20vh">Arrêter la séance ?</div><div class="next">Le chrono est en pause.</div><div class="stack"><button class="btn pri" data-act="pause">Continuer la séance</button><button class="btn" data-act="stopsave">Terminer et garder ce qui est fait</button><button class="btn danger" data-act="abandon" data-txt="Abandonner sans enregistrer">Abandonner sans enregistrer</button></div>';
}

/* ---------- Import, export ---------- */
function pack() { return { app: "cadence", version: 3, profile: DB.profile, exercises: DB.exercises, sessions: DB.sessions.map(s => { const c = Object.assign({}, s); delete c.example; return c; }), history: DB.history }; }
function encode(o) { let s = ""; new TextEncoder().encode(JSON.stringify(o)).forEach(b => { s += String.fromCharCode(b); }); return btoa(s); }
function decode(t) { t = t.trim(); if (t[0] === "{") return JSON.parse(t); return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, "")), c => c.charCodeAt(0)))); }
function previewImport(txt) {
  let d; try { d = decode(txt); if (!d || d.app !== "cadence") throw 0; IMPORT = mergeImport(DB, d); IMPORT.vids = cleanVids(d.videos).filter(x => IMPORT.db.exercises.some(e => e.id === x[0])); } catch (e) { IMPORT = null; return toast("Ce code ne vient pas de Cadence ou il est incomplet"); }
  const s = IMPORT.stats, l = [s.newS && pl(s.newS, "séance") + " à ajouter", s.updS && pl(s.updS, "séance") + " à mettre à jour", s.newE && pl(s.newE, "exercice") + " à ajouter", s.newH && s.newH + " dans l’historique", IMPORT.vids.length && pl(IMPORT.vids.length, "vidéo") + " à enregistrer sur cet appareil", s.profile && "ton profil"].filter(Boolean);
  $("impres").innerHTML = l.length ? '<div class="banner" style="margin:14px 0 0"><span>' + l.join(", ") + '. Rien ne sera supprimé.</span><button class="btn sm pri" data-act="doimport">Confirmer</button></div>' : '<p class="note" style="margin-top:12px">Rien de nouveau : tout est déjà ici.</p>';
}
function copyText(t) {
  const fb = () => { const a = document.createElement("textarea"); a.value = t; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e) {} a.remove(); toast(ok ? "Code copié" : "Copie impossible : utilise le fichier"); };
  try { navigator.clipboard.writeText(t).then(() => toast("Code copié"), fb); } catch (e) { fb(); }
}

/* ---------- Actions ---------- */
const clone = o => JSON.parse(JSON.stringify(o)), sess = id => DB.sessions.find(s => s.id === id);
const swap = (a, i, j) => { [a[i], a[j]] = [a[j], a[i]]; };
const ACT = {
  run: t => startRun(t.dataset.id),
  new: () => { ED = { id: uid("s"), name: "Nouvelle séance", blocks: [] }; render(); scrollTo(0, 0); },
  edit: t => { ED = clone(sess(t.dataset.id)); delete ED.example; render(); scrollTo(0, 0); },
  dup: t => { const c = clone(sess(t.dataset.id)); c.id = uid("s"); c.name += " (copie)"; delete c.example; DB.sessions.push(c); save(); render(); },
  del: t => { if (sure(t)) { DB.sessions = DB.sessions.filter(s => s.id !== t.dataset.id); save(); render(); } },
  cancel: () => { ED = null; render(); },
  saveed: () => { ED.name = ED.name.trim() || "Séance"; const k = DB.sessions.findIndex(s => s.id === ED.id); if (k >= 0) DB.sessions[k] = ED; else DB.sessions.push(ED); ED = null; if (save()) toast("Séance enregistrée"); render(); scrollTo(0, 0); },
  add: t => { const b = newBlock(t.dataset.t), f = DB.exercises.filter(e => e.kind === "force"); if (b.type !== "tapis" && !f.length) return toast("Ajoute d’abord un exercice"); for (const x of b.items || [b]) if (x.exo && !f.some(e => e.id === x.exo)) x.exo = f[0].id; if (b.type === "tapis") ED.blocks.unshift(b); else ED.blocks.push(b); render(); },
  additem: t => { const c = ED.blocks[+t.dataset.i], f = DB.exercises.find(e => e.kind === "force"); if (f) c.items.push(newItem(f.id)); render(); },
  rmitem: t => { ED.blocks[+t.dataset.i].items.splice(+t.dataset.j, 1); render(); },
  rmblock: t => { ED.blocks.splice(+t.dataset.i, 1); render(); },
  up: t => { const i = +t.dataset.i; if (i > 0) { swap(ED.blocks, i, i - 1); render(); } },
  down: t => { const i = +t.dataset.i; if (i < ED.blocks.length - 1) { swap(ED.blocks, i, i + 1); render(); } },
  delh: t => { if (sure(t)) { DB.history = DB.history.filter(h => h.id !== t.dataset.id); save(); render(); } },
  addexo: () => { const n = $("nx-name").value.trim(), m = parseFloat($("nx-met").value); if (!n || !(m >= 1 && m <= 25)) return toast("Il faut un nom et un MET entre 1 et 25"); DB.exercises.push({ id: uid("x"), name: n, met: m, kind: "force" }); save(); render(); toast(n + " ajouté"); },
  delexo: t => { const id = t.dataset.id, u = DB.sessions.filter(s => s.blocks.some(b => b.exo === id || (b.items || []).some(x => x.exo === id))).map(s => s.name); if (u.length) return toast("Utilisé dans : " + u.join(", ") + ". Retire-le d’abord."); if (sure(t)) { DB.exercises = DB.exercises.filter(x => x.id !== id); DB.deleted.push(id); save(); if (VIDS.has(id)) vidDel(id).catch(() => {}); render(); toast("Exercice supprimé, l’historique est conservé"); } },
  testvoice: () => { if (!say("Repos, soixante secondes. Ensuite, pompes, douze répétitions.", true)) toast("Aucune voix disponible sur cet appareil"); },
  copy: () => copyText(encode(pack())),
  backup: () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(pack(), null, 1)], { type: "application/json" })); a.download = "cadence_" + today() + ".json"; document.body.append(a); a.click(); a.remove(); store(BACKKEY, today()); toast("Sauvegarde créée"); },
  import: () => previewImport($("imp").value),
  doimport: async () => {
    if (!IMPORT) return; const vids = IMPORT.vids; DB = IMPORT.db; IMPORT = null; const ok = save(); let vok = true;
    if (vids.length) try { await vidPut(vids.map(([id, t]) => [id, new Blob([Uint8Array.from(atob(t), c => c.charCodeAt(0))], { type: "video/mp4" })])); } catch (e) { vok = false; }
    if (!RUN && !ED) render(); if (ok) toast(vok ? "Import réussi" : "Import réussi, sauf les vidéos : place insuffisante sur l’appareil");
  },
  examples: () => { for (const s of exampleSessions()) if (!sess(s.id)) DB.sessions.push(s); DB.deleted = []; DB = migrate(DB); save(); toast("Séances d’exemple présentes"); },
  wipe: t => { if (sure(t)) { DB = defaults(); store(OLDKEY, null); store(RUNKEY, null); save(); vidDel().catch(() => {}); render(); toast("Données effacées"); } },
  resume: () => { RUN = parse(fetchStore(RUNKEY)); if (!RUN) return render(); unlockAudio(); if (RUN.done) { runEl.hidden = false; document.body.classList.add("lock"); return drawRun(); } RUN.paused = true; openRun(); },
  resumeend: () => { RUN = parse(fetchStore(RUNKEY)); if (!RUN) return render(); if (RUN.done) return ACT.resume(); RUN.paused = true; RUN.active += RUN.steps[RUN.i].kind === "prep" ? 0 : RUN.el; endRun(true); },
  mv: t => openMove(t.dataset.id),
  mvclose: () => mvEl.close(),
  mvplay: t => { const f = mvEl.querySelector(".fig"); f.paused = !f.paused; t.textContent = f.paused ? "Lire" : "Pause"; },
  mvvideo: () => { const v = findExo(mvEl.dataset.id, DB).video; if (!navigator.onLine) { $("mv-video").innerHTML = '<p class="err" role="alert">Pas de réseau : la vidéo est sur YouTube.</p><button class="btn sm" data-act="mvvideo">Réessayer</button>'; return; } $("mv-video").innerHTML = '<iframe title="Vidéo du mouvement" src="' + videoSrc(v) + '" allow="autoplay; encrypted-media; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe><button class="btn sm" data-act="mvvideo">Revoir le passage</button>'; },
  mvsave: () => { const id = videoId($("mv-url").value), a = secs($("mv-a").value), b = secs($("mv-b").value); if (!id) return mvErr("Lien YouTube non reconnu"); if (isNaN(a) || isNaN(b)) return mvErr("Temps à écrire en min:s, par exemple 0:05"); if (b && b <= a) return mvErr("La fin doit être après le début"); setVideo(cleanVideo({ id, start: a, end: b })); },
  mvmode: t => showLocal(mvEl.dataset.id, t.dataset.v),
  mvhold: t => { const b = mvEl.querySelector("[data-loop]"); b.hold = !b.hold; t.textContent = b.hold ? "Lire" : "Pause"; },
  mvdel: () => setVideo(null),
  mvldel: async t => { if (!sure(t)) return; const id = mvEl.dataset.id; try { await vidDel(id); } catch (e) { return mvErr("Suppression impossible"); } render(); openMove(id); toast("Vidéo retirée"); },
  dropRun: t => { store(RUNKEY, null); render(); }
};
const RUNACT = {
  pause: () => { if (RUN.paused) { RUN.since = Date.now(); RUN.paused = false; wakeOn(); } else { RUN.el = elapsed(); RUN.paused = true; try { speechSynthesis.cancel(); } catch (e) {} } drawRun(); persist(); },
  next: () => nextStep(), skip: () => nextStep({ skipped: true }),
  prev: () => { const st = RUN.steps[RUN.i]; if (st.kind !== "prep") RUN.active += elapsed(); RUN.log[RUN.i] = RUN.log[RUN.i - 1] = null; RUN.paused = false; go(RUN.i - 1); announce(); drawRun(); persist(); },
  adj: t => { RUN.adj = Math.max(RUN.adj + +t.dataset.v, Math.ceil(elapsed()) - RUN.steps[RUN.i].dur); RUN.lastBeep = null; drawClock(); persist(); },
  quit: () => quitMenu(),
  stopsave: () => { const st = RUN.steps[RUN.i]; if (st.dur == null) { RUN.active += elapsed(); } else leave({}); endRun(true); },
  abandon: t => { if (sure(t)) closeRun(); },
  rpe: t => { RUN.rpe = +t.dataset.v; redrawEnd(); }, mqi: t => { RUN.mqi = t.dataset.v; RUN.mq = true; redrawEnd(); },
  discard: t => { if (sure(t)) closeRun(); },
  savehist: () => {
    const r = RUN.res, h = { id: uid("h"), date: today(), ts: Date.now(), session: RUN.name, sec: r.sec, kcal: r.kcal, net: r.net, detail: r.detail, rpe: RUN.rpe, note: $("rn-note").value.trim() };
    if (RUN.partial) h.partial = true;
    let msg = "Séance enregistrée"; const box = $("rn-mq"), all = mqAll();
    if (box && box.checked && all) msg += store(MQ_KEY, mqApply(all, today(), RUN.mqi || (RUN.rpe && RUN.rpe < 6 ? "doux" : "intense"), dayTotal())) ? ", notée aussi dans Mon quotidien" : " (Mon quotidien n’a pas pu être mis à jour)";
    DB.history.push(h);
    if (!save()) { DB.history.pop(); return; }
    TAB = "historique"; SUB = "bilan"; closeRun(); scrollTo(0, 0); toast(msg);
  }
};
function redrawEnd() { RUN.note = $("rn-note").value; const y = runEl.scrollTop; drawRun(); runEl.scrollTop = y; persist(); }

document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-tab],[data-act],[data-sub],[data-metric]"); if (!t) return;
  const d = t.dataset;
  if (d.tab) { if (ED && !confirm("Quitter l’éditeur sans enregistrer la séance ?")) return; TAB = d.tab; ED = null; render(); return scrollTo(0, 0); }
  if (d.sub) { SUB = d.sub; return render(); }
  if (d.metric) { PROG.m = d.metric; return render(); }
  if (ACT[d.act]) return ACT[d.act](t);
  if (RUN && RUNACT[d.act]) RUNACT[d.act](t);
});
/* Champs : mise à jour sur place, sans redessiner la page (sinon le bouton touché juste après serait perdu) */
document.addEventListener("input", ev => {
  const t = ev.target, d = t.dataset;
  if (t.id === "ed-name" && ED) { ED.name = t.value; return; }
  if (d.f && ED && d.f !== "exo" && d.f !== "mode") {
    const b = d.j == null ? ED.blocks[+d.i] : ED.blocks[+d.i].items[+d.j], v = num(t.value, 0, 0, 100000);
    b[d.f] = ["sets", "rounds", "reps"].includes(d.f) ? Math.min(200, Math.round(v)) : v;
    $("ed-tot").textContent = edTotal(); if ($("met" + d.i)) $("met" + d.i).textContent = metNote(b);
  }
});
document.addEventListener("change", ev => {
  const t = ev.target, d = t.dataset;
  if (t.id === "impfile") { if (t.files[0]) t.files[0].text().then(previewImport); return; }
  if (t.id === "mv-file") {
    const f = t.files[0], id = mvEl.dataset.id; if (!f) return;
    if (!f.type.startsWith("video/")) return mvErr("Ce fichier n’est pas une vidéo"); if (f.size > 1e8) return mvErr("Vidéo trop lourde (100 Mo maximum)");
    vidPut([[id, f]]).then(() => { render(); openMove(id); }).catch(() => mvErr("Enregistrement impossible : place insuffisante sur l’appareil")); return;
  }
  if (t.id === "pg-exo") { PROG = { exo: t.value, m: PROG.m }; return render(); }
  if (t.id === "rn-mq" && RUN) { RUN.mq = t.checked; return persist(); }
  if (t.id === "rn-note" && RUN) { RUN.note = t.value; return persist(); }
  if (d.f && ED && (d.f === "exo" || d.f === "mode")) { const b = d.j == null ? ED.blocks[+d.i] : ED.blocks[+d.i].items[+d.j]; b[d.f] = t.value; if (d.f === "mode") { if (t.value === "reps" && !b.reps) b.reps = 10; if (t.value === "time" && !b.work) b.work = 40; render(); } else $("ed-tot").textContent = edTotal(); return; }
  if (d.set) { if (t.type === "checkbox") DB.settings[d.set] = t.checked; else { const m = migrate({ settings: Object.assign({}, DB.settings, { [d.set]: t.value }) }).settings; DB.settings[d.set] = m[d.set]; t.value = m[d.set]; } if (save()) toast("Réglage enregistré"); return; }
  if (d.pf) {
    const v = d.pf === "sex" ? t.value : parseFloat(t.value);
    if (d.pf !== "sex" && !(v >= +t.min && v <= +t.max)) { t.value = DB.profile[d.pf]; return toast("Valeur entre " + t.min + " et " + t.max); }
    DB.profile[d.pf] = v; DB.profile.set = true; $("pf-chips").innerHTML = rmrTxt(); if (save()) toast("Profil enregistré"); return;
  }
  if (d.exmet) { const e = findExo(d.exmet, DB), v = parseFloat(t.value); if (!(v >= 1 && v <= 25)) { t.value = e.met; return toast("MET entre 1 et 25"); } e.met = v; e.userMet = true; $("k10-" + e.id).textContent = k10(e); save(); }
});
document.addEventListener("pointermove", chartMove);
document.addEventListener("pointerdown", chartMove);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { if (RUN && !RUN.done) { wakeOn(); tick(); } else if (!RUN && !ED && TAB === "seances") render(); } else persist(); });
addEventListener("pagehide", persist);

render();
vdb("readonly", s => s.getAllKeys()).then(k => { VIDS = new Set(k); if (k.length && !RUN && !ED) render(); }).catch(() => {});
try { navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => {}); } catch (e) {}
/* Hors connexion. Tes autres applis à la même adresse vident tous les caches à leur mise à jour : on remet celui de Cadence s'il manque. */
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (had && !RUN && !ED) location.reload(); });
  navigator.serviceWorker.register("sw.js").then(() => navigator.serviceWorker.ready).then(r => r.active && r.active.postMessage("verifier-cache")).catch(() => {});
}
