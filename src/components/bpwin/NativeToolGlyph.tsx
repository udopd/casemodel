type ToolbarResource = 'standard' | 'modeling';

/**
 * BPwin 4.1 keeps each 16 × 15 toolbar cell in a resource bitmap.
 * The static PNGs preserve that pixel grid and mask the button-face color.
 */
export function NativeToolGlyph({ toolbar, cell }: { toolbar: ToolbarResource; cell: number }) {
  return (
    <span
      aria-hidden="true"
      className="bpwin-native-tool-glyph"
      style={{
        backgroundImage: `url(${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/icons/bpwin-${toolbar}.png)`,
        backgroundPositionX: -16 * cell,
      }}
    />
  );
}
