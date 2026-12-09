package it.downfall.reversky.api.mission.entity;

import java.time.Instant;
import java.time.LocalDate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * Una missione di un giocatore in un periodo (tabella {@code user_missions}, docs/missioni). Una volta completata resta
 * completata fino alla fine del periodo, anche se il progresso poi scende.
 */
@Entity
@Table(name = "user_missions")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class UserMission {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Integer id;

	@Column(name = "user_id", nullable = false, updatable = false)
	private Integer userId;

	@Column(name = "mission_id", nullable = false, updatable = false)
	private Integer missionId;

	@Column(name = "period_start", nullable = false, updatable = false)
	private LocalDate periodStart;

	@Column(name = "completed_at")
	private Instant completedAt;

	@Column(name = "claimed_at")
	private Instant claimedAt;

	@Column(name = "created_at", nullable = false, updatable = false)
	private Instant createdAt;

	public UserMission(Integer userId, Integer missionId, LocalDate periodStart, Instant createdAt) {
		this.userId = userId;
		this.missionId = missionId;
		this.periodStart = periodStart;
		this.createdAt = createdAt;
	}

	public boolean isCompleted() {
		return completedAt != null;
	}

	public boolean isClaimed() {
		return claimedAt != null;
	}

	/** Segna la missione completata; non cambia niente se lo era già. */
	public void complete(Instant now) {
		if (completedAt == null) {
			completedAt = now;
		}
	}

	/**
	 * Segna il premio riscosso.
	 *
	 * @throws IllegalStateException se la missione non è completata o è già riscossa (errore di programmazione)
	 */
	public void claim(Instant now) {
		if (completedAt == null || claimedAt != null) {
			throw new IllegalStateException("User mission " + id + " cannot be claimed");
		}
		claimedAt = now;
	}
}
