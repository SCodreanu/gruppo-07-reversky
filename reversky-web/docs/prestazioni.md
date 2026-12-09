# Prestazioni

| Meccanismo | Comportamento |
| --- | --- |
| Immagini responsive | [`PublicHero`](../../reversky-web/src/components/public-hero.tsx) precarica il banner con `next/image`. La [landing](../../reversky-web/src/app/page.tsx) e i suoi componenti indicano le dimensioni previste con `sizes`. Durante la rotazione, [la mascotte](../../reversky-web/src/app/landing-mascot.tsx) rende al massimo tre pose alla volta. |
| Modelli a richiesta | Il [sigillo](../../reversky-web/src/components/reversky-seal.tsx) importa il visualizzatore quando si avvicina al viewport o quando viene richiesto. Con il risparmio dati evita il caricamento automatico e mostra il poster SVG. L’[atlante](../../reversky-web/src/app/lore/world-atlas.tsx) rimanda il caricamento delle carte 3D e mantiene il poster come alternativa. |
| Scene 3D | [`ArenaViewport`](../../reversky-web/src/components/battles/arena-viewport.tsx) importa la scena dell’Arena all’intersezione con il viewport e prevede un tavolo di riserva. [`PackFoil`](../../reversky-web/src/components/packs/pack-foil.tsx) importa la scena dell’involucro su richiesta e gestisce una modalità statica. |
| Paginazione | [`usePaged`](../../reversky-web/src/components/cards/use-paged.ts) attende 220 ms prima della richiesta, ignora risposte di filtri superati e mantiene visibile la pagina precedente durante l’aggiornamento. |
| Cache HTTP | Le richieste al BFF di gioco usano `no-store`. Il [proxy delle illustrazioni](../../reversky-web/src/app/images/cards/%5B...path%5D/route.ts) serve i file riusciti con cache pubblica di un giorno e direttiva `immutable`. Per i file mancanti usa 60 secondi. |
