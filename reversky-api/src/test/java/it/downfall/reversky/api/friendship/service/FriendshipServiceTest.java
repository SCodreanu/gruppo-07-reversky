package it.downfall.reversky.api.friendship.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import it.downfall.reversky.api.battle.service.PendingInviteService;
import it.downfall.reversky.api.friendship.dto.FriendRequestResponse;
import it.downfall.reversky.api.friendship.dto.FriendResponse;
import it.downfall.reversky.api.friendship.entity.Friendship;
import it.downfall.reversky.api.friendship.entity.FriendshipStatus;
import it.downfall.reversky.api.friendship.repository.FriendshipRepository;
import it.downfall.reversky.api.notification.service.NotificationService;
import it.downfall.reversky.api.user.entity.User;
import it.downfall.reversky.api.user.exception.UserNotFoundException;
import it.downfall.reversky.api.user.service.UserService;

/**
 * Le parti di {@link FriendshipService} che il database non mostra: l'ora delle richieste presa dal {@link Clock} e
 * gli utenti delle liste caricati con una query sola, non uno per riga. Il comportamento delle amicizie è in
 * {@code FriendshipServiceIT}.
 */
class FriendshipServiceTest {

	private static final Instant NOW = Instant.parse("2026-12-06T10:00:00Z");

	private final FriendshipRepository friendshipRepository = mock(FriendshipRepository.class);
	private final UserService userService = mock(UserService.class);
	private final FriendshipService friendshipService = new FriendshipService(friendshipRepository, userService,
		mock(PendingInviteService.class), mock(NotificationService.class), Clock.fixed(NOW, ZoneOffset.UTC));

	private final User me = user(1, "me");
	private final User anna = user(2, "anna");
	private final User bruno = user(3, "bruno");
	private final User carla = user(4, "carla");

	@Test
	@DisplayName("A new request takes its time from the Clock")
	void sendRequest_createdAtFromClock() {
		// Arrange
		when(userService.getByUsername("anna")).thenReturn(anna);
		when(userService.getById(1)).thenReturn(me);
		when(userService.getById(2)).thenReturn(anna);
		when(friendshipRepository.findBetweenForUpdate(1, 2)).thenReturn(Optional.empty());
		ArgumentCaptor<Friendship> saved = ArgumentCaptor.forClass(Friendship.class);

		// Act
		FriendRequestResponse response = friendshipService.sendRequest(1, "anna");

		// Assert
		verify(friendshipRepository).saveAndFlush(saved.capture());
		assertThat(saved.getValue().getCreatedAt()).isEqualTo(NOW);
		assertThat(response.createdAt()).isEqualTo(NOW);
	}

	@Test
	@DisplayName("The friends list loads every friend with one lookup and keeps the order of the query")
	void findFriends_oneLookupInQueryOrder() {
		// Arrange
		when(friendshipRepository.findForUserWithStatus(FriendshipStatus.ACCEPTED, 1)).thenReturn(List.of(
			friendship(1, 3), friendship(2, 1), friendship(1, 4)));
		when(userService.getAllById(Set.of(2, 3, 4))).thenReturn(Map.of(2, anna, 3, bruno, 4, carla));

		// Act
		List<FriendResponse> friends = friendshipService.findFriends(1);

		// Assert
		assertThat(friends).extracting(FriendResponse::username).containsExactly("bruno", "anna", "carla");
		verify(userService).getAllById(Set.of(2, 3, 4));
		verify(userService, never()).getById(anyInt());
	}

	@Test
	@DisplayName("The request lists load both sides of every request with one lookup")
	void findRequests_oneLookupForBothSides() {
		// Arrange
		when(friendshipRepository.findReceivedWithStatus(FriendshipStatus.PENDING, 1)).thenReturn(List.of(
			friendship(2, 1), friendship(3, 1)));
		when(userService.getAllById(Set.of(1, 2, 3))).thenReturn(Map.of(1, me, 2, anna, 3, bruno));

		// Act
		List<FriendRequestResponse> requests = friendshipService.findIncomingRequests(1);

		// Assert
		assertThat(requests).extracting(FriendRequestResponse::requesterUsername).containsExactly("anna", "bruno");
		assertThat(requests).extracting(FriendRequestResponse::recipientUsername).containsOnly("me");
		verify(userService).getAllById(Set.of(1, 2, 3));
		verify(userService, never()).getById(anyInt());
	}

	@Test
	@DisplayName("Empty lists do not look up any user")
	void emptyLists_noLookup() {
		// Arrange
		when(friendshipRepository.findForUserWithStatus(any(), any())).thenReturn(List.of());
		when(friendshipRepository.findSentWithStatus(any(), any())).thenReturn(List.of());

		// Act
		List<FriendResponse> friends = friendshipService.findFriends(1);
		List<FriendRequestResponse> outgoing = friendshipService.findOutgoingRequests(1);

		// Assert
		assertThat(friends).isEmpty();
		assertThat(outgoing).isEmpty();
		verifyNoInteractions(userService);
	}

	@Test
	@DisplayName("A friend whose user no longer exists is a USER_NOT_FOUND, as with one lookup per row")
	void findFriends_missingUser_throwsUserNotFound() {
		// Arrange
		when(friendshipRepository.findForUserWithStatus(FriendshipStatus.ACCEPTED, 1)).thenReturn(List.of(
			friendship(1, 2)));
		when(userService.getAllById(Set.of(2))).thenReturn(Map.of());

		// Act + Assert
		assertThatThrownBy(() -> friendshipService.findFriends(1)).isInstanceOf(UserNotFoundException.class);
	}

	// --- supporto ---

	private static User user(Integer id, String username) {
		User user = new User(null, username, username + "@example.com", "hash", NOW);
		ReflectionTestUtils.setField(user, "id", id);
		return user;
	}

	private static Friendship friendship(Integer requesterId, Integer recipientId) {
		return new Friendship(requesterId, recipientId, NOW);
	}
}
