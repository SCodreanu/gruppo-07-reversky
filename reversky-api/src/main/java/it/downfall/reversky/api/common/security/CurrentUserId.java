package it.downfall.reversky.api.common.security;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

import io.swagger.v3.oas.annotations.Parameter;

/**
 * Inietta l'id dell'utente autenticato (estratto dal {@code sub} del JWT) nel
 * parametro del controller.
 * <p>
 * Sostituisce la duplicazione di {@code Integer.valueOf(jwt.getSubject())} in
 * tutti i controller.
 * L'annotazione {@code @Parameter(hidden = true)} di Swagger evita che questo
 * parametro compaia
 * nella documentazione come campo da compilare.
 */
@Target(ElementType.PARAMETER)
@Retention(RetentionPolicy.RUNTIME)
@Parameter(hidden = true)
public @interface CurrentUserId {
}