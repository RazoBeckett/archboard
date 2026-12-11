export function isDomNode(value: EventTarget | null): value is Node {
  return value !== null && "nodeType" in value && typeof value.nodeType === "number";
}

export function isElement(value: Node): value is Element {
  return value.nodeType === Node.ELEMENT_NODE;
}

export function isHtmlElement(value: EventTarget | null): value is HTMLElement {
  return isDomNode(value) && isElement(value) && value.namespaceURI === "http://www.w3.org/1999/xhtml";
}
