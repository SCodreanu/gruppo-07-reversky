package it.downfall.reversky.api.common.persistence;

import java.util.Optional;

import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;

public final class ConstraintNames {

    private ConstraintNames() {
    }

    /**
     * Nome del vincolo violato, se l'errore viene da un vincolo del database.
     *
     * @param e l'eccezione lanciata da Hibernate
     * @return il nome del vincolo, o Optional.empty() se non è un errore di vincolo conosciuto
     */
    public static Optional<String> of(DataIntegrityViolationException e) {
        Throwable cause = e.getCause();
        while (cause != null) {
            if (cause instanceof ConstraintViolationException cve) {
                return Optional.ofNullable(cve.getConstraintName());
            }
            cause = cause.getCause();
        }
        return Optional.empty();
    }
}