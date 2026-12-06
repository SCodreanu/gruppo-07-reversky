package it.downfall.reversky.api.catalog.service;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import it.downfall.reversky.api.catalog.dto.AdminFactionResponse;
import it.downfall.reversky.api.catalog.dto.FactionRequest;
import it.downfall.reversky.api.catalog.dto.FactionResponse;
import it.downfall.reversky.api.catalog.dto.FactionTagsRequest;
import it.downfall.reversky.api.catalog.entity.Faction;
import it.downfall.reversky.api.catalog.entity.Tag;
import it.downfall.reversky.api.catalog.exception.FactionNameAlreadyUsedException;
import it.downfall.reversky.api.catalog.exception.FactionNotFoundException;
import it.downfall.reversky.api.catalog.exception.InvalidFactionTagException;
import it.downfall.reversky.api.catalog.repository.FactionRepository;
import it.downfall.reversky.api.catalog.repository.TagRepository;
import it.downfall.reversky.api.common.audit.AuditAction;
import it.downfall.reversky.api.common.audit.AuditService;
import it.downfall.reversky.api.common.persistence.ConstraintNames;
import lombok.RequiredArgsConstructor;

/**
 * Gestione delle fazioni (docs/backoffice, "Dati di riferimento"). Le risposte del backoffice hanno anche i tag
 * (API-13), quelle pubbliche no. Ogni modifica dal backoffice scrive una riga in {@code audit_logs} (API-52).
 */
@Service
@RequiredArgsConstructor
public class FactionService {

	private final FactionRepository factionRepository;
	private final TagRepository tagRepository;
	private final AuditService auditService;

	/**
	 * Tutte le fazioni, in ordine di id, senza tag (GET /factions e il motore delle partite).
	 */
	@Transactional(readOnly = true)
	public List<FactionResponse> findAll() {
		return factionRepository.findAllByOrderByIdAsc()
			.stream()
			.map(FactionResponse::from)
			.toList();
	}

	/**
	 * Tutte le fazioni, in ordine di id, con i loro tag (GET /admin/factions).
	 */
	@Transactional(readOnly = true)
	public List<AdminFactionResponse> findAllForAdmin() {
		return factionRepository.findWithTagsByOrderByIdAsc()
			.stream()
			.map(AdminFactionResponse::from)
			.toList();
	}

	/**
	 * Crea una fazione, senza tag: si aggiungono con {@link #replaceTags} (POST /admin/factions).
	 *
	 * @param adminId id dell'admin che fa la richiesta, dal token
	 * @throws FactionNameAlreadyUsedException se il nome è già usato
	 */
	@Transactional
	public AdminFactionResponse create(Integer adminId, FactionRequest request) {
		if (factionRepository.existsByName(request.name())) {
			throw new FactionNameAlreadyUsedException(request.name());
		}

		Faction createdFaction = flushChecked(new Faction(request.name(), request.emblemPath(), request.description()));
		auditService.record(adminId, AuditAction.FACTION_CREATED, createdFaction.getId(), null,
			createdFaction.toAuditValues());
		return AdminFactionResponse.from(createdFaction);
	}

	/**
	 * Modifica nome, emblema e descrizione di una fazione (PUT /admin/factions/{id}); i tag restano quelli di prima.
	 *
	 * @param adminId id dell'admin che fa la richiesta, dal token
	 * @throws FactionNotFoundException        se la fazione non esiste
	 * @throws FactionNameAlreadyUsedException se il nome è già usato da un'altra fazione
	 */
	@Transactional
	public AdminFactionResponse update(Integer adminId, Integer id, FactionRequest request) {
		Faction faction = factionRepository.findById(id)
			.orElseThrow(() -> new FactionNotFoundException());

		Map<String, Object> oldValues = faction.toAuditValues();

		if (factionRepository.existsByNameAndIdNot(request.name(), id)) {
			throw new FactionNameAlreadyUsedException(request.name());
		}

		faction.update(request.name(), request.emblemPath(), request.description());
		flushChecked(faction);

		Map<String, Object> newValues = faction.toAuditValues();
		if (!oldValues.equals(newValues)) {
			auditService.record(adminId, AuditAction.FACTION_UPDATED, faction.getId(), oldValues, newValues);
		}
		return AdminFactionResponse.from(faction);
	}

	/**
	 * Sostituisce tutti i tag di una fazione (PUT /admin/factions/{id}/tags, API-13). La fazione si blocca prima di
	 * cambiare i tag, così due sostituzioni contemporanee si mettono in fila e vince l'ultima. Un id ripetuto conta una
	 * volta; se un tag non esiste non cambia niente.
	 *
	 * @param adminId id dell'admin che fa la richiesta, dal token
	 * @throws FactionNotFoundException    se la fazione non esiste
	 * @throws InvalidFactionTagException se uno dei tag non esiste
	 */
	@Transactional
	public AdminFactionResponse replaceTags(Integer adminId, Integer id, FactionTagsRequest request) {
		Faction faction = factionRepository.findByIdForUpdate(id)
			.orElseThrow(() -> new FactionNotFoundException());

		Map<String, Object> oldValues = faction.toTagsAuditValues();

		Set<Integer> ids = new LinkedHashSet<>(request.tagIds());
		List<Tag> tags = tagRepository.findAllById(ids);
		if (tags.size() != ids.size()) {
			Set<Integer> found = new LinkedHashSet<>(tags.stream().map(Tag::getId).toList());
			throw new InvalidFactionTagException(ids.stream().filter(tagId -> !found.contains(tagId)).toList());
		}

		faction.replaceTags(tags);

		Map<String, Object> newValues = faction.toTagsAuditValues();
		if (!oldValues.equals(newValues)) {
			auditService.record(adminId, AuditAction.FACTION_TAGS_UPDATED, faction.getId(), oldValues, newValues);
		}
		return AdminFactionResponse.from(faction);
	}

	// Due richieste contemporanee con lo stesso nome passano entrambe il controllo existsBy: la seconda trova
	// uq_factions_name, e anche lei riceve 409 invece di 500 (API-73). saveAndFlush scrive subito anche le modifiche
	// di update, che altrimenti arriverebbero al commit, fuori dal try.
	private Faction flushChecked(Faction faction) {
		try {
			return factionRepository.saveAndFlush(faction);
		} catch (DataIntegrityViolationException e) {
			if (ConstraintNames.of(e).filter("uq_factions_name"::equals).isPresent()) {
				throw new FactionNameAlreadyUsedException(faction.getName());
			}
			throw e;
		}
	}
}
