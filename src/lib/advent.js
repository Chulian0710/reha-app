import { db, heute, getEinstellung, setEinstellung } from './db.js';

// Adventskalender: vom 1. bis 24. Dezember jeden Tag ein Türchen mit einem Rubbellos.
// Verpasste Türchen lassen sich bis Silvester nachholen, künftige sind zu.
//
// Ablauf je Türchen:
// 1. Türchen öffnen → der Gewinn wird sofort gezogen und gemerkt (Einstellung 'adventLose', { datum: { gels, felder } }).
//    So bringt Schließen und neu Öffnen kein neues Glück.
//    Das Los hat 9 Felder mit Gel-Werten. Drei gleiche = Gewinn (siehe karteBauen).
// 2. Freirubbeln → Gutschrift im gelLog mit ref 'advent:<datum>' (auch bei 0 Gels, dann gilt es als aufgedeckt).

// Gewinnchancen in Prozent. Durchschnitt etwa 5 Gels pro Türchen (Heiligabend mit eingerechnet gut 6),
// also rund 150 Gels im ganzen Advent.
export const GEWINNE = [
  { gels: 0, chance: 22 },
  { gels: 2, chance: 33 },
  { gels: 5, chance: 28 },
  { gels: 10, chance: 11 },
  { gels: 20, chance: 4.5 },
  { gels: 50, chance: 1 },
  { gels: 100, chance: 0.5 }
];

// Heiligabend gibt es nie weniger als das hier
export const MINDESTENS_AM_24 = 20;

// Reihenfolge der Türchen im Raster, wie bei einem echten Kalender durcheinander.
export const ANORDNUNG = [7, 15, 1, 22, 11, 4, 18, 9, 13, 2, 20, 6, 24, 16, 3, 10, 21, 14, 5, 19, 12, 23, 8, 17];

export function adventsZeit(ds = heute()) {
  return ds.slice(5, 7) === '12';
}

const datumFuer = (jahr, nr) => `${jahr}-12-${String(nr).padStart(2, '0')}`;

function ziehen(nr) {
  const pool = nr === 24 ? GEWINNE.filter((g) => g.gels >= MINDESTENS_AM_24) : GEWINNE;
  const summe = pool.reduce((s, g) => s + g.chance, 0);
  let x = Math.random() * summe;
  for (const g of pool) {
    x -= g.chance;
    if (x < 0) return g.gels;
  }
  return pool[pool.length - 1].gels;
}

// status: 'zu' (noch nicht dran) | 'bereit' (darf geöffnet werden) | 'gezogen' (geöffnet, noch nicht gerubbelt) | 'offen' (gerubbelt)
export async function adventStand(h = heute()) {
  const jahr = h.slice(0, 4);
  const lose = (await getEinstellung('adventLose')) || {};
  const log = await db.gelLog.where('ref').startsWith(`advent:${jahr}-12-`).toArray();
  const gerubbelt = new Map(log.map((g) => [g.ref.slice(7), g.gels]));
  const tage = [];
  for (let nr = 1; nr <= 24; nr++) {
    const datum = datumFuer(jahr, nr);
    let status = 'bereit';
    if (gerubbelt.has(datum)) status = 'offen';
    else if (datum > h) status = 'zu';
    else if (lose[datum] !== undefined) status = 'gezogen';
    tage.push({ nr, datum, status, gels: gerubbelt.get(datum) ?? null, heute: datum === h });
  }
  const offen = tage.filter((t) => t.status === 'offen');
  return {
    aktiv: adventsZeit(h),
    tage,
    heute: tage.find((t) => t.heute) ?? null,
    warten: tage.filter((t) => t.status === 'bereit' || t.status === 'gezogen').length,
    geoeffnet: offen.length,
    gewonnen: offen.reduce((s, t) => s + t.gels, 0)
  };
}

// Die Werte auf den 9 Feldern eines Loses (Gels). Gewonnen hat, wer drei gleiche aufrubbelt.
export const WERTE = [2, 5, 10, 20, 50, 100];

function mischen(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Baut die 9 Felder passend zum gezogenen Gewinn: genau einmal drei gleiche (oder gar nicht),
// alle anderen Werte höchstens zweimal. Damit es spannend wird, liegt fast immer ein „Beinahe“ drin:
// zwei Felder mit einem höheren Wert als dem Gewinn.
export function karteBauen(gels) {
  const felder = gels ? [gels, gels, gels] : [];
  const anzahl = new Map(felder.length ? [[gels, 3]] : []);
  const dazu = (w) => {
    felder.push(w);
    anzahl.set(w, (anzahl.get(w) || 0) + 1);
  };
  const hoeher = WERTE.filter((w) => w > gels);
  if (hoeher.length) {
    const beinahe = hoeher[Math.floor(Math.random() * hoeher.length)];
    dazu(beinahe);
    dazu(beinahe);
  }
  while (felder.length < 9) {
    const frei = WERTE.filter((w) => w !== gels && (anzahl.get(w) || 0) < 2);
    dazu(frei[Math.floor(Math.random() * frei.length)]);
  }
  return { gels, felder: mischen(felder) };
}

// Öffnet ein Türchen und gibt das (ggf. schon früher gezogene) Los zurück: { gels, felder }.
export async function tuerOeffnen(datum) {
  if (datum > heute()) throw new Error('Dieses Türchen ist noch zu.');
  const lose = (await getEinstellung('adventLose')) || {};
  let los = lose[datum];
  if (typeof los === 'number') los = karteBauen(los); // Lose aus dem ersten Entwurf
  if (!los) los = karteBauen(ziehen(Number(datum.slice(8))));
  if (lose[datum] !== los) {
    lose[datum] = los;
    await setEinstellung('adventLose', lose);
  }
  return los;
}

// Nach dem Freirubbeln gutschreiben (nur einmal).
export async function losAufgedeckt(datum) {
  const ref = `advent:${datum}`;
  if (await db.gelLog.where('ref').equals(ref).count()) return;
  const { gels } = await tuerOeffnen(datum);
  await db.gelLog.add({ datum: heute(), gels: gels || 0, grund: `Adventskalender · Türchen ${Number(datum.slice(8))}`, art: 'advent', ref });
}
