// crtanje.js = crtanje tlocrta zgrade i proračun s po obodu krova.
// Formule (KI, RAZMAK_ODVODA, kcTabela, kcDvaOdvoda, kcMrezaPrvi, fmt)
// dolaze iz proracun.js, koji se učitava prije ove datoteke.

// ===============================================================
// 1) STANJE APLIKACIJE: sve što korisnik nacrta čuva se ovdje
// ===============================================================

const platno = document.getElementById("platno");
const ctx = platno.getContext("2d"); // "olovka" za crtanje po platnu

const POMAK = 30; // rub crteža u pikselima
const SNAP = 0.5; // tačke se hvataju na 0,5 m

let mod = "zgrada";    // aktivni alat: "zgrada" | "odvod" | "tacka"
let tjemena = [];      // uglovi zgrade [{x, y}] u metrima
let zatvoreno = false; // da li je obod zgrade zatvoren
let odvodi = [];       // položaji odvoda: udaljenost po obodu u metrima
let tackaT = null;     // položaj tačke razmatranja po obodu (null = nije izabrana)
let mis = null;        // trenutni položaj miša u metrima
let istorija = [];     // prethodna stanja, za dugme "Poništi"
let analiza = null;    // zadnji proračun duž cijelog oboda

// Sačuvaj trenutno stanje prije svake promjene (za "Poništi")
function sacuvajStanje() {
  istorija.push(JSON.stringify({ tjemena, zatvoreno, odvodi, tackaT }));
  if (istorija.length > 100) istorija.shift();
}

function ponisti() {
  const zadnje = istorija.pop();
  if (!zadnje) return;
  ({ tjemena, zatvoreno, odvodi, tackaT } = JSON.parse(zadnje));
  if (!zatvoreno) mod = "zgrada"; // zgrada opet otvorena -> nastavi crtati
  osvjezi();
}

// ===============================================================
// 2) GEOMETRIJA: obod zgrade, položaj po obodu, projekcija klika
// ===============================================================

// Lista stranica zgrade: početak a, kraj b, dužina, i gdje počinje po obodu
function stranice() {
  const lista = [];
  let pocetak = 0;
  for (let i = 0; i < tjemena.length; i++) {
    const a = tjemena[i];
    const b = tjemena[(i + 1) % tjemena.length];
    const duzina = Math.hypot(b.x - a.x, b.y - a.y);
    lista.push({ a, b, duzina, pocetak });
    pocetak += duzina;
  }
  return lista;
}

function obim() {
  return stranice().reduce((zbir, s) => zbir + s.duzina, 0);
}

// Iz udaljenosti po obodu t (u m) izračunaj tačku {x, y}
function tackaNaObodu(t) {
  const P = obim();
  t = ((t % P) + P) % P;
  for (const s of stranice()) {
    if (t <= s.pocetak + s.duzina) {
      const u = s.duzina ? (t - s.pocetak) / s.duzina : 0;
      return { x: s.a.x + u * (s.b.x - s.a.x), y: s.a.y + u * (s.b.y - s.a.y) };
    }
  }
  return { ...tjemena[0] };
}

// Nađi najbližu tačku na obodu za kliknutu tačku p
function projicirajNaObod(p) {
  let najbliza = { t: 0, udaljenost: Infinity };
  for (const s of stranice()) {
    if (!s.duzina) continue;
    const dx = s.b.x - s.a.x;
    const dy = s.b.y - s.a.y;
    let u = ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / (s.duzina * s.duzina);
    u = Math.max(0, Math.min(1, u));
    const q = { x: s.a.x + u * dx, y: s.a.y + u * dy };
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d < najbliza.udaljenost) najbliza = { t: s.pocetak + u * s.duzina, udaljenost: d };
  }
  return najbliza;
}

// Najkraći put između dvije tačke po obodu (može ići u oba smjera)
function razmakPoObodu(t1, t2) {
  const P = obim();
  const d = Math.abs(t1 - t2);
  return Math.min(d, P - d);
}

// ===============================================================
// 3) PRORAČUN: sigurnosni razmak s za tačku na obodu
// ===============================================================

function vrijednost(id) {
  return parseFloat(document.getElementById(id).value.replace(",", "."));
}

