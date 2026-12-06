package it.downfall.reversky.api.catalog.service;

import static it.downfall.reversky.api.support.TestUsers.uniqueSuffix;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Comparator;
import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.PlatformTransactionManager;

import it.downfall.reversky.api.TestcontainersConfiguration;
import it.downfall.reversky.api.catalog.dto.FactionRequest;
import it.downfall.reversky.api.catalog.dto.AdminFactionResponse;
import it.downfall.reversky.api.catalog.dto.FactionResponse;
import it.downfall.reversky.api.catalog.entity.Faction;
import it.downfall.reversky.api.catalog.exception.FactionNameAlreadyUsedException;
import it.downfall.reversky.api.catalog.exception.FactionNotFoundException;
import it.downfall.reversky.api.catalog.repository.FactionRepository;
import it.downfall.reversky.api.common.mail.EmailSender;
import it.downfall.reversky.api.support.TestRaces;
import it.downfall.reversky.api.support.TestUsers;

/**
 * {@link FactionService} su un PostgreSQL vero (docs/backoffice, "Dati di riferimento").
 * <p>
 * Le fazioni non si cancellano, quindi restano nel database tra un test e l'altro: ogni test
 * usa nomi casuali e controlla solo le proprie fazioni.
 */
@Import({TestcontainersConfiguration.class, TestUsers.class})
@SpringBootTest
class FactionServiceIT {

	@Autowired
	private FactionService factionService;

	@Autowired
	private FactionRepository factionRepository;

	// Non serve al test: con la stessa configurazione di AuthServiceIT, Spring riusa
	// il contesto già avviato (e il suo container) invece di crearne uno nuovo.
	@MockitoBean
	private EmailSender emailSender;

	@Autowired
	private PlatformTransactionManager transactionManager;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	@Autowired
	private TestUsers testUsers;

	@Test
	@DisplayName("A valid request creates the faction and returns it with its id")
	void create_validRequest_returnsSavedFaction() {
		// Arrange
		String name = uniqueName();

		// Act
		AdminFactionResponse response = factionService.create(testUsers.adminId(), new FactionRequest(name, "factions/test.svg", "A test faction"));

		// Assert
		assertThat(response.id()).isNotNull();
		assertThat(response.name()).isEqualTo(name);
		assertThat(response.emblemPath()).isEqualTo("factions/test.svg");
		assertThat(response.description()).isEqualTo("A test faction");
		assertThat(factionRepository.findById(response.id())).isPresent();
	}

	@Test
	@DisplayName("The description is optional")
	void create_withoutDescription_savesNullDescription() {
		// Act
		AdminFactionResponse response = factionService.create(testUsers.adminId(), new FactionRequest(uniqueName(), "factions/test.svg", null));

		// Assert
		assertThat(response.description()).isNull();
	}

	@Test
	@DisplayName("A name already used by another faction is rejected")
	void create_nameAlreadyUsed_throwsNameAlreadyUsed() {
		// Arrange
		String name = uniqueName();
		factionService.create(testUsers.adminId(), request(name));

		// Act + Assert
		assertThatThrownBy(() -> factionService.create(testUsers.adminId(), request(name)))
			.isInstanceOf(FactionNameAlreadyUsedException.class);
	}

	@Test
	@DisplayName("The list contains every faction, sorted by id")
	void findAll_afterCreatingTwo_returnsThemInIdOrder() {
		// Arrange
		AdminFactionResponse first = factionService.create(testUsers.adminId(), request(uniqueName()));
		AdminFactionResponse second = factionService.create(testUsers.adminId(), request(uniqueName()));

		// Act
		List<FactionResponse> factions = factionService.findAll();

		// Assert
		assertThat(factions).isSortedAccordingTo(Comparator.comparing(FactionResponse::id));
		// create restituisce la risposta del backoffice, con i tag: si confrontano gli id
		List<Integer> ids = factions.stream().map(FactionResponse::id).toList();
		assertThat(ids.indexOf(first.id())).isLessThan(ids.indexOf(second.id()));
	}

