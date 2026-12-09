package it.downfall.reversky.api.mission.repository;

import java.time.Instant;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import it.downfall.reversky.api.mission.entity.MissionActivity;
import it.downfall.reversky.api.mission.entity.MissionActivityType;

/**
 * Attività dei giocatori: si aggiungono e si contano, mai modificate né cancellate.
 */
public interface MissionActivityRepository extends Repository<MissionActivity, Long> {

	public MissionActivity save(MissionActivity activity);

	public boolean existsByUserIdAndTypeAndDetail(Integer userId, MissionActivityType type, String detail);

	/** Righe di un tipo da {@code from} incluso a {@code to} escluso. */
	@Query("""
		SELECT count(a) FROM MissionActivity a
		WHERE a.userId = :userId AND a.type = :type AND a.occurredAt >= :from AND a.occurredAt < :to
		""")
	public long count(@Param("userId") Integer userId, @Param("type") MissionActivityType type,
			@Param("from") Instant from, @Param("to") Instant to);

	/** Valori diversi di {@code detail} di un tipo da {@code from} incluso a {@code to} escluso. */
	@Query("""
		SELECT count(DISTINCT a.detail) FROM MissionActivity a
		WHERE a.userId = :userId AND a.type = :type AND a.occurredAt >= :from AND a.occurredAt < :to
		""")
	public long countDistinctDetails(@Param("userId") Integer userId, @Param("type") MissionActivityType type,
			@Param("from") Instant from, @Param("to") Instant to);

	/** Carte diverse possedute adesso dal giocatore (DISTINCT_CARDS_OWNED). */
	@Query(value = "SELECT count(*) FROM collection_cards WHERE user_id = :userId", nativeQuery = true)
	public long countDistinctOwnedCards(@Param("userId") Integer userId);
}
