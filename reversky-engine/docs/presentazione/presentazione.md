# Materiale per la presentazione finale

Materiale sul motore di gioco per la presentazione del **10 dicembre 2026** (`ENG-31`). I numeri sono quelli del code freeze del 6 dicembre. La partita dimostrativa e la prova generale sono un lavoro a parte (`ENG-32`).

## Il messaggio in una frase

Il motore è un componente Java **isolato**, **deterministico** e **coperto da 684 test**: riceve due mazzi, le regole e un seed, e restituisce la partita round per round.

## In numeri

| | |
|---|---|
| Test automatici | **684**, in 65 classi, tutti verdi, in pochi secondi e senza Docker |
| Effetti delle carte | **92**, tutti quelli del catalogo, ognuno con i suoi test |
| Partite simulate per il bilanciamento | **40.000** a ogni lancio di `balanceTest`, tra mazzi casuali del catalogo |
| Esempi con il risultato calcolato a mano | **20** (14 partite e 6 errori), controllati a ogni build |
| Endpoint | **1**, `POST /api/v1/simulations` |
| Classi Spring nel `core` | **0**, controllato da un test |

## Punti da raccontare

1. **Isolato, come chiede il brief.** Il `core` è Java puro e non sa niente di Spring, database o utenti; lo strato `web` lo espone via HTTP. L'API è l'unico cliente.
2. **Deterministico.** Lo stesso seed dà la stessa partita, log compreso. Il seed lo sceglie il server, quindi nessun giocatore può influenzare il mescolamento, e una partita si può rigiocare o riprodurre per un bug.
3. **Nessun valore di gioco nel codice.** Punti vita, limite di round, fazioni e bonus arrivano in ogni richiesta, dal rule set attivo dell'API: il backoffice cambia il bilanciamento senza toccare l'engine.
4. **Testato a ogni livello:**
   - una regola alla volta, e ogni effetto per conto suo;
   - partite complete;
   - JSON ed errori;
   - gli esempi calcolati a mano;
   - il contratto con l'API, da entrambe le parti.
5. **Bilanciato con i dati.** `balanceTest` gioca 40.000 partite tra mazzi casuali. Le fazioni stanno tra il 48,7% e il 51,2%. Con i valori presentati al cliente (+2 e −1 ATK) la fazione favorita vinceva il 99,8–100% delle partite; con il bonus approvato (+1 ATK contro +1 DEF) e le statistiche ritarate vince il 57–62%, dentro la banda voluta del 55–65%.

## Test: cosa coprono

| Area | Test |
|---|---|
| Effetti delle carte | 252 |
| Simulazione: round, danni, fine partita, casi limite | 121 |
| Modello: carte, creature in gioco, scudi | 83 |
| Strato web: JSON, errori, esempi, contratto con l'API, Swagger | 75 |
| Strumenti del bilanciamento | 50 |
| Validazione dell'input | 38 |
| Log della partita | 29 |
| Regole e bonus di fazione | 16 |
| Supporto, isolamento del `core`, avvio | 20 |
| **Totale** | **684** |

Dettagli in [test](../test/test.md).

## Screenshot di Swagger

Swagger UI dell'engine (`http://localhost:8081/swagger-ui.html`), con l'esempio del bonus di fazione approvato eseguito con **Try it out**.

**Panoramica:** un solo endpoint e gli schemi di richiesta e risposta.

![Swagger: panoramica](swagger-1-panoramica.png)

**Richiesta:** regole, fazioni, bonus e i due mazzi, con gli esempi pronti nel menu.

![Swagger: richiesta](swagger-2-richiesta.png)

**Risposta:** risultato, motivo di fine, punti vita finali e il log, che inizia con `MATCH_STARTED`.

![Swagger: risposta](swagger-3-risposta.png)

Per rifarli: `gradlew.bat bootRun` dalla cartella `reversky-engine`, poi apri l'indirizzo di Swagger. Apri `POST /api/v1/simulations`, premi **Try it out** e poi **Execute**.
