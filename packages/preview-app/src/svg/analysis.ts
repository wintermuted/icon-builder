import { SVG_ELEMENT_GEOMETRY_ATTRIBUTES } from "./geometry.js";
import { assetSvgDataCache } from "./editor-state.js";
import type { ElementTree, PaintLayer, SvgData } from "../types.js";
import { canvasSource } from "../copilot-canvas.js";
import i18n from "../i18n/config.js";
import { activeLanguage } from "../i18n/format.js";

/** The SVG presentation properties that can hold a color, scanned when collecting palettes. */
export const SVG_PAINT_PROPERTIES = [
  "fill",
  "stroke",
  "stop-color",
  "flood-color",
  "lighting-color",
  "color",
];

/** A CSS selector matching the SVG shape elements that count as numbered paint layers. */
export const GRAPHIC_ELEMENT_SELECTOR = "path, rect, circle, ellipse, line, polyline, polygon";

/**
 * Returns an element's attributes for the attribute editor, adding empty entries for missing
 * geometry attributes and `stroke="none"` when no stroke is set.
 *
 * `fill`, `opacity` and `stroke` come first; other attributes keep their original order.
 *
 * @param elementName - The element's local name, such as `rect`.
 * @param attributes - The existing `[name, value]` pairs.
 * @returns A new array of `[name, value]` pairs.
 */
export function enumerateElementAttributes(elementName, attributes) {
  const entries = [...attributes];
  const existing = new Set(entries.map(([name]) => name));
  for (const name of SVG_ELEMENT_GEOMETRY_ATTRIBUTES.get(elementName) || []) {
    if (!existing.has(name)) entries.push([name, ""]);
  }
  if (!existing.has("stroke")) entries.push(["stroke", "none"]);
  const styleOrder = new Map([
    ["fill", 0],
    ["opacity", 1],
    ["stroke", 2],
  ]);
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((left, right) => {
      const leftOrder = styleOrder.get(left.entry[0]) ?? 3;
      const rightOrder = styleOrder.get(right.entry[0]) ?? 3;
      return leftOrder - rightOrder || left.index - right.index;
    })
    .map(({ entry }) => entry);
}

/**
 * Returns a hex color as uppercase 6- or 8-digit `#RRGGBB(AA)`, expanding short forms.
 *
 * @returns The normalized color, or `""` if the value is not a hex color.
 */
export function normalizeSvgColor(value) {
  const color = String(value || "").trim();
  const hex = color.match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i)?.[1];
  if (!hex) return "";
  const expanded =
    hex.length <= 4 ? [...hex].map((character) => character.repeat(2)).join("") : hex;
  return `#${expanded.toUpperCase()}`;
}

/**
 * Returns the paint an element inherits for a property, checking the element and its ancestors
 * up to `svg`.
 *
 * @param element - The element to resolve the paint for.
 * @param property - The paint property, such as `fill` or `stroke`.
 * @param svg - The root element where the search stops.
 * @returns The normalized hex color or raw value, or the SVG default (`#000000` for `fill`,
 *   `none` otherwise) when nothing sets it.
 */
export function resolveSvgPaint(element, property, svg) {
  let candidate = element;
  while (candidate) {
    const value = String(
      candidate.getAttribute(property) || candidate.style?.getPropertyValue(property) || "",
    ).trim();
    if (value) return normalizeSvgColor(value) || value;
    if (candidate === svg) break;
    candidate = candidate.parentElement;
  }
  return property === "fill" ? "#000000" : "none";
}

/** Returns an element's resolved `fill` and `stroke` as `[property, value]` pairs, minus `none`. */
export function graphicElementPaints(element, svg) {
  return ["fill", "stroke"]
    .map((property) => [property, resolveSvgPaint(element, property, svg)])
    .filter(([, value]) => value !== "none");
}

/** Returns a short label for an element and its paints, such as `path · fill #FF0000`. */
export function describeGraphicElement(element, svg) {
  const paints = graphicElementPaints(element, svg).map(
    ([property, value]) => `${property} ${value}`,
  );
  return `${element.localName}${paints.length ? ` · ${paints.join(" · ")}` : ""}`;
}

/** Returns a paint layer for each shape element in the SVG, numbered from 1 in document order. */
export function computePaintLayers(svg: SVGSVGElement): PaintLayer[] {
  const graphicElements = Array.from(
    svg.querySelectorAll<SVGGraphicsElement>(GRAPHIC_ELEMENT_SELECTOR),
  );
  return graphicElements.map((element, index) => {
    let depth = 0;
    let ancestor = element.parentElement;
    while (ancestor && ancestor !== svg) {
      if (ancestor.localName === "g") depth += 1;
      ancestor = ancestor.parentElement;
    }
    return {
      number: index + 1,
      element: element.localName,
      elementNode: element,
      id: element.getAttribute("id") || "",
      paints: graphicElementPaints(element, svg),
      opacity: element.getAttribute("opacity") || "",
      attributes: Array.from(element.attributes, (attribute) => [attribute.name, attribute.value]),
      groupDepth: depth,
    };
  });
}

/**
 * Returns the shape elements under a container as a tree of `<g>` groups and numbered elements.
 *
 * Other containers, such as `defs`, are flattened into their parent so numbering matches
 * {@link computePaintLayers}.
 *
 * @param container - The element whose children to walk.
 * @param counter - The running element number, mutated as elements are found. Defaults to a
 *   new counter starting at `0`.
 */
