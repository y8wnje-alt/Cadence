"use strict";
/* Cadence : calculs déterministes, sans affichage (testables avec Node : voir tests.js). */
const SEC_PER_REP = 3;     // durée estimée d'une répétition (calcul des calories)
const SEX_OFFSET = { H: 5, F: -161, N: -78 };   // constante de Mifflin-St Jeor ; N = moyenne des deux
/* MET selon la vitesse, d'après le Compendium 2024 (points : km/h, MET) */
const RUN_PTS = [[8.05, 8.5], [9.66, 9.3], [11.27, 11.0]];   // 5, 6, 7 mph : codes 12030, 12050, 12070
const WALK_PTS = [[5.63, 4.8], [6.44, 5.8], [7.24, 6.8]];    // 3,5 / 4,0 / 4,5 mph tapis plat : 17354, 17358, 17362

function uid(p) { return p + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 8); }

function defaultExercises() {
  const sq = "Squats, soulevé de terre, effort lent ou explosif", cal = "Callisthénie, effort modéré (pompes, tractions, fentes)",
    ren = "Renforcement, plusieurs exercices, 8 à 15 répétitions";
  return [
    { id: "run", name: "Course tapis", met: 9.3, kind: "cardio", code: "12030 à 12070", desc: "Course, MET selon la vitesse" },
    { id: "walk", name: "Marche tapis", met: 4.8, kind: "cardio", code: "17354 à 17362", desc: "Marche sur tapis plat, MET selon la vitesse" },
    { id: "squat", name: "Squat", met: 5.0, kind: "force", code: "02052", desc: sq },
    { id: "deadlift", name: "Soulevé de terre", met: 5.0, kind: "force", code: "02052", desc: sq },
    { id: "pompe", name: "Pompes", met: 3.8, kind: "force", code: "02022", desc: cal },
    { id: "fente", name: "Fentes", met: 3.8, kind: "force", code: "02022", desc: cal },
    { id: "traction", name: "Tractions", met: 3.8, kind: "force", code: "02022", desc: cal },
    { id: "burpees", name: "Burpees", met: 7.5, kind: "force", code: "02020", desc: "Callisthénie, effort vigoureux (burpees, corde…)" },
    { id: "rowing", name: "Rowing haltère", met: 3.5, kind: "force", code: "02054", desc: ren },
    { id: "dev", name: "Développé épaules", met: 3.5, kind: "force", code: "02054", desc: ren },
    { id: "curl", name: "Curl biceps", met: 3.5, kind: "force", code: "02054", desc: ren },
    { id: "gainage", name: "Gainage planche", met: 2.8, kind: "force", code: "02024", desc: "Callisthénie, effort léger (gainage, abdominaux)" }
  ];
}
function newBlock(type) {
  if (type === "tapis") return { id: uid("b"), type, rounds: 4, run: 60, walk: 60, runKmh: 9, walkKmh: 5.6 };
  if (type === "circuit") return { id: uid("b"), type, rounds: 3, restRound: 90, items: [newItem("squat"), newItem("pompe")] };
  return Object.assign({ id: uid("b"), type: "force", sets: 3 }, newItem("squat"), { rest: 60 });
}
function newItem(exo) { return { exo, mode: "reps", reps: 10, work: 40, rest: 15, load: 0 }; }

