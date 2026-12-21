# Checkpoint: multipiano, Fase 1 (logica) fatta

> **Aggiornamento 2026-12-14 (fine sessione)**: #57 è mergiata nel suo branch
> (`9f60b25b`) e quel branch è stato mergiato su `multifloor` (`3bbd8281`); la
> CI del merge è verde (run 49151284350: static, stories, tests). Il seed
> protetto è fatto (`seedState` + `scripts/seed-map-state.ts`, impronta e
> marker) e tutti e sette i musei hanno il loro builder
> (`scripts/museum-maps/`, kit in `scripts/map-kit.ts`, misure in
> `reports/Misure navmesh del seed.md`). Prossimo passo: la parte visiva della
> Fase 1 (pulsante del passo `floor` nel dock, piano in 3D e 2D), ora non più
> bloccata.

Handoff per continuare in un'altra sessione (opencode). Stato al 2026-12-11.
Sostituisce lo stato di `reports/Checkpoint mappe multipiano seed.md`, che
resta la fonte per la **richiesta del maintainer**, il **piano delle Fasi 2 e 3 e del seed protetto**
e i **fatti tecnici** su Pascal, navcat e seed: leggilo prima di toccare le
Fasi 2 e 3 o il seed protetto. Il report di ricerca completo è
`reports/Supporto multipiano navigazione museo.md`.

## Branch e stato della CI

| Branch                                                                      | Cosa contiene                                                                           | CI                                       |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------- |
| `multifloor` (da `origin/db-populate`, nessuna PR)                          | prototipo a due piani + Fase 1 lato logica (3 commit fino a `138cccf0`) + questo report | verde (run 48700401036, lanciato a mano) |
| `nav-design-live` = PR #57 (base `claude/jolly-heisenberg-xfxpeo` = PR #54) | nuovo design della Tour Navigation (sessione Impeccable live)                           | verde all'ultimo push `5ae4df3b`         |

`tests.yml` gira solo su `pull_request`, su push a `db-populate` o a mano:
per un branch senza PR, `gh workflow run tests.yml --ref <branch>`.

Alle 3:40 del 2026-12-11 un task cloud ha iniziato a riorganizzare il progetto
(struttura feature-based, plugin oxlint per struttura e nomi file, commenti,
warning di lint, knip) sul branch `project-structure`. Quando quel branch
entra in `db-populate`, `multifloor` e le PR aperte vanno ribasati: i percorsi
dei file citati qui sotto possono cambiare.

## Decisioni del maintainer (2026-12-11)

