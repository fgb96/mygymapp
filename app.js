(() => {
"use strict";
/* ================= utilidades ================= */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = v => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
const fw = w => w == null ? "—" : String(Math.round(w * 100) / 100).replace(".", ",");
const pad = n => String(n).padStart(2, "0");
const dk = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pk = k => { const [a, b, c] = String(k).split("-").map(Number); return new Date(a, (b || 1) - 1, c || 1); };
const addD = (k, n) => { const d = pk(k); d.setDate(d.getDate() + n); return dk(d); };
const TODAY = dk(new Date());
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const fday = k => cap(pk(k).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "short" }));
const fsh = k => pk(k).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const slug = t => (t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "ejercicio";
const TY = { rutina: ["Rutina", "#e02d3c"], caminar: ["Caminar", "#2a6fdb"], cardio: ["Cardio / bici", "#d99a00"], piscina: ["Piscina", "#14a0bf"], descanso: ["Descanso", "#8a8f98"], otro: ["Otro", "#4b4f57"] };
const GROUPS = ["Pecho", "Espalda", "Hombro", "Bíceps", "Tríceps", "Pierna", "Core", "Cardio", "Otros"];
const APP_URL = location.origin + location.pathname;

const app = $("#app"), stat = $("#status");
const setStatus = t => { stat.textContent = t; };
const CFG = window.GYM_CONFIG || {};

/* ================= estado ================= */
const S = {
  sb: null, me: null, members: [], invites: [], who: null,
  ex: [], routines: [], sessions: [], plans: [], coach: null,
  tab: "dia", date: TODAY, month: TODAY.slice(0, 7), open: null, draft: {}, q: "",
  pe: null, re: null, ee: null, authMode: "login", loading: false
};
const isAdmin = () => !!S.me?.is_admin;
const person = id => S.members.find(m => m.id === id);
const whoP = () => person(S.who) || S.me;
const exById = id => S.ex.find(e => e.id === id);
const rById = id => S.routines.find(r => r.id === id);
const visibleRoutines = () => S.routines.filter(r => !r.owner || r.owner === S.who).sort((a, b) => (a.sort - b.sort) || a.name.localeCompare(b.name, "es"));
const sessFor = k => S.sessions.find(s => s.date === k);
const setsOf = s => (s?.exercises || []).reduce((a, e) => a + (e.sets || []).length, 0);
const volOf = s => (s?.exercises || []).reduce((a, e) => a + (e.sets || []).reduce((b, x) => b + (x.reps || 0) * (x.weight || 0), 0), 0);
const plansFor = k => S.plans.filter(p => p.date === k).sort((a, b) => (a.sort - b.sort) || (a.created_at < b.created_at ? -1 : 1));
const planName = p => p.type === "rutina" ? (rById(p.routine_id)?.name || p.label || "Rutina") : (p.label || TY[p.type]?.[0] || "Plan");
const planVideo = p => (p.note || "").match(/https?:\/\/www\.youtube\.com\/watch\?v=[\w-]+|https?:\/\/youtu\.be\/[\w-]+/)?.[0] || "";
/* estado de una actividad: "hecho" | "parcial" | "fallido" | null (pendiente) */
const planState = p => p.status || (p.done || (p.type === "rutina" && setsOf(sessFor(p.date)) > 0) ? "hecho" : null);
const planDone = p => planState(p) === "hecho";
const ST = { hecho: ["Hecho", "✓"], parcial: ["Parcial", "½"], fallido: ["Fallado", "✕"] };
function dayState(k) {
  const ps = plansFor(k).filter(p => p.type !== "descanso");
  if (!ps.length) return setsOf(sessFor(k)) > 0 ? "hecho" : null;
  const st = ps.map(planState);
  if (st.includes(null)) return null;
  if (st.every(s => s === "hecho")) return "hecho";
  if (st.every(s => s === "fallido")) return "fallido";
  return "parcial";
}
const dayDone = k => dayState(k) === "hecho";
const setsTxt = a => a.map(x => `${x.reps ?? "?"}×${fw(x.weight)}`).join(" · ");
function lastFor(id, before) {
  for (const s of S.sessions) { if (s.date >= before) continue; const e = (s.exercises || []).find(x => x.id === id); if (e && e.sets && e.sets.length) return { date: s.date, sets: e.sets }; }
  return null;
}
const ageOf = b => { if (!b) return null; const d = pk(b), t = new Date(); let a = t.getFullYear() - d.getFullYear(); if (t.getMonth() < d.getMonth() || (t.getMonth() === d.getMonth() && t.getDate() < d.getDate())) a--; return a; };
const bodyEmpty = p => !p?.birth_date && p?.height_cm == null && p?.weight_kg == null && !(p?.about || "").trim();
function factsHtml(p) {
  const bits = [];
  const a = ageOf(p.birth_date); if (a != null) bits.push(`${a} años`);
  if (p.height_cm != null) bits.push(`${fw(+p.height_cm)} cm`);
  if (p.weight_kg != null) bits.push(`${fw(+p.weight_kg)} kg`);
  return `<p class="meta">${bits.length ? esc(bits.join(" · ")) : "Sin datos físicos"}</p>${(p.about || "").trim() ? `<p style="white-space:pre-wrap;margin-top:6px">${esc(p.about)}</p>` : `<p class="small" style="margin-top:6px">No ha anotado enfermedades ni dolores.</p>`}${p.body_updated_at ? `<p class="small" style="margin-top:6px">Actualizado el ${esc(fsh(dk(new Date(p.body_updated_at))))}</p>` : ""}`;
}
const fail = (e, what) => { console.error(e); setStatus(`No se pudo ${what}. ${e?.message || ""}`.trim()); };

/* ================= cola de guardado de sesiones ================= */
const Q = new Map(); let busy = false, qT = null;
function putSess(s) {
  s.user_id = S.who; s.updated_at = new Date().toISOString();
  const i = S.sessions.findIndex(x => x.date === s.date);
  if (i >= 0) S.sessions[i] = s; else S.sessions.push(s);
  S.sessions.sort((a, b) => a.date < b.date ? 1 : -1);
  Q.set(`${s.user_id}|${s.date}`, s); setStatus("Guardando…");
  clearTimeout(qT); qT = setTimeout(flush, 500);
}
async function flush() {
  if (busy) return; busy = true;
  while (Q.size) {
    const [key, s] = Q.entries().next().value; Q.delete(key);
    const row = { user_id: s.user_id, date: s.date, title: s.title || null, notes: s.notes || "", exercises: s.exercises || [], updated_at: s.updated_at };
    const { error } = await S.sb.from("sessions").upsert(row, { onConflict: "user_id,date" });
    if (error) { if (!Q.has(key)) Q.set(key, s); setStatus("Sin guardar, reintentando… " + (error.message || "")); await sleep(3000); }
  }
  busy = false; setStatus("Guardado");
}
async function flushNow() { clearTimeout(qT); await flush(); while (busy) await sleep(100); }
const curSess = () => structuredClone(sessFor(S.date) || { date: S.date, title: "", notes: "", exercises: [] });

/* ================= carga de datos ================= */
async function loadBase() {
  const [p, e, r] = await Promise.all([
    S.sb.from("profiles").select("*").order("created_at", { ascending: true }),
    S.sb.from("exercises").select("*").order("name", { ascending: true }),
    S.sb.from("routines").select("*").order("sort", { ascending: true })
  ]);
  if (p.error || e.error || r.error) throw (p.error || e.error || r.error);
  S.members = p.data || []; S.ex = e.data || []; S.routines = r.data || [];
  if (isAdmin()) { const iv = await S.sb.from("invitations").select("*").order("created_at", { ascending: true }); S.invites = iv.data || []; }
}
async function loadWho() {
  const uid = S.who;
  const [s, p, c] = await Promise.all([
    S.sb.from("sessions").select("*").eq("user_id", uid).order("date", { ascending: false }).limit(1000),
    S.sb.from("plans").select("*").eq("user_id", uid).order("date", { ascending: true }).limit(2000),
    S.sb.from("coach_notes").select("*").eq("user_id", uid).maybeSingle()
  ]);
  if (s.error || p.error) throw (s.error || p.error);
  if (uid !== S.who) return;
  S.sessions = (s.data || []).map(x => ({ ...x, exercises: x.exercises || [] }));
  S.plans = p.data || []; S.coach = c.data || null;
}
async function refreshAll() {
  try { await loadBase(); await loadWho(); setStatus(""); } catch (e) { fail(e, "cargar tus datos"); }
  render();
}

/* ================= vistas ================= */
function viewingBar() {
  if (!isAdmin() || S.who === S.me.id) return "";
  return `<div class="viewing"><span>Estás viendo a <b>${esc(whoP()?.name)}</b></span><button data-act="pickp" data-id="${esc(S.me.id)}">Volver a mí</button></div>`;
}
function vDay() {
  const k = S.date, ps = plansFor(k), s = sessFor(k), exs = s?.exercises || [];
  const rel = k === TODAY ? "Hoy" : k === addD(TODAY, 1) ? "Mañana" : k === addD(TODAY, -1) ? "Ayer" : "";
  let h = viewingBar();
  if (S.who === S.me.id && bodyEmpty(S.me)) h += `<div class="card coach"><h3>Completa tu ficha</h3><p>Fecha de nacimiento, estatura, peso y si tienes alguna enfermedad, lesión o dolor. Así las rutinas se adaptan a ti.</p><button class="btn sm" data-act="body" data-id="${esc(S.me.id)}" style="margin-top:10px">Rellenar ficha</button></div>`;
  if (isAdmin() && S.who !== S.me.id) { const w = whoP(); h += `<details class="card facts"><summary>Ficha de ${esc(w?.name)}</summary>${factsHtml(w)}<button class="link" data-act="body" data-id="${esc(w.id)}">Editar ficha</button></details>`; }
  h += `<div class="dayhead"><button class="nb" data-act="prevd" aria-label="Día anterior">‹</button><div><h1>${esc(fday(k))}</h1>${rel ? `<p class="meta">${rel}</p>` : ""}</div><button class="nb" data-act="nextd" aria-label="Día siguiente">›</button></div>`;
  h += `<div class="acts">${ps.map(p => `<div class="act" style="--c:${TY[p.type]?.[1] || "#888"}"><button class="t" data-act="editplan" data-id="${esc(p.id)}"><b>${esc(planName(p))}</b><span class="small">${esc(TY[p.type]?.[0] || "")}${p.note ? " · " + esc(p.note.replace(/https?:\/\/\S+/g, "").trim()) : ""}</span></button>${planVideo(p) ? `<a class="link" href="${esc(planVideo(p))}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin:4px 8px 8px">▶ Ver vídeo de movilidad (34 min)</a>` : ""}${p.type === "descanso" ? "" : `<div class="sts" role="group" aria-label="Resultado de ${esc(planName(p))}">${Object.entries(ST).map(([s, [nm, ic]]) => `<button class="chk ${s}" data-act="pstate" data-s="${s}" data-id="${esc(p.id)}" aria-pressed="${planState(p) === s}" aria-label="Marcar ${esc(planName(p))} como ${nm.toLowerCase()}" title="${nm}">${ic}</button>`).join("")}</div>`}</div>`).join("")}
  <button class="addact" data-act="newplan">+ ${ps.length ? "Añadir otra actividad" : "Planificar este día"}</button></div>`;
  if (S.coach && S.coach.text) h += `<div class="card coach"><h3>Nota del entrenador</h3><p>${esc(S.coach.text)}</p>${isAdmin() ? `<button class="link" data-act="coach">Editar nota</button>` : ""}</div>`;
  else if (isAdmin()) h += `<button class="link" data-act="coach" style="margin-bottom:8px">+ Escribir una nota para ${esc(whoP()?.name)}</button>`;
  for (const p of ps) if (p.type === "rutina" && rById(p.routine_id) && !exs.length) h += `<button class="btn wide" data-act="loadr" data-id="${esc(p.routine_id)}" style="margin-bottom:12px">Cargar ejercicios de ${esc(rById(p.routine_id).name)}</button>`;
  if (exs.length) h += `<div class="stats"><div><b>${exs.length}</b><span>ejercicios</span></div><div><b>${setsOf(s)}</b><span>series</span></div><div><b>${esc(Math.round(volOf(s)))}</b><span>kg de volumen</span></div></div>`;
  exs.forEach((e, i) => {
    const info = exById(e.id) || {}, open = S.open === i, last = lastFor(e.id, k), sets = e.sets || [];
    h += `<section class="card ex"><div class="exh"><button class="exn" data-act="info" data-id="${esc(e.id)}"><h3>${esc(info.name || e.name)}</h3><span class="q" aria-hidden="true">?</span><span class="meta" style="display:block">${esc(info.muscle || "")}</span></button><button class="tg" data-act="open" data-i="${i}">${open ? "Cerrar" : "Anotar"}</button></div>`;
    if (sets.length) h += `<div class="sets">${sets.map((x, j) => `<span class="sc"><i>${j + 1}</i>${esc(x.reps ?? "?")} × ${esc(fw(x.weight))} kg<button data-act="dels" data-i="${i}" data-j="${j}" aria-label="Borrar serie ${j + 1}">×</button></span>`).join("")}</div>`;
    h += `<p class="prev">${last ? `Última vez (${esc(fsh(last.date))}): ${esc(setsTxt(last.sets))}` : "Primera vez con este ejercicio"}</p>`;
    if (open) {
      const d = draftFor(e);
      h += `<div class="lg"><div class="stp"><span class="l">Reps</span><button data-act="st" data-i="${i}" data-f="reps" data-d="-1" aria-label="Menos repeticiones">−</button><input id="d-reps-${i}" data-i="${i}" data-f="reps" inputmode="numeric" value="${esc(d.reps ?? "")}" aria-label="Repeticiones"><button data-act="st" data-i="${i}" data-f="reps" data-d="1" aria-label="Más repeticiones">+</button></div>
      <div class="stp"><span class="l">Kg</span><button data-act="st" data-i="${i}" data-f="weight" data-d="-1" aria-label="Menos peso">−</button><input id="d-weight-${i}" data-i="${i}" data-f="weight" inputmode="decimal" value="${esc(d.weight ?? "")}" aria-label="Peso en kg"><button data-act="st" data-i="${i}" data-f="weight" data-d="1" aria-label="Más peso">+</button></div>
      <button class="btn wide" data-act="logs" data-i="${i}">Anotar serie ${sets.length + 1}</button><button class="link" data-act="rmex" data-i="${i}">Quitar este ejercicio del día</button></div>`;
    }
    h += `</section>`;
  });
  h += `<button class="add" data-act="addex">+ Añadir ejercicio</button>`;
  if (exs.length || s) h += `<label class="small" for="notes">Notas del día (sensaciones, molestias…)</label><textarea id="notes">${esc(s?.notes || "")}</textarea>`;
  app.innerHTML = h;
}
function draftFor(e) {
  if (!S.draft[e.id]) { const t = (e.sets || []).at(-1) || lastFor(e.id, S.date)?.sets.at(-1) || { reps: 10, weight: null }; S.draft[e.id] = { reps: t.reps ?? 10, weight: t.weight ?? null }; }
  return S.draft[e.id];
}
function vCal() {
  const [y, m] = S.month.split("-").map(Number), first = new Date(y, m - 1, 1), off = (first.getDay() + 6) % 7, n = new Date(y, m, 0).getDate();
  let h = viewingBar() + `<div class="calh"><button class="nb" data-act="prevm" aria-label="Mes anterior">‹</button><h1>${esc(cap(first.toLocaleDateString("es-ES", { month: "long" })) + " " + y)}</h1><button class="nb" data-act="nextm" aria-label="Mes siguiente">›</button></div><div class="cal">`;
  h += ["L", "M", "X", "J", "V", "S", "D"].map(d => `<span class="wd">${d}</span>`).join("");
  for (let i = 0; i < off; i++) h += `<span class="d o"></span>`;
  for (let d = 1; d <= n; d++) {
    const k = `${S.month}-${pad(d)}`, ps = plansFor(k), ds = (ps.length || sessFor(k)) ? dayState(k) : null;
    const tipTxt = ps.length ? ps.map(p => `${planName(p)}${planState(p) ? " " + ST[planState(p)][1] : ""}`).join(" + ") : (setsOf(sessFor(k)) ? "Entrenamiento sin plan ✓" : "Sin plan");
    h += `<button class="d${k === TODAY ? " t" : ""}" data-act="goday" data-k="${k}" data-tip="${esc(tipTxt)}" data-tipd="${esc(fday(k))}" title="${esc(tipTxt)}" aria-label="${esc(fday(k))}: ${esc(tipTxt)}"><span class="n">${d}</span>${ds ? `<span class="k ${ds}">${ST[ds][1]}</span>` : ""}${ps.slice(0, 2).map(p => `<span class="p" style="--c:${TY[p.type]?.[1] || "#888"}">${esc(planName(p))}</span>`).join("")}${ps.length > 2 ? `<span class="more">+${ps.length - 2}</span>` : ""}</button>`;
  }
  h += `</div><div class="lgd">${Object.values(TY).map(([nm, c]) => `<span style="--c:${c}">${nm}</span>`).join("")}</div>`;
  const mon = addD(TODAY, -((pk(TODAY).getDay() + 6) % 7)); let dn = 0, pa = 0, fa = 0, pl = 0, rows = "";
  for (let i = 0; i < 7; i++) {
    const k = addD(mon, i), ps = plansFor(k).filter(p => p.type !== "descanso");
    pl += ps.length; dn += ps.filter(p => planState(p) === "hecho").length; pa += ps.filter(p => planState(p) === "parcial").length; fa += ps.filter(p => planState(p) === "fallido").length;
    const all = plansFor(k), label = all.length ? all.map(planName).join(" + ") : "Sin plan", ds = ps.length ? dayState(k) : null;
    const st = !ps.length ? "—" : ds ? ST[ds][0] : k < TODAY ? "Pendiente" : k === TODAY ? "Hoy" : "—";
    rows += `<li><span class="dn">${esc(cap(pk(k).toLocaleDateString("es-ES", { weekday: "short", day: "numeric" })))}</span><button class="link" style="text-align:left;padding:0;color:var(--ink);font-weight:500" data-act="goday" data-k="${k}">${esc(label)}</button><span class="st${ds === "hecho" ? " ok" : ds ? " " + ds : ""}">${st}</span></li>`;
  }
  const extra = [pa ? `${pa} parcial${pa > 1 ? "es" : ""}` : "", fa ? `${fa} fallada${fa > 1 ? "s" : ""}` : ""].filter(Boolean).join(", ");
  h += `<div class="card wk"><h3 style="font-size:22px">Esta semana · ${dn} de ${pl} actividades hechas${extra ? ` (${extra})` : ""}</h3><ul>${rows}</ul></div>`;
  app.innerHTML = h;
}
function vRout() {
  const rs = visibleRoutines();
  let h = viewingBar() + `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px"><h1 style="font-size:32px">Rutinas</h1><button class="btn sm" data-act="newr">+ Nueva rutina</button></div>`;
  if (!rs.length) h += `<div class="empty"><h2>Sin rutinas</h2><p>Crea la primera con el botón de arriba.</p></div>`;
  for (const r of rs) {
    const canEdit = isAdmin() || r.owner === S.me.id;
    h += `<article class="card rt"><h3>${esc(r.name)}${!r.owner ? '<span class="badge">Para todos</span>' : ""}</h3>${r.focus ? `<p class="meta">${esc(r.focus)}</p>` : ""}<ol>${(r.exercises || []).map(id => `<li>${esc(exById(id)?.name || id)}</li>`).join("")}</ol>
    <div class="rowb"><button class="btn sm" data-act="loadr" data-id="${esc(r.id)}">Hacer hoy</button><button class="btn ghost sm" data-act="planr" data-id="${esc(r.id)}">Planificar</button>${canEdit ? `<button class="btn ghost sm" data-act="editr" data-id="${esc(r.id)}">Editar</button>` : ""}</div></article>`;
  }
  app.innerHTML = h;
}
function vHist() {
  const list = S.sessions.filter(s => setsOf(s) > 0);
  let h = viewingBar();
  if (!list.length) { app.innerHTML = h + `<div class="empty"><h2>Historial vacío</h2><p>Cuando se anoten series aparecerán aquí.</p></div>`; return; }
  h += list.map(s => `<article class="card hi"><button class="exn" data-act="goday" data-k="${esc(s.date)}" style="width:100%"><h3>${esc(s.title || plansFor(s.date).map(planName).join(" + ") || "Entrenamiento")}</h3><p class="meta">${esc(fday(s.date))} · ${setsOf(s)} series · ${esc(Math.round(volOf(s)))} kg</p></button><ul>${(s.exercises || []).filter(e => (e.sets || []).length).map(e => `<li><b>${esc(exById(e.id)?.name || e.name)}</b><span>${esc(setsTxt(e.sets))}</span></li>`).join("")}</ul>${s.notes ? `<p class="small" style="margin-top:8px">${esc(s.notes)}</p>` : ""}</article>`).join("");
  app.innerHTML = h;
}
function exList(act) {
  const q = S.q.trim().toLowerCase(), f = S.ex.filter(e => !q || (e.name + " " + (e.muscle || "") + " " + (e.grp || "")).toLowerCase().includes(q));
  if (!f.length) return `<p class="empty">No hay ejercicios con ese nombre.</p>`;
  const gs = [...new Set(f.map(e => e.grp || "Otros"))].sort((a, b) => GROUPS.indexOf(a) - GROUPS.indexOf(b));
  return gs.map(g => `<p class="grp">${esc(g)}</p>` + f.filter(e => (e.grp || "Otros") === g).map(e => `<button class="row" data-act="${act}" data-id="${esc(e.id)}"><span><b>${esc(e.name)}</b><small>${esc(e.muscle || "")}</small></span><span class="go">${act === "info" ? "›" : "Añadir"}</span></button>`).join("")).join("");
}
function vEx() {
  app.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px"><h1 style="font-size:32px">Ejercicios</h1><button class="btn sm" data-act="newex">+ Nuevo</button></div><input type="search" id="q" data-list="info" placeholder="Buscar ejercicio o músculo" value="${esc(S.q)}" aria-label="Buscar"><div id="xl">${exList("info")}</div>`;
}
function render() {
  if (!S.me) return;
  $("#tabs").hidden = false; $("#profBtn").hidden = false;
  document.querySelectorAll(".tabs button").forEach(b => b.dataset.tab === S.tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  const p = whoP();
  $("#profBtn").innerHTML = `<span class="av" style="--c:${esc(p?.color || "#e02d3c")}">${esc((p?.name || "?").slice(0, 1).toUpperCase())}</span><span>${esc(p?.name || "Perfil")}</span>`;
  ({ dia: vDay, calendario: vCal, rutinas: vRout, historial: vHist, ejercicios: vEx }[S.tab] || vDay)();
}

/* ================= hojas (modales) ================= */
const sheet = $("#sheet"), sbody = $("#sheetBody"); let chartRO = null;
function openSheet(html) { sbody.innerHTML = html; sheet.classList.add("on"); }
function closeSheet() { sheet.classList.remove("on"); chartRO && chartRO.disconnect(); chartRO = null; S.q = ""; }
const top = t => `<div class="top"><h2>${t}</h2><button class="x" data-act="close">Cerrar</button></div>`;

function sInfo(id) {
  const e = exById(id); if (!e) return;
  let pts = S.sessions.filter(s => (s.exercises || []).some(x => x.id === id && (x.sets || []).length)).map(s => { const x = s.exercises.find(y => y.id === id); return { d: s.date, w: Math.max(...x.sets.map(z => z.weight || 0)), r: Math.max(...x.sets.map(z => z.reps || 0)), sets: x.sets }; }).reverse();
  const byReps = !pts.some(p => p.w > 0); if (byReps) pts.forEach(p => { p.w = p.r; });
  const canEdit = isAdmin() || e.created_by === S.me.id;
  openSheet(top(esc(e.name)) + `<p class="meta">${esc(e.muscle || "")}${e.equipment ? " · " + esc(e.equipment) : ""}</p>
  ${e.what ? `<h3>Qué es</h3><p>${esc(e.what)}</p>` : ""}${e.how ? `<h3>Cómo se hace</h3><p style="white-space:pre-wrap">${esc(e.how)}</p>` : ""}${e.mistakes ? `<h3>Errores típicos</h3><p>${esc(e.mistakes)}</p>` : ""}
  <h3>Progreso de ${esc(whoP()?.name)}</h3>${pts.length ? `<div class="fig" id="chart"><svg></svg></div><p class="small" style="margin-top:6px">${byReps ? "Repeticiones máximas" : "Peso máximo (kg)"} de cada día. Últimas veces: ${esc(pts.slice(-3).reverse().map(p => fsh(p.d) + ": " + setsTxt(p.sets)).join(" / "))}</p>` : '<p class="small">Aún no está registrado.</p>'}
  <div class="gap"><button class="btn wide" data-act="pick" data-id="${esc(id)}">Añadir al ${esc(fsh(S.date))}</button>${canEdit ? `<button class="btn ghost wide" data-act="editex" data-id="${esc(id)}">Editar ejercicio</button>` : ""}</div>`);
  const box = $("#chart"); if (!box) return; const svg = box.querySelector("svg");
  const draw = () => {
    const W = box.clientWidth, H = box.clientHeight, L = 40, R = 16, T = 18, B = 26, ws = pts.map(p => p.w), mn = Math.min(...ws), mx = Math.max(...ws), rg = mx - mn || 1;
    const X = i => pts.length < 2 ? W / 2 : L + i * (W - L - R) / (pts.length - 1), Y = w => T + (1 - (w - mn) / rg) * (H - T - B);
    svg.innerHTML = `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="currentColor" stroke-opacity=".15"/>
    <text x="${L - 8}" y="${Y(mx) + 4}" text-anchor="end" font-size="12" fill="currentColor" opacity=".6">${esc(fw(mx))}</text>${mx !== mn ? `<text x="${L - 8}" y="${Y(mn) + 4}" text-anchor="end" font-size="12" fill="currentColor" opacity=".6">${esc(fw(mn))}</text>` : ""}
    <polyline points="${pts.map((p, i) => `${X(i).toFixed(1)},${Y(p.w).toFixed(1)}`).join(" ")}" fill="none" stroke="#e02d3c" stroke-width="3" stroke-linejoin="round"/>${pts.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.w)}" r="4.5" fill="#e02d3c"/>`).join("")}
    <text x="${X(0)}" y="${H - 8}" font-size="12" fill="currentColor" opacity=".6" text-anchor="${pts.length < 2 ? "middle" : "start"}">${esc(fsh(pts[0].d))}</text>${pts.length > 1 && W > 320 ? `<text x="${X(pts.length - 1)}" y="${H - 8}" font-size="12" fill="currentColor" opacity=".6" text-anchor="end">${esc(fsh(pts.at(-1).d))}</text>` : ""}`;
  };
  chartRO = new ResizeObserver(draw); chartRO.observe(box);
}
function sAdd() {
  S.q = "";
  const rs = visibleRoutines();
  openSheet(top("Añadir ejercicio") + `<input type="search" id="q" data-list="pick" placeholder="Buscar ejercicio o músculo" aria-label="Buscar"><div id="xl">${exList("pick")}</div>
  ${rs.length ? `<h3>O carga una rutina entera</h3>${rs.map(r => `<button class="row" data-act="loadr" data-id="${esc(r.id)}"><span><b>${esc(r.name)}</b><small>${esc((r.exercises || []).length)} ejercicios${r.focus ? " · " + esc(r.focus) : ""}</small></span><span class="go">Cargar</span></button>`).join("")}` : ""}
  <div class="gap"><button class="btn ghost wide" data-act="newex">Crear un ejercicio nuevo</button></div>`);
}
/* --- plan de un día (una actividad) --- */
function sPlan(p) {
  S.pe = p ? structuredClone(p) : { id: null, date: S.date, type: "rutina", routine_id: visibleRoutines()[0]?.id || null, label: "", note: "", done: false };
  drawPlan();
}
function drawPlan() {
  const p = S.pe, rs = visibleRoutines();
  openSheet(top(p.id ? "Actividad" : "Nueva actividad") + `<p class="meta">${esc(fday(p.date))}</p><h3>Qué toca</h3><div class="types">${Object.entries(TY).map(([k, [nm, c]]) => `<button style="--c:${c}" data-act="ptype" data-t="${k}" aria-pressed="${p.type === k}">${nm}</button>`).join("")}</div>
  ${p.type === "rutina" ? `<h3>Rutina</h3>${rs.length ? rs.map(r => `<button class="row${p.routine_id === r.id ? " sel" : ""}" data-act="prout" data-id="${esc(r.id)}"><span><b>${esc(r.name)}</b><small>${esc(r.focus || "")}</small></span><span class="go">${p.routine_id === r.id ? "✓" : ""}</span></button>`).join("") : `<p class="small">No hay rutinas. Créalas en la pestaña Rutinas.</p>`}` : `<label class="f" for="plabel">Título (opcional)</label><input type="text" id="plabel" value="${esc(p.label || "")}" placeholder="${esc(TY[p.type][0])}">`}
  <label class="f" for="pnote">Nota (opcional)</label><input type="text" id="pnote" value="${esc(p.note || "")}" placeholder="Por ejemplo: 45 min a ritmo suave">
  <div class="gap"><button class="btn wide" data-act="psave">Guardar</button>${p.id ? `<button class="btn ghost wide" data-act="pdel">Quitar esta actividad</button>` : ""}</div>`);
}
async function savePlan() {
  const p = S.pe, row = { user_id: S.who, date: p.date, type: p.type, routine_id: p.type === "rutina" ? p.routine_id : null, label: p.type === "rutina" ? null : (($("#plabel")?.value || "").trim() || null), note: ($("#pnote")?.value || "").trim() || null, done: p.status ? p.status === "hecho" : !!p.done, status: p.status || null };
  if (p.type === "rutina" && !row.routine_id) { setStatus("Elige una rutina"); return; }
  let res;
  if (p.id) res = await S.sb.from("plans").update(row).eq("id", p.id).select().single();
  else { row.sort = plansFor(p.date).length; res = await S.sb.from("plans").insert(row).select().single(); }
  if (res.error) return fail(res.error, "guardar la actividad");
  const i = S.plans.findIndex(x => x.id === res.data.id); if (i >= 0) S.plans[i] = res.data; else S.plans.push(res.data);
  closeSheet(); render(); setStatus("Guardado");
}
/* --- rutinas --- */
function sRoutine(r) {
  S.re = r ? structuredClone(r) : { id: null, name: "", focus: "", exercises: [], owner: S.who, sort: 100 };
  S.re.picking = false; drawRoutine();
}
function drawRoutine() {
  const r = S.re;
  if (r.picking) { openSheet(top("Elegir ejercicio") + `<input type="search" id="q" data-list="rpick" placeholder="Buscar" aria-label="Buscar"><div id="xl">${exList("rpick")}</div><div class="gap"><button class="btn ghost wide" data-act="rback">Volver a la rutina</button></div>`); return; }
  openSheet(top(r.id ? "Editar rutina" : "Nueva rutina") + `<label class="f" for="rname">Nombre</label><input type="text" id="rname" value="${esc(r.name)}" placeholder="Por ejemplo: Empuje">
  <label class="f" for="rfocus">Qué trabaja (opcional)</label><input type="text" id="rfocus" value="${esc(r.focus || "")}" placeholder="Pecho, hombro y tríceps">
  <h3>Ejercicios</h3>${r.exercises.length ? r.exercises.map((id, i) => `<div class="ord"><span>${i + 1}. ${esc(exById(id)?.name || id)}</span><button data-act="rup" data-i="${i}" aria-label="Subir">↑</button><button data-act="rdown" data-i="${i}" aria-label="Bajar">↓</button><button data-act="rrm" data-i="${i}" aria-label="Quitar">×</button></div>`).join("") : '<p class="small">Todavía no tiene ejercicios.</p>'}
  <button class="addact" data-act="rpickopen" style="margin-top:6px">+ Añadir ejercicio</button>
  ${isAdmin() ? `<label class="cbx"><input type="checkbox" id="rshared" ${!r.owner ? "checked" : ""}> Para todos (si no, solo para ${esc(whoP()?.name)})</label>` : ""}
  <div class="gap"><button class="btn wide" data-act="rsave">Guardar rutina</button>${r.id ? `<button class="btn ghost wide" data-act="rdel">Borrar rutina</button>` : ""}</div>`);
}
const keepRoutineFields = () => { const r = S.re; if (!r) return; const n = $("#rname"), f = $("#rfocus"), sh = $("#rshared"); if (n) r.name = n.value; if (f) r.focus = f.value; if (sh) r.owner = sh.checked ? null : S.who; };
async function saveRoutine() {
  keepRoutineFields(); const r = S.re;
  if (!r.name.trim()) { setStatus("Ponle nombre a la rutina"); return; }
  const row = { name: r.name.trim(), focus: (r.focus || "").trim() || null, exercises: r.exercises, owner: isAdmin() ? r.owner : S.me.id, sort: r.sort ?? 100 };
  const res = r.id ? await S.sb.from("routines").update(row).eq("id", r.id).select().single() : await S.sb.from("routines").insert(row).select().single();
  if (res.error) return fail(res.error, "guardar la rutina");
  const i = S.routines.findIndex(x => x.id === res.data.id); if (i >= 0) S.routines[i] = res.data; else S.routines.push(res.data);
  S.re = null; closeSheet(); S.tab = "rutinas"; go(); setStatus("Rutina guardada");
}
/* --- ejercicios --- */
function sExercise(e) {
  const x = e || { id: null, name: "", grp: "Pecho", muscle: "", equipment: "", rest: 90, what: "", how: "", mistakes: "" };
  openSheet(top(e ? "Editar ejercicio" : "Nuevo ejercicio") + `<label class="f" for="en">Nombre</label><input type="text" id="en" value="${esc(x.name)}">
  <label class="f" for="eg">Grupo</label><select id="eg">${GROUPS.map(g => `<option${g === x.grp ? " selected" : ""}>${g}</option>`).join("")}</select>
  <label class="f" for="em">Músculos</label><input type="text" id="em" value="${esc(x.muscle || "")}" placeholder="Pecho y tríceps">
  <label class="f" for="eq">Material</label><input type="text" id="eq" value="${esc(x.equipment || "")}" placeholder="Mancuernas">
  <label class="f" for="er">Descanso entre series (segundos)</label><input type="number" id="er" inputmode="numeric" value="${esc(x.rest ?? 90)}">
  <label class="f" for="ew">Qué es</label><textarea id="ew">${esc(x.what || "")}</textarea>
  <label class="f" for="eh">Cómo se hace</label><textarea id="eh">${esc(x.how || "")}</textarea>
  <label class="f" for="ek">Errores típicos</label><textarea id="ek">${esc(x.mistakes || "")}</textarea>
  <div class="gap"><button class="btn wide" data-act="exsave" data-id="${esc(x.id || "")}">Guardar ejercicio</button></div>`);
}
async function saveExercise(id) {
  const v = s => ($(s)?.value || "").trim();
  const row = { name: v("#en"), grp: v("#eg") || "Otros", muscle: v("#em") || null, equipment: v("#eq") || null, rest: Math.round(num(v("#er")) || 90), what: v("#ew") || null, how: v("#eh") || null, mistakes: v("#ek") || null };
  if (!row.name) { setStatus("Ponle nombre al ejercicio"); return; }
  let res;
  if (id) res = await S.sb.from("exercises").update(row).eq("id", id).select().single();
  else { let nid = slug(row.name); if (S.ex.some(e => e.id === nid)) nid += "-" + Math.random().toString(36).slice(2, 6); res = await S.sb.from("exercises").insert({ ...row, id: nid, created_by: S.me.id }).select().single(); }
  if (res.error) return fail(res.error, "guardar el ejercicio");
  const i = S.ex.findIndex(x => x.id === res.data.id); if (i >= 0) S.ex[i] = res.data; else S.ex.push(res.data);
  S.ex.sort((a, b) => a.name.localeCompare(b.name, "es"));
  closeSheet(); render(); setStatus("Ejercicio guardado");
}
/* --- perfiles e invitaciones --- */
function sProfiles(justInvited) {
  let h = top("Perfil");
  h += `<div class="row" style="cursor:default"><span class="av" style="--c:${esc(S.me.color)}">${esc(S.me.name.slice(0, 1).toUpperCase())}</span><span><b>${esc(S.me.name)}</b><small>${esc(S.me.email)}${isAdmin() ? " · administrador" : ""}</small></span></div>`;
  h += `<div class="card facts" style="margin-top:8px"><h3 style="margin:0 0 4px">Mi ficha</h3>${factsHtml(S.me)}<button class="btn ghost sm" data-act="body" data-id="${esc(S.me.id)}" style="margin-top:10px">${bodyEmpty(S.me) ? "Rellenar mi ficha" : "Editar mi ficha"}</button></div>`;
  if (isAdmin()) {
    h += `<h3>Ver y planificar a…</h3>` + S.members.map(m => `<button class="row${m.id === S.who ? " sel" : ""}" data-act="pickp" data-id="${esc(m.id)}"><span class="av" style="--c:${esc(m.color)}">${esc(m.name.slice(0, 1).toUpperCase())}</span><span><b>${esc(m.name)}</b><small>${esc(m.email)}</small></span><span class="go">${m.id === S.who ? "✓" : ""}</span></button>`).join("");
    if (justInvited) h += `<div class="card coach" style="margin-top:10px"><h3>Invitación creada</h3><p>${esc(justInvited.name)} ya puede registrarse con ${esc(justInvited.email)}.</p><div class="gap"><a class="btn wide" href="${esc(mailto(justInvited))}">Enviarle el correo de invitación</a><button class="btn ghost wide" data-act="copyinv" data-email="${esc(justInvited.email)}">Copiar el mensaje</button></div></div>`;
    h += `<h3>Invitar por correo</h3><label class="f" for="iname">Nombre</label><input type="text" id="iname" placeholder="Mamá"><label class="f" for="iemail">Correo</label><input type="email" id="iemail" placeholder="correo@ejemplo.com" autocomplete="off"><div class="gap"><button class="btn wide" data-act="invite">Invitar</button></div>`;
    const pending = S.invites.filter(i => !S.members.some(m => m.email === i.email));
    if (pending.length) h += `<h3>Invitaciones pendientes</h3>` + pending.map(i => `<div class="row" style="cursor:default"><span><b>${esc(i.name)}</b><small>${esc(i.email)}</small></span><a class="go" href="${esc(mailto(i))}">Reenviar</a><button class="x" data-act="uninvite" data-email="${esc(i.email)}">Quitar</button></div>`).join("");
  }
  h += `<div class="gap"><button class="btn ghost wide" data-act="logout">Cerrar sesión</button></div>`;
  openSheet(h);
}
const invText = i => `Hola ${i.name}:\n\nTe he dado acceso a mi Cuaderno de gym para que apuntes tus entrenamientos y yo te pueda ayudar con las rutinas.\n\n1. Entra en ${APP_URL}\n2. Pulsa "Crear cuenta" y regístrate con este correo: ${i.email}\n3. Elige una contraseña y listo.\n\n${S.me.name}`;
const mailto = i => `mailto:${encodeURIComponent(i.email)}?subject=${encodeURIComponent("Te invito a mi Cuaderno de gym")}&body=${encodeURIComponent(invText(i))}`;
function sBody(id) {
  const p = person(id) || (id === S.me.id ? S.me : null); if (!p) return;
  const mine = p.id === S.me.id;
  openSheet(top(mine ? "Mi ficha" : `Ficha de ${esc(p.name)}`) + `<p class="meta">${mine ? "La ve el administrador para adaptar tus rutinas. Nadie más." : "Solo la veis tú y " + esc(p.name) + "."}</p>
  <label class="f" for="bname">Nombre</label><input type="text" id="bname" value="${esc(p.name)}" autocomplete="name">
  <label class="f" for="bbirth">Fecha de nacimiento</label><input type="date" id="bbirth" value="${esc(p.birth_date || "")}" max="${TODAY}">
  <div class="two"><div><label class="f" for="bheight">Estatura (cm)</label><input type="number" id="bheight" inputmode="decimal" step="0.5" min="50" max="250" value="${esc(p.height_cm ?? "")}" placeholder="175"></div>
  <div><label class="f" for="bweight">Peso (kg)</label><input type="number" id="bweight" inputmode="decimal" step="0.1" min="20" max="350" value="${esc(p.weight_kg ?? "")}" placeholder="80"></div></div>
  <label class="f" for="babout">Salud, dolores y objetivos</label><textarea id="babout" style="min-height:150px" placeholder="Enfermedades, lesiones, operaciones, dolores (dónde y cuándo aparecen), medicación que afecte al ejercicio y qué te gustaría conseguir.">${esc(p.about || "")}</textarea>
  <p class="err" id="berr"></p>
  <div class="gap"><button class="btn wide" data-act="bsave" data-id="${esc(p.id)}">Guardar ficha</button></div>`);
}
async function saveBody(id) {
  const v = s => ($(s)?.value || "").trim(), err = $("#berr");
  const h = num(v("#bheight")), w = num(v("#bweight"));
  if (h != null && (h < 50 || h > 250)) { err.textContent = "La estatura va en centímetros, por ejemplo 175"; return; }
  if (w != null && (w < 20 || w > 350)) { err.textContent = "Revisa el peso, en kilos"; return; }
  if (!v("#bname")) { err.textContent = "Pon un nombre"; return; }
  const row = { name: v("#bname"), birth_date: v("#bbirth") || null, height_cm: h, weight_kg: w, about: v("#babout") || null, body_updated_at: new Date().toISOString() };
  const { data, error } = await S.sb.from("profiles").update(row).eq("id", id).select().single();
  if (error) { err.textContent = "No se pudo guardar: " + error.message; return; }
  const i = S.members.findIndex(m => m.id === id); if (i >= 0) S.members[i] = data; if (id === S.me.id) S.me = data;
  closeSheet(); render(); setStatus("Ficha guardada");
}
function sCoach() {
  openSheet(top("Nota del entrenador") + `<p class="meta">Para ${esc(whoP()?.name)}. Aparece arriba en su día de hoy.</p><textarea id="ctext" style="min-height:160px;margin-top:10px">${esc(S.coach?.text || "")}</textarea><div class="gap"><button class="btn wide" data-act="csave">Guardar nota</button></div>`);
}

/* ================= descanso ================= */
let rI = null;
function rest(sec) {
  clearInterval(rI); const end = Date.now() + sec * 1000, box = $("#rest"); box.classList.add("on");
  const t = () => { const l = Math.max(0, end - Date.now()), s = Math.ceil(l / 1000); $("#restT").textContent = `${Math.floor(s / 60)}:${pad(s % 60)}`; $("#restBar").style.width = (l / (sec * 10)) + "%"; if (!l) { clearInterval(rI); setTimeout(() => box.classList.remove("on"), 1500); } };
  t(); rI = setInterval(t, 250);
}

/* ================= acciones ================= */
function addExercise(id) { const s = curSess(); const e = exById(id); if (!e) return; s.exercises.push({ id, name: e.name, sets: [] }); S.open = s.exercises.length - 1; putSess(s); closeSheet(); S.tab = "dia"; go(); }
function loadRoutine(rid) {
  const r = rById(rid); if (!r) return; const s = curSess(); if (!s.title) s.title = r.name;
  for (const id of r.exercises || []) if (exById(id) && !s.exercises.some(e => e.id === id)) s.exercises.push({ id, name: exById(id).name, sets: [] });
  S.open = 0; putSess(s); closeSheet(); S.tab = "dia"; go();
}
async function switchWho(id) {
  await flushNow(); S.who = id; S.draft = {}; S.open = null; S.sessions = []; S.plans = []; S.coach = null;
  try { localStorage.setItem("gym.who", id); } catch (e) { }
  render(); setStatus("Cargando…");
  try { await loadWho(); setStatus(""); } catch (e) { fail(e, "cargar los datos"); }
  render();
}

document.addEventListener("click", async ev => {
  const tb = ev.target.closest("[data-tab]");
  if (tb) { S.tab = tb.dataset.tab; if (S.tab === "dia") S.date = TODAY; go(); scrollTo(0, 0); return; }
  const b = ev.target.closest("[data-act]"); if (!b) return;
  const a = b.dataset.act, i = +b.dataset.i;
  switch (a) {
    case "close": return closeSheet();
    case "profiles": return sProfiles();
    case "restskip": clearInterval(rI); $("#rest").classList.remove("on"); return;
    case "prevd": S.date = addD(S.date, -1); S.open = null; return render();
    case "nextd": S.date = addD(S.date, 1); S.open = null; return render();
    case "prevm": case "nextm": { const d = pk(S.month + "-01"); d.setMonth(d.getMonth() + (a === "prevm" ? -1 : 1)); S.month = dk(d).slice(0, 7); return render(); }
    case "goday": S.date = b.dataset.k; S.open = null; S.tab = "dia"; hideTip(); go(); scrollTo(0, 0); return;
    case "newplan": return sPlan(null);
    case "editplan": return sPlan(S.plans.find(p => p.id === b.dataset.id));
    case "ptype": S.pe.note = $("#pnote")?.value ?? S.pe.note; if ($("#plabel")) S.pe.label = $("#plabel").value; S.pe.type = b.dataset.t; if (S.pe.type === "rutina" && !S.pe.routine_id) S.pe.routine_id = visibleRoutines()[0]?.id || null; return drawPlan();
    case "prout": S.pe.note = $("#pnote")?.value ?? S.pe.note; S.pe.routine_id = b.dataset.id; return drawPlan();
    case "psave": return savePlan();
    case "pdel": { const id = S.pe.id; const { error } = await S.sb.from("plans").delete().eq("id", id); if (error) return fail(error, "quitar la actividad"); S.plans = S.plans.filter(p => p.id !== id); closeSheet(); return render(); }
    case "pstate": {
      const p = S.plans.find(x => x.id === b.dataset.id); if (!p) return;
      const want = b.dataset.s, ns = planState(p) === want ? null : want;
      if (!ns && want === "hecho" && p.type === "rutina" && setsOf(sessFor(p.date)) > 0) { setStatus("Está hecho porque hay series anotadas ese día. Márcalo como parcial o fallado si no lo terminaste"); return; }
      const old = { status: p.status, done: p.done };
      p.status = ns; p.done = ns === "hecho"; render();
      const { error } = await S.sb.from("plans").update({ status: ns, done: ns === "hecho" }).eq("id", p.id);
      if (error) { Object.assign(p, old); render(); fail(error, "marcar la actividad"); }
      return;
    }
    case "planr": S.tab = "dia"; S.pe = { id: null, date: S.date, type: "rutina", routine_id: b.dataset.id, label: "", note: "", done: false }; go(); return drawPlan();
    case "coach": return sCoach();
    case "body": return sBody(b.dataset.id);
    case "bsave": return saveBody(b.dataset.id);
    case "csave": {
      const text = $("#ctext").value; const { data, error } = await S.sb.from("coach_notes").upsert({ user_id: S.who, text, updated_at: new Date().toISOString() }, { onConflict: "user_id" }).select().single();
      if (error) return fail(error, "guardar la nota"); S.coach = data; closeSheet(); return render();
    }
    case "info": return sInfo(b.dataset.id);
    case "addex": return sAdd();
    case "pick": return addExercise(b.dataset.id);
    case "loadr": return loadRoutine(b.dataset.id);
    case "open": S.open = S.open === i ? null : i; return render();
    case "st": { const s = sessFor(S.date); if (!s) return; const e = s.exercises[i], d = draftFor(e), f = b.dataset.f; d[f] = Math.max(0, (num(d[f]) || 0) + (+b.dataset.d)); const inp = $(`#d-${f}-${i}`); if (inp) inp.value = d[f]; return; }
    case "logs": {
      const s = curSess(), e = s.exercises[i], d = draftFor(e); const reps = num($(`#d-reps-${i}`)?.value), w = num($(`#d-weight-${i}`)?.value);
      if (reps == null) { setStatus("Pon las repeticiones"); return; }
      e.sets.push({ reps, weight: w, at: new Date().toISOString() }); d.reps = reps; d.weight = w; putSess(s); rest(exById(e.id)?.rest || 90); return render();
    }
    case "dels": { const s = curSess(); s.exercises[i].sets.splice(+b.dataset.j, 1); putSess(s); return render(); }
    case "rmex": { const s = curSess(); if (s.exercises[i].sets.length && b.dataset.arm !== "1") { b.dataset.arm = "1"; b.textContent = "Tiene series anotadas. Pulsa otra vez para quitarlo"; return; } s.exercises.splice(i, 1); S.open = null; putSess(s); return render(); }
    case "newr": return sRoutine(null);
    case "editr": return sRoutine(rById(b.dataset.id));
    case "rpickopen": keepRoutineFields(); S.re.picking = true; S.q = ""; return drawRoutine();
    case "rback": S.re.picking = false; return drawRoutine();
    case "rpick": S.re.exercises.push(b.dataset.id); S.re.picking = false; return drawRoutine();
    case "rup": case "rdown": { keepRoutineFields(); const x = S.re.exercises, j = a === "rup" ? i - 1 : i + 1; if (j < 0 || j >= x.length) return; [x[i], x[j]] = [x[j], x[i]]; return drawRoutine(); }
    case "rrm": keepRoutineFields(); S.re.exercises.splice(i, 1); return drawRoutine();
    case "rsave": return saveRoutine();
    case "rdel": {
      if (b.dataset.arm !== "1") { b.dataset.arm = "1"; b.textContent = "Pulsa otra vez para borrarla"; return; }
      const id = S.re.id; const { error } = await S.sb.from("routines").delete().eq("id", id); if (error) return fail(error, "borrar la rutina");
      S.routines = S.routines.filter(r => r.id !== id); S.re = null; closeSheet(); return render();
    }
    case "newex": return sExercise(null);
    case "editex": return sExercise(exById(b.dataset.id));
    case "exsave": return saveExercise(b.dataset.id || null);
    case "pickp": closeSheet(); return switchWho(b.dataset.id);
    case "invite": {
      const name = ($("#iname")?.value || "").trim(), email = ($("#iemail")?.value || "").trim().toLowerCase();
      if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { setStatus("Pon un nombre y un correo válido"); return; }
      const { data, error } = await S.sb.from("invitations").upsert({ email, name, invited_by: S.me.id }, { onConflict: "email" }).select().single();
      if (error) return fail(error, "crear la invitación");
      S.invites = S.invites.filter(x => x.email !== email).concat(data);
      try { await loadBase(); } catch (e) { }
      return sProfiles(data);
    }
    case "uninvite": { const email = b.dataset.email; const { error } = await S.sb.from("invitations").delete().eq("email", email); if (error) return fail(error, "quitar la invitación"); S.invites = S.invites.filter(x => x.email !== email); return sProfiles(); }
    case "copyinv": { const inv = S.invites.find(x => x.email === b.dataset.email); try { await navigator.clipboard.writeText(invText(inv)); b.textContent = "Copiado"; } catch (e) { b.textContent = "No se pudo copiar"; } return; }
    case "logout": await flushNow(); await S.sb.auth.signOut(); location.reload(); return;
    case "authmode": S.authMode = b.dataset.m; return vAuth();
    case "authgo": return doAuth();
    case "forgot": {
      const email = ($("#aemail")?.value || "").trim(); if (!email) { $("#aerr").textContent = "Escribe tu correo arriba"; return; }
      const { error } = await S.sb.auth.resetPasswordForEmail(email, { redirectTo: APP_URL });
      $("#aerr").textContent = error ? "No se pudo enviar: " + error.message : "Si el correo existe, te llegará un enlace para cambiar la contraseña."; return;
    }
  }
});
document.addEventListener("input", ev => {
  const t = ev.target;
  if (t.id === "q") { S.q = t.value; const x = t.parentElement.querySelector("#xl") || $("#xl"); if (x) x.innerHTML = exList(t.dataset.list || "info"); return; }
  if (t.id === "notes") { const s = curSess(); s.notes = t.value; putSess(s); return; }
  if (t.id && t.id.startsWith("d-")) { const s = sessFor(S.date); if (!s) return; const e = s.exercises[+t.dataset.i]; draftFor(e)[t.dataset.f] = num(t.value); }
});
document.addEventListener("keydown", e => { if (e.key === "Escape") closeSheet(); if (e.key === "Enter" && (e.target.id === "apass" || e.target.id === "aemail")) doAuth(); });