function exampleSessions() {
  return [
    { id: "s1", name: "Full body A", example: true, blocks: [
      { id: "b1", type: "tapis", rounds: 4, run: 60, walk: 60, runKmh: 9, walkKmh: 5.6 },
      { id: "b2", type: "force", exo: "squat", sets: 4, mode: "reps", reps: 10, work: 40, rest: 75, load: 20 },
      { id: "b3", type: "force", exo: "pompe", sets: 3, mode: "reps", reps: 12, work: 40, rest: 60, load: 0 },
      { id: "b4", type: "force", exo: "rowing", sets: 3, mode: "reps", reps: 12, work: 40, rest: 60, load: 14 },
      { id: "b5", type: "force", exo: "gainage", sets: 3, mode: "time", reps: 0, work: 45, rest: 45, load: 0 }] },
    { id: "s2", name: "Jambes & gainage", example: true, blocks: [
      { id: "b6", type: "tapis", rounds: 5, run: 45, walk: 45, runKmh: 9, walkKmh: 5.6 },
      { id: "b7", type: "force", exo: "fente", sets: 4, mode: "reps", reps: 10, work: 40, rest: 60, load: 10 },
      { id: "b8", type: "force", exo: "squat", sets: 3, mode: "reps", reps: 15, work: 40, rest: 60, load: 0 },
      { id: "b9", type: "force", exo: "gainage", sets: 4, mode: "time", reps: 0, work: 40, rest: 30, load: 0 }] },
    { id: "s3", name: "Circuit express", example: true, blocks: [
      { id: "b10", type: "circuit", rounds: 3, restRound: 90, items: [
        { exo: "squat", mode: "reps", reps: 12, work: 40, rest: 15, load: 0 },
        { exo: "pompe", mode: "reps", reps: 10, work: 40, rest: 15, load: 0 },
        { exo: "gainage", mode: "time", reps: 0, work: 30, rest: 15, load: 0 }] }] }
  ];
}
const DEF_SETTINGS = { voice: true, sound: true, vib: true, prep: 10, goal: 3, link: true, anim: true };
function defaults() {
  return { profile: { sex: "H", age: 35, height: 175, weight: 75, restMet: 2.0, set: false }, settings: Object.assign({}, DEF_SETTINGS),
    exercises: defaultExercises(), sessions: exampleSessions(), history: [], deleted: [] };
}

