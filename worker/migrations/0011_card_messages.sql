-- Messages to loyalty cards (admin > Hűségprogram > Üzenetek): one row per message, one per recipient.
CREATE TABLE IF NOT EXISTS card_messages (
  id TEXT PRIMARY KEY,
  hu TEXT NOT NULL,
  en TEXT NOT NULL DEFAULT '',
  audience TEXT NOT NULL DEFAULT '',
  double_stamps TEXT,              -- YYYY-MM-DD (café time) when the message switched double stamps on
  gift INTEGER NOT NULL DEFAULT 0, -- 1: everyone it goes to also gets a free stamp
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS card_messages_created ON card_messages(created_at);
CREATE TABLE IF NOT EXISTS card_message_sends (
  message_id TEXT NOT NULL REFERENCES card_messages(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'skipped')),
  gifted INTEGER NOT NULL DEFAULT 0,
  at TEXT,
  PRIMARY KEY (message_id, code)
);
CREATE INDEX IF NOT EXISTS card_message_sends_status ON card_message_sends(status);
CREATE INDEX IF NOT EXISTS card_message_sends_code ON card_message_sends(code);
