import { createElement, useCallback, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";

/** React content waiting to be rendered into a native host element through a portal. */
type Presentation = {
  /** The native element the content is rendered into. */
  host: HTMLElement;
  /** The React content to render. */
  content: ReactNode;
  /** The portal's key, unique within the presentation. */
  key: number;
};

/**
 * Collects React content that imperative editor controllers mount into native host elements,
 * for {@link EditorPortals} to render as portals.
 */
export class EditorPresentation {
  /**
   * A counter that increases each time the presentation is cleared or disposed, so async renders
   * can detect that their results are stale.
   */
  revision = 0;
  private entries: readonly Presentation[] = [];
  private listeners = new Set<() => void>();
  private nextKey = 0;
  private disposed = false;
  private pending: Presentation[] = [];
  private initializers: (() => void)[] = [];
  private batchDepth = 0;

  /**
   * Adds a listener that is called whenever the mounted content changes.
   *
   * @returns A function that removes the listener.
   */
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  /** Returns the content currently mounted, for `useSyncExternalStore`. */
  getSnapshot = () => this.entries;

  /**
   * Renders React content into a native host element. Inside {@link batch}, the content is
   * rendered when the outermost batch ends; otherwise it is rendered synchronously.
   *
   * @throws `Error` if the presentation has been disposed.
   */
  mount(host: HTMLElement, content: ReactNode) {
    if (this.disposed) throw new Error("Cannot mount a disposed editor presentation.");
    this.pending.push({ host, content, key: this.nextKey++ });
    if (!this.batchDepth) this.commit();
  }

  /**
   * Runs `render` and renders everything it mounts in one synchronous commit, then runs its
   * {@link afterMount} callbacks. Batches can nest. If `render` throws, its pending content and
   * callbacks are discarded and the error is rethrown.
   *
   * @throws `Error` if the presentation has been disposed.
   */
  batch(render: () => void) {
    if (this.disposed) throw new Error("Cannot batch a disposed editor presentation.");
    const pendingStart = this.pending.length;
    const initializerStart = this.initializers.length;
    this.batchDepth++;
    try {
      render();
    } catch (error) {
      this.pending.length = pendingStart;
      this.initializers.length = initializerStart;
      throw error;
    } finally {
      this.batchDepth--;
      if (!this.batchDepth) this.commit();
    }
  }

  /**
   * Runs a callback once content mounted so far is in the DOM: at the end of the current
   * {@link batch}, or immediately outside one.
   *
   * @throws `Error` if the presentation has been disposed.
   */
  afterMount(initialize: () => void) {
    if (this.disposed) throw new Error("Cannot initialize a disposed editor presentation.");
    if (this.batchDepth) this.initializers.push(initialize);
    else initialize();
  }

  private commit() {
    const pending = this.pending;
    const initializers = this.initializers;
    this.pending = [];
    this.initializers = [];
    if (pending.length) {
      flushSync(() => {
        this.entries = this.entries.concat(pending);
        this.listeners.forEach((listener) => listener());
      });
    }
    initializers.forEach((initialize) => initialize());
  }

  /** Unmounts all content, drops pending work and increases {@link revision}. */
  clear() {
    this.revision++;
    this.pending = [];
    this.initializers = [];
    if (!this.entries.length) return;
    flushSync(() => {
      this.entries = [];
      this.listeners.forEach((listener) => listener());
    });
  }

  /**
   * Drops all content and listeners without notifying them, and increases {@link revision}. Later
   * calls to {@link mount}, {@link batch} and {@link afterMount} throw.
   */
  dispose() {
    this.revision++;
    this.disposed = true;
    this.entries = [];
    this.pending = [];
    this.initializers = [];
    this.listeners.clear();
  }
}

/** Renders the content mounted on an {@link EditorPresentation} into its host elements. */
export function EditorPortals({ presentation }: { presentation: EditorPresentation }) {
  const entries = useSyncExternalStore(presentation.subscribe, presentation.getSnapshot);
  return entries.map(({ host, content, key }) => createPortal(content, host, key));
}

/** Shows an existing native element inside React output by moving it into a wrapper span. */
function NativeControl({ element }: { element: HTMLElement }) {
  const attach = useCallback(
    (host: HTMLSpanElement | null) => {
      if (host) host.appendChild(element);
    },
    [element],
  );
  return <span ref={attach} style={{ display: "contents" }} />;
}

/**
 * Wraps a native control as React content. Controllers keep their existing native controls while
 * React owns the surrounding presentation.
 */
export function nativeControl(element: HTMLElement) {
  return createElement(NativeControl, { element });
}
