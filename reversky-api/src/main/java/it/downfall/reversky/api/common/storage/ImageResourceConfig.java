package it.downfall.reversky.api.common.storage;

import java.time.Duration;

import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import lombok.RequiredArgsConstructor;

/**
 * Serve le immagini caricate su {@code GET /images/<percorso>}, senza token (SecurityConfig), così il frontend le
 * usa direttamente in un {@code <img>}. Il resource handler di Spring rifiuta i percorsi che escono dalla cartella.
 * <p>
 * Ogni caricamento ha un nome nuovo e un file non cambia mai: il browser può tenerlo in cache a lungo.
 * <p>
 * Se il file non è nella cartella, si cerca tra le illustrazioni dei dati iniziali dentro il jar ({@value #SEED_IMAGES},
 * API-64): carte e fazioni di V15 hanno subito la loro immagine, senza copiare file. Un caricamento dal backoffice
 * scrive un percorso nuovo nella cartella e non tocca mai quelle del jar.
 */
@Configuration
@RequiredArgsConstructor
public class ImageResourceConfig implements WebMvcConfigurer {

	/** Illustrazioni dei dati iniziali, servite quando il percorso non è nella cartella delle immagini. */
	public static final String SEED_IMAGES = "classpath:/seed-images/";

	private final ImageStorage imageStorage;

	@Override
	public void addResourceHandlers(ResourceHandlerRegistry registry) {
		registry.addResourceHandler(ImageStorage.URL_PREFIX + "**")
			.addResourceLocations(imageStorage.getRoot().toUri().toString(), SEED_IMAGES)
			.setCacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic());
	}
}
