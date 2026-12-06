package it.downfall.reversky.api.common.persistence;

import java.util.Optional;

import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;

/**
 * Il nome del vincolo del database che ha fermato un salvataggio (API-73).
 * <p>
 * Serve quando due richieste contemporanee passano entrambe il controllo {@code existsBy...} e la seconda trova il
 * vincolo unico: se la tabella ne ha più di uno (rarità: nome e ordine; utenti: username ed email) il nome dice quale
 * 409 restituire, senza un'altra query.
 */
public final class ConstraintNames {

	private ConstraintNames() {
	}

	/**
	 * Nome del vincolo violato, se l'errore viene da un vincolo del database.
	 *
	 * @param e l'errore tradotto da Spring dopo un {@code flush}
	 * @return il nome del vincolo, o vuoto se tra le cause non c'è un errore di vincolo: chi chiama rilancia {@code e}
	 */
	public static Optional<String> of(DataIntegrityViolationException e) {
		Throwable cause = e.getCause();
		while (cause != null) {
			if (cause instanceof ConstraintViolationException violation) {
				return Optional.ofNullable(violation.getConstraintName());
			}
			cause = cause.getCause();
		}
		return Optional.empty();
	}
}
