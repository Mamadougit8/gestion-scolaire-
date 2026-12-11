var CL = [], FR = {};
function MAof(c) { return S.mc[c] || {}; }

var TABS = [
  ["home", "Tableau de bord"],
  ["eleves", "Élèves"],
  ["cartes", "Cartes scolaires"],
  ["ens", "Enseignants"],
  ["mat", "Matières et filières"],
  ["edt", "Emploi du temps"],
  ["notes", "Notes"],
  ["bulletin", "Bulletins"],
  ["res", "Admis et redoublants"],
  ["paie", "Paiements"],
  ["abs", "Absences"],
  ["adm", "Administration"]
];

var tab = "home", ui = { cl: "", mat: "", t: 1, el: "", date: new Date().toISOString().slice(0, 10), fcl: "", pcl: "" };
var S = {
  classes: [], mat: [], mc: {}, eleves: [], ens: [], paie: [],
  notes: {}, abs: {}, appel: {}, dec: {}, edt: {}, trash: [],
  ecole: "", an: "", dir: "", pe: 2
};
var snap = {}, CSRF = "", USERS = [], ME = 0, tmr = null, busy = false, dirty = false;

function nid() { return Date.now() * 1000 + Math.floor(Math.random() * 1000); }
function ob(x) { return Array.isArray(x) ? {} : (x || {}); }

function ind(m, e) {
  var d = document.getElementById("ind");
  if (!m) { d.style.display = "none"; return; }
  d.style.display = "block";
  d.style.borderColor = e ? "var(--bad)" : "var(--line)";
  d.innerHTML = e ? esc(m) + ' <a href="#" onclick="location.reload();return false">Recharger</a>' : esc(m);
}

function api(a, d) {
  d = d || {};
  d.a = a;
  return fetch("api/api.php", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "X-CSRF": CSRF },
    body: JSON.stringify(d)
  }).then(function(r) {
    return r.json().then(function(j) {
      if (!r.ok) {
        var e = new Error(j.err || "Erreur du serveur");
        e.code = r.status;
        throw e;
      }
      return j;
    }, function() {
      throw new Error("Réponse invalide du serveur : vérifiez qu’Apache et MySQL sont démarrés dans XAMPP.");
    });
  });
}

function flat() {
  var F = { cfg: {}, classes: {}, mat: {}, mc: {}, eleves: {}, ens: {}, aff: {}, paie: {}, notes: {}, abs: {}, appel: {}, dec: {}, cren: {}, edt: {} }, c, k;
  ["ecole", "an", "dir", "pe"].forEach(function(x) { if (S[x] !== undefined && S[x] !== "") F.cfg[x] = S[x]; });
  S.classes.forEach(function(x) { F.classes[x.id] = { nom: x.nom, frais: x.frais }; });
  S.mat.forEach(function(m) { F.mat[m] = 1; });
  for (c in S.mc) for (k in S.mc[c]) F.mc[c + "|" + k] = S.mc[c][k];
  S.eleves.forEach(function(e) { F.eleves[e.id] = e; });
  S.ens.forEach(function(t) { F.ens[t.id] = { nom: t.nom, mat: t.mat, tel: t.tel || "" }; t.cl.forEach(function(x) { F.aff[t.id + "|" + x] = 1; }); });
  S.paie.forEach(function(p) { F.paie[p.id] = p; });
  Object.assign(F.notes, S.notes);
  Object.assign(F.abs, S.abs);
  Object.assign(F.appel, S.appel);
  Object.assign(F.dec, S.dec);
  for (c in S.edt) {
    S.edt[c].sl.forEach(function(l, i) { F.cren[c + "|" + i] = l; });
    for (k in S.edt[c].c) F.edt[c + "|" + k] = S.edt[c].c[k];
  }
  return JSON.parse(JSON.stringify(F));
}

function unflat(F, tr) {
  var c, k, p;
  S = {
    ecole: F.cfg.ecole || "", an: F.cfg.an || "", dir: F.cfg.dir || "", pe: F.cfg.pe ? +F.cfg.pe : 2,
    classes: [], mat: [], mc: {}, eleves: [], ens: [], paie: [],
    notes: ob(F.notes), abs: ob(F.abs), appel: ob(F.appel), dec: ob(F.dec), edt: {}, trash: tr || []
  };
  F.classes = ob(F.classes);
  for (k in F.classes) S.classes.push({ id: +k, nom: F.classes[k].nom, frais: +F.classes[k].frais });
  F.mat = ob(F.mat);
  for (k in F.mat) S.mat.push(k);
  F.mc = ob(F.mc);
  for (k in F.mc) { p = k.split("|"); (S.mc[p[0]] = S.mc[p[0]] || {})[p[1]] = +F.mc[k]; }
  F.eleves = ob(F.eleves);
  for (k in F.eleves) S.eleves.push(F.eleves[k]);
  S.eleves.sort(function(a, b) { return a.nom.localeCompare(b.nom); });
  F.ens = ob(F.ens);
  for (k in F.ens) S.ens.push({ id: +k, nom: F.ens[k].nom, mat: F.ens[k].mat, tel: F.ens[k].tel, cl: [] });
  F.aff = ob(F.aff);
  for (k in F.aff) { p = k.split("|"); S.ens.forEach(function(t) { if (t.id == p[0]) t.cl.push(p[1]); }); }
  F.paie = ob(F.paie);
  for (k in F.paie) S.paie.push(F.paie[k]);
  F.cren = ob(F.cren);
  for (k in F.cren) { p = k.split("|"); c = S.edt[p[0]] = S.edt[p[0]] || { sl: [], c: {} }; c.sl[+p[1]] = F.cren[k]; }
  F.edt = ob(F.edt);
  for (k in F.edt) { p = k.split("|"); c = S.edt[p[0]] = S.edt[p[0]] || { sl: [], c: {} }; c.c[p[1] + "|" + p[2]] = F.edt[k]; }
}

function diff(a, b) {
  var ops = [], t, k, A, B;
  for (t in b) {
    A = a[t] || {};
    B = b[t];
    for (k in B) if (!(k in A) || JSON.stringify(A[k]) !== JSON.stringify(B[k])) ops.push({ t: t, op: "set", k: k, v: B[k] });
    for (k in A) if (!(k in B)) ops.push({ t: t, op: "del", k: k });
  }
  return ops;
}

function sync() {
  if (busy) return new Promise(function(r) { setTimeout(function() { r(sync()); }, 200); });
  var f = flat(), ops = diff(snap, f);
  if (!ops.length) { dirty = false; ind(""); return Promise.resolve(); }
  busy = true;
  return api("sync", { ops: ops }).then(function() {
    snap = f; busy = false; dirty = false;
    ind("Enregistré ✓");
    setTimeout(function() { if (!dirty) ind(""); }, 1500);
  }).catch(function(e) {
    busy = false;
    if (e.code == 401) { location.reload(); return; }
    ind("Non enregistré : " + e.message, 1);
    throw e;
  });
}

