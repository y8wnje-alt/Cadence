/* Tests des calculs : node tests.js */
const A = require("assert"), C = require("./core.js");
const D = C.defaults(), P = D.profile;
const near = (a, b, t) => A(Math.abs(a - b) <= (t || 1e-9), a + " != " + b);
const T = {
  "repos Mifflin : 10*75+6,25*175-5*35+5": () => near(C.rmr(P), 1673.75),
  "MET interpolé et borné": () => { near(C.metInterp(C.RUN_PTS, 9.66), 9.3); near(C.metInterp(C.RUN_PTS, 5), 8.5); near(C.metInterp(C.RUN_PTS, 20), 11); near(C.metInterp(C.RUN_PTS, undefined), 8.5); },
  "bloc tapis neuf : vitesses présentes": () => { const b = C.newBlock("tapis"); A(b.runKmh === 9 && b.walkKmh === 5.6); },
  "déroulé séance A : 8 tapis + 13 séries + 12 repos": () => { const s = C.buildSteps(D.sessions[0], D); A.equal(s.length, 33); A.equal(s.at(-1).phase, "work"); },
  "circuit : ordre et repos entre tours": () => { const s = C.buildSteps(D.sessions[2], D); A.deepEqual(s.map(x => x.exoId || x.dur), ["squat", 15, "pompe", 15, "gainage", 90, "squat", 15, "pompe", 15, "gainage", 90, "squat", 15, "pompe", 15, "gainage"]); },
  "durée estimée circuit : 3*(36+15+30+15+30)+2*90": () => A.equal(C.estimate(D.sessions[2], D).sec, 558),
  "série : calories selon les répétitions faites, passée = rien": () => {
    const st = { kind: "force", dur: null, reps: 10, load: 20, met: 5, exoId: "squat" };
    A.equal(C.logEntry(st, { reps: 6, load: 20 }).sec, 18); const k = C.logEntry(st, { reps: 10, load: 20, skipped: true }); A(!k.counted && k.sec === 0);
  },
  "exercice minuté passé trop tôt : temps gardé, série non comptée": () => { const e = C.logEntry({ kind: "force", dur: 40, met: 3, exoId: "gainage" }, { elapsed: 10 }); A(e.sec === 10 && !e.counted); },
  "calories de la séance : 5 MET, 30 s": () => { const r = C.summarize([C.logEntry({ kind: "force", dur: null, met: 5, exoId: "squat" }, { reps: 10, load: 0 })], 60, D); A.equal(r.kcal, Math.round(5 * 1673.75 / 24 * 30 / 3600)); A.equal(r.sec, 60); },
  "exemples exclus de l'historique, ancien historique conservé": () => { const m = C.migrate({ history: [{ id: "h1", example: true, date: "2026-10-12", sec: 9 }, { id: "h9", date: "2026-10-26", sec: 5, session: "x" }] }); A.deepEqual(m.history.map(h => h.id), ["h9"]); },
  "ancien bloc tapis sans vitesse réparé": () => { const m = C.migrate({ sessions: [{ id: "s", name: "n", blocks: [{ type: "tapis", rounds: 2, run: 60, walk: 60 }] }] }); A.equal(m.sessions[0].blocks[0].runKmh, 9); },
  "records et égalités": () => {
    const h = (d, l) => ({ id: d, date: d, detail: { squat: { name: "Squat", sets: 1, reps: l[0], vol: l[0] * l[1], maxLoad: l[1], list: [{ r: l[0], l: l[1], s: 30 }] } } });
    const H = [h("2026-01-01", [10, 20]), h("2026-01-08", [8, 25])];
    A.deepEqual([C.records(H).squat.best.l, C.records(H).squat.vol.v], [25, 200]);
    A.deepEqual(C.newRecords(H, h("x", [9, 25]).detail).map(r => r.type), ["best", "vol"]);
    A.equal(C.newRecords(H, h("x", [8, 25]).detail).length, 0); A.equal(C.newRecords([], h("x", [8, 25]).detail).length, 0);
  },
  "semaines : lundi, changement d'année": () => { A.equal(C.weekKey("2026-12-21"), "2026-12-21"); A.equal(C.weekKey("2027-01-03"), "2026-12-28"); },
  "série d'objectifs : semaine en cours non pénalisante": () => { const H = ["2026-12-07", "2026-12-09", "2026-12-14", "2026-12-20"].map(date => ({ date })); A.equal(C.goalStreak(H, 2, "2026-12-21"), 2); A.equal(C.goalStreak(H, 3, "2026-12-21"), 0); },
  "import : fusion sans perte ni doublon": () => {
    const L = C.defaults(); L.history = [{ id: "h1", date: "2026-01-01", detail: {} }]; L.sessions = [Object.assign({}, L.sessions[0])]; delete L.sessions[0].example;
    const src = { profile: Object.assign({}, P, { weight: 80, set: true }), sessions: [Object.assign({}, L.sessions[0], { name: "Modifiée" }), { id: "zz", name: "Neuve", blocks: [] }], history: [{ id: "h1", date: "2026-01-01" }, { id: "h2", date: "2026-01-02" }] };
    const r = C.mergeImport(L, src); A.deepEqual([r.stats.newS, r.stats.updS, r.stats.newH], [1, 1, 1]); A.equal(r.db.history.length, 2); A.equal(r.db.profile.weight, 80);
    const r2 = C.mergeImport(r.db, src); A.deepEqual([r2.stats.newS, r2.stats.updS, r2.stats.newH], [0, 0, 0]);
  },
  "import piégé neutralisé": () => { const s = C.cleanSession({ id: '"><img>', name: "x", blocks: [{ type: "force", reps: "<b>", exo: '"x' }] }); A(/^[\w-]+$/.test(s.id) && s.blocks[0].reps === 10 && /^[\w-]+$/.test(s.blocks[0].exo)); },
  "Mon quotidien : seul le sport change": () => { const o = { "2026-12-21": { batterie: "faible", note: "a", sport: "repos" }, "2026-12-20": { dos: "libre" } }, r = C.mqApply(o, "2026-12-21", "intense", 1800);
    A.deepEqual(r, { "2026-12-21": { batterie: "faible", note: "a", sport: "intense", sport_type: "renfo", sport_duree: "moyen" }, "2026-12-20": { dos: "libre" } }); A.equal(o["2026-12-21"].sport, "repos"); }
};
let ko = 0;
for (const [n, f] of Object.entries(T)) try { f(); console.log("ok  " + n); } catch (e) { ko++; console.log("KO  " + n + "\n    " + e.message); }
console.log(ko ? ko + " échec(s)" : Object.keys(T).length + " tests réussis"); process.exit(ko ? 1 : 0);