/* tooltip del calendario (ratón) */
const tip = $("#tip");
function hideTip() { tip.hidden = true; }
document.addEventListener("mouseover", e => {
  const d = e.target.closest?.(".d[data-tip]"); if (!d) { hideTip(); return; }
  tip.innerHTML = `<b>${esc(d.dataset.tipd)}</b>${esc(d.dataset.tip)}`; tip.hidden = false;
  const r = d.getBoundingClientRect(); const x = Math.min(innerWidth - 250, Math.max(8, r.left)); tip.style.left = x + "px"; tip.style.top = Math.max(8, r.top - tip.offsetHeight - 8) + "px";
});
addEventListener("scroll", hideTip, { passive: true });

/* navegación por hash */
const TABS = ["dia", "calendario", "rutinas", "historial", "ejercicios"];
function go() { if (location.hash !== "#" + S.tab) history.replaceState(null, "", "#" + S.tab); render(); }
addEventListener("hashchange", () => { const h = location.hash.slice(1); if (TABS.includes(h) && h !== S.tab) { S.tab = h; render(); } });
{ const h = location.hash.slice(1); if (TABS.includes(h)) S.tab = h; }

/* ================= acceso ================= */
function vAuth(msg) {
  $("#tabs").hidden = true; $("#profBtn").hidden = true;
  const reg = S.authMode === "signup";
  app.innerHTML = `<div class="auth"><h1>${reg ? "Crear cuenta" : "Entrar"}</h1><p class="meta">${reg ? "Usa el correo con el que te han invitado." : "Tus rutinas, tus series y tus pesos."}</p>
  <div class="card">${reg ? `<label class="f" for="aname">Tu nombre</label><input type="text" id="aname" autocomplete="name">` : ""}
  <label class="f" for="aemail">Correo</label><input type="email" id="aemail" autocomplete="email">
  <label class="f" for="apass">Contraseña</label><input type="password" id="apass" autocomplete="${reg ? "new-password" : "current-password"}" minlength="6">
  <p class="err" id="aerr">${esc(msg || "")}</p>
  <div class="gap"><button class="btn wide" data-act="authgo">${reg ? "Crear cuenta" : "Entrar"}</button>
  <button class="btn ghost wide" data-act="authmode" data-m="${reg ? "login" : "signup"}">${reg ? "Ya tengo cuenta" : "Crear cuenta nueva"}</button>
  ${reg ? "" : `<button class="link" data-act="forgot">He olvidado la contraseña</button>`}</div></div></div>`;
}
async function doAuth() {
  const email = ($("#aemail")?.value || "").trim(), password = $("#apass")?.value || "", name = ($("#aname")?.value || "").trim(), err = $("#aerr");
  if (!email || password.length < 6) { err.textContent = "Escribe tu correo y una contraseña de al menos 6 caracteres"; return; }
  err.textContent = "Un momento…";
  const res = S.authMode === "signup"
    ? await S.sb.auth.signUp({ email, password, options: { data: { name: name || email.split("@")[0] }, emailRedirectTo: APP_URL } })
    : await S.sb.auth.signInWithPassword({ email, password });
  if (res.error) { err.textContent = traducir(res.error.message); return; }
  if (S.authMode === "signup" && !res.data.session) { err.textContent = "Cuenta creada. Revisa tu correo para confirmarla y luego entra."; S.authMode = "login"; return; }
  await start(res.data.session || res.data);
}
const traducir = m => /Invalid login/i.test(m) ? "Correo o contraseña incorrectos" : /already registered/i.test(m) ? "Ese correo ya tiene cuenta. Entra con tu contraseña." : /Email not confirmed/i.test(m) ? "Tienes que confirmar el correo antes de entrar" : m;

