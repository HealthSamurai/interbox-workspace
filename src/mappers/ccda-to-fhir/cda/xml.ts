import { readXml, type XmlElement } from "@health-samurai/interbox/xml";

export interface XAttr {
  readonly ns: string | undefined;
  readonly name: string;
  readonly value: string;
}

export interface XElement {
  readonly ns: string | undefined;
  readonly name: string;
  readonly attrs: readonly XAttr[];
  readonly children: readonly XChild[];
  readonly textOrdinal: number | undefined;
}

export type XChild = XElement | string;

const BOM = 0xfeff;
const CLINICAL_DOCUMENT = { namespaces: { h: "urn:hl7-org:v3" }, root: "h:ClinicalDocument", huge: true };
const TEXT_START = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<(?:[^\s<>/!?:"'=]+:)?text(?=[\s/>])/g;

/** The document's text without a byte order mark and with Unix line ends, which is what every offset below counts in. */
export function prepared(source: string): string {
  const withoutBom = source.charCodeAt(0) === BOM ? source.slice(1) : source;
  return withoutBom.replaceAll("\r\n", "\n");
}

function built(element: XmlElement, counter: { texts: number }): XElement {
  const textOrdinal = element.name === "text" ? counter.texts++ : undefined;
  const attrs = element.nodes("@*").flatMap((node) => (node.kind === "attribute" ? [{ ns: node.namespace, name: node.name, value: node.content }] : []));
  const children: XChild[] = [];
  let afterText = false;
  for (const node of element.nodes("node()")) {
    if (node.kind === "text") {
      if (afterText) children[children.length - 1] = `${children[children.length - 1] as string}${node.content}`;
      else children.push(node.content);
      afterText = true;
      continue;
    }
    afterText = false;
    if (node.kind === "element") children.push(built(node, counter));
  }
  return { ns: element.namespace, name: element.name, attrs, children, textOrdinal };
}

/** The document as plain elements. Each `text` element carries its ordinal among the document's `text` elements. */
export function xmlTree(source: string): Promise<XElement> {
  return readXml(source, CLINICAL_DOCUMENT, (root) => built(root, { texts: 0 }));
}

/** Where each `text` element starts in the source, in document order, so a section's narrative can be cut out as written. */
export function textStartOffsets(source: string): number[] {
  const offsets: number[] = [];
  for (const found of source.matchAll(TEXT_START)) {
    const tag = found[0];
    if (!tag.startsWith("<!") && !tag.startsWith("<?")) offsets.push(found.index);
  }
  return offsets;
}