function parametri() {
  const klasa = document.getElementById("klasa").value;
  return {
    klasa,
    ki: KI[klasa],
    km: vrijednost("materijal"),
    h: vrijednost("visina"),
    zEP: vrijednost("nivo-ep") || 0,
    metoda: document.getElementById("metoda").value
  };
}

// s = ki/km · (kc1 · l1 + kc2 · l2)
//   l1 = put po hvataljci do najbližeg odvoda
//   l2 = put niz odvod do nivoa izjednačenja potencijala
function proracunajS(t, p) {
  const n = odvodi.length;
  const c = Math.min(...odvodi.map((o) => razmakPoObodu(t, o)));
  const l1 = c;
  const l2 = Math.max(0, p.h - p.zEP);

  let kc1, kc2, nacin;
  if (p.metoda === "tabela") {
    kc1 = kc2 = kcTabela(n);
    nacin = `tabela (n = ${n})`;
  } else if (n === 1) {
    kc1 = kc2 = 1;
    nacin = "jedan odvod: kc = 1";
  } else if (n === 2) {
    const cOdvoda = razmakPoObodu(odvodi[0], odvodi[1]);
    kc1 = kc2 = kcDvaOdvoda(p.h, cOdvoda);
    nacin = `dva odvoda: kc = (h + c)/(2h + c), c = ${fmt(cOdvoda, 2)} m`;
  } else {
    kc1 = kcMrezaPrvi(n, c, p.h);
    kc2 = 1 / n; // prijedlog za odvod – provjeri prema normi
    nacin = `mreža, n = ${n}: kc1 = 1/(2n) + 0,1 + 0,2·∛(c/h), kc2 = 1/n`;
  }

  const s = (p.ki / p.km) * (kc1 * l1 + kc2 * l2);
  return { s, c, l1, l2, kc1, kc2, n, nacin };
}

// Izračunaj s u mnogo tačaka duž cijelog oboda (za bojenje i maksimum)
function analizirajObod(p) {
  const P = obim();
  const korak = Math.max(0.05, P / 1000);
  const uzorci = [];
  for (let t = 0; t <= P; t += korak) uzorci.push({ t, s: proracunajS(t, p).s });
  let max = uzorci[0];
  let min = uzorci[0];
  for (const u of uzorci) {
    if (u.s > max.s) max = u;
    if (u.s < min.s) min = u;
  }
  return { uzorci, max, min };
}

// Provjere prema normi
function provjeriOdvode(p) {
  const poruke = [];
  const predugi = []; // dijelovi oboda gdje su odvodi predaleko
  if (odvodi.length < 2) poruke.push("Norma traži najmanje 2 odvoda.");

  const dozvoljeno = RAZMAK_ODVODA[p.klasa];
  const P = obim();
  const sortirani = [...odvodi].sort((a, b) => a - b);
  if (sortirani.length > 1) {
    sortirani.forEach((od, i) => {
      const doNaredni = i + 1 < sortirani.length ? sortirani[i + 1] : sortirani[0] + P;
      if (doNaredni - od > dozvoljeno + 1e-6) predugi.push({ od, do: doNaredni, d: doNaredni - od });
    });
  }
  if (predugi.length) {
    poruke.push(
      `${predugi.length}× razmak između odvoda veći od ${dozvoljeno} m (tipično za klasu ${p.klasa}). ` +
      `Najveći: ${fmt(Math.max(...predugi.map((x) => x.d)), 1)} m. Označeno crveno na crtežu.`
    );
  }
  return { poruke, predugi };
}

// ===============================================================
// 4) CRTANJE NA PLATNU
// ===============================================================

function mjerilo() {
  return Number(document.getElementById("mjerilo").value);
}
function uPiksele(p) {
  const m = mjerilo();
  return { x: POMAK + p.x * m, y: POMAK + p.y * m };
}
function uMetre(px, py) {
  const m = mjerilo();
  return { x: (px - POMAK) / m, y: (py - POMAK) / m };
}
function uhvati(v) {
  return Math.round(v / SNAP) * SNAP;
}

