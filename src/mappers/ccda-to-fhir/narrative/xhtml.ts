import { parsedXml, type XmlFragment } from "./xml.ts";

const SAFE_TAGS = new Set(
  "p h1 h2 h3 h4 h5 h6 div ul ol dl pre hr blockquote address table a br span bdo map img tt i b big small em strong dfn code q samp kbd var cite abbr acronym sub sup caption col colgroup thead tfoot tbody tr td th".split(
    " ",
  ),
);
const TABLE_CHILDREN = new Set(["caption", "col", "colgroup", "thead", "tfoot", "tbody", "tr"]);
const SAFE_ATTRS = new Set(
  (
    "xml:lang xmlns class id title xml:space style abbr accept " +
    "accept-charset accesskey action align alt archive axis border cellpadding cellspacing char charoff charset checked cite classid codebase codetype cols " +
    "colspan content coords data datetime declare defer dir disabled enctype for frame headers height href hreflang http-equiv ismap label lang longdesc " +
    "maxlength media method multiple name nohref profile readonly rel rev " +
    "rows rowspan rules scheme scope selected shape size span src standby summary tabindex type usemap valign value valuetype width"
  ).split(" "),
);
const ESCAPED: Record<string, string> = { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" };
const URL_ATTRS = new Set(["href", "src", "cite", "longdesc", "usemap", "profile", "action", "codebase", "classid", "data", "archive"]);
const SCHEME = /^([a-z][a-z0-9+.-]*):/;
const SAFE_SCHEMES = new Set(["http", "https", "mailto"]);

const escaped = (text: string): string => text.replace(/[<>&"']/g, (char) => ESCAPED[char]!);

function safeUrl(value: string): boolean {
  const scheme = SCHEME.exec(value.replace(/[\u0000-\u0020]/g, "").toLowerCase())?.[1];
  return scheme === undefined || SAFE_SCHEMES.has(scheme);
}

interface Clean {
  readonly tag: string;
  readonly attrs: readonly (readonly [string, string])[];
  readonly content: readonly (Clean | string)[];
}

function cleanAttrs(element: XmlFragment): (readonly [string, string])[] {
  const cell = element.tag === "td" || element.tag === "th";
  const lowered = new Map<string, string>();
  for (const [name, value] of [...element.attrs].reverse()) lowered.set((name.includes("/") ? name.slice(name.indexOf("/") + 1) : name).toLowerCase(), value);
  return [...lowered].filter(([name, value]) => SAFE_ATTRS.has(name) && !(cell && name === "colspan") && (!URL_ATTRS.has(name) || safeUrl(value)));
}

function cleanChildren(children: readonly (XmlFragment | string)[]): (Clean | string)[] {
  return children.flatMap((child) => cleanNode(child));
}

function cleanNode(node: XmlFragment | string): (Clean | string)[] {
  if (typeof node === "string") return [escaped(node)];
  if (node.tag === "table") {
    const allowed = node.content.filter((child) => typeof child !== "string" && TABLE_CHILDREN.has(child.tag));
    return [{ tag: node.tag, attrs: cleanAttrs(node), content: cleanChildren(allowed) }];
  }
  if (!SAFE_TAGS.has(node.tag)) return cleanChildren(node.content);
  const content = cleanChildren(node.content);
  const cell = node.tag === "td" || node.tag === "th";
  return [{ tag: node.tag, attrs: cleanAttrs(node), content: cell ? content.filter((child) => typeof child === "string" || child.tag !== "caption") : content }];
}

function emitted(node: Clean | string): string {
  if (typeof node === "string") return `${node}\n`;
  const attrs = node.attrs.map(([name, value]) => ` ${name}='${escaped(value)}'`).join("");
  return `<${node.tag}${attrs}>\n${node.content.map(emitted).join("")}</${node.tag}>\n`;
}

/**
 * A section's narrative as the XHTML a FHIR Narrative takes: wrapped in a `div`, with the elements and attributes XHTML does not
 * allow there removed and their text kept. Nothing when the narrative is not well-formed.
 */
export function cleanXhtml(text: string): string | null {
  const whole = parsedXml(text) !== null && text.startsWith("<div xmlns") ? text : `<div xmlns="http://www.w3.org/1999/xhtml">${text}</div>`;
  const parsed = parsedXml(whole);
  if (parsed === null) return null;
  const [root] = cleanNode(parsed);
  if (root === undefined || typeof root === "string") throw new Error("the narrative has no root element left");
  return emitted(root);
}
