// de/crtanje.js = njemačka verzija ../crtanje.js.
// Ista logika, samo su tekstovi za korisnika na njemačkom.
// Formule (KI, RAZMAK_ODVODA, kcTabela, kcDvaOdvoda, kcMrezaPrvi, fmt) su u ../proracun.js.

// ===============================================================
// 1) STANJE APLIKACIJE
// ===============================================================

const platno = document.getElementById("platno");
const ctx = platno.getContext("2d");

const POMAK = 30; // Rand der Zeichnung in Pixeln
const SNAP = 0.5; // Fangraster 0,5 m

let mod = "zgrada";    // "zgrada" | "odvod" | "tacka"
let tjemena = [];      // Gebäudeecken [{x, y}] in m
let zatvoreno = false;
let odvodi = [];       // Ableitungen: Position entlang des Umfangs in m
let tackaT = null;     // Betrachtungspunkt entlang des Umfangs
let mis = null;
let istorija = [];
let analiza = null;

function sacuvajStanje() {
  istorija.push(JSON.stringify({ tjemena, zatvoreno, odvodi, tackaT }));
  if (istorija.length > 100) istorija.shift();
}

function ponisti() {
  const zadnje = istorija.pop();
  if (!zadnje) return;
  ({ tjemena, zatvoreno, odvodi, tackaT } = JSON.parse(zadnje));
  if (!zatvoreno) mod = "zgrada";
  osvjezi();
}

// ===============================================================
// 2) GEOMETRIE
// ===============================================================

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

function razmakPoObodu(t1, t2) {
  const P = obim();
  const d = Math.abs(t1 - t2);
  return Math.min(d, P - d);
}

// ===============================================================
// 3) BERECHNUNG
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

function proracunajS(t, p) {
  const n = odvodi.length;
  const c = Math.min(...odvodi.map((o) => razmakPoObodu(t, o)));
  const l1 = c;
  const l2 = Math.max(0, p.h - p.zEP);

  let kc1, kc2, nacin;
  if (p.metoda === "tabela") {
    kc1 = kc2 = kcTabela(n);
    nacin = `Tabelle (n = ${n})`;
  } else if (n === 1) {
    kc1 = kc2 = 1;
    nacin = "eine Ableitung: kc = 1";
  } else if (n === 2) {
    const cOdvoda = razmakPoObodu(odvodi[0], odvodi[1]);
    kc1 = kc2 = kcDvaOdvoda(p.h, cOdvoda);
    nacin = `zwei Ableitungen: kc = (h + c)/(2h + c), c = ${fmt(cOdvoda, 2)} m`;
  } else {
    kc1 = kcMrezaPrvi(n, c, p.h);
    kc2 = 1 / n;
    nacin = `Maschennetz, n = ${n}: kc1 = 1/(2n) + 0,1 + 0,2·∛(c/h), kc2 = 1/n`;
  }

  const s = (p.ki / p.km) * (kc1 * l1 + kc2 * l2);
  return { s, c, l1, l2, kc1, kc2, n, nacin };
}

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

function provjeriOdvode(p) {
  const poruke = [];
  const predugi = [];
  if (odvodi.length < 2) poruke.push("Die Norm fordert mindestens 2 Ableitungen.");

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
      `${predugi.length}× Abstand zwischen Ableitungen größer als ${dozvoljeno} m (typisch für Klasse ${p.klasa}). ` +
      `Größter: ${fmt(Math.max(...predugi.map((x) => x.d)), 1)} m. In der Zeichnung rot markiert.`
    );
  }
  return { poruke, predugi };
}

