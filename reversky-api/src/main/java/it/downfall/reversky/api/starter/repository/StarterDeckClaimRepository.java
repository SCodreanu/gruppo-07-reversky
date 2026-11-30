package it.downfall.reversky.api.starter.repository;

import org.springframework.data.jpa.repository.JpaRepository;

import it.downfall.reversky.api.starter.entity.StarterDeckClaim;

/**
 * Mazzi iniziali già scelti, uno per utente (id = id dell'utente).
 */
public interface StarterDeckClaimRepository extends JpaRepository<StarterDeckClaim, Integer> {
}
