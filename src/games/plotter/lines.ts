import type { LineGroup } from '../../core/endLines';
import type { Line } from '../../core/voice';

/** Everything Pixel Plotter says itself: one line as a level starts, its one new idea. */

export const START_LINES: Record<string, Line> = {
  'pixel-plotter:1': { key: 'plot-point', text: 'A point is two numbers. First across, then up.' },
  'pixel-plotter:2': { key: 'plot-run', text: 'Drag along a row or a column, from one point to the other.' },
  'pixel-plotter:3': { key: 'plot-negative', text: 'Negative numbers are left of zero, and below it.' },
  'pixel-plotter:4': { key: 'plot-scale', text: 'Twice as wide and twice as tall. That is a scale of 2.' },
  'pixel-plotter:5': { key: 'plot-slide', text: 'Slide the picture. Every block moves the same way.' },
};

export const plotterLines = (): LineGroup => ({ title: 'Pixel Plotter', lines: Object.values(START_LINES) });
