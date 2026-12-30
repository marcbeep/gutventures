import type { Share } from './content';

/** Desktop browsers without a share sheet copy the link instead, and that counts as sharing. */
export const canShare = () => !!navigator.share || !!navigator.clipboard;

/** Whether the share sheet takes a picture: not in-app browsers, Android WebView or most desktops. */
export const canShareImage = () => !!navigator.canShare?.({ files: [new File([], 'gutventures.png', { type: 'image/png' })] });

/**
 * Opens the share sheet, or copies to the clipboard where there is none. With an `image` (made before the
 * tap: the sheet must open straight from it), the message goes as its caption. Resolves to how it went out;
 * null if it didn't.
 */
export async function share({ text, link }: Share, image?: File | null): Promise<'image' | 'shared' | 'copied' | null> {
  // A short link the server redirects with UTM tags, so Umami reports which message brought a visitor.
  const url = `${location.origin}/${link}`;
  // For an Instagram story, which drops the caption: the link to paste into a link sticker.
  if (image) navigator.clipboard?.writeText(`${location.origin}/s`).catch(() => {});
  const sent = image
    ? await navigator.share({ files: [image], text: `${text} ${url}` }).then(() => 'image' as const, () => null)
    : navigator.share
      ? await navigator.share({ text, url }).then(() => 'shared' as const, () => null) // dismissed
      : // No clipboard (an insecure origin) or no permission: nothing went out.
        await navigator.clipboard?.writeText(`${text} ${url}`).then(() => 'copied' as const, () => null);
  // Umami counts visits per link; this counts what went out, so visits per share can be read.
  if (sent) window.umami?.track('share', { link, method: sent });
  return sent ?? null;
}
