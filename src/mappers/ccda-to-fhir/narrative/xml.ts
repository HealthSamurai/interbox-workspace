import { isWhitespace } from "../text.ts";

export interface XmlFragment {
  readonly tag: string;
  readonly attrs: readonly (readonly [string, string])[];
  readonly content: readonly (XmlFragment | string)[];
}

class NotWellFormed extends Error {}

const NAME = /[A-Za-z_:À-ÖØ-öø-˿Ͱ-ͽͿ-῿‌‍⁰-↏Ⰰ-⿯、-퟿豈-﷏ﷰ-�][-.0-9A-Za-z_:·À-ÖØ-öø-ͽͿ-῿‌‍‿⁀⁰-↏Ⰰ-⿯、-퟿豈-﷏ﷰ-�]*/y;
const SPACE = /[ \t\n\r]*/y;
const PREDEFINED: Record<string, string> = { lt: "<", gt: ">", amp: "&", apos: "'", quot: '"' };

function isXmlChar(code: number): boolean {
  return code === 0x9 || code === 0xa || code === 0xd || (code >= 0x20 && code <= 0xd7ff) || (code >= 0xe000 && code <= 0xfffd) || (code >= 0x10000 && code <= 0x10ffff);
}

interface Open {
  readonly tag: string;
  readonly attrs: (readonly [string, string])[];
  readonly content: (XmlFragment | string)[];
  text: string | undefined;
}

class Parser {
  private at = 0;
  private readonly stack: Open[] = [];
  private root: XmlFragment | undefined;

  constructor(private readonly source: string) {}

  private fail(): never {
    throw new NotWellFormed();
  }

  private name(): string {
    NAME.lastIndex = this.at;
    const found = NAME.exec(this.source);
    if (found === null) this.fail();
    this.at = NAME.lastIndex;
    return found[0];
  }

  private space(): number {
    SPACE.lastIndex = this.at;
    SPACE.exec(this.source);
    const skipped = SPACE.lastIndex - this.at;
    this.at = SPACE.lastIndex;
    return skipped;
  }

  private expect(text: string): void {
    if (!this.source.startsWith(text, this.at)) this.fail();
    this.at += text.length;
  }

  private reference(): string {
    const end = this.source.indexOf(";", this.at);
    if (end < 0) this.fail();
    const body = this.source.slice(this.at + 1, end);
    this.at = end + 1;
    if (body.startsWith("#")) {
      const hex = body.startsWith("#x");
      const digits = body.slice(hex ? 2 : 1);
      if (!(hex ? /^[0-9A-Fa-f]+$/ : /^[0-9]+$/).test(digits)) this.fail();
      const code = Number.parseInt(digits, hex ? 16 : 10);
      if (!isXmlChar(code)) this.fail();
      return String.fromCodePoint(code);
    }
    const predefined = PREDEFINED[body];
    if (predefined === undefined) this.fail();
    return predefined;
  }

  private checkedChar(): string {
    const code = this.source.codePointAt(this.at) ?? 0;
    if (!isXmlChar(code)) this.fail();
    const char = String.fromCodePoint(code);
    this.at += char.length;
    return char;
  }

  private attributeValue(): string {
    const quote = this.source[this.at];
    if (quote !== '"' && quote !== "'") this.fail();
    this.at++;
    let value = "";
    for (;;) {
      const char = this.source[this.at];
      if (char === undefined || char === "<") this.fail();
      if (char === quote) {
        this.at++;
        return value;
      }
      if (char === "&") value += this.reference();
      else if (char === "\t" || char === "\n" || char === "\r") {
        value += " ";
        this.at++;
      } else value += this.checkedChar();
    }
  }

  private characters(text: string): void {
    const open = this.stack[this.stack.length - 1];
    if (open === undefined) {
      for (let i = 0; i < text.length; i++) if (!" \t\n\r".includes(text[i]!)) this.fail();
      return;
    }
    open.text = (open.text ?? "") + text;
  }

