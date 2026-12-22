// server/src/utils/safeLog.ts
// What an error may say in the logs. A failed request repeats its whole address, which can hold an
// API key, a typed street address or a phone position; a mail error can repeat the recipient.
export const safeMessage = (err: unknown): string => {
  const text = err instanceof Error ? err.message : String(err);
  return text
    .replace(/\bhttps?:\/\/([^\s/?#"']+)[^\s"']*/gi, (_url, host: string) => `[${host.split('@').pop()}]`)
    .replace(/[^\s<>"'(),;:]+@[^\s<>"'(),;:]+/g, '[email]')
    .slice(0, 300);
};
