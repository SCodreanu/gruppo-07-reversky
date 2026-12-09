package it.downfall.reversky.api.mission.entity;

import org.hibernate.annotations.Immutable;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * Una missione del catalogo (tabella {@code missions}, docs/missioni). Solo in lettura: le scrive la migrazione
 * {@code V19}.
 */
@Entity
@Immutable
@Table(name = "missions")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Mission {

	@Id
	private Integer id;

	@Column(nullable = false)
	private String code;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false)
	private MissionPeriod period;

	@Column(nullable = false)
	private String name;

	@Column(nullable = false)
	private String description;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false)
	private MissionMetric metric;

	@Column(nullable = false)
	private Integer target;

	@Column(name = "reward_credits", nullable = false)
	private Integer rewardCredits;

	/** Pacchetto in premio; null se il premio è solo in crediti. */
	@Column(name = "reward_pack_id")
	private Integer rewardPackId;

	@Column(name = "reward_pack_quantity", nullable = false)
	private Integer rewardPackQuantity;

	@Column(name = "sorting_order", nullable = false)
	private Integer sortingOrder;

	@Column(name = "is_active", nullable = false)
	private boolean active;
}
