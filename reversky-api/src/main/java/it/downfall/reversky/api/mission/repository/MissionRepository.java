package it.downfall.reversky.api.mission.repository;

import java.util.List;

import org.springframework.data.repository.Repository;

import it.downfall.reversky.api.mission.entity.Mission;
import it.downfall.reversky.api.mission.entity.MissionPeriod;

/**
 * Catalogo delle missioni, solo in lettura (migrazione {@code V19}).
 */
public interface MissionRepository extends Repository<Mission, Integer> {

	/** Le missioni attive di un periodo, nell'ordine di visualizzazione. */
	public List<Mission> findAllByPeriodAndActiveTrueOrderBySortingOrderAsc(MissionPeriod period);

	public List<Mission> findAllByIdIn(List<Integer> ids);
}
