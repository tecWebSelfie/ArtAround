# Guida: Fase 2, builder delle mappe verosimili

Come scrivere le mappe multipiano del seed, un builder per museo. Si legge
dopo `reports/Checkpoint multipiano Fase 1.md` (stato e decisioni). Le piante
reali dei musei sono riassunte nel vecchio checkpoint
(`reports/Checkpoint mappe multipiano seed.md` → "Piante reali") e in
`research_notes/Supporto multipiano navigazione museo/seed_deploy_and_layouts.md`.
Se la riorganizzazione delle cartelle (`project-structure`) è già entrata,
cerca i file per nome: i percorsi qui sotto sono quelli di prima.

## Punto di partenza

- `src/mocks/museum-map.mock.ts` → `createRealisticMuseumMap`: un piano solo,
  ma ha già gli helper da imitare (`wall`, `door`, `window`, `block`, `room`,
  i marker). Resta **congelata**: è la fixture di unit test, storie ed e2e e la
  base dell'impronta "v1" del seed protetto. L'elenco delle spec che dipendono
  dalla sua geometria è in `seed_deploy_and_layouts.md` → A2.
- `src/mocks/two-floor-museum.mock.ts`: il modello per piani, scala e
  ascensore.
- `src/lib/pascal/map-nav-geometry.ts` (`mapNavigationMeshes`) e
  `src/lib/pascal/floor-connections.ts` (`addFloorConnections`): la navmesh di
  una mappa salvata, senza Pascal montato. `tests/int/multi-floor-navmesh.int.spec.ts`
  mostra la sequenza completa (geometria → `generateSoloNavMesh` → link).
- Oggi: `scripts/seed-demo-museum.ts` (la Pinacoteca) costruisce la navmesh
  con una geometria sua a pavimento piatto (`navigationMeshes(map)`), e
  `scripts/seed-catalog.ts` (gli altri musei) non salva nessuna navmesh;
  entrambi usano `createRealisticMuseumMap`, il catalogo con le opere messe a
  rotazione nelle sale (`placeObjects`).

## Passi

Ogni passo è finito quando il suo criterio è vero; non passare al successivo
prima.

1. **Kit dei builder.** Un modulo nuovo accanto ai seed che lo usano (non in
   `src/mocks`: sono dati di produzione), con gli helper di
   `createRealisticMuseumMap` resi consapevoli del piano (`level(name, ordinal,
height)`, e `wall`/`door`/`room`/`block`/marker che ricevono il piano) più
   `stair(...)` e `lift(...)` sul modello del mock a due piani. Più la
   funzione unica che dalla mappa produce entrambe le navmesh:
   `mapNavigationMeshes` → `generateSoloNavMesh` (opzioni a piedi e sedia a
   rotelle di `navmesh-options.ts`) → `addFloorConnections`, con
   `{ stairs: false }` per la sedia a rotelle.
   _Finito quando_ una spec costruisce col kit una mappa a due piani e
   verifica che entrambe le mesh uniscono i piani (a piedi per scala e
   ascensore, sedia a rotelle solo per ascensore), come fa
   `multi-floor-navmesh.int.spec.ts`.
2. **Navmesh del seed dal kit.** `seed-demo-museum.ts` usa la funzione del
   passo 1 al posto di `navigationMeshes(map)`; `seed-catalog.ts` salva anche
   lui `navMesh` e `navMeshWheelchair`. Misura tempo e picco di memoria per
   mappa (`process.memoryUsage().rss` prima e dopo): il prototipo costa ~3,3 s
   e ~360 MiB, il boot di produzione ha poca memoria.
   _Finito quando_ `pnpm seed:demo` su un DB locale salva le mesh e i numeri
   misurati sono nel report.
3. **Un builder per museo**, partendo dalla Pinacoteca (è anche la Fase 3:
   vedi il vecchio checkpoint per cosa deve contenere), poi Borghese,
   Novecento, Galileo, MANN, Palazzo Ducale, MArRC. Pianta, numero di piani e
   posizione dei servizi ricalcano a grandi linee quella reale; poche opere,
   ma messe **a mano** nella sala in cui stanno davvero (posizioni esplicite,
   non `placeObjects`). Ogni museo ha almeno un ingresso, un'uscita e i
   servizi che ha davvero; i musei su più piani hanno scala e ascensore,
   tranne dove il museo vero non ha un percorso accessibile (allora i suoi
   tour non sono "adatti alla sedia a rotelle").
   _Finito quando_, per ogni museo, una spec costruisce mappa e mesh e
   verifica che ogni tappa di ogni tour del seed è raggiungibile dall'ingresso
   a piedi, e in sedia a rotelle per i tour che lo dichiarano.
4. **Collegamento ai seed.** `freshMap()` del catalogo e la mappa della
   Pinacoteca vengono dai builder. Il ramo `found` di `seedCatalog` (museo già
   nel DB) **non si tocca**: sostituire le mappe esistenti è il lavoro del seed
   protetto, dopo. Aggiorna `tests/int/demo-museum-seed.int.spec.ts` e le
   accessibilità (`accessibility.elevator`, le note "ground floor step-free"
   in `catalog-data.ts`) perché dicano il vero sulle mappe nuove.
   _Finito quando_ `pnpm test:int` sulle spec del seed è verde e un DB vuoto
   seminato mostra i musei nuovi nell'app, con indicazioni tra i piani.

## Regole della geometria

- **Id stabili e leggibili**: `${tipo}_${chiave museo}_${nome}`, come in
  `createRealisticMuseumMap`; le opere `item_${chiave}_${chiave opera}`, gli
  ingressi `exitEntrance_${chiave}_${nome}`. Tour, QR e l'impronta del seed
  protetto si appoggiano a questi id.
- **Coordinate locali al piano**: i figli di un piano hanno y = 0 sul suo
  pavimento; la quota la dà Pascal dall'ordinale e da `height` di ogni piano.
  I marker (servizi, ingressi) sono figli del piano, mai radici.
- **Scale**: figlie del piano inferiore, `stairType: 'straight'` (solo le
  rettilinee diventano link: `stairEnds`), segmenti `sseg_` figli della
  scala, `fromLevelId`/`toLevelId` e `slabOpeningMode: 'destination'`.
  Lascia 0,5 m liberi prima del primo gradino e dopo l'ultimo: lì si
  agganciano i link.
- **Ascensori**: figli dell'edificio, porte sul lato −Z locale; lo sbarco è
  davanti alle porte, quindi niente muri o blocchi lì su nessun piano servito.
- **Rampe**: blocco a cuneo, pendenza ≤ 8 % (la mesh per sedia a rotelle
  accetta fino a 4,8°). Un dislivello con soli gradini e senza rampa né
  ascensore è un percorso solo a piedi: usalo apposta dove serve.
- **Porte**: `open` per quelle che i visitatori attraversano, `closed` per le
  uscite di sicurezza e per la porta chiusa che obbliga a una deviazione (una
  porta chiusa è un ostacolo per la navmesh).
- Prima di scrivere un helper, controlla se Pascal ce l'ha già (skill
  `pascal-plugin-authoring`); `research_notes/.../pascal_multilevel_api.md`
  ha i campi di `StairNode`, `StairSegmentNode` ed `ElevatorNode`.
