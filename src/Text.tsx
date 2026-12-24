/** Inline `code` and **bold**, nothing else. Content is plain text, so no HTML is ever injected. */
export default function Text({ children }: { children: string }) {
  return <>{children.split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((s, i) => s.startsWith('`') && s.length > 2 ? <code key={i}>{s.slice(1, -1)}</code> : s.startsWith('**') ? <strong key={i}>{s.slice(2, -2)}</strong> : s)}</>;
}
