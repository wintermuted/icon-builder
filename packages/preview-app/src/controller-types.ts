import type {
  Asset,
  Box,
  LayerController,
  LayerEdit,
  PaintLayer,
  ProjectSteer,
  SvgData,
} from "./types.js";
import type { EditorPresentation } from "./editor/presentation.js";

/** A point or scale with separate horizontal and vertical values. */
type Point = {
  /** The horizontal value. */
  x: number;
  /** The vertical value. */
  y: number;
};
/** The pointer and start position of a canvas gesture. */
type Gesture = {
  /** The ID of the pointer making the gesture. */
  pointerId: number;
  /** The pointer's x position when the gesture started, in client pixels. */
  startX: number;
  /** The pointer's y position when the gesture started, in client pixels. */
  startY: number;
};
/** One element's box at the start of a group resize. Boxes are in SVG user units. */
type ResizeEntry = {
  /** The element's 1-based layer number. */
  layerNumber: number;
  /** The element's untransformed bounding box. */
  nativeBBox: DOMRect;
  /** The element's horizontal move at the start, in SVG user units. */
  offsetX: number;
  /** The element's vertical move at the start, in SVG user units. */
  offsetY: number;
  /** The element's box without its move, the frame `resize` edits are stored in. */
  base: Box;
  /** The element's box with its move applied, for comparing with other elements. */
  adjusted: Box;
};
/** An element's edges and center, in screen pixels relative to the preview container. */
type Edges = Box & {
  /** The x coordinate of the center. */
  centerX: number;
  /** The y coordinate of the center. */
  centerY: number;
};
/** An alignment snap on one axis, or `null` when nothing is close enough to snap to. */
type Snap = {
  /** The distance to move to align, in screen pixels. */
  delta: number;
  /** The position of the matched edge or center, in screen pixels, where the guide is drawn. */
  screenPos: number;
} | null;

/**
 * The elements, state and helpers that the canvas interaction controllers share.
 *
 * Each controller takes the members it needs. Layer numbers are 1-based indexes into
 * {@link CanvasBindings.getGraphics}. Overlay elements are `null` when the page doesn't have them.
 */
export interface CanvasBindings {
  /** The asset being edited. */
  asset: Asset;
  /** The element that holds the asset's SVG. */
  root: HTMLElement;
  /** The canvas area that overlay positions are relative to. */
  previewContainer: HTMLElement;
  /** The overlay that holds the resize and rotate handles. */
  handles: HTMLElement | null;
  /** The overlay that holds the shape edit mode point handles. */
  points: HTMLElement | null;
  /** The overlay that holds the alignment guide lines. */
  guides: HTMLElement | null;
  /** The tooltip that shows the selected element's position and size. */
  tooltip: HTMLElement | null;
  /** The grid overlay. */
  gridOverlay: HTMLElement | null;
  /** The banner shown in shape edit mode. */
  shapeModeBanner: HTMLElement | null;
  /** The editor's element list, which owns the selection. */
  layersController: LayerController;
  /** Returns the SVG's shape elements in document order. */
  getGraphics(): SVGGraphicsElement[];
  /** Returns the SVG user units per screen pixel on each axis. */
  getUnitsPerPixel(): Point;
  /** Returns the edges of the artboard and of every element except the given 0-based indexes. */
  getAlignmentTargets(excludeIndices: number[]): Edges[];
  /** Returns an element's edges and center. */
  getElementEdges(element: SVGGraphicsElement): Edges;
  /** Returns the closest snap of the active edges named in `keys` to the same edges of a target. */
  findAxisSnap(active: Edges, keys: string[], targets: Edges[]): Snap;
  /** Draws a vertical (`v`) or horizontal (`h`) guide line at a screen position, in pixels. */
  showGuide(axis: string, position: number): void;
  /** Removes every alignment guide line. */
  clearGuides(): void;
  /** Updates a layer's position and size inputs in the element list. */
  syncLayerDimensions(layer: number): void;
  /** Places the handles around a layer or the multi-selection, or hides them for `null`. */
  updateHandles(layer: number | null): void;
  /** Refreshes the tooltip and handles for a layer, or hides the tooltip for `null`. */
  updateTooltip(layer: number | null): void;
  /** Places the point handles of the shape being edited. */
  updatePointHandles(): void;
  /** Shows, hides and scales the grid overlay. */
  updateGridOverlay(): void;
  /** Shows or hides the shape edit mode banner. */
  updateShapeModeBanner(): void;
  /** Leaves shape edit mode, if it is on. */
  exitShapeEditMode(): void;
  /** Returns a value rounded to the grid while snapping is on, or the value unchanged. */
  snapToGrid(value: number): number;
  /** Called when a canvas gesture changes the asset's edits. */
  onLayerEdited?(): void;
  /** The layer in shape edit mode, or `null` when the mode is off. */
  shapeEditLayerNumber: number | null;
  /** Whether the grid overlay is shown. */
  gridVisible: boolean;
  /** Whether moves and resizes snap to the grid. */
  gridEnabled: boolean;
  /** The grid spacing, in SVG user units. */
  gridSize: number;
  /** The point handle being dragged in shape edit mode, or `null`. */
  pointDragState: {
    handleEl: HTMLElement;
    pointerId: number;
    index: number;
    inverse: DOMMatrix;
    points: Point[];
  } | null;
  /** The rotation in progress, with its center in client pixels and angles in degrees. */
  rotateState: {
    layerNumber: number;
    pointerId: number;
    centerX: number;
    centerY: number;
    startAngleDeg: number;
    startPointerAngleDeg: number;
  } | null;
  /** The single-element resize in progress, with the dragged handle name, or `null`. */
  resizeState:
    | (Gesture & {
        layerNumber: number;
        handle: string;
        nativeBBox: DOMRect;
        currentBox: Box;
        unitsPerPixel: Point;
      })
    | null;
  /** The group resize in progress, with the group's box at the start, or `null`. */
  groupResizeState:
    | (Gesture & {
        handle: string;
        unitsPerPixel: Point;
        initialBox: Box;
        entries: ResizeEntry[];
      })
    | null;
  /** The drag of one or more selected elements in progress, or `null`. */
  dragState:
    | (Gesture & {
        layerNumbers: number[];
        primaryLayerNumber: number;
        bases: Map<number, { offsetX: number; offsetY: number }>;
        scaleX: number;
        scaleY: number;
        moved: boolean;
      })
    | null;
}

