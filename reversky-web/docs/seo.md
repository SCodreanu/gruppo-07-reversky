# SEO

[`public-seo.ts`](../../reversky-web/src/lib/public-seo.ts) elenca le otto pagine pubbliche e centralizza i metadati. Ogni pagina ha titolo e descrizione propri. La Metadata API di Next produce canonical, Open Graph e Twitter Card. Le anteprime social usano [un JPEG da 1200 × 630](../../reversky-web/public/images/reversky-social.jpg).

`REVERSKY_PUBLIC_ORIGIN` fornisce l’origine HTTP(S) canonica e la `metadataBase`. Quando è valorizzata, la sitemap elenca gli URL pubblici assoluti e `robots.txt` annuncia la sitemap e blocca `/api/`. Per le pagine private e di autenticazione, il layout imposta `noindex, nofollow` e [la configurazione Next](../../reversky-web/next.config.ts) aggiunge `X-Robots-Tag`.

Se la variabile è vuota, gli header marcano tutte le route `noindex, nofollow`. I metadati omettono gli URL canonici e dell’immagine social. [`robots.ts`](../../reversky-web/src/app/robots.ts) usa `Disallow: /` e [`sitemap.ts`](../../reversky-web/src/app/sitemap.ts) restituisce un elenco vuoto.

[`StructuredData`](../../reversky-web/src/components/structured-data.tsx) rende JSON-LD sul server. La home emette `WebSite` quando è disponibile l’origine. About emette `Organization` per Downfall Digital Game Studio. Le FAQ generano `FAQPage` dalle stesse domande e risposte mostrate nella pagina.
