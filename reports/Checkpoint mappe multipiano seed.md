# Checkpoint: mappe multipiano per il seed e Pinacoteca di test

> Stato superato: prototipo e Fase 1 (logica) sono fatti, la decisione sul
> cambio di piano è presa. Lo stato attuale e i prossimi passi sono in
> `reports/Checkpoint multipiano Fase 1.md`; qui restano validi la richiesta,
> il piano delle Fasi 2 e 3 e del seed protetto e i fatti tecnici.

Handoff per continuare in un'altra sessione. Stato al 2026-12-10, branch
`db-populate` (nessun codice scritto finora: solo analisi). Nel working tree
c'è una modifica non nostra a `src/app/(payload)/admin/importMap.js`: lasciarla
com'è.

## Richiesta del maintainer

Creare per il seed mappe **verosimili** dei musei (poche opere, ma abbastanza
per avere più piani, più sale e i servizi in una visita) che:

- non creino bug;
- mettano in mostra tutte le feature della tour navigation: percorsi diversi,
  percorsi utilizzabili e non (porte chiuse, solo a piedi vs sedia a rotelle),
  mappe con più piani, percorsi su più piani, percorsi che passano dai servizi
  (tutti i tipi, non per forza in ogni museo);
- facciano della **Pinacoteca Nazionale di Bologna** il museo di test
  definitivo (IMPORTANTISSIMO): tutti i servizi, tutte le feature, e una
  visita nuova che le eserciti tutte.

## Decisioni già prese dal maintainer

- **Nessun nuovo tipo di servizio**: restano `bathrooms`, `food`, `shop`,
  `infoPoint` (`SERVICE_TYPES` in
  `src/lib/pascal/museum-plugin/ServiceNode.ts`) più gli ingressi/uscite
  (`ExitEntranceNode`, `direction: 'entrance' | 'exit'`).
- **Ascensori e scale** sono nodi Pascal (`ElevatorNode`, `StairNode`), non
  servizi/marker. Il guardaroba resta nelle note logistiche del tour.
- Piano in fasi accettato come impostazione (non ancora il via libera
  esplicito a scrivere codice): l'ultima domanda aperta era **"Parto con il
  prototipo a due piani?"**.

Proposte fatte e non contestate (confermarle se serve):

- Al massimo 6 opere nuove per la Pinacoteca (foto in `seed-assets/objects`,
  snapshot Wikidata da rigenerare).