export function buildElementTree(container: Element, counter = { value: 0 }): ElementTree[] {
  const nodes: ElementTree[] = [];
  for (const child of container.children) {
    if (child.matches(GRAPHIC_ELEMENT_SELECTOR)) {
      counter.value += 1;
      nodes.push({ type: "element", number: counter.value });
    } else if (child instanceof SVGGElement) {
      nodes.push({ type: "group", element: child, children: buildElementTree(child, counter) });
    } else {
      // Non-<g> containers (defs, clipPath, symbol, ...) aren't a visual group,
      // but their descendants still count toward numbering, so flatten them in.
      nodes.push(...buildElementTree(child, counter));
    }
  }
  return nodes;
}

/** Returns the numbers of every element in a tree node, including those in nested groups. */
export function collectElementNumbers(node) {
  if (node.type === "element") return [node.number];
  return node.children.flatMap(collectElementNumbers);
}

/** Returns a summary of the gradients, clip paths, masks and filters in a document, or `None`. */
export function describeSvgEffects(documentRoot) {
  const gradients = documentRoot.querySelectorAll("linearGradient, radialGradient").length;
  const clipPaths = documentRoot.querySelectorAll("clipPath").length;
  const masks = documentRoot.querySelectorAll("mask").length;
  const filters = documentRoot.querySelectorAll("filter").length;
  const used = [
    gradients && i18n.t("asset.effects.gradient", { count: gradients }),
    clipPaths && i18n.t("asset.effects.clipPath", { count: clipPaths }),
    masks && i18n.t("asset.effects.mask", { count: masks }),
    filters && i18n.t("asset.effects.filter", { count: filters }),
  ].filter((effect): effect is string => Boolean(effect));
  return used.length ? formatList(used) : i18n.t("asset.analysis.none");
}

/** Joins list items the way the active language lists units, such as `2 paths, 1 circle`. */
export function formatList(items: string[]) {
  return new Intl.ListFormat(activeLanguage(), { type: "unit", style: "short" }).format(items);
}

/**
 * Loads and analyzes an asset's SVG, using the Copilot canvas source when there is one.
 *
 * Results are cached per source in {@link assetSvgDataCache}, so later calls share the same
 * parsed document, including any edits made to it.
 *
 * @param source - The asset's source path, relative to the repository root.
 * @returns A promise that rejects if the file can't be fetched or isn't a valid SVG.
 */
export function loadAssetSvgData(source: string): Promise<SvgData> {
  if (!assetSvgDataCache.has(source)) {
    assetSvgDataCache.set(
      source,
      (async () => {
        let sourceText = canvasSource(source);
        if (sourceText === undefined) {
          const response = await fetch(`../${source}`);
          if (!response.ok) throw new Error(`Failed to load ${source}`);
          sourceText = await response.text();
        }
        const documentRoot = new DOMParser().parseFromString(sourceText, "image/svg+xml");
        if (documentRoot.querySelector("parsererror")) throw new Error(`Failed to parse ${source}`);

        const colors = [];
        for (const element of documentRoot.querySelectorAll("*")) {
          for (const property of SVG_PAINT_PROPERTIES) {
            const color = normalizeSvgColor(
              element.getAttribute(property) || element.style?.getPropertyValue(property),
            );
            if (color && !colors.includes(color)) colors.push(color);
          }
        }
        const svg = documentRoot.querySelector("svg");
        if (!svg || svg !== documentRoot.documentElement)
          throw new Error(`Failed to parse ${source}`);
        const graphicElements = Array.from(documentRoot.querySelectorAll(GRAPHIC_ELEMENT_SELECTOR));
        const paths = Array.from(documentRoot.querySelectorAll("path"));
        const pathCommands = /[AaCcHhLlMmQqSsTtVvZz]/g;
        const paintLayers = computePaintLayers(svg);
        return {
          colors,
          viewBox: svg.getAttribute("viewBox") || "Not set",
          width: svg.getAttribute("width") || "Not set",
          height: svg.getAttribute("height") || "Not set",
          paintLayers,
          paintLayerCount: paintLayers.length,
          topmostLayer: graphicElements.length
            ? describeGraphicElement(graphicElements.at(-1), svg)
            : i18n.t("asset.analysis.none"),
          pathCount: paths.length,
          closedPathCount: paths.filter((path) => /[Zz]/.test(path.getAttribute("d") || "")).length,
          pathSubpathCount: paths.reduce(
            (count, path) => count + ((path.getAttribute("d") || "").match(/[Mm]/g)?.length || 0),
            0,
          ),
          pathCommandCount: paths.reduce(
            (count, path) =>
              count + ((path.getAttribute("d") || "").match(pathCommands)?.length || 0),
            0,
          ),
          groupCount: documentRoot.querySelectorAll("g").length,
          maxGroupDepth: Math.max(0, ...paintLayers.map((layer) => layer.groupDepth)),
          effects: describeSvgEffects(documentRoot),
          byteSize: new TextEncoder().encode(sourceText).length,
          accessibleName: svg.querySelector("title")?.textContent?.trim() || "Not defined",
          description: svg.querySelector("desc")?.textContent?.trim() || "Not defined",
          svg,
        };
      })(),
    );
  }
  return assetSvgDataCache.get(source);
}

/** Returns a promise for the distinct hex colors used in an asset's SVG, in document order. */
export function loadAssetColors(source) {
  return loadAssetSvgData(source).then((data) => data.colors);
}
