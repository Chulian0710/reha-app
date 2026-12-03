<script>
  // Rubbellos „Winterglück“: 9 Felder, unter jedem ein Gel-Wert. Drei gleiche = so viele Gels gewonnen.
  // Eine Leinwand liegt über allen Feldern, man kann quer darüber rubbeln. Ist ein Feld zur Hälfte frei,
  // springt es ganz auf. Sobald die drei Gewinnfelder offen sind, wird gefeiert und der Rest deckt sich auf.
  import { onMount } from 'svelte';
  import Gel from './Gel.svelte';
  import { klangBereit, plingKlang, spannungKlang, gewinnKlang, nieteKlang, tonAn, tonSetzen } from './klang.js';

  export let karte; // { gels, felder: [9 Werte] }
  export let nr;
  export let schonOffen = false;
  export let onfertig = () => {};

  const N = karte.felder.length;
  const gold = nr === 24;
  const jackpot = karte.gels >= 100;

  let offen = Array(N).fill(schonOffen);
  let neu = Array(N).fill(false); // gerade aufgesprungen (für die Animation)
  let ergebnis = schonOffen ? (karte.gels ? 'gewonnen' : 'verloren') : null;
  let ton = tonAn();

  let raster;
  let canvas;
  let ctx;
  let zellen = [];
  let rects = [];
  let letzter = null;
  let zuege = 0;
  let angefangen = false;
  const PINSEL = 17;

  $: treffer = karte.felder.map((v, i) => ergebnis === 'gewonnen' && v === karte.gels && offen[i]);
  // Werte, von denen schon genau zwei offen liegen (solange noch nichts entschieden ist)
  $: zweier = ergebnis ? new Set() : paare(offen);
  $: anzahlOffen = offen.filter(Boolean).length;
  $: beinahe = ergebnis === 'verloren' ? Math.max(0, ...[...paare(offen, true)]) : 0;

  function paare(o, alle = false) {
    const z = new Map();
    karte.felder.forEach((v, i) => o[i] && z.set(v, (z.get(v) || 0) + 1));
    return new Set([...z].filter(([, n]) => (alle ? n >= 2 : n === 2)).map(([v]) => v));
  }

  // --- Rubbelschicht ---
  onMount(() => {
    if (schonOffen) return;
    const dpr = window.devicePixelRatio || 1;
    const b = raster.getBoundingClientRect();
    canvas.width = Math.round(b.width * dpr);
    canvas.height = Math.round(b.height * dpr);
    ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.scale(dpr, dpr);
    rects = zellen.map((z) => {
      const r = z.getBoundingClientRect();
      return { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height };
    });
    rects.forEach(schichtMalen);
  });

  function schichtMalen(r, i) {
    const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
    if (gold) {
      g.addColorStop(0, '#c99a2e');
      g.addColorStop(0.5, '#fbe39a');
      g.addColorStop(1, '#b07d1c');
    } else {
      g.addColorStop(0, '#a9b4b8');
      g.addColorStop(0.45, '#e9eef0');
      g.addColorStop(0.55, '#dfe6e8');
      g.addColorStop(1, '#8e9a9f');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, 12);
    ctx.fill();
    // feine Körnung
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    for (let k = 0; k < 40; k++) {
      const x = r.x + ((k * 37 + i * 13) % r.w);
      const y = r.y + ((k * 23 + i * 29) % r.h);
      ctx.fillRect(x, y, 1.5, 1.5);
    }
    // Schneeflocke in der Mitte
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    ctx.strokeStyle = gold ? 'rgba(120, 80, 10, 0.45)' : 'rgba(70, 90, 100, 0.4)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const s = Math.min(r.w, r.h) * 0.22;
    for (let a = 0; a < 6; a++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -s);
      ctx.moveTo(0, -s * 0.6);
      ctx.lineTo(-s * 0.25, -s * 0.85);
      ctx.moveTo(0, -s * 0.6);
      ctx.lineTo(s * 0.25, -s * 0.85);
      ctx.stroke();
    }
    ctx.restore();
  }

  function punkt(ev) {
    const b = canvas.getBoundingClientRect();
    return { x: ev.clientX - b.left, y: ev.clientY - b.top };
  }

  function rubbeln(von, bis) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth = PINSEL * 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(von.x, von.y);
    ctx.lineTo(bis.x, bis.y);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }

  function runter(ev) {
    if (alleOffen()) return;
    klangBereit();
    canvas.setPointerCapture(ev.pointerId);
    angefangen = true;
    letzter = punkt(ev);
    rubbeln(letzter, letzter);
    funke(letzter);
  }

  function zug(ev) {
    if (!letzter) return;
    const p = punkt(ev);
    rubbeln(letzter, p);
    letzter = p;
    zuege++;
    if (zuege % 3 === 0) funke(p);
    if (zuege % 4 === 0) pruefen();
  }

  function hoch() {
    letzter = null;
    pruefen();
  }

  const alleOffen = () => offen.every(Boolean);

  // Welcher Anteil eines Feldes ist frei?
  function pruefen() {
    if (!ctx) return;
    const sx = canvas.width / canvas.getBoundingClientRect().width;
    rects.forEach((r, i) => {
      if (offen[i]) return;
      const x = Math.round(r.x * sx);
      const y = Math.round(r.y * sx);
      const w = Math.round(r.w * sx);
      const h = Math.round(r.h * sx);
      const d = ctx.getImageData(x, y, w, h).data;
      let frei = 0;
      let alle = 0;
      const schritt = Math.max(2, Math.round(5 * sx));
      for (let yy = 0; yy < h; yy += schritt) {
        for (let xx = 0; xx < w; xx += schritt) {
          alle++;
          if (d[(yy * w + xx) * 4 + 3] < 40) frei++;
        }
      }
      if (frei / alle > 0.45) aufdecken(i);
    });
  }

  function aufdecken(i, leise = false) {
    if (offen[i]) return;
    offen[i] = true;
    neu[i] = true;
    offen = offen;
    neu = neu;
    const r = rects[i];
    if (ctx && r) ctx.clearRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
    setTimeout(() => {
      neu[i] = false;
      neu = neu;
    }, 600);
    if (!leise) {
      plingKlang(offen.filter(Boolean).length);
      try {
        navigator.vibrate?.(8);
      } catch {
        // egal
      }
      const gleiche = karte.felder.filter((v, k) => v === karte.felder[i] && offen[k]).length;
      if (!ergebnis && gleiche === 2) spannungKlang();
    }
    auswerten();
  }

  function auswerten() {
    if (ergebnis) return;
    const gewinnFelder = karte.felder.map((v, i) => (v === karte.gels ? i : -1)).filter((i) => i >= 0);
    if (karte.gels && gewinnFelder.every((i) => offen[i])) gewinnen();
    else if (alleOffen()) verlieren();
  }

  function gewinnen() {
    ergebnis = 'gewonnen';
    onfertig();
    setTimeout(() => {
      gewinnKlang(jackpot);
      try {
        navigator.vibrate?.(jackpot ? [60, 40, 60, 40, 120] : [30, 50, 60]);
      } catch {
        // egal
      }
      regenStarten();
    }, 250);
    setTimeout(() => restAufdecken(true), 900);
  }

  function verlieren() {
    ergebnis = 'verloren';
    onfertig();
    setTimeout(nieteKlang, 200);
  }

  function restAufdecken(leise = false) {
    offen
      .map((o, i) => (o ? -1 : i))
      .filter((i) => i >= 0)
      .forEach((i, n) => setTimeout(() => aufdecken(i, leise), 140 * n));
  }

  // --- Effekte ---
  let funken = [];
  let funkenId = 0;
  function funke(p) {
    const id = ++funkenId;
    const winkel = Math.random() * Math.PI * 2;
    funken = [...funken.slice(-24), { id, x: p.x, y: p.y, dx: Math.cos(winkel) * (14 + Math.random() * 22), dy: Math.sin(winkel) * 18 - 16 }];
    setTimeout(() => (funken = funken.filter((f) => f.id !== id)), 650);
  }

  let regen = [];
  function regenStarten() {
    const anzahl = jackpot ? 46 : Math.min(30, 10 + karte.gels / 2);
    regen = Array.from({ length: anzahl }, (_, i) => ({
      i,
      x: Math.random() * 100,
      d: Math.random() * (jackpot ? 1600 : 900),
      t: 1500 + Math.random() * 1300,
      r: Math.round(Math.random() * 720 - 360),
      g: 16 + Math.round(Math.random() * 16)
    }));
    setTimeout(() => (regen = []), 4200);
  }

  function tonUmschalten() {
    ton = !ton;
    tonSetzen(ton);
    if (ton) plingKlang(4);
  }

  const farbe = (v) => `sym-${v}`;
