# Reversky Engine

Motore di gioco di **Reversky**, il gioco di carte collezionabili del gruppo 07. Fa una cosa sola: **dati due mazzi, le regole della partita, i bonus di fazione e un seed, simula una partita completa** e restituisce il risultato con il log round per round.

È il componente Java **isolato e coperto da test JUnit** che chiede il brief: non ha database, non conosce utenti né crediti, e lo chiama solo il backend [`reversky-api`](../reversky-api), mai il frontend.

## Team

Sviluppato dal corso SWD:

- *Fatticcioni Tommaso* @tommasofatticcioni
- *Cistaro Alessandro* @acistar0
- *Consolato Antonino* @antoninoconsolato-its

L'elenco di tutto il gruppo è nel [README principale](../README.md).

## In numeri

| | |
|---|---|
| Test automatici | **684** in 65 classi, tutti verdi, in pochi secondi e senza Docker |
| Effetti delle carte | **92**, tutti quelli del catalogo, registrati e testati |
| Partite simulate per il bilanciamento | **40.000** a ogni lancio, tra mazzi casuali del catalogo, più le partite appaiate che misurano ogni effetto |
| Esempi calcolati a mano | **20** richieste (14 partite e 6 errori), con la risposta fotografata e controllata a ogni build |
| Endpoint | **1**: `POST /api/v1/simulations` |
| Dipendenze del `core` | **nessuna**: Java puro, senza Spring (controllato da un test) |

## Tecnologie

| Cosa | Scelta |
|---|---|
| Linguaggio | Java 25 |
| Framework | Spring Boot 4.1 (Web MVC e Validation), solo nello strato `web` |
| Documentazione REST | Swagger UI e OpenAPI con springdoc |
| Build | Gradle (wrapper incluso: non serve installarlo) |
| Test | JUnit 5, AssertJ, MockMvc |
| Database | **nessuno** |

## Come funziona

```
reversky-api ──POST /api/v1/simulations──▶ web (Spring): JSON → oggetti del core
                                              │
                                              ▼
                                     core.MatchSimulator (Java puro)
                                              │
reversky-api ◀──────── risultato e log ──── web (Spring): oggetti del core → JSON
```

Il codice ha due strati:

| Strato | Package | Cosa fa |
|---|---|---|
| `core` | `model`, `rules`, `simulation`, `effect`, `log`, `validation` | il gioco: carte, regole, round, effetti, log. **Non importa niente di Spring**: gira in un `main` o in un test JUnit |
| `web` | `web` | l'adattatore HTTP: controller, DTO, conversione verso il `core`, errori in formato ProblemDetail, Swagger |

Tre regole tengono il motore affidabile:

1. **Determinismo.** Stessi mazzi, stessi bonus e stesso seed danno **la stessa identica partita**, log compreso. La casualità viene solo dal `RandomGenerator` creato dal seed: il seed lo sceglie l'API, così nessun giocatore può influenzare il mescolamento, e una partita si può rigiocare (retry) o riprodurre per un bug.
2. **Nessun valore di gioco nel codice.** Punti vita, limite di round, fazioni e bonus di fazione arrivano **in ogni richiesta**, dal rule set attivo dell'API: si cambiano dal backoffice senza toccare l'engine.
3. **Senza stato.** L'engine non salva niente: si può riavviare in qualsiasi momento. Salvare il risultato è compito dell'API.

Dettagli in [architettura](docs/architettura/architettura.md).

## Le regole che simula

Il regolamento base del brief, con le carte speciali che il team ha aggiunto al gioco standard ([regole base](docs/regole-base/regole-base.md)):

1. **Preparazione.** Ogni mazzo si mescola con il seed e ogni giocatore pesca finché non mette in campo una creatura.
2. **Scontro.** Le due creature si colpiscono **contemporaneamente**: l'ATK di ognuna toglie DEF all'altra, con il bonus di fazione. I danni non si rigenerano.
3. **Esito del round.** Una creatura con DEF ≤ 0 muore. Se muore una sola, il suo proprietario perde tanti punti vita quanta è la DEF sotto zero; se muoiono entrambe nessuno perde punti vita; se non muore nessuna lo scontro continua con un nuovo round.
4. **Pescata.** Chi ha perso la creatura pesca la carta successiva.
5. **Fine della partita**, controllata dopo ogni round: punti vita a zero, nessuna creatura da schierare, limite di round. Se serve vince chi ha più punti vita, altrimenti è pareggio.

