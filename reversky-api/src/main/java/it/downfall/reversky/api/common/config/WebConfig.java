package it.downfall.reversky.api.common.config;

import java.util.List;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import it.downfall.reversky.api.common.security.CurrentUserIdResolver;
import lombok.RequiredArgsConstructor;

/**
 * Configurazione di Spring MVC. Registra il resolver per l'annotazione {@code @CurrentUserId}.
 */
@Configuration
@RequiredArgsConstructor
public class WebConfig implements WebMvcConfigurer {

	private final CurrentUserIdResolver currentUserIdResolver;

	@Override
	public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
		resolvers.add(currentUserIdResolver);
	}
}