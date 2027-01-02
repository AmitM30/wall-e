import * as Phaser from 'phaser';
import { C, drawStar } from '../core/ui';

const GLASS = 0x6cc3ff;
const CELL = 0x3f7fd0;

/**
 * The buildings of every place, as simple blocks about 100 wide, standing on
 * the ground at (x, gy). Each is told by its outline. Locked ones all look
 * alike: outlines waiting to be earned.
 */
export function drawBuilding(g: Phaser.GameObjects.Graphics, x: number, gy: number, id: string, on: boolean): void {
  if (!on) {
    g.lineStyle(3, C.panelEdge, 1);
    g.strokeRoundedRect(x - 44, gy - 84, 88, 84, 10);
    g.fillStyle(C.panelEdge, 1);
    g.fillRoundedRect(x - 14, gy - 50, 28, 24, 5);
    g.lineStyle(5, C.panelEdge, 1);
    g.beginPath();
    g.arc(x, gy - 50, 10, Math.PI, 0, false);
    g.strokePath();
    return;
  }
  const block = (bx: number, by: number, w: number, h: number, color: number) =>
    g.fillStyle(color, 1).fillRect(x + bx, gy + by, w, h);
  const dot = (dx: number, dy: number, r: number, color: number) => g.fillStyle(color, 1).fillCircle(x + dx, gy + dy, r);
  const line = (x1: number, y1: number, x2: number, y2: number, width: number, color: number) =>
    g.lineStyle(width, color, 1).lineBetween(x + x1, gy + y1, x + x2, gy + y2);
  const tri = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, color: number) =>
    g.fillStyle(color, 1).fillTriangle(x + x1, gy + y1, x + x2, gy + y2, x + x3, gy + y3);
  const arc = (dx: number, dy: number, r: number, from: number, to: number, width: number, color: number) => {
    g.lineStyle(width, color, 1);
    g.beginPath();
    g.arc(x + dx, gy + dy, r, from, to, false);
    g.strokePath();
  };
  switch (id) {
    // ---- Moon Base
    case 'rocket-pad':
      block(-50, -12, 100, 12, C.hullDark);
      block(-14, -76, 28, 64, C.hull);
      tri(-14, -76, 0, -104, 14, -76, C.accent);
      block(-8, -62, 16, 16, C.fuel);
      break;
    case 'fuel-depot':
      block(-46, -70, 40, 70, C.fuel);
      block(6, -54, 40, 54, C.fuelDark);
      block(-46, -70, 40, 10, C.fuelLight);
      block(6, -54, 40, 10, C.fuel);
      break;
    case 'landing-dock':
      block(-52, -16, 104, 16, C.fresh);
      block(-52, -16, 104, 5, C.freshLight);
      block(-40, -56, 8, 40, C.hullDark);
      block(-44, -66, 16, 10, C.bad);
      break;
    case 'mars-hangar':
      g.fillStyle(C.accentDark, 1).fillRoundedRect(x - 50, gy - 76, 100, 76, { tl: 40, tr: 40, bl: 0, br: 0 });
      block(-26, -44, 52, 44, C.slot);
      break;
    case 'cargo-bay':
      block(-46, -36, 44, 36, C.fresh);
      block(2, -36, 44, 36, C.fuel);
      block(-22, -72, 44, 36, C.accent);
      break;

    // ---- Mars Camp
    case 'habitat-dome':
      // A round dome with its airlock sticking out to one side.
      g.fillStyle(C.hull, 1).beginPath();
      g.arc(x - 8, gy, 46, Math.PI, Math.PI * 2, false);
      g.closePath();
      g.fillPath();
      block(30, -24, 24, 24, C.hullDark);
      block(38, -18, 10, 18, C.slot);
      for (const [dx, dy] of [[-32, -18], [-8, -28], [16, -18]]) dot(dx, dy, 7, GLASS);
      block(-54, -5, 92, 5, C.hullDark);
      break;
    case 'rover-garage':
      // A sloping roof on two posts, with the rover parked under it.
      tri(-52, -88, 52, -64, 52, -54, C.accent);
      tri(-52, -88, -52, -78, 52, -54, C.accent);
      block(-48, -78, 8, 78, C.hullDark);
      block(40, -57, 8, 57, C.hullDark);
      block(-28, -32, 56, 16, C.fuel);
      block(-22, -46, 24, 14, C.hull);
      line(18, -32, 24, -52, 3, C.hull);
      dot(24, -52, 4, C.bad);
      for (const dx of [-22, 0, 22]) {
        dot(dx, -10, 10, C.hullDark);
        dot(dx, -10, 4, C.slot);
      }
      break;
    case 'greenhouse':
      // A glass house with a pointed roof and plants inside.
      block(-46, -52, 92, 52, 0x1d4a63);
      tri(-46, -52, 0, -94, 46, -52, 0x1d4a63);
      for (const dx of [-26, 0, 26]) {
        line(dx, -6, dx, -30, 4, C.freshDark);
        dot(dx - 6, -28, 8, C.fresh);
        dot(dx + 6, -32, 8, C.fresh);
        dot(dx, -40, 8, C.freshLight);
      }
      block(-46, -8, 92, 8, C.accentDark);
      for (const dx of [-46, -15, 15, 46]) line(dx, -52, dx, 0, 4, C.hull);
      line(-46, -52, 46, -52, 4, C.hull);
      line(-48, -51, 0, -94, 5, C.hull);
      line(0, -94, 48, -51, 5, C.hull);
      break;
    case 'water-tower':
      // A tank high up on thin legs.
      line(-32, 0, -20, -54, 6, C.hullDark);
      line(32, 0, 20, -54, 6, C.hullDark);
      line(-28, -14, 22, -46, 3, C.hullDark);
      line(28, -14, -22, -46, 3, C.hullDark);
      g.fillStyle(GLASS, 1).fillRoundedRect(x - 32, gy - 88, 64, 38, 8);
      block(-32, -72, 64, 6, CELL);
      tri(-36, -86, 0, -104, 36, -86, C.hull);
      break;
    case 'radio-mast':
      // A tall thin mast that calls out to both sides.
      line(-26, 0, 0, -88, 5, C.hull);
      line(26, 0, 0, -88, 5, C.hull);
      for (const [y, half] of [[-20, 20], [-42, 14], [-64, 7]]) line(-half, y, half, y, 4, C.hullDark);
      line(-20, -20, 14, -42, 2, C.hullDark);
      line(-14, -42, 7, -64, 2, C.hullDark);
      dot(0, -90, 7, C.bad);
      for (const r of [16, 27]) {
        arc(0, -90, r, -0.65, 0.65, 4, C.fuelLight);
        arc(0, -90, r, Math.PI - 0.65, Math.PI + 0.65, 4, C.fuelLight);
      }
      break;

    // ---- Ring Station
    case 'docking-arm':
      // A crane arm ending in an open clamp.
      block(-50, -14, 44, 14, C.hullDark);
      block(-34, -82, 12, 70, C.hull);
      block(-34, -82, 58, 12, C.hull);
      line(-28, -40, 4, -74, 6, C.hullDark);
      dot(-28, -76, 10, C.accent);
      arc(36, -76, 18, 0.7, Math.PI * 2 - 0.7, 9, C.fuel);
      break;
    case 'solar-wings':
      // Two wide panels on a mast.
      block(-5, -88, 10, 88, C.hullDark);
      block(-22, -8, 44, 8, C.hullDark);
      for (const left of [-56, 14]) {
        block(left, -78, 42, 48, CELL);
        for (const dx of [14, 28]) line(left + dx, -78, left + dx, -30, 2, C.hull);
        line(left, -54, left + 42, -54, 2, C.hull);
      }
      block(-14, -57, 28, 6, C.hull);
      dot(0, -90, 8, C.fuelLight);
      break;
    case 'robot-workshop':
      // A robot at work, one arm raised with its spanner.
      block(-22, -18, 14, 18, C.hullDark);
      block(8, -18, 14, 18, C.hullDark);
      block(-28, -56, 56, 40, C.hull);
      dot(0, -36, 9, C.fuel);
      block(-18, -84, 36, 24, C.hullDark);
      dot(-8, -73, 5, C.slot);
      dot(8, -73, 5, C.slot);
      line(0, -84, 0, -98, 4, C.hull);
      dot(0, -99, 5, C.bad);
      block(-48, -52, 20, 9, C.accent);
      block(-48, -52, 9, 30, C.accent);
      block(28, -52, 22, 9, C.accent);
      block(41, -74, 9, 30, C.accent);
      arc(46, -82, 9, -0.9, Math.PI + 0.9, 6, C.hull);
      break;
    case 'star-window':
      // A round window on a low foot.
      block(-30, -10, 60, 10, C.hullDark);
      dot(0, -52, 46, C.hull);
      dot(0, -52, 36, C.skyDeep);
      drawStar(g, x - 14, gy - 64, 11, true);
      drawStar(g, x + 16, gy - 48, 8, true);
      drawStar(g, x - 8, gy - 34, 6, true);
      arc(0, -52, 41, Math.PI * 1.1, Math.PI * 1.4, 4, GLASS);
      break;
    case 'garden-pod':
      // A pod on legs with a sprout growing out of its top.
      line(-30, -20, -42, 0, 6, C.hullDark);
      line(30, -20, 42, 0, 6, C.hullDark);
      g.fillStyle(C.hull, 1).fillRoundedRect(x - 52, gy - 62, 104, 48, 24);
      g.fillStyle(C.slot, 1).fillRoundedRect(x - 36, gy - 53, 72, 30, 14);
      for (const dx of [-20, -2, 18]) dot(dx, -32, 8, C.fresh);
      dot(8, -40, 6, C.freshLight);
      line(0, -62, 0, -82, 5, C.fresh);
      g.fillStyle(C.fresh, 1).fillEllipse(x - 12, gy - 84, 24, 13);
      g.fillStyle(C.freshLight, 1).fillEllipse(x + 12, gy - 90, 24, 13);
      break;
  }
}
