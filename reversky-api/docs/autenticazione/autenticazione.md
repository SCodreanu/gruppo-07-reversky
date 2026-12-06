# Autenticazione e utenti

## Cosa fa

- Registrazione con accettazione di privacy e termini.
- Login con **access token JWT** (breve) + **refresh token** (lungo, salvato come hash).
- Logout, rinnovo del token, reset della password, verifica dell'email.
- Accesso e registrazione con **Google** tramite Firebase Authentication, e collegamento di Google a un account esistente.
- Due ruoli: `USER` e `ADMIN`.

Tabelle: `roles`, `users`, `refresh_tokens`, `password_reset_tokens`, `email_verification_tokens`, `inventories`.

## Ruoli

| `name` | Uso |
|---|---|
| `USER` | giocatore |
| `ADMIN` | backoffice |

- In Spring Security il ruolo diventa l'authority `ROLE_<name>`.
- Gli `ADMIN` si creano solo da migrazione o dal backoffice, mai dalla registrazione pubblica. Il primo `ADMIN` e gli utenti di test sono inseriti dalla migrazione dei dati di prova (task API-25, #95), che deve valorizzare anche `privacy_accepted_at` e `terms_accepted_at` e creare il loro `inventories`, con la riga `SIGNUP` in `credit_transactions` se hanno crediti.

## Registrazione

`POST /api/v1/auth/register`

```json
{
  "username": "pioggia_inversa",
  "email": "mario@example.com",
  "password": "UnaPasswordSicura1",
  "acceptPrivacy": true,
  "acceptTerms": true
}
```

Regole:
- `username`: 3–30 caratteri (lettere, numeri, `_`), **univoco**.
- `email`: formato valido, **univoca**.
- `password`: da 8 a 72 caratteri (72 è il limite di BCrypt), almeno una lettera e un numero; salvata solo come hash **BCrypt**.
- `acceptPrivacy` e `acceptTerms` devono essere `true`: si salvano `privacy_accepted_at` e `terms_accepted_at`.
- L'email viene normalizzata (spazi tolti, minuscolo) prima di salvarla e prima di ogni ricerca.

Nella **stessa transazione**:
1. crea l'utente con ruolo `USER`;
2. crea il suo `inventories` con i crediti di benvenuto e la riga `SIGNUP` in `credit_transactions` (vedi [crediti](../crediti/crediti.md)): il valore viene dal rule set attivo, e senza un rule set attivo la registrazione fallisce (`404 NO_ACTIVE_RULE_SET`) e l'utente non viene creato;
3. crea un token di verifica email e invia la mail.

Risposta `201 Created` senza corpo. Campi non validi → `400` con l'elenco dei campi in `errors`. Username o email già usati → `409 Conflict`, anche con due registrazioni contemporanee: i vincoli `uq_users_username` e `uq_users_email` diventano lo stesso `409` (API-73).

## Login

`POST /api/v1/auth/login`

```json
{ "email": "mario@example.com", "password": "UnaPasswordSicura1" }
```

Risposta `200 OK`:

```json
{
  "accessToken": "eyJhbGciOi...",
  "refreshToken": "q8Zk1...",
  "tokenType": "Bearer",
  "expiresIn": 900
}
```

- Email o password mancanti → `400`.
- Credenziali errate → `401` con messaggio generico ("Invalid credentials"), **senza dire** se è sbagliata l'email o la password.
- Utente con `is_enabled = false` → `403` ("Account disabled"), solo se la password è corretta.

## Accesso con Google

Il login con Google passa da **Firebase Authentication**, progetto `reversky-595e8`. Il frontend apre il popup di Google con l'SDK di Firebase, ottiene un **ID token Firebase** e lo manda all'API; l'API lo verifica e risponde con i soliti token di Reversky. Il token Firebase serve solo a questo scambio: la sessione resta quella di Reversky (access token + refresh token).

Configurazione: `reversky.firebase.project-id` (variabile `FIREBASE_PROJECT_ID`, predefinito `reversky-595e8`). Il project id non è un segreto. Se è vuoto l'applicazione non parte.

`GoogleTokenVerifier` controlla, come chiede Firebase:
- firma RS256 con le chiavi pubbliche di `securetoken@system.gserviceaccount.com`;
- `iss` = `https://securetoken.google.com/reversky-595e8` e `aud` = `reversky-595e8`;
- `exp` futuro, `iat` passato, `sub` (uid Firebase) non vuoto;
- `firebase.sign_in_provider` = `google.com`, `email_verified` = `true` ed `email` presente.

Qualsiasi errore → `401 AUTH_GOOGLE_TOKEN_INVALID`.

L'account si riconosce dall'**uid Firebase** (`users.google_uid`, univoco), non dall'email: l'email di Google può cambiare. Un'email già usata da un account senza Google **non si collega da sola**, altrimenti chi controlla quell'email su Google entrerebbe nell'account: l'utente entra con la password e collega Google dal profilo.

### Login con Google

`POST /api/v1/auth/google`

```json
{ "idToken": "eyJhbGciOiJSUzI1NiIs..." }
```

- Identità Google collegata a un account → `200 OK` con la stessa risposta del login.
- Nessun account con questo Google, ma uno con la sua email → `409 AUTH_GOOGLE_EMAIL_TAKEN`: il frontend chiede di entrare con la password e collegare Google.
- Nessun account → `404 AUTH_GOOGLE_ACCOUNT_NOT_FOUND`: il frontend passa alla registrazione con lo stesso token.
- Account disabilitato → `403 AUTH_ACCOUNT_DISABLED`.

### Registrazione con Google

`POST /api/v1/auth/google/register`

```json
{
  "idToken": "eyJhbGciOiJSUzI1NiIs...",
  "username": "pioggia_inversa",
  "acceptPrivacy": true,
  "acceptTerms": true
}
```

- `username`, `acceptPrivacy`, `acceptTerms`: stesse regole della registrazione; l'email è quella di Google, normalizzata.
- Nella stessa transazione crea l'utente **senza password**, con `google_uid` collegato ed **email già verificata** (Google l'ha verificata), e il suo inventario con i crediti di benvenuto. Non invia l'email di verifica.
- Risposta `201 Created` con access token e refresh token: l'utente è già dentro.
- Google già collegato a un account → `409 AUTH_GOOGLE_ACCOUNT_TAKEN`; username usato → `409 AUTH_USERNAME_TAKEN`; email usata → `409 AUTH_GOOGLE_EMAIL_TAKEN`. Gli stessi `409` anche con due registrazioni contemporanee (vincoli `uq_users_google_uid`, `uq_users_username`, `uq_users_email`, API-73).

