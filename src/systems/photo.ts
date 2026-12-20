import type Phaser from 'phaser';

export const photoResolution = 'photo-resolution';

export function photoDensity({ width, height }: { width: number; height: number }, maxEdge: number) {
  return Math.max(1, Math.min(3, maxEdge / Math.max(width, height), Math.sqrt((3840 * 2160) / (width * height))));
}

// Only the rendered game canvas goes to the encoder. All controls and
// dialogue live in a separate DOM layer, including the viewfinder itself.
export function capturePhoto(game: Phaser.Game, active: () => boolean, done: BlobCallback) {
  const { events, canvas } = game;
  events.once('prestep', () => {
    if (!active()) return done(null);
    // Resizing after drawing clears the just-rendered frame before presentation.
    // Restore on the next step, independently of asynchronous PNG compression.
    events.once('prestep', () => events.emit(photoResolution, false));
    events.emit(photoResolution, true);
    events.once('postrender', () => {
      if (!active() || ('contextLost' in game.renderer && game.renderer.contextLost)) return done(null);
      try {
        canvas.toBlob(done, 'image/png');
      } catch {
        done(null);
      }
    });
  });
}
