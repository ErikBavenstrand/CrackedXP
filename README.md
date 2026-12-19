# CrackedXP

Static page that converts a player's BattleTag into an RXPGuides import string — no server, no tracking, works offline. The guide is embedded in the page; RC4-encrypts it with the player's BattleTag so it only unlocks on their account.

**Updating the guide** (when a new one drops):

```bash
node scripts/rewrite-bundle.js "YourGuide!Name#1234.txt" "Name#1234"
```

Rewrites `index.html` locally. Keep your import `.txt` out of the repo — it's account-locked.
