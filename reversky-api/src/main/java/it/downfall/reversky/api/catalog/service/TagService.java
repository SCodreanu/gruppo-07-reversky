package it.downfall.reversky.api.catalog.service;

import java.util.Collection;
import java.util.List;
import java.util.Map;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import it.downfall.reversky.api.catalog.dto.TagRequest;
import it.downfall.reversky.api.catalog.dto.TagResponse;
import it.downfall.reversky.api.catalog.entity.Tag;
import it.downfall.reversky.api.catalog.exception.TagNameAlreadyUsedException;
import it.downfall.reversky.api.catalog.exception.TagNotFoundException;
import it.downfall.reversky.api.catalog.repository.TagRepository;
import it.downfall.reversky.api.common.audit.AuditAction;
import it.downfall.reversky.api.common.audit.AuditService;
import lombok.RequiredArgsConstructor;

/**
 * Tag del catalogo dal backoffice (docs/backoffice, API-07). I collegamenti a fazioni e carte sono in
 * {@code FactionService} e {@code CatalogCardService} (API-13, API-12); i pacchetti leggono i tag da qui (API-21).
 * Ogni modifica dal backoffice scrive una riga in {@code audit_logs} (API-52).
 */
@Service
@RequiredArgsConstructor
public class TagService {

	private final TagRepository tagRepository;
	private final AuditService auditService;

	/**
	 * Tutti i tag, in ordine alfabetico (GET /admin/tags).
	 */
	@Transactional(readOnly = true)
	public List<TagResponse> findAll() {
		return tagRepository.findAllByOrderByNameAsc()
			.stream()
			.map(TagResponse::from)
			.toList();
	}

	/**
	 * I tag con quegli id, per le altre funzionalità (pacchetti). Gli id che non esistono mancano dalla lista, senza
	 * errore: decide chi chiama.
	 */
	@Transactional(readOnly = true)
	public List<Tag> getTagsByIds(Collection<Integer> ids) {
		return tagRepository.findAllById(ids);
	}

	/**
	 * Crea un tag (POST /admin/tags).
	 *
	 * @param adminId id dell'admin che fa la richiesta, dal token
	 * @throws TagNameAlreadyUsedException se il nome è già usato
	 */
	@Transactional
	public TagResponse create(Integer adminId, TagRequest request) {
		if (tagRepository.existsByName(request.name())) {
			throw new TagNameAlreadyUsedException(request.name());
		}
		Tag created = saveChecked(new Tag(request.name()));
		auditService.record(adminId, AuditAction.TAG_CREATED, created.getId(), null, created.toAuditValues());
		return TagResponse.from(created);
	}

	/**
	 * Rinomina un tag (PUT /admin/tags/{id}); ridargli il suo stesso nome va bene.
	 *
	 * @param adminId id dell'admin che fa la richiesta, dal token
	 * @throws TagNotFoundException        se il tag non esiste
	 * @throws TagNameAlreadyUsedException se il nome è già usato da un altro tag
	 */
	@Transactional
	public TagResponse update(Integer adminId, Integer id, TagRequest request) {
		Tag tag = tagRepository.findById(id)
			.orElseThrow(TagNotFoundException::new);

		Map<String, Object> oldValues = tag.toAuditValues();

		if (tagRepository.existsByNameAndIdNot(request.name(), id)) {
			throw new TagNameAlreadyUsedException(request.name());
		}

		tag.rename(request.name());
		Tag saved = saveChecked(tag);

		Map<String, Object> newValues = saved.toAuditValues();
		if (!oldValues.equals(newValues)) {
			auditService.record(adminId, AuditAction.TAG_UPDATED, saved.getId(), oldValues, newValues);
		}
		return TagResponse.from(saved);
	}

	// Due richieste contemporanee con lo stesso nome passano entrambe il controllo: la seconda trova il vincolo
	// uq_tags_name, e anche lei riceve 409 invece di 500 (come i nomi dei mazzi)
	private Tag saveChecked(Tag tag) {
		try {
			return tagRepository.saveAndFlush(tag);
		} catch (DataIntegrityViolationException e) {
			throw new TagNameAlreadyUsedException(tag.getName());
		}
	}
}
