-- Усі часи: мілісекунди UTC. Булеві: 0/1.
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  bnet_id TEXT NOT NULL UNIQUE,
  battletag TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  rotaract TEXT NOT NULL DEFAULT '',
  is_admin INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE sessions (
  hash TEXT PRIMARY KEY,               -- sha-256 від токена, сам токен лише в cookie
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE tournaments (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  title_en TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','open','live','finished','cancelled')),
  starts_at INTEGER,
  places INTEGER NOT NULL DEFAULT 16 CHECK (places BETWEEN 5 AND 16),
  reserves INTEGER NOT NULL DEFAULT 2 CHECK (reserves BETWEEN 0 AND 16),
  rules_ua TEXT NOT NULL DEFAULT '', rules_en TEXT NOT NULL DEFAULT '',
  prizes_ua TEXT NOT NULL DEFAULT '', prizes_en TEXT NOT NULL DEFAULT '',
  donate_url TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',     -- причина перенесення або скасування
  prev_start INTEGER, confirm_by INTEGER,
  settled_at INTEGER,                  -- чекін закрито, запасні отримали місця
  final_judge INTEGER,                 -- entries.id
  created_at INTEGER NOT NULL
);
CREATE TABLE entries (
  id INTEGER PRIMARY KEY,
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  state TEXT NOT NULL CHECK (state IN ('in','reserve','rejected','withdrawn','replaced')),
  queued_at INTEGER NOT NULL,          -- місце в черзі запасних
  checked_at INTEGER, confirmed_at INTEGER, promoted_at INTEGER,
  reject_reason TEXT NOT NULL DEFAULT '',
  judge TEXT CHECK (judge IN ('A','B','S')), judge_at INTEGER,
  ack_judge INTEGER,                   -- entries.id судді, якого гравець уже додав у друзі
  grp TEXT CHECK (grp IN ('A','B','S')),
  finalist INTEGER NOT NULL DEFAULT 0,
  UNIQUE (tournament_id, user_id)
);
CREATE INDEX entries_user ON entries(user_id);
CREATE TABLE games (
  id INTEGER PRIMARY KEY,
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  stage TEXT NOT NULL CHECK (stage IN ('A','B','S','F')),
  no INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'wait' CHECK (status IN ('wait','lobby','playing','saved')),
  lobby_at INTEGER, started_at INTEGER, saved_at INTEGER,
  saved_by TEXT NOT NULL DEFAULT '', saved_admin INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 0,
  UNIQUE (tournament_id, stage, no)
);
-- Присутність у лобі й місце після гри. place = NULL, доки місць немає; absent: не з'явився, 0 очок.
CREATE TABLE seats (
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  here INTEGER NOT NULL DEFAULT 0, absent INTEGER NOT NULL DEFAULT 0,
  help_at INTEGER,
  place INTEGER, place_to INTEGER, points REAL,
  PRIMARY KEY (game_id, entry_id)
) WITHOUT ROWID;
CREATE TABLE shots (                   -- D1 приймає рядок до 2 МБ, знімок стискаємо в браузері
  game_id INTEGER PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
  mime TEXT NOT NULL, bytes BLOB NOT NULL
);
CREATE TABLE disputes (
  id INTEGER PRIMARY KEY,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  claimed INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open','fixed','kept')),
  created_at INTEGER NOT NULL, answer TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX disputes_open ON disputes(game_id, entry_id) WHERE state = 'open';
CREATE TABLE log (                     -- кожне виправлення з іменем і часом
  id INTEGER PRIMARY KEY,
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  game_id INTEGER, actor TEXT NOT NULL, what_ua TEXT NOT NULL, what_en TEXT NOT NULL, at INTEGER NOT NULL
);
CREATE INDEX log_game ON log(game_id);
CREATE TABLE friends (                 -- позначки судді, хто вже прийняв запит у друзі
  judge_user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  PRIMARY KEY (judge_user, entry_id)
) WITHOUT ROWID;
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