// Boja od zelene (malo s) preko žute do crvene (veliko s), udio 0..1
function boja(udio) {
  const zelena = [46, 157, 79], zuta = [232, 185, 35], crvena = [200, 55, 45];
  const [a, b, u] = udio < 0.5 ? [zelena, zuta, udio * 2] : [zuta, crvena, (udio - 0.5) * 2];
  const k = a.map((v, i) => Math.round(v + (b[i] - v) * u));
  return `rgb(${k[0]}, ${k[1]}, ${k[2]})`;
}

function linija(x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function tekst(t, x, y, opcije = {}) {
  ctx.font = opcije.font || "12px Segoe UI, sans-serif";
  ctx.textAlign = opcije.poravnanje || "center";
  ctx.textBaseline = "middle";
  // bijela pozadina da se tekst čita preko linija
  const sirina = ctx.measureText(t).width;
  const lijevo = ctx.textAlign === "center" ? x - sirina / 2 : ctx.textAlign === "right" ? x - sirina : x;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillRect(lijevo - 3, y - 9, sirina + 6, 18);
  ctx.fillStyle = opcije.boja || "#1d2733";
  ctx.fillText(t, x, y);
}

// Crtanje dijela oboda od t1 do t2 (može preći preko uglova)
function putanjaPoObodu(t1, t2) {
  const korak = 0.1;
  ctx.beginPath();
  for (let t = t1; t <= t2 + 1e-9; t += korak) {
    const q = uPiksele(tackaNaObodu(Math.min(t, t2)));
    t === t1 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y);
  }
  const kraj = uPiksele(tackaNaObodu(t2));
  ctx.lineTo(kraj.x, kraj.y);
  ctx.stroke();
}

