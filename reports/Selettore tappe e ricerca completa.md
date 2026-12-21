# Il selettore tappe apre la ricerca completa

**Sì: «Aggiungi una tappa» deve portare anche alla ricerca completa, ma come seconda strada dello stesso controllo, non come un secondo pulsante di pari peso.** Il campo resta l'ultima voce della timeline e serve a chi sa già quale contenuto vuole. La pagina serve a chi vuole filtrare, confrontare o aggiungere più tappe. L'azione va messa in fondo alla tendina, come vera opzione della lista che porta con sé il testo digitato; a tendina chiusa resta visibile un link compatto sotto il campo, al posto della riga grande di oggi. La destinazione consigliata è la pagina attuale, non un drawer, a tre condizioni: deve cercare almeno quanto il campo, permettere più aggiunte per visita e non perdere mai bozza e copertina. Oggi, dalla lettura del codice, non ne soddisfa nessuna del tutto. Lo schema è ben attestato nei prodotti; nessuno studio trovato misura invece il vantaggio di questa azione in un editor, né su collezioni di 25-300 contenuti.

## Il design consigliato: un campo, due velocità

| Aspetto                 | Scelta                                                                                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Posizione               | Ultima opzione della tendina, separata da una linea e sempre visibile in fondo. Sotto il campo, nella stessa voce della timeline, due link compatti che sostituiscono le due righe grandi. |
| Etichetta a campo vuoto | «Sfoglia tutti i contenuti»                                                                                                                                                                |
| Etichetta con testo     | «Cerca «monet» tra tutti i contenuti»                                                                                                                                                      |
| Righe rapide            | Circa 5, poi l'azione. Oggi la tendina le mostra tutte.                                                                                                                                    |
| Destinazione            | Pagina `/search/contents` in modalità selezione, con la ricerca già compilata e modificabile.                                                                                              |
| Selezione               | Più contenuti per visita; pulsante «Aggiungi 3 tappe», nell'ordine di scelta.                                                                                                              |
| Già presenti            | Visibili e marcati «Nel tour», non nascosti.                                                                                                                                               |
| Nuovo contenuto         | Link sotto il campo; nella tendina solo quando non c'è alcun risultato.                                                                                                                    |

**Le etichette dicono che cosa si ottiene**, non che strumento si apre: «Ricerca avanzata» è meno chiaro. Non metterei un numero («tutti gli 84»): la tendina esclude le tappe già scelte e la pagina le mostra, quindi i conteggi non coinciderebbero. Le 5 righe sono una scelta di progetto, non una soglia misurata.

**Senza risultati**, la tendina dovrebbe dire «Nessun contenuto corrisponde a «monet»», poi offrire la ricerca completa e «Scrivi un nuovo contenuto». Oggi mostra «Nessun contenuto disponibile in questo museo» anche quando è solo la ricerca a non trovare nulla.

**Sulla pagina**, «Aggiungi» diventa una selezione che si può annullare e resta valida cambiando filtro o pagina. Una barra fissa mostra il numero di tappe scelte e l'azione di conferma; «Torna al tour» esce senza aggiungere. Un modo semplice è tenere la selezione nell'URL. Al ritorno le tappe finiscono in fondo e restano trascinabili.

## Dove va l'azione: le tre risposte si conciliano

Le ricerche davano tre risposte: footer della tendina, link sotto il campo, opzione nella lista. Il disaccordo si scioglie separando **aspetto, semantica e momento d'uso**.

