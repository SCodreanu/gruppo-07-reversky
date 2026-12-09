package it.downfall.reversky.api.mission.service;

import java.time.ZoneId;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.constraints.NotNull;

/**
 * Configurazione tecnica delle missioni (docs/missioni): non è una regola di gioco.
 *
 * @param zone fuso del gioco: a mezzanotte di questo fuso cambiano le giornaliere, il lunedì le settimanali
 */
@Validated
@ConfigurationProperties(prefix = "reversky.missions")
public record MissionProperties(

	@NotNull
	ZoneId zone
) {
}
