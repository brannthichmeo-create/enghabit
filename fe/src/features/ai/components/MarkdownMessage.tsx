import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

/**
 * Hiển thị câu trả lời Markdown của trợ lý — tập con đủ dùng: đoạn, tiêu đề, danh sách,
 * trích dẫn, khối mã, bảng, chữ đậm/nghiêng, mã trong dòng, liên kết và nhãn nguồn [K1].
 *
 * Tự dựng phần tử React chứ KHÔNG dùng `dangerouslySetInnerHTML`: câu trả lời do mô hình
 * sinh ra, mà mô hình có thể bị dụ in thẻ `<script>` hay `<img onerror>` — ở đây mọi thứ
 * đều là chữ, chỉ những cú pháp liệt kê trên mới thành định dạng.
 *
 * Liên kết: đường dẫn nội bộ (`/review`) đi bằng router; `http(s)` mở tab mới; mọi giao
 * thức khác (`javascript:`, `data:`) chỉ hiện chữ.
 */
export function MarkdownMessage({ content }: { content: string }): JSX.Element {
  return <div className="space-y-2 break-words text-sm leading-relaxed">{renderBlocks(content)}</div>;
}

type Block =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'quote'; text: string }
  | { kind: 'code'; lang: string; text: string }
  | { kind: 'table'; header: string[]; rows: string[][] };

const LIST_ITEM = /^\s*(?:[-*+]|(\d+)[.)])\s+(.*)$/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function splitRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';

    if (!line.trim()) {
      i++;
      continue;
    }

    const fence = /^\s*```(\w*)/.exec(line);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i] ?? '')) body.push(lines[i++] ?? '');
      i++; // bỏ dòng đóng ``` (thiếu dòng đóng thì khối kéo tới hết — vẫn đọc được khi đang stream)
      blocks.push({ kind: 'code', lang: fence[1] ?? '', text: body.join('\n') });
      continue;
    }

    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push({ kind: 'heading', level: heading[1]?.length ?? 3, text: heading[2] ?? '' });
      i++;
      continue;
    }

    if (line.includes('|') && TABLE_SEPARATOR.test(lines[i + 1] ?? '')) {
      const header = splitRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && (lines[i] ?? '').includes('|') && (lines[i] ?? '').trim()) rows.push(splitRow(lines[i++] ?? ''));
      blocks.push({ kind: 'table', header, rows });
      continue;
    }

    if (/^\s*>/.test(line)) {
      const body: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i] ?? '')) body.push((lines[i++] ?? '').replace(/^\s*>\s?/, ''));
      blocks.push({ kind: 'quote', text: body.join('\n') });
      continue;
    }

    const first = LIST_ITEM.exec(line);
    if (first) {
      const ordered = first[1] !== undefined;
      const items: string[] = [];
      while (i < lines.length) {
        const current = lines[i] ?? '';
        const item = LIST_ITEM.exec(current);
        if (item && (item[1] !== undefined) === ordered) {
          items.push(item[2] ?? '');
          i++;
        } else if (current.trim() && /^\s{2,}/.test(current) && items.length) {
          // Dòng thụt vào nối tiếp mục trước.
          items[items.length - 1] += ` ${current.trim()}`;
          i++;
        } else {
          break;
        }
      }
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }

    const body: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? '').trim() &&
      !LIST_ITEM.test(lines[i] ?? '') &&
      !/^(#{1,4})\s|^\s*```|^\s*>/.test(lines[i] ?? '')
    ) {
      body.push(lines[i++] ?? '');
    }
    blocks.push({ kind: 'paragraph', text: body.join('\n') });
  }
  return blocks;
}

function renderBlocks(source: string): ReactNode[] {
  return parseBlocks(source).map((block, index) => {
    const key = `b${index}`;
    switch (block.kind) {
      case 'heading':
        return (
          <p key={key} className={`font-semibold text-content ${block.level <= 2 ? 'text-base' : 'text-sm'}`}>
            {renderInline(block.text, key)}
          </p>
        );
      case 'list': {
        const Tag = block.ordered ? 'ol' : 'ul';
        return (
          <Tag key={key} className={`space-y-1 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'}`}>
            {block.items.map((item, i) => (
              <li key={i}>{renderInline(item, `${key}-${i}`)}</li>
            ))}
          </Tag>
        );
      }
      case 'quote':
        return (
          <blockquote key={key} className="border-l-2 border-line-strong pl-3 text-content-soft">
            {renderLines(block.text, key)}
          </blockquote>
        );
      case 'code':
        return (
          <pre
            key={key}
            className="overflow-x-auto rounded-lg border border-line bg-sunken p-3 font-mono text-xs leading-relaxed text-content"
          >
            <code>{block.text}</code>
          </pre>
        );
      case 'table':
        return (
          <div key={key} className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-sunken">
                <tr>
                  {block.header.map((cell, i) => (
                    <th key={i} className="border-b border-line px-2.5 py-1.5 font-semibold text-content">
                      {renderInline(cell, `${key}-h${i}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, r) => (
                  <tr key={r} className="border-b border-line last:border-0">
                    {row.map((cell, c) => (
                      <td key={c} className="px-2.5 py-1.5 align-top text-content-soft">
                        {renderInline(cell, `${key}-${r}-${c}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      default:
        return <p key={key}>{renderLines(block.text, key)}</p>;
    }
  });
}

/** Xuống dòng đơn trong một đoạn giữ nguyên là xuống dòng. */
function renderLines(text: string, key: string): ReactNode[] {
  return text.split('\n').map((line, i, all) => (
    <Fragment key={`${key}-l${i}`}>
      {renderInline(line, `${key}-l${i}`)}
      {i < all.length - 1 && <br />}
    </Fragment>
  ));
}

const INLINE =
  /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\[K\d+\])|(\[[^\]\n]+\]\([^)\s]+\))|(\*[^*\s][^*\n]*\*)|(_[^_\s][^_\n]*_)/g;

function renderInline(text: string, key: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > last) nodes.push(text.slice(last, index));
    const token = match[0];
    const k = `${key}-i${n++}`;

    if (match[1]) {
      nodes.push(
        <code key={k} className="rounded bg-sunken px-1 py-0.5 font-mono text-[0.85em] text-content">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (match[2]) {
      nodes.push(
        <strong key={k} className="font-semibold text-content">
          {renderInline(token.slice(2, -2), k)}
        </strong>,
      );
    } else if (match[3]) {
      nodes.push(
        <sup key={k} className="ml-0.5 rounded bg-brand-soft px-1 text-[0.7em] font-semibold text-brand-strong">
          {token.slice(1, -1)}
        </sup>,
      );
    } else if (match[4]) {
      const [, label = '', href = ''] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token) ?? [];
      nodes.push(<SafeLink key={k} href={href} label={label} />);
    } else {
      nodes.push(<em key={k}>{renderInline(token.slice(1, -1), k)}</em>);
    }
    last = index + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

const LINK_CLASS = 'font-medium text-brand-strong underline underline-offset-2 hover:no-underline';

function SafeLink({ href, label }: { href: string; label: string }): JSX.Element {
  if (/^\/(?!\/)/.test(href)) {
    return (
      <Link to={href} className={LINK_CLASS}>
        {label}
      </Link>
    );
  }
  if (/^https?:\/\//i.test(href)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer nofollow" className={LINK_CLASS}>
        {label}
      </a>
    );
  }
  return <>{label}</>;
}