	@Test
	@DisplayName("An update changes name, emblem and description, and is saved")
	void update_existingFaction_changesAllFields() {
		// Arrange
		AdminFactionResponse created = factionService.create(testUsers.adminId(), request(uniqueName()));
		String newName = uniqueName();

		// Act
		AdminFactionResponse response = factionService.update(testUsers.adminId(), created.id(), new FactionRequest(newName, "factions/new.svg", "New text"));

		// Assert
		assertThat(response.name()).isEqualTo(newName);
		Faction saved = factionRepository.findById(created.id()).orElseThrow();
		assertThat(saved.getName()).isEqualTo(newName);
		assertThat(saved.getEmblemPath()).isEqualTo("factions/new.svg");
		assertThat(saved.getDescription()).isEqualTo("New text");
	}

	@Test
	@DisplayName("An update that keeps the same name is not a conflict with itself")
	void update_sameName_keepsTheName() {
		// Arrange
		String name = uniqueName();
		AdminFactionResponse created = factionService.create(testUsers.adminId(), request(name));

		// Act
		AdminFactionResponse response = factionService.update(testUsers.adminId(), created.id(), new FactionRequest(name, "factions/other.svg", "Only the text changes"));

		// Assert
		assertThat(response.name()).isEqualTo(name);
		assertThat(response.description()).isEqualTo("Only the text changes");
	}

	@Test
	@DisplayName("An update cannot take the name of another faction")
	void update_nameOfAnotherFaction_throwsNameAlreadyUsed() {
		// Arrange
		String takenName = uniqueName();
		factionService.create(testUsers.adminId(), request(takenName));
		AdminFactionResponse other = factionService.create(testUsers.adminId(), request(uniqueName()));

		// Act + Assert
		assertThatThrownBy(() -> factionService.update(testUsers.adminId(), other.id(), request(takenName)))
			.isInstanceOf(FactionNameAlreadyUsedException.class);
	}

	@Test
	@DisplayName("Updating a faction that does not exist is rejected")
	void update_unknownId_throwsNotFound() {
		// Act + Assert
		assertThatThrownBy(() -> factionService.update(testUsers.adminId(), Integer.MAX_VALUE, request(uniqueName())))
			.isInstanceOf(FactionNotFoundException.class);
	}

	@Test
	@DisplayName("A missing faction is reported before a taken name")
	void update_unknownIdAndTakenName_throwsNotFound() {
		// Arrange
		String takenName = uniqueName();
		factionService.create(testUsers.adminId(), request(takenName));

		// Act + Assert
		assertThatThrownBy(() -> factionService.update(testUsers.adminId(), Integer.MAX_VALUE, request(takenName)))
			.isInstanceOf(FactionNotFoundException.class);
	}

	// --- richieste contemporanee (API-73) ---

	@Test
	@DisplayName("Two creations with the same name at the same time: the second gets 409, not 500")
	void create_sameNameConcurrently_throwsNameAlreadyUsed() throws Exception {
		// Arrange
		String name = uniqueName();

		// Act
		Throwable error = races().raceAgainstUncommittedInsert(
			() -> factionRepository.saveAndFlush(new Faction(name, "factions/test.svg", null)),
			() -> factionService.create(testUsers.adminId(), request(name)));

		// Assert
		assertThat(error).isInstanceOf(FactionNameAlreadyUsedException.class);
	}

	@Test
	@DisplayName("A rename to a name taken at the same time gets 409, not 500, and the faction keeps its name")
	void update_nameTakenConcurrently_throwsNameAlreadyUsed() throws Exception {
		// Arrange
		AdminFactionResponse faction = factionService.create(testUsers.adminId(), request(uniqueName()));
		String name = uniqueName();

		// Act
		Throwable error = races().raceAgainstUncommittedInsert(
			() -> factionRepository.saveAndFlush(new Faction(name, "factions/test.svg", null)),
			() -> factionService.update(testUsers.adminId(), faction.id(), request(name)));

		// Assert
		assertThat(error).isInstanceOf(FactionNameAlreadyUsedException.class);
		assertThat(factionRepository.findById(faction.id()).orElseThrow().getName()).isEqualTo(faction.name());
	}

	private TestRaces races() {
		return new TestRaces(transactionManager, jdbcTemplate);
	}

	private static String uniqueName() {
		return "Faction " + uniqueSuffix();
	}

	private static FactionRequest request(String name) {
		return new FactionRequest(name, "factions/test.svg", "A test faction");
	}
}
