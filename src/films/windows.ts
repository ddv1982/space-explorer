import * as THREE from 'three';
import { plated } from '../shipyard/plating';
import { createSeededRandom } from '../utils/seededRandom';

const WINDOW = { across: 2.5, radius: 0.86, count: 7 };
const CRAYONS = ['#ff5a3c', '#ffb01f', '#3fa7ff', '#35c46a', '#c45cff', '#ff6fb0', '#ffffff'] as const;
const SHEET = 512;

/** What a six-year-old remembers of a ship. Each drawing gets something else right. */
function drawings() {
  const paper = document.createElement('canvas');
  paper.width = SHEET * 4;
  paper.height = SHEET * 2;
  const pen = paper.getContext('2d')!;
  pen.lineCap = pen.lineJoin = 'round';
  const random = createSeededRandom('children');
  const wobble = (k: number) => (random() - 0.5) * k;
  function line(points: readonly (readonly [number, number])[], colour: string, width = 20) {
    // Wax skips over the paper, so every line is a few thin ones.
    for (let pass = 0; pass < 4; pass++) {
      pen.strokeStyle = colour;
      pen.globalAlpha = 0.55;
      pen.lineWidth = width * (0.3 + random() * 0.5);
      pen.beginPath();
      points.forEach(([x, y], i) => pen[i ? 'lineTo' : 'moveTo'](x + wobble(9), y + wobble(9)));
      pen.stroke();
    }
    pen.globalAlpha = 1;
  }
  /** Scribbled in, the way it is done when you are in a hurry to finish. */
  function scribble(x: number, y: number, w: number, h: number, colour: string) {
    const rows = Math.ceil(h / 11);
    line(
      Array.from({ length: rows * 2 }, (_, i) => [x + (i % 2 ? w : 0) + wobble(14), y + (i / 2) * 11] as const),
      colour,
      9
    );
  }
  for (let i = 0; i < 8; i++) {
    pen.save();
    pen.translate((i % 4) * SHEET, Math.floor(i / 4) * SHEET);
    pen.beginPath();
    pen.rect(0, 0, SHEET, SHEET);
    pen.clip();
    pen.translate(256, 262);
    const main = CRAYONS[i % 6]!,
      other = CRAYONS[(i + 2) % 6]!;
    pen.save();
    pen.rotate([-0.12, 0.3, 0, -0.42, 0.16, -0.2, 0.5, 0][i]!);
    pen.scale(1.16, 1.16);
    // Hull, wings, and flames as long as the ship.
    scribble(-30, -70, 60, 120, other);
    line(
      [
        [0, -150],
        [42, -70],
        [40, 60],
        [-40, 60],
        [-42, -70],
        [0, -150],
      ],
      main
    );
    line(
      [
        [42, -30],
        [150, 50],
        [140, 78],
        [40, 44],
      ],
      main
    );
    line(
      [
        [-42, -30],
        [-150, 50],
        [-140, 78],
        [-40, 44],
      ],
      main
    );
    line(
      [
        [-18, -60],
        [0, -88],
        [18, -60],
        [0, -42],
        [-18, -60],
      ],
      CRAYONS[2]
    );
    for (const x of [-24, 0, 24])
      line(
        [
          [x, 66],
          [x + wobble(20), 118 + random() * 46],
        ],
        x ? CRAYONS[1] : CRAYONS[0],
        15
      );
    if (i % 3 === 0) {
      // The pilot, waving.
      line(
        Array.from({ length: 11 }, (_, k) => [Math.cos(k * 0.63) * 15, -66 + Math.sin(k * 0.63) * 15] as const),
        CRAYONS[6],
        7
      );
      line(
        [
          [14, -56],
          [62, -112],
        ],
        CRAYONS[6],
        7
      );
    }
    pen.restore();
    // Two suns, because there are two.
    for (const [x, y, r] of i % 2
      ? [
          [-158, -150, 30],
          [150, -168, 20],
        ]
      : [[158, -140, 32]]) {
      line(
        Array.from({ length: 13 }, (_, k) => [x! + Math.cos(k * 0.53) * r!, y! + Math.sin(k * 0.53) * r!] as const),
        CRAYONS[1],
        10
      );
      for (let k = 0; k < 8; k++)
        line(
          [
            [x! + Math.cos(k * 0.79) * r! * 1.35, y! + Math.sin(k * 0.79) * r! * 1.35],
            [x! + Math.cos(k * 0.79) * r! * 1.8, y! + Math.sin(k * 0.79) * r! * 1.8],
          ],
          CRAYONS[1],
          7
        );
    }
    // Us.
    if (i % 4 !== 2)
      for (let k = 0; k < 2 + (i % 3); k++) {
        const x = -150 + k * 44,
          y = 168;
        line(
          Array.from({ length: 9 }, (_, n) => [x + Math.cos(n * 0.79) * 11, y - 28 + Math.sin(n * 0.79) * 11] as const),
          CRAYONS[(i + k) % 6]!,
          6
        );
        line(
          [
            [x, y - 16],
            [x, y + 14],
            [x - 11, y + 36],
          ],
          CRAYONS[(i + k) % 6]!,
          6
        );
        line(
          [
            [x, y + 14],
            [x + 11, y + 36],
          ],
          CRAYONS[(i + k) % 6]!,
          6
        );
        line(
          [
            [x - 17, y - 12],
            [x, y - 2],
            [x + 17, y - 14],
          ],
          CRAYONS[(i + k) % 6]!,
          6
        );
      }
    pen.restore();
  }
  const texture = new THREE.CanvasTexture(paper);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A flank full of round windows. In every one hangs a drawing of the ship that is coming. */
export function createWindows(renderer: THREE.WebGLRenderer, children: THREE.Texture) {
  const root = new THREE.Group();
  const { across, radius, count } = WINDOW;
  const wall = plated(new THREE.MeshStandardMaterial({ color: '#8d93a8', metalness: 0.45, roughness: 0.42 }), {
    bay: 1.5,
    wear: 0.4,
    depth: 0.6,
    calm: 0.35,
  });
  const long = across * (count + 3);
  const plate = new THREE.Shape([
    new THREE.Vector2(-long / 2, -4),
    new THREE.Vector2(long / 2, -4),
    new THREE.Vector2(long / 2, 4),
    new THREE.Vector2(-long / 2, 4),
  ]);
  const seats = Array.from({ length: count * 2 }, (_, i) => {
    const row = i % 2;
    return new THREE.Vector2((Math.floor(i / 2) - (count - 1) / 2 + row * 0.5) * across, row ? -1.25 : 1.15);
  });
  for (const { x, y } of seats) {
    const hole = new THREE.Path();
    hole.absarc(x, y, radius, 0, Math.PI * 2);
    plate.holes.push(hole);
  }
  const skin = new THREE.Mesh(
    new THREE.ExtrudeGeometry(plate, { depth: 0.34, bevelEnabled: false, curveSegments: 48 }),
    wall
  );
  const rim = new THREE.MeshStandardMaterial({ color: '#c98f4a', metalness: 0.8, roughness: 0.3 });
  const uniforms = { paper: { value: drawings() }, clock: { value: 0 }, hum: { value: 0 }, sill: { value: -1 } };
  root.add(skin);
  const glass = new THREE.CircleGeometry(radius, 48);
  const collar = new THREE.TorusGeometry(radius, 0.09, 12, 64);
  const bolt = new THREE.SphereGeometry(0.035, 10, 8);
  seats.forEach(({ x, y }, i) => {
    const pane = new THREE.Mesh(
      glass,
      new THREE.ShaderMaterial({
        uniforms: {
          ...uniforms,
          children: { value: children },
          order: { value: i },
          sheet: { value: new THREE.Vector2((i * 3) % 4, ((i * 5) >> 1) % 2) },
        },
        vertexShader:
          'varying vec2 q; varying vec3 v; void main(){ q=position.xy/.86; vec4 e=modelViewMatrix*vec4(position,1.); v=e.xyz; gl_Position=projectionMatrix*e; }',
        fragmentShader: /* glsl */ `varying vec2 q; varying vec3 v; uniform sampler2D paper; uniform vec2 sheet; uniform float order, clock, hum, sill;
          uniform sampler2D children;
          void main(){
            // A warm room, deeper than the paper.
            float lamp=exp(-length(q-vec2(sin(order*9.)*.4,.55))*1.3); vec3 c=mix(vec3(.4,.12,.035),vec3(1.75,.95,.4),lamp);
            c*=1.-.35*step(.9,fract(q.y*2.3+order*.3));
            float turn=sin(order*17.)*.1; mat2 r=mat2(cos(turn),-sin(turn),sin(turn),cos(turn)); vec2 s=r*q*.8+vec2(0.,-.1);
            vec2 a=abs(s); float on=step(max(a.x,a.y),.6);
            vec4 ink=texture2D(paper,(vec2(s.x,s.y)/1.2+.5+sheet)*vec2(.25,.5));
            // Paper glows with the lamp behind it, and wax does not.
            vec3 sheetLight=vec3(1.5,1.12,.72)*(.42+.62*lamp);
            c=mix(c,mix(sheetLight,ink.rgb/max(ink.a,.01)*vec3(1.05,.86,.7),ink.a*.92),on*.96);
            // Whoever drew it is standing underneath, looking out.
            if(order==sill||mod(order,4.)==2.){
              float scale=order==sill?1.55:1.13;
              vec2 pos=(q+vec2(.025*sin(clock*.9+order),1.1))/vec2(scale,scale/1.5)+vec2(.5,0.);
              if(order!=sill) pos.x=1.-pos.x;
              float phase=clock*2.1+order;
              // Swing from the elbow without pulling the neighbouring curls along.
              float arm=(1.-smoothstep(.135,.202,pos.x))*smoothstep(.45,.76,pos.y);
              pos.x+=arm*(pos.y-.47)*(.15*sin(phase*1.8)+.055*cos(order));
              float little=smoothstep(.49,.59,pos.x);
              pos.y+=little*(.035*sin(phase)+.055*cos(order));
              pos.x+=little*smoothstep(.24,.65,pos.y)*.035*cos(phase*.5);
              vec4 kids=texture2D(children,pos);
              c=mix(c,kids.rgb*(.82+.24*lamp),kids.a);
            }
            if(order==sill){ float wave=.62+.045*sin(q.x*19.-clock*5.)*exp(-q.x*q.x*3.)*(.5+.5*sin(clock*2.1));
              c+=vec3(.4,1.1,1.)*exp(-abs(q.y-wave)*70.)*hum*(1.-abs(q.x)); }
            float edge=(1.-smoothstep(.8,1.,length(q))); vec3 g=normalize(v);
            c=c*(.5+.5*edge)+vec3(.35,.14,.2)*pow(max(0.,1.-abs(g.z)),2.);
            gl_FragColor=vec4(c,1.);
          }`,
      })
    );
    pane.position.set(x, y, 0.1);
    const ring = new THREE.Mesh(collar, rim);
    ring.position.set(x, y, 0.36);
    root.add(pane, ring);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2;
      const stud = new THREE.Mesh(bolt, rim);
      stud.position.set(x + Math.cos(a) * (radius + 0.17), y + Math.sin(a) * (radius + 0.17), 0.35);
      root.add(stud);
    }
  });
  // Flatten the drawings to video memory now, not in the middle of a shot.
  renderer.initTexture(uniforms.paper.value);
  return { root, seats, uniforms, dispose: () => uniforms.paper.value.dispose() };
}
