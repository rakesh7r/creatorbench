declare module "gifenc" {
  export function GIFEncoder(): {
    writeFrame(
      pixels: Uint8Array,
      width: number,
      height: number,
      options: { palette: number[][]; colorDepth: number; delay: number; repeat: number }
    ): void;
    finish(): void;
    bytesView(): Uint8Array<ArrayBuffer>;
  };

  export function quantize(pixels: Uint8ClampedArray, maxColors: number): number[][];
  export function applyPalette(pixels: Uint8ClampedArray, palette: number[][]): Uint8Array;
}
