-- Delivery 2026-12-02: the first order after DL_FIRST_ORDER_PCT is set gets that discount on every line (Daniel's launch deal).
ALTER TABLE dl_orders ADD COLUMN discount_pct INTEGER NOT NULL DEFAULT 0;