function crtaj() {
  // Prilagodi veličinu platna ekranu (oštar prikaz i na HiDPI ekranima)
  const dpr = window.devicePixelRatio || 1;
  const W = platno.clientWidth;
  const H = platno.clientHeight;
  if (platno.width !== W * dpr || platno.height !== H * dpr) {
    platno.width = W * dpr;
    platno.height = H * dpr;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // --- Mreža ---
  const m = mjerilo();
  ctx.lineWidth = 1;
  for (let i = 0; POMAK + i * m <= W; i++) {
    ctx.strokeStyle = i % 5 === 0 ? "#d3dae3" : "#eef1f5";
    linija(POMAK + i * m, 0, POMAK + i * m, H);
    if (i % 10 === 0) tekst(`${i} m`, POMAK + i * m, 12, { boja: "#7a8796", font: "11px Segoe UI" });
  }
  for (let i = 0; POMAK + i * m <= H; i++) {
    ctx.strokeStyle = i % 5 === 0 ? "#d3dae3" : "#eef1f5";
    linija(0, POMAK + i * m, W, POMAK + i * m);
  }

  if (!tjemena.length) return;

  // --- Obod zgrade ---
  ctx.beginPath();
  tjemena.forEach((t, i) => {
    const q = uPiksele(t);
    i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y);
  });
  if (zatvoreno) {
    ctx.closePath();
    ctx.fillStyle = "rgba(31, 58, 95, 0.07)";
    ctx.fill();
  }
  ctx.strokeStyle = "#1f3a5f";
  ctx.lineWidth = 2;
  ctx.stroke();

  // --- Linija prema mišu dok se crta ---
  if (!zatvoreno && mis && mod === "zgrada") {
    const a = uPiksele(tjemena[tjemena.length - 1]);
    const b = uPiksele(mis);
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = "#1f3a5f";
    linija(a.x, a.y, b.x, b.y);
    ctx.setLineDash([]);
    const d = Math.hypot(mis.x - tjemena[tjemena.length - 1].x, mis.y - tjemena[tjemena.length - 1].y);
    tekst(`${fmt(d, 1)} m`, (a.x + b.x) / 2, (a.y + b.y) / 2 - 12);
  }

  // --- Uglovi ---
  tjemena.forEach((t, i) => {
    const q = uPiksele(t);
    ctx.fillStyle = i === 0 && !zatvoreno ? "#e8b923" : "#1f3a5f";
    ctx.beginPath();
    ctx.arc(q.x, q.y, i === 0 && !zatvoreno ? 6 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  });

  if (!zatvoreno) return;

  // --- Dužine stranica ---
  for (const s of stranice()) {
    const a = uPiksele(s.a), b = uPiksele(s.b);
    if (s.duzina * m > 40) tekst(`${fmt(s.duzina, 1)} m`, (a.x + b.x) / 2, (a.y + b.y) / 2, { boja: "#5b6878" });
  }

  if (!odvodi.length || !analiza) return;
  const p = parametri();

  // --- Predugi razmaci između odvoda (crvena podloga) ---
  ctx.strokeStyle = "rgba(200, 55, 45, 0.25)";
  ctx.lineWidth = 16;
  ctx.lineCap = "round";
  for (const dio of provjeriOdvode(p).predugi) putanjaPoObodu(dio.od, dio.do);

  // --- Obojeni obod prema vrijednosti s ---
  const { uzorci, max, min } = analiza;
  const raspon = max.s - min.s || 1;
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  for (let i = 0; i < uzorci.length - 1; i++) {
    const a = uPiksele(tackaNaObodu(uzorci[i].t));
    const b = uPiksele(tackaNaObodu(uzorci[i + 1].t));
    ctx.strokeStyle = boja((uzorci[i].s - min.s) / raspon);
    linija(a.x, a.y, b.x, b.y);
  }
  ctx.lineCap = "butt";

  // --- Najveći s ---
  const qMax = uPiksele(tackaNaObodu(max.t));
  ctx.strokeStyle = "#c8372d";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(qMax.x, qMax.y, 10, 0, Math.PI * 2);
  ctx.stroke();
  tekst(`max ${fmt(max.s * 100, 1)} cm`, qMax.x, qMax.y - 20, { boja: "#c8372d" });

  // --- Odvodi ---
  odvodi.forEach((o, i) => {
    const q = uPiksele(tackaNaObodu(o));
    ctx.fillStyle = "#1d2733";
    ctx.strokeStyle = "white";
    ctx.lineWidth = 2;
    ctx.fillRect(q.x - 6, q.y - 6, 12, 12);
    ctx.strokeRect(q.x - 6, q.y - 6, 12, 12);
    tekst(`O${i + 1}`, q.x + 14, q.y + 14, { font: "11px Segoe UI" });
  });

  // --- Tačka razmatranja ---
  if (tackaT !== null) {
    const q = uPiksele(tackaNaObodu(tackaT));
    ctx.fillStyle = "#2f6fdb";
    ctx.strokeStyle = "white";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(q.x, q.y - 9);
    ctx.lineTo(q.x + 9, q.y);
    ctx.lineTo(q.x, q.y + 9);
    ctx.lineTo(q.x - 9, q.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    tekst(`s = ${fmt(proracunajS(tackaT, p).s * 100, 1)} cm`, q.x, q.y + 22, { boja: "#2f6fdb", font: "bold 12px Segoe UI" });
  }
}

// ===============================================================
// 5) PRIKAZ REZULTATA
// ===============================================================

function prikaziRezultat() {
  const el = document.getElementById("rezultat-sadrzaj");
  if (!zatvoreno) {
    el.innerHTML = `<p class="hint">Prvo nacrtaj i zatvori obod zgrade (ili koristi brzi unos ispod crteža).</p>`;
    return;
  }
  if (!odvodi.length) {
    el.innerHTML = `<p class="hint">Obim zgrade: ${fmt(obim(), 1)} m.<br>Sada postavi odvode (alat 2) ili klikni „Automatski odvodi“.</p>`;
    return;
  }

  if (!analiza) {
    el.innerHTML = `<p class="nok">Unesi ispravnu visinu zgrade h (veću od 0).</p>`;
    return;
  }

  const p = parametri();
  const { max } = analiza;
  const izabrana = tackaT !== null;
  const t = izabrana ? tackaT : max.t;
  const r = proracunajS(t, p);
  const sCm = r.s * 100;

  let html = `
    <div class="velik">s = ${fmt(sCm, 1)} cm</div>
    <p class="hint">${izabrana ? "Za izabranu tačku razmatranja" : "Kritična tačka (najveći s na obodu). Klikni alat 3 za drugu tačku."}</p>`;

  // Provjera stvarnog razmaka
  const stvarni = vrijednost("stvarni");
  if (isFinite(stvarni)) {
    html += stvarni >= sCm
      ? `<div class="ok">✔ Zadovoljava: ${fmt(stvarni, 1)} cm ≥ ${fmt(sCm, 1)} cm</div>`
      : `<div class="nok">✘ Ne zadovoljava: ${fmt(stvarni, 1)} cm &lt; ${fmt(sCm, 1)} cm</div>`;
  }

  html += `
    <table>
      <tr><td>Obim zgrade</td><td>${fmt(obim(), 1)} m</td></tr>
      <tr><td>Broj odvoda n</td><td>${r.n}</td></tr>
      <tr><td>Najveći s na obodu</td><td>${fmt(max.s * 100, 1)} cm</td></tr>
    </table>`;

  for (const poruka of provjeriOdvode(p).poruke) html += `<div class="upozorenje">⚠ ${poruka}</div>`;

  html += `<pre>${[
    `Način kc: ${r.nacin}`,
    `ki = ${fmt(p.ki, 2)} (klasa ${p.klasa}), km = ${fmt(p.km, 1)}`,
    `c  = ${fmt(r.c, 2)} m  (do najbližeg odvoda, po hvataljci)`,
    `l1 = ${fmt(r.l1, 2)} m  (hvataljka)`,
    `l2 = ${fmt(r.l2, 2)} m  (odvod do nivoa izjednačenja potencijala)`,
    `kc1 = ${fmt(r.kc1)}   kc2 = ${fmt(r.kc2)}`,
    `s = (${fmt(p.ki, 2)} / ${fmt(p.km, 1)}) · (${fmt(r.kc1)}·${fmt(r.l1, 2)} + ${fmt(r.kc2)}·${fmt(r.l2, 2)})`,
    `  = ${fmt(r.s)} m = ${fmt(sCm, 1)} cm`
  ].join("\n")}</pre>`;

  el.innerHTML = html;
}

const UPUTE = {
  zgrada: "Klikći uglove zgrade. Zatvori klikom na prvu (žutu) tačku ili tipkom Enter. Drži Shift za prave uglove.",
  zgradaGotova: "Zgrada je zatvorena. Za novu zgradu klikni „Obriši sve“ ili koristi brzi unos.",
  odvod: "Klikni na obod da dodaš odvod; klik na postojeći odvod ga briše. Uglovi se hvataju automatski.",
  tacka: "Klikni na obod krova gdje provjeravaš razmak (npr. kod klima-uređaja, antene, fotonapona)."
};

// Glavna funkcija: preračunaj i ponovo nacrtaj sve
function osvjezi() {
  const p = parametri();
  analiza = zatvoreno && odvodi.length && p.h > 0 ? analizirajObod(p) : null;
  document.getElementById("uputa").textContent =
    mod === "zgrada" ? (zatvoreno ? UPUTE.zgradaGotova : UPUTE.zgrada) : UPUTE[mod];
  document.querySelectorAll(".alat").forEach((b) => b.classList.toggle("aktivan", b.dataset.mod === mod));
  crtaj();
  prikaziRezultat();
}

// ===============================================================
// 6) REAKCIJE NA MIŠ, TASTATURU I DUGMAD
// ===============================================================

// Kad je Shift pritisnut, linija ide samo vodoravno ili okomito
function ortogonalno(p) {
  const zadnja = tjemena[tjemena.length - 1];
  return Math.abs(p.x - zadnja.x) > Math.abs(p.y - zadnja.y)
    ? { x: p.x, y: zadnja.y }
    : { x: zadnja.x, y: p.y };
}

function tackaMisa(e) {
  const r = uMetre(e.offsetX, e.offsetY);
  let p = { x: uhvati(r.x), y: uhvati(r.y) };
  if (e.shiftKey && tjemena.length && !zatvoreno) p = ortogonalno(p);
  return { tacna: r, uhvacena: p };
}

function zatvoriZgradu() {
  if (zatvoreno || tjemena.length < 3) return;
  sacuvajStanje();
  zatvoreno = true;
  mod = "odvod";
  osvjezi();
}

platno.addEventListener("click", (e) => {
  const { tacna, uhvacena } = tackaMisa(e);
  const tolerancija = 12 / mjerilo(); // 12 piksela izraženo u metrima

  if (mod === "zgrada") {
    if (zatvoreno) return;
    // Klik na prvu tačku zatvara zgradu
    if (tjemena.length >= 3 && Math.hypot(tacna.x - tjemena[0].x, tacna.y - tjemena[0].y) < tolerancija) {
      zatvoriZgradu();
      return;
    }
    const zadnja = tjemena[tjemena.length - 1];
    if (zadnja && zadnja.x === uhvacena.x && zadnja.y === uhvacena.y) return; // ista tačka dvaput
    sacuvajStanje();
    tjemena.push(uhvacena);
  } else {
    if (!zatvoreno) return;
    const pr = projicirajNaObod(tacna);
    if (pr.udaljenost > tolerancija * 1.5) return; // klik predaleko od oboda

    if (mod === "odvod") {
      sacuvajStanje();
      const postojeci = odvodi.findIndex((o) => razmakPoObodu(o, pr.t) < tolerancija);
      if (postojeci >= 0) {
        odvodi.splice(postojeci, 1);
      } else {
        // uhvati ugao ako je klik blizu ugla
        const ugao = stranice().find((s) => razmakPoObodu(s.pocetak, pr.t) < tolerancija);
        odvodi.push(ugao ? ugao.pocetak : pr.t);
      }
    } else if (mod === "tacka") {
      sacuvajStanje();
      tackaT = pr.t;
    }
  }
  osvjezi();
});

platno.addEventListener("mousemove", (e) => {
  mis = tackaMisa(e).uhvacena;
  if (mod === "zgrada" && !zatvoreno) crtaj();
});
platno.addEventListener("mouseleave", () => {
  mis = null;
  crtaj();
});

document.addEventListener("keydown", (e) => {
  if (["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return; // ne smetaj unosu u polja
  if (e.key === "Enter") zatvoriZgradu();
  if (e.key === "Backspace" || (e.ctrlKey && e.key === "z")) {
    e.preventDefault();
    ponisti();
  }
});

// Alati
document.querySelectorAll(".alat").forEach((dugme) => {
  dugme.addEventListener("click", () => {
    mod = dugme.dataset.mod;
    osvjezi();
  });
});

document.getElementById("ponisti").addEventListener("click", ponisti);

document.getElementById("obrisi").addEventListener("click", () => {
  sacuvajStanje();
  tjemena = [];
  zatvoreno = false;
  odvodi = [];
  tackaT = null;
  mod = "zgrada";
  osvjezi();
});

// Odvodi u svakom uglu + dodatni da razmak ne pređe dozvoljeni za klasu
document.getElementById("auto-odvodi").addEventListener("click", () => {
  if (!zatvoreno) return;
  sacuvajStanje();
  const dozvoljeno = RAZMAK_ODVODA[parametri().klasa];
  odvodi = [];
  for (const s of stranice()) {
    const dijelova = Math.max(1, Math.ceil(s.duzina / dozvoljeno - 1e-9));
    for (let j = 0; j < dijelova; j++) odvodi.push(s.pocetak + (j * s.duzina) / dijelova);
  }
  osvjezi();
});

// Brzi unos pravougaone zgrade
document.getElementById("pr-napravi").addEventListener("click", () => {
  const a = vrijednost("pr-a");
  const b = vrijednost("pr-b");
  if (!(a > 0 && b > 0)) return;
  sacuvajStanje();
  tjemena = [{ x: 2, y: 2 }, { x: 2 + a, y: 2 }, { x: 2 + a, y: 2 + b }, { x: 2, y: 2 + b }];
  zatvoreno = true;
  odvodi = [];
  tackaT = null;
  mod = "odvod";
  osvjezi();
});

// Svaka promjena parametara -> novi proračun
document.querySelectorAll("#klasa, #materijal, #visina, #nivo-ep, #metoda, #stvarni, #mjerilo").forEach((polje) => {
  polje.addEventListener("input", osvjezi);
});
window.addEventListener("resize", crtaj);

// ===============================================================
// 7) PODACI ZA PDF IZVJEŠTAJ (poziva ih izvjestaj.js)
// ===============================================================

// Slika samo onog dijela platna gdje je zgrada (bez praznog prostora)
function slikaCrteza() {
  mis = null; // bez isprekidane linije prema mišu
  crtaj();
  const dpr = window.devicePixelRatio || 1;
  const tacke = tjemena.map(uPiksele);
  const rub = 50;
  const x0 = Math.max(0, Math.min(...tacke.map((t) => t.x)) - rub);
  const y0 = Math.max(0, Math.min(...tacke.map((t) => t.y)) - rub);
  const x1 = Math.min(platno.clientWidth, Math.max(...tacke.map((t) => t.x)) + rub);
  const y1 = Math.min(platno.clientHeight, Math.max(...tacke.map((t) => t.y)) + rub);
  if (x1 <= x0 || y1 <= y0) return null;

  const isjecak = document.createElement("canvas");
  isjecak.width = Math.round((x1 - x0) * dpr);
  isjecak.height = Math.round((y1 - y0) * dpr);
  isjecak.getContext("2d").drawImage(
    platno,
    x0 * dpr, y0 * dpr, isjecak.width, isjecak.height,
    0, 0, isjecak.width, isjecak.height
  );
  return isjecak.toDataURL("image/png");
}

// Tabela odvoda: koordinate i razmak do sljedećeg odvoda po obodu
function tabelaOdvoda(oznaka) {
  const P = obim();
  return odvodi.map((o, i) => {
    const q = tackaNaObodu(o);
    const doOstalih = odvodi
      .filter((_, j) => j !== i)
      .map((x) => (x - o + P) % P)
      .filter((d) => d > 1e-9);
    const doSljedeceg = doOstalih.length ? Math.min(...doOstalih) : P;
    return [`${oznaka}${i + 1}`, fmt(q.x, 2), fmt(q.y, 2), fmt(o, 2), fmt(doSljedeceg, 2)];
  });
}

function podaciZaIzvjestaj() {
  if (!zatvoreno || !odvodi.length || !analiza) return null;
  prikaziRezultat();

  const p = parametri();
  const opcija = (id) => {
    const s = document.getElementById(id);
    return s.options[s.selectedIndex].text;
  };
  const izabrana = tackaT !== null;
  const r = proracunajS(izabrana ? tackaT : analiza.max.t, p);
  const el = document.getElementById("rezultat-sadrzaj");
  const prov = el.querySelector(".ok, .nok");

  const parametriLista = [
    ["Klasa LPS", opcija("klasa")],
    ["Materijal", opcija("materijal")],
    ["Visina zgrade / dužina odvoda h", `${fmt(p.h, 2)} m`],
    ["Visina nivoa izjednačenja potencijala", `${fmt(p.zEP, 2)} m`],
    ["Određivanje kc", opcija("metoda")],
    ["Obim zgrade", `${fmt(obim(), 1)} m`],
    ["Broj odvoda n", String(odvodi.length)]
  ];
  const stvarni = vrijednost("stvarni");
  if (isFinite(stvarni)) parametriLista.push(["Stvarni razmak u tački", `${fmt(stvarni, 1)} cm`]);

  return {
    parametri: parametriLista,
    slika: slikaCrteza(),
    slikaOpis: "Boja oboda: zelena = manji s, crvena = veći s · ■ odvod · ◆ tačka razmatranja · ○ najveći s",
    rezultat: `s = ${fmt(r.s * 100, 1)} cm`,
    rezultatOpis: izabrana
      ? `Za izabranu tačku razmatranja. Najveći s na obodu: ${fmt(analiza.max.s * 100, 1)} cm.`
      : "Kritična tačka (najveći s na obodu krova).",
    provjera: prov ? { ok: prov.classList.contains("ok"), tekst: prov.textContent } : null,
    tabele: [{
      naslov: "Odvodi",
      zaglavlje: ["Odvod", "x [m]", "y [m]", "Položaj po obodu [m]", "Razmak do sljedećeg [m]"],
      redovi: tabelaOdvoda("O")
    }],
    upozorenja: provjeriOdvode(p).poruke,
    postupak: el.querySelector("pre").textContent
  };
}

// Početno stanje
osvjezi();