// ===============================================================
// 4) ZEICHNEN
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
  const sirina = ctx.measureText(t).width;
  const lijevo = ctx.textAlign === "center" ? x - sirina / 2 : ctx.textAlign === "right" ? x - sirina : x;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillRect(lijevo - 3, y - 9, sirina + 6, 18);
  ctx.fillStyle = opcije.boja || "#1d2733";
  ctx.fillText(t, x, y);
}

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
  const dpr = window.devicePixelRatio || 1;
  const W = platno.clientWidth;
  const H = platno.clientHeight;
  if (platno.width !== W * dpr || platno.height !== H * dpr) {
    platno.width = W * dpr;
    platno.height = H * dpr;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // Raster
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

  // Gebäudeumriss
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

  // Linie zur Maus beim Zeichnen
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

  // Ecken
  tjemena.forEach((t, i) => {
    const q = uPiksele(t);
    ctx.fillStyle = i === 0 && !zatvoreno ? "#e8b923" : "#1f3a5f";
    ctx.beginPath();
    ctx.arc(q.x, q.y, i === 0 && !zatvoreno ? 6 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  });

  if (!zatvoreno) return;

  // Seitenlängen
  for (const s of stranice()) {
    const a = uPiksele(s.a), b = uPiksele(s.b);
    if (s.duzina * m > 40) tekst(`${fmt(s.duzina, 1)} m`, (a.x + b.x) / 2, (a.y + b.y) / 2, { boja: "#5b6878" });
  }

  if (!odvodi.length || !analiza) return;
  const p = parametri();

  // Zu große Abstände zwischen Ableitungen
  ctx.strokeStyle = "rgba(200, 55, 45, 0.25)";
  ctx.lineWidth = 16;
  ctx.lineCap = "round";
  for (const dio of provjeriOdvode(p).predugi) putanjaPoObodu(dio.od, dio.do);

  // Dachrand nach s eingefärbt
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

  // Größtes s
  const qMax = uPiksele(tackaNaObodu(max.t));
  ctx.strokeStyle = "#c8372d";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(qMax.x, qMax.y, 10, 0, Math.PI * 2);
  ctx.stroke();
  tekst(`max ${fmt(max.s * 100, 1)} cm`, qMax.x, qMax.y - 20, { boja: "#c8372d" });

  // Ableitungen
  odvodi.forEach((o, i) => {
    const q = uPiksele(tackaNaObodu(o));
    ctx.fillStyle = "#1d2733";
    ctx.strokeStyle = "white";
    ctx.lineWidth = 2;
    ctx.fillRect(q.x - 6, q.y - 6, 12, 12);
    ctx.strokeRect(q.x - 6, q.y - 6, 12, 12);
    tekst(`A${i + 1}`, q.x + 14, q.y + 14, { font: "11px Segoe UI" });
  });

  // Betrachtungspunkt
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
// 5) ERGEBNIS
// ===============================================================

function prikaziRezultat() {
  const el = document.getElementById("rezultat-sadrzaj");
  if (!zatvoreno) {
    el.innerHTML = `<p class="hint">Zuerst den Gebäudeumriss zeichnen und schließen (oder Schnelleingabe unter der Zeichnung verwenden).</p>`;
    return;
  }
  if (!odvodi.length) {
    el.innerHTML = `<p class="hint">Gebäudeumfang: ${fmt(obim(), 1)} m.<br>Jetzt Ableitungen setzen (Werkzeug 2) oder „Ableitungen automatisch“ klicken.</p>`;
    return;
  }
  if (!analiza) {
    el.innerHTML = `<p class="nok">Bitte eine gültige Gebäudehöhe h (größer als 0) eingeben.</p>`;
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
    <p class="hint">${izabrana ? "Für den gewählten Betrachtungspunkt" : "Kritischer Punkt (größtes s am Dachrand). Werkzeug 3 für einen anderen Punkt."}</p>`;

  const stvarni = vrijednost("stvarni");
  if (isFinite(stvarni)) {
    html += stvarni >= sCm
      ? `<div class="ok">✔ Erfüllt: ${fmt(stvarni, 1)} cm ≥ ${fmt(sCm, 1)} cm</div>`
      : `<div class="nok">✘ Nicht erfüllt: ${fmt(stvarni, 1)} cm &lt; ${fmt(sCm, 1)} cm</div>`;
  }

  html += `
    <table>
      <tr><td>Gebäudeumfang</td><td>${fmt(obim(), 1)} m</td></tr>
      <tr><td>Anzahl der Ableitungen n</td><td>${r.n}</td></tr>
      <tr><td>Größtes s am Dachrand</td><td>${fmt(max.s * 100, 1)} cm</td></tr>
    </table>`;

  for (const poruka of provjeriOdvode(p).poruke) html += `<div class="upozorenje">⚠ ${poruka}</div>`;

  html += `<pre>${[
    `Ermittlung kc: ${r.nacin}`,
    `ki = ${fmt(p.ki, 2)} (Klasse ${p.klasa}), km = ${fmt(p.km, 1)}`,
    `c  = ${fmt(r.c, 2)} m  (bis zur nächsten Ableitung, entlang der Fangeinrichtung)`,
    `l1 = ${fmt(r.l1, 2)} m  (Fangeinrichtung)`,
    `l2 = ${fmt(r.l2, 2)} m  (Ableitung bis zur Potentialausgleichsebene)`,
    `kc1 = ${fmt(r.kc1)}   kc2 = ${fmt(r.kc2)}`,
    `s = (${fmt(p.ki, 2)} / ${fmt(p.km, 1)}) · (${fmt(r.kc1)}·${fmt(r.l1, 2)} + ${fmt(r.kc2)}·${fmt(r.l2, 2)})`,
    `  = ${fmt(r.s)} m = ${fmt(sCm, 1)} cm`
  ].join("\n")}</pre>`;

  el.innerHTML = html;
}

const UPUTE = {
  zgrada: "Gebäudeecken anklicken. Mit Klick auf den ersten (gelben) Punkt oder mit Enter schließen. Shift gedrückt halten für rechte Winkel.",
  zgradaGotova: "Das Gebäude ist geschlossen. Für ein neues Gebäude „Alles löschen“ klicken oder die Schnelleingabe verwenden.",
  odvod: "Auf den Umriss klicken, um eine Ableitung zu setzen; Klick auf eine vorhandene Ableitung entfernt sie. Ecken rasten automatisch ein.",
  tacka: "Auf den Dachrand klicken, wo der Abstand geprüft wird (z. B. bei Klimagerät, Antenne, PV-Anlage)."
};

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
// 6) MAUS, TASTATUR, SCHALTFLÄCHEN
// ===============================================================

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
  const tolerancija = 12 / mjerilo();

  if (mod === "zgrada") {
    if (zatvoreno) return;
    if (tjemena.length >= 3 && Math.hypot(tacna.x - tjemena[0].x, tacna.y - tjemena[0].y) < tolerancija) {
      zatvoriZgradu();
      return;
    }
    const zadnja = tjemena[tjemena.length - 1];
    if (zadnja && zadnja.x === uhvacena.x && zadnja.y === uhvacena.y) return;
    sacuvajStanje();
    tjemena.push(uhvacena);
  } else {
    if (!zatvoreno) return;
    const pr = projicirajNaObod(tacna);
    if (pr.udaljenost > tolerancija * 1.5) return;

    if (mod === "odvod") {
      sacuvajStanje();
      const postojeci = odvodi.findIndex((o) => razmakPoObodu(o, pr.t) < tolerancija);
      if (postojeci >= 0) {
        odvodi.splice(postojeci, 1);
      } else {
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
  if (["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
  if (e.key === "Enter") zatvoriZgradu();
  if (e.key === "Backspace" || (e.ctrlKey && e.key === "z")) {
    e.preventDefault();
    ponisti();
  }
});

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

document.querySelectorAll("#klasa, #materijal, #visina, #nivo-ep, #metoda, #stvarni, #mjerilo").forEach((polje) => {
  polje.addEventListener("input", osvjezi);
});
window.addEventListener("resize", crtaj);

// ===============================================================
// 7) DATEN FÜR DEN PDF-BERICHT (verwendet von ../izvjestaj.js)
// ===============================================================

function slikaCrteza() {
  mis = null;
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
    ["Blitzschutzklasse (LPS)", opcija("klasa")],
    ["Material", opcija("materijal")],
    ["Gebäudehöhe / Länge der Ableitung h", `${fmt(p.h, 2)} m`],
    ["Höhe der Potentialausgleichsebene", `${fmt(p.zEP, 2)} m`],
    ["Ermittlung von kc", opcija("metoda")],
    ["Gebäudeumfang", `${fmt(obim(), 1)} m`],
    ["Anzahl der Ableitungen n", String(odvodi.length)]
  ];
  const stvarni = vrijednost("stvarni");
  if (isFinite(stvarni)) parametriLista.push(["Tatsächlicher Abstand am Punkt", `${fmt(stvarni, 1)} cm`]);

  return {
    parametri: parametriLista,
    slika: slikaCrteza(),
    slikaOpis: "Farbe des Dachrands: grün = kleineres s, rot = größeres s · ■ Ableitung · ◆ Betrachtungspunkt · ○ größtes s",
    rezultat: `s = ${fmt(r.s * 100, 1)} cm`,
    rezultatOpis: izabrana
      ? `Für den gewählten Betrachtungspunkt. Größtes s am Dachrand: ${fmt(analiza.max.s * 100, 1)} cm.`
      : "Kritischer Punkt (größtes s am Dachrand).",
    provjera: prov ? { ok: prov.classList.contains("ok"), tekst: prov.textContent } : null,
    tabele: [{
      naslov: "Ableitungen",
      zaglavlje: ["Ableitung", "x [m]", "y [m]", "Position am Umfang [m]", "Abstand zur nächsten [m]"],
      redovi: tabelaOdvoda("A")
    }],
    upozorenja: provjeriOdvode(p).poruke,
    postupak: el.querySelector("pre").textContent
  };
}

osvjezi();
