package it.downfall.reversky.api.user.repository;

import java.time.Instant;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import it.downfall.reversky.api.user.entity.User;

/**
 * Accesso alla tabella {@code users}.
 */
public interface UserRepository extends JpaRepository<User, Integer>, JpaSpecificationExecutor<User> {

	// GET /admin/users mostra il ruolo di ogni utente: si carica con la stessa query, senza N+1
	@Override
	@EntityGraph(attributePaths = "role")
	Page<User> findAll(Specification<User> specification, Pageable pageable);

	// Il login ha subito bisogno del ruolo per costruire il JWT.
	@EntityGraph(attributePaths = "role")
	Optional<User> findByEmail(String email);

	// Usato dalle amicizie: POST /friends/requests riceve lo username, non l'id.
	Optional<User> findByUsername(String username);

	// Controlla che un utente esista dal suo username.
	boolean existsByUsername(String username);

	// Controlla che un utente esista dalla sua email.
	boolean existsByEmail(String email);

	// Ricerca per ID Google: usata dal login Google, ha bisogno del ruolo per il JWT.
	@EntityGraph(attributePaths = "role")
	Optional<User> findByGoogleUid(String googleUid);

	// Controlla che un'identità Google sia già collegata a un account.
	boolean existsByGoogleUid(String googleUid);

	/**
	 * Utenti con quel ruolo registrati nel periodo, per GET /admin/stats (API-53).
	 *
	 * @param from incluso
	 * @param to   escluso
	 */
	@Query("""
			select new it.downfall.reversky.api.user.repository.PlayerCounts(
				count(u),
				coalesce(sum(case when u.enabled = true then 1L else 0L end), 0L),
				coalesce(sum(case when u.emailVerifiedAt is not null then 1L else 0L end), 0L))
			from User u
			where u.role.name = :role
				and u.createdAt >= :from
				and u.createdAt < :to
			""")
	PlayerCounts countByRole(@Param("role") String role, @Param("from") Instant from, @Param("to") Instant to);
}
