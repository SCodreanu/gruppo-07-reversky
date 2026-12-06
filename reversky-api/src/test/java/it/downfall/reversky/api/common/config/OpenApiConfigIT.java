package it.downfall.reversky.api.common.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import it.downfall.reversky.api.TestcontainersConfiguration;
import it.downfall.reversky.api.common.mail.EmailSender;
import it.downfall.reversky.api.support.TestUsers;

/**
 * Swagger UI e documento OpenAPI raggiungibili senza token (docs/api-rest, "Swagger / OpenAPI").
 * <p>
 * Lo schema {@code bearerAuth} e il suo uso sugli endpoint protetti sono controllati in
 * AuthControllerIT e UserControllerIT, vicino agli endpoint a cui si riferiscono.
 * <p>
 * L'id dell'utente corrente ({@code @CurrentUserId}, API-74) arriva dal token e non compare come parametro.
 */
@Import({TestcontainersConfiguration.class, TestUsers.class})
@SpringBootTest
@AutoConfigureMockMvc
class OpenApiConfigIT {

	@Autowired
	private MockMvc mockMvc;

	// Non serve al test: con la stessa configurazione di AuthControllerIT, Spring riusa
	// il contesto già avviato (e il suo container) invece di crearne uno nuovo.
	@MockitoBean
	private EmailSender emailSender;

	// Nomi del parametro @CurrentUserId nei controller: senza @Parameter(hidden = true) comparirebbero in query
	private static final List<String> CURRENT_USER_NAMES = List.of("userId", "adminId", "jwt");
	private static final String AUDIT_LOGS_PATH = "/api/v1/admin/audit-logs";

	@Test
	@DisplayName("/swagger-ui.html redirects to the Swagger UI page")
	void swaggerUiPath_withoutToken_redirectsToIndex() throws Exception {
		// Act + Assert: è l'indirizzo di springdoc.swagger-ui.path in application.properties
		mockMvc.perform(get("/swagger-ui.html"))
			.andExpect(status().is3xxRedirection())
			.andExpect(header().string(HttpHeaders.LOCATION, containsString("/swagger-ui/index.html")));
	}

	@Test
	@DisplayName("The Swagger UI page is served without a token")
	void swaggerUiIndex_withoutToken_returnsHtml() throws Exception {
		// Act + Assert
		mockMvc.perform(get("/swagger-ui/index.html"))
			.andExpect(status().isOk())
			.andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_HTML));
	}

	@Test
	@DisplayName("The OpenAPI document has the title and version of OpenApiConfig")
	void apiDocs_withoutToken_returnsApiInfo() throws Exception {
		// Act + Assert
		mockMvc.perform(get("/v3/api-docs"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.info.title").value("Reversky API"))
			.andExpect(jsonPath("$.info.version").value("v1"));
	}

	@Test
	@DisplayName("No operation asks for the current user id: @CurrentUserId is hidden from the OpenAPI document")
	void apiDocs_currentUserId_notAParameter() throws Exception {
		// Act
		String json = mockMvc.perform(get("/v3/api-docs"))
			.andExpect(status().isOk())
			.andReturn().getResponse().getContentAsString();
		Map<String, Map<String, Map<String, Object>>> paths = JsonPath.read(json, "$.paths");
		List<String> currentUserParameters = new ArrayList<>();
		paths.forEach((path, operations) -> operations.forEach((method, operation) -> {
			@SuppressWarnings("unchecked")
			List<Map<String, Object>> parameters = (List<Map<String, Object>>) operation.getOrDefault("parameters",
				List.of());
			parameters.stream()
				// userId nel percorso (es. DELETE /friends/{userId}) è un altro utente, non quello corrente
				.filter(parameter -> !"path".equals(parameter.get("in")))
				.map(parameter -> (String) parameter.get("name"))
				.filter(name -> CURRENT_USER_NAMES.contains(name))
				// adminId di GET /admin/audit-logs è il filtro per admin, non l'admin corrente
				.filter(name -> !(path.equals(AUDIT_LOGS_PATH) && name.equals("adminId")))
				.forEach(name -> currentUserParameters.add(method.toUpperCase() + " " + path + " " + name));
		}));

		// Assert
		assertThat(currentUserParameters).isEmpty();
		assertThat(JsonPath.<Map<String, Object>>read(json, "$.paths['/api/v1/users/me'].get"))
			.doesNotContainKey("parameters");
	}

	@Test
	@DisplayName("Every operation has a tag, a summary, a description, a success response and described parameters (API-59)")
	void apiDocs_everyOperation_documented() throws Exception {
		// Act
		List<String> problems = new ArrayList<>();
		operations().forEach((name, operation) -> {
			if (!(operation.get("tags") instanceof List<?> tags) || tags.isEmpty()) {
				problems.add(name + ": no tag");
			}
			if (isBlank(operation.get("summary"))) {
				problems.add(name + ": no summary");
			}
			if (isBlank(operation.get("description"))) {
				problems.add(name + ": no description");
			}
			if (responseCodes(operation).stream().noneMatch(code -> code.startsWith("2"))) {
				problems.add(name + ": no 2xx response");
			}
			parameters(operation).stream()
				.filter(parameter -> isBlank(parameter.get("description")))
				.forEach(parameter -> problems.add(name + ": parameter " + parameter.get("name") + " without description"));
		});

		// Assert
		assertThat(problems).isEmpty();
	}

	@Test
	@DisplayName("Protected operations show the Bearer token and document 401; admin ones also 403 (API-59)")
	void apiDocs_protectedOperations_showBearerToken() throws Exception {
		// Act: un endpoint che documenta 401 richiede il token, e uno che richiede il token documenta 401. Login,
		// rinnovo e Google sono pubblici: il loro 401 riguarda le credenziali, non l'access token
		List<String> problems = new ArrayList<>();
		operations().forEach((name, operation) -> {
			boolean bearer = operation.get("security") instanceof List<?> security && !security.isEmpty();
			Set<String> codes = responseCodes(operation);
			if (codes.contains("401") && !bearer && !name.contains(" /api/v1/auth/")) {
				problems.add(name + ": documents 401 but has no Bearer token");
			}
			if (bearer && !codes.contains("401")) {
				problems.add(name + ": has the Bearer token but does not document 401");
			}
			if (name.contains(" /api/v1/admin/") && !codes.contains("403")) {
				problems.add(name + ": admin endpoint without 403");
			}
		});

		// Assert
		assertThat(problems).isEmpty();
	}

	/**
	 * Le operazioni del documento OpenAPI, con il nome "METODO /percorso".
	 */
	private Map<String, Map<String, Object>> operations() throws Exception {
		String json = mockMvc.perform(get("/v3/api-docs"))
			.andExpect(status().isOk())
			.andReturn().getResponse().getContentAsString();
		Map<String, Map<String, Map<String, Object>>> paths = JsonPath.read(json, "$.paths");
		Map<String, Map<String, Object>> operations = new TreeMap<>();
		paths.forEach((path, pathOperations) -> pathOperations.forEach(
			(method, operation) -> operations.put(method.toUpperCase() + " " + path, operation)));
		return operations;
	}

	@SuppressWarnings("unchecked")
	private static Set<String> responseCodes(Map<String, Object> operation) {
		return ((Map<String, Object>) operation.getOrDefault("responses", Map.of())).keySet();
	}

	@SuppressWarnings("unchecked")
	private static List<Map<String, Object>> parameters(Map<String, Object> operation) {
		return (List<Map<String, Object>>) operation.getOrDefault("parameters", List.of());
	}

	private static boolean isBlank(Object value) {
		return !(value instanceof String text) || text.isBlank();
	}
}