### Collegare Google a un account esistente

`POST /api/v1/users/me/google` (utente autenticato), corpo `{ "idToken": "..." }`.

- Collega l'identità Google e risponde `200 OK` con il profilo (come `GET /users/me`). Da quel momento funziona anche `POST /auth/google`.
- Se l'email di Google è quella dell'account e non era ancora verificata, diventa verificata.
- Account con Google già collegato → `409 USER_GOOGLE_ALREADY_LINKED`; Google collegato a un altro account → `409 AUTH_GOOGLE_ACCOUNT_TAKEN`.

### Account senza password

- `users.password_hash` può essere `NULL` solo se c'è `google_uid` (vincolo `chk_users_auth_method`, `V18`).
- Il login con password di un account solo Google risponde `401 AUTH_INVALID_CREDENTIALS`, come una password errata.
- Per aggiungere una password si usa il reset (`/auth/password/forgot`): l'email è verificata, quindi il link arriva al proprietario.

## Token

| Token | Durata | Dove vive |
|---|---|---|
| Access token (JWT) | 15 minuti | solo nel client; mai salvato nel DB |
| Refresh token | 30 giorni | client + **hash** in `refresh_tokens` |

- JWT firmato HS256 con chiave da variabile d'ambiente (`reversky.security.jwt-secret=${JWT_SECRET}`, almeno 32 caratteri).
  Per comodità del team, in sviluppo `application.properties` e il `compose.yaml` principale hanno un valore di default: **va tolto prima del primo deploy**, così senza `JWT_SECRET` l'applicazione non parte.
- Contenuto del JWT: `sub` = id utente, `username`, `role`, `iat`, `exp`.
- I token salvati nel DB (refresh, reset, verifica) sono **hash SHA-256** del valore casuale: si cerca per hash, quindi non si usa BCrypt per loro.

```java
String rawToken = generateSecureToken();          // 32 byte casuali, Base64 URL
String tokenHash = sha256(rawToken);              // questo va nel database
```

### Rinnovo

`POST /api/v1/auth/refresh` con `{ "refreshToken": "..." }`
- cerca l'hash, controlla la scadenza;
- **rotazione**: elimina il vecchio refresh token e ne crea uno nuovo;
- restituisce un nuovo access token e un nuovo refresh token (`200`, stesso formato del login).

Errori:
- token inesistente, scaduto o già usato → `401` (`AUTH_REFRESH_TOKEN_INVALID`): il frontend riporta l'utente al login;
- account disabilitato nel frattempo → `403`.

