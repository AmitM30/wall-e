import type * as Phaser from 'phaser';
import type { Line } from '../../core/voice';
import type { Rocket } from './rocket';

/**
 * What one kind of round does its own way. Make10Scene does all that every round shares:
 * the rocket rolling in, the stacks to drag, the marks, the help, the launch and the end.
 */

export interface Stack {
  n: number;
  c: Phaser.GameObjects.Container;
  label: Phaser.GameObjects.Text;
  homeX: number;
  homeY: number;
  width: number;
  height: number;
}

export interface Stage {
  scene: Phaser.Scene;
  rocket: Rocket;
  /** Hands over something made for this round, to be cleared away with it. */
  keep: (thing: Phaser.GameObjects.GameObject) => void;
}

export interface Play {
  /** The number sentence of the rocket as it stands, shown while the child thinks. */
  standing?: string;
  /** What a stack on the right looks like, drawn round its middle. */
  stackArt(n: number): { parts: Phaser.GameObjects.GameObject[]; width: number; height: number };
  /** The rocket has rolled in: says what is asked, and calls `ready` when the child may move. */
  arrive(first: boolean, ready: () => void): void;
  /** A stack was let go at the rocket: moves the blocks. */
  drop(stack: Stack): Drop;
  /** The worked example: the places of the tank to count, in order, and what is said meanwhile. */
  count: { places: number[]; color: string; lines: Line[] };
}

export interface Drop {
  /** How long the blocks take to get there. */
  ms: number;
  /** The number sentence of what happened, shown and said. */
  sentence: string;
  lines: Line[];
  /** If it was wrong: the colour of the sentence, and what the rocket does besides shaking. */
  missColor: string;
  react(): void;
  /** Takes the blocks back. Returns how long until the stack is home again. */
  undo(): number;
  /** If it was right: gets everything ready to lift off. */
  done(): void;
}
