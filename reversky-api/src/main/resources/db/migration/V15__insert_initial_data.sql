-- Dati iniziali del gioco (API-64, #134), decisi il 30 novembre. Sostituisce i seed di V9 (dati di riferimento),
-- V10 (inventari mancanti), V11 (catalogo), V12 (pacchetto base), V15 (tag delle fazioni) e V16 (bustine, solo sul
-- branch del frontend): i database esistenti vanno ricreati una volta (docs/database, "Dati iniziali").
-- Da qui si correggono dal backoffice o con una migrazione nuova, mai qui (regola 8 di AGENTS.md).
--
-- Rarità per sorting_order e fazioni per nome in tutto il file: mai id scritti a mano.

-- Le sei rarità del catalogo. Special (D-23, sorting_order 7) arriva con la prima carta speciale.
-- deck_limit (Q-02) e max_per_deck (Q-03) decisi il 30 novembre con i valori usati da tutte le simulazioni di
-- bilanciamento; Terreno e Oggetto contano tra le Rare nel massimo di 5.
INSERT INTO rarities (name, deck_limit, max_per_deck, sorting_order) VALUES
	('Common', 3, NULL, 1),
	('Uncommon', 2, NULL, 2),
	('Rare', 2, 5, 3),
	('Mythic', 1, 2, 4),
	('Legendary', 1, 2, 5),
	('Mutant', 1, 1, 6);

-- Le quattro fazioni nell'ordine degli esempi dell'engine: su un database vuoto ricevono gli id 1-4
-- (Wound 1, Invitation 2, Archive 3, Dream 4). Senza id espliciti, così la sequenza dell'identity resta allineata e il
-- primo POST /admin/factions riceve il 5. Gli emblemi sono le immagini del drive (seed-images, docs/backoffice);
-- descrizione vuota finché i DSG non danno il testo.
INSERT INTO factions (name, emblem_path) VALUES ('Theory of the Wound', 'factions/wound.webp');
INSERT INTO factions (name, emblem_path) VALUES ('Theory of the Invitation', 'factions/invitation.webp');
INSERT INTO factions (name, emblem_path) VALUES ('Theory of the Archive', 'factions/archive.webp');
INSERT INTO factions (name, emblem_path) VALUES ('Theory of the Dream', 'factions/dream.webp');

-- Bonus di fazione (D-04), approvato dai DSG il 30 novembre: +1 ATK in ogni round dello scontro a chi batte la fazione
-- avversaria, +1 DEF una volta per scontro a chi è battuto, contro chi lo batte. Nessuna riga per le coppie neutre
-- (Wound-Invitation, Archive-Dream). Il malus -1 del 4 novembre non c'è più. Report: reversky-engine,
-- docs/bilanciamento/report-30pv.md (scontri di vantaggio 57,1-61,8%).
INSERT INTO faction_bonuses (origin_faction_id, target_faction_id, atk_bonus, def_bonus)
SELECT origin.id, target.id, bonus.atk, bonus.def
FROM (VALUES
	('Theory of the Wound', 'Theory of the Dream', 1, 0),
	('Theory of the Invitation', 'Theory of the Archive', 1, 0),
	('Theory of the Archive', 'Theory of the Wound', 1, 0),
	('Theory of the Dream', 'Theory of the Invitation', 1, 0),
	('Theory of the Dream', 'Theory of the Wound', 0, 1),
	('Theory of the Archive', 'Theory of the Invitation', 0, 1),
	('Theory of the Wound', 'Theory of the Archive', 0, 1),
	('Theory of the Invitation', 'Theory of the Dream', 0, 1)
) AS bonus (origin_name, target_name, atk, def)
JOIN factions origin ON origin.name = bonus.origin_name
JOIN factions target ON target.name = bonus.target_name;

-- Rule set 1.0 attivo, con il mazzo da 30 (20 creature, 6 Spell, 2 Hidden, 1 Oggetto, 1 Terreno) e i massimi delle
-- Hidden per sottotipo (Q-24). Punti vita 30 (D-01, deciso il 22 novembre) e 75 round (D-02). Nessun autore: è il seed.
-- [DA CONFERMARE] crediti di benvenuto (Q-11) e ricompense delle classificate (Q-12): si decidono con il bilanciamento
-- delle missioni (Economia 2.0 dei DSG).
INSERT INTO rule_sets (
	version, is_active,
	starting_life_points, max_rounds,
	deck_size, deck_creatures, deck_spells, deck_hidden, deck_items, deck_terrains,
	max_hidden_survival, max_hidden_damage,
	signup_bonus, win_reward, draw_reward
) VALUES (
	'1.0', TRUE,
	30, 75,
	30, 20, 6, 2, 1, 1,
	2, 1,
	500, 30, 10
);

-- Tag delle quattro fazioni (API-13, #83): un tag per fazione, usato dai filtri per tag di carte e pacchetti
-- (API-12, API-21). Spell e Hidden non hanno fazione: questi tag non arrivano mai a loro (docs/pacchetti).
INSERT INTO tags (name) VALUES ('WOUND'), ('INVITATION'), ('ARCHIVE'), ('DREAM');

INSERT INTO faction_tags (faction_id, tag_id)
SELECT f.id, t.id
FROM factions f
JOIN (VALUES
	('Theory of the Wound', 'WOUND'),
	('Theory of the Invitation', 'INVITATION'),
	('Theory of the Archive', 'ARCHIVE'),
	('Theory of the Dream', 'DREAM')
) AS link (faction_name, tag_name) ON link.faction_name = f.name
JOIN tags t ON t.name = link.tag_name;

-- Catalogo iniziale di 120 carte: 92 Creature, 12 Spell, 8 Hidden, 4 Terreni e 4 Oggetti; dal 2 dicembre due creature
-- sono disattivate e tornano come versioni evento (sotto), quindi le originali attive sono 118. Statistiche ed effetti da
-- reversky-engine/docs/bilanciamento/catalogo-finale.csv (ENG-42, commit 2c6ec71), come la vecchia V11.
-- - Nomi inglesi (D-44) dal catalogo dei DSG e dalle illustrazioni definitive del 30 novembre, accorciati con la
--   revisione dei DSG del 2 dicembre: niente numero SCP e niente "The" in molte carte, The Preacher, Doppelganger.
--   The Rootbound Doppelganger si chiama Rootwraith, con statistiche ed effetto invariati. Gli image_path restano
--   quelli dei file in seed-images.
-- - Spell 4 DAMAGE, 4 SHIELD e 4 BURN dal 2 dicembre: Bottomless Feast è DAMAGE ed Endless Water è BURN, con gli
--   effetti nuovi dell'engine (stessi codici SCP_458 e SCP_109).
-- - Illustrazioni in seed-images/cards (WebP 600 px). The Index Maw e The Masked Bloom non hanno la loro: dal 2
--   dicembre sono disattivate e tornano come versioni evento (sotto).
-- - [DA CONFERMARE] effect_description ancora in italiano: la traduzione arriva nell'ultima settimana (D-44).
-- - Spell e Hidden non hanno rarità nel CSV: sono Rare e non contano nel max_per_deck (docs/mazzi).
-- - copy_limit e flavor_text vuoti; effect_code è quello dell'engine (tabella effects di V13).
INSERT INTO catalog_cards (rarity_id, faction_id, secondary_faction_id, name, type, subtype, effect_code, image_path,
	effect_description, atk, def) VALUES
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Squonk', 'CREATURE', NULL, NULL, 'cards/squonk.webp', NULL, 5, 12),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Will of the Wisp', 'CREATURE', NULL, NULL, 'cards/will-of-the-wisp.webp', NULL, 7, 7),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Ash Raven', 'CREATURE', NULL, NULL, 'cards/ash-raven.webp', NULL, 8, 6),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Shadowless Hound', 'CREATURE', NULL, NULL, 'cards/shadowless-hound.webp', NULL, 6, 9),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Limping Scarecrow', 'CREATURE', NULL, NULL, 'cards/limping-scarecrow.webp', NULL, 5, 12),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Coal Crawler', 'CREATURE', NULL, NULL, 'cards/the-coal-crawler.webp', NULL, 6, 9),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Mine Moths', 'CREATURE', NULL, NULL, 'cards/mine-moths.webp', NULL, 5, 12),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Wampus Cat', 'CREATURE', NULL, 'WAMPUS_CAT', 'cards/wampus-cat.webp', 'Sguardo della follia: all''entrata avv. −1 ATK finché resta in campo', 5, 11),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Hidebehind', 'CREATURE', NULL, 'HIDEBEHIND', 'cards/hidebehind.webp', 'previene 2 danni dal primo attacco di ogni creatura avversaria', 7, 5),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Silent Shepherd', 'CREATURE', NULL, 'SILENT_SHEPHERD', 'cards/the-silent-shepherd.webp', 'Custode del gregge: quando muore, la prossima creatura del proprietario entra con +2 DEF', 5, 11),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'White Stag', 'CREATURE', NULL, 'WHITE_STAG', 'cards/white-stag.webp', 'all''entrata avv. −1 DEF e −1 DEF alla prossima creatura avversaria che entra', 6, 8),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Nameless Caller', 'CREATURE', NULL, 'NAMELESS_CALLER', 'cards/the-nameless-caller.webp', 'Voci dei dispersi: all''entrata 1 danno all''avv. per ogni creatura avversaria già morta nella partita, massimo 3', 5, 10),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Footprint Collector', 'CREATURE', NULL, 'FOOTPRINT_GATHERER', 'cards/the-footprint-collector.webp', 'all''entrata +2 DEF finché resta in campo', 5, 11),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Spearfinger', 'CREATURE', NULL, 'SPEARFINGER', 'cards/spearfinger.webp', 'il primo attacco contro ogni nuova creatura avversaria fa +2', 6, 7),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Bell Witch', 'CREATURE', NULL, 'BELL_WITCH', 'cards/bell-witch.webp', 'Infestazione che resta: all''inizio del secondo round 2 danni all''avv., una volta; quando muore, la prossima creatura avversaria entra con −2 DEF', 5, 8),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'The Preacher', 'CREATURE', NULL, 'RAIN_PREACHER', 'cards/the-preacher-beneath-the-rain.webp', 'Sermone che cancella: all''entrata annulla l''effetto dell''avv. finché resta in campo; se non ha effetto, ha invece −2 ATK finché resta in campo', 5, 10),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Bloodless Hound', 'CREATURE', NULL, 'BLOODLESS_HOUND', 'cards/the-bloodless-hound.webp', 'Drenaggio senza sangue: dopo ogni suo attacco che infligge danni recupera metà dei danni inflitti (per difetto), senza superare la DEF all''entrata; dopo un''eliminazione recupera altri 4', 6, 6),
	((SELECT id FROM rarities WHERE sorting_order = 4), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Mothman', 'CREATURE', NULL, 'MOTHMAN', 'cards/mothman.webp', 'Disastro annunciato: all''entrata, e ogni volta che una creatura avversaria entra mentre Mothman è in campo, quella creatura subisce 3 danni', 5, 7),
	((SELECT id FROM rarities WHERE sorting_order = 4), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Bigfoot', 'CREATURE', NULL, 'BIGFOOT', 'cards/bigfoot.webp', 'Ammazzagiganti: contro Rare o superiori +4 ATK e 2 danni in meno da ogni loro attacco; contro Common e Uncommon +2 ATK', 5, 6),
	((SELECT id FROM rarities WHERE sorting_order = 4), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Thorned Matriarch', 'CREATURE', NULL, 'THORNED_MATRIARCH', 'cards/the-thorned-matriarch.webp', 'Offerta di rovi: all''inizio di ogni round, se la sua DEF è più alta di quella avversaria, sacrifica 2 DEF e infligge 6 danni all''avv.', 4, 12),
	((SELECT id FROM rarities WHERE sorting_order = 5), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Wendigo', 'CREATURE', NULL, 'WENDIGO', 'cards/wendigo.webp', 'Insaziabile: a fine round avv. −4 DEF più 1 per ogni nemica eliminata da Wendigo, massimo 7; ogni eliminazione fa recuperare 5 DEF, fino alla DEF all''entrata', 5, 7),
	((SELECT id FROM rarities WHERE sorting_order = 5), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Queen of Lost Paths', 'CREATURE', NULL, 'QUEEN_OF_LOST_PATHS', 'cards/the-queen-of-lost-paths.webp', 'Sentieri deviati: all''entrata e a ogni eliminazione guarda le prossime tre creature del mazzo avversario e manda quella di rarità più alta in fondo al mazzo (a parità, quella che verrebbe pescata prima); all''entrata anche avv. −2 DEF', 6, 10),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Eye Pods', 'CREATURE', NULL, NULL, 'cards/scp-131-eye-pods.webp', NULL, 5, 12),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Tickle Monster', 'CREATURE', NULL, NULL, 'cards/scp-999-tickle-monster.webp', NULL, 5, 12),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Here Be Dragons', 'CREATURE', NULL, NULL, 'cards/scp-1762-here-be-dragons.webp', NULL, 7, 7),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Archive Doll', 'CREATURE', NULL, NULL, 'cards/archive-doll.webp', NULL, 6, 9),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Eternal Cup', 'CREATURE', NULL, NULL, 'cards/eternal-cup.webp', NULL, 6, 9),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Nobody''s Stamp', 'CREATURE', NULL, NULL, 'cards/nobody-s-stamp.webp', NULL, 8, 5),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Red File Moth', 'CREATURE', NULL, NULL, 'cards/the-red-file-moth.webp', NULL, 5, 12),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Sculpture', 'CREATURE', NULL, 'SCP_173', 'cards/scp-173-the-sculpture.webp', 'all''entrata 2 danni all''avv.', 7, 6),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Shy Guy', 'CREATURE', NULL, 'SCP_096', 'cards/scp-096-shy-guy.webp', 'Il volto visto: la prima creatura avversaria che lo ferisce viene marchiata; +3 ATK contro quella creatura', 5, 10),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Plague Doctor', 'CREATURE', NULL, 'SCP_049', 'cards/scp-049-plague-doctor.webp', 'all''entrata avv. −2 ATK nel primo round e −1 nel secondo', 5, 10),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Name Collector', 'CREATURE', NULL, 'NAME_COLLECTOR', 'cards/the-name-collector.webp', 'all''entrata avv. −1 DEF e −1 DEF alla prossima creatura avversaria che entra', 5, 10),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Young Girl', 'CREATURE', NULL, 'SCP_053', 'cards/scp-053-the-young-girl.webp', 'Paranoia: all''entrata avv. −3 DEF; l''avv. ha +2 ATK nel primo round', 4, 12),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Too Spooky', 'CREATURE', NULL, 'SCP_2006', 'cards/scp-2006-too-spooky.webp', 'Imitazione: all''entrata, se l''ATK base dell''avv. è più alto del suo, prende quell''ATK base finché resta in campo', 5, 10),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'The Index Maw', 'CREATURE', NULL, 'INDEX_MAW', 'cards/the-index-maw.webp', 'all''entrata +2 DEF finché resta in campo', 8, 4),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Old Man', 'CREATURE', NULL, 'SCP_106', 'cards/scp-106-old-man.webp', 'Riflesso più forte: riflette 3 danni all''attaccante per ciascuno dei primi due attacchi subiti', 5, 9),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Reptile', 'CREATURE', NULL, 'SCP_682', 'cards/scp-682-reptile.webp', 'Adattamento: ogni attacco subito riduce di 3 i danni degli attacchi successivi, massimo −3 (quindi −3 a ogni attacco dopo il primo)', 5, 9),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'The Unspoken', 'CREATURE', NULL, 'SCP_2521', 'cards/scp-2521-the-unspoken.webp', 'Abilità rubata: all''entrata annulla l''effetto dell''avv. finché resta in campo; se l''avv. è Rare o inferiore, The Unspoken usa quell''effetto come proprio finché resta in campo', 5, 9),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Drowned Memory', 'CREATURE', NULL, 'DROWNED_MEMORY', 'cards/the-drowned-memory.webp', 'Memoria profonda: all''entrata +1 DEF per ogni creatura alleata già eliminata (massimo +4) e +1 ATK se sono almeno 3, finché resta in campo', 5, 7),
	((SELECT id FROM rarities WHERE sorting_order = 4), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Woodland Door', 'CREATURE', NULL, 'SCP_2317', 'cards/scp-2317-woodland-door.webp', 'quando muore, 4 danni all''avv. e +1 ATK alla prossima propria creatura', 6, 5),
	((SELECT id FROM rarities WHERE sorting_order = 4), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Anantashesha', 'CREATURE', NULL, 'SCP_3000', 'cards/scp-3000-anantashesha.webp', 'Pelle abissale: +2 ATK finché resta in campo; contro Rare o superiori subisce metà dei danni dai loro attacchi (per difetto)', 5, 7),
	((SELECT id FROM rarities WHERE sorting_order = 4), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Null Witness', 'CREATURE', NULL, 'NULL_WITNESS', 'cards/the-null-witness.webp', 'Protocollo di cancellazione: all''entrata 4 danni all''avv., che perde i suoi modificatori temporanei; il Terreno in gioco viene rimosso se l''ha pescato l''avversario. Resta in campo', 5, 8),
	((SELECT id FROM rarities WHERE sorting_order = 5), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Daybreak', 'CREATURE', NULL, 'SCP_001', 'cards/scp-001-daybreak.webp', 'Alba piena: all''entrata 4 danni, poi 4 danni a inizio round per i 3 round seguenti, alla creatura avversaria in campo in quel momento', 4, 6),
	((SELECT id FROM rarities WHERE sorting_order = 5), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Epicenter', 'CREATURE', NULL, 'SCP_3999', 'cards/scp-3999-epicenter.webp', 'Riscrittura della realtà: all''entrata e in ogni round dal suo 2° in campo l''avv. perde tutti i bonus ATK e DEF, da qualunque fonte, e torna ai valori base (i danni restano); ogni volta Epicenter ottiene +1 ATK, massimo +3', 4, 11),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Dullers', 'CREATURE', NULL, NULL, 'cards/dullers.webp', NULL, 6, 9),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Crawlers', 'CREATURE', NULL, NULL, 'cards/crawlers.webp', NULL, 6, 9),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Faceling', 'CREATURE', NULL, NULL, 'cards/faceling.webp', NULL, 7, 7),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Carpet Seeker', 'CREATURE', NULL, NULL, 'cards/carpet-seeker.webp', NULL, 6, 9),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Yellow Hum', 'CREATURE', NULL, NULL, 'cards/yellow-hum.webp', NULL, 8, 6),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Buttonless Elevator', 'CREATURE', NULL, NULL, 'cards/the-buttonless-elevator.webp', NULL, 5, 12),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Ceiling Dweller', 'CREATURE', NULL, NULL, 'cards/the-ceiling-dweller.webp', NULL, 5, 12),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Howlers', 'CREATURE', NULL, 'HOWLERS', 'cards/howlers.webp', 'all''entrata avv. −2 ATK nel primo round e −1 nel secondo', 6, 7),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Wretches', 'CREATURE', NULL, 'WRETCHES', 'cards/wretches.webp', 'Furia del ferito: la prima volta che viene ferito, +2 ATK finché resta in campo', 5, 9),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Faded Name Tag', 'CREATURE', NULL, 'FADED_TAG', 'cards/faded-name-tag.webp', 'all''entrata avv. −1 DEF e −1 DEF alla prossima creatura avversaria che entra', 7, 6),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Living Waiting Room', 'CREATURE', NULL, 'LIVING_WAITING_ROOM', 'cards/living-waiting-room.webp', 'previene 2 danni dal primo attacco di ogni creatura avversaria', 4, 14),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Gnawing Witness', 'CREATURE', NULL, 'GNAWING_WITNESS', 'cards/the-gnawing-witness.webp', 'all''entrata 2 danni all''avv.', 8, 5),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'The Exit Attendant', 'CREATURE', NULL, 'EXIT_CLERK', 'cards/the-exit-attendant.webp', 'Indicazioni cancellate: all''entrata l''avv. perde fino a 2 punti dei suoi bonus ATK finché resta in campo, compresi quelli che riceve dopo; se non ne ha, −1 ATK nel primo round', 6, 8),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Skin-Stealers', 'CREATURE', NULL, 'SKIN_STEALERS', 'cards/skin-stealers.webp', 'Pelle rubata: all''entrata ottiene DEF pari alla metà della DEF base avversaria (per difetto, massimo 4) finché resta in campo', 6, 6),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Doppelganger', 'CREATURE', NULL, 'SERVICE_DOUBLE', 'cards/the-shift-doppelganger.webp', 'Doppio turno: +3 ATK nei primi due round dopo l''entrata', 5, 7),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Building Director', 'CREATURE', NULL, 'BUILDING_DIRECTOR', 'cards/the-building-director.webp', 'Demolizione: all''entrata danni all''avv. pari al 40% della sua DEF base (per difetto, massimo 4)', 5, 9),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Room Zero Operator', 'CREATURE', NULL, 'ROOM_ZERO_OPERATOR', 'cards/the-room-zero-operator.webp', 'Linee incrociate: all''entrata, la prossima Hidden avversaria che si attiva funziona come se fosse del proprietario dell''Operatore', 5, 8),
	((SELECT id FROM rarities WHERE sorting_order = 4), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Hounds', 'CREATURE', NULL, 'HOUNDS', 'cards/hounds.webp', 'Odore del sangue: +4 ATK contro ogni creatura avversaria già ferita (DEF più bassa della sua DEF all''entrata)', 7, 6),
	((SELECT id FROM rarities WHERE sorting_order = 4), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Deathmoths', 'CREATURE', NULL, 'DEATHMOTHS', 'cards/deathmoths.webp', 'Divoratrici di luce: all''entrata avv. −2 ATK finché resta in campo e perde fino a 2 punti dei suoi bonus ATK, anche quelli ricevuti dopo', 5, 8),
	((SELECT id FROM rarities WHERE sorting_order = 4), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'The Caretaker', 'CREATURE', NULL, 'CROSSED_DOORS_KEEPER', 'cards/the-caretaker.webp', 'Inviolabile: gli effetti delle creature avversarie non lo colpiscono (niente danni da effetto, malus, annullamenti; gli attacchi sì); +2 ATK contro creature che hanno un effetto', 5, 8),
	((SELECT id FROM rarities WHERE sorting_order = 5), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Smiler', 'CREATURE', NULL, 'SMILER', 'cards/smiler.webp', 'Sorriso nel buio: per ogni round in cui sopravvive, +3 ATK (massimo +9) e l''avv. −3 ATK (massimo −6)', 4, 8),
	((SELECT id FROM rarities WHERE sorting_order = 5), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Hollow Wyrm', 'CREATURE', NULL, 'HOLLOW_WYRM', 'cards/the-hollow-wyrm.webp', 'Divoratore di Crepe: all''entrata inghiotte il Terreno in gioco, chiunque l''abbia pescato (scartato) e ottiene +3 ATK e +3 DEF finché resta in campo; un Terreno pescato mentre è in campo viene inghiottito allo stesso modo; senza Terreno all''entrata, 4 danni all''avv.', 5, 5),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Kasa-obake', 'CREATURE', NULL, NULL, 'cards/kasa-obake.webp', NULL, 6, 9),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Chōchin-obake', 'CREATURE', NULL, NULL, 'cards/chochin-obake.webp', NULL, 7, 7),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Zashiki-warashi', 'CREATURE', NULL, NULL, 'cards/zashiki-warashi.webp', NULL, 5, 12),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Kodama', 'CREATURE', NULL, NULL, 'cards/kodama.webp', NULL, 5, 12),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Temple Tanuki', 'CREATURE', NULL, NULL, 'cards/temple-tanuki.webp', NULL, 6, 9),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Bone Lantern', 'CREATURE', NULL, NULL, 'cards/the-bone-lantern.webp', NULL, 8, 5),
	((SELECT id FROM rarities WHERE sorting_order = 1), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Bride of Bells', 'CREATURE', NULL, NULL, 'cards/the-bride-of-bells.webp', NULL, 5, 12),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Kappa', 'CREATURE', NULL, 'KAPPA', 'cards/kappa.webp', '+3 ATK nel primo round', 7, 6),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Nurikabe', 'CREATURE', NULL, 'NURIKABE', 'cards/nurikabe.webp', 'previene 2 danni dal primo attacco di ogni creatura avversaria', 5, 10),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Noppera-bō', 'CREATURE', NULL, 'NOPPERA_BO', 'cards/noppera-bo.webp', 'all''entrata avv. −2 ATK nel primo round e −1 nel secondo', 5, 10),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Rokurokubi', 'CREATURE', NULL, 'ROKUROKUBI', 'cards/rokurokubi.webp', 'all''entrata avv. −1 DEF e −1 DEF alla prossima creatura avversaria che entra', 8, 4),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Threadbound Doll', 'CREATURE', NULL, 'THREADBOUND_DOLL', 'cards/the-threadbound-doll.webp', 'quando muore, 4 danni all''avv.', 7, 6),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Torii Shadow', 'CREATURE', NULL, 'TORII_SHADOW', 'cards/the-torii-shadow.webp', 'all''entrata +3 DEF se c''è il Terreno della Theory of the Dream, altrimenti +2, finché resta in campo', 4, 14),
	((SELECT id FROM rarities WHERE sorting_order = 2), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'The Masked Bloom', 'CREATURE', NULL, 'MASKED_BLOOM', 'cards/the-masked-bloom.webp', 'all''entrata avv. −2 ATK nel primo round e −1 nel secondo', 5, 10),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Yuki-onna', 'CREATURE', NULL, 'YUKI_ONNA', 'cards/yuki-onna.webp', 'Congelata: all''entrata l''avv. non attacca nel primo round (il suo attacco è 0)', 5, 8),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Jorōgumo', 'CREATURE', NULL, 'JOROGUMO', 'cards/jorogumo.webp', 'Doppia illusione: previene 3 danni da ciascuno dei primi due attacchi subiti', 5, 7),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Nure-onna', 'CREATURE', NULL, 'NURE_ONNA', 'cards/nure-onna.webp', 'Ogni vittima: una volta per ogni creatura avversaria, quando la sua DEF scende a metà o meno, 3 danni', 8, 5),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Face Collector', 'CREATURE', NULL, 'FACE_COLLECTOR', 'cards/the-face-collector.webp', 'Forza presa in prestito: ruba 2 ATK nel primo round e 1 ATK nel secondo (l''avv. ha il malus, Face Collector lo stesso bonus)', 5, 7),
	((SELECT id FROM rarities WHERE sorting_order = 4), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Baku', 'CREATURE', NULL, 'BAKU', 'cards/baku.webp', 'Divoratore di incubi: finché Baku è in campo, ogni volta che l''effetto di una creatura avversaria sta per attivarsi, Baku lo divora (non avviene) e ottiene +2 DEF', 5, 8),
	((SELECT id FROM rarities WHERE sorting_order = 4), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Unseen Matriarch', 'CREATURE', NULL, 'UNSEEN_MATRIARCH', 'cards/the-unseen-matriarch.webp', 'Velo spezzato: la prima volta che la sua DEF scende a metà o meno, l''avv. subisce danni pari alla DEF che ha perso (massimo 8) e −2 ATK finché resta in campo', 5, 8),
	((SELECT id FROM rarities WHERE sorting_order = 4), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Undying Blossom', 'CREATURE', NULL, 'UNDYING_BLOSSOM', 'cards/the-undying-blossom.webp', 'Maledizione cremisi: una volta, quando subirebbe un danno letale, resta con 4 DEF e perde i suoi bonus temporanei; l''avv. subisce 3 danni', 5, 5),
	((SELECT id FROM rarities WHERE sorting_order = 5), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Shuten-dōji', 'CREATURE', NULL, 'SHUTEN_DOJI', 'cards/shuten-doji.webp', 'dopo ogni danno DEF subito +6 ATK cumulativi, massimo +18', 4, 9),
	((SELECT id FROM rarities WHERE sorting_order = 5), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Kitsune', 'CREATURE', NULL, 'KITSUNE', 'cards/kitsune.webp', 'Mille forme: finché sono entrambe in campo copia l''effetto dell''avv. (l''avv. tiene il suo); se copia qualcosa, +3 DEF; sigilla inoltre fino a 3 punti di bonus ATK dell''avv. finché resta in campo', 5, 6),
	((SELECT id FROM rarities WHERE sorting_order = 6), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), 'Rootwraith', 'CREATURE', NULL, 'ROOTBOUND_DOPPELGANGER', 'cards/rootwraith.webp', 'Imboscata a ogni vittima: contro ogni creatura avversaria previene 3 danni dal suo primo attacco e le dà −2 ATK per i suoi due round seguenti', 5, 6),
	((SELECT id FROM rarities WHERE sorting_order = 6), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), 'Stitched Corridor', 'CREATURE', NULL, 'STITCHED_CORRIDOR', 'cards/the-stitched-corridor.webp', 'Battito per ogni vittima: contro ogni creatura avversaria, 2 danni quando entra (o quando entra il Corridor) e il suo primo attacco fa 3 danni in meno', 5, 6),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Reverse Bite', 'SPELL', 'DAMAGE', 'BITE_OF_REVERSE', 'cards/reverse-bite.webp', 'avv. −3 ATK', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Skin Fracture', 'SPELL', 'DAMAGE', 'SKIN_FRACTURE', 'cards/skin-fracture.webp', 'avv. −5 DEF', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Dissolution', 'SPELL', 'DAMAGE', 'DISSOLUTION', 'cards/dissolution.webp', 'avv. −2 ATK, −2 DEF', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Anchored Veil', 'SPELL', 'SHIELD', 'VEIL_OF_ANCHORED', 'cards/anchored-veil.webp', '+5 DEF', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Registry Pact', 'SPELL', 'SHIELD', 'REGISTRY_PACT', 'cards/registry-pact.webp', '+2 DEF, +1 ATK', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Rain Armor', 'SPELL', 'SHIELD', 'RAIN_ARMOR', 'cards/rain-armor.webp', '+2 ATK', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Emergency Pill', 'SPELL', 'SHIELD', 'SCP_500', 'cards/scp-500-emergency-pill.webp', 'la prossima creatura subisce 5 danni in meno dal primo danno di qualunque tipo (attacco o effetto)', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Endless Water', 'SPELL', 'BURN', 'SCP_109', 'cards/scp-109-endless-water.webp', 'Borraccia: se la carta rivelata è una creatura, entra con +1 ATK e +2 DEF e, una volta, quando scende a metà DEF o meno recupera 3 DEF (fino alla DEF all''entrata); altrimenti nulla', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Bottomless Feast', 'SPELL', 'DAMAGE', 'SCP_458', 'cards/scp-458-the-bottomless-feast.webp', 'Fette avvelenate: avv. −2 DEF, e −2 DEF alla prossima creatura avversaria che entra', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Rift Call', 'SPELL', 'BURN', 'CRACK_CALL', 'cards/rift-call.webp', 'se la carta rivelata è una creatura, entra con +2 ATK e +2 DEF; altrimenti nulla', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Reverse Fusion', 'SPELL', 'BURN', 'REVERSE_FUSION', 'cards/reverse-fusion.webp', 'se la carta rivelata è una creatura, entra con +2 ATK e +1 DEF; altrimenti la prossima creatura ottiene comunque +1 ATK', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Echo of the Forgotten', 'SPELL', 'BURN', 'FORGOTTEN_ECHO', 'cards/echo-of-the-forgotten.webp', 'se la carta rivelata è una creatura, entra con +2 ATK e +1 DEF; altrimenti la prossima creatura ottiene comunque +2 DEF', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Last Sanctuary', 'HIDDEN', 'SURVIVAL', 'LAST_SANCTUARY', 'cards/last-sanctuary.webp', 'propria creatura +5 DEF nello scontro corrente', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Survival Instinct', 'HIDDEN', 'SURVIVAL', 'SURVIVAL_INSTINCT', 'cards/survival-instinct.webp', '+2 ATK, +1 DEF nello scontro corrente', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Remnants of Reality', 'HIDDEN', 'SURVIVAL', 'REMNANTS_OF_REALITY', 'cards/remnants-of-reality.webp', 'con condizione: quando la propria creatura riceve una penalità, annulla fino a 5 punti di penalità (prima quella che l''ha attivata, poi quelle già presenti, in ordine), senza superare i valori di prima; i punti avanzati si perdono', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Unseen Exit', 'HIDDEN', 'SURVIVAL', 'UNSEEN_EXIT', 'cards/unseen-exit.webp', 'con condizione: quando un attacco avversario ucciderebbe la propria creatura, previene 5 danni (controllo al passo 3, dopo tutte le altre riduzioni)', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Hostile Presence', 'HIDDEN', 'DAMAGE', 'HOSTILE_PRESENCE', 'cards/hostile-presence.webp', 'avv. −5 ATK nel primo round dello scontro', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Echo Strike', 'HIDDEN', 'DAMAGE', 'ECHO_STRIKE', 'cards/echo-strike.webp', 'avv. −2 ATK nel primo round e −2 DEF', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Breaking Point', 'HIDDEN', 'DAMAGE', 'BREAKING_POINT', 'cards/breaking-point.webp', 'Spezzata: se l''avv. ha 7 DEF o meno, la sua DEF scende a 0 e muore, senza danni al giocatore; altrimenti −4 DEF', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), NULL, NULL, 'Static Interference', 'HIDDEN', 'DAMAGE', 'STATIC_INTERFERENCE', 'cards/static-interference.webp', 'senza condizione: sospende fino a 5 punti di bonus ATK dell''avv. per tutto lo scontro; se non ne ha, 5 danni all''avv.', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Echo Rift', 'TERRAIN', NULL, 'ECHO_RIFT', 'cards/echo-rift.webp', 'bonus base +1 ATK; Eco delle ferite: la prima volta che ogni creatura viene ferita in uno scontro, +1 ATK per il resto di quello scontro', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'Hollow Clearing', 'TERRAIN', NULL, 'HOLLOW_CLEARING', 'cards/hollow-clearing.webp', 'bonus base +2 DEF; Ogni penalità: ogni penalità DEF che ricevono è ridotta di 1', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Watching Rift', 'TERRAIN', NULL, 'WATCHING_RIFT', 'cards/watching-rift.webp', 'bonus base +1 ATK; la prima Spell DAMAGE subita da ogni creatura in uno scontro fa 1 punto in meno in totale (si toglie prima dalla DEF, poi dall''ATK)', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Devouring Abyss', 'TERRAIN', NULL, 'DEVOURING_ABYSS', 'cards/devouring-abyss.webp', 'bonus base +1 DEF; all''inizio di ogni scontro ogni creatura infligge 1 danno all''avv. (danno da effetto)', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Wound'), NULL, 'Denied Exit Badge', 'ITEM', NULL, 'DENIED_EXIT_BADGE', 'cards/denied-exit-badge.webp', 'Nessuna uscita: la prima volta che la creatura del proprietario morirebbe, per qualunque danno, resta con 1 DEF', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Invitation'), NULL, 'False Paths Compass', 'ITEM', NULL, 'FALSE_PATHS_COMPASS', 'cards/false-paths-compass.webp', 'Strada lunga: all''inizio del prossimo scontro, uno scudo di 2 DEF all''inizio di ognuno dei primi tre round (si rinnova, non si somma)', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Archive'), NULL, 'Sealed File Zero', 'ITEM', NULL, 'SEALED_FILE_ZERO', 'cards/sealed-file-zero.webp', 'Censurato: il primo effetto di creatura, Spell o Hidden avversaria che colpirebbe la creatura del proprietario viene annullato del tutto (non gli attacchi, non i Terreni)', NULL, NULL),
	((SELECT id FROM rarities WHERE sorting_order = 3), (SELECT id FROM factions WHERE name = 'Theory of the Dream'), NULL, 'Torii Bell', 'ITEM', NULL, 'TORII_BELL', 'cards/torii-bell.webp', 'Campana d''allarme: quando la prima Hidden nemica starebbe per attivarsi, viene annullata (scartata senza effetto)', NULL, NULL);

-- Versioni evento (revisione dei DSG, 2 dicembre): The Index Maw e The Masked Bloom escono dalle Uncommon del
-- catalogo e tornano solo come carte evento, The Last Gift (Natale) e The Thirteenth Bell (Capodanno). Sono varianti
-- (docs/backoffice, regola 8): stessa carta con un'altra illustrazione, i campi di gioco si copiano dall'originale.
-- - Le due originali restano, disattivate: servono alle varianti e non si pescano, non contano nella collezione e
--   non entrano nei mazzi. Il catalogo attivo ha 118 carte originali, 22 creature per fazione.
-- - Le varianti sono attive ma fuori dalle bustine normali (una bustina senza tag dà solo originali, docs/pacchetti):
--   si distribuiscono con una bustina evento che ha il loro tag.
-- - [DA CONFERMARE] image_path senza file (404) finché i DSG non mandano le illustrazioni evento.
UPDATE catalog_cards SET is_active = FALSE
WHERE name IN ('The Index Maw', 'The Masked Bloom') AND variant_of_id IS NULL;

INSERT INTO catalog_cards (rarity_id, faction_id, secondary_faction_id, name, type, subtype, effect_code, image_path,
	effect_description, atk, def, variant_of_id)
SELECT o.rarity_id, o.faction_id, o.secondary_faction_id, event.name, o.type, o.subtype, o.effect_code, event.image_path,
	o.effect_description, o.atk, o.def, o.id
FROM (VALUES
	('The Index Maw', 'The Last Gift', 'cards/the-last-gift.webp'),
	('The Masked Bloom', 'The Thirteenth Bell', 'cards/the-thirteenth-bell.webp')
) AS event (original, name, image_path)
JOIN catalog_cards o ON o.name = event.original AND o.variant_of_id IS NULL
ORDER BY event.name;

-- Le tre bustine del negozio dalla proposta DSG "Economia di gioco 2.0" (novembre 2026), come V16 del frontend.
-- [DA CONFERMARE] prezzi e probabilità: la proposta li dichiara "da validare". Lo slot flessibile è uno slot Rare che un
-- bonus può sostituire, e ogni rarità bonus si tira una volta per pacchetto (docs/pacchetti):
-- - Mini      300 crediti,  3 carte: 1 Common, 1 Uncommon, 1 Rare;  bonus Mythic 7%,  Legendary 2,5%, Mutant 0,5%.
-- - Standard  600 crediti,  7 carte: 3 Common, 2 Uncommon, 2 Rare;  bonus Mythic 10%, Legendary 5%,   Mutant 2,5%.
-- - Premium 1.200 crediti, 15 carte: 5 Common, 4 Uncommon, 6 Rare; i 3 slot flessibili indipendenti non si esprimono
--   ancora: bonus = probabilità di averne almeno uno nei 3 slot (Mythic 1 - 0,78^3 = 52,54%, Legendary
--   1 - 0,90^3 = 27,10%, Mutant 1 - 0,97^3 = 8,73%), al massimo una carta per rarità bonus.
-- Nessun pack_tags: escono tutte le carte attive e originali. Immagini segnaposto finché non ci sono le illustrazioni.

WITH pack AS (
	INSERT INTO packs (name, cost, purchase_limit, image_path, is_active)
	VALUES ('Mini', 300, NULL, 'packs/mini.webp', TRUE)
	RETURNING id
), slots AS (
	INSERT INTO pack_rarity_rules (pack_id, rarity_id, quantity)
	SELECT pack.id, r.id, slot.quantity
	FROM pack
	CROSS JOIN (VALUES (1, 1), (2, 1), (3, 1)) AS slot (sorting_order, quantity)
	JOIN rarities r ON r.sorting_order = slot.sorting_order
	RETURNING pack_id
)
INSERT INTO pack_bonus_rules (pack_id, rarity_id, probability_units)
SELECT pack.id, r.id, bonus.units
FROM pack
CROSS JOIN (VALUES (4, 700), (5, 250), (6, 50)) AS bonus (sorting_order, units)
JOIN rarities r ON r.sorting_order = bonus.sorting_order;

WITH pack AS (
	INSERT INTO packs (name, cost, purchase_limit, image_path, is_active)
	VALUES ('Standard', 600, NULL, 'packs/standard.webp', TRUE)
	RETURNING id
), slots AS (
	INSERT INTO pack_rarity_rules (pack_id, rarity_id, quantity)
	SELECT pack.id, r.id, slot.quantity
	FROM pack
	CROSS JOIN (VALUES (1, 3), (2, 2), (3, 2)) AS slot (sorting_order, quantity)
	JOIN rarities r ON r.sorting_order = slot.sorting_order
	RETURNING pack_id
)
INSERT INTO pack_bonus_rules (pack_id, rarity_id, probability_units)
SELECT pack.id, r.id, bonus.units
FROM pack
CROSS JOIN (VALUES (4, 1000), (5, 500), (6, 250)) AS bonus (sorting_order, units)
JOIN rarities r ON r.sorting_order = bonus.sorting_order;

WITH pack AS (
	INSERT INTO packs (name, cost, purchase_limit, image_path, is_active)
	VALUES ('Premium', 1200, NULL, 'packs/premium.webp', TRUE)
	RETURNING id
), slots AS (
	INSERT INTO pack_rarity_rules (pack_id, rarity_id, quantity)
	SELECT pack.id, r.id, slot.quantity
	FROM pack
	CROSS JOIN (VALUES (1, 5), (2, 4), (3, 6)) AS slot (sorting_order, quantity)
	JOIN rarities r ON r.sorting_order = slot.sorting_order
	RETURNING pack_id
)
INSERT INTO pack_bonus_rules (pack_id, rarity_id, probability_units)
SELECT pack.id, r.id, bonus.units
FROM pack
CROSS JOIN (VALUES (4, 5254), (5, 2710), (6, 873)) AS bonus (sorting_order, units)
JOIN rarities r ON r.sorting_order = bonus.sorting_order;
