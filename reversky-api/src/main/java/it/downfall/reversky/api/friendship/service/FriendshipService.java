package it.downfall.reversky.api.friendship.service;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import it.downfall.reversky.api.battle.service.PendingInviteService;
import it.downfall.reversky.api.friendship.dto.FriendRequestResponse;
import it.downfall.reversky.api.friendship.dto.FriendResponse;
import it.downfall.reversky.api.friendship.entity.Friendship;
import it.downfall.reversky.api.friendship.entity.FriendshipId;
import it.downfall.reversky.api.friendship.entity.FriendshipStatus;
import it.downfall.reversky.api.friendship.exception.FriendshipAlreadyExistsException;
import it.downfall.reversky.api.friendship.exception.FriendshipNotFoundException;
import it.downfall.reversky.api.friendship.exception.FriendshipRequestNotFoundException;
import it.downfall.reversky.api.friendship.exception.FriendshipSelfRequestException;
import it.downfall.reversky.api.friendship.repository.FriendshipRepository;
import it.downfall.reversky.api.notification.entity.NotificationType;
import it.downfall.reversky.api.notification.service.NotificationService;
import it.downfall.reversky.api.user.entity.User;
import it.downfall.reversky.api.user.exception.UserNotFoundException;
import it.downfall.reversky.api.user.service.UserService;
import lombok.RequiredArgsConstructor;

/**
 * Amicizie (docs/amicizie). Una richiesta ricevuta e una richiesta accettata creano una notifica per l'altro
 * utente (API-67, docs/notifiche); rifiutare, ritirare o rimuovere no.
 * <p>
 * Tutte le operazioni che cambiano stato sono in transazione: la riga è unica per coppia
 * (vincolo {@code uq_friendships_pair} su LEAST/GREATEST), quindi due richieste opposte
 * concorrenti non possono produrre due righe.
 */
@Service
@RequiredArgsConstructor
public class FriendshipService {

	private final FriendshipRepository friendshipRepository;
	private final UserService userService;
	private final PendingInviteService pendingInviteService;
	private final NotificationService notificationService;
	private final Clock clock;

	// --- letture ---

	/** GET /friends: amici ACCEPTED dell'utente, in entrambe le direzioni. */
	@Transactional(readOnly = true)
	public List<FriendResponse> findFriends(Integer currentUserId) {
		List<Friendship> friendships = friendshipRepository.findForUserWithStatus(
			FriendshipStatus.ACCEPTED, currentUserId);
		if (friendships.isEmpty()) {
			return List.of();
		}
		Set<Integer> friendIds = friendships.stream()
			.map(f -> otherUserId(f, currentUserId))
			.collect(Collectors.toSet());
		Map<Integer, User> users = userService.getAllById(friendIds);
		return friendships.stream()
			.map(f -> requireUser(users, otherUserId(f, currentUserId)))
			.map(FriendResponse::from)
			.toList();
	}

	/**
	 * I due utenti sono amici (amicizia {@code ACCEPTED}, in qualunque direzione)? Serve alle sfide amichevoli.
	 */
	@Transactional(readOnly = true)
	public boolean areFriends(Integer userId, Integer otherUserId) {
		return friendshipRepository.findBetween(userId, otherUserId)
			.map(friendship -> friendship.getStatus() == FriendshipStatus.ACCEPTED)
			.orElse(false);
	}

	/** GET /friends/requests?box=incoming: PENDING dove sono il recipient. */
	@Transactional(readOnly = true)
	public List<FriendRequestResponse> findIncomingRequests(Integer currentUserId) {
		return toResponses(friendshipRepository.findReceivedWithStatus(FriendshipStatus.PENDING, currentUserId));
	}

	/** GET /friends/requests?box=outgoing: PENDING dove sono il requester. */
	@Transactional(readOnly = true)
	public List<FriendRequestResponse> findOutgoingRequests(Integer currentUserId) {
		return toResponses(friendshipRepository.findSentWithStatus(FriendshipStatus.PENDING, currentUserId));
	}

	// --- scritture ---