/* ---------- Nettoyage : tout ce qui vient du stockage ou d'un import passe ici ---------- */
function num(v, def, min, max) { v = typeof v === "number" ? v : parseFloat(v); if (!isFinite(v)) v = def; return Math.min(max == null ? 1e6 : max, Math.max(min == null ? 0 : min, v)); }
function cleanId(v, p) { return /^[\w-]{1,40}$/.test(String(v)) ? String(v) : uid(p); }
function str(v, n) { return String(v == null ? "" : v).slice(0, n || 200); }
function cleanItem(b) {
  return { exo: cleanId(b.exo, "x"), mode: b.mode === "time" ? "time" : "reps", reps: Math.round(num(b.reps, 10)), work: num(b.work, 40), rest: num(b.rest, 0), load: num(b.load, 0) };
}
function cleanSession(s) {
  const o = { id: cleanId(s.id, "s"), name: str(s.name || "Séance", 80), blocks: (Array.isArray(s.blocks) ? s.blocks : []).map(b => {
    const id = cleanId(b.id, "b");
    if (b.type === "tapis") return { id, type: "tapis", rounds: Math.round(num(b.rounds, 4, 0, 200)), run: num(b.run, 60), walk: num(b.walk, 60), runKmh: num(b.runKmh, 9, 0, 40) || 9, walkKmh: num(b.walkKmh, 5.6, 0, 15) || 5.6 };
    if (b.type === "circuit") return { id, type: "circuit", rounds: Math.round(num(b.rounds, 3, 0, 200)), restRound: num(b.restRound, 90), items: (Array.isArray(b.items) ? b.items : []).map(cleanItem) };
    return Object.assign({ id, type: "force", sets: Math.round(num(b.sets, 3, 0, 200)) }, cleanItem(b));
  }) };
  if (s.example) o.example = true;
  return o;
}
/* Vidéo YouTube d'un exercice : identifiant seul, début et fin en secondes (fin 0 = jusqu'au bout) */
function videoId(t) {
  const m = /^(?:https?:\/\/)?(?:(?:www\.|m\.)?youtube(?:-nocookie)?\.com\/(?:shorts\/|embed\/|watch\?(?:[^#\s]*&)?v=)|youtu\.be\/)([\w-]{11})(?![\w-])/.exec(String(t || "").trim());
  return m ? m[1] : null;
}
function secs(t) { t = String(t == null ? "" : t).trim(); if (!t) return 0; const m = /^(?:(\d{1,3}):)?(\d{1,4})$/.exec(t); return m && !(m[1] && +m[2] > 59) ? (+m[1] || 0) * 60 + +m[2] : NaN; }
function cleanVideo(v) {
  if (!v || !/^[\w-]{11}$/.test(v.id)) return null;
  const start = Math.round(num(v.start, 0, 0, 36000)), end = Math.round(num(v.end, 0, 0, 36000));
  return { id: v.id, start, end: end > start ? end : 0 };
}
function videoSrc(v) { return "https://www.youtube-nocookie.com/embed/" + v.id + "?autoplay=1&mute=1&playsinline=1&rel=0" + (v.start ? "&start=" + v.start : "") + (v.end ? "&end=" + v.end : ""); }
/* Vidéos d'un fichier importé : [identifiant, MP4 en base64], le reste est ignoré */
function cleanVids(o) {
  return Object.entries(o && typeof o === "object" ? o : {}).filter(([k, t]) => { try { return /^[\w-]{1,40}$/.test(k) && typeof t === "string" && t.length < 6e7 && atob(t.slice(0, 16)).slice(4, 8) === "ftyp" && /^[A-Za-z0-9+/]+={0,2}$/.test(t); } catch (e) { return false; } });
}
function cleanExercise(e) {
  const o = { id: cleanId(e.id, "x"), name: str(e.name || "Exercice", 60), met: num(e.met, 3.5, 1, 25), kind: e.kind === "cardio" ? "cardio" : "force" };
  if (e.code) o.code = str(e.code, 30);
  if (e.desc) o.desc = str(e.desc);
  if (e.userMet) o.userMet = true;
  const v = cleanVideo(e.video); if (v) o.video = v;
  return o;
}
function cleanHistory(h) {
  const o = { id: cleanId(h.id, "h"), date: /^\d{4}-\d{2}-\d{2}$/.test(h.date) ? h.date : "2000-01-01", ts: num(h.ts, 0, 0, 1e15), session: str(h.session, 80),
    sec: num(h.sec, 0), kcal: num(h.kcal, 0), net: h.net == null ? null : num(h.net, 0), rpe: num(h.rpe, 0, 0, 10), note: str(h.note, 2000), detail: {} };
  if (h.partial) o.partial = true;
  for (const [k, d] of Object.entries(h.detail || {})) {
    if (!/^[\w-]{1,40}$/.test(k) || !d) continue;
    o.detail[k] = { name: str(d.name, 60), sets: num(d.sets, 0), reps: num(d.reps, 0), vol: num(d.vol, 0), sec: num(d.sec, 0), maxLoad: num(d.maxLoad, 0), kcal: num(d.kcal, 0) };
    if (Array.isArray(d.list)) o.detail[k].list = d.list.map(x => ({ r: num(x.r, 0), l: num(x.l, 0), s: num(x.s, 0) }));
  }
  return o;
}
function migrate(d) {
  const def = defaults(), o = { deleted: Array.isArray(d.deleted) ? d.deleted.map(String) : [] };
  const p = Object.assign({}, def.profile, d.profile || {});
  o.profile = { sex: ["H", "F", "N"].includes(p.sex) ? p.sex : "N", age: num(p.age, 35, 14, 99), height: num(p.height, 175, 120, 230), weight: num(p.weight, 75, 30, 300), restMet: num(p.restMet, 2, 1, 3), set: !!p.set };
  const s = Object.assign({}, DEF_SETTINGS, d.settings || {});
  o.settings = { voice: !!s.voice, sound: !!s.sound, vib: !!s.vib, link: !!s.link, anim: !!s.anim, prep: num(s.prep, 10, 0, 60), goal: Math.round(num(s.goal, 3, 0, 14)) };
  o.exercises = (d.exercises || []).map(cleanExercise);
  for (const x of defaultExercises()) {
    const e = o.exercises.find(y => y.id === x.id);
    if (!e) { if (!o.deleted.includes(x.id)) o.exercises.push(x); }
    else if (!e.userMet) { e.met = x.met; e.code = x.code; e.desc = x.desc; }
  }
  o.sessions = (d.sessions || []).map(cleanSession);
  o.history = (d.history || []).filter(h => !h.example).map(cleanHistory);   // les séances d'exemple ne comptent plus
  return o;
}

/* ---------- Calories ---------- */
function metInterp(pts, v) {
  if (!(v > pts[0][0])) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (v <= pts[i][0]) {
    const a = pts[i - 1], b = pts[i];
    return a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]);
  }
  return pts[pts.length - 1][1];
}
/* Métabolisme de repos (Mifflin-St Jeor), kcal par jour */
function rmr(p) { return 10 * p.weight + 6.25 * p.height - 5 * p.age + SEX_OFFSET[p.sex]; }
function perMet(p) { return rmr(p) / 24; }   // kcal par heure pour 1 MET
function kcalFor(met, sec, p) { return met * perMet(p) * sec / 3600; }                       // repos inclus
function netFor(met, sec, p) { return Math.max(0, met - 1) * perMet(p) * sec / 3600; }       // au-dessus du repos

/* ---------- Déroulé d'une séance ---------- */
function findExo(id, D) { return D.exercises.find(e => e.id === id) || { id, name: "Exercice supprimé", met: 3.5 }; }
function kmh(v) { return String(v).replace(".", ","); }
function buildSteps(session, D) {
  const steps = [], restMet = D.profile.restMet;
  const work = (it, sub, bid) => {
    const e = findExo(it.exo, D), timed = it.mode === "time";
    steps.push({ phase: "work", kind: "force", label: e.name, sub, dur: timed ? it.work : null, estSec: timed ? it.work : it.reps * SEC_PER_REP,
      reps: timed ? 0 : it.reps, load: it.load, met: e.met, exoId: it.exo, bid });
  };
  const rest = (sec, sub) => { if (sec > 0) steps.push({ phase: "rest", kind: "repos", label: "Repos", sub, dur: sec, met: restMet }); };
  for (const b of session.blocks) {
    if (b.type === "tapis") {
      const rm = metInterp(RUN_PTS, b.runKmh), wm = metInterp(WALK_PTS, b.walkKmh);
      for (let r = 1; r <= b.rounds; r++) {
        if (b.run > 0) steps.push({ phase: "work", kind: "tapis", label: "Course tapis", sub: "Tour " + r + "/" + b.rounds + " · " + kmh(b.runKmh) + " km/h", dur: b.run, met: rm, exoId: "run" });
        if (b.walk > 0) steps.push({ phase: "rest", kind: "tapis", label: "Marche", sub: "Tour " + r + "/" + b.rounds + " · " + kmh(b.walkKmh) + " km/h", dur: b.walk, met: wm, exoId: "walk" });
      }
    } else if (b.type === "circuit") {
      for (let r = 1; r <= b.rounds; r++) b.items.forEach((it, k) => {
        work(it, "Tour " + r + "/" + b.rounds + " · exercice " + (k + 1) + "/" + b.items.length, b.id + "." + k);
        const last = k === b.items.length - 1;
        rest(last ? b.restRound : it.rest, last ? "Fin du tour " + r : "Circuit");
      });
    } else for (let s = 1; s <= b.sets; s++) { work(b, "Série " + s + "/" + b.sets, b.id); rest(b.rest, findExo(b.exo, D).name); }
  }
  while (steps.length && steps[steps.length - 1].kind === "repos") steps.pop();
  return steps;
}
function estimate(session, D) {
  let sec = 0, kcal = 0, net = 0;
  for (const st of buildSteps(session, D)) {
    const d = st.dur != null ? st.dur : st.estSec;
    sec += d; kcal += kcalFor(st.met, d, D.profile); net += netFor(st.met, d, D.profile);
  }
  return { sec, kcal: Math.round(kcal), net: Math.round(net) };
}

/* Ce qui a vraiment été fait dans une étape. actual : { elapsed, reps, load, skipped } */
function logEntry(st, actual) {
  const e = { kind: st.kind, exoId: st.exoId, met: st.met, sec: 0, reps: 0, load: st.load || 0, counted: false };
  if (st.kind === "prep") return e;
  if (st.kind === "force" && st.dur == null) {
    if (actual.skipped || !(actual.reps > 0)) return e;
    e.reps = actual.reps; e.load = actual.load; e.sec = actual.reps * SEC_PER_REP; e.counted = true;
  } else {
    e.sec = Math.max(0, actual.elapsed);
    e.counted = st.kind !== "repos" && e.sec >= Math.min(st.dur, Math.max(1, st.dur / 2));   // passée avant la moitié : le temps compte, pas la série
  }
  return e;
}
function aggregate(entries, D) {
  const out = {};
  for (const e of entries) {
    if (!e || !e.exoId || !e.counted) continue;
    const o = out[e.exoId] || (out[e.exoId] = { name: findExo(e.exoId, D).name, sets: 0, reps: 0, vol: 0, sec: 0, maxLoad: 0, kcal: 0, list: [] });
    o.sets++; o.reps += e.reps; o.vol += e.reps * e.load; o.sec += e.sec; o.maxLoad = Math.max(o.maxLoad, e.load); o.kcal += kcalFor(e.met, e.sec, D.profile);
    if (e.kind === "force") o.list.push({ r: e.reps, l: e.load, s: Math.round(e.sec) });
  }
  for (const o of Object.values(out)) { o.sec = Math.round(o.sec); o.kcal = Math.round(o.kcal); o.vol = Math.round(o.vol * 10) / 10; if (!o.list.length) delete o.list; }
  return out;
}
function summarize(log, activeSec, D) {
  const l = log.filter(Boolean), sum = f => Math.round(l.reduce((a, e) => a + f(e.met, e.sec, D.profile), 0));
  return { sec: Math.round(activeSec), kcal: sum(kcalFor), net: sum(netFor), detail: aggregate(l, D) };
}

/* ---------- Historique, records ---------- */
function sortHistory(h) { return h.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.ts || 0) - (b.ts || 0)); }
function lastTime(history, exoId) {
  const h = sortHistory(history).reverse().find(x => x.detail && x.detail[exoId]);
  return h ? { date: h.date, d: h.detail[exoId] } : null;
}
function better(a, b) { return !b || a.l > b.l || (a.l === b.l && a.r > b.r); }
/* Records par exercice : meilleure série (charge, puis répétitions), volume d'une séance, plus longue tenue */
function records(history) {
  const R = {};
  for (const h of sortHistory(history)) for (const [id, d] of Object.entries(h.detail || {})) {
    if (id === "run" || id === "walk") continue;
    const o = R[id] || (R[id] = { name: d.name, best: null, vol: null, hold: null });
    for (const s of d.list || []) {
      if (s.r > 0) { if (better(s, o.best)) o.best = { r: s.r, l: s.l, date: h.date }; }
      else if (s.s > 0 && (!o.hold || s.s > o.hold.s)) o.hold = { s: s.s, date: h.date };
    }
    if (!d.list && d.maxLoad > 0 && (!o.best || d.maxLoad > o.best.l)) o.best = { r: 0, l: d.maxLoad, date: h.date };
    if (d.vol > 0 && (!o.vol || d.vol > o.vol.v)) o.vol = { v: d.vol, date: h.date };
  }
  return R;
}
/* Records battus par une séance, comparée à l'historique d'avant (une première fois n'est pas un record) */
function newRecords(history, detail) {
  const before = records(history), after = records([{ date: "9999-12-31", detail }]), out = [];
  for (const [id, a] of Object.entries(after)) {
    const b = before[id];
    if (!b) continue;
    if (a.best && b.best && better(a.best, b.best)) out.push({ id, name: a.name, type: "best", val: a.best });
    if (a.hold && b.hold && a.hold.s > b.hold.s) out.push({ id, name: a.name, type: "hold", val: a.hold });
    if (a.vol && b.vol && a.vol.v > b.vol.v) out.push({ id, name: a.name, type: "vol", val: a.vol });
  }
  return out;
}