**L'aspetto è quello di un footer.** WordPress mette «Browse all» nell'inseritore rapido e passa al pannello completo testo e punto di inserimento ([codice WordPress](https://unpkg.com/@wordpress/block-editor@20.3.1/src/components/inserter/quick-inserter.tsx)). SAP mette un pulsante alla fine dei suggerimenti e conserva il testo ([codice OpenUI5](https://raw.githubusercontent.com/SAP/openui5/master/src/sap.m/src/sap/m/Input.js)).

**La semantica è quella di un'opzione.** Il `Combobox.Footer` di Mantine è un semplice contenitore: le frecce lo saltano e, nel nostro selettore, uscire dal campo con Tab chiude la tendina. Un link lì dentro funzionerebbe solo col puntatore (da verificare nel browser). Nella lista, invece, un link accanto alle opzioni non è ammesso: una `listbox` contiene opzioni o gruppi di opzioni ([WAI-ARIA 1.2](https://www.w3.org/TR/wai-aria-1.2/)). Serve quindi un `ComboboxOption` a riga intera, interno alla lista ma fuori dalla parte che scorre. React Aria documenta opzioni che eseguono un'azione ([React Aria](https://react-aria.adobe.com/ComboBox)): è una prassi, non una certificazione di accessibilità.

**Il link sotto il campo copre l'altro momento.** A tendina chiusa rende l'azione scopribile e resta un link vero, apribile in una nuova scheda. A tendina aperta può finire coperto, e allora serve l'opzione. NN/g sconsiglia in generale i link duplicati ([NN/g](https://www.nngroup.com/articles/duplicate-links/)). Per questo toglierei le due righe grandi: il doppione si giustifica solo se il link è discreto e i due compaiono in stati diversi.

## La pagina batte il drawer, ma va corretta prima

Per un drawer c'è un buon argomento: lascia montato l'editor e non perde nulla. Molti selettori fanno così, da [Shopify](https://help.shopify.com/en/manual/products/collections/manual-shopify-collection) a [Omeka S](https://omeka.org/s/docs/user-manual/sites/site_pages/). Qui però la pagina esiste già, con filtri, schede e paginazione; NN/g sconsiglia le modali per decisioni che richiedono ricerche complesse ([NN/g](https://www.nngroup.com/articles/modal-nonmodal-dialog/)). Nessuna fonte confronta direttamente le due soluzioni: la preferenza per la pagina è un giudizio di costo e adattamento al progetto.

| Opzione                       | Vantaggio                            | Costo                                                           | Giudizio                                                |
| ----------------------------- | ------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------- |
| Solo combobox                 | Il più semplice                      | Niente filtri né aggiunte multiple                              | Basta con circa 26 contenuti, se si cerca solo per nome |
| **Pagina corretta**           | Riusa ciò che c'è, spazio per filtri | Ripristino da rendere affidabile                                | **Consigliata**                                         |
| Drawer nell'editor            | Bozza e file restano in memoria      | Ricerca da rifare in un overlay; un ricaricamento perde il file | Alternativa valida                                      |
| Route intercettata di Next.js | URL, Indietro e form montato         | La più complessa; col ricaricamento torna pagina                | Sproporzionata ora                                      |

### Quattro problemi letti nel codice

**Il punto 2 è confermato nel browser; gli altri sono letti nel codice e da verificare**, con un test di regressione prima di ogni correzione.

**1. La ricerca «completa» oggi cerca meno del campo.** Il selettore cerca in titolo e opera; la pagina filtra il testo solo sul titolo. Chi trova una tappa scrivendo il nome dell'opera potrebbe quindi arrivare a una pagina vuota. Il parametro `?q=` è già supportato, ma va esteso all'opera prima di trasportare il testo. Anche il filtro «durata in secondi» andrebbe espresso in minuti.

**2. Il tasto Indietro perdeva la bozza (confermato, poi corretto il 21 dicembre).** Provato in Chromium su `/en/tour/new`: scritto il titolo, aperto «Browse contents» e tornati con Indietro, il titolo è vuoto e la bozza salvata è sovrascritta; con «Back to the tour» si conserva. L'editor la ripristina solo con `?draft=1`, che aggiungono i link interni della pagina ma non l'Indietro del browser. Al ritorno i valori iniziali sovrascrivono la bozza salvata. La correzione è marcare la voce di cronologia dell'editor quando si esce e non salvare prima di aver deciso se ripristinare. Ripristinare sempre sarebbe sbagliato: riaprirebbe anche bozze abbandonate.

**3. La copertina scelta si perde.** Il file è escluso di proposito dalla bozza in `sessionStorage`. IndexedDB può conservare file ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)): va salvato alla scelta, insieme all'eventuale «rimuovi copertina», e cancellato con Salva o Annulla. Se la scrittura fallisce, un avviso accanto al campo deve chiedere di sceglierla di nuovo.

**4. Invio può salvare il tour.** Con testo digitato e nessuna opzione evidenziata, Mantine non blocca Invio, che in un form può inviarlo. Nel selettore va bloccato. L'azione non deve essere evidenziata in automatico, o Invio farebbe uscire dall'editor senza volerlo.

### Tastiera, screen reader e telefono

Le frecce raggiungono l'azione, Invio la apre, Esc chiude la tendina. Al ritorno il focus va sulla prima tappa aggiunta, non sul campo, che riaprirebbe la tendina; un messaggio annuncia «3 tappe aggiunte». Se si esce senza aggiungere, il focus torna al link di partenza.

Sul telefono la tastiera occupa quasi metà schermo durante l'autocompletamento ([Baymard](https://baymard.com/mcommerce-usability/benchmark/mobile-page-types/search-autocomplete)): per questo servono poche righe e un'azione vicina. La pagina occupa già tutto lo schermo; la barra di conferma deve restare in basso, senza coprire l'elemento a fuoco. Vanno provati NVDA, VoiceOver e TalkBack, perché non ho trovato test pubblicati su opzioni che aprono una pagina.

## Che cosa è provato e che cosa è giudizio

**Misurato.** Lo studio più vicino riguarda 32 studenti di storia dell'arte e circa 35.000 immagini museali. Per una ricerca semplice le preferenze erano pari (15 parola chiave, 16 filtri); per compiti basati su attributi i filtri vincevano **30 a 2 e 29 a 1** ([Yee et al., CHI 2003](https://flamenco.berkeley.edu/papers/flamenco-chi03.pdf)). Sostiene due strumenti per due compiti, ma i filtri non erano più veloci e la scala è molto maggiore della nostra. Il «troppa scelta» invece non giustifica da solo un limite: una meta-analisi trova un effetto medio quasi nullo e molto variabile ([Scheibehenne et al. 2010](https://abcwest.cogs.indiana.edu/pmwiki/pdf/scheibehenne.options.2010.pdf)), un'altra lo fa dipendere dal contesto ([Chernev et al. 2015](https://www.kellogg.northwestern.edu/faculty/research/detail/2015/when-product-assortment-leads-to-choice-overload-a-conceptual)).

**Osservato in test d'uso, per lo più e-commerce.** Baymard vede problemi oltre circa 10 suggerimenti su desktop e 8 su mobile ([Baymard](https://baymard.com/research-articles/autocomplete-design)). Il trasferimento a un editor è plausibile, non dimostrato.

**Linee guida.** SAP indica il combobox tra 13 e 200 opzioni e una finestra di selezione oltre le 200 ([OpenUI5](https://raw.githubusercontent.com/SAP/openui5/master/src/sap.m/src/sap/m/ComboBox.js)). Con circa 26 contenuti, quindi, **il volume non basta a giustificare la pagina**: la giustificano filtri e aggiunte multiple. Shopify consiglia un link come «Search for [query]» o «View all results» e di ripetere la ricerca nella pagina di arrivo ([Shopify](https://shopify.dev/docs/storefronts/themes/navigation-search/search/predictive-search-ux)).

**Prassi di prodotto.** Wanderlog mette «Add a place» in fondo alla lista e l'esplorazione altrove ([Wanderlog](https://wanderlog.com/blog/faq)). Salesforce passa da «Show more results» alla ricerca avanzata ([Salesforce](https://help.salesforce.com/s/articleView?id=sf.search_lookup_config_lex.htm&language=en_US&type=5)). Omeka S, il caso museale più vicino, offre ricerca, filtri e selezione multipla facoltativa in un drawer ([Omeka S](https://omeka.org/s/docs/user-manual/sites/site_pages/)). I prodotti sono stati letti in documentazione e codice, non provati. Nessuno di quelli esaminati documenta una pagina intera con ritorno al form, il che pesa a favore del drawer.

**Inferenza mia.** L'etichetta che cambia, la coppia opzione più link e la selezione multipla nella pagina sono una sintesi: nessun prodotto esaminato le combina così.

## Conclusione: prima il ritorno, poi l’azione

L'azione nella tendina è la parte facile; il suo valore dipende dalla destinazione. L'ordine sensato è: ripristino di bozza e copertina, ricerca estesa all'opera, nuova azione con testo trasportato, infine selezione multipla. La presentazione è domani, 22 dicembre: prima di allora toccherei al massimo i difetti confermati, perché il percorso attuale con «Aggiungi al tour» e «Torna al tour» è già dimostrabile.

Restano due decisioni. La prima è se gli autori scelgono davvero per difficoltà, durata o opera: basta osservarne tre o quattro con un compito «trova questo contenuto» e uno «trova qualcosa di facile sotto i 5 minuti». Se usano solo il nome, il combobox basta e la pagina può restare un link discreto. La seconda è se il ripristino si rivela fragile nei test: in quel caso passerei al drawer, a schermo intero sul telefono, mantenendo invariati campo, etichette e selezione multipla.
