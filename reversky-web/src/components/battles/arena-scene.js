import {
  AdditiveBlending,
  AgXToneMapping,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  RepeatWrapping,
  Scene,
  ShaderChunk,
  ShaderMaterial,
  Shape,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  WebGLRenderer
} from "three";
import { CANVAS_WIDTH, DECK_LAYERS, HEIGHT } from "./arena-projection";
function mountArenaScene(root, canvas, layout, signal, onReady) {
  const { FIELD, seats, faceY, facePitch } = layout;
  const contactSeats = Object.values(seats).map((seat) => ({ ...seat }));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const heatClock = { value: 0 };
  const pulse = { value: 0 };
  const stretch = 10.1;
  const halfWidth = 15.1;
  const deckTop = 0.194;
  const cos = Math.cos(0.47), sin = Math.sin(0.47);
  const frac = (v) => v - Math.floor(v);
  const mix = (a, b, amount) => a + (b - a) * amount;
  const hump = (x, center2, width) => Math.exp(-(((x - center2) / width) ** 2));
  function uvAt(x, z, side) {
    return [
      (x * cos - z * sin) / stretch + (side > 0 ? 0.549 : 0.579),
      (x * sin + z * cos) / stretch + (side > 0 ? 0.46 : 0.537)
    ];
  }
  function center(x) {
    return 0.11 * Math.sin(x * 1.69 + 1.76) + 0.13 * Math.sin(x * 2.71 - 0.52) + 0.059 * Math.sin(x * 7.3 + 0.8) + 0.032 * Math.sin(x * 12.1 + 0.21) + 0.011 * Math.sin(x * 32.8);
  }
  function span(x) {
    return 0.25 + 0.16 * hump(x, -6.68, 0.38) + 0.26 * hump(x, -1.02, 0.38) + 0.16 * hump(x, 2.9, 0.4) + 0.12 * hump(x, 7.67, 0.49) + 0.048 * Math.sin(x * 5.38 + 0.29) + 0.022 * Math.sin(x * 15.7);
  }
  function edge(x, side, inside) {
    return inside ? center(x) + side * (0.5 * span(x) + 0.028 * Math.sin(x * 9.41 - side * 0.9)) : side * (6.63 + 0.064 * Math.sin(x * 1.19 + side) + 0.027 * Math.sin(x * 5.21 + side));
  }
  function edgeNick(x, side) {
    return 0.018 * Math.sin(4.3 * x + side) + 0.015 * Math.sin(21.3 * x + side * 4);
  }
  function warmPatch(x) {
    return 0.32 + 0.26 * (0.5 + 0.5 * Math.sin(x * 2.16 + 0.6)) + 0.19 * (0.5 + 0.5 * Math.sin(x * 5.38 - 0.4)) + 0.22 * hump(x, -1.02, 0.55) + 0.14 * hump(x, 7.67, 0.64);
  }
  function textureHeight(image) {
    const sample = document.createElement("canvas");
    sample.width = image.width;
    sample.height = image.height;
    const context = sample.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const data = context.getImageData(0, 0, sample.width, sample.height).data;
    function value(u, v) {
      const x = frac(u) * (sample.width - 1), y = frac(1 - v) * (sample.height - 1);
      const i = Math.floor(x), j = Math.floor(y);
      const h = (px, py) => data[(py * sample.width + px) * 4] / 255;
      return mix(mix(h(i, j), h(i + 1, j), frac(x)), mix(h(i, j + 1), h(i + 1, j + 1), frac(x)), frac(y));
    }
    return (x, z, side) => {
      const [u, v] = uvAt(x, z, side);
      const angleCos = 0.8321, angleSin = 0.5546;
      const wave = Math.sin(u * 7.9 + v * 3.2) + 0.21 * Math.sin(u * 3.1 - v * 10.6);
      const amount = Math.max(0, Math.min(1, (wave + 0.45) / 1.05));
      const h = mix(value(u, v), value(angleCos * u - angleSin * v + 0.32, angleSin * u + angleCos * v + 0.43), amount * amount * (3 - 2 * amount));
      let padding = 0;
      for (const seat of contactSeats) {
        const localX = Math.max(0, Math.abs(x - seat.x) - seat.width / 205);
        const localZ = Math.max(0, Math.abs(z - seat.z) - seat.height / 205);
        if (localX > 0.42 || localZ > 0.42) continue;
        padding = Math.max(padding, Math.exp(-(localX * localX + localZ * localZ) * 55));
      }
      return (h - 0.5) * mix(0.109, 0.014, padding) - 9e-3;
    };
  }
  function materialMaps({ albedo, normal, packed }) {
    const stone = new MeshStandardMaterial({
      color: 10265511,
      map: albedo,
      normalMap: normal,
      normalScale: new Vector2(0.75, 0.75),
      roughnessMap: packed,
      roughness: 0.88,
      aoMap: packed,
      aoMapIntensity: 0.85,
      metalness: 0,
      vertexColors: true
    });
    const broken = stone.clone();
    broken.color.setHex(10393232);
    broken.roughness = 1;
    broken.normalScale.set(0.82, 0.82);
    const core = broken.clone();
    core.color.setHex(7497568);
    core.normalScale.set(0.95, 0.95);
    function configure(mat, key, heat) {
      mat.customProgramCacheKey = () => "reversky-stone-" + key;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.riftClock = heatClock;
        shader.uniforms.riftBump = pulse;
        shader.uniforms.riftColor = { value: new Color(13910053) };
        shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float fissureHeat; varying float vHeat; varying float vRiftX;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvHeat=fissureHeat; vRiftX=position.x;");
        shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
        uniform float riftClock; uniform float riftBump; uniform vec3 riftColor;
        varying float vHeat; varying float vRiftX;
        vec2 sampleB(vec2 uv) { return mat2(.8321,.5546,-.5546,.8321)*uv+vec2(.32,.43); }
        float rockBlend(vec2 uv) {
          return smoothstep(-.45,.60,sin(uv.x*7.9+uv.y*3.2)+.21*sin(uv.x*3.1-uv.y*10.6));
        }
        vec4 rockSample(sampler2D tex,vec2 uv) { return mix(texture2D(tex,uv),texture2D(tex,sampleB(uv)),rockBlend(uv)); }
        vec3 rockNormal(sampler2D tex,vec2 uv) {
          vec3 a=texture2D(tex,uv).xyz*2.0-1.0;
          vec3 b=texture2D(tex,sampleB(uv)).xyz*2.0-1.0;
          b.xy=mat2(.8321,-.5546,.5546,.8321)*b.xy;
          return normalize(mix(a,b,rockBlend(uv)));
        }
      `);
        shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", ShaderChunk.map_fragment.replace("texture2D( map, vMapUv )", "rockSample(map,vMapUv)")).replace("#include <aomap_fragment>", ShaderChunk.aomap_fragment.replace("texture2D( aoMap, vAoMapUv )", "rockSample(aoMap,vAoMapUv)")).replace("#include <roughnessmap_fragment>", ShaderChunk.roughnessmap_fragment.replace("texture2D( roughnessMap, vRoughnessMapUv )", "rockSample(roughnessMap,vRoughnessMapUv)").replace("roughnessFactor *= texelRoughness.g;", key === "surface" ? "roughnessFactor *= texelRoughness.g;" : "roughnessFactor = .82 + texelRoughness.g * .18;")).replace("#include <normal_fragment_maps>", ShaderChunk.normal_fragment_maps.replace("texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0", "rockNormal(normalMap,vNormalMapUv)").replace("texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0", "rockNormal(normalMap,vNormalMapUv)")).replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          float drift=.88+.12*sin(riftClock*.80+vRiftX*.63)+.055*sin(riftClock*1.31-vRiftX*1.21);
          float density=dot(rockSample(map,vMapUv).rgb,vec3(.2126,.7152,.0722));
          float chips=(.27+.73*smoothstep(.011,.079,density))*(.50+.50*rockSample(aoMap,vAoMapUv).r);
          totalEmissiveRadiance+=riftColor*vHeat*chips*(drift+riftBump*.40)*${heat.toFixed(3)};
        `);
      };
    }
    configure(stone, "surface", 0.076);
    configure(broken, "wall", 0.63);
    configure(core, "core", 0.62);
    return { stone, broken, core };
  }
  function meshFrom(vertices, uv, heat, tones, indices, material) {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(vertices), 3));
    geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
    geometry.setAttribute("fissureHeat", new BufferAttribute(new Float32Array(heat), 1));
    geometry.setAttribute("color", new BufferAttribute(new Float32Array(tones), 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new Mesh(geometry, material);
    mesh.receiveShadow = true;
    return mesh;
  }
  function createTable(scene2, maps, ground) {
    const across = 346, rows = 39;
    function landscape(side) {
      const vertices = [], uv = [], heat = [], tones = [], indices = [];
      for (let j = 0; j <= rows; j++) {
        const t = (j / rows) ** 1.28;
        for (let i = 0; i <= across; i++) {
          const x = mix(-halfWidth, halfWidth, i / across);
          const z = mix(edge(x, side, true), edge(x, side, false), t);
          const inside = Math.max(0, 1 - t * 32), outside = Math.max(0, 1 - (1 - t) * 26);
          const y = ground(x, z, side) + inside * edgeNick(x, side) - outside * 0.012;
          vertices.push(x, y, z);
          uv.push(...uvAt(x, z, side));
          heat.push(Math.exp(-Math.abs(z - edge(x, side, true)) * 11) * warmPatch(x) * (0.79 + 0.18 * Math.sin(x * 14)));
          tones.push(0.96, 0.97, 0.983);
          if (j === rows || i === across) continue;
          const a = i + j * (across + 1), b = a + 1, c = a + across + 1, d = c + 1;
          if (side > 0) indices.push(a, c, b, b, c, d);
          else indices.push(a, b, c, b, d, c);
        }
      }
      return meshFrom(vertices, uv, heat, tones, indices, maps.stone);
    }
    function brokenWall(side, inside) {
      const vertices = [], uv = [], heat = [], tones = [], indices = [];
      const depth = [0, 0.046, 0.101, 0.166, 0.239, 0.339, 0.473, 0.651, 0.79];
      for (let row = 0; row < depth.length; row++) {
        for (let i = 0; i <= across; i++) {
          const x = mix(-halfWidth, halfWidth, i / across);
          const lip = edge(x, side, inside);
          const d = depth[row];
          const chip = 0.017 * Math.sin(x * 12.3 + d * 6.4 + side) + 0.01 * Math.sin(x * 24.7 - d * 5.1);
          const fractures = 0.022 * Math.sin(x * 2.29 + d * 12) + chip;
          const shift = row ? Math.min(1, d * 8) * (d * (inside ? 0.22 : 0.17) + fractures) : 0;
          const z = lip + side * shift;
          const base = ground(x, lip, side) + (inside ? edgeNick(x, side) : -0.012);
          const y = base - d * (1 + 0.13 * Math.sin(x * 1.79 + side)) + (row ? d * 0.035 * Math.sin(x * 7.67 + d * 6.2) : 0);
          vertices.push(x, y, z);
          const wallSpan = inside ? 4.35 : stretch;
          uv.push(x / wallSpan + 0.52 + shift / wallSpan, 0.5 + y / wallSpan + side * 0.12);
          const gain = 0.88 - d * 0.63 + 0.1 * Math.sin(x * 15.9 + d * 9.3);
          tones.push(gain, gain * 0.97, gain * 0.95);
          const hotBand = 0.12 + 0.88 * hump(d, 0.252 + 0.053 * Math.sin(x * 4.7), 0.08);
          heat.push(inside ? hotBand * warmPatch(x) * (0.59 + 0.25 * Math.sin(x * 13.3 + row * 2.14)) : 0);
          if (row === depth.length - 1 || i === across) continue;
          const a = i + row * (across + 1), b = a + 1, c = a + across + 1, dd = c + 1;
          if (inside === side > 0) indices.push(a, b, c, b, dd, c);
          else indices.push(a, c, b, b, c, dd);
        }
      }
      return meshFrom(vertices, uv, heat, tones, indices, maps.broken);
    }
    const floor = (() => {
      const vertices = [], uv = [], heat = [], tones = [], indices = [];
      for (let j = 0; j <= 4; j++) {
        for (let i = 0; i <= across; i++) {
          const x = mix(-halfWidth, halfWidth, i / across);
          const z = center(x) + (j / 4 - 0.55) * span(x) * 0.93;
          const y = -0.285 - 0.059 * Math.sin(x * 2.52 + 0.7) - 0.031 * Math.sin(x * 8.29 + j * 0.55) - 0.014 * Math.sin(x * 24.7 + j * 1.2) + 0.021 * (j / 4 - 0.2);
          vertices.push(x, y, z);
          uv.push(...uvAt(x, z, -1));
          heat.push(warmPatch(x) * (0.28 + 0.7 * Math.abs(Math.sin(j * 3.13 + x * 7.8))) * (0.78 + 0.22 * Math.sin(x * 17)));
          tones.push(0.43, 0.32, 0.3);
          if (j === 4 || i === across) continue;
          const a = i + j * (across + 1), b = a + 1, c = a + across + 1, d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
      return meshFrom(vertices, uv, heat, tones, indices, maps.core);
    })();
    scene2.add(landscape(-1), landscape(1), brokenWall(-1, true), brokenWall(1, true), brokenWall(1, false), floor);
    const chips = new IcosahedronGeometry(1, 0);
    const chipMaterial = new MeshStandardMaterial({
      color: 6706252,
      map: maps.broken.map,
      roughness: 0.97,
      flatShading: true,
      emissive: 5841688,
      emissiveIntensity: 0.37
    });
    for (let i = 0; i < 53; i++) {
      const seed = frac(i * 0.719 + 0.13);
      const x = mix(-14.6, 14.6, (i + seed * 0.65) / 53);
      const cut = Math.floor(seed * 3);
      if (cut === 2) continue;
      const chip = new Mesh(chips, chipMaterial);
      chip.position.set(x, -0.21 - 0.048 * Math.sin(i * 3.18), center(x) - span(x) * (0.03 + 0.3 * seed));
      chip.rotation.set(i * 0.16, i * 0.38, i * 0.92);
      chip.scale.set(0.055 + 0.076 * seed, 0.027 + 0.042 * seed, 0.032 + 0.036 * seed);
      scene2.add(chip);
    }
    const bronze = new MeshStandardMaterial({ color: 7430212, metalness: 0.47, roughness: 0.75 });
    for (const side of [-1, 1]) {
      for (const [left, right] of [[-13.8, -8.97], [-8.73, -4.7], [-4.54, 2.75], [2.91, 8.86], [9.07, 13.82]]) {
        const segments = 28, pos = [], indices = [];
        for (let i = 0; i <= segments; i++) {
          const x = mix(left, right, i / segments);
          for (const sweep of [-8e-3, 8e-3]) {
            const z = side * (side > 0 ? 5.63 : 5.79) + sweep + 9e-3 * Math.sin(x * 1.7);
            pos.push(x, ground(x, z, side) + 0.013, z);
          }
          if (i < segments) {
            const j = i * 2;
            indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
          }
        }
        const geometry = new BufferGeometry();
        geometry.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        scene2.add(new Mesh(geometry, bronze));
      }
    }
  }
  function roundedCard(width, length, radius, thickness, bevel = 16e-4) {
    const x = -width / 2, y = -length / 2, path = new Shape();
    path.moveTo(x + radius, y);
    path.lineTo(x + width - radius, y);
    path.quadraticCurveTo(x + width, y, x + width, y + radius);
    path.lineTo(x + width, y + length - radius);
    path.quadraticCurveTo(x + width, y + length, x + width - radius, y + length);
    path.lineTo(x + radius, y + length);
    path.quadraticCurveTo(x, y + length, x, y + length - radius);
    path.lineTo(x, y + radius);
    path.quadraticCurveTo(x, y, x + radius, y);
    return new ExtrudeGeometry(path, {
      depth: thickness,
      steps: 1,
      curveSegments: 6,
      bevelEnabled: bevel > 0,
      bevelSegments: 1,
      bevelSize: bevel,
      bevelThickness: bevel
    }).rotateX(-Math.PI / 2);
  }
  function arrange(scene2, back, ground) {
    const pieces = new Group();
    scene2.add(pieces);
    const faceBodies = [];
    const decks = [];
    const faceRim = new MeshStandardMaterial({
      color: 7955026,
      roughness: 0.69,
      metalness: 0.015,
      emissive: 1640966,
      emissiveIntensity: 0.19
    });
    const majorRim = faceRim.clone();
    majorRim.color.setHex(8941661);
    majorRim.roughness = 0.62;
    const faceBoard = new MeshStandardMaterial({ color: 2760990, roughness: 0.82 });
    const sleeve = new MeshStandardMaterial({ color: 2627356, roughness: 0.84 });
    const edge2 = [7823699, 6574405, 8218713, 5982271].map((c) => new MeshStandardMaterial({ color: c, roughness: 0.83 }));
    const coverMaterial = new MeshBasicMaterial({ map: back, alphaTest: 0.23, alphaToCoverage: true, toneMapped: false });
    for (const [id, seat] of Object.entries(seats)) {
      const width = seat.width / 100, height = seat.height / 100;
      if (seat.kind === "face") {
        const ink = {
          "my-creature": [0.958, 0.983],
          "rival-creature": [0.968, 0.99],
          "my-terrain": [0.991, 0.982]
        }[id] ?? [0.995, 0.995];
        const paperWidth = width * ink[0], paperHeight = height * ink[1];
        const body = roundedCard(paperWidth, paperHeight, id.includes("hidden") ? 0.059 : 0.05, seat.thickness, 22e-4);
        body.translate(0, -seat.thickness, 0);
        const shape = new Mesh(body, [faceBoard, id.includes("creature") ? majorRim : faceRim]);
        shape.castShadow = true;
        shape.receiveShadow = true;
        pieces.add(shape);
        const plane = new PlaneGeometry(paperWidth + 0.3, paperHeight + 0.3).rotateX(-Math.PI / 2);
        const alpha = { value: 0.42 };
        const fade = new ShaderMaterial({
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          uniforms: { dimensions: { value: new Vector2(paperWidth, paperHeight) }, alpha },
          vertexShader: `
          varying vec2 uv0;
          void main(){ uv0=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }
        `,
          fragmentShader: `
          uniform vec2 dimensions; uniform float alpha; varying vec2 uv0;
          void main() {
            vec2 p=(uv0-.5)*(dimensions+.30);
            vec2 q=abs(p)-dimensions*.5+vec2(.045);
            float d=length(max(q,0.0))+min(max(q.x,q.y),0.0)-.045;
            gl_FragColor=vec4(.019,.013,.012,(1.0-smoothstep(-.024,.066,d))*alpha);
          }
        `
        });
        const contact = new Mesh(plane, fade);
        contact.position.set(seat.x + 0.028, 35e-4, seat.z - 0.019);
        pieces.add(contact);
        faceBodies.push({ seat, shape, alpha, contact });
        continue;
      }
      const backHeight = width * back.image.height / back.image.width;
      const stack = new Group();
      stack.position.set(seat.x, 6e-3 + ground(seat.x, seat.z, Math.sign(seat.z)), seat.z);
      const paper = roundedCard(width - 25e-4, backHeight - 25e-4, 0.068, 49e-4);
      const layers = DECK_LAYERS;
      const cards = [];
      for (let index = 0; index < layers; index++) {
        const card = new Mesh(paper, [sleeve, edge2[index % edge2.length]]);
        card.position.set(7e-3 * Math.sin(index * 0.81), index * deckTop / (layers - 1), 6e-3 * Math.sin(index * 1.25));
        card.rotation.y = Math.sin(index * 0.79) * 0.0118;
        card.castShadow = index === 0 || index === layers - 1 || index % 6 === 0;
        card.receiveShadow = index > 0;
        stack.add(card);
        cards.push(card);
      }
      const last = stack.children[stack.children.length - 1];
      const coverPlane = new PlaneGeometry(width, backHeight).rotateX(-Math.PI / 2);
      const front = new Mesh(coverPlane, coverMaterial);
      front.position.copy(last.position);
      front.position.y += 0.01;
      front.rotation.y = last.rotation.y;
      stack.add(front);
      pieces.add(stack);
      decks.push({ seat, cards, front });
    }
    function update() {
      for (const { seat, shape, alpha, contact } of faceBodies) {
        contact.visible = shape.visible = seat.show && !seat.moving;
        contact.position.x = seat.x + 0.028;
        contact.position.z = seat.z - 0.019;
        shape.position.set(seat.x, faceY(seat), seat.z);
        shape.rotation.x = facePitch(seat);
        alpha.value = 0.42 - seat.level * 0.28;
      }
      for (const { seat, cards, front } of decks) {
        const visibleLayers = Math.max(1, cards.length - Math.max(0, Math.floor(seat.drawn)));
        for (let index = 0; index < cards.length; index++) {
          cards[index].visible = index < visibleLayers;
          cards[index].position.y = index * deckTop / (cards.length - 1);
        }
        const top = cards[visibleLayers - 1];
        top.position.y += seat.lift;
        front.visible = true;
        front.position.copy(top.position);
        front.position.y += 0.01;
        front.rotation.y = top.rotation.y;
      }
    }
    update();
    return {
      update
    };
  }
  function embers() {
    const locations = [-11.74, -9.43, -8.25, -6.52, -4.59, -3.25, -1.27, 0.73, 2.91, 4.63, 6.76, 8.33, 10.82, 12.24];
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(locations.flatMap((x) => [x, -0.054, center(x)])), 3));
    geometry.setAttribute("seed", new BufferAttribute(new Float32Array(locations.map((_, i) => frac(i * 0.719 + 0.17))), 1));
    const pixelScale = { value: 1 };
    const view = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { seconds: heatClock, pixelScale },
      vertexShader: `
      attribute float seed; uniform float seconds; uniform float pixelScale; varying float vLight;
      void main() {
        float age=fract(seed+seconds/(4.7+seed*3.3));
        float flame=smoothstep(.03,.13,age)*(1.0-smoothstep(.24,.57,age));
        vec3 p=position;
        p.y+=age*(.39+seed*.59);
        p.x+=sin(age*4.2+seed*14.0)*age*.31;
        p.z+=age*sin(seed*16.0)*.32;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
        gl_PointSize=pixelScale*clamp((3.7+seed*2.7)*(1.0-age*.58),2.5,7.3);
        vLight=flame*(.29+seed*.20);
      }`,
      fragmentShader: `
      varying float vLight;
      void main() {
        float r=length(gl_PointCoord-.5)*2.0;
        float a=exp(-6.3*r*r)*(1.0-smoothstep(.45,1.0,r))*vLight;
        gl_FragColor=vec4(.94,.27,.11,a);
      }`
    });
    return { points: new Points(geometry, view), pixelScale };
  }
  const scene = new Scene();
  const loaded = [];
  let renderer, observer, frame = 0, ended = false;
  const timeout = setTimeout(stop, 14e3);
  const lifecycle = new AbortController();
  const listener = { signal: lifecycle.signal };
  signal.addEventListener("abort", stop, { once: true });
  canvas.addEventListener("webglcontextlost", stop, { ...listener, once: true });
  function stop() {
    if (ended) return;
    ended = true;
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
    observer?.disconnect();
    lifecycle.abort();
    root.dataset.table3d = "fallback";
    const resources = new Set(loaded);
    scene.traverse((object) => {
      if (object.geometry) resources.add(object.geometry);
      if (object.material) for (const material of [object.material].flat()) resources.add(material);
      if (object.shadow?.map) resources.add(object.shadow.map);
    });
    resources.forEach((asset) => asset.dispose());
    renderer?.dispose();
    if (!signal.aborted) void onReady();
  }
  async function start() {
    if (signal.aborted || !canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "low-power" })) {
      stop();
      return;
    }
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
    renderer.setClearColor(0, 0);
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = AgXToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    const loader = new TextureLoader();
    const names = ["dark-rock-base.webp", "dark-rock-normal.webp", "dark-rock-orm.webp", "dark-rock-height.png", "reversky-back.webp"];
    const [albedo, normal, packed, displacement, back] = await Promise.all(names.map(async (name) => {
      const texture = await loader.loadAsync("/images/arena/" + name);
      if (ended) texture.dispose();
      else loaded.push(texture);
      return texture;
    }));
    if (ended) return;
    const anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    for (const tex of [albedo, normal, packed]) {
      tex.wrapS = RepeatWrapping;
      tex.wrapT = RepeatWrapping;
      tex.anisotropy = anisotropy;
    }
    albedo.colorSpace = back.colorSpace = SRGBColorSpace;
    normal.colorSpace = packed.colorSpace = NoColorSpace;
    back.anisotropy = anisotropy;
    const camera = new PerspectiveCamera(FIELD.fov, CANVAS_WIDTH / HEIGHT, 0.2, 70);
    camera.position.set(...FIELD.eye);
    camera.lookAt(...FIELD.target);
    camera.setViewOffset(CANVAS_WIDTH, HEIGHT, 0, HEIGHT * FIELD.shift, CANVAS_WIDTH, HEIGHT);
    camera.updateMatrixWorld(true);
    const ground = textureHeight(displacement.image);
    createTable(scene, materialMaps({ albedo, normal, packed }), ground);
    const arranged = arrange(scene, back, ground);
    scene.add(new HemisphereLight(12832735, 3353899, 1.5));
    const fill = new DirectionalLight(12636127, 0.46);
    fill.position.set(4.9, 4.8, -5.8);
    scene.add(fill);
    [[-0.98, -0.73], [0.12, 0.21], [0.96, 0.74]].map(([x, z]) => {
      const light = new DirectionalLight(16772831, 2.6 / 3);
      light.position.set(-5.4 + x, 8.6, 4.2 + z);
      light.castShadow = true;
      light.shadow.mapSize.set(1280, 1280);
      Object.assign(light.shadow.camera, { left: -9.6, right: 9.6, top: 5.3, bottom: -5.3, near: 0.5, far: 22 });
      light.shadow.radius = 3.2;
      light.shadow.normalBias = 0.018;
      light.shadow.bias = -27e-5;
      scene.add(light, light.target);
      return light;
    });
    const highlights = [-10.45, -7.1, -4.55, -1.15, 0.42, 2.38, 5.17, 8.52, 11.5].map((x, i) => {
      const light = new PointLight(i % 2 ? 15486505 : 16409904, 0.53, 1.64, 2);
      light.position.set(x, 0.12, center(x));
      scene.add(light);
      return light;
    });
    const sparks = embers();
    scene.add(sparks.points);
    let prev = 0;
    let lastDraw = 0;
    let movingCards = false;
    function render() {
      for (let i = 0; i < highlights.length; i++) {
        highlights[i].intensity = 0.43 + 0.084 * Math.sin(heatClock.value * 0.81 + i * 2.14) + 0.21 * pulse.value;
      }
      sparks.points.visible = !reduce.matches;
      renderer.render(scene, camera);
    }
    // Cap the overscanned framebuffer to about 4.9 megapixels even on Retina displays.
    const maxRatio = Math.min(1.5, renderer.capabilities.maxTextureSize / CANVAS_WIDTH);
    let renderRatio = 0;
    function size() {
      const cssWidth = canvas.getBoundingClientRect().width;
      if (!cssWidth) return;
      const ratio = Math.min(maxRatio, Math.max(0.45, cssWidth / CANVAS_WIDTH * window.devicePixelRatio));
      if (ratio === renderRatio) return;
      renderRatio = ratio;
      renderer.setDrawingBufferSize(CANVAS_WIDTH, HEIGHT, ratio);
      sparks.pixelScale.value = HEIGHT / 1080 * ratio;
      renderer.shadowMap.needsUpdate = true;
      if (!document.hidden) render();
    }
    function tick(now) {
      if (ended || reduce.matches || document.hidden) {
        frame = 0;
        return;
      }
      if (now - lastDraw >= 32) {
        const delta = prev ? Math.min((now - prev) / 1e3, 0.095) : 0;
        prev = lastDraw = now;
        heatClock.value += delta;
        pulse.value = Math.max(0, pulse.value - delta * 1.65);
        render();
      }
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      frame = prev = lastDraw = 0;
      if (document.hidden) return;
      movingCards = Object.values(seats).some(seat => seat.moving);
      render();
      if (!reduce.matches) frame = requestAnimationFrame(tick);
    }
    root.addEventListener("arena:pose", () => {
      arranged.update();
      renderer.shadowMap.needsUpdate = true;
      const moving = Object.values(seats).some(seat => seat.moving);
      const movementChanged = moving !== movingCards;
      movingCards = moving;
      if ((reduce.matches || movementChanged) && !document.hidden) render();
    }, listener);
    root.addEventListener("arena:impact", (event) => {
      if (!reduce.matches) pulse.value = typeof event.detail?.strength === "number" ? event.detail.strength : 1;
    }, listener);
    reduce.addEventListener("change", sync, listener);
    document.addEventListener("visibilitychange", sync, listener);
    observer = new ResizeObserver(size);
    observer.observe(root);
    window.addEventListener("resize", size, listener);
    size();
    clearTimeout(timeout);
    root.dataset.table3d = "ready";
    sync();
    void onReady();
  }
  void start().catch(stop);
}
export {
  mountArenaScene
};
