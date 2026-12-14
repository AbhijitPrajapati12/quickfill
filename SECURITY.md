# Security policy

QuickFill stores passwords and 2FA secrets, so security reports are taken seriously.

## Reporting a vulnerability

Please report privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Don't open a public issue or post details until a fix is available.

Include what you found, how to reproduce it, and the QuickFill version. You can expect an acknowledgement within a few days.

## What is protected, and what is not

- Saved data is encrypted with Windows DPAPI: it can only be read by the same Windows user on the same PC. Anyone who can run code as that user can read it.
- Export files are encrypted with a key derived from your passphrase (PBKDF2-HMAC-SHA256 + AES-256-GCM). Choose a strong passphrase and keep the file private.
- The short-code keyboard hook keeps only the last 32 typed characters in memory; nothing typed is logged or saved.
- Keeping a 2FA secret next to the password it protects weakens it as a *second* factor.

## Supported versions

Only the latest release receives fixes.
