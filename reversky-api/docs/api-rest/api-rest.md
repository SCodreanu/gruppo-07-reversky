# Convenzioni REST

Regole comuni a tutti gli endpoint. Il frontend (WMD) si basa su queste convenzioni: non cambiarle senza avvisare.

## URL

- Prefisso: `/api/v1`.
- Risorse al **plurale**, in inglese, minuscolo, parole separate da `-`.
- Azioni che non sono CRUD: `POST` su un sotto-percorso con un verbo.

```
GET    /api/v1/decks              lista dei miei mazzi
POST   /api/v1/decks              crea un mazzo
GET    /api/v1/decks/{id}         dettaglio
PUT    /api/v1/decks/{id}         modifica
DELETE /api/v1/decks/{id}         elimina
POST   /api/v1/trades/{id}/accept azione su uno scambio
```

## Metodi e codici di stato

| Caso | Status |
|---|---|
| Lettura riuscita | `200 OK` |
| Creazione riuscita | `201 Created` |
| Azione senza contenuto da restituire (es. delete) | `204 No Content` |
| Dati della richiesta non validi (campi mancanti, formati) | `400 Bad Request` |
| Non autenticato / token non valido | `401 Unauthorized` |
| Autenticato ma senza permesso | `403 Forbidden` |
| Risorsa inesistente **o non visibile all'utente** | `404 Not Found` |
| Stato non compatibile (scambio già chiuso o fuori turno, invito già accettato) | `409 Conflict` |
| Regola di gioco violata (mazzo non valido, crediti insufficienti) | `422 Unprocessable Content` |
| Troppe richieste sugli endpoint di autenticazione (API-75), con l'intestazione `Retry-After` in secondi | `429 Too Many Requests` |
| Errore nostro previsto che il client non può risolvere (l'engine rifiuta i dati di una partita, `ENGINE_INPUT_REJECTED`, API-71); gli errori inattesi sono `INTERNAL_ERROR` | `500 Internal Server Error` |
| Engine non raggiungibile | `503 Service Unavailable` |

## Formato degli errori

Usiamo `ProblemDetail` di Spring (standard RFC 9457). Tutti gli errori hanno questa forma:

```json
{
  "type": "about:blank",
  "title": "Invalid deck",
  "status": 422,
  "detail": "The deck contains 3 copies of 'Hounds', maximum allowed: 1",
  "instance": "/api/v1/decks",
  "code": "DECK_INVALID",
  "errors": [
    { "field": "cards", "message": "Too many copies of 'Hounds' (3/1)" }
  ]
}
```

- `code`: codice stabile in inglese che il frontend può usare per tradurre o gestire il caso.
- `title` e `detail`: testo leggibile in inglese (il prodotto è English first).
- `errors`: presente solo per errori di validazione con più problemi.
- Quando il corpo è una lista (es. `PUT /admin/faction-bonuses`), `field` comincia con l'indice della riga: `[1].defBonus` per un campo della seconda riga, `[1]` per una riga `null`. Lo gestisce `GlobalExceptionHandler.handleHandlerMethodValidationException`, con lo stesso formato di `VALIDATION_FAILED`.

## Paginazione

Le liste che possono crescere (collezione, storico partite, scambi, audit) sono paginate:

```
GET /api/v1/battles?page=0&size=20
```

Risposta:

```json
{
  "content": [ ... ],
  "page": 0,
  "size": 20,
  "totalElements": 134,
  "totalPages": 7
}
```

- Le pagine partono da `0`. Senza `size` si ricevono 20 elementi; il massimo è 100, e una richiesta più grande riceve 100 elementi senza errore (`spring.data.web.pageable.*` in `application.properties`).
- Il parametro `sort` vale solo dove il documento della funzionalità lo prevede. Il catalogo carte (`GET /cards`, `GET /admin/cards`) ha un ordine fisso, per nome e poi per `id`, e ignora `sort`: una proprietà sconosciuta farebbe fallire la query con un `500`.
- Nel codice la risposta è `common/dto/PageResponse`: il controller riceve un `Pageable`, il repository restituisce una `Page` e il service la converte con `PageResponse.from(page.map(XxxResponse::from))`, dentro la propria transazione. Non si restituisce mai direttamente la `Page` di Spring Data.

## Formati dei dati

- JSON con campi in `camelCase`.
- Date in ISO-8601 UTC: `"2026-11-01T16:30:00Z"`.
- Enum come stringhe maiuscole: `"LEGENDARY"`, `"PENDING"`.
- Id numerici (`Integer`) oppure UUID come stringa, secondo la tabella (vedi [database](../database/database.md)).

## Autenticazione

Header su ogni richiesta protetta:

```
Authorization: Bearer <token>
```

Dettagli in [autenticazione](../autenticazione/autenticazione.md).

## Swagger / OpenAPI

Il brief richiede la documentazione Swagger. Si usa **springdoc-openapi** (già in `build.gradle`).

Ogni controller deve avere:

```java
@Tag(name = "Decks", description = "Deck creation and management")
@SecurityRequirement(name = OpenApiConfig.BEARER_AUTH)   // solo se gli endpoint richiedono il token
@RestController
@RequestMapping("/api/v1/decks")
public class DeckController {

	@Operation(summary = "Create a new deck",
			description = "Validates the deck against the game rules and saves it.")
	@ApiResponse(responseCode = "201", description = "Deck created")
	@ApiResponse(responseCode = "422", description = "The deck does not meet the constraints")
	@PostMapping
	public ResponseEntity<DeckResponse> create(@CurrentUserId Integer userId,
			@Valid @RequestBody CreateDeckRequest request) { ... }
}
```

L'utente corrente arriva con `@CurrentUserId` ([autenticazione](../autenticazione/autenticazione.md#chi-sono-io)), che è nascosto in Swagger: non serve un `@Parameter`. `OpenApiConfigIT` fallisce se un endpoint mostra `userId` o `adminId` come parametro in query.

## Elenco degli endpoint principali

| Area | Endpoint |
|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/password/forgot`, `/auth/password/reset`, `/auth/email/verify`, `/auth/email/resend`, `/auth/google`, `/auth/google/register` |
| Utente | `GET /users/me`, `POST /users/me/google`, `GET /users/{id}/collection` |
| Inventario | `GET /inventory`, `POST /inventory/packs/{packId}/open` |
| Carte | `GET /cards`, `GET /cards/{id}`, `GET /rarities`, `GET /factions` |
| Regole | `GET /rules` (rule set attivo e bonus di fazione correnti in `factionBonuses`, per la pagina del regolamento) |
| Pacchetti | `GET /packs`, `POST /packs/{id}/purchase` |
| Collezione | `GET /collection`, `GET /collection/summary` |
| Mazzi | `GET/POST /decks`, `GET/PUT/DELETE /decks/{id}`, `POST /decks/validate`, `GET /decks/rules` |
| Mazzo iniziale | `GET /starter-decks`, `POST /starter-decks/{factionId}/claim` (una volta per account) |
| Amicizie | `GET /friends`, `GET/POST /friends/requests`, `POST /friends/requests/{requesterId}/accept`, `/reject`, `DELETE /friends/{userId}` |
| Scambi | `GET/POST /trades`, `GET /trades/{id}`, `POST /trades/{id}/counter`, `/accept`, `/reject` |
| Sfide | `GET/POST /battle-invites`, `POST /battle-invites/{id}/accept`, `/reject`, `DELETE /battle-invites/{id}`, `GET /battles`, `GET /battles/{id}`, `POST /battles/{id}/retry` |
| Classificate | `GET/POST/DELETE /matchmaking/queue`, `GET /rankings/me` (rating e statistiche; nessuna classifica pubblica, Q-10) |
| Notifiche | `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/{id}/read`, `POST /notifications/read-all`, `GET /notifications/stream` (SSE) |
| Backoffice | `/admin/cards/**`, `/admin/rarities`, `/admin/factions`, `/admin/faction-bonuses`, `/admin/effects`, `/admin/rule-sets/**`, `/admin/tags`, `/admin/packs/**`, `/admin/users/**`, `/admin/audit-logs`, `/admin/stats` |

(tutti con prefisso `/api/v1`; le illustrazioni sono su `GET /images/**`, fuori da `/api/v1` e da Swagger)

Sono 98 operazioni, tutte in Swagger UI con le risposte e gli errori; quelle protette mostrano il lucchetto del Bearer token (verifica finale API-59, #129). `OpenApiConfigIT` lo controlla a ogni build: ogni operazione ha tag, `summary`, `description`, una risposta `2xx` e i parametri descritti; chi documenta `401` mostra il Bearer token (tranne login, rinnovo e Google, dove il `401` riguarda le credenziali) e viceversa; gli endpoint `/admin/**` documentano anche `403`.