Le **carte speciali** cambiano gli scontri senza dare decisioni al giocatore ([carte](docs/carte/carte.md), [effetti](docs/effetti/effetti.md)):

| Tipo | Cosa fa |
|---|---|
| Creature con effetto | si attivano in momenti precisi del round: all'entrata, a inizio o fine round, quando sono ferite, quando uccidono, quando muoiono |
| Spell | si attivano appena pescate: danno alla creatura avversaria (`DAMAGE`), protezione alla prossima creatura (`SHIELD`), bonus alla prossima creatura rivelata (`BURN`) |
| Hidden | si mettono coperte e scattano più avanti o quando si verifica una condizione; una sola attiva alla volta per giocatore |
| Terreno | dà un bonus a tutte le creature della sua fazione in campo, anche dell'avversario; un nuovo Terreno sostituisce il precedente |
| Oggetto | resta accanto al mazzo e scatta una volta, sulla prima creatura del proprietario che ne soddisfa la condizione |

Le quattro fazioni sono in ciclo (Wound batte Dream, Dream batte Invitation, Invitation batte Archive, Archive batte Wound). Il bonus approvato è **+1 ATK** in ogni round a chi batte l'avversaria e **+1 DEF** una volta per scontro a chi è battuto ([fazioni](docs/fazioni/fazioni.md)).

Il log registra ogni evento della partita, dalla pescata alla morte di una creatura, con un messaggio in inglese che il frontend mostra al giocatore ([log della partita](docs/log-partita/log-partita.md)).

## Avvio

Serve **Java 25** (Eclipse Temurin); come installarlo è spiegato in [INSTALLAZIONE.md](../INSTALLAZIONE.md). Docker non serve.

```bash
./gradlew bootRun     # su Windows: gradlew.bat bootRun
```

L'engine risponde su `http://localhost:8081`. Si può avviare anche con lo script [`start-engine.bat`](../scripts/start-engine.bat), o insieme a tutto il backend con `docker compose up --build` dalla cartella principale (lì è raggiungibile solo dall'API).

### Provarlo

Con l'engine avviato la documentazione interattiva è su **`http://localhost:8081/swagger-ui.html`**: il primo esempio di Swagger è l'esempio `14`, con il bonus di fazione approvato, pronto da eseguire con **Try it out**.

Le richieste di [`examples/`](examples/README.md) si mandano anche da terminale:

```bash
curl -X POST http://localhost:8081/api/v1/simulations \
  -H "Content-Type: application/json" \
  -d @examples/08-partita-completa-seed-42.json
```

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:8081/api/v1/simulations `
  -ContentType "application/json" -InFile examples/08-partita-completa-seed-42.json
```

Oppure con il file [`simulazioni.http`](examples/simulazioni.http) da IntelliJ o VS Code. Altri comandi e problemi comuni: [guida allo sviluppo](docs/guida-sviluppo/guida-sviluppo.md).

## API REST

Un solo endpoint, `POST /api/v1/simulations`.

**Richiesta:** `seed`, `rules` (versione, punti vita iniziali, limite di round), `factions`, `factionBonuses` e i due giocatori, ognuno con il suo mazzo in ordine. Ogni carta ha tipo, fazioni, ATK, DEF ed eventuale codice dell'effetto.

**Risposta `200`:**

```json
{
  "result": "CHALLENGER_WIN",
  "endReason": "LIFE_POINTS_ZERO",
  "totalRounds": 37,
  "challenger": { "userId": 7,  "finalLifePoints": 9, "creaturesDefeated": 14 },
  "opponent":   { "userId": 12, "finalLifePoints": 0, "creaturesDefeated": 11 },
  "seed": 8812734650912,
  "rulesVersion": "1.0",
  "log": [ { "sequence": 1, "round": 0, "type": "MATCH_STARTED", "side": null, "data": { "startingLifePoints": 30 }, "message": "Match started" } ]
}
```

**Errori:** `400` in formato ProblemDetail, con un `code` stabile (`VALIDATION_FAILED`, `UNKNOWN_FACTION`, `INVALID_FACTION_BONUS`, `INVALID_CARD_FACTIONS`, `NO_CREATURES_IN_DECK`, `INVALID_STATS`, `MISSING_SUBTYPE`, `MISSING_EFFECT`, `UNKNOWN_EFFECT`). I controlli si fanno sempre nello stesso ordine, quindi lo stesso input dà sempre lo stesso errore. L'engine controlla solo che i dati siano coerenti: le regole del mazzo (numero di carte, copie, rarità) le verifica l'API.

Contratto completo in [api-engine](docs/api-engine/api-engine.md).

