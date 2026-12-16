// izvjestaj.js = ZAJEDNIČKI KOD ZA PDF IZVJEŠTAJ (za sve stranice i oba jezika).
//
// Kako radi:
//  1. U element <section id="podaci-izvjestaja"> ubacuje formu (projekat, objekat...).
//  2. Klik na dugme pita stranicu za podatke: svaka stranica ima svoju
//     funkciju podaciZaIzvjestaj() (u app.js odnosno crtanje.js).
//  3. Od tih podataka složi izvještaj i otvori prozor za štampu,
//     gdje korisnik izabere "Sačuvaj kao PDF".
//  Izgled izvještaja na papiru je u style.css, u dijelu "@media print".

const IZVJ_TEKST = {
  bs: {
    naslov: "Izvještaj o proračunu sigurnosnog razmaka",
    podnaslov: "Trennungsabstand prema EN 62305-3 / VDE 0185-305-3",
    podaciNaslov: "Podaci za izvještaj",
    projekat: "Projekat",
    objekat: "Objekat / lokacija",
    izradio: "Izradio",
    datum: "Datum",
    napomena: "Napomena",
    dugme: "Izvezi PDF izvještaj",
    uputaPdf: "U prozoru za štampu kao printer izaberi „Sačuvaj kao PDF“ (Save as PDF) ili „Microsoft Print to PDF“.",
    ulazni: "Ulazni parametri",
    tlocrt: "Tlocrt zgrade",
    rezultat: "Rezultat",
    upozorenja: "Upozorenja",
    postupak: "Postupak proračuna",
    nemaPodataka: "Još nema rezultata za izvještaj. Prvo završi proračun.",
    nemaPdfOvdje: "PDF izvoz ne radi unutar Claude prikaza (štampa je tamo blokirana). Za PDF izvještaj otvori aplikaciju direktno na računaru (index.html).",
    odricanje: "Izvještaj je izrađen pomoćnim alatom. Konačni proračun provjeriti prema važećem izdanju norme.",
    datoteka: "izvjestaj"
  },
  de: {
    naslov: "Bericht zur Berechnung des Trennungsabstands",
    podnaslov: "Trennungsabstand nach EN 62305-3 / VDE 0185-305-3",
    podaciNaslov: "Angaben für den Bericht",
    projekat: "Projekt",
    objekat: "Objekt / Standort",
    izradio: "Bearbeiter",
    datum: "Datum",
    napomena: "Bemerkung",
    dugme: "PDF-Bericht exportieren",
    uputaPdf: "Im Druckdialog als Drucker „Als PDF speichern“ (Save as PDF) oder „Microsoft Print to PDF“ wählen.",
    ulazni: "Eingangsdaten",
    tlocrt: "Gebäudegrundriss",
    rezultat: "Ergebnis",
    upozorenja: "Hinweise",
    postupak: "Rechenweg",
    nemaPodataka: "Noch kein Ergebnis für den Bericht. Bitte zuerst die Berechnung abschließen.",
    nemaPdfOvdje: "Der PDF-Export funktioniert nicht in der Claude-Ansicht (Drucken ist dort gesperrt). Für den PDF-Bericht die Anwendung direkt auf dem Computer öffnen (index.html).",
    odricanje: "Der Bericht wurde mit einem Hilfswerkzeug erstellt. Die endgültige Berechnung ist anhand der gültigen Normausgabe zu prüfen.",
    datoteka: "Bericht"
  }
};

const IZVJ_KLJUC = "trennungsabstand-projekat"; // ključ za pamćenje podataka u pregledniku
const IZVJ_POLJA = ["projekat", "objekat", "izradio", "napomena"];

function izvjJezik() {
  return document.documentElement.lang === "de" ? "de" : "bs";
}
function T(kljuc) {
  return IZVJ_TEKST[izvjJezik()][kljuc];
}

