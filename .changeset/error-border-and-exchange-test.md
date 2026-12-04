---
'@your-web-page/yourweb-core': patch
---

Draw the social error card's left border with a real colour; it referenced a
`--color-red-500` token this admin does not define, so a failed connection looked
like ordinary text. Also covers the Meta code exchange end to end: a stubbed
token endpoint and account listing now prove the connection that Settings saves
contains only encrypted tokens.
