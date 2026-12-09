# Architettura

Il frontend usa Next.js 16 con App Router, React 19, TypeScript e CSS Modules. Firebase gestisce l’accesso con Google nel browser. `@google/model-viewer` visualizza i modelli GLB del sito pubblico e Three.js disegna la scena dell’Arena e gli effetti 3D delle bustine.

| Percorso | Responsabilità |
| --- | --- |
| [`src/app/`](../../reversky-web/src/app) | Pagine, layout, metadati e Route Handler |
| [`src/components/`](../../reversky-web/src/components) | Componenti condivisi e interfacce delle singole funzionalità |
| [`src/lib/api/`](../../reversky-web/src/lib/api) | Client HTTP, sessione e tipi dei contratti Spring |
| [`src/lib/battle/`](../../reversky-web/src/lib/battle) | Costruzione della timeline dai dati della partita |
| [`public/`](../../reversky-web/public) | Asset statici, font, immagini e modelli |

## Rendering e confini

- Il [layout radice](../../reversky-web/src/app/layout.tsx) imposta la lingua `en`, importa gli stili globali e definisce i metadati predefiniti. App Router usa Server Components per impostazione predefinita. Le interazioni che richiedono stato, eventi, timer o API del browser sono nei componenti con `"use client"`.
- Le otto pagine del [sito pubblico](route.md) rendono il contenuto editoriale sul server. Le [regole attive](../../reversky-web/src/app/rules/active-rules.tsx) leggono regole e fazioni da Spring durante il rendering. La mascotte animata, il visualizzatore 3D e l’atlante sono interattivi sul client.
- Il browser chiama i Route Handler Next sulla stessa origine. Next fa da backend for frontend (BFF) verso Spring, che applica i permessi e coordina la simulazione con il motore. La [timeline frontend](../../reversky-web/src/lib/battle/timeline.ts) organizza lo svolgimento restituito dal server per la riproduzione.
- [`PortalPageFrame`](../../reversky-web/src/components/home/portal-page-frame.tsx) fornisce sessione, navigazione e footer a molte pagine del portale. `/home` usa il proprio `HomeDashboard`, mentre la partita e il replay usano `BattleStage`.
