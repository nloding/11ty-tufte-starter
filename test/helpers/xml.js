/**
 * A minimal XML parser for the feed and sitemap tests. It accepts what the build writes: an optional XML declaration, comments,
 * elements with quoted attributes, and text with the predefined and numeric
 * entities. Anything else, including an unclosed or mismatched element, a
 * bare `&` or `<`, a duplicate attribute, or more than one root element,
 * throws. No CDATA, doctype, or processing instructions besides the
 * declaration.
 */

/** @typedef {{ name: string, attributes: Record<string, string>, children: XmlElement[], text: string }} XmlElement */

const NAME = String.raw`[A-Za-z_][\w.:-]*`;
const ENTITY = /&(?:(amp|lt|gt|quot|apos)|#(\d+)|#x([\da-fA-F]+));/g;
const PREDEFINED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** Decodes entities, throwing on a bare `&` or `<`. */
function decode(text, where) {
  if (/</.test(text) || /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);)/.test(text)) {
    throw new Error(`XML: unescaped "&" or "<" in ${where}: ${JSON.stringify(text.slice(0, 80))}`);
  }
  return text.replace(ENTITY, (_, name, decimal, hex) =>
    name ? PREDEFINED[name] : String.fromCodePoint(Number.parseInt(decimal ?? hex, decimal ? 10 : 16)),
  );
}

const TOKEN = new RegExp(
  [
    String.raw`<!--(?:(?!--)[\s\S])*-->`,
    String.raw`<\/(${NAME})\s*>`,
    String.raw`<(${NAME})((?:\s+${NAME}\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>`,
    String.raw`([^<]+)`,
  ].join("|"),
  "y",
);
const ATTRIBUTE = new RegExp(String.raw`(${NAME})\s*=\s*(?:"([^"]*)"|'([^']*)')`, "g");

/**
 * Parses `text` and returns its root element.
 *
 * @param {string} text
 * @returns {XmlElement}
 */
export function parseXml(text) {
  const declaration = /^<\?xml\s+version="1\.[0-9]"(?:\s+encoding="[\w-]+")?\s*\?>/.exec(text);
  TOKEN.lastIndex = declaration ? declaration[0].length : 0;
  /** @type {XmlElement} */
  const document = { name: "#document", attributes: {}, children: [], text: "" };
  const stack = [document];
  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex;
    const match = TOKEN.exec(text);
    if (!match) throw new Error(`XML: unexpected markup at offset ${at}: ${JSON.stringify(text.slice(at, at + 40))}`);
    const [, closing, opening, attributeText, selfClosing, chars] = match;
    const parent = stack[stack.length - 1];
    if (chars !== undefined) {
      if (parent === document && chars.trim() !== "") throw new Error(`XML: text outside the root element at offset ${at}`);
      parent.text += decode(chars, `<${parent.name}>`);
    } else if (closing !== undefined) {
      if (closing !== parent.name) throw new Error(`XML: </${closing}> closes <${parent.name}> at offset ${at}`);
      stack.pop();
    } else if (opening !== undefined) {
      if (parent === document && document.children.length > 0) throw new Error(`XML: a second root element <${opening}>`);
      /** @type {XmlElement} */
      const element = { name: opening, attributes: {}, children: [], text: "" };
      for (const [, name, double, single] of attributeText.matchAll(ATTRIBUTE)) {
        if (Object.hasOwn(element.attributes, name)) throw new Error(`XML: duplicate attribute ${name} on <${opening}>`);
        element.attributes[name] = decode(double ?? single, `the ${name} attribute of <${opening}>`);
      }
      parent.children.push(element);
      if (!selfClosing) stack.push(element);
    }
  }
  if (stack.length > 1) throw new Error(`XML: <${stack[stack.length - 1].name}> is not closed`);
  if (document.children.length !== 1) throw new Error("XML: no root element");
  return document.children[0];
}

/**
 * The child elements of `element` named `name`.
 *
 * @param {XmlElement} element
 * @param {string} name
 * @returns {XmlElement[]}
 */
export function children(element, name) {
  return element.children.filter((child) => child.name === name);
}

/**
 * The only child element of `element` named `name`; throws unless there is
 * exactly one.
 *
 * @param {XmlElement} element
 * @param {string} name
 * @returns {XmlElement}
 */
export function child(element, name) {
  const found = children(element, name);
  if (found.length !== 1) throw new Error(`expected one <${name}> in <${element.name}>, found ${found.length}`);
  return found[0];
}
