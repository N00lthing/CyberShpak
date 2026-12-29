-- CS2: команди реєструються на FACEIT, у нас склад, сітка й рахунки. Наявні таблиці Hearthstone не змінюються.
ALTER TABLE users ADD COLUMN faceit_id TEXT;               -- людина без Battle.net має bnet_id 'faceit:<id>'
ALTER TABLE users ADD COLUMN faceit_name TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX users_faceit ON users(faceit_id) WHERE faceit_id IS NOT NULL;
ALTER TABLE tournaments ADD COLUMN game TEXT NOT NULL DEFAULT 'hs' CHECK (game IN ('hs','cs2'));
ALTER TABLE tournaments ADD COLUMN faceit_url TEXT NOT NULL DEFAULT '';
ALTER TABLE tournaments ADD COLUMN faceit_id TEXT;         -- championship_id з посилання
ALTER TABLE tournaments ADD COLUMN final_bo INTEGER NOT NULL DEFAULT 3 CHECK (final_bo IN (1,3));
ALTER TABLE tournaments ADD COLUMN bracket_at INTEGER;     -- сітку опубліковано
ALTER TABLE tournaments ADD COLUMN sync_try INTEGER;       -- остання спроба оновити дані FACEIT
ALTER TABLE tournaments ADD COLUMN sync_at INTEGER;        -- остання вдала
ALTER TABLE tournaments ADD COLUMN sync_error TEXT NOT NULL DEFAULT ''; -- '', 'key', 'missing', 'busy', 'down', 'pairs'
ALTER TABLE log ADD COLUMN match_id INTEGER;
CREATE TABLE teams (
  id INTEGER PRIMARY KEY,
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  faceit_id TEXT,                      -- NULL: команду додав клуб
  faceit_url TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'in' CHECK (state IN ('in','out')),
  created_at INTEGER NOT NULL,
  UNIQUE (tournament_id, faceit_id)
);
CREATE TABLE members (
  id INTEGER PRIMARY KEY,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  faceit_id TEXT, nickname TEXT NOT NULL,
  level INTEGER,                       -- рівень FACEIT 1-10, NULL: невідомий
  captain INTEGER NOT NULL DEFAULT 0, sub INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX members_team ON members(team_id);
CREATE INDEX members_faceit ON members(faceit_id);
CREATE TABLE matches (
  id INTEGER PRIMARY KEY,
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  round INTEGER NOT NULL, slot INTEGER NOT NULL, -- переможці slot 2k і 2k+1 зустрічаються в наступному раунді у slot k
  best_of INTEGER NOT NULL DEFAULT 1,
  team_a INTEGER REFERENCES teams(id), team_b INTEGER REFERENCES teams(id),
  starts_at INTEGER, started_at INTEGER, finished_at INTEGER,
  status TEXT NOT NULL DEFAULT 'wait' CHECK (status IN ('wait','live','await','done')), -- await: зіграно, рахунку ще немає
  score_a INTEGER, score_b INTEGER,    -- матч до однієї перемоги: раунди карти; фінал: виграні карти
  maps TEXT NOT NULL DEFAULT '[]',     -- [{"map","a","b"}]
  winner INTEGER REFERENCES teams(id),
  how TEXT NOT NULL DEFAULT '' CHECK (how IN ('','walkover','bye')),
  manual INTEGER NOT NULL DEFAULT 0,   -- рахунок вніс клуб: FACEIT його не перезаписує
  saved_by TEXT NOT NULL DEFAULT '', reason TEXT NOT NULL DEFAULT '',
  faceit_id TEXT, faceit_url TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 0,
  UNIQUE (tournament_id, round, slot)
);
CREATE TABLE seekers (                 -- гравці без команди; контакт бачить лише клуб
  id INTEGER PRIMARY KEY,
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  hash TEXT NOT NULL,                  -- sha-256 від токена в cookie: так запис можна скасувати без акаунта
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  nickname TEXT NOT NULL, level INTEGER, role TEXT NOT NULL, contact TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'wait' CHECK (state IN ('wait','found','gone')),
  team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
  note TEXT NOT NULL DEFAULT '',       -- що клуб написав гравцеві
  created_at INTEGER NOT NULL,
  UNIQUE (tournament_id, hash)
);