-- Removes the sandbox test bookings from production (Daniel 27 Nov: all are tests). bk_seq stays, so numbers never
-- repeat. Run once, before the first real (live Stripe + Számlázz.hu) booking:
--   npx wrangler d1 execute broscafe --remote --file scripts/delete-test-bookings.sql
DELETE FROM dl_items WHERE order_id IN ('BD-0001','BD-0002','BD-0003','BD-0004','BD-0005','BD-0006','BD-0007','BD-0008','BD-0009');
DELETE FROM dl_recurring WHERE source_order IN ('BD-0001','BD-0002','BD-0003','BD-0004','BD-0005','BD-0006','BD-0007','BD-0008','BD-0009');
DELETE FROM dl_payers WHERE order_id IN ('BD-0001','BD-0002','BD-0003','BD-0004','BD-0005','BD-0006','BD-0007','BD-0008','BD-0009');
DELETE FROM dl_orders WHERE id IN ('BD-0001','BD-0002','BD-0003','BD-0004','BD-0005','BD-0006','BD-0007','BD-0008','BD-0009');
DELETE FROM ah_bookings WHERE id IN ('AH-0001','AH-0002','AH-0003','AH-0004','AH-0005','AH-0006');
DELETE FROM stripe_events; -- sandbox event ids only; live events start fresh
