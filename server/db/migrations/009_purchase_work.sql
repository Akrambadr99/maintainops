ALTER TABLE purchase_requests ADD COLUMN work_order_id TEXT REFERENCES work_orders(id);
CREATE INDEX purchases_work ON purchase_requests(work_order_id);
ALTER TABLE purchase_lines ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
