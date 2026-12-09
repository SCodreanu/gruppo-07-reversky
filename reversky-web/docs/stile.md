# Stile

[`globals.css`](../../reversky-web/src/app/globals.css) definisce la palette scura e le proprietà personalizzate per sfondi, superfici, testo, accenti, bordi, spaziatura, dimensioni dei titoli e raggi. Dichiarazioni `@font-face` caricano da [`public/fonts/`](../../reversky-web/public/fonts) IM Fell English SC per `.display-type` e IBM Plex Mono per il resto dell’interfaccia. I font locali usano `font-display: swap`.

Le classi globali comprendono `.button`, `.button--quiet`, `.text-link`, `.text-input`, `.input-error` e `.notice`. Le pagine e i componenti usano file `*.module.css` per gli stili specifici. Le [carte](../../reversky-web/src/components/cards/cards.module.css) condividono griglia, toni di rarità e stile del dettaglio.

La navigazione usa [la testata del portale](../../reversky-web/src/components/home/dashboard-header.module.css) e [una barra inferiore su mobile](../../reversky-web/src/components/home/portal-mobile-nav.module.css). Le media query riducono i margini e riorganizzano griglie e colonne. I filtri usano anche container query per adattarsi allo spazio disponibile, compreso quello nella colonna del deck builder. I cursori personalizzati si applicano con puntatore fine, hover disponibile e colori forzati disattivati.
