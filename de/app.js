// de/app.js = njemačka verzija logike osnovnog kalkulatora.
// Ista logika kao ../app.js, samo su tekstovi za korisnika na njemačkom.
// Formule (KI, kcTabela, kcDvaOdvoda, kcMrezaPrvi, fmt) su u ../proracun.js.

// ---------------------------------------------------------------
// POMOĆNE FUNKCIJE
// ---------------------------------------------------------------

function broj(id) {
  const tekst = document.getElementById(id).value.replace(",", ".");
  return parseFloat(tekst);
}

function izabranaMetoda() {
  return document.querySelector('input[name="metoda"]:checked').value;
}

// ---------------------------------------------------------------
// SEGMENTI (Maschennetz)
// ---------------------------------------------------------------

let segmenti = [
  { l: 4, kc: null }, // Segment 1: Fangeinrichtung, kc1 automatisch
  { l: 10, kc: 0.25 } // Segment 2: Ableitung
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
// HAUPTBERECHNUNG
// ---------------------------------------------------------------

function izracunaj(crtajTabelu = true) {
  const klasa = document.getElementById("klasa").value;
  const ki = KI[klasa];
  const km = broj("materijal");
  const metoda = izabranaMetoda();

  let s;
  let postupak = `ki = ${fmt(ki, 2)} (Klasse ${klasa})\nkm = ${fmt(km, 1)}\n`;

  if (metoda === "tabela") {
    const n = Math.round(broj("n-tabela"));
    const l = broj("l-tabela");
    const kc = kcTabela(n);
    s = ki * (kc / km) * l;
    postupak += `kc = ${fmt(kc, 2)} (n = ${n}, Tabelle)\n`;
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

  if (!isFinite(s)) {
    document.getElementById("rez-s").textContent = "Eingaben prüfen";
    document.getElementById("rez-provjera").innerHTML = "";
    document.getElementById("rez-postupak").textContent = "";
    return;
  }

  const sCm = s * 100;
  postupak += ` = ${fmt(s)} m = ${fmt(sCm, 1)} cm`;
  document.getElementById("rez-s").textContent = `s = ${fmt(sCm, 1)} cm`;
  document.getElementById("rez-postupak").textContent = postupak;

  const stvarni = broj("stvarni");
  const provjera = document.getElementById("rez-provjera");
  if (isFinite(stvarni)) {
    provjera.className = stvarni >= sCm ? "ok" : "nok";
    provjera.textContent = stvarni >= sCm
      ? `✔ Erfüllt: ${fmt(stvarni, 1)} cm ≥ ${fmt(sCm, 1)} cm`
      : `✘ Nicht erfüllt: ${fmt(stvarni, 1)} cm < ${fmt(sCm, 1)} cm`;
  } else {
    provjera.textContent = "";
  }
}

// ---------------------------------------------------------------
// REAKTIONEN AUF DEN BENUTZER
// ---------------------------------------------------------------

document.querySelectorAll('input[name="metoda"]').forEach((radio) => {
  radio.addEventListener("change", () => {
    ["tabela", "dva", "mreza"].forEach((m) => {
      document.getElementById("panel-" + m).classList.toggle("hidden", m !== izabranaMetoda());
    });
    izracunaj();
  });
});

document.querySelector("main").addEventListener("input", (e) => {
  const polje = e.target.dataset.polje;
  if (polje) {
    const i = Number(e.target.dataset.i);
    segmenti[i][polje] = parseFloat(e.target.value.replace(",", "."));
    izracunaj(false);
    return;
  }
  izracunaj();
});
document.querySelector("main").addEventListener("change", () => izracunaj());

document.getElementById("dodaj").addEventListener("click", () => {
  const n = Math.round(broj("n-mreza")) || 1;
  segmenti.push({ l: 3, kc: Number((1 / n).toFixed(3)) });
  izracunaj();
});
document.getElementById("segmenti").addEventListener("click", (e) => {
  if (e.target.classList.contains("ukloni")) {
    segmenti.splice(Number(e.target.dataset.i), 1);
    izracunaj();
  }
});

// ---------------------------------------------------------------
// DATEN FÜR DEN PDF-BERICHT (verwendet von ../izvjestaj.js)
// ---------------------------------------------------------------

function podaciZaIzvjestaj() {
  izracunaj();
  const sTekst = document.getElementById("rez-s").textContent;
  if (!sTekst.startsWith("s =")) return null;

  const opcija = (id) => {
    const s = document.getElementById(id);
    return s.options[s.selectedIndex].text;
  };
  const metoda = izabranaMetoda();
  const nazivMetode = document.querySelector('input[name="metoda"]:checked').parentElement.textContent.trim();

  const parametri = [
    ["Blitzschutzklasse (LPS)", opcija("klasa")],
    ["Material", opcija("materijal")],
    ["Ermittlung von kc", nazivMetode]
  ];
  const tabele = [];

  if (metoda === "tabela") {
    parametri.push(["Anzahl der Ableitungen n", String(Math.round(broj("n-tabela")))]);
    parametri.push(["Länge l", `${fmt(broj("l-tabela"), 2)} m`]);
  } else if (metoda === "dva") {
    parametri.push(["Höhe / Länge der Ableitung h", `${fmt(broj("h-dva"), 2)} m`]);
    parametri.push(["Abstand zwischen den Ableitungen c", `${fmt(broj("c-dva"), 2)} m`]);
    parametri.push(["Länge l", `${fmt(broj("l-dva"), 2)} m`]);
  } else {
    const n = Math.round(broj("n-mreza"));
    const kc1 = kcMrezaPrvi(n, broj("c-mreza"), broj("h-mreza"));
    parametri.push(["Gesamtzahl der Ableitungen n", String(n)]);
    parametri.push(["Abstand zur nächsten Ableitung c", `${fmt(broj("c-mreza"), 2)} m`]);
    parametri.push(["Länge der Ableitung h", `${fmt(broj("h-mreza"), 2)} m`]);
    tabele.push({
      naslov: "Segmente des Strompfads",
      zaglavlje: ["#", "Länge li [m]", "kci", "kci · li [m]"],
      redovi: segmenti.map((seg, i) => {
        const kc = i === 0 ? kc1 : seg.kc;
        return [String(i + 1), fmt(seg.l, 2), fmt(kc), fmt(kc * seg.l)];
      })
    });
  }

  const stvarni = broj("stvarni");
  if (isFinite(stvarni)) parametri.push(["Tatsächlicher Abstand", `${fmt(stvarni, 1)} cm`]);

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

izracunaj();
