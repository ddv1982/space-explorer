interface Size {
  width: number;
  height: number;
}

/** About half of a 21:9 panorama, retaining a full-width arena on phones and small windows. */
export function combatWidth({ width, height }: Size): number {
  return width <= 1024 ? width : Math.min(width, Math.max(1024, Math.round(height * 1.2)));
}

export function flightInset(size: Size): number {
  return (size.width - combatWidth(size)) / 2;
}

/** Screen x for a normalized flight bearing in scenes that keep a fixed camera. */
export function flightX(size: Size, bearing: number) {
  return size.width / 2 + (bearing - 0.5) * combatWidth(size);
}
