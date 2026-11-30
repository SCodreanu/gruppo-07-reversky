package it.downfall.reversky.api.support;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicLong;

import org.springframework.jdbc.core.JdbcTemplate;

import it.downfall.reversky.api.user.entity.User;

/**
 * Dati per i test di GET /admin/stats (API-53), con la data di creazione scelta dal test.
 * <p>
 * Le statistiche contano tutto il database, che i test condividono. Per non dipendere dagli altri test, ogni test
 * prende un'ora sua nel passato con {@link #newWindow()} e mette lì le sue righe: nessun altro test scrive in
 * quell'ora.
 * <p>
 * Come {@link TestFriends} non è un {@code @TestComponent}: si crea nel test con
 * {@code new TestStats(testUsers, jdbcTemplate)}, così Spring riusa lo stesso contesto. Partite, inviti e aperture si
 * scrivono con SQL perché servono solo le colonne che le statistiche leggono.
 */
public class TestStats {

	// Ore dal 2001 in poi, da un punto casuale: due esecuzioni insieme non scelgono la stessa ora
	private static final Instant BASE = Instant.parse("2001-01-01T00:00:00Z");
	private static final AtomicLong NEXT_HOUR = new AtomicLong(ThreadLocalRandom.current().nextLong(0, 100_000));

	private final TestUsers testUsers;
	private final JdbcTemplate jdbcTemplate;

	public TestStats(TestUsers testUsers, JdbcTemplate jdbcTemplate) {
		this.testUsers = testUsers;
		this.jdbcTemplate = jdbcTemplate;
	}

	/** Inizio di un'ora che usa solo il test che la chiede. */
	public static Instant newWindow() {
		return BASE.plus(NEXT_HOUR.getAndIncrement(), ChronoUnit.HOURS);
	}

	/** Giocatore (USER) registrato in quell'istante. */
	public User player(Instant createdAt) {
		return registeredAt(testUsers.create(), createdAt);
	}

	/** Admin registrato in quell'istante. */
	public User admin(Instant createdAt) {
		return registeredAt(testUsers.createAdmin(), createdAt);
	}

	/** Pacchetto nuovo, disattivato. */
	public Integer pack() {
		return jdbcTemplate.queryForObject(
			"INSERT INTO packs (name, cost, image_path) VALUES (?, 100, 'packs/test.webp') RETURNING id",
			Integer.class, "Stats pack " + TestUsers.uniqueSuffix());
	}

	/** Apertura del pacchetto in quell'istante, da un giocatore nuovo. */
	public void opening(Integer packId, Instant createdAt) {
		User user = testUsers.create();
		jdbcTemplate.update("INSERT INTO pack_openings (user_id, pack_id, cards, created_at) VALUES (?, ?, '[]'::jsonb, ?)",
			user.getId(), packId, Timestamp.from(createdAt));
	}

	/** Amichevole creata in quell'istante, giocata (con un risultato) oppure in attesa del retry. */
	public void friendly(boolean played, Instant createdAt) {
		User challenger = testUsers.create();
		User opponent = testUsers.create();

		Integer deckId = jdbcTemplate.queryForObject("INSERT INTO decks (user_id, name) VALUES (?, ?) RETURNING id",
			Integer.class, challenger.getId(), "Deck " + TestUsers.uniqueSuffix());
		UUID inviteId = UUID.randomUUID();
		jdbcTemplate.update("""
			INSERT INTO battle_invites (id, challenger_id, challenger_deck_id, opponent_id, status)
			VALUES (?, ?, ?, ?, 'ACCEPTED')
			""", inviteId, challenger.getId(), deckId, opponent.getId());

		jdbcTemplate.update("""
			INSERT INTO battles (id, mode, invite_id, challenger_id, opponent_id, result, rule_set_id,
				challenger_deck, opponent_deck, battle_stats, rounds_log, created_at)
			VALUES (?, 'FRIENDLY', ?, ?, ?, CAST(? AS battle_result), ?, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, ?)
			""", UUID.randomUUID(), inviteId, challenger.getId(), opponent.getId(), played ? "DRAW" : null, ruleSetId(),
			Timestamp.from(createdAt));
	}

	/** Classificata creata in quell'istante, giocata (con risultato ed Elo) oppure in attesa del retry. */
	public void ranked(boolean played, Instant createdAt) {
		User challenger = testUsers.create();
		User opponent = testUsers.create();
		Integer rating = played ? 1000 : null;
		Integer delta = played ? 0 : null;

		jdbcTemplate.update("""
			INSERT INTO battles (id, mode, challenger_id, opponent_id, result, rule_set_id,
				challenger_rating_before, challenger_rating_delta, opponent_rating_before, opponent_rating_delta,
				challenger_deck, opponent_deck, battle_stats, rounds_log, created_at)
			VALUES (?, 'RANKED', ?, ?, CAST(? AS battle_result), ?, ?, ?, ?, ?,
				'{}'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, ?)
			""", UUID.randomUUID(), challenger.getId(), opponent.getId(), played ? "DRAW" : null, ruleSetId(),
			rating, delta, rating, delta, Timestamp.from(createdAt));
	}

	private User registeredAt(User user, Instant createdAt) {
		jdbcTemplate.update("UPDATE users SET created_at = ? WHERE id = ?", Timestamp.from(createdAt), user.getId());
		return user;
	}

	private Integer ruleSetId() {
		return jdbcTemplate.queryForObject("SELECT MIN(id) FROM rule_sets", Integer.class);
	}
}
