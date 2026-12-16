// app.js = LOGIKA aplikacije (proračun i reakcija na unos).
// Sve iza "//" je komentar: računar ga preskače, služi samo ljudima.

// ---------------------------------------------------------------
// 1) KOEFICIJENTI IZ NORME su u datoteci proracun.js
//    (KI, kcTabela, kcDvaOdvoda, kcMrezaPrvi, fmt)
// ---------------------------------------------------------------

// ---------------------------------------------------------------
// 2) POMOĆNE FUNKCIJE
// ---------------------------------------------------------------

// Čita broj iz polja po njegovom id-u (prihvata i zarez: "2,5")
function broj(id) {
  const tekst = document.getElementById(id).value.replace(",", ".");
  return parseFloat(tekst);
}

function izabranaMetoda() {
  return document.querySelector('input[name="metoda"]:checked').value;
}

// ---------------------------------------------------------------
// 3) SEGMENTI ZA METODU "MREŽA"
// ---------------------------------------------------------------

// Početni segmenti: dužina i kc (null = računa se automatski)
let segmenti = [
  { l: 4, kc: null }, // segment 1: hvataljka, kc1 automatski
  { l: 10, kc: 0.25 } // segment 2: odvod
];

function nacrtajSegmente(kc1) {
  const tbody = document.getElementById("segmenti");
  tbody.innerHTML = "";

  segmenti.forEach((seg, i) => {
    const kc = i === 0 ? kc1 : seg.kc;
    const red = document.createElement("tr");
    red.innerHTML = `
      <td>${i + 1}</td>
      <td><input type="number" min="0" step="0.1" value="${seg.l}" data-i="${i}" data-polje="l"></td>
      <td>${i === 0
        ? `<strong>${fmt(kc)}</strong> <span class="hint">(auto)</span>`
        : `<input type="number" min="0" max="1" step="0.01" value="${seg.kc}" data-i="${i}" data-polje="kc">`}
      </td>
      <td>${fmt(kc * seg.l)}</td>
      <td>${i === 0 ? "" : `<button type="button" class="ukloni" data-i="${i}">✕</button>`}</td>
    `;
    tbody.appendChild(red);
  });
}

// ---------------------------------------------------------------
// 4) GLAVNI PRORAČUN: poziva se svaki put kad se nešto promijeni
// ---------------------------------------------------------------

// crtajTabelu = false znači: ne crtaj tabelu segmenata ponovo
// (koristi se dok korisnik kuca u tabeli, da ne izgubi kursor)
function izracunaj(crtajTabelu = true) {
  const klasa = document.getElementById("klasa").value;
  const ki = KI[klasa];
  const km = broj("materijal");
  const metoda = izabranaMetoda();

  let s; // sigurnosni razmak u metrima
  let postupak = `ki = ${fmt(ki, 2)} (klasa ${klasa})\nkm = ${fmt(km, 1)}\n`;

  if (metoda === "tabela") {
    const n = Math.round(broj("n-tabela"));
    const l = broj("l-tabela");
    const kc = kcTabela(n);
    s = ki * (kc / km) * l;
    postupak += `kc = ${fmt(kc, 2)} (n = ${n}, tabela)\n`;
    postupak += `s = ${fmt(ki, 2)} · (${fmt(kc, 2)} / ${fmt(km, 1)}) · ${fmt(l, 2)} m`;

  } else if (metoda === "dva") {
    const h = broj("h-dva");
    const c = broj("c-dva");
    const l = broj("l-dva");
    const kc = kcDvaOdvoda(h, c);
    s = ki * (kc / km) * l;
    postupak += `kc = (h + c) / (2h + c) = (${fmt(h, 2)} + ${fmt(c, 2)}) / (2·${fmt(h, 2)} + ${fmt(c, 2)}) = ${fmt(kc)}\n`;
    postupak += `s = ${fmt(ki, 2)} · (${fmt(kc)} / ${fmt(km, 1)}) · ${fmt(l, 2)} m`;

  } else {
    const n = Math.round(broj("n-mreza"));
    const c = broj("c-mreza");
    const h = broj("h-mreza");
    const kc1 = kcMrezaPrvi(n, c, h);
    if (crtajTabelu) nacrtajSegmente(kc1);

    // Zbir kc_i · l_i preko svih segmenata
    let zbir = 0;
    const clanovi = [];
    segmenti.forEach((seg, i) => {
      const kc = i === 0 ? kc1 : seg.kc;
      zbir += kc * seg.l;
      clanovi.push(`${fmt(kc)}·${fmt(seg.l, 2)}`);
    });

    s = (ki / km) * zbir;
    postupak += `kc1 = 1/(2·${n}) + 0,1 + 0,2·∛(${fmt(c, 2)}/${fmt(h, 2)}) = ${fmt(kc1)}\n`;
    postupak += `Σ kci·li = ${clanovi.join(" + ")} = ${fmt(zbir)} m\n`;
    postupak += `s = (${fmt(ki, 2)} / ${fmt(km, 1)}) · ${fmt(zbir)} m`;
  }

  // Prikaz rezultata
  if (!isFinite(s)) {
    document.getElementById("rez-s").textContent = "Provjeri unesene vrijednosti";
    document.getElementById("rez-provjera").innerHTML = "";
    document.getElementById("rez-postupak").textContent = "";
    return;
  }

  const sCm = s * 100;
  postupak += ` = ${fmt(s)} m = ${fmt(sCm, 1)} cm`;
  document.getElementById("rez-s").textContent = `s = ${fmt(sCm, 1)} cm`;
  document.getElementById("rez-postupak").textContent = postupak;

  // Provjera stvarnog razmaka (ako je unesen)
  const stvarni = broj("stvarni");
  const provjera = document.getElementById("rez-provjera");
  if (isFinite(stvarni)) {
    provjera.className = stvarni >= sCm ? "ok" : "nok";
    provjera.textContent = stvarni >= sCm
      ? `✔ Zadovoljava: ${fmt(stvarni, 1)} cm ≥ ${fmt(sCm, 1)} cm`
      : `✘ Ne zadovoljava: ${fmt(stvarni, 1)} cm < ${fmt(sCm, 1)} cm`;
  } else {
    provjera.textContent = "";
  }
}

