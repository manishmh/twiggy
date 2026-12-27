// Minimal safe rich-text rendering for Genie chat bubbles.
// The model already sends light markdown (**bold**, `code`, dash/numbered
// lists, line breaks); the bubble used to print it raw, leaking literal `**`.
// This parses a small subset into React nodes — text nodes stay escaped, so
// model output can never inject markup.
import { Fragment } from "react";

export type Span = { t: "text"; v: string } | { t: "bold"; v: string } | { t: "code"; v: string };

export type Block =
  | { t: "p"; lines: Span[][] }
  | { t: "ul"; items: Span[][] }
  | { t: "ol"; items: Span[][] };

const INLINE_RE = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;

export function parseInline(text: string): Span[] {
  const out: Span[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push({ t: "text", v: text.slice(last, idx) });
    const tok = m[0];
    if (tok.startsWith("**")) out.push({ t: "bold", v: tok.slice(2, -2) });
    else out.push({ t: "code", v: tok.slice(1, -1) });
    last = idx + tok.length;
  }
  if (last < text.length) out.push({ t: "text", v: text.slice(last) });
  return out;
}

const BULLET_RE = /^\s*[-*•]\s+(.*)$/;
const ORDERED_RE = /^\s*\d+[.)]\s+(.*)$/;
const HEADING_RE = /^\s*#{1,3}\s+(.*)$/;

/** Split chat text into paragraph/list blocks. Unmatched `**` stays literal. */
export function parseRichText(input: string): Block[] {
  const blocks: Block[] = [];
  let para: Span[][] | null = null;
  const flushPara = () => {
    if (para && para.length > 0) blocks.push({ t: "p", lines: para });
    para = null;
  };
  for (const raw of input.split("\n").slice(0, 500)) {
    const line = raw.replace(/\s+$/, "");
    if (line.trim() === "") {
      flushPara();
      continue;
    }
    const last = blocks[blocks.length - 1];
    const bullet = BULLET_RE.exec(line);
    const ordered = ORDERED_RE.exec(line);
    if (bullet || ordered) {
      flushPara();
      const spans = parseInline((bullet ?? ordered)![1]);
      if (bullet && last?.t === "ul") last.items.push(spans);
      else if (ordered && last?.t === "ol") last.items.push(spans);
      else blocks.push({ t: bullet ? "ul" : "ol", items: [spans] });
      continue;
    }
    const heading = HEADING_RE.exec(line);
    flushPara();
    if (heading) {
      // Headings render as a bold standalone line, not a document heading:
      // chat bubbles have no heading hierarchy to extend.
      blocks.push({ t: "p", lines: [[{ t: "bold", v: heading[1] }]] });
    } else {
      para ??= [];
      para.push(parseInline(line));
    }
  }
  flushPara();
  return blocks;
}

function renderSpans(spans: Span[], key: string): React.ReactNode[] {
  return spans.map((s, i) => {
    const k = `${key}-${i}`;
    if (s.t === "bold") return <strong key={k}>{s.v}</strong>;
    if (s.t === "code") return <code key={k}>{s.v}</code>;
    return <Fragment key={k}>{s.v}</Fragment>;
  });
}

export function RichText({ text }: { text: string }) {
  const blocks = parseRichText(text);
  return (
    <>
      {blocks.map((b, i) => {
        if (b.t === "ul")
          return (
            <ul key={i}>
              {b.items.map((it, j) => (
                <li key={j}>{renderSpans(it, `${i}-${j}`)}</li>
              ))}
            </ul>
          );
        if (b.t === "ol")
          return (
            <ol key={i}>
              {b.items.map((it, j) => (
                <li key={j}>{renderSpans(it, `${i}-${j}`)}</li>
              ))}
            </ol>
          );
        return (
          <p key={i}>
            {b.lines.map((ln, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {renderSpans(ln, `${i}-${j}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </>
  );
}
