CREATE TABLE IF NOT EXISTS stripe_orders (
 id TEXT PRIMARY KEY, project TEXT NOT NULL, buyer TEXT NOT NULL,
 tier TEXT NOT NULL, period TEXT NOT NULL, price TEXT NOT NULL,
 cents INTEGER NOT NULL, currency TEXT NOT NULL, live INTEGER NOT NULL,
 customer TEXT, session TEXT UNIQUE, intent TEXT UNIQUE, subscription TEXT UNIQUE,
 paid INTEGER NOT NULL DEFAULT 0, ended INTEGER NOT NULL DEFAULT 0,
 refunded INTEGER NOT NULL DEFAULT 0, paid_at TEXT
);
CREATE INDEX IF NOT EXISTS stripe_buyer ON stripe_orders(project,buyer,live);
CREATE TABLE IF NOT EXISTS stripe_receipts (event_id TEXT PRIMARY KEY, nonce TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS stripe_refunds (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, cents INTEGER NOT NULL);