function save() {
  dirty = true;
  clearTimeout(tmr);
  tmr = setTimeout(function() { sync().catch(function() {}); }, 400);
  ind("Enregistrement…");
}

function fl() {
  clearTimeout(tmr);
  return sync();
}

function boot() {
  api("status").then(function(s) {
    CSRF = s.csrf;
    if (s.user) load();
    else lg(s.setup);
  }).catch(function(e) {
    document.getElementById("main").innerHTML = '<p class=bad>' + esc(e.message) + '</p>';
  });
}

function load() {
  return api("load").then(function(r) {
    unflat(r.F, r.trash);
    USERS = r.users;
    ME = r.me;
    snap = flat();
    document.getElementById("lg").style.display = "none";
    draw();
  }).catch(function(e) {
    document.getElementById("main").innerHTML = '<p class=bad>' + esc(e.message) + '</p>';
  });
}

function lg(setup) {
  document.getElementById("lg").style.display = "block";
  document.getElementById("lgt").textContent = setup ? "Première utilisation : créez le compte administrateur." : "Connectez-vous pour continuer.";
  document.getElementById("lgf").innerHTML =
    (setup ? '<label>Votre nom<input id=ln></label>' : '') +
    '<label>Identifiant<input id=li autocomplete=username></label>' +
    '<label>Mot de passe' + (setup ? ' (8 caractères minimum)' : '') + '<input id=lp type=password autocomplete="' + (setup ? 'new-password' : 'current-password') + '"></label>' +
    '<button class=btn onclick="lgo(' + (setup ? 1 : 0) + ')">' + (setup ? 'Créer le compte' : 'Se connecter') + '</button>';
}

function lgo(setup) {
  var v = function(i) { var x = document.getElementById(i); return x ? x.value : ""; };
  document.getElementById("lge").textContent = "";
  api(setup ? "setup" : "login", { nom: v("ln"), id: v("li"), pw: v("lp") }).then(function(r) {
    CSRF = r.csrf;
    load();
  }).catch(function(e) {
    document.getElementById("lge").textContent = e.message;
  });
}

function deco() {
  fl().catch(function() {}).then(function() {
    api("logout").then(function() { location.reload(); });
  });
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, function(c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
  });
}

function cyc(c) { return "2nd cycle"; }
function opts(a, v) { return a.map(function(x) { return "<option" + (x == v ? " selected" : "") + ">" + x + "</option>"; }).join(""); }

function moy(id, t) {
  var e = S.eleves.filter(function(x) { return x.id == id; })[0], M = MAof(e ? e.cl : CL[0]), s = 0, c = 0;
  for (var m in M) { var v = nm(id, m, t); if (v !== null) { s += v * M[m]; c += M[m]; } }
  return c ? s / c : null;
}

function f(x) { return x === null ? "–" : x.toFixed(2).replace(".", ","); }
function mention(m) { return m === null ? "" : m >= 16 ? "Très bien" : m >= 14 ? "Bien" : m >= 12 ? "Assez bien" : m >= 10 ? "Passable" : "Insuffisant"; }
function cls(m) { return m === null ? "mut" : m >= 10 ? "ok" : "bad"; }
function inCl(c) { return S.eleves.filter(function(e) { return e.cl == c; }); }
function go(t) { tab = t; draw(); }

function draw() {
  CL = S.classes.map(function(c) { return c.nom; });
  FR = {};
  S.classes.forEach(function(c) { FR[c.nom] = c.frais; });
  if (CL.indexOf(ui.cl) < 0) ui.cl = CL[0] || "";
  if (CL.indexOf(ui.pcl) < 0) ui.pcl = CL[0] || "";
  document.getElementById("nav").innerHTML = TABS.map(function(t) {
    return '<button aria-current="' + (t[0] == tab) + '" onclick="go(\'' + t[0] + '\')">' + t[1] + "</button>";
  }).join("");
  document.getElementById("main").innerHTML = V[tab]();
}

