package it.downfall.reversky.api.support;

import java.time.Duration;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Riproduce in modo sicuro la corsa tra due richieste che passano entrambe il controllo {@code existsBy...} (API-73).
 * <p>
 * Una transazione scrive la riga che occupa il nome e resta aperta. Intanto parte la richiesta da provare: non vede la
 * riga (non ancora committata), passa il controllo e al salvataggio si ferma sul vincolo unico, in attesa dell'altra
 * transazione. Appena PostgreSQL la mostra in attesa di un lock, la prima transazione fa il commit e la richiesta trova
 * il vincolo: è il caso che senza traduzione diventerebbe un 500.
 * <p>
 * Come {@link TestCards} si crea nel test, senza {@code @Import}, così Spring riusa il contesto degli altri test.
 * Funziona solo se i test non girano in parallelo sullo stesso database, come oggi.
 */
public class TestRaces {

	private static final Duration TIMEOUT = Duration.ofSeconds(10);

	private final TransactionTemplate transactionTemplate;
	private final JdbcTemplate jdbcTemplate;

	public TestRaces(PlatformTransactionManager transactionManager, JdbcTemplate jdbcTemplate) {
		this.transactionTemplate = new TransactionTemplate(transactionManager);
		this.jdbcTemplate = jdbcTemplate;
	}

	/**
	 * @param firstInsert scrive (con flush) la riga che occupa il valore univoco; il commit arriva dopo
	 * @param request     la richiesta da provare, con lo stesso valore univoco
	 * @return l'eccezione lanciata da {@code request}, o null se è riuscita
	 * @throws AssertionError se la richiesta finisce senza fermarsi sul vincolo: la corsa non è stata riprodotta
	 */
	public Throwable raceAgainstUncommittedInsert(Runnable firstInsert, Runnable request) throws Exception {
		CountDownLatch inserted = new CountDownLatch(1);
		CountDownLatch commit = new CountDownLatch(1);
		ExecutorService executor = Executors.newFixedThreadPool(2);
		try {
			Future<?> holder = executor.submit(() -> transactionTemplate.executeWithoutResult(status -> {
				firstInsert.run();
				inserted.countDown();
				awaitQuietly(commit);
			}));
			if (!inserted.await(TIMEOUT.toMillis(), TimeUnit.MILLISECONDS)) {
				holder.get(1, TimeUnit.SECONDS);
				throw new AssertionError("The first insert did not happen in time");
			}

			Future<Throwable> attempt = executor.submit(() -> {
				try {
					request.run();
					return null;
				} catch (Throwable error) {
					return error;
				}
			});
			waitUntilBlockedOnLock(attempt);

			commit.countDown();
			holder.get(TIMEOUT.toMillis(), TimeUnit.MILLISECONDS);
			return attempt.get(TIMEOUT.toMillis(), TimeUnit.MILLISECONDS);
		} finally {
			commit.countDown();
			executor.shutdownNow();
		}
	}

	// La richiesta è arrivata al salvataggio quando PostgreSQL mostra una sessione in attesa di un lock
	private void waitUntilBlockedOnLock(Future<Throwable> attempt) throws Exception {
		long deadline = System.nanoTime() + TIMEOUT.toNanos();
		while (System.nanoTime() < deadline) {
			Long waiting = jdbcTemplate.queryForObject("""
				SELECT count(*) FROM pg_stat_activity
				WHERE datname = current_database() AND wait_event_type = 'Lock'
				""", Long.class);
			if (waiting != null && waiting > 0) {
				return;
			}
			if (attempt.isDone()) {
				throw new AssertionError("The request ended before reaching the unique constraint", attempt.get());
			}
			Thread.sleep(10);
		}
		throw new AssertionError("The request never waited on the unique constraint");
	}

	private static void awaitQuietly(CountDownLatch latch) {
		try {
			if (!latch.await(TIMEOUT.toMillis(), TimeUnit.MILLISECONDS)) {
				throw new IllegalStateException("The race was never released");
			}
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new IllegalStateException(e);
		}
	}
}
