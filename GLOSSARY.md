# CreatorPilot

An autonomous media and social-publishing assistant for content creators, operated primarily through Telegram.

## Language

**Creator**:
A user who owns media sources and directs the assistant to search, edit, organize, or publish content.
_Avoid_: User, account, customer

**Media Vault**:
The **Creator**'s indexed library of photos and videos imported from connected **Media Sources**.
_Avoid_: Gallery (when ambiguous), library, archive

**Media Source**:
The origin from which a photo or video entered the **Media Vault**; **Media Sources** are strictly separated and never silently substituted for one another.
_Avoid_: Provider, channel

**Phone Gallery**:
A **Media Source** containing photos and videos explicitly uploaded or shared from the **Creator**'s mobile device via the web vault or mobile Share Sheet (not automatically synced in the background).
_Avoid_: Camera roll, auto-sync gallery, local photos

**Telegram Upload**:
A **Media Source** containing photos and videos sent directly by the **Creator** inside the Telegram chat.
_Avoid_: Chat media, bot upload, phone gallery (when sent in chat)

**Google Photos**:
A **Media Source** containing photos and videos imported from the **Creator**'s Google Photos library.
_Avoid_: Phone gallery, cloud photos

**Google Drive**:
A **Media Source** containing photos and videos synced from the **Creator**'s connected Google Drive folders.
_Avoid_: Drive vault, cloud files
