CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  track TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'awaiting' CHECK (status IN ('awaiting', 'paid', 'making', 'posted', 'refunded')),
  wax TEXT NOT NULL,
  initials TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('note', 'link')),
  note TEXT NOT NULL,
  link TEXT NOT NULL,
  password TEXT NOT NULL,
  address TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  buyer_name TEXT NOT NULL DEFAULT '',
  buyer_email TEXT NOT NULL DEFAULT '',
  session TEXT NOT NULL DEFAULT '',
  payment TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  paid_at INTEGER,
  posted_at INTEGER,
  erased INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS orders_by_status ON orders (status, paid_at);

CREATE TABLE IF NOT EXISTS tries (
  who TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS tries_by_who ON tries (who, at);
