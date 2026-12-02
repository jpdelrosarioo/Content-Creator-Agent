# Explicit Phone Vault Instead of Background Camera Roll Sync

We chose to ingest **Phone Gallery** media through explicit uploads and mobile Share Sheet actions (plus **Telegram Uploads** sent in chat) rather than automatic background Camera Roll sync. iOS and Android restrict background Camera Roll access to native store-distributed apps, and building/maintaining a public iOS + Android companion app adds App Store/Play Store overhead we do not want right now.

## Considered Options

- **Thin Native Companion App (Play Store + App Store)**: rejected for now due to Apple Developer / Play Console publishing and maintenance overhead.
- **Cloud Camera-Uploads Bridge (Dropbox / OneDrive)**: rejected because it forces creators onto a third-party cloud storage provider.

## Consequences

- **Phone Gallery** only contains items the **Creator** explicitly uploaded via `/gallery` or shared via the mobile Share Sheet.
- When **Phone Gallery** is empty, the assistant must tell the **Creator** clearly rather than silently falling back to **Google Drive** or **Google Photos**.