	/**
	 * POST /friends/requests: invia una richiesta di amicizia.
	 * <p>
	 * Comportamento (docs/amicizie):
	 * <ul>
	 *   <li>se esiste già un'amicizia ACCEPTED → 409;</li>
	 *   <li>se esiste una richiesta PENDING nella <b>stessa</b> direzione → 409;</li>
	 *   <li>se esiste una richiesta PENDING nella direzione <b>inversa</b> → diventa ACCEPTED (una sola riga);</li>
	 *   <li>altrimenti crea una nuova riga PENDING.</li>
	 * </ul>
	 *
	 * @throws FriendshipSelfRequestException    se lo username è quello dell'utente autenticato
	 * @throws FriendshipAlreadyExistsException se esiste già una relazione incompatibile,
	 *                                          anche per due richieste opposte concorrenti
	 */
	@Transactional
	public FriendRequestResponse sendRequest(Integer currentUserId, String targetUsername) {
		User target = userService.getByUsername(targetUsername);

		if (target.getId().equals(currentUserId)) {
			throw new FriendshipSelfRequestException();
		}

		// Relazione esistente, in qualunque direzione, bloccata finché la transazione non finisce
		Friendship existing = friendshipRepository.findBetweenForUpdate(currentUserId, target.getId()).orElse(null);
		if (existing != null) {
			if (existing.getStatus() == FriendshipStatus.ACCEPTED) {
				throw new FriendshipAlreadyExistsException();
			}
			if (existing.getId().getRequesterId().equals(currentUserId)) {
				// Stessa direzione, già PENDING: la riga esiste e non c'è niente da fare
				throw new FriendshipAlreadyExistsException();
			}
			// Richiesta inversa: diventa ACCEPTED (regola 2), e chi aveva chiesto per primo lo sa
			existing.accept();
			notifyFrom(currentUserId, target.getId(), NotificationType.FRIEND_REQUEST_ACCEPTED);
			return toResponse(existing);
		}

		// Nessuna relazione: crea PENDING. Se un'altra transazione inserisce la stessa coppia nello
		// stesso momento fa da arbitro il database: la chiave primaria nella stessa direzione,
		// uq_friendships_pair in quella opposta. Friendship è Persistable, quindi saveAndFlush fa
		// sempre un INSERT (mai un merge su una riga trovata nel frattempo).
		Friendship created = new Friendship(currentUserId, target.getId(), Instant.now(clock));
		try {
			friendshipRepository.saveAndFlush(created);
		} catch (DataIntegrityViolationException ex) {
			throw new FriendshipAlreadyExistsException();
		}
		notifyFrom(currentUserId, target.getId(), NotificationType.FRIEND_REQUEST_RECEIVED);
		return toResponse(created);
	}

	/**
	 * POST /friends/requests/{requesterId}/accept: accetta una richiesta ricevuta.
	 *
	 * @throws FriendshipRequestNotFoundException se la richiesta non esiste o non è PENDING
	 */
	@Transactional
	public FriendRequestResponse accept(Integer currentUserId, Integer requesterId) {
		Friendship friendship = loadPendingRequest(requesterId, currentUserId);
		friendship.accept();
		notifyFrom(currentUserId, requesterId, NotificationType.FRIEND_REQUEST_ACCEPTED);
		return toResponse(friendship);
	}

	/**
	 * POST /friends/requests/{requesterId}/reject: rifiuta una richiesta ricevuta.
	 * La riga viene eliminata, quindi si può riprovare in entrambe le direzioni (docs/amicizie, regola 4).
	 *
	 * @throws FriendshipRequestNotFoundException se la richiesta non esiste o non è PENDING
	 */
	@Transactional
	public void reject(Integer currentUserId, Integer requesterId) {
		Friendship friendship = loadPendingRequest(requesterId, currentUserId);
		friendshipRepository.delete(friendship);
	}

