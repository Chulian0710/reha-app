<script>
  import { liveQuery } from 'dexie';
  import { adventStand, tuerOeffnen, losAufgedeckt, ANORDNUNG } from '../lib/advent.js';
  import { zeigeToast } from '../lib/toast.js';
  import Sheet from '../lib/Sheet.svelte';
  import Rubbellos from '../lib/Rubbellos.svelte';
  import Gel from '../lib/Gel.svelte';

  const daten = liveQuery(() => adventStand());
  $: s = $daten;
  $: nachNr = s ? new Map(s.tage.map((t) => [t.nr, t])) : new Map();
  $: tueren = ANORDNUNG.map((nr) => nachNr.get(nr)).filter(Boolean);

  let geht = null; // Türchen, das gerade aufschwingt
  let los = null; // { tag, karte, schonOffen }

  async function antippen(t) {
    if (t.status === 'zu') {
      zeigeToast(`Türchen ${t.nr} ist erst am ${t.nr}. Dezember dran.`);
      return;
    }
    if (t.status === 'offen') {
      los = { tag: t, karte: await tuerOeffnen(t.datum), schonOffen: true };
      return;
    }
    if (geht) return;
    geht = t.nr;
    const karte = await tuerOeffnen(t.datum);
    setTimeout(() => {
      geht = null;
      los = { tag: t, karte, schonOffen: false };
    }, 550);
  }

  async function fertig() {
    await losAufgedeckt(los.tag.datum);
  }
</script>

<h1>Adventskalender</h1>

{#if s}
  {#if !s.aktiv}
    <div class="card">
      <p style="margin: 0">Der Adventskalender ist im Dezember da. Ab dem 1. Dezember wartet jeden Tag ein Türchen mit einem Rubbellos auf dich.</p>
    </div>
  {:else}
    <p class="muted" style="margin-top: 0">
      Jeden Tag ein Türchen, in jedem ein Rubbellos. Rubbel drei gleiche frei und gewinn bis zu 100 Gels.
      {#if s.geoeffnet}Bisher {s.geoeffnet} Türchen geöffnet, {s.gewonnen} {s.gewonnen === 1 ? 'Gel' : 'Gels'} gewonnen.{/if}
    </p>

    <div class="advent">
      {#each tueren as t (t.nr)}
        <button
          class="tuer tuer-{t.status}"
          class:tuer-heute={t.heute && t.status !== 'offen'}
          class:tuer-geht={geht === t.nr}
          class:tuer-gross={t.nr === 24}
          aria-label={t.status === 'zu' ? `Türchen ${t.nr}, noch zu` : t.status === 'offen' ? `Türchen ${t.nr}, ${t.gels} Gels` : `Türchen ${t.nr} öffnen`}
          on:click={() => antippen(t)}
        >
          {#if t.status === 'offen'}
            <span class="tuer-innen">
              {#if t.gels}<Gel groesse={20} /><span>{t.gels}</span>{:else}<span class="muted">–</span>{/if}
            </span>
            <span class="tuer-nr-klein">{t.nr}</span>
          {:else}
            <span class="tuer-blatt"><span class="tuer-nr">{t.nr}</span></span>
          {/if}
        </button>
      {/each}
    </div>

    {#if s.warten > 1}
      <p class="muted" style="text-align: center">{s.warten} Türchen warten noch auf dich. Verpasste kannst du bis Silvester nachholen.</p>
    {/if}
  {/if}
{/if}

<Sheet offen={los !== null} titel={los ? `Türchen ${los.tag.nr}` : ''} onclose={() => (los = null)}>
  {#if los}
    {#key los.tag.datum}
      <Rubbellos karte={los.karte} nr={los.tag.nr} schonOffen={los.schonOffen} onfertig={fertig} />
    {/key}
  {/if}
</Sheet>
