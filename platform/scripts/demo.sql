-- Вигадані дані лише для перевірки на своєму комп'ютері.
INSERT OR IGNORE INTO users (bnet_id, battletag, is_admin, created_at) VALUES ('demo-club', 'Клуб#1000', 1, 0), ('demo-marko', 'Марко#2481', 0, 0);
INSERT OR IGNORE INTO tournaments (slug, title, title_en, status, starts_at, places, reserves, rules_ua, rules_en, prizes_ua, prizes_en, created_at) VALUES
('battlegrounds-1', 'Battlegrounds №1', 'Battlegrounds #1', 'open', (unixepoch('now', '+7 days') / 86400 * 86400 + 61200) * 1000, 16, 2,
'Граємо Hearthstone Battlegrounds, соло, регіон Європа.' || char(10,10) || 'Лобі збирає суддя групи. Чекаємо на гравця до 10 хвилин.' || char(10,10) || 'Після кожної гри суддя вносить місця й додає знімок екрана. Якщо місце хибне, його можна оскаржити до завершення турніру.',
'We play Hearthstone Battlegrounds, solo, Europe region.' || char(10,10) || 'The judge of the group gathers the lobby. We wait for a player up to 10 minutes.' || char(10,10) || 'After each game the judge enters the places and adds a screenshot. A wrong place can be disputed until the tournament ends.',
'Призи оголосимо згодом.', 'Prizes will be announced later.', 0);

-- CS2: відкритий набір без команд. vitrolom: капітан першої вигаданої команди. Команди, рахунки й збій FACEIT додає панель «Тест». Посилання на FACEIT вигадане.
INSERT OR IGNORE INTO users (bnet_id, battletag, faceit_id, faceit_name, created_at) VALUES ('faceit:demo-1-1', 'vitrolom', 'demo-1-1', 'vitrolom', 0);
INSERT OR IGNORE INTO tournaments (slug, title, title_en, game, status, starts_at, places, reserves, final_bo, faceit_url, faceit_id, rules_ua, rules_en, prizes_ua, prizes_en, created_at) VALUES
('cs2-1', 'CS2 №1', 'CS2 #1', 'cs2', 'open', (unixepoch('now', '+9 days') / 86400 * 86400 + 57600) * 1000, 8, 0, 3,
'https://www.faceit.com/en/championship/00000000-0000-4000-8000-000000000001/demo', '00000000-0000-4000-8000-000000000001',
'Граємо CS2, 5 на 5, на FACEIT. Сітка до першої поразки, матчі до однієї перемоги, фінал до двох.' || char(10,10) || 'Команду реєструє капітан на FACEIT.',
'We play CS2, 5v5, on FACEIT. Single elimination, best of one, the final is best of three.' || char(10,10) || 'The captain registers the team on FACEIT.',
'Призи оголосимо згодом.', 'Prizes will be announced later.', 0);
