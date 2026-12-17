const codes: Record<string, string> = {
  ArrowLeft: 'Left',
  KeyA: 'Left',
  ArrowRight: 'Right',
  KeyD: 'Right',
  KeyS: 'Brake',
  ArrowDown: 'Brake',
  KeyW: 'Lift',
  ArrowUp: 'Lift',
  Space: 'Boost',
};
export function steering() {
  // A keyboard alias, a focused button and every captured pointer own
  // separate holds. Only the last release turns the light off.
  const held = new Map<string, string>();
  const buttons = new Map<string, HTMLButtonElement>();
  function press(token: string, code: string) {
    if (held.has(token) || !buttons.has(code)) return;
    held.set(token, code);
    buttons.get(code)?.toggleAttribute('data-held', true);
  }
  function release(token: string) {
    const code = held.get(token);
    if (!code) return;
    held.delete(token);
    for (const other of held.values()) if (other === code) return;
    buttons.get(code)?.removeAttribute('data-held');
  }
  const input = { drive: 0, brake: false, boost: false, lift: 0 };
  return {
    get active() {
      return held.size > 0;
    },
    bind(button: HTMLButtonElement, code: string) {
      buttons.set(code, button);
      button.onpointerdown = (e) => {
        e.preventDefault();
        button.setPointerCapture(e.pointerId);
        press('pointer' + e.pointerId, code);
      };
      button.onlostpointercapture = (e) => release('pointer' + e.pointerId);
      button.onkeydown = (e) => {
        if (e.code === 'Space' || e.code === 'Enter') press('focus' + e.code, code);
      };
      button.onblur = () => {
        release('focusSpace');
        release('focusEnter');
      };
    },
    code: (key: string) => codes[key],
    press,
    release(key: string) {
      release(key);
      release('focus' + key);
    },
    clear() {
      for (const button of buttons.values()) button.removeAttribute('data-held');
      held.clear();
    },
    read() {
      let left = false,
        right = false;
      input.brake = input.boost = false;
      input.lift = 0;
      for (const code of held.values()) {
        switch (code) {
          case 'Left':
            left = true;
            break;
          case 'Right':
            right = true;
            break;
          case 'Brake':
            input.brake = true;
            break;
          case 'Boost':
            input.boost = true;
            break;
          case 'Lift':
            input.lift = 1;
            break;
        }
      }
      input.drive = Number(right) - Number(left);
      if (input.brake) input.lift = -1;
      return input;
    },
  };
}
