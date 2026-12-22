# Every provider key the API reads, kept in one Secrets Manager secret per environment as JSON.
# Terraform creates it with empty values once; real values are written outside Terraform (docs/RUNBOOK.md,
# "Rotate a key") so they never land in state or in git. ECS needs every key present, even if empty.
locals {
  secret_keys = [
    "DATABASE_URL", "DATABASE_USER", "DATABASE_PASSWORD", "FLYWAY_URL", "FLYWAY_USER", "FLYWAY_PASSWORD",
    "SUPABASE_URL", "SUPABASE_JWKS_URL", "SUPABASE_JWT_ISSUER", "SUPABASE_SERVICE_ROLE_KEY",
    "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "STRIPE_CONNECT_CLIENT_ID", "STRIPE_IDENTITY_WEBHOOK_SECRET",
    "PAYSTACK_SECRET_KEY", "FLUTTERWAVE_SECRET_KEY", "FLUTTERWAVE_WEBHOOK_HASH",
    "SMILE_ID_PARTNER_ID", "SMILE_ID_API_KEY",
    "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM", "TERMII_API_KEY",
    "WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_VERIFY_TOKEN", "WHATSAPP_APP_SECRET",
    "RESEND_API_KEY", "EXPO_ACCESS_TOKEN", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ZONE_ID",
    "ANTHROPIC_API_KEY", "SENTRY_DSN",
  ]
}

resource "aws_secretsmanager_secret" "api" {
  name                    = "plug/${var.environment}/api"
  description             = "Plug API provider keys (${var.environment})"
  recovery_window_in_days = var.environment == "production" ? 30 : 7
}

resource "aws_secretsmanager_secret_version" "api_initial" {
  secret_id     = aws_secretsmanager_secret.api.id
  secret_string = jsonencode({ for k in local.secret_keys : k => "" })
  lifecycle {
    ignore_changes = [secret_string]
  }
}
