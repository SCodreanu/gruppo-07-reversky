-- Mazzi iniziali e ricompensa di partita (deciso il 30 novembre, docs/mazzi "Mazzo iniziale" e docs/crediti).
-- Struttura nuova decisa insieme dopo la baseline; i valori si correggono dal backoffice o con una migrazione nuova.

-- 1. Ricompensa di partita (Economia 2.0 dei DSG): ogni classificata completata dà match_reward a entrambi i giocatori,
--    più win_reward a chi vince oppure draw_reward a entrambi. Riga BATTLE_PLAYED nel registro dei crediti.
--    PostgreSQL 12+ permette ADD VALUE dentro la transazione della migrazione, purché il valore non si usi qui.
ALTER TYPE credit_reason ADD VALUE 'BATTLE_PLAYED' BEFORE 'BATTLE_WIN';

ALTER TABLE rule_sets
	ADD COLUMN match_reward INTEGER NOT NULL DEFAULT 0,
	ADD CONSTRAINT chk_rule_sets_match_reward CHECK (match_reward >= 0);

-- [DA CONFERMARE] con il bilanciamento delle missioni: partita 15, vittoria +15, pareggio +0 (circa 670 crediti a
-- settimana per un giocatore regolare con le missioni)
UPDATE rule_sets SET match_reward = 15, win_reward = 15, draw_reward = 0 WHERE version = '1.0';

-- 2. Mazzi iniziali: ogni giocatore sceglie una volta la fazione e riceve 30 carte e un mazzo pronto.
CREATE TABLE starter_deck_cards (
	faction_id INTEGER NOT NULL REFERENCES factions (id),
	card_id INTEGER NOT NULL REFERENCES catalog_cards (id),
	quantity INTEGER NOT NULL,

	PRIMARY KEY (faction_id, card_id),
	CONSTRAINT chk_starter_deck_cards_quantity CHECK (quantity >= 1)
);

-- Una riga per utente: la chiave primaria impedisce un secondo mazzo iniziale anche con due richieste insieme
CREATE TABLE starter_deck_claims (
	user_id INTEGER PRIMARY KEY REFERENCES users (id),
	faction_id INTEGER NOT NULL REFERENCES factions (id),
	-- Il mazzo creato; resta la riga anche se il giocatore lo cancella
	deck_id INTEGER REFERENCES decks (id) ON DELETE SET NULL,
	claimed_at TIMESTAMPTZ NOT NULL
);

