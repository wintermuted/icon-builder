import type { ProjectOrganization } from "../../preview-server/src/organization.js";
export type {
  AssetCollection,
  OrganizationMutation,
  OrganizationTarget,
  ProjectOrganization,
} from "../../preview-server/src/organization.js";

/** A logo or glyph registered in `manifests/assets.json`. */
export interface Asset {
  /** The kebab-case asset ID, used in output file names and routes. */
  id: string;
  /** The display name. */
  label: string;
  /** The SVG source path, relative to the repository root. */
  source: string;
  /** The display name of the project the asset belongs to, if any. */
  project?: string;
  /** The kind of mark, such as `Logo`, `Logomark`, `Wordmark` or `Glyph`, if set. */
  logoType?: string;
  /** The PNG export sizes, in pixels. When left out, only the common preview sizes are shown. */
  variants?: { size: number }[];
}

/**
 * A reference that steers agents working on a project, such as an image, a file, a link or a
 * note. Which fields are set depends on `kind`.
 */
export interface SteeringSource {
  /** The source type: `image`, `file`, `url` or `text`. */
  kind?: string;
  /** The image path or URL, for `image` sources. */
  src?: string;
  /** The link, for `url` sources. */
  url?: string;
  /** The file path, relative to the repository root, for `file` sources. */
  path?: string;
  /** The display title. */
  title?: string;
  /** The alternative text for an image. */
  alt?: string;
  /** The note text, for `text` sources. */
  text?: string;
  /** The colors extracted from an image, with the share of the image each covers, in percent. */
  palette?: { hex: string; percentage?: number }[];
}

/** A project's agent steering, normalized so every list is present. */
export interface ProjectSteer {
  /** Short guidance notes for agents. */
  notes: string[];
  /** The reference sources. */
  sources: SteeringSource[];
  /** The favorite colors, as uppercase `#RRGGBB` hex strings. */
  favoriteColors: string[];
  /** Colors added outside the palette sources, as uppercase `#RRGGBB` hex strings. */
  customColors: string[];
}

/** A project's metadata from the manifest. */
export interface Project {
  /** The display name, which assets refer to in their `project` field. */
  name: string;
  /** The project's collections and tags. When left out, the project has none. */
  organization?: ProjectOrganization;
  /** The directory name under `assets/svg/`. Defaults to a slug of `name`. */
  slug?: string;
  /** The key for the project's favorite assets in local storage. Defaults to `slug` or `name`. */
  favoritesId?: string;
  /** The ID of the asset shown first on the project page. Defaults to the first project asset. */
  primaryAssetId?: string;
  /** The path of the project's documentation. Defaults to `assets/svg/<slug>/README.md`. */
  documentation?: string;
  /** Example prompts shown on the project page. When left out, default prompts are shown. */
  samplePrompts?: string[];
  /** The agent steering as stored in the manifest, before normalizing. */
  agentSteer?: Partial<ProjectSteer>;
  /** The configured icon slots, by slot ID. Unconfigured slots show as empty. */
  iconSlots?: Record<
    string,
    {
      /** The slot's title. Defaults to the slot's label. */
      title?: string;
      /** A short note shown with the slot. */
      note?: string;
      /** The ID of the asset shown in the slot. */
      assetId?: string;
      /** The image path or URL shown when there is no `assetId`. */
      src?: string;
      /** The link shown when there is no asset or image. */
      url?: string;
    }
  >;
}

/** A rectangle given by its edges, in SVG user units unless noted otherwise. */
export interface Box {
  /** The x coordinate of the left edge. */
  left: number;
  /** The y coordinate of the top edge. */
  top: number;
  /** The x coordinate of the right edge. */
  right: number;
  /** The y coordinate of the bottom edge. */
  bottom: number;
}

/** The unsaved changes made to one element of an asset's SVG in the editor. */
export interface LayerEdit {
  /** The new paint values, such as `fill` and `stroke`, by property. */
  paints: Record<string, string>;
  /** The new attribute values, such as `points` or `x1`, by attribute name. */
  attrs: Record<string, string>;
  /** The new opacity, from `0` to `1`. When left out, the opacity is unchanged. */
  opacity?: number;
  /** The horizontal move, in SVG user units. Defaults to `0`. */
  offsetX?: number;
  /** The vertical move, in SVG user units. Defaults to `0`. */
  offsetY?: number;
  /** The rotation around the element's center, in degrees. Defaults to `0`. */
  rotation?: number;
  /**
   * The resized box, before `offsetX` and `offsetY` are applied, and the element's original box
   * it scales from. When left out, the element keeps its size.
   */
  resize?: Box & {
    /** The x coordinate of the original box's left edge. */
    nativeLeft: number;
    /** The y coordinate of the original box's top edge. */
    nativeTop: number;
    /** The original box's width. */
    nativeWidth: number;
    /** The original box's height. */
    nativeHeight: number;
  };
}

