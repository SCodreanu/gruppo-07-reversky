package it.downfall.reversky.api.pack.repository;

import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import it.downfall.reversky.api.pack.entity.PackOpening;

public interface PackOpeningRepository extends JpaRepository<PackOpening, Integer> {

	/** Pacchetti di quel tipo già aperti dall'utente: contano nel limite di acquisto (docs/pacchetti). */
	public long countByUserIdAndPackId(Integer userId, Integer packId);

	/** Aperture dell'utente dalla più vecchia (usato dai test). */
	public List<PackOpening> findAllByUserIdOrderByIdAsc(Integer userId);

	/**
	 * Aperture nel periodo per ogni pacchetto, anche disattivato o mai aperto (con 0), in ordine di id, per
	 * GET /admin/stats (API-53). Il filtro sul periodo sta nella {@code on}, così il pacchetto resta anche senza
	 * aperture.
	 *
	 * @param from incluso
	 * @param to   escluso
	 */
	@Query("""
			select new it.downfall.reversky.api.pack.repository.PackOpeningCount(p.id, p.name, count(o.id))
			from Pack p
			left join PackOpening o on o.packId = p.id
				and o.createdAt >= :from
				and o.createdAt < :to
			group by p.id, p.name
			order by p.id
			""")
	public List<PackOpeningCount> countByPack(@Param("from") Instant from, @Param("to") Instant to);
}
