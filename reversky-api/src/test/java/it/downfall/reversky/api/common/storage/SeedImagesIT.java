package it.downfall.reversky.api.common.storage;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import it.downfall.reversky.api.TestcontainersConfiguration;
import it.downfall.reversky.api.common.mail.EmailSender;
import it.downfall.reversky.api.support.TestUsers;

/**
 * Illustrazioni dei dati iniziali servite dal jar ({@link ImageResourceConfig#SEED_IMAGES}, API-64) quando il percorso
 * non è nella cartella delle immagini caricate.
 */
@Import({TestcontainersConfiguration.class, TestUsers.class})
@SpringBootTest
@AutoConfigureMockMvc
class SeedImagesIT {

	@Autowired
	private MockMvc mockMvc;

	// Non serve al test: stessa configurazione degli altri ControllerIT, così Spring riusa il contesto
	@MockitoBean
	private EmailSender emailSender;

	@Test
	@DisplayName("A seeded card illustration is served without a token, as WebP, with a long cache")
	void get_seedCardImage_returnsFile() throws Exception {
		// Act + Assert
		mockMvc.perform(get("/images/cards/ash-raven.webp"))
			.andExpect(status().isOk())
			.andExpect(content().contentType("image/webp"))
			.andExpect(header().string(HttpHeaders.CACHE_CONTROL, "max-age=31536000, public"));
	}

	@Test
	@DisplayName("A seeded faction emblem is served too")
	void get_seedFactionEmblem_returnsFile() throws Exception {
		// Act + Assert
		mockMvc.perform(get("/images/factions/wound.webp"))
			.andExpect(status().isOk())
			.andExpect(content().contentType("image/webp"));
	}

	@Test
	@DisplayName("A path with no file in the folder nor in the seed is 404")
	void get_missingImage_returns404() throws Exception {
		// Act + Assert
		mockMvc.perform(get("/images/cards/the-index-maw.webp"))
			.andExpect(status().isNotFound());
	}
}
