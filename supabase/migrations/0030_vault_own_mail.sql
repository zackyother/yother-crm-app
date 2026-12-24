-- Vault inbox: papers that don't come through Dotloop. When own_sender is set, PDFs that address emails
-- or forwards to the vault are filed too (src/lib/vault-mail.ts). Null = Dotloop only.
alter table public.vault_mail_settings add column if not exists own_sender text;
