import {uiText} from './language.ts';
import {bodyHasResult} from '../shared/delivery-verification.ts';
import { Marked } from 'marked';
import type { MarkedToken, Token, Tokens } from 'marked';
import markedCjkFriendly from 'marked-cjk-friendly';
import { Fragment, memo } from 'react';
import type { ReactNode } from 'react';

const replyHeadings = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;
const markdown = new Marked({ gfm: true, breaks: true }, markedCjkFriendly());

export function substantiveBody(value:string){
 return bodyHasResult(value,input=>markdown.lexer(input));
}

function renderTokens(tokens: Token[], prefix?:string): ReactNode {
  return tokens.map((token, index) => <Fragment key={index}>{renderToken(token as MarkedToken,prefix?`${prefix}-${index}`:undefined)}</Fragment>);
}

function renderTable(table: Tokens.Table) {
  return <div className="brief-table-scroll" role="region" aria-label={uiText("说明书表格")} tabIndex={0}>
    <table className="brief-table">
      <thead><tr>{table.header.map((cell, index) => <th key={index} scope="col" style={cell.align ? { textAlign: cell.align } : undefined}>{renderTokens(cell.tokens)}</th>)}</tr></thead>
      <tbody>{table.rows.map((row, index) => <tr key={index}>
        {row.map((cell, column) => <td key={column} style={cell.align ? { textAlign: cell.align } : undefined}>{renderTokens(cell.tokens)}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

function renderLink(link: Tokens.Link): ReactNode {
  const label = renderTokens(link.tokens);
  if (!/^https?:\/\//i.test(link.href)) return label;
  try {
    const url = new URL(link.href);
    if (url.username || url.password) return label;
    return <a href={url.href} title={link.title ?? undefined} target="_blank" rel="noopener noreferrer">{label}</a>;
  } catch {
    return label;
  }
}

function renderToken(token: MarkedToken, anchor?:string): ReactNode {
  const { raw } = token;
  // Use Marked's lexer only. React owns all elements and escapes message text.
  switch (token.type) {
    case 'heading': {
      const Heading = replyHeadings[token.depth - 1] ?? 'h6';
      return <Heading id={anchor} tabIndex={-1}>{renderTokens(token.tokens)}</Heading>;
    }
    case 'paragraph': return <p>{renderTokens(token.tokens)}</p>;
    case 'strong': return <strong>{renderTokens(token.tokens)}</strong>;
    case 'em': return <em>{renderTokens(token.tokens)}</em>;
    case 'del': return <del>{renderTokens(token.tokens)}</del>;
    case 'blockquote': return <blockquote>{renderTokens(token.tokens)}</blockquote>;
    case 'list': {
      const items = renderTokens(token.items);
      return token.ordered ? <ol start={typeof token.start === 'number' ? token.start : undefined}>{items}</ol> : <ul>{items}</ul>;
    }
    case 'list_item': return <li>{renderTokens(token.tokens)}</li>;
    case 'table': return renderTable(token);
    case 'code': return <pre><code>{token.text}</code></pre>;
    case 'codespan': return <code>{token.text}</code>;
    case 'hr': return <hr />;
    case 'br': return <br />;
    case 'link': return renderLink(token);
    case 'image': return token.text || raw;
    case 'html': return token.block ? <p className="brief-literal">{raw}</p> : raw;
    case 'text': return token.tokens ? renderTokens(token.tokens) : token.text;
    case 'escape': return token.text;
    case 'space':
    case 'def': return null;
    default: return raw;
  }
}

export const MarkdownDocument = memo(function MarkdownDocument({ text,prefix='brief' }: { text: string;prefix?:string }) {
  try {
    return <div className="brief-markdown">{renderTokens(markdown.lexer(text),prefix)}</div>;
  } catch {
    return <p>{text}</p>;
  }
});


export function markdownOutline(text:string,prefix='brief'){try{return markdown.lexer(text).flatMap((t,i)=>t.type==='heading'?[{id:`${prefix}-${i}`,text:t.text,level:t.depth}]:[]);}catch{return [];}}
