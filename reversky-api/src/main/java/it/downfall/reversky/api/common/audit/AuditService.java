package it.downfall.reversky.api.common.audit;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.TemporalAccessor;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import it.downfall.reversky.api.common.dto.PageResponse;
import it.downfall.reversky.api.user.entity.User;
import it.downfall.reversky.api.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;

/**
 * Registro delle azioni del backoffice ({@code audit_logs}, docs/backoffice, "Audit", API-51).
 * <p>
 * {@link #record} scrive la riga dentro la transazione dell'azione ({@link Propagation#MANDATORY}): se l'azione
 * fallisce non resta nulla, e chiamarlo fuori da una transazione è un errore. Le righe non si modificano né si
 * cancellano, quindi i valori non devono mai contenere dati sensibili: una chiave che contiene {@code password},
 * {@code hash} o {@code token} (maiuscole comprese, a qualunque profondità) fa fallire l'azione intera.
 */
@Service
@RequiredArgsConstructor
public class AuditService {

	/** Parti di una chiave che non può stare in {@code old_values} o {@code new_values}. */
	private static final List<String> FORBIDDEN_KEY_PARTS = List.of("password", "hash", "token");

	private static final int MAX_ENTITY_ID_LENGTH = 100;

	// L'id segue l'ordine di scrittura: dalla riga più recente
	private static final Sort AUDIT_ORDER = Sort.by(Sort.Direction.DESC, "id");

	private final AuditLogRepository auditLogRepository;
	private final UserRepository userRepository;
	private final Clock clock;

	/**
	 * Registra un'azione del backoffice su un'entità con chiave intera.
	 *
	 * @see #record(Integer, AuditAction, String, Map, Map)
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public void record(Integer adminId, AuditAction action, Integer entityId, Map<String, ?> oldValues,
			Map<String, ?> newValues) {
		record(adminId, action, String.valueOf(Objects.requireNonNull(entityId, "entityId")), oldValues, newValues);
	}

	/**
	 * Registra un'azione del backoffice, dentro la transazione dell'azione stessa.
	 * <p>
	 * I valori vanno scritti con i soli campi cambiati. Enum, date e UUID diventano testo; mappe e liste si copiano,
	 * così una modifica successiva dell'oggetto passato non cambia la riga.
	 *
	 * @param adminId   admin che fa l'azione, dal token
	 * @param action    azione, con la sua tabella
	 * @param entityId  id dell'entità come testo; per le chiavi composte usare {@link #compositeId}
	 * @param oldValues campi prima della modifica, null se l'entità non esisteva
	 * @param newValues campi dopo la modifica, null se non ce ne sono
	 * @throws IllegalStateException se una chiave contiene {@code password}, {@code hash} o {@code token}
	 * @throws org.springframework.transaction.IllegalTransactionStateException se non c'è una transazione in corso
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public void record(Integer adminId, AuditAction action, String entityId, Map<String, ?> oldValues,
			Map<String, ?> newValues) {
		Objects.requireNonNull(adminId, "adminId");
		Objects.requireNonNull(action, "action");
		if (entityId == null || entityId.isBlank() || entityId.length() > MAX_ENTITY_ID_LENGTH) {
			throw new IllegalArgumentException("Audit entity id must have 1 to " + MAX_ENTITY_ID_LENGTH + " characters");
		}

		auditLogRepository.save(new AuditLog(adminId, action, entityId, copyValues(oldValues), copyValues(newValues),
			Instant.now(clock)));
	}

	/**
	 * Id di un'entità con chiave composta, con le parti separate da ":" (es. {@code compositeId(2, 3)} = {@code "2:3"}
	 * per la riga di {@code faction_bonuses} con origine 2 e bersaglio 3).
	 */
	public static String compositeId(Object... parts) {
		if (parts.length < 2) {
			throw new IllegalArgumentException("A composite id needs at least two parts");
		}

		return Stream.of(parts)
			.map(part -> String.valueOf(Objects.requireNonNull(part, "composite id part")))
			.collect(Collectors.joining(":"));
	}

	/**
	 * Righe del registro filtrate e paginate, dalla più recente, con lo username dell'admin (una query in più per tutta
	 * la pagina). Ogni filtro vuoto si salta.
	 *
	 * @param from righe create da questo istante (compreso)
	 * @param to   righe create prima di questo istante (escluso)
	 * @throws InvalidAuditPeriodException se {@code from} è dopo {@code to}
	 */
	@Transactional(readOnly = true)
	public PageResponse<AuditLogResponse> find(Integer adminId, String entityType, String entityId, Instant from,
			Instant to, Pageable pageable) {
		if (from != null && to != null && from.isAfter(to)) {
			throw new InvalidAuditPeriodException();
		}

		Specification<AuditLog> specification = Specification.allOf(
			AuditLogSpecifications.byAdmin(adminId),
			AuditLogSpecifications.byEntityType(entityType),
			AuditLogSpecifications.byEntityId(entityId),
			AuditLogSpecifications.createdFrom(from),
			AuditLogSpecifications.createdBefore(to));

		Page<AuditLog> logs = auditLogRepository.findAll(specification,
			PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), AUDIT_ORDER));
		
		// Sostituito UserService con UserRepository per evitare il ciclo di dipendenze
		Map<Integer, String> usernames = logs.isEmpty()
			? Map.of()
			: userRepository.findAllById(logs.map(AuditLog::getAdminUserId).toSet()).stream()
				.collect(Collectors.toMap(User::getId, User::getUsername));

		return PageResponse.from(logs.map(log -> AuditLogResponse.from(log, usernames.get(log.getAdminUserId()))));
	}

	private static Map<String, Object> copyValues(Map<String, ?> values) {
		return values == null ? null : copyMap(values, "");
	}

	// Copia ricorsiva che controlla ogni chiave; LinkedHashMap e non Map.copyOf, perché un campo può valere null
	private static Map<String, Object> copyMap(Map<?, ?> values, String path) {
		Map<String, Object> copy = new LinkedHashMap<>();
		for (Map.Entry<?, ?> entry : values.entrySet()) {
			String key = String.valueOf(entry.getKey());
			String keyPath = path.isEmpty() ? key : path + "." + key;
			if (isForbidden(key)) {
				throw new IllegalStateException("Audit values must not contain sensitive data: key '" + keyPath + "'");
			}

			copy.put(key, copyValue(entry.getValue(), keyPath));
		}

		return Collections.unmodifiableMap(copy);
	}

	private static Object copyValue(Object value, String path) {
		return switch (value) {
			case null -> null;
			case Map<?, ?> map -> copyMap(map, path);
			case Collection<?> collection -> {
				List<Object> copy = new ArrayList<>(collection.size());
				for (Object element : collection) {
					copy.add(copyValue(element, path + "[]"));
				}
				yield Collections.unmodifiableList(copy);
			}
			case Enum<?> constant -> constant.name();
			case TemporalAccessor temporal -> temporal.toString();
			case UUID uuid -> uuid.toString();
			default -> value;
		};
	}

	private static boolean isForbidden(String key) {
		String lowerKey = key.toLowerCase(Locale.ROOT);
		return FORBIDDEN_KEY_PARTS.stream().anyMatch(lowerKey::contains);
	}
}