async function start(session) {
  const uid = session?.user?.id; if (!uid) return vAuth();
  setStatus("Cargando…");
  const { data: me, error } = await S.sb.from("profiles").select("*").eq("id", uid).maybeSingle();
  if (error) { setStatus(""); return vAuth("No se pudo cargar tu perfil: " + error.message); }
  if (!me) {
    $("#tabs").hidden = true;
    app.innerHTML = `<div class="empty"><h2>Aún no tienes acceso</h2><p>Tu cuenta (${esc(session.user.email)}) existe, pero ese correo no está invitado. Pide al administrador que te invite con este mismo correo y vuelve a entrar.</p><div class="gap" style="max-width:320px;margin:16px auto 0"><button class="btn wide" data-act="reload" onclick="location.reload()">Ya me han invitado</button><button class="btn ghost wide" data-act="logout">Cerrar sesión</button></div></div>`;
    setStatus(""); return;
  }
  S.me = me; let w = null; try { w = localStorage.getItem("gym.who"); } catch (e) { }
  S.who = me.id;
  try { await loadBase(); } catch (e) { fail(e, "cargar los datos"); }
  if (isAdmin() && w && S.members.some(m => m.id === w)) S.who = w;
  try { await loadWho(); setStatus(""); } catch (e) { fail(e, "cargar tus datos"); }
  go();
}