// Zaštita: tekst koji korisnik upiše ne smije se protumačiti kao HTML
function esc(tekst) {
  return String(tekst)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ---------------------------------------------------------------
// 1) FORMA "Podaci za izvještaj"
// ---------------------------------------------------------------

function ubaciFormuIzvjestaja() {
  const mjesto = document.getElementById("podaci-izvjestaja");
  if (!mjesto) return;

  mjesto.innerHTML = `
    <h2>${T("podaciNaslov")}</h2>
    <div class="row3">
      <label>${T("projekat")} <input type="text" id="iz-projekat"></label>
      <label>${T("objekat")} <input type="text" id="iz-objekat"></label>
      <label>${T("izradio")} <input type="text" id="iz-izradio"></label>
    </div>
    <label>${T("napomena")} <textarea id="iz-napomena" rows="2"></textarea></label>
    <button type="button" id="iz-dugme">📄 ${T("dugme")}</button>
    <p class="hint" id="iz-poruka">${T("uputaPdf")}</p>`;

  // Vrati ranije upisane podatke i pamti svaku promjenu.
  // try/catch: u nekim okruženjima (npr. Claude artifact) pamćenje može biti zabranjeno.
  let sacuvano = {};
  try {
    sacuvano = JSON.parse(localStorage.getItem(IZVJ_KLJUC) || "{}");
  } catch (e) {}
  for (const polje of IZVJ_POLJA) {
    const el = document.getElementById("iz-" + polje);
    el.value = sacuvano[polje] || "";
    el.addEventListener("input", () => {
      const podaci = {};
      for (const p of IZVJ_POLJA) podaci[p] = document.getElementById("iz-" + p).value;
      try {
        localStorage.setItem(IZVJ_KLJUC, JSON.stringify(podaci));
      } catch (e) {}
    });
  }

  // Ako je stranica prikazana unutar drugog prozora (npr. Claude artifact),
  // štampa je blokirana: umjesto dugmeta prikaži objašnjenje.
  const uOkviru = window.self !== window.top;
  const dugme = document.getElementById("iz-dugme");
  if (uOkviru) {
    dugme.disabled = true;
    dugme.style.opacity = "0.5";
    document.getElementById("iz-poruka").textContent = T("nemaPdfOvdje");
  } else {
    dugme.addEventListener("click", izveziIzvjestaj);
  }
}

// ---------------------------------------------------------------
// 2) SLAGANJE IZVJEŠTAJA
// ---------------------------------------------------------------

function tabelaHtml(zaglavlje, redovi) {
  const glava = zaglavlje ? `<thead><tr>${zaglavlje.map((z) => `<th>${esc(z)}</th>`).join("")}</tr></thead>` : "";
  const tijelo = redovi.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("");
  // tabela bez zaglavlja = parovi "naziv – vrijednost" (klasa iz-kv)
  return `<table${zaglavlje ? "" : ' class="iz-kv"'}>${glava}<tbody>${tijelo}</tbody></table>`;
}

// podaci = {
//   parametri:  [[naziv, vrijednost], ...]
//   slika:      slika tlocrta (data URL) ili null
//   slikaOpis:  tekst ispod slike
//   rezultat:   npr. "s = 17,6 cm"
//   rezultatOpis: dodatni tekst ispod rezultata
//   provjera:   { ok: true/false, tekst } ili null
//   tabele:     [{ naslov, zaglavlje: [...], redovi: [[...], ...] }]
//   upozorenja: ["...", ...]
//   postupak:   tekst postupka proračuna
// }
function slozIzvjestaj(podaci) {
  const v = (id) => document.getElementById("iz-" + id).value.trim();
  const datum = new Date().toLocaleDateString(izvjJezik() === "de" ? "de-DE" : "bs-BA");
  let broj = 0;
  const naslov = (t) => `<h2>${++broj}. ${esc(t)}</h2>`;

  let html = `
    <div class="iz-zaglavlje">
      <div>
        <h1>${T("naslov")}</h1>
        <div class="iz-podnaslov">${T("podnaslov")}</div>
      </div>
      <div class="iz-datum">${datum}</div>
    </div>
    ${tabelaHtml(null, [
      [T("projekat"), v("projekat") || "–"],
      [T("objekat"), v("objekat") || "–"],
      [T("izradio"), v("izradio") || "–"],
      [T("datum"), datum]
    ])}`;

  html += `<div class="iz-blok">${naslov(T("ulazni"))}${tabelaHtml(null, podaci.parametri)}</div>`;

  if (podaci.slika) {
    html += `<div class="iz-blok">${naslov(T("tlocrt"))}
      <img src="${podaci.slika}" alt="">
      <p class="iz-mali">${esc(podaci.slikaOpis || "")}</p></div>`;
  }

  html += `<div class="iz-blok">${naslov(T("rezultat"))}
    <div class="iz-rezultat">${esc(podaci.rezultat)}</div>
    ${podaci.rezultatOpis ? `<p class="iz-mali">${esc(podaci.rezultatOpis)}</p>` : ""}
    ${podaci.provjera ? `<div class="${podaci.provjera.ok ? "ok" : "nok"}">${esc(podaci.provjera.tekst)}</div>` : ""}
  </div>`;

  for (const t of podaci.tabele || []) {
    html += `<div class="iz-blok">${naslov(t.naslov)}${tabelaHtml(t.zaglavlje, t.redovi)}</div>`;
  }

  if (podaci.upozorenja && podaci.upozorenja.length) {
    html += `<div class="iz-blok">${naslov(T("upozorenja"))}
      <ul>${podaci.upozorenja.map((u) => `<li>${esc(u)}</li>`).join("")}</ul></div>`;
  }

  html += `<div class="iz-blok">${naslov(T("postupak"))}<pre>${esc(podaci.postupak)}</pre></div>`;

  if (v("napomena")) {
    html += `<div class="iz-blok">${naslov(T("napomena"))}<p>${esc(v("napomena")).replace(/\n/g, "<br>")}</p></div>`;
  }

  html += `<p class="iz-odricanje">${T("odricanje")}</p>`;
  return html;
}

// ---------------------------------------------------------------
// 3) IZVOZ: složi izvještaj i otvori prozor za štampu / PDF
// ---------------------------------------------------------------

function izveziIzvjestaj() {
  const podaci = podaciZaIzvjestaj(); // funkcija iz app.js ili crtanje.js
  const poruka = document.getElementById("iz-poruka");
  if (!podaci) {
    poruka.textContent = T("nemaPodataka");
    poruka.className = "nok";
    return;
  }
  poruka.textContent = T("uputaPdf");
  poruka.className = "hint";

  let el = document.getElementById("izvjestaj");
  if (!el) {
    el = document.createElement("div");
    el.id = "izvjestaj";
    document.body.appendChild(el);
  }
  el.innerHTML = slozIzvjestaj(podaci);

  // Ime PDF datoteke = naslov dokumenta, npr. "Trennungsabstand_Projekat_2026-12-06"
  const stariNaslov = document.title;
  const projekat = document.getElementById("iz-projekat").value.trim().replace(/[^\p{L}\p{N}_-]+/gu, "_");
  const danas = new Date().toISOString().slice(0, 10);
  document.title = `Trennungsabstand_${projekat || T("datoteka")}_${danas}`;

  const stampaj = () => {
    window.print();
    document.title = stariNaslov;
  };
  const slika = el.querySelector("img");
  if (slika && !slika.complete) slika.onload = stampaj; // sačekaj da se slika učita
  else stampaj();
}

ubaciFormuIzvjestaja();
