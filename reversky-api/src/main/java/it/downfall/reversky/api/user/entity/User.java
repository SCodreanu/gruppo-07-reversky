package it.downfall.reversky.api.user.entity;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

import org.hibernate.annotations.CreationTimestamp;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * Utente registrato. La password è salvata solo come hash BCrypt; un account creato con Google
 * può non averla, ma ha sempre almeno uno dei due metodi di accesso (vincolo {@code chk_users_auth_method}).
 */
@Entity
@Table(name = "users")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class User {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Integer id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "role_id", nullable = false)
	private Role role;

	@Column(nullable = false)
	private String username;

	@Column(nullable = false)
	private String email;

	/** Hash BCrypt; {@code null} per gli account creati con Google che non hanno ancora una password. */
	@Column(name = "password_hash")
	private String passwordHash;

	/** Uid Firebase dell'account Google collegato, {@code null} se non è collegato. */
	@Column(name = "google_uid", unique = true)
	private String googleUid;

	@Column(name = "is_enabled", nullable = false)
	private boolean enabled;

	@Column(name = "email_verified_at", nullable = true)
	private Instant emailVerifiedAt;

	@Column(name = "privacy_accepted_at", nullable = false)
	private Instant privacyAcceptedAt;

	@Column(name = "terms_accepted_at", nullable = false)
	private Instant termsAcceptedAt;

	@CreationTimestamp
	@Column(name = "created_at", nullable = false, updatable = false)
	private Instant createdAt;

	/**
	 * Crea un nuovo utente abilitato, con email non ancora verificata.
	 *
	 * @param passwordHash hash BCrypt, {@code null} solo se subito dopo si collega Google
	 * @param acceptedAt   momento in cui ha accettato privacy e termini
	 */
	public User(Role role, String username, String email, String passwordHash, Instant acceptedAt) {
		this.role = role;
		this.username = username;
		this.email = email;
		this.passwordHash = passwordHash;
		this.privacyAcceptedAt = acceptedAt;
		this.termsAcceptedAt = acceptedAt;
		this.enabled = true;
	}

	public void changePassword(String newPasswordHash) {
		this.passwordHash = newPasswordHash;
	}

	public void markEmailVerified(Instant verifiedAt) {
		this.emailVerifiedAt = verifiedAt;
	}

	public boolean isEmailVerified() {
		return this.emailVerifiedAt != null;
	}

	/** {@code false} per un account solo Google: il login con password deve fallire. */
	public boolean hasPassword() {
		return this.passwordHash != null;
	}

	/** Collega l'identità Google (uid Firebase) a questo account. */
	public void linkGoogle(String googleUid) {
		this.googleUid = googleUid;
	}

	public boolean isGoogleLinked() {
		return this.googleUid != null;
	}

	/** Disattiva l'account dal backoffice: il login risponde 403 finché non viene riattivato. */
	public void disable() {
		this.enabled = false;
	}

	/** Riattiva l'account dal backoffice. */
	public void enable() {
		this.enabled = true;
	}

	/** Cambia il ruolo dal backoffice; vale dal prossimo access token. */
	public void changeRole(Role role) {
		this.role = role;
	}

	/**
	 * Fotografia per {@code audit_logs} (API-52): solo {@code role} e {@code enabled}. Niente username, email o hash,
	 * perché le righe di audit non si possono cancellare e non devono contenere dati personali.
	 * <p>
	 * Va chiamato dentro la transazione del service: {@code role} è LAZY.
	 */
	public Map<String, Object> toAuditValues() {
		Map<String, Object> values = new LinkedHashMap<>();
		values.put("role", role.getName());
		values.put("enabled", enabled);
		return values;
	}
}
