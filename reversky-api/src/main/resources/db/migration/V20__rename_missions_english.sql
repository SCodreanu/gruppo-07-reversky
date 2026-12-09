-- Nomi delle missioni in inglese, come il resto del portale (richiesta del 9 dicembre, docs/missioni).
-- Migrazione nuova perché V19 è già applicata nei database locali (AGENTS.md, regola 6). I codici non cambiano.
UPDATE missions SET name = v.name
FROM (VALUES
	('FIRST_CONTACT', 'First Contact'),
	('ANOTHER_RIFT', 'Another Rift'),
	('THE_SURVIVOR', 'The Survivor'),
	('SIGNS_OF_RESISTANCE', 'Signs of Resistance'),
	('REVERSE_DOORS', 'Doors of the Reverse'),
	('OPEN_ARCHIVE', 'Open Archive'),
	('PREPARATIONS', 'Preparations'),
	('FIRST_DISCOVERY', 'First Discovery'),
	('REVERSE_SURVIVOR', 'Survivor of the Reverse'),
	('RIFT_DOMINION', 'Dominion of the Rifts'),
	('FOUR_THEORIES', 'Four Theories'),
	('COLLECTOR', 'Collector'),
	('NEW_STRATEGY', 'New Strategy'),
	('THE_REGISTRY_REMEMBERS', 'The Registry Remembers'),
	('WELCOME_TO_THE_REVERSE', 'Welcome to the Reverse'),
	('FIRST_BLOOD', 'First Blood'),
	('NO_WAY_OUT', 'No Way Out'),
	('RIFT_EXPLORER', 'Rift Explorer'),
	('REVERSE_VETERAN', 'Veteran of the Reverse'),
	('REGISTRY_KEEPER', 'Keeper of the Registry'),
	('ANOMALY_COLLECTOR', 'Anomaly Collector'),
	('ENDLESS_RAIN', 'Endless Rain')
) AS v (code, name)
WHERE missions.code = v.code;