/* ---------- Dates, semaines, objectif ---------- */
function isoOf(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function addDays(iso, n) { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return isoOf(d); }
function weekKey(iso) { return addDays(iso, -((new Date(iso + "T12:00:00").getDay() + 6) % 7)); }
/* Semaines consécutives avec l'objectif atteint. La semaine en cours s'ajoute si elle est atteinte, sans casser la série sinon. */
function goalStreak(history, goal, today) {
  if (!goal) return 0;
  const n = {};
  for (const h of history) { const k = weekKey(h.date); n[k] = (n[k] || 0) + 1; }
  let k = weekKey(today), s = (n[k] || 0) >= goal ? 1 : 0;
  for (k = addDays(k, -7); (n[k] || 0) >= goal; k = addDays(k, -7)) s++;
  return s;
}

/* ---------- Import : fusion, rien n'est supprimé ---------- */
function sameSession(a, b) { return a.name === b.name && JSON.stringify(a.blocks) === JSON.stringify(b.blocks); }
function mergeImport(D, src) {
  const out = JSON.parse(JSON.stringify(D)), st = { newS: 0, updS: 0, newH: 0, newE: 0, profile: false };
  for (const e of (src.exercises || []).map(cleanExercise)) {
    const i = out.exercises.findIndex(x => x.id === e.id);
    if (i < 0) { out.exercises.push(e); st.newE++; out.deleted = out.deleted.filter(x => x !== e.id); }
    else if (e.userMet || !defaultExercises().some(x => x.id === e.id)) out.exercises[i] = Object.assign({}, out.exercises[i].video ? { video: out.exercises[i].video } : {}, e);
    else if (e.video && !out.exercises[i].video) out.exercises[i].video = e.video;
  }
  for (const s of (src.sessions || []).map(cleanSession)) {
    const i = out.sessions.findIndex(x => x.id === s.id);
    if (i < 0) { out.sessions.push(s); st.newS++; }
    else if (!sameSession(out.sessions[i], s)) { out.sessions[i] = s; st.updS++; }
  }
  for (const h of (src.history || []).filter(h => !h.example).map(cleanHistory)) if (!out.history.some(x => x.id === h.id)) { out.history.push(h); st.newH++; }
  if (src.profile && src.profile.set && !out.profile.set) { out.profile = Object.assign({}, out.profile, src.profile); st.profile = true; }
  return { db: migrate(out), stats: st };
}

/* ---------- Lien avec « Mon quotidien » (même adresse GitHub = même stockage sur le téléphone) ---------- */
const MQ_KEY = "suivi_quotidien_v1";
const MQ_LABELS = { batterie: ["Batterie", { vide: "vide", faible: "faible", correcte: "correcte", pleine: "pleine" }], sommeil: ["Sommeil", { agite: "agité", moyen: "moyen", paisible: "paisible" }],
  cervicales: ["Cervicales", { libre: "libres", tension: "tension", douleur: "douleur" }], dos: ["Bas du dos", { libre: "libre", tension: "tension", douleur: "douleur" }], sante: ["Santé", { forme: "en forme", mou: "coup de mou", malade: "malade" }] };
function mqSummary(entry) {
  if (!entry) return [];
  return Object.keys(MQ_LABELS).filter(k => MQ_LABELS[k][1][entry[k]]).map(k => MQ_LABELS[k][0] + " : " + MQ_LABELS[k][1][entry[k]]);
}
function mqDuration(sec) { return sec < 1800 ? "court" : sec <= 3600 ? "moyen" : "long"; }
/* Écrit uniquement sport, sport_type et sport_duree dans la journée ; tout le reste est conservé. */
function mqApply(all, date, intensity, totalSec) {
  const d = Object.assign({}, all);
  d[date] = Object.assign({}, d[date], { sport: intensity === "doux" ? "doux" : "intense", sport_type: "renfo", sport_duree: mqDuration(totalSec) });
  return d;
}

if (typeof module !== "undefined") module.exports = { defaults, exampleSessions, migrate, metInterp, RUN_PTS, WALK_PTS, rmr, buildSteps, estimate, logEntry, aggregate, summarize, records, newRecords, lastTime,
  weekKey, goalStreak, mergeImport, mqSummary, mqApply, mqDuration, newBlock, cleanSession, sortHistory, videoId, secs, cleanVideo, videoSrc, cleanVids };
