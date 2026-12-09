package it.downfall.reversky.api.mission.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

import it.downfall.reversky.api.mission.entity.UserMission;

public interface UserMissionRepository extends JpaRepository<UserMission, Integer> {

	/** Le righe di un giocatore per alcuni inizi di periodo (oggi, il lunedì, 1970-01-01). */
	public List<UserMission> findAllByUserIdAndPeriodStartIn(Integer userId, List<LocalDate> periodStarts);

	/** Una riga del giocatore, bloccata per il riscatto. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("SELECT um FROM UserMission um WHERE um.id = :id AND um.userId = :userId")
	public Optional<UserMission> findMineForUpdate(@Param("id") Integer id, @Param("userId") Integer userId);
}