- **Scale e ascensori sono link off-mesh di navcat**: i piani sono isole di
  un'unica navmesh impilata, unite solo dai link. Le scale nella geometria
  sono solo un ostacolo (scatola di 1,2 m sull'impronta), mai gradini
  calpestabili: alzate da 17 cm diventano 18 voxel e staccano i piani in
  silenzio. La mesh per sedia a rotelle ha solo i link degli ascensori; le
  rampe restano geometria vera.
- **Il cambio di piano lo conferma il visitatore** con il pulsante "Sono al
  piano N" nel passo `floor` delle indicazioni. È automatico solo nel
  simulatore di camminata e alla scansione di un QR; mai dedotto dalla
  posizione live (il GPS indoor non ha quota).

## Fatto (Fase 1, logica; tutto su `multifloor`)

La sezione "Floors (multi-floor maps)" di `docs/tour-navigation.md` descrive
il comportamento; la mappa del codice:

- `src/lib/pascal/levels.ts`: `levelOf`, `levelElevations`, `levelAtHeight`.
- `src/lib/pascal/floor-connections.ts`: sbarchi degli ascensori, estremi
  delle scale (solo rettilinee), `addFloorConnections(navMesh, nodes,
{ stairs })`; flag `LIFT_FLAG` 4 / `STAIR_FLAG` 8.
- `src/lib/pascal/map-nav-geometry.ts`: `mapNavigationMeshes(nodes)`, la
  geometria della navmesh da una mappa salvata senza Pascal montato. È ciò
  che i builder del seed (Fase 2) devono usare.
- Editor (`nav-geometry.ts`, `utils.ts`): scale come ostacolo, link aggiunti a
  entrambe le mesh al salvataggio; pendenza sedia a rotelle 4,8°.
- Navigazione: `museumRouteLength` (3D + 20 m per l'attesa dell'ascensore)
  per "il più vicino"; `Floor`/`FloorConnector` in `museum-rooms.ts`; passo
  `{ kind: 'floor', via, to, direction, from }` in `tour-directions.ts`;
  `nextRide`/`continuePastRide` in `live-route.ts`; `confirmFloor()` e
  `ride` in `use-route-guidance.ts`; prossimità e `orderStops` per piano
  (penalità di 30 m per cambio piano).
- Mock `src/mocks/two-floor-museum.mock.ts` e spec
  `tests/int/multi-floor-navmesh.int.spec.ts` (percorsi tra piani, filtri,
  indicazioni, round trip JSON e MongoDB, alzate da 17,3 cm).
- i18n: 5 chiavi nuove in `tour-navigation.json`, tradotte in `en` e `it`;
  le altre lingue UE sono vuote.

Gotcha incontrati:

- `pathCorridor.movePosition`/`findCorners` di navcat non attraversano i link
  off-mesh: per questo `live-route.ts` gestisce le "corse" (`Ride`) da sé.
- `QueryFilter` di navcat non tipizza `includeFlags`/`excludeFlags`, che
  esistono a runtime: si impostano con `Object.assign` su
  `createDefaultQueryFilter()`.
- Un link off-mesh esiste solo se si aggancia ai poligoni: verificalo con
  `navMesh.offMeshConnectionAttachments[id]`.

## Cosa resta, in ordine

Ogni passo è finito quando il criterio scritto sotto è vero.

1. **Ingresso di partenza del tour consapevole dei piani.** **Fatto**
   (`470e249a`): `tourStartEntrance` preferisce gli ingressi sul piano della
   prima tappa, con la spec di regressione in
   `tests/int/tour-start-entrance.int.spec.ts`.
2. **Fase 1, parte visiva**, dopo il merge della #57 in
   `claude/jolly-heisenberg-xfxpeo` (riportarla su `multifloor`). Ogni
   modifica UI passa da Impeccable (AGENTS.md):
   - pulsante "Sono al piano N" e icona del passo `floor` nel dock nuovo
     (`NavigationDock.tsx`, `DirectionsBar.tsx`), che chiama `confirmFloor`;
   - mappa 3D: piano mostrato via `useViewer` (`levelMode` impostato
     esplicitamente: è salvato in localStorage), piani sopra nascosti,
     percorso diviso per piano, `journey-view.ts`/`orbit-limits.ts` per piano;
   - pianta 2D `MuseumFloorplan.tsx`: `levelId` controllato, selettore,
     opere/porte/percorso filtrati;
   - nome del piano su servizi e Spotlight; filtro di `RoomLabels` e
     `WorkOutlines`.
     _Fatto quando_ una visita sul mock a due piani mostra il piano giusto in 3D
     e in 2D, il passo `floor` porta al piano dopo la conferma, e ci sono storie
     per il passo `floor` e per il selettore.
3. **Traduzioni**: riempire le chiavi nuove in tutte le lingue UE
   (`npx i18next-cli status`), poi `extract --ci` senza modifiche. _Fatto
   quando_ `status` non elenca chiavi di `tour-navigation` mancanti.
4. **PR della Fase 1** verso `db-populate`: chiedere prima al maintainer.
5. **Fasi 2 e 3 e seed protetto** (mappe verosimili, Pinacoteca di test, seed protetto in
   produzione): seguire il piano nel vecchio checkpoint. Per i builder delle
   mappe e le navmesh del seed (con la misura della memoria al boot) i passi
   sono in `reports/Guida Fase 2 builder mappe.md`: leggila prima di scrivere
   una mappa. **Avanzato**: kit (`scripts/map-kit.ts`), navmesh del seed dal
   kit, builder per tutti e sette i musei in `scripts/museum-maps/`, spec per
   ognuno, misure in `reports/Misure navmesh del seed.md` (la Pinacoteca a tre
   piani costa 18,8 s e +1598 MiB RSS: è il vincolo del boot). Restano il seed
   protetto, la verifica end-to-end del catalogo e le rampe.

Ancora aperti sulla PR #57: i punti 5–8 della review, la passata mobile e
l'inquadratura iniziale della camera.

## Come lavorare qui

Le regole di progetto sono in `AGENTS.md`; in più, regole del maintainer non
scritte lì:

- Su questo PC **chiedi prima di ogni push**: il "push freely" di AGENTS.md
  vale per le sessioni cloud sul proprio branch.
- Con una PR aperta, lascia storie ed e2e alla CI: pusha e leggi il run,
  invece di farli girare in locale più volte. In locale basta una spec o
  `pnpm test:stories` sul singolo file per riprodurre un fallimento.
- Le storie della mappa in Storybook non si aprono nel browser del pane (MSW
  non registra il service worker): per indagare, gira la storia con
  `pnpm exec vitest run --config ./vitest.config.mts --project storybook
<file> -t "<nome>"` e aggiungi log temporanei.
- La CI rende le storie con WebGL software: la scena 3D può non caricarsi
  mai. Le parti della pagina fuori dal canvas leggono la mappa salvata
  (`mapNodes(museum.map)`), non lo store di Pascal.
