CREATE TABLE stripe_orders (
 id TEXT PRIMARY KEY, project TEXT NOT NULL, mode TEXT NOT NULL, buyer TEXT NOT NULL,
 tier TEXT NOT NULL, period TEXT NOT NULL, price TEXT NOT NULL, cents INTEGER NOT NULL,
 currency TEXT NOT NULL, session TEXT UNIQUE, customer TEXT, subscription TEXT UNIQUE,
 paid INTEGER DEFAULT 0, active INTEGER DEFAULT 1, ended INTEGER DEFAULT 0, updated INTEGER DEFAULT 0
);
CREATE INDEX stripe_buyer ON stripe_orders(project,mode,buyer);
CREATE TABLE stripe_receipts (event TEXT PRIMARY KEY, order_id TEXT NOT NULL);
CREATE TABLE stripe_payments (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL, intent TEXT UNIQUE, charge TEXT UNIQUE,
 expires INTEGER NOT NULL, refunded INTEGER DEFAULT 0
);
CREATE TABLE stripe_refunds (id TEXT PRIMARY KEY, payment TEXT NOT NULL, cents INTEGER NOT NULL);
