package it.downfall.reversky.api.mission.entity;

import java.time.Instant;

import org.hibernate.annotations.Immutable;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * Un fatto del giocatore che fa avanzare le missioni (tabella {@code mission_activities}, docs/missioni). Le righe non
 * si modificano.
 */
@Entity
@Immutable
@Table(name = "mission_activities")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class MissionActivity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "user_id", nullable = false)
	private Integer userId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false)
	private MissionActivityType type;

	@Column(length = 100)
	private String detail;

	@Column(name = "occurred_at", nullable = false)
	private Instant occurredAt;

	public MissionActivity(Integer userId, MissionActivityType type, String detail, Instant occurredAt) {
		this.userId = userId;
		this.type = type;
		this.detail = detail;
		this.occurredAt = occurredAt;
	}
}
