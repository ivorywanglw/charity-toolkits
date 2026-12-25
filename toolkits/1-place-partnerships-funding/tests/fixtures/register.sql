CREATE TABLE IF NOT EXISTS register_meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
DROP TABLE IF EXISTS register_0123456789abcdef_text;
DROP TABLE IF EXISTS register_0123456789abcdef;
CREATE TABLE register_0123456789abcdef(id INTEGER PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL, registered_on TEXT, removed_on TEXT, warning TEXT, income INTEGER, accounts_to TEXT, purpose TEXT, who TEXT, what TEXT, how TEXT, website TEXT, postcode TEXT, area TEXT, lat REAL, lng REAL, page INTEGER);
INSERT INTO register_0123456789abcdef VALUES
(1000001,'Marsh Lane Youth Club','registered','2009-03-01',NULL,NULL,82000,'2026-03-31','Youth football and evening sessions for young people in east London.','Children/young People','Amateur Sport','Provides Services','https://1000001.example.org','E8 1DY','Hackney',51.545,-0.055,1000002),
(1000002,'Riverside Football for All','registered','2009-03-01',NULL,NULL,140000,'2026-03-31','Youth football and evening sessions for young people in east London.','Children/young People','Amateur Sport','Provides Services','https://1000002.example.org','E2 7DG','Tower Hamlets',51.529,-0.069,1000003),
(1000003,'Canal Street Young People','registered','2009-03-01',NULL,NULL,61000,'2026-03-31','Youth football and evening sessions for young people in east London.','Children/young People','Amateur Sport','Provides Services','https://1000003.example.org','E1 6AN','Tower Hamlets',51.517,-0.074,1000004),
(1000004,'Bow Youth Sports Project','registered','2009-03-01',NULL,NULL,230000,'2026-03-31','Youth football and evening sessions for young people in east London.','Children/young People','Amateur Sport','Provides Services','https://1000004.example.org','E3 5TU','Tower Hamlets',51.532,-0.032,1000005),
(1000005,'Shared Office Football Trust','registered','2009-03-01',NULL,NULL,75000,'2026-03-31','Youth football and evening sessions for young people in east London.','Children/young People','Amateur Sport','Provides Services','https://1000005.example.org','E8 1DY','Hackney',51.545,-0.055,1000006),
(1000006,'Quiet Garden Trust','registered','2026-01-15',NULL,'insolvent',NULL,NULL,'A garden for older people.','Elderly/old People',NULL,'Provides Services',NULL,'E2 7DG','Tower Hamlets',51.529,-0.069,1000007),
(1000007,'Old Mill Boxing Club','removed','1980-01-01','2024-02-29',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1000008),
(1000012345,'Glen Football Trust','registered','2009-03-01',NULL,NULL,12000,'2026-03-31','Youth football and evening sessions for young people in east London.','Children/young People','Amateur Sport','Provides Services','https://1000012345.example.org','EH1 1AA','City of Edinburgh',55.95,-3.19,NULL);
CREATE INDEX register_0123456789abcdef_lat ON register_0123456789abcdef(lat) WHERE status = 'registered';
CREATE VIRTUAL TABLE register_0123456789abcdef_text USING fts5(name, purpose, who, what, content='register_0123456789abcdef', content_rowid='id', tokenize='porter unicode61 remove_diacritics 2');
INSERT INTO register_0123456789abcdef_text(rowid, name, purpose, who, what) SELECT id, name, purpose, who, what FROM register_0123456789abcdef WHERE status = 'registered';
INSERT INTO register_0123456789abcdef_text(register_0123456789abcdef_text) VALUES('optimize');
INSERT OR REPLACE INTO register_meta VALUES('active', '{"table": "register_0123456789abcdef", "registers": {"ew": {"as_of": "2026-12-25", "registered": 6, "removed": 1}, "sc": {"as_of": "2026-12-24", "registered": 1, "removed": 0}}}');