  private flush(): void {
    const open = this.stack[this.stack.length - 1];
    if (open === undefined || open.text === undefined) return;
    const text = open.text;
    open.text = undefined;
    for (let i = 0; i < text.length; i++) {
      if (!isWhitespace(text.charCodeAt(i))) {
        open.content.push(text);
        return;
      }
    }
  }

  private close(): void {
    this.flush();
    const done = this.stack.pop();
    if (done === undefined) this.fail();
    const element: XmlFragment = { tag: done.tag, attrs: done.attrs, content: done.content };
    const parent = this.stack[this.stack.length - 1];
    if (parent !== undefined) parent.content.push(element);
    else if (this.root === undefined) this.root = element;
    else this.fail();
  }

  private startTag(): void {
    if (this.stack.length === 0 && this.root !== undefined) this.fail();
    this.flush();
    const tag = this.name();
    const attrs: (readonly [string, string])[] = [];
    for (;;) {
      const spaces = this.space();
      const char = this.source[this.at];
      if (char === ">") {
        this.at++;
        this.stack.push({ tag, attrs, content: [], text: undefined });
        return;
      }
      if (char === "/") {
        this.expect("/>");
        this.stack.push({ tag, attrs, content: [], text: undefined });
        this.close();
        return;
      }
      if (spaces === 0) this.fail();
      const name = this.name();
      this.space();
      this.expect("=");
      this.space();
      if (attrs.some(([own]) => own === name)) this.fail();
      attrs.push([name, this.attributeValue()]);
    }
  }

  private markup(): void {
    const source = this.source;
    if (source.startsWith("<!--", this.at)) {
      const end = source.indexOf("--", this.at + 4);
      if (end < 0 || source[end + 2] !== ">") this.fail();
      for (let i = this.at + 4; i < end; ) {
        const code = source.codePointAt(i) ?? 0;
        if (!isXmlChar(code)) this.fail();
        i += code > 0xffff ? 2 : 1;
      }
      this.at = end + 3;
    } else if (source.startsWith("<![CDATA[", this.at)) {
      if (this.stack.length === 0) this.fail();
      const end = source.indexOf("]]>", this.at + 9);
      if (end < 0) this.fail();
      const text = source.slice(this.at + 9, end);
      for (let i = 0; i < text.length; ) {
        const code = text.codePointAt(i) ?? 0;
        if (!isXmlChar(code)) this.fail();
        i += code > 0xffff ? 2 : 1;
      }
      this.characters(text);
      this.at = end + 3;
    } else if (source.startsWith("<?", this.at)) {
      this.at += 2;
      const target = this.name();
      if (target.toLowerCase() === "xml") this.fail();
      const end = source.indexOf("?>", this.at);
      if (end < 0) this.fail();
      this.at = end + 2;
    } else if (source.startsWith("</", this.at)) {
      this.at += 2;
      const tag = this.name();
      this.space();
      this.expect(">");
      if (this.stack[this.stack.length - 1]?.tag !== tag) this.fail();
      this.close();
    } else if (source.startsWith("<!", this.at)) {
      this.fail();
    } else {
      this.at++;
      this.startTag();
    }
  }

  parsed(): XmlFragment {
    const source = this.source;
    if (source.startsWith("<?xml", this.at) && /[ \t\n\r]/.test(source[this.at + 5] ?? "")) {
      const end = source.indexOf("?>", this.at);
      if (end < 0) this.fail();
      this.at = end + 2;
    }
    while (this.at < source.length) {
      const char = source[this.at];
      if (char === "<") this.markup();
      else if (char === "&") {
        if (this.stack.length === 0) this.fail();
        this.characters(this.reference());
      } else {
        if (source.startsWith("]]>", this.at)) this.fail();
        this.characters(this.checkedChar());
      }
    }
    if (this.stack.length > 0 || this.root === undefined) this.fail();
    return this.root;
  }
}

export function parsedXml(source: string): XmlFragment | null {
  try {
    return new Parser(source).parsed();
  } catch (error) {
    if (error instanceof NotWellFormed) return null;
    throw error;
  }
}
