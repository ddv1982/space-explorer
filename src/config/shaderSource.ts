// The catalogues ship GLSL as JSON. Keep directives on their own lines and
// leave a newline before any code appended by Phaser.
export function shaderSource(text: string) {
  return (
    text
      .replace(/\/\/[^\n]*/g, '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .join('\n') + '\n'
  );
}
