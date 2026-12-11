# Misure: navmesh del seed (Fase 2, passo 2)

Numeri chiesti da `reports/Guida Fase 2 builder mappe.md` (passo 2), perché il
boot di produzione ha poca memoria. Stato al 2026-12-11, branch `multifloor`.

## Come sono state prese

- Macchina di sviluppo Windows, Node 22, `pnpm seed:demo` sul database locale
  (`mongodb` di `pnpm services:start`).
- `scripts/map-kit.ts` → `generateMapNavMeshes`: `mapNavigationMeshes` della
  mappa salvata, `generateSoloNavMesh` per il profilo a piedi e per la sedia a
  rotelle, poi `addFloorConnections` (le scale solo sulla mesh a piedi).
- Tempo con `performance.now()`, memoria con la differenza di
  `process.memoryUsage().rss` prima e dopo la generazione: è un'approssimazione
  del picco, non il picco esatto (il GC può non aver ancora restituito nulla).

## Pinacoteca (mappa a tre piani, 40 × 24 m)

| Voce                                 | Valore                           |
| ------------------------------------ | -------------------------------- |
| Due mesh (a piedi + sedia a rotelle) | **18,8 s**                       |
| RSS prima → dopo                     | **+1598 MiB**                    |
| Link di cambio piano                 | 2 ascensore (3 fermate), 1 scala |

Le quattro visite della demo restano instradabili sulle mesh nuove (171 m,
157 m, 155 m, 91 m a piedi), ed è `seed:demo` stesso a verificarle, anche in
sedia a rotelle dall'ingresso accessibile.

Prima della mappa a tre piani la vecchia fixture a un piano costava 6,9 s e
+392 MiB: il costo cresce coi piani e con l'area calpestabile. 1,6 GiB di
picco per una mappa è il dato che pesa sul boot di produzione: da leggere
quando si decide quante mappe il seed può permettersi di generare.

## Catalogo

`seed-catalog.ts` genera le due mesh solo quando scrive davvero una mappa
(creazione o primo run che riscrive; non a ogni boot) e le salva con la mappa.
Le misure per singolo museo le stampa il seed (`Navmeshes of "<museum>": …`);
il costo è dello stesso ordine della Pinacoteca per mappa, una alla volta.

## Note

- Gli errori Typesense nel log del seed locale non contano: l'host di ricerca
  configurato è quello del deploy e da qui non è raggiungibile; il seed
  prosegue.
- Le mesh sono state salvate sul museo (`Museum ready`), non solo generate.