/**
 * The data, elements and helpers that the editor's element list shares with its rows, group tree
 * and paint controls.
 *
 * Each part takes the members it needs. Layer numbers are 1-based {@link PaintLayer} numbers.
 */
export interface LayerBindings {
  /** The presentation that mounts the editor's React content. */
  presentation: EditorPresentation;
  /** The asset being edited. */
  asset: Asset;
  /** The asset's parsed SVG. */
  data: SvgData;
  /** The layer a row or paint control is for. */
  layer: PaintLayer;
  /** The asset's unsaved edits, by layer number. */
  layerEdits: Map<number, LayerEdit>;
  /** The element list's rows, by layer number. */
  layerItems: Map<number, HTMLLIElement>;
  /** The rows' select buttons, by layer number. */
  layerButtons: Map<number, HTMLElement>;
  /** The rows' edit buttons, by layer number. */
  layerEditButtons: Map<number, HTMLButtonElement>;
  /** The rows' combine checkboxes, by layer number. */
  layerCheckboxes: Map<number, HTMLInputElement>;
  /** The open editor's geometry inputs, keyed `<layer number>:<attribute name>`. */
  geometryInputs: Map<string, HTMLInputElement | HTMLTextAreaElement>;
  /** The SVG's layers by number. */
  layerByNumber: Map<number, PaintLayer>;
  /** The layers checked for combining into a group. */
  selection: Set<number>;
  /** The element that holds the element list. */
  root: HTMLElement;
  /** The panel that shows the open element editor. */
  editorPanel: HTMLElement;
  /** The bar with the combine and add-element actions. */
  actionsBar: HTMLElement;
  /** The layer under the pointer, or `null`. */
  hoveredLayerNumber: number | null;
  /** The layer whose row has keyboard focus, or `null`. */
  focusedLayerNumber: number | null;
  /** Called when the highlighted layer changes, with its number and whether any is highlighted. */
  onHighlight?(layer: number | null, highlighted: boolean): void;
  /** Called when the user edits the SVG, with the layer and its edits when one layer changed. */
  onEdit?(layer?: number, edit?: LayerEdit): void;
  /** Called when the asset changed structurally and the views must re-render. */
  onRefresh(): void;
  /** Updates the rows' highlight and selected states. */
  syncHighlight(): void;
  /** Updates the combine checkboxes and actions to match {@link LayerBindings.selection}. */
  syncSelection(): void;
  /** Selects a layer, or toggles it in the multi-selection when `additive` is `true`. */
  selectLayer(layer: number, options?: { additive?: boolean }): void;
  /** Adds a new shape element, such as `rect`, to a container in the SVG and re-renders. */
  addElement(shape: string, container: SVGElement): void;
  /** Adds the list row for a layer to a container. */
  renderElementRow(layer: PaintLayer, container: HTMLElement): void;
}

/** The project steering data and helpers that the project page's source cards share. */
export interface ProjectSourceBindings {
  /** The project's normalized steering. */
  steer: ProjectSteer;
  /** The display name of the project the sources belong to. */
  targetProject: string;
  /** The element that holds the source cards. */
  sourcesGrid: HTMLElement;
  /** Updates the page after a favorite color change, with the server's result and the color. */
  applyFavoriteResult(
    result: Pick<ProjectSteer, "favoriteColors" | "customColors">,
    color: string,
  ): void;
}