## Test

```bash
./gradlew test           # i 684 test, in pochi secondi
./gradlew build          # compila, esegue i test e crea il jar
./gradlew balanceTest    # simulazione di bilanciamento (lenta, a mano): report in docs/bilanciamento
./gradlew effectTest     # valore di ogni effetto a partite appaiate (lento, a mano)
```

Cosa coprono, al code freeze del 6 dicembre:

| Area | Test | Cosa controllano |
|---|---|---|
| Effetti (`core.effect`) | 252 | ogni effetto delle carte: quando scatta, cosa cambia, le interazioni tra effetti (annullati, copiati, rubati), il registro |
| Simulazione (`core.simulation`) | 121 | round, danni, morti dopo ogni fase, pescata, fine partita e il suo ordine, partite complete, casi limite |
| Modello (`core.model`) | 83 | carte, creature in gioco, scudi e modificatori, stato dei giocatori |
| Strato web (`web`) | 75 | JSON, validazione e codici d'errore, gli esempi calcolati a mano (`SimulationExamplesTest`), il contratto con l'API (`SimulationContractTest`), Swagger |
| Bilanciamento (`balance`) | 50 | gli strumenti delle simulazioni: mazzi casuali, statistiche, report |
| Validazione dell'input (`core.validation`) | 38 | ogni errore `400` e l'ordine dei controlli |
| Log (`core.log`) | 29 | eventi e messaggi del log della partita |
| Regole e fazioni (`core.rules`) | 16 | matrice dei bonus di fazione, valori del rule set |
| Supporto e isolamento | 20 | i mazzi di prova del catalogo, i valori del contratto, il `core` senza Spring, l'avvio dell'applicazione |

Alcune garanzie in più:

- **Esempi calcolati a mano.** Ogni richiesta di [`examples/`](examples/README.md) ha il risultato calcolato a mano in un CSV, e un test controlla che l'engine dia proprio quello.
- **Contratto con l'API.** Le risposte di tutti gli esempi sono fotografate in `examples/responses/`. L'engine deve restituirle identiche, log compreso, e l'API le legge con il suo client nel proprio test: un cambio di contratto fa fallire un test da una delle due parti.
- **Determinismo.** Lo stesso seed dà la stessa partita, un seed diverso un ordine diverso.
- **Bilanciamento.** `balanceTest` gioca 40.000 partite tra mazzi casuali del catalogo, con le regole del gioco. Fallisce se una partita dà errore, non finisce o non si ripete uguale con lo stesso seed. Il report segnala fazioni e scontri fuori dalle bande decise: 55–65% per chi ha il vantaggio di fazione, 45–55% negli altri casi. Nel report finale le fazioni stanno tra il 48,7% e il 51,2%, senza avvisi.

Strategia e dettagli in [test](docs/test/test.md); risultati del bilanciamento in [report di bilanciamento](docs/bilanciamento/report-bilanciamento.md).

## Documentazione

| Documento | Contenuto |
|---|---|
| [architettura](docs/architettura/architettura.md) | strati, isolamento del `core`, configurazione |
| [regole base](docs/regole-base/regole-base.md) | round, danni, pescata, fine della partita |
| [fazioni](docs/fazioni/fazioni.md) | le quattro fazioni e i loro bonus |
| [carte](docs/carte/carte.md) | tipi di carta e quando si attivano |
| [effetti](docs/effetti/effetti.md) e [catalogo degli effetti](docs/effetti/catalogo-effetti.md) | come funziona un effetto e l'elenco di tutti gli effetti |
| [mescolamento](docs/mescolamento/mescolamento.md) | seed e riproducibilità |
| [log della partita](docs/log-partita/log-partita.md) | eventi e messaggi del log |
| [api-engine](docs/api-engine/api-engine.md) | contratto REST con l'API |
| [test](docs/test/test.md) | strategia e copertura dei test, bilanciamento |
| [decisioni](docs/decisioni-aperte/decisioni-aperte.md) | tutte le decisioni di regolamento, con il perché |
| [guida allo sviluppo](docs/guida-sviluppo/guida-sviluppo.md) | avviare, chiamare e testare l'engine |
| [roadmap](docs/roadmap/roadmap.md) | piano di lavoro e stato |
| [presentazione](docs/presentazione/presentazione.md) | numeri, punti da raccontare e screenshot di Swagger per la presentazione finale |

Le regole per chi sviluppa (anche per gli agenti AI) sono in [AGENTS.md](AGENTS.md) e [CodingRequirements.md](CodingRequirements.md).
