-- Provider-side charge / transaction id (Stripe charge, Paystack transaction id, Flutterwave transaction id).
-- Needed for refunds where the provider refunds by its own id, not by our reference.
ALTER TABLE payment ADD COLUMN provider_charge_id text;
ALTER TABLE payment ADD COLUMN customer_email text;

ALTER TABLE payment_account ADD COLUMN bank_code text;
ALTER TABLE payment_account ADD COLUMN account_name text;

-- Plug Pro subscription for the business itself (platform billing).
ALTER TABLE business ADD COLUMN plan_subscription_id text;
ALTER TABLE business ADD COLUMN plan_renews_at timestamptz;
