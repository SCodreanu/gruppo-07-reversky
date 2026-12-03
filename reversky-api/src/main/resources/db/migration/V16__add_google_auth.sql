ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE users ADD COLUMN google_uid VARCHAR(128) UNIQUE;
ALTER TABLE users ADD CONSTRAINT chk_users_auth_method CHECK (password_hash IS NOT NULL OR google_uid IS NOT NULL);