/** A shape element of an SVG, as listed in the editor's element list. */
export interface PaintLayer {
  /** The element's 1-based position among the SVG's shape elements, in document order. */
  number: number;
  /** The element's tag name, such as `path`. */
  element: string;
  /** The element itself. */
  elementNode: SVGGraphicsElement;
  /** The element's `id` attribute, or `""` if it has none. */
  id: string;
  /** The resolved `fill` and `stroke` as `[property, value]` pairs, without `none` values. */
  paints: string[][];
  /** The element's `opacity` attribute, or `""` if it has none. */
  opacity: string;
  /** The element's attributes as `[name, value]` pairs. */
  attributes: string[][];
  /** The number of `<g>` groups the element is nested in. */
  groupDepth: number;
}

/**
 * A node in the tree of an SVG's groups and shape elements.
 *
 * - `element`: a shape element, by its 1-based {@link PaintLayer} number.
 * - `group`: a `<g>` element and the nodes inside it.
 */
export type ElementTree =
  | {
      /** The node kind. */
      type: "element";
      /** The element's 1-based paint layer number. */
      number: number;
    }
  | {
      /** The node kind. */
      type: "group";
      /** The `<g>` element. */
      element: SVGGElement;
      /** The groups and elements inside the group, in document order. */
      children: ElementTree[];
    };

/**
 * The parsed SVG of an asset and the statistics the editor's diagnostics show.
 *
 * Text fields hold `Not set`, `Not defined` or `None` when the SVG has no value for them.
 */
export interface SvgData {
  /** The distinct colors the SVG uses, as hex strings, in document order. */
  colors: string[];
  /** The root `viewBox` attribute. */
  viewBox: string;
  /** The root `width` attribute. */
  width: string;
  /** The root `height` attribute. */
  height: string;
  /** The shape elements, in document order. */
  paintLayers: PaintLayer[];
  /** The number of shape elements. */
  paintLayerCount: number;
  /** A description of the last-drawn shape element and its paints. */
  topmostLayer: string;
  /** The number of `<path>` elements. */
  pathCount: number;
  /** The number of paths whose data contains a close command. */
  closedPathCount: number;
  /** The total number of subpaths, counted by move commands. */
  pathSubpathCount: number;
  /** The total number of path commands. */
  pathCommandCount: number;
  /** The number of `<g>` elements. */
  groupCount: number;
  /** The deepest nesting of a shape element in groups. */
  maxGroupDepth: number;
  /** A summary of the gradients, clip paths, masks and filters. */
  effects: string;
  /** The size of the SVG source, in bytes. */
  byteSize: number;
  /** The text of the `<title>` element. */
  accessibleName: string;
  /** The text of the `<desc>` element. */
  description: string;
  /** The parsed root element, which editor changes are applied to. */
  svg: SVGSVGElement;
}

/**
 * Lets the canvas read and change the selection in the editor's element list. Layer numbers are
 * 1-based paint layer numbers.
 */
export interface LayerController {
  /** Highlights a layer while the pointer is over it on the canvas. */
  setHoveredLayer(number: number): void;
  /** Removes the hover highlight from a layer. */
  clearHoveredLayer(number: number): void;
  /**
   * Selects a layer, or toggles it in the multi-selection when `additive` is `true`. Selecting the
   * selected layer again clears the selection.
   */
  selectLayer(number: number, options?: { additive?: boolean }): void;
  /** Returns the primary selected layer, or `null` if nothing is selected. */
  getSelectedLayer(): number | null;
  /** Returns every selected layer. */
  getMultiSelection(): number[];
  /** Updates a layer's position and size inputs, such as `x` and `width`, in SVG user units. */
  syncDimensionInputs(number: number, values: Record<string, string | number>): void;
  /** Updates a layer's geometry attribute input, such as `points`, if the editor has one. */
  syncGeometryInput?(number: number, name: string, value: string): void;
  /** Opens a layer's editor panel, if the editor supports it. */
  openEditor?(number: number): void;
}
