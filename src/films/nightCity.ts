import * as THREE from 'three';

const SEED = 7;
/** The same city every time. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Distance the darkness covers, in film units. */
const REACH = 190;

/** When the light at a place goes out. Shared by windows, streets and lanterns, so they all agree. */
const OUTAGE = /* glsl */ `
uniform float gone; uniform vec2 heart;
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float powered(vec2 place, float whim){
  float at=length(place-heart)/${REACH.toFixed(1)}*.86+whim*.14, left=at-gone;
  // The last moment is a flicker.
  return smoothstep(-.004,.006,left)*(1.-.7*step(left,.03)*step(.5,fract(left*160.)));
}
vec3 haze(vec3 c, float far, vec3 air){ return mix(air,c,exp(-far*.0072)); }`;

/** A city from the air at night: towers, lit windows, avenues and a black river. Everything can lose power. */
export function createNightCity() {
  const next = random(SEED);
  const uniforms = {
    gone: { value: -1 },
    heart: { value: new THREE.Vector2(0, -170) },
    air: { value: new THREE.Color(0.03, 0.024, 0.066) },
    moon: { value: new THREE.Vector3(-0.74, 0.5, 0.2).normalize() },
    /** Light thrown over every roof by something bright in the sky. */
    flash: { value: 0 },
    clock: { value: 0 },
  };
  const river = (z: number) => Math.sin(z * 0.021) * 15 + Math.sin(z * 0.047 + 1) * 5;

  const place = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const spots: { matrix: THREE.Matrix4; size: THREE.Vector3; id: number }[] = [];
  const block = 5.2;
  for (let i = -26; i <= 26; i++)
    for (let j = -44; j <= 10; j++) {
      const [x, z] = [i * block, j * block];
      const bank = Math.abs(x - river(z));
      if (bank < 7) continue;
      // Towers crowd around a few centres and thin out towards the edge.
      const centre = Math.max(
        Math.exp(-(((x + 34) / 26) ** 2) - ((z + 96) / 34) ** 2),
        Math.exp(-(((x - 38) / 24) ** 2) - ((z + 58) / 30) ** 2),
        0.8 * Math.exp(-(((x - 12) / 30) ** 2) - ((z + 170) / 26) ** 2)
      );
      const lots = next() < 0.5 ? 1 : 2;
      for (let k = 0; k < lots * lots; k++) {
        if (next() < 0.1) continue;
        const wide = (block - 1.3) / lots;
        const tall = 1 + next() * 2 + centre * (3 + next() ** 2 * 19);
        const w = wide * (0.72 + next() * 0.24);
        const d = wide * (0.72 + next() * 0.24);
        const px = x + ((k % lots) - (lots - 1) / 2) * wide;
        const pz = z + (Math.floor(k / lots) - (lots - 1) / 2) * wide;
        spots.push({
          matrix: place.compose(at.set(px, tall / 2, pz), turn, size.set(w, tall, d)).clone(),
          size: size.clone(),
          id: next(),
        });
        // Lower ones carry a second storey block, off centre.
        if (tall <= 9 && next() < 0.7) {
          const rise = 0.35 + next() * (0.5 + tall * 0.35);
          const [sw, sd] = [w * (0.4 + next() * 0.35), d * (0.4 + next() * 0.35)];
          spots.push({
            matrix: place
              .compose(
                at.set(px + (next() - 0.5) * (w - sw) * 0.8, tall + rise / 2, pz + (next() - 0.5) * (d - sd) * 0.8),
                turn,
                size.set(sw, rise, sd)
              )
              .clone(),
            size: size.clone(),
            id: next(),
          });
        }
        // Tall ones step in towards the top and carry a mast.
        if (tall > 9) {
          const crown = tall * (0.2 + next() * 0.2);
          spots.push({
            matrix: place.compose(at.set(px, tall + crown / 2, pz), turn, size.set(w * 0.6, crown, d * 0.6)).clone(),
            size: size.clone(),
            id: next(),
          });
          spots.push({
            matrix: place.compose(at.set(px, tall + crown * 1.5, pz), turn, size.set(0.09, crown, 0.09)).clone(),
            size: size.clone(),
            id: 2,
          });
        }
      }
    }
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const extent = new Float32Array(spots.length * 4);
  spots.forEach((spot, i) => extent.set([spot.size.x, spot.size.y, spot.size.z, spot.id], i * 4));
  geometry.setAttribute('extent', new THREE.InstancedBufferAttribute(extent, 4));
  const towers = new THREE.InstancedMesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `attribute vec4 extent; varying vec3 at, n, world; varying vec4 box; varying vec2 root; varying float far;
        void main(){ at=(position+.5)*extent.xyz; n=normal; box=extent; vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
          world=(instanceMatrix*vec4(position,1.)).xyz; root=(instanceMatrix*vec4(0.,0.,0.,1.)).xz; vec4 e=viewMatrix*p; far=length(e.xyz); gl_Position=projectionMatrix*e; }`,
      fragmentShader: /* glsl */ `varying vec3 at, n, world; varying vec4 box; varying vec2 root; varying float far;
        uniform vec3 air, moon; uniform float flash; ${OUTAGE}
        float e0(vec2 f){ return step(.14,f.x)*step(f.x,.86)*step(.14,f.y)*step(f.y,.86); }
        void main(){
          float roof=step(.5,n.y), grit=.7+.6*h21(floor(at.xz*3.)+floor(at.y*2.)+box.w*50.);
          vec3 stone=mix(vec3(.030,.030,.060),vec3(.070,.055,.085),fract(box.w*13.));
          vec3 c=stone*(vec3(.25,.24,.5)*(.35+.65*n.y*.5)+vec3(.9,1.,2.1)*max(0.,dot(n,moon))*.55);
          c*=grit;
          c+=stone*vec3(1.6,1.5,2.4)*flash*(.35+max(0.,-n.z));
          if(box.w>1.5){ // Mast: one red lamp at its tip.
            c+=vec3(3.4,.35,.2)*smoothstep(.86,.95,at.y/box.y)*powered(root,.9);
          } else if(roof<.5){
            vec2 q=abs(n.x)>.5?at.zy:at.xy, room=mix(vec2(.2,.3),vec2(.15,.46),step(.62,fract(box.w*23.))), cell=floor(q/room), f=fract(q/room);
            float id=h21(cell+floor(box.w*911.)+n.xz*37.);
            // Dead glass still holds a little sky.
            c=mix(c,c*.35+vec3(.010,.013,.030)*(.4+at.y/box.y),e0(f)*(1.-smoothstep(26.,90.,far)));
            // Whole floors stay late at work. Most of the rest is a window here and there.
            float storey=h21(vec2(cell.y,box.w*77.));
            float lit=step(mix(.70,.22,step(.86,storey)),id);
            float blur=smoothstep(26.,120.,far);
            vec2 e=smoothstep(vec2(.12),vec2(.2),f)*(1.-smoothstep(vec2(.8),vec2(.9),f));
            float pane=mix(e.x*e.y,.42,blur);
            float on=powered(root+q.xx*.2,fract(id*17.3));
            // A pier between bays and a ledge at every fifth floor.
            float bay=step(.86,fract(q.x/room.x/4.)), ledge=step(.9,fract(q.y/room.y/5.));
            c*=1.+(bay*.7+ledge*1.1)*(1.-blur); pane*=1.-bay*(1.-blur);
            // Ceiling lights: brighter at the top of the pane, and now and then a drawn blind.
            pane*=mix(1.,(.55+.7*f.y)*mix(1.,step(.5,f.y),step(.8,fract(id*53.))),1.-blur);
            vec3 tone=mix(vec3(2.3,1.1,.34),vec3(1.5,1.35,1.1),step(.78,fract(id*7.)));
            tone=mix(tone,vec3(.5,1.0,1.9),step(.95,fract(id*31.)));
            c+=tone*lit*pane*on*(.45+.9*fract(id*5.))*1.25;
            // Shop light at the foot of the wall.
            c+=vec3(1.5,.62,.2)*exp(-at.y*1.5)*.55*powered(root,.5);
          }
          if(roof>.5&&box.w<1.5){
            // A parapet, and the plant that every roof carries.
            vec2 rim=min(at.xz,box.xz-at.xz); float near=1.-smoothstep(30.,110.,far);
            c*=mix(1.,smoothstep(.10,.13,min(rim.x,rim.y))*.55+.45+1.1*step(min(rim.x,rim.y),.10),near);
            vec2 unit=at.xz/.62, u=fract(unit); float has=step(.72,h21(floor(unit)+floor(box.w*300.)));
            float body=step(.2,u.x)*step(u.x,.8)*step(.25,u.y)*step(u.y,.75);
            c*=1.+near*has*(body*1.5-.6*step(.8,u.x)*step(.25,u.y));
          }
          gl_FragColor=vec4(haze(c,far,air*(1.+2.5*flash)),1.);
        }`,
    }),
    spots.length
  );
  spots.forEach((spot, i) => towers.setMatrixAt(i, spot.matrix));
  towers.frustumCulled = false;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec3 at, eye; void main(){ at=position; vec4 e=modelViewMatrix*vec4(position,1.); eye=e.xyz; gl_Position=projectionMatrix*e; }`,
      fragmentShader: /* glsl */ `varying vec3 at, eye; uniform vec3 air; uniform float flash, clock; ${OUTAGE}
        void main(){
          vec2 p=at.xz; float far=length(eye); float bank=abs(p.x-(sin(p.y*.021)*15.+sin(p.y*.047+1.)*5.));
          vec2 lane=abs(fract(p/${block.toFixed(1)})-.5)*${block.toFixed(1)};
          float road=max((1.-smoothstep(.5,.62,lane.x)),(1.-smoothstep(.5,.62,lane.y)));
          float on=powered(p,.5);
          vec3 c=vec3(.010,.010,.022)*(.7+.6*h21(floor(p*4.)));
          // Pools of light under the street lamps, then two streams of traffic: white coming, red going.
          bool along=lane.x<lane.y; float run=along?p.y:p.x, across=along?p.x:p.y;
          float side=fract(across/${block.toFixed(1)}+.5)-.5, lampAt=fract(run/1.3)-.5, wide=abs(side)*${block.toFixed(1)}, kerb=wide-.46;
          float soft=(1.-smoothstep(30.,110.,far));
          c+=road*on*vec3(1.7,.78,.26)*(.10+.34*mix(.35,exp(-lampAt*lampAt*22.)*exp(-kerb*kerb*26.)*1.6,soft));
          float way=sign(side), flow=run*1.15+way*clock*1.9, car=h21(vec2(floor(flow),floor(across/${block.toFixed(1)})*2.+way));
          vec2 dot2=vec2((fract(flow)-.5)*.9,wide-.2);
          float head=step(.45,car)*mix(.12,exp(-dot(dot2,dot2)*150.),soft);
          c+=road*on*head*(way>0.?vec3(7.,5.6,3.6):vec3(5.5,.5,.22))*1.1;
          if(bank<6.){
            // Lamps on both quays pull long wavering streaks across the black water.
            float w=(1.-smoothstep(5.5,6.,bank)), ripple=h21(floor(vec2(p.x*9.,p.y*2.4)))-.5;
            float from=fract(p.y*.55+ripple*.10*(6.-bank)*.3)-.25, streak=exp(-from*from*60.)*exp(-(6.-bank)*1.05);
            vec3 water=vec3(.006,.009,.024)+vec3(1.5,.68,.22)*streak*on*.55+vec3(.02,.016,.04)*smoothstep(.2,.5,ripple);
            c=mix(c,water+vec3(.5,.55,1.)*flash*.12*(ripple+.5),w);
          }
          vec2 post=vec2(abs(bank-6.3),(fract(p.y*.55)-.25)/.55);
          c+=vec3(5.,2.7,1.)*exp(-dot(post,post)*60.)*on+vec3(1.1,.5,.17)*exp(-dot(post,post)*3.2)*on*.5;
          gl_FragColor=vec4(haze(c,far,air*(1.+2.5*flash)),1.);
        }`,
    })
  );
  const root = new THREE.Group().add(ground, towers);
  return { root, uniforms };
}