- Una PR per la Fase 1 (supporto multipiano nell'app), poi Fasi 2+3 insieme.
- In produzione la mappa si sostituisce **solo se ancora intatta dal seed**
  (impronta strutturale + versione del seed).
- `/code-review` proposto alla fine per la parte seed/boot (area critica),
  solo su conferma.

## Decisione ancora aperta (prodotto)

Come il visitatore conferma il cambio di piano, visto che il GPS indoor non
conosce il piano: QR sul pianerottolo, tasto "Sono al piano N", oppure cambio
implicito all'arrivo alla tappa successiva. Chiederla prima della Fase 1 o
proporre una scelta di default.

## Piano di lavoro

1. **Prototipo a due piani** (fixture di test): scala con alzate ≤ 16,5 cm e
   `slabOpeningMode: 'destination'`, ascensore Pascal, navmesh a piedi e in
   sedia a rotelle con link `addOffMeshConnection`; test d'integrazione che
   verifichi percorsi tra piani e il round trip della navmesh attraverso
   Payload/MongoDB.
2. **Fase 1, multipiano nell'app**:
   - navmesh al salvataggio (`src/lib/pascal/nav-geometry.ts`, `MapEditor.tsx`)
     e nel seed: link ascensore riaggiunti a ogni generazione su entrambe le mesh;
   - helper `levelOf(nodes, id)` / quota per piano (`getLevelElevations`);
   - `museum-rooms.ts` e `tour-directions.ts`: stanze per piano, nuovo passo
     `{ kind: 'floor', via: 'stairs' | 'lift', from, to }` in `DirectionsBar`;
   - mappa 3D: piano mostrato via `useViewer` (`selectViewerLevel`,
     hide-above; impostare `levelMode` esplicitamente, è salvato in
     localStorage), percorso diviso per piano, `journey-view.ts` e
     `orbit-limits.ts` per piano;
   - pianta 2D: `MuseumFloorplan.tsx` con `levelId` controllato e selettore;
   - "più vicino" (servizi, uscite, ingressi: `MuseumMap.tsx`,
     `tour-entrance.ts`) sulla lunghezza 3D del percorso + penalità ascensore;
   - `live-route.ts` (`followRoute`, controllo quota: possibile bug),
     `use-route-guidance.ts`, `SNAP_EXTENTS` (y = 2 ambiguo con piani a 4 m),
     prossimità filtrata per piano, `tour-order.ts`;
   - i18n en/it (~12–18 chiavi in `tour-navigation.json`);
   - aggiornare `docs/tour-navigation.md`.
3. **Fase 2, mappe verosimili**: nuovi builder per museo in un modulo
   separato; `createRealisticMuseumMap` resta congelata (fixture dei test e
   base dell'impronta "v1"). Id stabili per oggetti e `exitEntrance_*`.
4. **Fase 3, Pinacoteca di test**: 2 piani (+ eventuale -1 per i bagni), due
   ingressi (uno con gradini, uno senza), uscite di emergenza chiuse, scalone +
   ascensore, tutti e 4 i servizi, una porta chiusa che obbliga a una
   deviazione, una zona raggiungibile solo a piedi; nuova "Visita completa"
   (ingresso scelto, cambio piano, tappa a pagamento, versioni per bambini,
   più contenuti sulla stessa opera, servizi lungo il percorso, logistica e
   indicazioni, quiz, adatta alla sedia a rotelle via ascensore); un tour non
   adatto alla sedia a rotelle; una tappa non visitabile; i 4 tour esistenti
   adattati, rispettando `tests/int/demo-museum-seed.int.spec.ts`. Correggere
   `accessibility.elevator` e le note "ground floor step-free".
5. **Seed protetto in produzione**: controllo nel ramo `found` di
   `seedCatalog` e prima del ritorno `onlyIfMissing` di `seedDemoMuseum`;
   scrittura via Local API (hook `syncMuseumObjects`, visitable stops).
   Lasciare stare il "Museo Civico di Esempio" (fixture dell'editor e2e).

## Fatti tecnici chiave (dettagli e fonti nel report)

- Il report completo: `reports/Supporto multipiano navigazione museo.md`.
  Note grezze: `research_notes/Supporto multipiano navigazione museo/`
  (`pascal_multilevel_api.md`, `navcat_multilevel.md`,
  `app_single_floor_audit.md`, `seed_deploy_and_layouts.md`).
- Benchmark navcat sintetici:
  `C:\Users\capri\AppData\Local\Temp\claude\s\087294938575\scratchpad\navbench\`
  (temporanei, possono sparire).
- Pascal: la scala è figlia del piano inferiore (segmenti `sseg_`), l'ascensore
  è figlio dell'edificio (sbarco sul lato −Z, `resolveElevatorLevels`); niente
  nodo rampa (blocco a cuneo); i fori delle scale li crea solo il client
  (`StairOpeningSystem`): il seed deve usare `create_stair` +
  `applySceneChanges`; `buildCirculationGraph` non è esportato.
- navcat: piani sovrapposti ok; ~10 s e 1–1,5 GB per profilo a 2,5 cm su
  3 piani 30×40 m; climb a piedi da portare a ~0,19 m; pendenza sedia a
  rotelle da portare a 4,6–4,8° (4,57° scarta la rampa all'8 %);
  `moveAlongSurface`/`pathCorridor` non attraversano i link off-mesh.
- Seed: il boot gira a ogni avvio; la Pinacoteca usa `onlyIfMissing: true`, il
  catalogo riscrive solo al "primo run" (MArRC assente): oggi le nuove mappe
  non arriverebbero in produzione. Le mappe salvate non sono confrontabili 1:1
  col builder (id item casuali, URL degli asset, hook).
- Piante reali (sintesi, confidenza variabile): Pinacoteca con collezioni al
  primo piano su sotto-livelli con rampe, ingresso con 4 gradini e ingresso
  senza gradini al n. 48, bagni al -1, ascensore; Borghese sculture a terra e
  quadri sopra, servizi al seminterrato; Novecento rampa a spirale; MANN
  seminterrato/terra/ammezzato/primo; Galileo 2 piani; Palazzo Ducale Scala
  d'Oro; MArRC livelli A–E.

## Vincoli da ricordare

- Parlare in italiano; codice, commenti, commit e doc in inglese.
- Oggi (2026-12-10) solo commit, **niente push** (memoria del maintainer).
- Vincoli del deploy (AGENTS.md): niente letture DB al build, tutto ciò che
  scrive dati va nel seed eseguito dal boot, attenzione alla dimensione dello
  standalone.
- Ogni bug trovato diventa prima una spec di regressione rossa.
- Niente test visuali senza approvazione; `/code-review` solo su richiesta.
