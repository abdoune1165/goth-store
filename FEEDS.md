# DirectBrew Catalog Feeds

DirectBrew reads open JSON catalog feeds served over `http://` or `https://` (up to 8 feeds, 2 MiB each, with up to 4 mirrors per feed). It accepts both DirectBrew's `items` array and the compatible `games` array format.

Only add feeds pointing to content you legally own or have permission to download (such as open-source homebrew, freeware, or personal backups).

## Schema

```json
{
  "version": 1,
  "name": "My Homebrew Feed",
  "description": "Optional summary",
  "mirrors": [
    "https://mirror.example.org/feed.json"
  ],
  "items": [
    {
      "id": "my-homebrew-app",
      "title": "Example Homebrew",
      "category": "utilities",
      "developer": "Author Name",
      "license": "GPL-3.0",
      "summary": "Short description.",
      "repoUrl": "https://github.com/example/homebrew",
      "tint": "#22d3ee",
      "releases": [
        {
          "version": "1.0.0",
          "filename": "Example.exfat",
          "format": "exfat",
          "url": "https://example.org/Example.exfat",
          "mirrors": [
            "https://mirror.example.org/Example.exfat"
          ],
          "sizeBytes": 16777216,
          "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
          "provider": "Example Host",
          "label": "exFAT Direct Image"
        }
      ]
    }
  ]
}
```

## Storage Routing by Format

| Format | DirectBrew Mode | Behavior |
| --- | --- | --- |
| `.exfat`, `.ffpfsc`, `.ffpkg`, `.ffpfs` | `1× DIRECT` | Downloads straight to `<root>/homebrew/<file>` via `.part` → atomic publish. Zero duplicate copy. |
| `.zip`, `.rar`, `.7z`, `.tar*` | `STREAM-CLEAN` | Pauses downloads during extraction, extracts to hidden `.installing` dir, renames atomically, deletes source archive. |
| `.pkg`, `.fpkg` | `PKG-CLEAN` | Installs through the console service (port 9021) and deletes the source `.pkg` after completion. |
| `.elf`, `.bin` | `1× PAYLOAD` | Saves straight to `<root>/DirectBrew/payloads/<file>`. |
