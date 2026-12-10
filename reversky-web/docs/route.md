# Route

Le pagine sono in [`src/app/`](../../reversky-web/src/app). Le parentesi quadre indicano segmenti dinamici di App Router.

| Area | Route | Funzione |
| --- | --- | --- |
| Sito pubblico | `/`, `/lore`, `/rules` | Presentazione del gioco, mondo e Teorie, guida al gioco e regole attive |
| Informazioni | `/faq`, `/about`, `/glossary`, `/privacy`, `/terms` | FAQ, progetto, glossario, privacy e termini |
| Accesso | `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password` | Accesso, registrazione, verifica email e recupero password |
| Portale | `/home`, `/guide`, `/account`, `/notifications` | Home di gioco, guida al portale, impostazioni account e notifiche |
| Carte e acquisti | `/catalog`, `/collection`, `/shop`, `/inventory` | Catalogo, carte possedute, acquisto e apertura delle bustine |
| Missioni | `/missions` | Missioni giornaliere, settimanali e permanenti con riscossione dei premi |
| Mazzi | `/decks`, `/decks/new`, `/decks/[id]` | Elenco, creazione e modifica dei mazzi |
| Amicizie e scambi | `/friends`, `/trades`, `/trades/[id]` | Richieste di amicizia, proposte e dettaglio degli scambi |
| Arena | `/battles`, `/battles/history`, `/battles/[id]`, `/battles/[id]/play`, `/battles/[id]/replay` | Sfide e matchmaking, storico, esito, partita e replay |
| Backoffice | `/admin/cards`, `/admin/packs` | Gestione di carte e bustine per il ruolo `ADMIN` |
| Endpoint | `/api/auth/[...segments]`, `/api/game/[...path]`, `/images/cards/[...path]` | Sessione, proxy di gioco e proxy delle illustrazioni |
| Indicizzazione | `/robots.txt`, `/sitemap.xml` | Regole di scansione e URL pubblici |

`/catalog` appartiene al portale con sessione. Le letture anonime autorizzate dal BFF sono elencate nella [sezione API](api.md). Quando `PortalPageFrame` rileva una sessione assente, rimanda a `/login` con un parametro `next` per il percorso di ritorno. I componenti del backoffice controllano il ruolo nell’interfaccia e Spring autorizza le richieste amministrative.

App Router usa [`loading.tsx`](../../reversky-web/src/app/loading.tsx) per lo stato di caricamento, [`error.tsx`](../../reversky-web/src/app/error.tsx) per gli errori di rendering e [`not-found.tsx`](../../reversky-web/src/app/not-found.tsx) per la pagina 404.
