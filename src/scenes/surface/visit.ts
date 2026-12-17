import type Phaser from 'phaser';
import type { ShipHullId } from '@/config/shipHulls';
import type { Action } from './controls';

export interface SurfaceContext {
  scene: Phaser.Scene;
  layer: HTMLElement;
  level: number;
  hull: ShipHullId;
  still: boolean;
  exit(): void;
}

type Overlay = 'panel' | 'preview' | 'framing' | 'hidden';
type Mode = 'landing' | 'drive' | Overlay | 'recall' | 'show' | 'boardingShow' | 'finished';

// A static panel holds the canvas. A live camera or instrument can repaint
// without advancing the simulation. Closing either releases just this hold.
export class Visit {
  private state: Mode = 'landing';
  constructor(
    public hour: number,
    private screen: { pause(): void; resume(): void }
  ) {}
  get mode() {
    return this.state;
  }
  get showing() {
    return this.state === 'show' || this.state === 'boardingShow';
  }
  get stopped() {
    return this.state === 'panel' || this.state === 'preview' || this.state === 'finished';
  }
  private enter(next: Mode) {
    if (this.state === 'finished') return;
    const held = this.state === 'panel';
    this.state = next;
    if (next === 'panel') this.screen.pause();
    else if (held) this.screen.resume();
  }
  overlay(mode: Overlay) {
    this.enter(mode);
  }
  drive() {
    this.enter('drive');
  }
  celebrate(boarding: boolean) {
    this.enter(boarding ? 'boardingShow' : 'show');
  }
  endShow() {
    const board = this.state === 'boardingShow';
    this.enter(board ? 'recall' : 'drive');
    return board;
  }
  depart() {
    this.enter('recall');
  }
  finish() {
    if (this.state === 'finished') return false;
    this.enter('finished');
    return true;
  }
  action(input: Action) {
    return resolveVisitAction(this.state, input);
  }
}

// Resolve a single intent before dispatch. A skip that finishes a landing
// must never also pause the newly active driving controls.
function resolveVisitAction(mode: Mode, action: Action) {
  const skip = action === 'skip' || action === 'pause';
  switch (mode) {
    case 'boardingShow':
    case 'show':
      return skip ? 'endShow' : undefined;
    case 'landing':
    case 'recall':
      if (action === 'pause' || action === 'photo') return 'toggleFlight';
      if (action === 'skip') return mode === 'landing' ? 'land' : 'finish';
      return;
    case 'hidden':
      return 'restore';
    case 'panel':
    case 'preview':
    case 'framing':
      return action === 'pause' ? 'restore' : undefined;
    case 'drive':
      return action === 'skip' ? undefined : action;
  }
}
