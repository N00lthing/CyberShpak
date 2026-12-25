-- Вигадані дані лише для перевірки на своєму комп'ютері.
INSERT OR IGNORE INTO users (bnet_id, battletag, is_admin, created_at) VALUES ('demo-club', 'Клуб#1000', 1, 0), ('demo-marko', 'Марко#2481', 0, 0);
INSERT OR IGNORE INTO tournaments (slug, title, title_en, status, starts_at, places, reserves, rules_ua, rules_en, prizes_ua, prizes_en, created_at) VALUES
('battlegrounds-1', 'Battlegrounds №1', 'Battlegrounds #1', 'open', (unixepoch('now', '+7 days') / 86400 * 86400 + 61200) * 1000, 16, 2,
'Граємо Hearthstone Battlegrounds, соло, регіон Європа.' || char(10,10) || 'Лобі збирає суддя групи. Чекаємо на гравця до 10 хвилин.' || char(10,10) || 'Після кожної гри суддя вносить місця й додає знімок екрана. Якщо місце хибне, його можна оскаржити до завершення турніру.',
'We play Hearthstone Battlegrounds, solo, Europe region.' || char(10,10) || 'The judge of the group gathers the lobby. We wait for a player up to 10 minutes.' || char(10,10) || 'After each game the judge enters the places and adds a screenshot. A wrong place can be disputed until the tournament ends.',
'Призи оголосимо згодом.', 'Prizes will be announced later.', 0);
