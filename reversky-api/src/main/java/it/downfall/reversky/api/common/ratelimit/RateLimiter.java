package it.downfall.reversky.api.common.ratelimit;

import java.time.Duration;
import java.util.EnumMap;
import java.util.Map;

import org.springframework.stereotype.Component;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;

import io.github.bucket4j.Bucket;
import io.github.bucket4j.ConsumptionProbe;
import it.downfall.reversky.api.common.exception.TooManyRequestsException;
import it.downfall.reversky.api.common.ratelimit.RateLimitProperties.LimitSpec;

/**
 * Limitatore di richieste in memoria basato su Bucket4j e cache Caffeine a dimensione limitata.
 */
@Component
public class RateLimiter {

	private static final long MAX_BUCKETS = 100_000L;

	private final Map<RateLimitRule, LimitSpec> specs;
	private final Cache<String, Bucket> buckets;

	public RateLimiter(RateLimitProperties properties) {
		Map<RateLimitRule, LimitSpec> loaded = new EnumMap<>(RateLimitRule.class);
		Duration maxWindow = Duration.ZERO;
		for (RateLimitRule rule : RateLimitRule.values()) {
			LimitSpec spec = properties.specFor(rule);
			loaded.put(rule, spec);
			if (spec.window().compareTo(maxWindow) > 0) {
				maxWindow = spec.window();
			}
		}
		this.specs = Map.copyOf(loaded);
		this.buckets = Caffeine.newBuilder()
			.maximumSize(MAX_BUCKETS)
			.expireAfterAccess(maxWindow)
			.build();
	}

	/**
	 * Consuma un gettone per {@code rule + key}; se il bucket è vuoto lancia {@link TooManyRequestsException}.
	 */
	public void check(RateLimitRule rule, String key) {
		ConsumptionProbe probe = bucket(rule, key).tryConsumeAndReturnRemaining(1);
		if (!probe.isConsumed()) {
			long retryAfterSeconds = (long) Math.ceil(probe.getNanosToWaitForRefill() / 1_000_000_000.0);
			throw new TooManyRequestsException(Math.max(1L, retryAfterSeconds));
		}
	}

	/**
	 * Prova a consumare un gettone per {@code rule + key} senza lanciare eccezioni.
	 *
	 * @return {@code true} se il gettone è stato consumato, {@code false} se il limite è stato superato
	 */
	public boolean tryConsume(RateLimitRule rule, String key) {
		return bucket(rule, key).tryConsume(1);
	}

	private Bucket bucket(RateLimitRule rule, String key) {
		String cacheKey = rule.name() + ":" + rule.normalizeKey(key);
		return buckets.get(cacheKey, ignored -> createBucket(specs.get(rule)));
	}

	private Bucket createBucket(LimitSpec spec) {
		return Bucket.builder()
			.addLimit(limit -> limit.capacity(spec.capacity()).refillGreedy(spec.capacity(), spec.window()))
			.build();
	}
}
