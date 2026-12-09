package it.downfall.reversky.api.friendship.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import it.downfall.reversky.api.friendship.entity.Friendship;
import it.downfall.reversky.api.friendship.entity.FriendshipId;
import it.downfall.reversky.api.friendship.entity.FriendshipStatus;
import jakarta.persistence.LockModeType;

/**
 * Accesso alla tabella {@code friendships} (docs/amicizie).
 * <p>
 * I filtri su {@code status} usano un parametro di tipo {@link FriendshipStatus}, non un literal
 * {@code 'PENDING'}: il valore deve arrivare a PostgreSQL tipato come {@code friendship_status}.
 */
public interface FriendshipRepository extends JpaRepository<Friendship, FriendshipId> {

	/**
	 * Cerca la relazione tra due utenti, in qualunque direzione sia stata creata (docs/amicizie).
	 */
	@Query("""
		SELECT f FROM Friendship f
		WHERE (f.id.requesterId = :a AND f.id.recipientId = :b)
		   OR (f.id.requesterId = :b AND f.id.recipientId = :a)
		""")
	Optional<Friendship> findBetween(@Param("a") Integer a, @Param("b") Integer b);

	/**
	 * Come {@link #findBetween}, ma blocca la riga ({@code SELECT ... FOR UPDATE}) fino alla fine della
	 * transazione: accettare, rifiutare o ritirare la stessa richiesta nello stesso momento si mettono in fila.
	 */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("""
		SELECT f FROM Friendship f
		WHERE (f.id.requesterId = :a AND f.id.recipientId = :b)
		   OR (f.id.requesterId = :b AND f.id.recipientId = :a)
		""")
	Optional<Friendship> findBetweenForUpdate(@Param("a") Integer a, @Param("b") Integer b);

	/**
	 * Elimina la riga solo se è ancora nello stato indicato; restituisce le righe eliminate (0 o 1).
	 * Serve al ritiro di una richiesta: se nel frattempo è stata accettata, l'amicizia resta.
	 */
	@Modifying
	@Query("DELETE FROM Friendship f WHERE f.id = :id AND f.status = :status")
	int deleteWithStatus(@Param("id") FriendshipId id, @Param("status") FriendshipStatus status);

	/** Amici (ACCEPTED) di un utente, in qualsiasi direzione, dal più recente. */
	@Query("""
		SELECT f FROM Friendship f
		WHERE f.status = :status
		  AND (f.id.requesterId = :userId OR f.id.recipientId = :userId)
		ORDER BY f.createdAt DESC, f.id.requesterId, f.id.recipientId
		""")
	List<Friendship> findForUserWithStatus(
		@Param("status") FriendshipStatus status,
		@Param("userId") Integer userId);

	/** Richieste PENDING ricevute (dove l'utente è il recipient). */
	@Query("""
		SELECT f FROM Friendship f
		WHERE f.status = :status
		  AND f.id.recipientId = :userId
		ORDER BY f.createdAt DESC
		""")
	List<Friendship> findReceivedWithStatus(
		@Param("status") FriendshipStatus status,
		@Param("userId") Integer userId);

	/** Richieste PENDING inviate (dove l'utente è il requester). */
	@Query("""
		SELECT f FROM Friendship f
		WHERE f.status = :status
		  AND f.id.requesterId = :userId
		ORDER BY f.createdAt DESC
		""")
	List<Friendship> findSentWithStatus(
		@Param("status") FriendshipStatus status,
		@Param("userId") Integer userId);
}