	/**
	 * DELETE /friends/requests/{recipientId}: ritira una richiesta inviata, solo se è ancora PENDING.
	 * <p>
	 * A differenza di {@code DELETE /friends/{userId}} non tocca mai un'amicizia: se l'altro ha appena
	 * accettato, il ritiro non elimina niente e risponde 404 (il {@code DELETE} è condizionato sullo stato).
	 *
	 * @throws FriendshipRequestNotFoundException se non esiste una mia richiesta PENDING verso quell'utente
	 */
	@Transactional
	public void cancelOutgoingRequest(Integer currentUserId, Integer recipientId) {
		FriendshipId id = new FriendshipId(currentUserId, recipientId);
		if (friendshipRepository.deleteWithStatus(id, FriendshipStatus.PENDING) == 0) {
			throw new FriendshipRequestNotFoundException();
		}
	}

	/**
	 * DELETE /friends/{userId}: rimuove un'amicizia o ritira una richiesta inviata.
	 * <p>
	 * Elimina la riga e anche gli inviti di sfida PENDING tra i due, in entrambe le direzioni
	 * (docs/amicizie, regola 7).
	 *
	 * @throws FriendshipSelfRequestException se userId è l'utente autenticato
	 * @throws FriendshipNotFoundException    se non esiste alcuna relazione
	 */
	@Transactional
	public void remove(Integer currentUserId, Integer targetUserId) {
		if (currentUserId.equals(targetUserId)) {
			throw new FriendshipSelfRequestException();
		}

		Friendship existing = friendshipRepository.findBetween(currentUserId, targetUserId)
			.orElseThrow(() -> new FriendshipNotFoundException());

		friendshipRepository.delete(existing);
		pendingInviteService.deletePendingBetween(currentUserId, targetUserId);
	}

	// --- supporto ---

	// API-67: notifica all'altro utente, con id e username di chi ha fatto l'azione; parte sul canale SSE dopo il commit
	private void notifyFrom(Integer actorId, Integer recipientId, NotificationType type) {
		User actor = userService.getById(actorId);
		notificationService.notify(recipientId, type, Map.of("userId", actor.getId(), "username", actor.getUsername()));
	}

	private Friendship loadPendingRequest(Integer requesterId, Integer currentUserId) {
		// Riga bloccata: un ritiro contemporaneo aspetta, oppure ha già eliminato la riga e qui non si trova
		Friendship friendship = friendshipRepository.findBetweenForUpdate(requesterId, currentUserId)
			.orElseThrow(() -> new FriendshipRequestNotFoundException());

		if (!friendship.getId().getRequesterId().equals(requesterId)
				|| friendship.getStatus() != FriendshipStatus.PENDING) {
			throw new FriendshipRequestNotFoundException();
		}
		return friendship;
	}

	private List<FriendRequestResponse> toResponses(List<Friendship> friendships) {
		if (friendships.isEmpty()) {
			return List.of();
		}
		Set<Integer> userIds = friendships.stream()
			.flatMap(f -> Stream.of(f.getId().getRequesterId(), f.getId().getRecipientId()))
			.collect(Collectors.toSet());
		Map<Integer, User> users = userService.getAllById(userIds);
		return friendships.stream()
			.map(f -> toResponse(f, users))
			.toList();
	}

	private FriendRequestResponse toResponse(Friendship friendship, Map<Integer, User> users) {
		User requester = requireUser(users, friendship.getId().getRequesterId());
		User recipient = requireUser(users, friendship.getId().getRecipientId());
		return FriendRequestResponse.from(friendship, requester, recipient);
	}

	private User requireUser(Map<Integer, User> users, Integer userId) {
		User user = users.get(userId);
		if (user == null) {
			throw new UserNotFoundException();
		}
		return user;
	}

	private FriendRequestResponse toResponse(Friendship friendship) {
		User requester = userService.getById(friendship.getId().getRequesterId());
		User recipient = userService.getById(friendship.getId().getRecipientId());
		return FriendRequestResponse.from(friendship, requester, recipient);
	}

	private Integer otherUserId(Friendship friendship, Integer currentUserId) {
		return friendship.getId().getRequesterId().equals(currentUserId)
			? friendship.getId().getRecipientId()
			: friendship.getId().getRequesterId();
	}
}