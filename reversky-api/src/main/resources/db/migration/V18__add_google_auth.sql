-- Accesso con Google (docs/autenticazione): un account può non avere la password,
-- ma deve avere almeno un modo per entrare, la password o l'identità Google.
-- V18 e non V16: V16 è già usato da V16__insert_mini_standard_premium_packs.sql e da
-- V16__add_starter_decks_and_match_reward.sql su altri branch, e V17 resta a uno dei due.
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

ALTER TABLE users ADD COLUMN google_uid VARCHAR(128);
ALTER TABLE users ADD CONSTRAINT uq_users_google_uid UNIQUE (google_uid);

ALTER TABLE users ADD CONSTRAINT chk_users_auth_method CHECK (password_hash IS NOT NULL OR google_uid IS NOT NULL);
