-- Staff alerts 2026-11-27 (docs/staff-notifications.md): who is on shift, their phones' Web Push subscriptions, and every
-- staff alert; delivered_at stays empty while nobody is on shift, the next check-in shows those.
CREATE TABLE IF NOT EXISTS staff_shifts (user_id TEXT PRIMARY KEY, name TEXT, started_at TEXT NOT NULL, until TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS push_subs_user ON push_subs (user_id);
CREATE TABLE IF NOT EXISTS staff_alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, url TEXT NOT NULL, delivered_at TEXT);
CREATE INDEX IF NOT EXISTS staff_alerts_waiting ON staff_alerts (delivered_at);