// ---------------------------------------------------------------
// 5) REAKCIJE NA KORISNIKA
// ---------------------------------------------------------------

// Prebacivanje između metoda (prikaži samo odgovarajući panel)
document.querySelectorAll('input[name="metoda"]').forEach((radio) => {
  radio.addEventListener("change", () => {
    ["tabela", "dva", "mreza"].forEach((m) => {
      document.getElementById("panel-" + m).classList.toggle("hidden", m !== izabranaMetoda());
    });
    izracunaj();
  });
});

// Svaka promjena u bilo kojem polju -> ponovni proračun
document.querySelector("main").addEventListener("input", (e) => {
  const polje = e.target.dataset.polje;
  if (polje) {
    // promjena u tabeli segmenata
    const i = Number(e.target.dataset.i);
    segmenti[i][polje] = parseFloat(e.target.value.replace(",", "."));
    // ne crtamo tabelu ponovo dok korisnik kuca (da ne izgubi kursor)
    izracunaj(false);
    return;
  }
  izracunaj();
});
document.querySelector("main").addEventListener("change", () => izracunaj());

// Dodavanje i uklanjanje segmenata
document.getElementById("dodaj").addEventListener("click", () => {
  const n = Math.round(broj("n-mreza")) || 1;
  segmenti.push({ l: 3, kc: Number((1 / n).toFixed(3)) }); // prijedlog: 1/n
  izracunaj();
});
document.getElementById("segmenti").addEventListener("click", (e) => {
  if (e.target.classList.contains("ukloni")) {
    segmenti.splice(Number(e.target.dataset.i), 1);
    izracunaj();
  }
});

// ---------------------------------------------------------------
// 6) PODACI ZA PDF IZVJEŠTAJ (poziva ih izvjestaj.js)
// ---------------------------------------------------------------

function podaciZaIzvjestaj() {
  izracunaj();
  const sTekst = document.getElementById("rez-s").textContent;
  if (!sTekst.startsWith("s =")) return null; // nema ispravnog rezultata

  const opcija = (id) => {
    const s = document.getElementById(id);
    return s.options[s.selectedIndex].text;
  };
  const metoda = izabranaMetoda();
  const nazivMetode = document.querySelector('input[name="metoda"]:checked').parentElement.textContent.trim();

  const parametri = [
    ["Klasa LPS", opcija("klasa")],
    ["Materijal", opcija("materijal")],
    ["Određivanje kc", nazivMetode]
  ];
  const tabele = [];

  if (metoda === "tabela") {
    parametri.push(["Broj odvoda n", String(Math.round(broj("n-tabela")))]);
    parametri.push(["Dužina l", `${fmt(broj("l-tabela"), 2)} m`]);
  } else if (metoda === "dva") {
    parametri.push(["Visina / dužina odvoda h", `${fmt(broj("h-dva"), 2)} m`]);
    parametri.push(["Razmak između odvoda c", `${fmt(broj("c-dva"), 2)} m`]);
    parametri.push(["Dužina l", `${fmt(broj("l-dva"), 2)} m`]);
  } else {
    const n = Math.round(broj("n-mreza"));
    const kc1 = kcMrezaPrvi(n, broj("c-mreza"), broj("h-mreza"));
    parametri.push(["Ukupan broj odvoda n", String(n)]);
    parametri.push(["Razmak do najbližeg odvoda c", `${fmt(broj("c-mreza"), 2)} m`]);
    parametri.push(["Dužina odvoda h", `${fmt(broj("h-mreza"), 2)} m`]);
    tabele.push({
      naslov: "Segmenti putanje",
      zaglavlje: ["#", "Dužina li [m]", "kci", "kci · li [m]"],
      redovi: segmenti.map((seg, i) => {
        const kc = i === 0 ? kc1 : seg.kc;
        return [String(i + 1), fmt(seg.l, 2), fmt(kc), fmt(kc * seg.l)];
      })
    });
  }

  const stvarni = broj("stvarni");
  if (isFinite(stvarni)) parametri.push(["Stvarni razmak", `${fmt(stvarni, 1)} cm`]);

  const prov = document.getElementById("rez-provjera");
  return {
    parametri,
    tabele,
    slika: null,
    rezultat: sTekst,
    provjera: prov.textContent ? { ok: prov.className === "ok", tekst: prov.textContent } : null,
    upozorenja: [],
    postupak: document.getElementById("rez-postupak").textContent
  };
}

// Prvi proračun odmah po otvaranju stranice
izracunaj();
