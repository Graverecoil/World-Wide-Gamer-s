const TOKEN = /(@\([^)]{1,40}\)|@everyone\b|@[A-Za-z0-9_]{3,16}\b)/gi;

export function MentionText({ text }: { text: string }) {
  const parts = text.split(TOKEN);
  return (
    <>
      {parts.map((part, index) =>
        /^(@\([^)]{1,40}\)|@everyone|@[A-Za-z0-9_]{3,16})$/i.test(part) ? (
          <span key={`${part}-${index}`} className="mention">
            {part}
          </span>
        ) : (
          <span key={`${part}-${index}`}>{part}</span>
        ),
      )}
    </>
  );
}
