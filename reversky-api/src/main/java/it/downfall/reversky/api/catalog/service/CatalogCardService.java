package it.downfall.reversky.api.catalog.service;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import it.downfall.reversky.api.catalog.dto.CatalogCardResponse;
import it.downfall.reversky.api.catalog.dto.CardTagsRequest;
import it.downfall.reversky.api.catalog.dto.CatalogCardUpdateRequest;
import it.downfall.reversky.api.catalog.entity.CardSubtype;
import it.downfall.reversky.api.catalog.entity.CardType;
import it.downfall.reversky.api.catalog.entity.CatalogCard;
import it.downfall.reversky.api.catalog.entity.Faction;
import it.downfall.reversky.api.catalog.entity.Rarity;
import it.downfall.reversky.api.catalog.entity.Tag;
import it.downfall.reversky.api.catalog.exception.CatalogCardNameAlreadyUsedException;
import it.downfall.reversky.api.catalog.exception.CatalogCardNotFoundException;
import it.downfall.reversky.api.catalog.exception.CatalogCardRulesViolatedException;
import it.downfall.reversky.api.catalog.exception.InvalidCardEffectException;
import it.downfall.reversky.api.catalog.exception.InvalidCardFactionException;
import it.downfall.reversky.api.catalog.exception.InvalidCardImageException;
import it.downfall.reversky.api.catalog.exception.InvalidCardRarityException;
import it.downfall.reversky.api.catalog.exception.InvalidCardTagException;
import it.downfall.reversky.api.catalog.exception.InvalidCardVariantException;
import it.downfall.reversky.api.catalog.repository.CatalogCardRepository;
import it.downfall.reversky.api.catalog.repository.CatalogCardSpecifications;
import it.downfall.reversky.api.catalog.repository.FactionRepository;
import it.downfall.reversky.api.catalog.repository.RarityRepository;
import it.downfall.reversky.api.catalog.repository.TagRepository;
import it.downfall.reversky.api.common.audit.AuditAction;
import it.downfall.reversky.api.common.audit.AuditService;
import it.downfall.reversky.api.common.dto.PageResponse;
import it.downfall.reversky.api.common.persistence.ConstraintNames;
import it.downfall.reversky.api.common.storage.ImageStorage;
import it.downfall.reversky.api.common.storage.InvalidImageException;
import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class CatalogCardService {

	private static final Sort CARD_ORDER = Sort.by("name", "id");
	private static final String CARD_IMAGES_FOLDER = "cards";

	private final CatalogCardRepository catalogCardRepository;
	private final RarityRepository rarityRepository;
	private final FactionRepository factionRepository;
	private final TagRepository tagRepository;
	private final EffectService effectService;
	private final ImageStorage imageStorage;
	private final AuditService auditService;

	@Transactional(readOnly = true)
	public PageResponse<CatalogCardResponse> findActive(CardType type, String name, Integer rarityId, Integer factionId,
			String tag, Pageable pageable) {
		Specification<CatalogCard> specification = Specification.allOf(
			CatalogCardSpecifications.hasType(type),
			CatalogCardSpecifications.nameContains(name),
			CatalogCardSpecifications.hasRarity(rarityId),
			CatalogCardSpecifications.hasFaction(factionId),
			CatalogCardSpecifications.hasTag(tag),
			CatalogCardSpecifications.isActive(true)
		);
		Page<CatalogCard> page = catalogCardRepository.findAll(specification, withCardOrder(pageable));
		return PageResponse.from(page.map(CatalogCardResponse::from));
	}

	@Transactional(readOnly = true)
	public PageResponse<CatalogCardResponse> findAll(CardType type, String name, Integer rarityId, Integer factionId,
			String tag, Boolean active, Pageable pageable) {
		Specification<CatalogCard> specification = Specification.allOf(
			CatalogCardSpecifications.hasType(type),
			CatalogCardSpecifications.nameContains(name),
			CatalogCardSpecifications.hasRarity(rarityId),
			CatalogCardSpecifications.hasFaction(factionId),
			CatalogCardSpecifications.hasTag(tag),
			CatalogCardSpecifications.isActive(active)
		);
		Page<CatalogCard> page = catalogCardRepository.findAll(specification, withCardOrder(pageable));
		return PageResponse.from(page.map(CatalogCardResponse::withTags));
	}

	@Transactional(readOnly = true)
	public CatalogCardResponse findById(Integer id) {
		return CatalogCardResponse.withTags(loadCard(id));
	}

	@Transactional(readOnly = true)
	public List<CatalogCard> getActiveForPacks() {
		return catalogCardRepository.findAllByIsActiveTrueOrderByIdAsc();
	}

	@Transactional(readOnly = true)
	public List<CatalogCard> getCardsByIds(Collection<Integer> ids) {
		if (ids.isEmpty()) {
			return List.of();
		}
		return catalogCardRepository.findAllByIdIn(ids);
	}

	@Transactional
	public CatalogCardResponse create(Integer adminId, CatalogCardUpdateRequest request, byte[] image) {
		CatalogCard original = loadOriginal(request.variantOfId());
		OriginalReferences references = (original == null) ? validateOriginal(request) : null;

		if (original == null) {
			checkNameAvailableForNewOriginal(request.name());
		} else {
			checkNameAvailable(request.name(), original.getId());
		}
		validateEffect(request, original);

		String imagePath = saveImage(image);
		CatalogCard card = (original == null)
			? new CatalogCard(null, references.rarity(), references.faction(), references.secondaryFaction(), request.name(), request.type(), request.subtype(), request.effectCode(), imagePath, request.effectDescription(), request.flavorText(), request.atk(), request.def(), request.copyLimit())
			: new CatalogCard(original, original.getRarity(), original.getFaction(), original.getSecondaryFaction(), request.name(), original.getCardType(), original.getCardSubtype(), original.getEffectCode(), imagePath, original.getEffectDescription(), request.flavorText(), original.getAtk(), original.getDef(), original.getCopyLimit());

		CatalogCard saved = flushChecked(card);
		auditService.record(adminId, AuditAction.CARD_CREATED, saved.getId(), null, saved.toAuditValues());
		return CatalogCardResponse.withTags(saved);
	}

	@Transactional
	public CatalogCardResponse replaceImage(Integer adminId, Integer id, byte[] image) {
		CatalogCard card = loadCard(id);
		Map<String, Object> oldValues = card.toAuditValues();
		String oldPath = card.getImagePath();

		card.changeImage(saveImage(image));
		imageStorage.deleteAfterCommit(oldPath);

		Map<String, Object> newValues = card.toAuditValues();
		if (!oldValues.equals(newValues)) {
			auditService.record(adminId, AuditAction.CARD_IMAGE_UPDATED, card.getId(), oldValues, newValues);
		}
		return CatalogCardResponse.withTags(card);
	}

	@Transactional
	public CatalogCardResponse update(Integer adminId, Integer id, CatalogCardUpdateRequest request) {
		CatalogCard card = loadCard(id);
		Map<String, Object> oldValues = card.toAuditValues();

		CatalogCard original = resolveOriginal(card, request.variantOfId());
		OriginalReferences references = (original == null) ? validateOriginal(request) : null;

		Integer excludedId = (original != null) ? original.getId() : card.getId();
		checkNameAvailable(request.name(), excludedId);
		validateEffect(request, original);

		card.changeVariantOf(original);
		if (original != null) {
			card.copyRulesFrom(original);
		} else {
			card.updateRules(references.rarity(), request.type(), request.subtype(), request.effectCode(), request.effectDescription(), request.atk(), request.def(), request.copyLimit());
			card.changeFactions(references.faction(), references.secondaryFaction());
		}

		card.updateDetails(request.name(), request.flavorText());
		if (original == null) {
			for (CatalogCard variant : catalogCardRepository.findAllByVariantOf(card)) {
				variant.copyRulesFrom(card);
			}
		}

		try {
			catalogCardRepository.flush();
		} catch (DataIntegrityViolationException e) {
			translateAndRethrow(e, request.name());
		}

		Map<String, Object> newValues = card.toAuditValues();
		if (!oldValues.equals(newValues)) {
			auditService.record(adminId, AuditAction.CARD_UPDATED, card.getId(), oldValues, newValues);
		}
		return CatalogCardResponse.withTags(card);
	}

	@Transactional
	public CatalogCardResponse activate(Integer adminId, Integer id) {
		CatalogCard card = loadCard(id);
		Map<String, Object> oldValues = card.toAuditValues();
		card.activate();
		Map<String, Object> newValues = card.toAuditValues();
		if (!oldValues.equals(newValues)) {
			auditService.record(adminId, AuditAction.CARD_ACTIVATED, card.getId(), oldValues, newValues);
		}
		return CatalogCardResponse.withTags(card);
	}

	@Transactional
	public CatalogCardResponse deactivate(Integer adminId, Integer id) {
		CatalogCard card = loadCard(id);
		Map<String, Object> oldValues = card.toAuditValues();
		card.deactivate();
		Map<String, Object> newValues = card.toAuditValues();
		if (!oldValues.equals(newValues)) {
			auditService.record(adminId, AuditAction.CARD_DEACTIVATED, card.getId(), oldValues, newValues);
		}
		return CatalogCardResponse.withTags(card);
	}

	@Transactional
	public CatalogCardResponse replaceTags(Integer adminId, Integer id, CardTagsRequest request) {
		CatalogCard card = catalogCardRepository.findByIdForUpdate(id)
			.orElseThrow(() -> new CatalogCardNotFoundException());

		Map<String, Object> oldValues = card.toTagsAuditValues();

		Set<Integer> ids = new LinkedHashSet<>(request.tagIds());
		List<Tag> tags = tagRepository.findAllById(ids);
		if (tags.size() != ids.size()) {
			Set<Integer> found = new LinkedHashSet<>(tags.stream().map(Tag::getId).toList());
			throw new InvalidCardTagException(ids.stream().filter(tagId -> !found.contains(tagId)).toList());
		}

		card.replaceTags(tags);

		Map<String, Object> newValues = card.toTagsAuditValues();
		if (!oldValues.equals(newValues)) {
			auditService.record(adminId, AuditAction.CARD_TAGS_UPDATED, card.getId(), oldValues, newValues);
		}
		return CatalogCardResponse.withTags(card);
	}

	private CatalogCard flushChecked(CatalogCard card) {
		try {
			return catalogCardRepository.saveAndFlush(card);
		} catch (DataIntegrityViolationException e) {
			translateAndRethrow(e, card.getName());
			return null;
		}
	}

	private void translateAndRethrow(DataIntegrityViolationException e, String name) {
		Optional<String> constraint = ConstraintNames.of(e);
		if (constraint.isPresent() && constraint.get().contains("uq_catalog_cards_base_name")) {
			throw new CatalogCardNameAlreadyUsedException(name);
		}
		throw e;
	}

	private Pageable withCardOrder(Pageable pageable) {
		return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), CARD_ORDER);
	}

	private CatalogCard loadCard(Integer id) {
		return catalogCardRepository.findById(id)
			.orElseThrow(() -> new CatalogCardNotFoundException());
	}

	private CatalogCard resolveOriginal(CatalogCard card, Integer variantOfId) {
		if (variantOfId == null) {
			return null;
		}
		if (variantOfId.equals(card.getId())) {
			throw InvalidCardVariantException.variantOfItself();
		}
		CatalogCard original = catalogCardRepository.findById(variantOfId)
			.orElseThrow(() -> InvalidCardVariantException.originalNotFound(variantOfId));

		if (original.isVariant()) {
			throw InvalidCardVariantException.originalIsVariant(variantOfId);
		}
		if (catalogCardRepository.existsByVariantOf(card)) {
			throw InvalidCardVariantException.hasVariants();
		}
		return original;
	}

	private void validateRules(CardType type, CardSubtype subtype, String effectCode, Integer atk, Integer def) {
		if (type.hasStats() && (atk == null || def == null)) throw CatalogCardRulesViolatedException.missingStats();
		if (!type.hasStats() && (atk != null || def != null)) throw CatalogCardRulesViolatedException.unexpectedStats(type);
		if (!type.acceptsSubtype(subtype)) throw CatalogCardRulesViolatedException.invalidSubtype(type, subtype);
		if (type.requiresEffect() && effectCode == null) throw CatalogCardRulesViolatedException.missingEffect(type);
	}

	private Rarity loadRarity(Integer rarityId) {
		return rarityRepository.findById(rarityId)
			.orElseThrow(() -> InvalidCardRarityException.notFound(rarityId));
	}

	private void validateRarity(CardType type, Rarity rarity) {
		if (!type.acceptsRarity(rarity)) throw InvalidCardRarityException.notAllowedForType(type, rarity);
	}

	private Faction loadFaction(Integer factionId) {
		if (factionId == null) return null;
		return factionRepository.findById(factionId)
			.orElseThrow(() -> InvalidCardFactionException.notFound(factionId));
	}

	private void validateFactions(CardType type, Integer factionId, Integer secondaryFactionId) {
		if (type.hasFaction() && factionId == null) throw CatalogCardRulesViolatedException.missingFaction(type);
		if (!type.hasFaction() && (factionId != null || secondaryFactionId != null)) throw CatalogCardRulesViolatedException.unexpectedFaction(type);
		if (secondaryFactionId != null && !type.acceptsSecondaryFaction()) throw CatalogCardRulesViolatedException.unexpectedSecondaryFaction(type);
		if (secondaryFactionId != null && secondaryFactionId.equals(factionId)) throw CatalogCardRulesViolatedException.sameFactions();
	}

	private void checkNameAvailable(String name, Integer excludedId) {
		if (catalogCardRepository.existsByNameAndVariantOfIsNullAndIdNot(name, excludedId)) {
			throw new CatalogCardNameAlreadyUsedException(name);
		}
	}

	private void checkNameAvailableForNewOriginal(String name) {
		if (catalogCardRepository.existsByNameAndVariantOfIsNull(name)) {
			throw new CatalogCardNameAlreadyUsedException(name);
		}
	}

	private record OriginalReferences(Rarity rarity, Faction faction, Faction secondaryFaction) {}

	private OriginalReferences validateOriginal(CatalogCardUpdateRequest request) {
		Rarity rarity = loadRarity(request.rarityId());
		Faction faction = loadFaction(request.factionId());
		Faction secondaryFaction = loadFaction(request.secondaryFactionId());
		validateRules(request.type(), request.subtype(), request.effectCode(), request.atk(), request.def());
		validateFactions(request.type(), request.factionId(), request.secondaryFactionId());
		validateRarity(request.type(), rarity);
		return new OriginalReferences(rarity, faction, secondaryFaction);
	}

	private void validateEffect(CatalogCardUpdateRequest request, CatalogCard original) {
		if (original == null && request.effectCode() != null) {
			effectService.validateForType(request.type(), request.effectCode());
		}
	}

	private CatalogCard loadOriginal(Integer variantOfId) {
		if (variantOfId == null) return null;
		CatalogCard original = catalogCardRepository.findById(variantOfId)
			.orElseThrow(() -> InvalidCardVariantException.originalNotFound(variantOfId));
		if (original.isVariant()) throw InvalidCardVariantException.originalIsVariant(variantOfId);
		return original;
	}

	private String saveImage(byte[] image) {
		try {
			return imageStorage.saveInTransaction(CARD_IMAGES_FOLDER, image);
		} catch (InvalidImageException e) {
			throw new InvalidCardImageException(e.getMessage());
		}
	}
}