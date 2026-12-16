// proracun.js = ZAJEDNIČKE FORMULE iz norme EN 62305-3.
// Ovu datoteku koriste obje stranice (index.html i crtanje.html),
// pa se formula mijenja samo na jednom mjestu.

// ki zavisi od klase gromobranske instalacije (LPS)
const KI = { I: 0.08, II: 0.06, III: 0.04, IV: 0.04 };

// Tipičan najveći razmak između odvoda [m] prema klasi LPS
const RAZMAK_ODVODA = { I: 10, II: 10, III: 15, IV: 20 };

// Pojednostavljeni kc iz tabele: zavisi samo od broja odvoda n
function kcTabela(n) {
  if (n <= 1) return 1;
  if (n === 2) return 0.66;
  return 0.44;
}

// Prilog C, dva odvoda: kc = (h + c) / (2h + c)
function kcDvaOdvoda(h, c) {
  return (h + c) / (2 * h + c);
}

// Prilog C, mreža: prvi segment (od tačke udara na hvataljci)
// kc1 = 1/(2n) + 0,1 + 0,2 · ∛(c/h)
function kcMrezaPrvi(n, c, h) {
  const kc = 1 / (2 * n) + 0.1 + 0.2 * Math.cbrt(c / h);
  return Math.min(kc, 1); // kc nikad nije veći od 1
}

// Formatira broj na bosanski način: 0.123 -> "0,123"
function fmt(x, decimale = 3) {
  return x.toFixed(decimale).replace(".", ",");
}