</script>

<div class="ticket" class:ticket-gold={gold} class:ticket-gewonnen={ergebnis === 'gewonnen'} class:ticket-jackpot={ergebnis === 'gewonnen' && jackpot}>
  <div class="ticket-kopf">
    <div>
      <span class="ticket-titel">{gold ? 'Heiligabend-Los' : 'Winterglück'}</span>
      <span class="ticket-regel">Drei gleiche Felder gewinnen</span>
    </div>
    <button class="ticket-ton" aria-label={ton ? 'Ton aus' : 'Ton an'} aria-pressed={ton} on:click={tonUmschalten}>
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
        {#if ton}<path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
        {:else}<path d="M16 9.5l5 5M21 9.5l-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />{/if}
      </svg>
    </button>
  </div>

  <div class="ticket-raster" bind:this={raster}>
    {#each karte.felder as v, i}
      <div
        class="feld {farbe(v)}"
        class:feld-offen={offen[i]}
        class:feld-neu={neu[i]}
        class:feld-treffer={treffer[i]}
        class:feld-spannung={offen[i] && zweier.has(v)}
        class:feld-blass={ergebnis === 'gewonnen' && offen[i] && !treffer[i]}
        bind:this={zellen[i]}
      >
        <span class="feld-wert"><Gel groesse={20} /><b>{v}</b></span>
      </div>
    {/each}
    {#if !schonOffen}
      <canvas
        bind:this={canvas}
        class:weg={anzahlOffen === N}
        on:pointerdown={runter}
        on:pointermove={zug}
        on:pointerup={hoch}
        on:pointercancel={hoch}
        aria-label="Rubbelfläche"
      ></canvas>
    {/if}
    {#each funken as f (f.id)}
      <span class="funke" style="left: {f.x}px; top: {f.y}px; --dx: {f.dx}px; --dy: {f.dy}px" aria-hidden="true"></span>
    {/each}
  </div>

  {#if ergebnis === 'gewonnen'}
    <div class="ticket-ergebnis" role="status">
      {#if jackpot}<span class="jackpot-schrift">Jackpot!</span>{/if}
      <span class="gewinn-zahl"><Gel groesse={30} /> +{karte.gels} Gels</span>
    </div>
  {/if}
</div>

{#if ergebnis === 'gewonnen'}
  <p class="los-text">{jackpot ? 'Unglaublich, drei Hunderter! ' : ''}Die Gels liegen schon in deinem Shop.</p>
{:else if ergebnis === 'verloren'}
  <p class="los-text" role="status">
    Diesmal keine drei gleichen{beinahe ? `, dabei fehlte nur eine ${beinahe}` : ''}.<br />
    <span class="muted">Morgen wartet das nächste Türchen.</span>
  </p>
{:else}
  <p class="muted los-text">
    {#if zweier.size}Zwei gleiche! Wo ist die dritte?{:else if angefangen}Weiter rubbeln …{:else}Rubbel die Felder frei, mit dem Finger oder der Maus.{/if}
  </p>
  <button class="link los-alles" on:click={() => { klangBereit(); restAufdecken(); }}>Alle Felder aufdecken</button>
{/if}

{#if regen.length}
  <div class="gel-regen" aria-hidden="true">
    {#each regen as g (g.i)}
      <span style="left: {g.x}%; --d: {g.d}ms; --t: {g.t}ms; --r: {g.r}deg"><Gel groesse={g.g} /></span>
    {/each}
  </div>
{/if}
