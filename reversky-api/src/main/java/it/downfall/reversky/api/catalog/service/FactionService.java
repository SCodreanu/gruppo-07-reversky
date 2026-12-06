package it.downfall.reversky.api.catalog.service;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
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

@Service
@RequiredArgsConstructor
public class FactionService {

	private final FactionRepository factionRepository;
	private final TagRepository tagRepository;
	private final AuditService auditService;

	@Transactional(readOnly = true)
	public List<FactionResponse> findAll() {
		return factionRepository.findAllByOrderByIdAsc()
			.stream()
			.map(FactionResponse::from)
			.toList();
	}

	@Transactional(readOnly = true)
	public List<AdminFactionResponse> findAllForAdmin() {
		return factionRepository.findWithTagsByOrderByIdAsc()
			.stream()
			.map(AdminFactionResponse::from)
			.toList();
	}

	@Transactional
	public AdminFactionResponse create(Integer adminId, FactionRequest request) {
		if (factionRepository.existsByName(request.name())) {
			throw new FactionNameAlreadyUsedException(request.name());
		}

		Faction createdFaction = flushChecked(new Faction(request.name(), request.emblemPath(), request.description()));
		auditService.record(adminId, AuditAction.FACTION_CREATED, createdFaction.getId(), null, createdFaction.toAuditValues());
		return AdminFactionResponse.from(createdFaction);
	}

	@Transactional
	public AdminFactionResponse update(Integer adminId, Integer id, FactionRequest request) {
		Faction faction = factionRepository.findById(id)
			.orElseThrow(() -> new FactionNotFoundException());

		Map<String, Object> oldValues = faction.toAuditValues();

		if (factionRepository.existsByNameAndIdNot(request.name(), id)) {
			throw new FactionNameAlreadyUsedException(request.name());
		}

		faction.update(request.name(), request.emblemPath(), request.description());

		try {
			factionRepository.flush();
		} catch (DataIntegrityViolationException e) {
			translateAndRethrow(e, request.name());
		}

		Map<String, Object> newValues = faction.toAuditValues();
		if (!oldValues.equals(newValues)) {
			auditService.record(adminId, AuditAction.FACTION_UPDATED, faction.getId(), oldValues, newValues);
		}
		return AdminFactionResponse.from(faction);
	}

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

	private Faction flushChecked(Faction faction) {
		try {
			return factionRepository.saveAndFlush(faction);
		} catch (DataIntegrityViolationException e) {
			translateAndRethrow(e, faction.getName());
			return null;
		}
	}

	private void translateAndRethrow(DataIntegrityViolationException e, String name) {
		Optional<String> constraint = ConstraintNames.of(e);
		if (constraint.isPresent() && constraint.get().contains("uq_factions_name")) {
			throw new FactionNameAlreadyUsedException(name);
		}
		throw e;
	}
}