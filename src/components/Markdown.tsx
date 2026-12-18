import { Fragment, ReactNode } from "react";

function inline(s: string): ReactNode[] {
  const parts = s.split(/(\*\*[^*]+\*\*|_[^_]+_|\*[^*]+\*)/g);
  return parts.map((p, i) =>
    p.startsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : (p.startsWith("_") && p.endsWith("_") && p.length > 2) || (p.startsWith("*") && p.endsWith("*") && p.length > 2) ? <em key={i}>{p.slice(1, -1)}</em> : <Fragment key={i}>{p}</Fragment>,
  );
}

/** Tiny, safe markdown renderer (headings, bullets, bold/italic, paragraphs). No HTML injection. */
export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) blocks.push(<ul key={blocks.length}>{list.map((l, i) => <li key={i}>{inline(l)}</li>)}</ul>);
    list = [];
  };
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    if (/^\s*[-*•]\s+/.test(line)) { list.push(line.replace(/^\s*[-*•]\s+/, "")); continue; }
    if (/^\s*\d+\.\s+/.test(line)) { list.push(line.replace(/^\s*\d+\.\s+/, "")); continue; }
    flush();
    if (/^#{1,6}\s/.test(line)) blocks.push(<h2 key={blocks.length}>{inline(line.replace(/^#+\s*/, ""))}</h2>);
    else if (line.trim()) blocks.push(<p key={blocks.length}>{inline(line)}</p>);
  }
  flush();
  return <div className="memo text-sm leading-relaxed text-slate-800">{blocks}</div>;
}