(async () => {
  if (!window.supabase || !CFG.supabaseUrl || !CFG.supabaseAnonKey) {
    app.innerHTML = `<div class="empty"><h2>Falta configurar</h2><p>Rellena config.js con la URL y la clave pública de tu proyecto de Supabase.</p></div>`; return;
  }
  S.sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  S.sb.auth.onAuthStateChange((evt) => { if (evt === "PASSWORD_RECOVERY") sNewPass(); });
  const { data } = await S.sb.auth.getSession();
  if (data.session) await start(data.session); else vAuth();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S.me && !Q.size && !sheet.classList.contains("on")) refreshAll(); });
})();
function sNewPass() {
  openSheet(top("Nueva contraseña") + `<label class="f" for="np">Contraseña nueva</label><input type="password" id="np" minlength="6" autocomplete="new-password"><p class="err" id="nperr"></p><div class="gap"><button class="btn wide" id="npgo">Guardar</button></div>`);
  $("#npgo").addEventListener("click", async () => { const p = $("#np").value; if (p.length < 6) { $("#nperr").textContent = "Mínimo 6 caracteres"; return; } const { error } = await S.sb.auth.updateUser({ password: p }); $("#nperr").textContent = error ? error.message : "Contraseña cambiada"; if (!error) setTimeout(closeSheet, 900); });
}
})();
