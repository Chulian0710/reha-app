// Kleine Töne für das Rubbellos, direkt im Browser erzeugt (keine Audiodateien).
// Ob Ton an ist, merkt sich nur dieser Browser.

let ac = null;

export function tonAn() {
  try {
    return localStorage.getItem('rubbelTon') !== 'aus';
  } catch {
    return true;
  }
}

export function tonSetzen(an) {
  try {
    localStorage.setItem('rubbelTon', an ? 'an' : 'aus');
  } catch {
    // dann eben nur für diesmal
  }
}

function kontext() {
  if (!tonAn()) return null;
  try {
    if (!ac) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return null;
      ac = new A();
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  } catch {
    return null;
  }
}

// Muss einmal bei einer Berührung aufgerufen werden, sonst bleibt der Browser stumm.
export const klangBereit = () => kontext();

export function ton(freq, dauer = 0.15, wann = 0, typ = 'triangle', laut = 0.08) {
  const a = kontext();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  const t = a.currentTime + wann;
  o.type = typ;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(laut, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dauer + 0.05);
}

// Ein Feld ist frei: kurzes „Pling“, mit jedem Feld etwas höher
export function plingKlang(n) {
  ton(660 * Math.pow(2, n / 12), 0.12, 0, 'triangle', 0.06);
}

// Zwei gleiche liegen offen: leises Doppel-Ding
export function spannungKlang() {
  ton(880, 0.1, 0, 'sine', 0.05);
  ton(1175, 0.16, 0.09, 'sine', 0.05);
}

// Gewonnen: Glockenspiel nach oben, beim Jackpot länger und mit Glitzer
export function gewinnKlang(jackpot = false) {
  const noten = [523, 659, 784, 1047];
  noten.forEach((f, i) => ton(f, 0.35, i * 0.11, 'triangle', 0.09));
  ton(1047, 0.9, noten.length * 0.11, 'sine', 0.07);
  if (jackpot) {
    [1319, 1568, 2093, 1568, 2093, 2637].forEach((f, i) => ton(f, 0.25, 0.6 + i * 0.09, 'triangle', 0.06));
  }
}

export function nieteKlang() {
  ton(392, 0.2, 0, 'sine', 0.05);
  ton(330, 0.35, 0.16, 'sine', 0.05);
}
