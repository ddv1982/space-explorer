/**
 * Separates a small hull from any sky: a pale line of light just inside the silhouette and a thin
 * dark falloff just outside it. One of the two always contrasts, on lava as well as in shadow.
 */
export function edgeLight(
  context: CanvasRenderingContext2D,
  x: number,
  width: number,
  height: number,
  density: number,
  strength: number
) {
  const image = context.getImageData(x, 0, width, height);
  const { data } = image;
  const source = data.slice();
  const solid = (u: number, v: number) =>
    u >= 0 && v >= 0 && u < width && v < height && source[(v * width + u) * 4 + 3] > 127;
  const lip = density * 0.75,
    halo = density * 1.6,
    reach = Math.ceil(halo);
  // Running totals of solid pixels, so the search only runs where an edge is within reach.
  const totals = new Uint32Array((width + 1) * (height + 1));
  for (let v = 0; v < height; v++)
    for (let u = 0; u < width; u++) {
      const at = (v + 1) * (width + 1) + u + 1;
      totals[at] = totals[at - 1] + totals[at - width - 1] - totals[at - width - 2] + (solid(u, v) ? 1 : 0);
    }
  const uniform = (u: number, v: number, inside: boolean) => {
    const left = Math.max(0, u - reach),
      top = Math.max(0, v - reach),
      right = Math.min(width, u + reach + 1),
      bottom = Math.min(height, v + reach + 1);
    const count =
      totals[bottom * (width + 1) + right] -
      totals[top * (width + 1) + right] -
      totals[bottom * (width + 1) + left] +
      totals[top * (width + 1) + left];
    return count === (inside ? (2 * reach + 1) ** 2 : 0);
  };
  for (let v = 0; v < height; v++)
    for (let u = 0; u < width; u++) {
      const inside = solid(u, v);
      if (uniform(u, v, inside)) continue;
      let near = Infinity,
        du = 0,
        dv = 0;
      for (let b = -reach; b <= reach; b++)
        for (let a = -reach; a <= reach; a++) {
          const distance = Math.hypot(a, b);
          if (distance < near && solid(u + a, v + b) !== inside) {
            near = distance;
            du = a;
            dv = b;
          }
        }
      const i = (v * width + u) * 4;
      if (inside) {
        if (near > lip + 1) continue;
        // The key light sits at the upper left, so that edge burns brighter.
        const facing = 0.72 + 0.28 * ((-du - dv) / (near * Math.SQRT2));
        const amount = strength * facing * Math.min(1, lip + 1 - near) * 0.82;
        // Keep the hull's own hue in the line.
        const peak = Math.max(source[i], source[i + 1], source[i + 2], 60);
        for (let c = 0; c < 3; c++) {
          const lit = 150 + (105 * source[i + c]) / peak;
          data[i + c] = Math.max(source[i + c], source[i + c] + (lit - source[i + c]) * amount);
        }
      } else if (near < halo) {
        const shade = 0.8 * strength * (1 - near / halo) ** 1.2;
        const own = source[i + 3] / 255;
        const alpha = own + shade * (1 - own);
        for (let c = 0; c < 3; c++) data[i + c] = alpha ? (source[i + c] * own) / alpha : 0;
        data[i + 3] = alpha * 255;
      }
    }
  context.putImageData(image, x, 0);
}
