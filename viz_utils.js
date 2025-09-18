const WHITE = { r: 255, g: 255, b: 255 };
const RED = { r: 229, g: 9, b: 20 };

function mix(colorA, colorB, t) {
  return {
    r: Math.round(colorA.r + (colorB.r - colorA.r) * t),
    g: Math.round(colorA.g + (colorB.g - colorA.g) * t),
    b: Math.round(colorA.b + (colorB.b - colorA.b) * t),
  };
}

function toHex({ r, g, b }) {
  return `#${[r, g, b]
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')}`;
}

export function getClusterColor(index, total) {
  if (!Number.isFinite(index) || !Number.isFinite(total) || total <= 1) {
    return toHex(RED);
  }
  const t = total <= 1 ? 1 : index / (total - 1);
  return toHex(mix(WHITE, RED, t));
}