var V = {
  home: function() {
    var n = S.eleves.length;
    var rows = CL.map(function(c) {
      var l = inCl(c), m = l.map(function(e) { return moy(e.id, ui.t); }).filter(function(x) { return x !== null; }), a = m.length ? m.reduce(function(x, y) { return x + y; }) / m.length : null;
      return "<tr><td>" + c + '</td><td class="mut">' + cyc(c) + "</td><td>" + l.length + '</td><td class="' + cls(a) + '">' + f(a) + "</td></tr>";
    }).join("");
    return '<div class="stats"><div class="stat hi"><b>' + n + "</b><span>élèves inscrits</span></div><div class=stat><b>" + CL.length + "</b><span>classes et filières</span></div><div class=stat><b>" + S.ens.length + "</b><span>enseignants</span></div><div class=stat><b class=ok>" + S.eleves.filter(function(e) { return dec(e) == "Admis"; }).length + "</b><span>admis</span></div><div class=stat><b class=bad>" + S.eleves.filter(function(e) { return dec(e) == "Redouble"; }).length + "</b><span>redoublants</span></div><div class=stat><b class=bad>" + S.trash.length + "</b><span>dans la corbeille</span></div></div>" + pres() + sxs() + trashV() +
      '<div class=row><h2>Moyennes par classe</h2><label>Trimestre<select onchange="ui.t=+this.value;draw()">' + opts([1, 2, 3], ui.t) + '</select></label></div><div class=wrap><table><tr><th>Classe</th><th>Niveau</th><th>Effectif</th><th>Moyenne /20</th></tr>' + rows + "</table></div>";
  },
  ens: function() {
    return '<h2>Enseignants</h2><div class=row><label>Nom complet<input id=tn placeholder="Prénom Nom"></label><label>Matière<select id=tm>' + opts(["Mathématiques", "Français", "Physique-Chimie", "SVT", "Histoire-Géo", "Anglais", "EPS", "Philosophie", "Économie"], "") + '</select></label><label>Téléphone<input id=tt type=tel></label></div><div class=row><fieldset style="border:1px solid var(--line);border-radius:6px"><legend class=mut>Classes enseignées</legend>' + CL.map(function(c) { return '<label style="flex-direction:row;align-items:center;display:inline-flex;margin:2px 10px 2px 0;color:var(--ink)"><input type=checkbox class=tc value="' + c + '" style="min-height:0"> ' + c + "</label>"; }).join("") + '</fieldset><button class=btn onclick="addT()">Ajouter l’enseignant</button></div>' +
      (S.ens.length ? '<div class=wrap><table><tr><th>Nom</th><th>Matière</th><th>Classes</th><th>Téléphone</th><th></th></tr>' + S.ens.map(function(t) { return "<tr><td>" + esc(t.nom) + "</td><td>" + t.mat + '</td><td class=mut>' + (t.cl.join(", ") || "–") + "</td><td>" + esc(t.tel || "–") + '</td><td><button class="btn ghost" onclick="delT(\'' + t.id + '\')">Retirer</button></td></tr>'; }).join("") + "</table></div>" : '<p class=mut>Aucun enseignant enregistré.</p>');
  },
  res: function() {
    var l = inCl(ui.cl), c = l.map(dec), ad = c.filter(function(x) { return x == "Admis"; }).length, rd = c.filter(function(x) { return x == "Redouble"; }).length;
    return '<h2>Admis et redoublants</h2><div class=row><label>Classe<select onchange="ui.cl=this.value;draw()">' + opts(CL, ui.cl) + '</select></label></div><div class=stats><div class="stat hi"><b class=ok>' + ad + '</b><span>admis</span></div><div class=stat><b class=bad>' + rd + '</b><span>redoublants</span></div><div class=stat><b>' + (ad + rd ? Math.round(ad * 100 / (ad + rd)) + " %" : "–") + '</b><span>taux de réussite</span></div></div>' +
      (l.length ? '<div class=wrap><table><tr><th>Élève</th><th>T1</th><th>T2</th><th>T3</th><th>Moy. annuelle</th><th>Décision</th></tr>' + l.map(function(e) { var a = an(e), au = a === null ? "–" : a >= 10 ? "Admis" : "Redouble"; return "<tr><td>" + esc(e.nom) + "</td>" + [1, 2, 3].map(function(t) { return "<td>" + f(moy(e.id, t)) + "</td>"; }).join("") + '<td class="' + cls(a) + '">' + f(a) + '</td><td><select onchange="setD(\'' + e.id + '\',this.value)" aria-label="Décision pour ' + esc(e.nom) + '"><option value="">Auto : ' + au + '</option><option' + (S.dec[e.id] == "Admis" ? " selected" : "") + '>Admis</option><option' + (S.dec[e.id] == "Redouble" ? " selected" : "") + '>Redouble</option></select></td></tr>'; }).join("") + '</table></div><p class=mut>La décision automatique est « Admis » si la moyenne annuelle (moyenne des trimestres) est d’au moins 10/20. Vous pouvez la modifier élève par élève.</p>' : '<p class=mut>Aucun élève dans cette classe.</p>');
  },
  adm: function() {
    var tc = S.paie.reduce(function(a, p) { return a + p.m; }, 0);
    return '<h2>Administration</h2><div class=row><label>Nom de l’école<input value="' + esc(S.ecole || "") + '" onchange="setF(\'ecole\',this.value)"></label><label>Année scolaire<input value="' + esc(S.an || "") + '" placeholder="2026-2027" onchange="setF(\'an\',this.value)"></label><label>Directeur / Directrice<input value="' + esc(S.dir || "") + '" onchange="setF(\'dir\',this.value)"></label><label>Poids de la note d’examen<input type=number min=1 step=0.5 value="' + (S.pe || 2) + '" onchange="S.pe=Math.max(1,parseFloat(this.value)||2);save()"></label></div><div class=stats><div class="stat hi"><b>' + S.eleves.length + '</b><span>élèves</span></div><div class=stat><b>' + S.ens.length + '</b><span>enseignants</span></div><div class=stat><b style="font-size:1.4rem">' + fc(tc) + '</b><span>scolarité encaissée</span></div></div>' + usersV() + '<div class=row><button class="btn ghost" style="color:var(--ink)" onclick="deco()">Se déconnecter</button></div>';
  },
  cartes: function() {
    var l = inCl(ui.cl);
    return '<h2>Cartes scolaires</h2><div class=row><label>Classe<select onchange="ui.cl=this.value;draw()">' + opts(CL, ui.cl) + '</select></label><button class=btn onclick="printB(0)">Imprimer les cartes</button></div>' + (l.length ? '<div class=cards>' + l.map(function(e) { return cs(e, 1); }).join("") + "</div>" : '<p class=mut>Aucun élève dans cette classe.</p>') + '<div class=row><span class=mut>Les cartes se remplissent avec la fiche de chaque élève (onglet Élèves). Cliquez sur « Ajouter la photo » sous chaque carte (photo prise avec le téléphone ou importée) : elle est réduite automatiquement.</span></div>';
  },
  mat: function() {
    return '<h2>Matières, classes et filières</h2><p class=mut>Une case vide veut dire que la matière n’est pas enseignée dans cette classe.</p><div class=wrap><table><tr><th>Matière</th>' + CL.map(function(c) { return "<th>" + esc(c) + "</th>"; }).join("") + '<th></th></tr>' + S.mat.map(function(m, i) { return "<tr><td>" + esc(m) + "</td>" + CL.map(function(c, j) { var v = (S.mc[c] || {})[m]; return '<td><input type=number min=0.5 step=0.5 value="' + (v === undefined ? "" : v) + '" onchange="mcS(' + j + ',' + i + ',this.value)" aria-label="Coefficient ' + esc(m) + ' ' + esc(c) + '"></td>'; }).join("") + '<td><button class="btn ghost" onclick="mcD(' + i + ')">Retirer</button></td></tr>'; }).join("") + '<tr><th>Frais (FCFA)</th>' + CL.map(function(c, j) { return '<td><input type=number min=0 step=500 style="width:96px" value="' + FR[c] + '" onchange="fS(' + j + ',this.value)"></td>'; }).join("") + '<td></td></tr></table></div>' +
      '<div class=row><label>Nouvelle matière<input id=mn placeholder="Ex. Éducation civique"></label><button class=btn onclick="mcA()">Ajouter la matière</button></div>' +
      '<h2 style="margin-top:28px">Nouvelle classe ou filière</h2><div class=row><label>Nom<input id=cn placeholder="Ex. 7e B"></label><label>Frais de scolarité (FCFA)<input id=cf type=number min=0 step=500 value=0></label><label>Copier les matières de<select id=cc><option value="">— aucune —</option>' + opts(CL, "") + '</select></label><button class=btn onclick="clA()">Ajouter la classe</button></div>' +
      (CL.length ? '<div class=row><label>Retirer une classe<select id=cd>' + opts(CL, "") + '</select></label><button class="btn ghost" onclick="clD()">Retirer</button></div>' : "") +
      '<p class=mut>Tout ce que vous retirez va dans la corbeille du tableau de bord : vous pouvez le restaurer.</p>';
  },
  edt: function() {
    var E = ed(ui.cl), Ms = Object.keys(MAof(ui.cl));
    return '<h2>Emploi du temps</h2><div class=row><label>Classe<select onchange="ui.cl=this.value;draw()">' + opts(CL, ui.cl) + '</select></label><button class=btn onclick="edA()">Ajouter un créneau</button><button class="btn ghost" style="color:var(--ink)" onclick="edR()">Retirer le dernier créneau</button></div><div class=wrap><table><tr><th>Horaire</th>' + DJ.map(function(d) { return "<th>" + d + "</th>"; }).join("") + "</tr>" + E.sl.map(function(s, i) { return '<tr><td><input value="' + esc(s) + '" style="width:130px" onchange="edL(' + i + ',this.value)" aria-label="Horaire"></td>' + DJ.map(function(d, j) { var m = E.c[j + "|" + i] || ""; return '<td><select onchange="edC(' + j + ',' + i + ',this.value)"><option value="">–</option>' + Ms.map(function(x) { return "<option" + (x == m ? " selected" : "") + ">" + x + "</option>"; }).join("") + '</select><div class=mut style="font-size:.8rem">' + esc(tn(ui.cl, m)) + "</div></td>"; }).join("") + "</tr>"; }).join("") + '</table></div><p class=mut>L’enseignant s’affiche seul s’il est affecté à cette classe et à cette matière (onglet Enseignants). Les horaires sont modifiables.</p>';
  },
  eleves: function() {
    var l = S.eleves.filter(function(e) { return !ui.fcl || e.cl == ui.fcl; });
    return ef() +
      '<div class=row><h2>Liste (' + l.length + ')</h2><label>Filtrer<select onchange="ui.fcl=this.value;draw()"><option value="">Toutes les classes</option>' + opts(CL, ui.fcl) + '</select></label></div>' +
      (l.length ? '<div class=wrap><table><tr><th>Nom</th><th>Matricule</th><th>Sexe</th><th>Classe</th><th>Parent / tuteur</th><th>Téléphone</th><th></th></tr>' + l.map(function(e) { return "<tr><td>" + esc(e.nom) + "</td><td>" + esc(e.mat || "–") + "</td><td>" + (e.sx || "–") + "</td><td>" + e.cl + "</td><td>" + esc(e.pa || "–") + "</td><td>" + esc(e.tel || "–") + '</td><td><button class="btn ghost" style="color:var(--pri)" onclick="ui.eid=\'' + e.id + '\';draw();window.scrollTo(0,0)">Modifier</button> <button class="btn ghost" onclick="delE(\'' + e.id + '\')">Retirer</button></td></tr>'; }).join("") + "</table></div>" : '<p class=mut>Aucun élève dans cette classe. Ajoutez-en avec le formulaire ci-dessus.</p>');
  },
  notes: function() {
    var l = inCl(ui.cl), M = MAof(ui.cl), Ms = Object.keys(M);
    return '<h2>Saisir les notes</h2><div class=row><label>Classe<select onchange="ui.cl=this.value;draw()">' + opts(CL, ui.cl) + '</select></label><label>Trimestre<select onchange="ui.t=+this.value;draw()">' + opts([1, 2, 3], ui.t) + '</select></label></div>' +
      (l.length ? '<div class=wrap><table><tr><th rowspan=2>Élève</th>' + Ms.map(function(m) { return '<th colspan=2 style="text-align:center;border-left:1px solid var(--line)">' + m + ' <span class=mut>(coef. ' + M[m] + ')</span></th>'; }).join("") + '<th rowspan=2>Moy. générale</th></tr><tr>' + Ms.map(function() { return '<th style="border-left:1px solid var(--line)">Classe</th><th>Examen</th>'; }).join("") + '</tr>' + l.map(function(e) { var g = moy(e.id, ui.t); return "<tr><td>" + esc(e.nom) + "</td>" + Ms.map(function(m) { var b = e.id + "|" + m + "|" + ui.t; return '<td style="border-left:1px solid var(--line)">' + ni(e.id, m, "c", S.notes[b + "|c"]) + "</td><td>" + ni(e.id, m, "e", S.notes[b + "|e"]) + "</td>"; }).join("") + '<td id="g' + e.id + '" class="' + cls(g) + '">' + f(g) + "</td></tr>"; }).join("") + "</table></div><p class=mut>Moyenne de la matière = (note de classe + " + (S.pe || 2) + " × note d’examen) ÷ " + (1 + (S.pe || 2)) + ". Le poids se règle dans Administration.</p>" : '<p class=mut>Aucun élève dans cette classe. Inscrivez-en d’abord dans l’onglet Élèves.</p>');
  },
  bulletin: function() {
    var l = inCl(ui.cl);
    if (!l.some(function(e) { return e.id == ui.el; })) ui.el = l.length ? l[0].id : "";
    var e = l.filter(function(x) { return x.id == ui.el; })[0];
    var h = '<h2>Bulletin</h2><div class=row><label>École<input value="' + esc(S.ecole || "") + '" placeholder="Nom de l’école" onchange="S.ecole=this.value;save()"></label><label>Classe<select onchange="ui.cl=this.value;draw()">' + opts(CL, ui.cl) + '</select></label><label>Élève<select onchange="ui.el=this.value;draw()">' + l.map(function(x) { return "<option value=" + x.id + (x.id == ui.el ? " selected" : "") + ">" + esc(x.nom) + "</option>"; }).join("") + '</select></label><label>Trimestre<select onchange="ui.t=+this.value;draw()">' + opts([1, 2, 3], ui.t) + "</select></label></div>";
    if (!e) return h + '<p class=mut>Aucun élève dans cette classe.</p>';
    return h + '<div class=row><button class=btn onclick="printB(0)">Imprimer ce bulletin</button><button class=btn onclick="printB(1)">Imprimer toute la classe</button></div><div class=one>' + bl(e) + '</div><div class=pall>' + l.map(bl).join("") + '</div>';
  },
  paie: function() {
    var l = inCl(ui.pcl), ids = l.map(function(e) { return e.id; }), P = S.paie.filter(function(p) { return ids.indexOf(p.el) >= 0; });
    var sm = function(md) { return P.filter(function(p) { return !md || p.mode == md; }).reduce(function(a, p) { return a + p.m; }, 0); };
    var pd = function(id) { return S.paie.filter(function(p) { return p.el == id; }).reduce(function(a, p) { return a + p.m; }, 0); };
    var rest = l.reduce(function(a, e) { return a + Math.max(0, FR[e.cl] - pd(e.id)); }, 0);
    return rc() + '<h2>Paiements de scolarité (2nd cycle)</h2><p class=mut>Frais de scolarité : ' + fc(FR[ui.pcl]) + ' par élève</p><div class=row><label>Classe<select onchange="ui.pcl=this.value;draw()">' + opts(CL, ui.pcl) + '</select></label></div>' +
      '<div class=stats><div class="stat hi"><b style="font-size:1.5rem">' + fc(sm()) + '</b><span>total encaissé</span></div><div class=stat><b style="font-size:1.5rem">' + fc(sm("Espèces")) + '</b><span>en espèces</span></div><div class=stat><b style="font-size:1.5rem">' + fc(sm("Orange Money")) + '</b><span>par Orange Money</span></div><div class=stat><b class=bad style="font-size:1.5rem">' + fc(rest) + '</b><span>reste à percevoir</span></div></div>' +
      (l.length ? '<div class=row><label>Élève<select id=pe>' + l.map(function(e) { return "<option value=" + e.id + ">" + esc(e.nom) + "</option>"; }).join("") + '</select></label><label>Montant (FCFA)<input id=pm type=number min=0 step=500></label><label>Mode<select id=pmo><option>Espèces</option><option>Orange Money</option></select></label><label>N° de transaction (Orange Money)<input id=pr></label><button class=btn onclick="addP()">Enregistrer le paiement</button></div>' : '<p class=mut>Aucun élève dans cette classe.</p>') +
      (l.length ? '<h3>Situation par élève</h3><div class=wrap><table><tr><th>Élève</th><th>Payé</th><th>Reste</th><th>Statut</th></tr>' + l.map(function(e) { var p = pd(e.id), r = FR[e.cl] - p; return "<tr><td>" + esc(e.nom) + "</td><td>" + fc(p) + '</td><td class="' + (r > 0 ? "bad" : "ok") + '">' + fc(Math.max(0, r)) + '</td><td class="' + (r > 0 ? "bad" : "ok") + '">' + (r <= 0 ? "Soldé" : p > 0 ? "Partiel" : "Impayé") + "</td></tr>"; }).join("") + '</table></div><h3 style="margin-top:20px">Paiements enregistrés</h3>' : "") +
      (P.length ? '<div class=wrap><table><tr><th>Date</th><th>Élève</th><th>Montant</th><th>Mode</th><th>Référence</th><th></th></tr>' + P.slice().reverse().map(function(p) { var e = S.eleves.filter(function(x) { return x.id == p.el; })[0]; return "<tr><td>" + p.d + "</td><td>" + esc(e ? e.nom : "") + "</td><td>" + fc(p.m) + "</td><td>" + p.mode + '</td><td class=mut>' + esc(p.ref || "–") + '</td><td><button class="btn ghost" style="color:var(--pri)" onclick="rec(\'' + p.id + '\')">Reçu</button> <button class="btn ghost" onclick="delP(\'' + p.id + '\')">Retirer</button></td></tr>'; }).join("") + "</table></div>" : '<p class=mut>Aucun paiement enregistré pour cette classe.</p>');
  },
  abs: function() {
    var l = inCl(ui.cl);
    return '<h2>Appel du jour</h2><div class=row><label>Date<input type=date value="' + ui.date + '" onchange="ui.date=this.value;draw()"></label><label>Classe<select onchange="ui.cl=this.value;draw()">' + opts(CL, ui.cl) + '</select></label></div>' +
      (l.length ? '<div class=row><button class=btn onclick="appelOk()">Valider l’appel</button><span class="' + (S.appel[ui.date + "|" + ui.cl] ? "ok" : "mut") + '">' + (S.appel[ui.date + "|" + ui.cl] ? "Appel fait" : "Appel non fait") + "</span></div>" : "") +
      (l.length ? '<div class=wrap><table><tr><th>Élève</th><th>Statut</th><th>Motif</th><th>Absences</th><th>Retards</th></tr>' + l.map(function(e) { var r = S.abs[ui.date + "|" + e.id], t = r ? (r.t == "R" ? "R" : "A") : "", c = cnt(e.id); return "<tr><td>" + esc(e.nom) + '</td><td><select onchange="setS(\'' + e.id + '\',this.value)" aria-label="Statut de ' + esc(e.nom) + '"><option value="">Présent</option><option value="A"' + (t == "A" ? " selected" : "") + '>Absent</option><option value="R"' + (t == "R" ? " selected" : "") + '>Retard</option></select></td><td>' + (t ? '<select onchange="setM(\'' + e.id + '\',this.value)">' + MO.map(function(m) { return "<option" + (r && r.m == m ? " selected" : "") + ">" + m + "</option>"; }).join("") + "</select>" : "–") + '</td><td class="' + (c[0] >= 3 ? "bad" : "mut") + '">' + c[0] + '</td><td class=mut>' + c[1] + "</td></tr>"; }).join("") + "</table></div>" : '<p class=mut>Aucun élève dans cette classe.</p>');
  }
};

