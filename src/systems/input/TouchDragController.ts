import { beginDrag, dragDesiredVelocity, dragTarget, type DragBounds, type DragState } from './relativeDrag';

/** Keeps the dragged ship clear of the very edge so it stays fully visible. */
const DRAG_EDGE_MARGIN = 18;

/**
 * Tracks a single active touch-steering finger and converts its relative displacement into a desired
 * velocity vector, re-anchoring whenever the ship moves outside the drag (respawn or keyboard input).
 */
export class TouchDragController {
  private pointerId: number | null = null;
  private state: DragState | null = null;
  private fingerX = 0;
  private fingerY = 0;
  /** Touch-down point, used for the first anchor so movement before the next ship update still counts. */
  private downX = 0;
  private downY = 0;
  private anchorGeneration: number | null = null;

  get isActive(): boolean {
    return this.pointerId !== null;
  }

  ownsPointer(pointerId: number): boolean {
    return this.pointerId === pointerId;
  }

  start(pointerId: number, x: number, y: number): void {
    if (this.pointerId !== null) return;
    this.pointerId = pointerId;
    this.fingerX = this.downX = x;
    this.fingerY = this.downY = y;
    // Anchored against the ship on the first velocity query, when the ship position is known.
    this.state = null;
    this.anchorGeneration = null;
  }

  move(pointerId: number, x: number, y: number): void {
    if (pointerId !== this.pointerId) return;
    this.fingerX = x;
    this.fingerY = y;
  }

  releaseIfMatching(pointerId: number): void {
    if (pointerId === this.pointerId) this.release();
  }

  release(): void {
    this.pointerId = null;
    this.state = null;
    this.anchorGeneration = null;
  }

  getDesiredVelocity(
    shipX: number,
    shipY: number,
    anchorGeneration: number,
    maxSpeed: number,
    viewport: DragBounds
  ): { vx: number; vy: number } | null {
    if (this.pointerId === null) return null;

    if (this.state === null) {
      this.state = beginDrag(this.downX, this.downY, shipX, shipY);
      this.anchorGeneration = anchorGeneration;
    } else if (this.anchorGeneration !== anchorGeneration) {
      // The ship moved without the drag (respawn, keyboard): re-anchor where the finger is now.
      this.state = beginDrag(this.fingerX, this.fingerY, shipX, shipY);
      this.anchorGeneration = anchorGeneration;
    }

    const target = dragTarget(this.state, this.fingerX, this.fingerY, {
      left: viewport.left + DRAG_EDGE_MARGIN,
      top: viewport.top + DRAG_EDGE_MARGIN,
      right: viewport.right - DRAG_EDGE_MARGIN,
      bottom: viewport.bottom - DRAG_EDGE_MARGIN,
    });
    return dragDesiredVelocity(shipX, shipY, target.x, target.y, maxSpeed);
  }
}