Due rinnovi simultanei con lo stesso token: vince solo il primo. La cancellazione restituisce il numero di righe eliminate, e chi ne elimina 0 riceve `401`.

### Logout

`POST /api/v1/auth/logout` con `{ "refreshToken": "..." }` → elimina quel refresh token. `204`, anche se il token non esiste o è già stato eliminato.

L'access token già emesso resta valido fino alla scadenza (al massimo 15 minuti): il frontend lo deve semplicemente scartare.

## Reset della password

1. `POST /api/v1/auth/password/forgot` con `{ "email": "..." }`
   - risponde **sempre** `204`, anche se l'email non esiste (non rivela quali email sono registrate);
   - se l'utente esiste: elimina i suoi token di reset precedenti, ne crea uno nuovo (scadenza 30 minuti) e invia la mail con il link.
2. `POST /api/v1/auth/password/reset` con `{ "token": "...", "newPassword": "..." }`
   - `newPassword` segue le stesse regole della registrazione;
   - token valido e non scaduto → aggiorna la password, `204`;
   - elimina **tutti i token di reset** e **tutti i refresh token** dell'utente (logout ovunque);
   - token inesistente o scaduto → `400` (`AUTH_RESET_TOKEN_INVALID`).

Gli access token già emessi restano validi fino alla scadenza (al massimo 15 minuti). Funziona anche per un account disabilitato, che però al login riceve comunque `403`.

## Verifica dell'email

Il token di verifica scade dopo 24 ore.

`POST /api/v1/auth/email/verify` con `{ "token": "..." }`:
- token valido: imposta `users.email_verified_at` ed elimina i token di verifica dell'utente, `204`;
- token inesistente o scaduto → `400` (`AUTH_VERIFICATION_TOKEN_INVALID`).

`POST /api/v1/auth/email/resend`, senza corpo: invia un nuovo link all'utente del token.
- È l'unico endpoint di `/auth/**` che **richiede l'access token** (`Authorization: Bearer ...`): senza token → `401`.
- Il link precedente smette di funzionare. Risposta `204`.
- Email già verificata → `409` (`AUTH_EMAIL_ALREADY_VERIFIED`); utente non più esistente → `404`.

## Pulizia

`TokenCleanupJob` (`@Scheduled`, ogni giorno alle 3:00, ora del server) elimina i token scaduti dalle tre tabelle (gli indici su `expires_at` servono a questo) e scrive nel log quante righe ha cancellato per tabella.

## Chi sono io

Nei controller l'utente corrente si ricava dal token, mai dalla richiesta:

```java
@GetMapping("/me")
public ResponseEntity<UserResponse> me(@AuthenticationPrincipal Jwt jwt) {
	Integer userId = Integer.valueOf(jwt.getSubject());
	return ResponseEntity.ok(userService.getProfile(userId));
}
```

`GET /api/v1/users/me` restituisce:

```json
{
  "id": 42,
  "username": "pioggia_inversa",
  "email": "mario@example.com",
  "role": "USER",
  "emailVerified": false,
  "credits": 350
}
```

- `emailVerified` serve al frontend per mostrare l'avviso e il pulsante di reinvio della verifica.
- `credits` è il saldo dell'inventario, letto da `InventoryService` (vedi [crediti](../crediti/crediti.md)).
- Il service converte l'entità nel DTO dentro la propria transazione: il ruolo è `LAZY` e `spring.jpa.open-in-view=false`, quindi fuori dalla transazione non si può leggere.
- Token valido di un utente eliminato nel frattempo → `404` (`USER_NOT_FOUND`).

## Codici di errore

Il formato è quello di [api-rest](../api-rest/api-rest.md); il campo `code` vale:

| `code` | Status | Quando |
|---|---|---|
| `VALIDATION_FAILED` | `400` | campi della richiesta non validi (elenco in `errors`) |
| `AUTH_RESET_TOKEN_INVALID` | `400` | link di reset inesistente o scaduto |
| `AUTH_VERIFICATION_TOKEN_INVALID` | `400` | link di verifica inesistente o scaduto |
| `AUTH_REQUIRED` | `401` | access token mancante, scaduto o non valido |
| `AUTH_INVALID_CREDENTIALS` | `401` | email o password errate, o account solo Google |
| `AUTH_GOOGLE_TOKEN_INVALID` | `401` | ID token Firebase non valido, scaduto o non di un login Google |
| `AUTH_REFRESH_TOKEN_INVALID` | `401` | refresh token inesistente, scaduto o già usato |
| `AUTH_ACCOUNT_DISABLED` | `403` | account disabilitato |
| `ACCESS_DENIED` | `403` | ruolo insufficiente (es. `USER` su `/admin/**`) |
| `USER_NOT_FOUND` | `404` | l'utente del token non esiste più |
| `AUTH_GOOGLE_ACCOUNT_NOT_FOUND` | `404` | login con Google senza account: serve la registrazione |
| `AUTH_USERNAME_TAKEN` | `409` | username già usato |
| `AUTH_EMAIL_TAKEN` | `409` | email già usata |
| `AUTH_EMAIL_ALREADY_VERIFIED` | `409` | reinvio della verifica con email già verificata |
| `AUTH_GOOGLE_EMAIL_TAKEN` | `409` | l'email di Google è di un account senza Google: entrare con la password e collegarlo |
| `AUTH_GOOGLE_ACCOUNT_TAKEN` | `409` | l'account Google è già collegato a un utente |
| `USER_GOOGLE_ALREADY_LINKED` | `409` | l'utente ha già un account Google collegato |

## Endpoint pubblici e protetti

| Endpoint | Accesso |
|---|---|
| `/auth/**` | pubblico, tranne `/auth/email/resend` (utente autenticato) |
| `GET /cards/**`, `GET /packs`, `GET /factions`, `GET /rarities`, `GET /rules` | pubblico (servono anche alle pagine SEO); `GET /packs` con un token valido mostra anche `remainingPurchases` |
| `GET /images/**` | pubblico: illustrazioni delle carte, per i tag `<img>` del frontend (`API-14`) |
| Swagger (`/swagger-ui/**`, `/v3/api-docs/**`) | pubblico in tutti i profili (serve alla demo e alla verifica di `API-59`) |
| `/admin/**` | solo `ADMIN` |
| tutto il resto | utente autenticato |

La matrice di tutti gli endpoint, con l'accesso di ognuno, è controllata da `SecurityMatrixIT` (`API-58`): un endpoint nuovo senza la sua riga fa fallire il test.

**Token scaduto su un endpoint pubblico (`API-58`, deciso il 22 novembre):** sugli endpoint pubblici un access token scaduto, non valido o malformato nell'header `Authorization` si **ignora**, come se non ci fosse; un token valido si usa (es. `GET /packs`). Così il frontend può mandare sempre l'header, anche a `/auth/refresh` e `/auth/login` quando l'access token è già scaduto. Prima Spring Security rispondeva `401 AUTH_REQUIRED` anche lì, e il rinnovo non arrivava mai al controllo del refresh token (bug corretto, `PublicEndpointTokenIT`). Sugli endpoint protetti un token scaduto resta `401`.

## Configurazione di Spring Security (schema)

La configurazione completa è in `common/security/SecurityConfig.java`:

```java
http
	.csrf(csrf -> csrf.disable())                 // API stateless con token
	.sessionManagement(s -> s.sessionCreationPolicy(STATELESS))
	.authorizeHttpRequests(auth -> auth
		.requestMatchers(publicPaths()).permitAll()   // la tabella sopra, senza /auth/email/resend
		.requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
		.anyRequest().authenticated())
	.oauth2ResourceServer(o -> o
		.bearerTokenResolver(new PublicPathBearerTokenResolver(publicPaths(), jwtDecoder()))  // ignora i token scaduti sugli endpoint pubblici
		.jwt(...));                               // spring-boot-starter-oauth2-resource-server valida i JWT
```

- `publicPaths()` è un solo elenco usato sia dalle regole di accesso sia da `PublicPathBearerTokenResolver`, così le due liste non possono divergere.
- Il claim `role` del JWT diventa l'authority `ROLE_USER` / `ROLE_ADMIN`.
- I `401` e `403` dei filtri di sicurezza vengono inoltrati a `GlobalExceptionHandler`, quindi hanno lo stesso formato ProblemDetail di tutti gli altri errori. Il `401` ha anche l'header `WWW-Authenticate: Bearer`.
- CORS: le origini del frontend ammesse (es. `http://localhost:3000`) sono in `reversky.security.allowed-origins`.

## Swagger

In Swagger UI il pulsante **Authorize** accetta l'access token (solo il token, senza `Bearer `). Lo schema si chiama `bearerAuth` ed è dichiarato in `common/config/OpenApiConfig.java`; gli endpoint protetti lo richiamano con `@SecurityRequirement(name = OpenApiConfig.BEARER_AUTH)`, sul metodo (come `resend`) o sull'intero controller (come `UserController`).
