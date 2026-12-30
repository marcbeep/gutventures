# S7: Share pictures

Every share sends a picture of the moment, sized for an Instagram story, with the message as its caption.

Why: Instagram brought 44% of visits on day one, but a story can't take text.

## Flow

```mermaid
flowchart TD
  moment["Revive offer, death, or new best saved"] --> can{"Share sheet takes a picture?"}
  can -->|no: in-app browsers, Android WebView, most desktops| text[Share sends the text message, as before]
  can -->|yes| draw[Draw the picture in the background]
  draw --> tap[Tap Share]
  tap --> sheet["Share sheet: picture + caption<br/>(/s copied for a story's link sticker)"]
```

- **One button.** To a player, posting a story and sharing are the same thing.
- **Drawn before the tap.** `navigator.share` must be called inside the tap; awaiting `toBlob` first loses it (`NotAllowedError`). Drawn at the revive offer, at death, and again when a new best is saved. Until it exists, Share sends text.
- **Caption:** the moment's message and its tracked link (`/g`, `/d`, `/r`, `/b`), so chats get a link to tap: the picture's printed address can't be. A new best's is short: `new best! 💩 gut.marc.tt/b`. Instagram stories drop it.
- **Link sticker:** the same tap copies `gut.marc.tt/s` (`utm_source=story`), so story visits show up apart.

## The pictures

1080×1920, drawn on a `<canvas>` in the game's 360×640 units at 3×, with no image files. Bare, to stop thumbs in about a second.

| Moment | Poo | Badge | Headline |
|---|---|---|---|
| Revive | Halo, two wings | A cloud | SECOND LIFE |
| Death | X'd-out eyes, crossed bones behind | Yellow pill | OH SH*T! / BACKED UP! |
| New best | As it is | Yellow pill | NEW BEST! / #3 OF 154 / 👑 #1 OF 154 |

- The poo is the game's own `poo()` (with `dead` for the X eyes), about 590 px tall, standing on the score; the address, small, at the bottom.
- Wings, bones and cloud are overlapping ellipses filled as one shape with one ink outline.
- All on game pink, between the top 250 px and bottom 340 px that Instagram covers with its own UI. Load the font first (`document.fonts.load`), or the canvas falls back to a system one.

## Measurement

- `share` records `method`: `image`, `shared` (text) or `copied`, per link.
- **Visits per picture:** visits on a link ÷ its `share` events with `method: image`. Story visits come in on `s`.