-- Contenuto (30 carte, valido per il rule set 1.0): 20 creature Common e Uncommon della fazione, il suo Terreno e il suo
-- Oggetto, e le stesse 6 Spell e 2 Hidden per tutti, tra le più deboli del loro tipo, così le bustine contano ancora.
-- Provati con l'engine il 30 novembre, uno contro l'altro (300 partite per posto): punteggio delle fazioni 47-54%.
INSERT INTO starter_deck_cards (faction_id, card_id, quantity)
SELECT f.id, c.id, deck.quantity
FROM (VALUES
	-- Theory of the Wound
	('Theory of the Wound', 'Dullers', 2),
	('Theory of the Wound', 'Crawlers', 2),
	('Theory of the Wound', 'Faceling', 2),
	('Theory of the Wound', 'Carpet Seeker', 2),
	('Theory of the Wound', 'Yellow Hum', 2),
	('Theory of the Wound', 'The Buttonless Elevator', 2),
	('Theory of the Wound', 'The Ceiling Dweller', 2),
	('Theory of the Wound', 'Howlers', 1),
	('Theory of the Wound', 'Wretches', 1),
	('Theory of the Wound', 'Faded Name Tag', 1),
	('Theory of the Wound', 'Living Waiting Room', 1),
	('Theory of the Wound', 'The Gnawing Witness', 1),
	('Theory of the Wound', 'The Exit Attendant', 1),
	('Theory of the Wound', 'Echo Rift', 1),
	('Theory of the Wound', 'Denied Exit Badge', 1),
	-- Theory of the Invitation
	('Theory of the Invitation', 'Squonk', 2),
	('Theory of the Invitation', 'Will of the Wisp', 2),
	('Theory of the Invitation', 'Ash Raven', 2),
	('Theory of the Invitation', 'Shadowless Hound', 2),
	('Theory of the Invitation', 'Limping Scarecrow', 2),
	('Theory of the Invitation', 'The Coal Crawler', 2),
	('Theory of the Invitation', 'Mine Moths', 2),
	('Theory of the Invitation', 'Wampus Cat', 1),
	('Theory of the Invitation', 'Hidebehind', 1),
	('Theory of the Invitation', 'The Silent Shepherd', 1),
	('Theory of the Invitation', 'White Stag', 1),
	('Theory of the Invitation', 'The Nameless Caller', 1),
	('Theory of the Invitation', 'The Footprint Collector', 1),
	('Theory of the Invitation', 'Hollow Clearing', 1),
	('Theory of the Invitation', 'False Paths Compass', 1),
	-- Theory of the Archive: più creature con molta DEF e due SCP-049 al posto di SCP-053, che la simulazione dava
	-- troppo debole con la composizione delle altre fazioni (41,9%)
	('Theory of the Archive', 'SCP-131 Eye Pods', 3),
	('Theory of the Archive', 'SCP-999 Tickle Monster', 2),
	('Theory of the Archive', 'SCP-1762 Here Be Dragons', 2),
	('Theory of the Archive', 'Archive Doll', 2),
	('Theory of the Archive', 'Eternal Cup', 2),
	('Theory of the Archive', 'Nobody''s Stamp', 1),
	('Theory of the Archive', 'The Red File Moth', 2),
	('Theory of the Archive', 'SCP-173 The Sculpture', 1),
	('Theory of the Archive', 'SCP-096 Shy Guy', 1),
	('Theory of the Archive', 'SCP-049 Plague Doctor', 2),
	('Theory of the Archive', 'The Name Collector', 1),
	('Theory of the Archive', 'SCP-2006 Too Spooky', 1),
	('Theory of the Archive', 'Watching Rift', 1),
	('Theory of the Archive', 'Sealed File Zero', 1),
	-- Theory of the Dream: due The Torii Shadow al posto di Rokurokubi
	('Theory of the Dream', 'Kasa-obake', 2),
	('Theory of the Dream', 'Chōchin-obake', 2),
	('Theory of the Dream', 'Zashiki-warashi', 2),
	('Theory of the Dream', 'Kodama', 2),
	('Theory of the Dream', 'Temple Tanuki', 2),
	('Theory of the Dream', 'The Bone Lantern', 2),
	('Theory of the Dream', 'The Bride of Bells', 2),
	('Theory of the Dream', 'Kappa', 1),
	('Theory of the Dream', 'Nurikabe', 1),
	('Theory of the Dream', 'Noppera-bō', 1),
	('Theory of the Dream', 'The Threadbound Doll', 1),
	('Theory of the Dream', 'The Torii Shadow', 2),
	('Theory of the Dream', 'Devouring Abyss', 1),
	('Theory of the Dream', 'Torii Bell', 1)
) AS deck (faction_name, card_name, quantity)
JOIN factions f ON f.name = deck.faction_name
JOIN catalog_cards c ON c.name = deck.card_name AND c.variant_of_id IS NULL;

-- Le 6 Spell e le 2 Hidden uguali per le quattro fazioni
INSERT INTO starter_deck_cards (faction_id, card_id, quantity)
SELECT f.id, c.id, 1
FROM factions f
CROSS JOIN catalog_cards c
WHERE f.name IN ('Theory of the Wound', 'Theory of the Invitation', 'Theory of the Archive', 'Theory of the Dream')
	AND c.variant_of_id IS NULL
	AND c.name IN ('Dissolution', 'Reverse Bite', 'Rain Armor', 'SCP-458 The Bottomless Feast', 'Reverse Fusion',
		'Echo of the Forgotten', 'Survival Instinct', 'Echo Strike');
