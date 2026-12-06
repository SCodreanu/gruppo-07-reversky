package it.downfall.reversky.api.common.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.SQLException;

import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

/**
 * Lettura del nome del vincolo violato (API-73), senza database: le eccezioni sono costruite a mano come le passa
 * Spring dopo un {@code flush}. Il caso vero, su PostgreSQL, è nei test dei service con le richieste contemporanee.
 */
class ConstraintNamesTest {

	@Test
	@DisplayName("The constraint name is read from the Hibernate cause")
	void of_hibernateCause_returnsConstraintName() {
		DataIntegrityViolationException error = new DataIntegrityViolationException("duplicate",
			violation("uq_rarities_name"));

		assertThat(ConstraintNames.of(error)).contains("uq_rarities_name");
	}

	@Test
	@DisplayName("The Hibernate cause is found even when it is wrapped deeper")
	void of_wrappedHibernateCause_returnsConstraintName() {
		DataIntegrityViolationException error = new DataIntegrityViolationException("duplicate",
			new RuntimeException("wrapper", violation("uq_users_email")));

		assertThat(ConstraintNames.of(error)).contains("uq_users_email");
	}

	@Test
	@DisplayName("Without a constraint violation among the causes the result is empty: the caller rethrows")
	void of_otherCause_returnsEmpty() {
		DataIntegrityViolationException error = new DataIntegrityViolationException("other",
			new SQLException("value too long"));

		assertThat(ConstraintNames.of(error)).isEmpty();
	}

	@Test
	@DisplayName("A constraint violation without a name gives an empty result")
	void of_violationWithoutName_returnsEmpty() {
		DataIntegrityViolationException error = new DataIntegrityViolationException("duplicate", violation(null));

		assertThat(ConstraintNames.of(error)).isEmpty();
	}

	private static ConstraintViolationException violation(String constraintName) {
		return new ConstraintViolationException("duplicate key", new SQLException("duplicate key"), constraintName);
	}
}