function rec(id) { ui.rid = id; draw(); window.scrollTo(0, 0); }
function closeR() { ui.rid = ""; draw(); }
function printR() { document.body.className = "pc"; try { window.print(); } catch (e) {} }
function rc() {
  var p = S.paie.filter(function(x) { return x.id == ui.rid; })[0]; if (!p) return "";
  var e = S.eleves.filter(function(x) { return x.id == p.el; })[0]; if (!e) return "";
  var i = S.paie.indexOf(p), paid = S.paie.filter(function(x, j) { return x.el == p.el && j <= i; }).reduce(function(a, x) { return a + x.m; }, 0);
  return '<div class=rcp><div class=row><button class=btn onclick="printR()">Imprimer le reçu</button><button class="btn ghost" style="color:var(--ink)" onclick="closeR()">Fermer</button></div><h3>' + esc(S.ecole || "Établissement scolaire") + '</h3><p><b>Reçu de paiement n° ' + ("000" + (i + 1)).slice(-4) + '</b> – ' + p.d + '</p><table><tr><td>Élève</td><td>' + esc(e.nom) + ' (' + e.cl + ')</td></tr><tr><td>Motif</td><td>Frais de scolarité</td></tr><tr><td>Montant reçu</td><td><b>' + fc(p.m) + '</b></td></tr><tr><td>Mode de paiement</td><td>' + p.mode + (p.ref ? ' – transaction ' + esc(p.ref) : "") + '</td></tr><tr><td>Total payé à ce jour</td><td>' + fc(paid) + ' sur ' + fc(FR[e.cl]) + '</td></tr><tr><td>Reste à payer</td><td>' + fc(Math.max(0, FR[e.cl] - paid)) + '</td></tr></table><p>Signature et cachet : ______________</p></div>';
}
function fc(x) { return x.toLocaleString("fr-FR") + " FCFA"; }
function addP() {
  var m = parseFloat(document.getElementById("pm").value);
  if (!(m > 0)) { document.getElementById("pm").focus(); return; }
  S.paie.push({ id: nid(), el: +document.getElementById("pe").value, m: m, mode: document.getElementById("pmo").value, ref: document.getElementById("pr").value.trim(), d: new Date().toISOString().slice(0, 10) });
  save(); draw();
}
function delP(id) {
  var p = S.paie.filter(function(x) { return x.id == id; })[0]; if (!p) return;
  var e = S.eleves.filter(function(x) { return x.id == p.el; })[0];
  trash("paie", p.id, (e ? e.nom : "Élève") + " – " + fc(p.m), p);
  S.paie = S.paie.filter(function(x) { return x.id != id; });
  save(); draw();
}
function printB(a) { document.body.className = a ? "pa" : ""; try { window.print(); } catch (e) {} }
function bl(e) {
  var l = inCl(e.cl), M = MAof(e.cl), m = moy(e.id, ui.t);
  var all = l.map(function(x) { return { id: x.id, m: moy(x.id, ui.t) }; }).filter(function(x) { return x.m !== null; }).sort(function(a, b) { return b.m - a.m; });
  var r = all.map(function(x) { return x.id; }).indexOf(e.id);
  return '<div class=bl><div class=pr><h3>' + esc(S.ecole || "Établissement scolaire") + '</h3><p>Bulletin de notes – Trimestre ' + ui.t + (S.an ? ' – Année scolaire ' + esc(S.an) : "") + '</p><p><b>' + esc(e.nom) + '</b> – ' + e.cl + ' (' + cyc(e.cl) + ')' + (e.mat ? ' – Matricule ' + esc(e.mat) : "") + (e.dn ? ' – Né(e) le ' + fd(e.dn) + (e.ln ? ' à ' + esc(e.ln) : "") : "") + '</p></div><div class=wrap><table><tr><th>Matière</th><th>Coef.</th><th>Note de classe</th><th>Note d’examen</th><th>Moyenne /20</th></tr>' + Object.keys(M).map(function(k) { var b = e.id + "|" + k + "|" + ui.t, c = S.notes[b + "|c"], x = S.notes[b + "|e"], v = nm(e.id, k, ui.t); return "<tr><td>" + k + "</td><td>" + M[k] + "</td><td>" + (c === undefined ? "–" : f(c)) + "</td><td>" + (x === undefined ? "–" : f(x)) + '</td><td class="' + (v === null ? "mut" : v >= 10 ? "ok" : "bad") + '">' + (v === null ? "–" : f(v)) + "</td></tr>"; }).join("") + '</table></div><div class=stats><div class="stat hi"><b class="' + cls(m) + '">' + f(m) + '</b><span>moyenne générale /20</span></div><div class=stat><b>' + (r >= 0 ? (r + 1) + "e" : "–") + '</b><span>rang sur ' + all.length + ' classés</span></div><div class=stat><b style="font-size:1.3rem">' + (mention(m) || "–") + '</b><span>appréciation</span></div><div class=stat><b style="font-size:1.3rem">' + cnt(e.id).join(" / ") + '</b><span>absences / retards</span></div></div><div class=pr><p>Le directeur : ' + (S.dir ? esc(S.dir) : "______________") + ' &nbsp; Le parent : ______________</p></div></div>';
}
function appelOk() { S.appel[ui.date + "|" + ui.cl] = 1; save(); draw(); }
function addT() {
  var n = document.getElementById("tn").value.trim(); if (!n) { document.getElementById("tn").focus(); return; }
  S.ens.push({ id: nid(), nom: n, mat: document.getElementById("tm").value, tel: document.getElementById("tt").value.trim(), cl: [].slice.call(document.querySelectorAll(".tc:checked")).map(function(x) { return x.value; }) });
  save(); draw();
}
function delT(id) {
  var t = S.ens.filter(function(x) { return x.id == id; })[0]; if (!t) return;
  trash("ens", t.id, t.nom, t);
  S.ens = S.ens.filter(function(x) { return x.id != id; });
  save(); draw();
}
function pres() {
  var tot = 0, ab = 0, rows = CL.map(function(c) {
    var l = inCl(c), a = l.filter(function(e) { var r = S.abs[ui.date + "|" + e.id]; return r && r.t != "R"; }).length, ok = S.appel[ui.date + "|" + c];
    if (ok) { tot += l.length; ab += a; }
    return "<tr><td>" + c + "</td><td>" + l.length + "</td><td>" + (ok ? l.length - a : "–") + '</td><td class="' + (a ? "bad" : "mut") + '">' + (ok ? a : "–") + '</td><td class="' + (ok ? "ok" : "mut") + '">' + (ok ? "Appel fait" : "Non fait") + "</td></tr>";
  }).join("");
  return '<div class=row><h2>Présence du jour</h2><label>Date<input type=date value="' + ui.date + '" onchange="ui.date=this.value;draw()"></label></div><div class=stats><div class="stat hi"><b class=ok>' + (tot - ab) + '</b><span>élèves présents</span></div><div class=stat><b class=bad>' + ab + '</b><span>élèves absents</span></div><div class=stat><b>' + (tot ? Math.round((tot - ab) * 100 / tot) + " %" : "–") + '</b><span>taux de présence</span></div></div><div class=wrap><table><tr><th>Classe</th><th>Effectif</th><th>Présents</th><th>Absents</th><th>Appel</th></tr>' + rows + '</table></div><p class=mut>Seules les classes dont l’appel est fait (onglet Absences) sont comptées.</p>';
}
function an(e) { var m = [1, 2, 3].map(function(t) { return moy(e.id, t); }).filter(function(x) { return x !== null; }); return m.length ? m.reduce(function(a, b) { return a + b; }) / m.length : null; }
function dec(e) { var d = S.dec[e.id]; if (d) return d; var a = an(e); return a === null ? "–" : a >= 10 ? "Admis" : "Redouble"; }
function setD(id, v) { if (v) S.dec[id] = v; else delete S.dec[id]; save(); draw(); }
function setF(k, v) { S[k] = v.trim(); save(); }
function fd(s) { return s ? s.split("-").reverse().join("/") : ""; }
function fx() { return S.eleves.filter(function(e) { return e.id == ui.eid; })[0] || {}; }
function ef() {
  var x = fx();
  return '<h2>' + (x.id ? "Modifier la fiche de l’élève" : "Inscrire un élève") + '</h2><div class=row><label>Nom complet<input id=nn value="' + esc(x.nom || "") + '"></label><label>Matricule<input id=nm2 value="' + esc(x.mat || "") + '"></label><label>Sexe<select id=ns><option value="">–</option><option value="F"' + (x.sx == "F" ? " selected" : "") + '>Fille</option><option value="M"' + (x.sx == "M" ? " selected" : "") + '>Garçon</option></select></label><label>Date de naissance<input id=nd type=date value="' + esc(x.dn || "") + '"></label><label>Lieu de naissance<input id=nl value="' + esc(x.ln || "") + '"></label></div><div class=row><label>Classe<select id=nc>' + opts(CL, x.cl || ui.cl) + '</select></label><label>Parent ou tuteur<input id=np value="' + esc(x.pa || "") + '"></label><label>Téléphone du parent<input id=nt type=tel value="' + esc(x.tel || "") + '"></label><label>Adresse<input id=na value="' + esc(x.ad || "") + '"></label><button class=btn onclick="addE()">' + (x.id ? "Enregistrer" : "Ajouter l’élève") + '</button>' + (x.id ? '<button class="btn ghost" style="color:var(--ink)" onclick="ui.eid=\'\';draw()">Annuler</button>' : "") + '</div>';
}
function addE() {
  var g = function(i) { return document.getElementById(i).value.trim(); }, n = g("nn");
  if (!n) { document.getElementById("nn").focus(); return; }
  var o = { nom: n, mat: g("nm2"), sx: g("ns"), dn: g("nd"), ln: g("nl"), cl: g("nc"), pa: g("np"), tel: g("nt"), ad: g("na") }, x = fx();
  if (x.id) Object.assign(x, o); else S.eleves.push(Object.assign({ id: nid() }, o));
  sortE(); ui.eid = ""; ui.cl = o.cl; save(); draw();
}
function cs(e, ed) {
  return '<div class=cs><h4>' + esc(S.ecole || "Établissement scolaire") + '</h4><p style="text-align:center;margin:0 0 6px"><b>CARTE SCOLAIRE</b>' + (S.an ? ' – ' + esc(S.an) : "") + '</p>' + (e.ph ? '<img class=ph src="' + e.ph + '" alt="">' : '<div class=ph>Photo</div>') + '<div><b>' + esc(e.nom) + '</b></div><div>Matricule : ' + esc(e.mat || "–") + '</div><div>Classe : ' + e.cl + (e.sx ? ' – ' + (e.sx == "F" ? "Fille" : "Garçon") : "") + '</div><div>Né(e) le ' + (fd(e.dn) || "–") + ' à ' + esc(e.ln || "–") + '</div><div>Parent : ' + esc(e.pa || "–") + ' – ' + esc(e.tel || "–") + '</div><div style="clear:both;margin-top:6px;font-size:.75rem">Le directeur : ' + esc(S.dir || "") + '</div>' + (ed ? '<div class=row style="clear:both;margin:6px 0 0"><label class="btn ghost" style="color:var(--pri);cursor:pointer">' + (e.ph ? "Changer la photo" : "Ajouter la photo") + '<input type=file accept="image/*" hidden onchange="ph(\'' + e.id + '\',this)"></label></div>' : "") + '</div>';
}
function ph(id, i) {
  var f = i.files[0]; if (!f) return;
  var r = new FileReader();
  r.onload = function() {
    var im = new Image();
    im.onload = function() {
      var w = 120, h = 150, c = document.createElement("canvas");
      c.width = w; c.height = h;
      var s = Math.max(w / im.width, h / im.height), sw = w / s, sh = h / s;
      c.getContext("2d").drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, 0, 0, w, h);
      var e = S.eleves.filter(function(x) { return x.id == id; })[0];
      if (e) { e.ph = c.toDataURL("image/jpeg", 0.7); save(); draw(); }
    };
    im.src = r.result;
  };
  r.readAsDataURL(f);
}
function sxs() {
  var T = [0, 0, 0], r = CL.map(function(c) {
    var l = inCl(c), a = l.filter(function(x) { return x.sx == "F"; }).length, b = l.filter(function(x) { return x.sx == "M"; }).length;
    T[0] += a; T[1] += b; T[2] += l.length;
    return "<tr><td>" + c + "</td><td>" + a + "</td><td>" + b + "</td><td>" + l.length + "</td></tr>";
  }).join("");
  return '<h2 style="margin-top:24px">Statistiques par sexe</h2><div class=wrap><table><tr><th>Classe</th><th>Filles</th><th>Garçons</th><th>Total</th></tr>' + r + '<tr><td><b>Toute l’école</b></td><td><b>' + T[0] + '</b></td><td><b>' + T[1] + '</b></td><td><b>' + T[2] + '</b></td></tr></table></div>' + (T[2] ? '<p class=mut>' + Math.round(T[0] * 100 / T[2]) + " % de filles. Les élèves dont le sexe n’est pas renseigné comptent seulement dans le total.</p>" : "");
}
function ed(c) {
  if (!S.edt) S.edt = {};
  if (!S.edt[c]) S.edt[c] = { sl: ["07h30 - 08h30", "08h30 - 09h30", "09h30 - 10h30", "10h45 - 11h45", "11h45 - 12h45"], c: {} };
  return S.edt[c];
}
function tn(c, m) { var t = S.ens.filter(function(t) { return t.mat == m && t.cl.indexOf(c) >= 0; })[0]; return t ? t.nom : ""; }
function edL(i, v) { ed(ui.cl).sl[i] = v; save(); }
function edC(j, i, v) { var E = ed(ui.cl); if (v) E.c[j + "|" + i] = v; else delete E.c[j + "|" + i]; save(); draw(); }
function edA() { ed(ui.cl).sl.push("Nouveau créneau"); save(); draw(); }
function edR() { var E = ed(ui.cl), i = E.sl.length - 1; if (i < 1) return; E.sl.pop(); DJ.forEach(function(d, j) { delete E.c[j + "|" + i]; }); save(); draw(); }
function delE(id) {
  var e = S.eleves.filter(function(x) { return x.id == id; })[0]; if (!e) return;
  trash("eleves", e.id, e.nom + " (" + e.cl + ")", e);
  S.eleves = S.eleves.filter(function(x) { return x.id != id; });
  save(); draw();
}
function nm(id, m, t) {
  var c = S.notes[id + "|" + m + "|" + t + "|c"], x = S.notes[id + "|" + m + "|" + t + "|e"], p = S.pe || 2;
  if (c === undefined && x === undefined) return null;
  if (x === undefined) return c;
  if (c === undefined) return x;
  return (c + p * x) / (1 + p);
}
function ni(id, m, k, v) { return '<input type=number min=0 max=20 step=0.25 value="' + (v === undefined ? "" : v) + '" onchange="setN(\'' + id + '\',\'' + m + '\',\'' + k + '\',this)" aria-label="' + m + ' – note ' + (k == "c" ? "de classe" : "d’examen") + '">'; }
function setN(id, m, x, i) {
  var k = id + "|" + m + "|" + ui.t + "|" + x, v = parseFloat(i.value);
  if (isNaN(v)) { delete S.notes[k]; } else { v = Math.max(0, Math.min(20, v)); S.notes[k] = v; i.value = v; }
  save();
  var c = document.getElementById("g" + id), g = moy(id, ui.t);
  if (c) { c.textContent = f(g); c.className = cls(g); }
}
var MO = ["Sans motif connu", "Maladie", "Deuil", "Raison familiale", "Transport", "Voyage", "Autre"], DJ = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
function setS(id, v) { var k = ui.date + "|" + id; if (v) S.abs[k] = { t: v, m: (S.abs[k] && S.abs[k].m) || MO[0] }; else delete S.abs[k]; S.appel[ui.date + "|" + ui.cl] = 1; save(); draw(); }
function setM(id, v) { var k = ui.date + "|" + id; if (S.abs[k]) { S.abs[k] = { t: S.abs[k].t || "A", m: v }; save(); } }
function cnt(id) { var a = 0, r = 0; for (var k in S.abs) if (k.split("|")[1] == id) { if (S.abs[k].t == "R") r++; else a++; } return [a, r]; }
function trash(k, id, lbl, o) { S.trash.unshift({ k: k, id: id, lbl: lbl, o: JSON.parse(JSON.stringify(o)), at: new Date().toISOString().slice(0, 16).replace("T", " ") }); }
function sortE() { S.eleves.sort(function(a, b) { return a.nom.localeCompare(b.nom); }); }
function trashV() {
  var L = { eleves: "Élève", ens: "Enseignant", paie: "Paiement", classes: "Classe ou filière", mat: "Matière" };
  return '<h2 style="margin-top:24px">Corbeille</h2>' + (S.trash.length ? '<div class=wrap><table><tr><th>Type</th><th>Élément</th><th>Supprimé le</th><th></th></tr>' + S.trash.map(function(t, i) { return "<tr><td>" + L[t.k] + "</td><td>" + esc(t.lbl) + '</td><td class=mut>' + esc(t.at) + '</td><td><button class="btn ghost" style="color:var(--ok)" onclick="tR(' + i + ')">Restaurer</button> <button class="btn ghost" onclick="tP(' + i + ')">Supprimer définitivement</button></td></tr>'; }).join("") + '</table></div><div class=row><button class="btn ghost" onclick="tV()">Vider la corbeille</button></div><p class=mut>Les éléments supprimés restent ici jusqu’à ce que vous les supprimiez définitivement.</p>' : '<p class=mut>La corbeille est vide. Tout ce que vous supprimez arrive d’abord ici : vous pouvez le restaurer en cas d’erreur.</p>');
}
function tR(i) {
  var t = S.trash[i], o = t.o;
  if (t.k == "eleves") { if (CL.indexOf(o.cl) < 0) { alert("Restaurez d’abord la classe « " + o.cl + " » (dans la corbeille)."); return; } S.eleves.push(o); sortE(); }
  else if (t.k == "ens") { o.cl = (o.cl || []).filter(function(c) { return CL.indexOf(c) >= 0; }); S.ens.push(o); }
  else if (t.k == "paie") { if (!S.eleves.some(function(e) { return e.id == o.el; })) { alert("Restaurez d’abord l’élève concerné."); return; } S.paie.push(o); }
  else if (t.k == "classes") { S.classes.push(o.c); S.mc[o.c.nom] = ob(o.mc); var E = o.edt || {}; S.edt[o.c.nom] = { sl: E.sl || [], c: ob(E.c) }; }
  else if (t.k == "mat") { S.mat.push(o.nom); var co = ob(o.coefs); for (var c in co) if (CL.indexOf(c) >= 0) { S.mc[c] = S.mc[c] || {}; S.mc[c][o.nom] = co[c]; } }
  S.trash.splice(i, 1); save(); draw();
}
function tP(i) {
  var t = S.trash[i];
  if (!confirm("Supprimer définitivement « " + t.lbl + " » ? Cette action est irréversible.")) return;
  fl().then(function() { return api("purge", { k: t.k, id: t.id }); }).then(function() { S.trash = S.trash.filter(function(x) { return x !== t; }); draw(); }).catch(function(e) { alert(e.message); });
}
function tV() {
  if (!S.trash.length || !confirm("Vider la corbeille ? Tous ces éléments seront supprimés définitivement.")) return;
  var L = S.trash.slice(), err = "", p = fl().catch(function() {});
  L.forEach(function(t) { p = p.then(function() { return api("purge", { k: t.k, id: t.id }).then(function() { S.trash = S.trash.filter(function(x) { return x !== t; }); }).catch(function(e) { err = e.message; }); }); });
  p.then(function() { draw(); if (err) alert(err); });
}
function clean(s) { return s.replace(/\|/g, "-").trim(); }
function mcS(j, i, v) { var c = CL[j], m = S.mat[i], x = parseFloat(v); S.mc[c] = S.mc[c] || {}; if (v === "" || isNaN(x)) delete S.mc[c][m]; else S.mc[c][m] = Math.max(0.5, x); save(); }
function fS(j, v) { var c = S.classes[j]; c.frais = Math.max(0, parseInt(v) || 0); FR[c.nom] = c.frais; save(); }
function mcA() {
  var n = clean(document.getElementById("mn").value); if (!n) return;
  if (S.mat.indexOf(n) >= 0) { alert("Cette matière existe déjà."); return; }
  if (S.trash.some(function(t) { return t.k == "mat" && t.lbl == n; })) { alert("Une matière du même nom est dans la corbeille : restaurez-la depuis le tableau de bord."); return; }
  S.mat.push(n); save(); draw();
}
function mcD(i) {
  var m = S.mat[i]; if (!m) return;
  var co = {}; CL.forEach(function(c) { if (S.mc[c] && S.mc[c][m] !== undefined) { co[c] = S.mc[c][m]; delete S.mc[c][m]; } });
  trash("mat", m, m, { nom: m, coefs: co }); S.mat.splice(i, 1); save(); draw();
}
function clA() {
  var n = clean(document.getElementById("cn").value), f = parseInt(document.getElementById("cf").value) || 0, src = document.getElementById("cc").value;
  if (!n) return;
  if (CL.indexOf(n) >= 0) { alert("Cette classe existe déjà."); return; }
  if (S.trash.some(function(t) { return t.k == "classes" && t.lbl == n; })) { alert("Une classe du même nom est dans la corbeille : restaurez-la depuis le tableau de bord."); return; }
  S.classes.push({ id: nid(), nom: n, frais: f });
  S.mc[n] = src && S.mc[src] ? JSON.parse(JSON.stringify(S.mc[src])) : {};
  save(); draw();
}
function clD() {
  var n = document.getElementById("cd").value, c = S.classes.filter(function(x) { return x.nom == n; })[0]; if (!c) return;
  if (inCl(n).length) { alert("Cette classe contient encore des élèves. Déplacez-les ou retirez-les d’abord."); return; }
  trash("classes", c.id, n, { c: c, mc: S.mc[n] || {}, edt: S.edt[n] || { sl: [], c: {} } });
  S.classes = S.classes.filter(function(x) { return x.nom != n; });
  save(); draw();
}
function usersV() {
  return '<h3 style="margin-top:24px">Utilisateurs du site</h3><div class=wrap><table><tr><th>Nom</th><th>Identifiant</th><th></th></tr>' + USERS.map(function(u) { return "<tr><td>" + esc(u.nom) + "</td><td>" + esc(u.identifiant) + '</td><td>' + (u.id == ME ? '<span class=mut>Vous</span>' : '<button class="btn ghost" onclick="uD(' + u.id + ')">Retirer</button>') + "</td></tr>"; }).join("") + '</table></div><div class=row><label>Nom<input id=un></label><label>Identifiant<input id=ui2></label><label>Mot de passe (8 caractères minimum)<input id=up type=password autocomplete=new-password></label><button class=btn onclick="uA()">Ajouter l’utilisateur</button></div>';
}
function uA() { api("adduser", { nom: document.getElementById("un").value, id: document.getElementById("ui2").value, pw: document.getElementById("up").value }).then(reloadU).catch(function(e) { alert(e.message); }); }
function uD(id) { if (!confirm("Retirer cet utilisateur ?")) return; api("deluser", { id: id }).then(reloadU).catch(function(e) { alert(e.message); }); }
function reloadU() { api("load").then(function(r) { USERS = r.users; draw(); }); }

document.getElementById("lg").addEventListener("keydown", function(e) {
  if (e.key == "Enter") {
    var b = this.querySelector("button");
    if (b) b.click();
  }
});

boot();