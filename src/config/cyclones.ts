// Normalized against the two 2:1 paintings, shared by the bake and sky pass.
export const cyclones = [
  { x: 0.455, y: 0.192, width: 0.326, height: 0.304 },
  { x: 0.503, y: 0.298, width: 0.406, height: 0.362 },
] as const;

export const coreRate = (storm: number) => 0.061 + 0.14 * storm;
export const bankRate = (storm: number) => 0.021 + 0.066 * storm;
