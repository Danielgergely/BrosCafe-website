-- Delivery 2026-12-02: the launch deal is per customer (first paid order of an e-mail address), so it lives on the payer.
ALTER TABLE dl_payers ADD COLUMN discount_pct INTEGER NOT NULL DEFAULT 0;
