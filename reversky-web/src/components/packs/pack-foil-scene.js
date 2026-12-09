import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { spring, stepSpring } from "./spring";

const HEIGHT = 2.16;
const VIEW_HEIGHT = 2.4;
const COLUMNS = 64;
const PARTICLES = 18;
const IDLE_DELAY = 1200;
const IDLE_REPEAT = 4500;
const CARD_TURNS = [0, -Math.PI / 144, Math.PI / 144];
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

function randomSource(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function foilDepth(u, v) {
  const taper = Math.sin(Math.PI * v);
  return taper * (.043 * Math.sin(Math.PI * u) + .009 * Math.sin(u * 18 + v * 11));
}

function foilGeometry(width, rows, edge, strip) {
  const geometry = new THREE.PlaneGeometry(1, 1, COLUMNS, rows);
  const positions = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let index = 0; index < positions.count; index++) {
    const u = uv.getX(index);
    const v = uv.getY(index);
    const seam = edge[Math.round(u * COLUMNS)];
    const mapped = strip ? seam + v * (1 - seam) : v * seam;
    positions.setXYZ(index, (u - .5) * width, (mapped - .5) * HEIGHT, foilDepth(u, mapped));
    uv.setY(index, mapped);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function softenPrintedFoil(shader) {
  shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
    vec3 foilGlint = min(totalSpecular, vec3(0.075)) * 0.23;
    outgoingLight = mix(diffuseColor.rgb, min(outgoingLight, diffuseColor.rgb + vec3(0.06)), 0.15) + foilGlint;
    #include <opaque_fragment>
  `);
}

function addCurl(material, uniforms, printed = false) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const declarations = `
      uniform float uTear;
      uniform float uDirection;
      uniform float uFoilWidth;
      uniform float uCornerLift;
      float foilDistance(float x) {
        float u = x / uFoilWidth + 0.5;
        return max(0.0, uTear - (uDirection > 0.0 ? u : 1.0 - u)) * uFoilWidth;
      }
      float foilRadius(float v) { return mix(0.124, 0.071, uTear) * mix(1.0, 0.82, v); }
      float foilAngle(float x, float v) {
        return 6.6 * (1.0 - exp(-foilDistance(x) / (6.6 * foilRadius(v))));
      }
    `;
    shader.vertexShader = declarations + shader.vertexShader
      .replace("#include <beginnormal_vertex>", `
        #include <beginnormal_vertex>
        float flap = smoothstep(0.79, 1.0, uv.y);
        float angle = foilAngle(position.x, flap) * uDirection;
        float corner = smoothstep(0.65, 0.97, uv.x) * flap * uCornerLift;
        objectNormal = vec3(cos(angle) * objectNormal.x + sin(angle) * objectNormal.z,
          objectNormal.y, -sin(angle) * objectNormal.x + cos(angle) * objectNormal.z);
        objectNormal = normalize(objectNormal + vec3(-0.45, -0.5, 0.0) * corner);
      `)
      .replace("#include <begin_vertex>", `
        #include <begin_vertex>
        transformed += vec3(-0.05, 0.10, 0.27) * corner;
        float distanceFromTear = foilDistance(position.x);
        if (distanceFromTear > 0.0) {
          float radius = foilRadius(flap);
          float sweep = foilAngle(position.x, flap);
          float coilRadius = radius + 0.024 * sweep;
          float reach = sin(sweep) * coilRadius;
          float x = uTear - reach / uFoilWidth;
          transformed.x = ((uDirection > 0.0 ? x : 1.0 - x) - 0.5) * uFoilWidth;
          transformed.z += coilRadius * (1.0 - cos(sweep)) + 0.022 * sweep;
          transformed.y += min(0.20, distanceFromTear * mix(0.19, 0.37, flap));
        }
      `);
    if (printed) softenPrintedFoil(shader);
  };
  material.customProgramCacheKey = () => printed ? "reversky-printed-foil-curl" : "reversky-foil-curl";
}

export async function createPackFoilScene(host, artSource, backSource, callbacks, signal) {
  const resources = [];
  const own = (resource) => {
    resources.push(resource);
    return resource;
  };
  let renderer;
  let frame = 0;
  let idleTimer = 0;
  let observer;
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    window.clearTimeout(idleTimer);
    observer?.disconnect();
    signal.removeEventListener("abort", dispose);
    renderer?.domElement.removeEventListener("webglcontextlost", contextLost);
    for (const resource of resources.reverse()) resource.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
    renderer?.domElement.remove();
  }
  function contextLost(event) {
    event.preventDefault();
    dispose();
    callbacks.failure("WebGL lost its rendering context.");
  }

  try {
    const loader = new THREE.TextureLoader();
    const loaded = await Promise.allSettled([artSource, backSource].map((src) => loader.loadAsync(src)));
    for (const texture of loaded) {
      if (texture.status === "fulfilled") own(texture.value);
    }
    if (signal.aborted || loaded.some((item) => item.status === "rejected")) {
      throw new Error(signal.aborted ? "Opening was closed." : "The pack or card texture could not be loaded.");
    }
    const [art, cardBack] = loaded.map((item) => item.value);
    art.colorSpace = cardBack.colorSpace = THREE.SRGBColorSpace;
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "default" });
    renderer.domElement.setAttribute("aria-hidden", "true");
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block";
    renderer.setClearColor(0, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = .96;
    renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
      throw new Error(gl.getShaderInfoLog(vertex) || gl.getShaderInfoLog(fragment)
        || gl.getProgramInfoLog(program) || "The foil shader could not be compiled.");
    };
    renderer.domElement.addEventListener("webglcontextlost", contextLost);
    signal.addEventListener("abort", dispose, { once: true });

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, VIEW_HEIGHT / 2, -VIEW_HEIGHT / 2, .1, 15);
    camera.position.z = 5;
    const pmrem = own(new THREE.PMREMGenerator(renderer));
    const room = new RoomEnvironment();
    try {
      scene.environment = own(pmrem.fromScene(room, .045)).texture;
    } finally {
      room.dispose();
    }
    scene.add(new THREE.HemisphereLight(0xfff0dc, 0x464650, .84));
    const key = new THREE.DirectionalLight(0xffe6c6, .86);
    key.position.set(-2, 4, 4);
    scene.add(key);

    const width = HEIGHT * art.image.width / art.image.height;
    const noise = randomSource(39291 + art.image.width);
    const edge = Array.from({ length: COLUMNS + 1 }, (_, index) =>
      .807 + .009 * Math.sin(index * .52) + .015 * (noise() - .5));
    const grain = new Uint8Array(64 * 64 * 4);
    for (let i = 0; i < grain.length; i += 4) {
      grain[i] = grain[i + 1] = grain[i + 2] = 125 + 55 * noise();
      grain[i + 3] = 255;
    }
    const roughness = own(new THREE.DataTexture(grain, 64, 64));
    roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
    roughness.repeat.set(3, 5);
    roughness.magFilter = THREE.LinearFilter;
    roughness.needsUpdate = true;

    const pack = new THREE.Group();
    scene.add(pack);
    const foilSurface = {
      map: art, roughnessMap: roughness, roughness: .68,
      metalness: .13, clearcoat: .32, clearcoatRoughness: .40,
      envMapIntensity: .24, alphaTest: .14, transparent: true, depthWrite: false,
    };
    const printedFoil = { ...foilSurface, color: 0xd8d8d8, toneMapped: false };
    const bodyMaterial = own(new THREE.MeshPhysicalMaterial(printedFoil));
    const face = own(new THREE.MeshPhysicalMaterial(printedFoil));
    const silver = own(new THREE.MeshPhysicalMaterial({
      ...foilSurface, color: 0xb9c0ca, metalness: .76, roughness: .43, envMapIntensity: .41, side: THREE.BackSide,
    }));
    // Keep the pack alpha on the lining, while the foil underneath takes the light.
    silver.map = null;
    const alphaCanvas = document.createElement("canvas");
    alphaCanvas.width = art.image.width;
    alphaCanvas.height = art.image.height;
    const alphaContext = alphaCanvas.getContext("2d", { willReadFrequently: true });
    if (!alphaContext) throw new Error("The foil alpha mask could not be created.");
    alphaContext.drawImage(art.image, 0, 0);
    const mask = alphaContext.getImageData(0, 0, alphaCanvas.width, alphaCanvas.height);
    for (let i = 0; i < mask.data.length; i += 4) {
      const alpha = mask.data[i + 3];
      mask.data[i] = mask.data[i + 1] = mask.data[i + 2] = alpha;
      mask.data[i + 3] = 255;
    }
    alphaContext.putImageData(mask, 0, 0);
    silver.alphaMap = own(new THREE.CanvasTexture(alphaCanvas));
    const uniforms = {
      uTear: { value: 0 }, uDirection: { value: 1 }, uFoilWidth: { value: width }, uCornerLift: { value: 0 },
    };
    const stackShade = { value: 0 };
    bodyMaterial.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, { uStackShade: stackShade });
      shader.fragmentShader = `
        uniform float uTear;
        uniform float uDirection;
        uniform float uStackShade;
      ` + shader.fragmentShader.replace("#include <map_fragment>", `
        #include <map_fragment>
        float across = uDirection > 0.0 ? vMapUv.x : 1.0 - vMapUv.x;
        float peeled = smoothstep(0.0, 0.12, uTear - across) * (1.0 - smoothstep(0.65, 1.0, uTear));
        float belowSeam = exp(-pow(abs((vMapUv.y - 0.78) / 0.032), 2.0));
        float beneathCards = exp(-pow(abs((vMapUv.x - 0.5) / 0.28), 4.0));
        diffuseColor.rgb *= 1.0 - belowSeam * (peeled * 0.23 + beneathCards * uStackShade);
      `);
      softenPrintedFoil(shader);
    };
    addCurl(face, uniforms, true);
    addCurl(silver, uniforms);
    const bodyGeometry = own(foilGeometry(width, 96, edge, false));
    const rearMaterial = own(new THREE.MeshPhysicalMaterial({
      ...foilSurface, map: null, alphaMap: silver.alphaMap, color: 0x565052, metalness: .40, roughness: .59,
    }));
    const rear = new THREE.Mesh(bodyGeometry, rearMaterial);
    rear.renderOrder = 1;
    rear.position.z = -.1;
    rear.visible = false;
    const front = new THREE.Mesh(bodyGeometry, bodyMaterial);
    front.renderOrder = 20;
    pack.add(rear, front);
    const strip = new THREE.Group();
    const stripGeometry = own(foilGeometry(width, 18, edge, true));
    const stripOut = new THREE.Mesh(stripGeometry, face);
    const stripIn = new THREE.Mesh(stripGeometry, silver);
    stripOut.renderOrder = stripIn.renderOrder = 22;
    stripOut.frustumCulled = stripIn.frustumCulled = false;
    strip.add(stripOut, stripIn);
    pack.add(strip);

    const line = [];
    const lineFractions = [];
    function insideFoil(index) {
      const u = index / COLUMNS;
      const y = Math.floor((1 - edge[index]) * mask.height);
      return [-.014, 0, .014].every((offset) => {
        const x = Math.floor((u + offset) * mask.width);
        // The alpha map stores the original opacity in its RGB channels.
        return mask.data[(y * mask.width + x) * 4 + 1] > 232;
      });
    }
    for (let index = 2; index < COLUMNS - 2; index++) {
      if (!insideFoil(index) || !insideFoil(index + 1)) continue;
      lineFractions.push((index + .5) / COLUMNS);
      for (const endpoint of [index, index + 1]) {
        const u = endpoint / COLUMNS;
        const v = edge[endpoint];
        line.push((u - .5) * width, (v - .5) * HEIGHT, foilDepth(u, v) + .002);
      }
    }
    const fibers = own(new THREE.BufferGeometry());
    fibers.setAttribute("position", new THREE.Float32BufferAttribute(line, 3));
    const fiberMaterial = own(new THREE.LineBasicMaterial({ color: 0xd5cec5, transparent: true, opacity: .40, depthWrite: false }));
    const tornEdge = new THREE.LineSegments(fibers, fiberMaterial);
    tornEdge.renderOrder = 21;
    pack.add(tornEdge);

    const flash = new THREE.PointLight(0xffe0aa, 0, 3);
    flash.position.set(0, .66, .34);
    scene.add(flash);
    const glowCanvas = document.createElement("canvas");
    glowCanvas.width = glowCanvas.height = 64;
    const glowContext = glowCanvas.getContext("2d");
    const glow = glowContext.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, "#fff4d7");
    glow.addColorStop(.24, "rgba(255,222,162,.78)");
    glow.addColorStop(1, "rgba(255,177,89,0)");
    glowContext.fillStyle = glow;
    glowContext.fillRect(0, 0, 64, 64);
    const glowTexture = own(new THREE.CanvasTexture(glowCanvas));
    glowTexture.colorSpace = THREE.SRGBColorSpace;
    const flashMaterial = own(new THREE.SpriteMaterial({
      map: glowTexture, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }));
    const seamLight = new THREE.Sprite(flashMaterial);
    seamLight.position.set(0, .67, .21);
    seamLight.scale.set(width * .48, .16, 1);
    scene.add(seamLight);
    seamLight.renderOrder = 24;
    const sparkPositions = new Float32Array(PARTICLES * 3);
    const sparkDirections = Array.from({ length: PARTICLES }, () => [(noise() - .5) * 2.3, .48 + noise() * 1.3, noise() * .55]);
    const sparks = own(new THREE.BufferGeometry());
    sparks.setAttribute("position", new THREE.BufferAttribute(sparkPositions, 3));
    const sparkMaterial = own(new THREE.PointsMaterial({ color: 0xe7d2a4, size: .021, transparent: true, opacity: 0, depthWrite: false }));
    const particles = new THREE.Points(sparks, sparkMaterial);
    particles.frustumCulled = false;
    particles.renderOrder = 25;
    scene.add(particles);

    const cards = new THREE.Group();
    const cardGeometry = own(new THREE.BoxGeometry(1, 1.4, .017));
    const cardMaterial = own(new THREE.MeshBasicMaterial({
      map: cardBack, toneMapped: false, transparent: true, alphaTest: .12, depthWrite: false,
    }));
    cardMaterial.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
        #include <map_fragment>
        vec2 inset = min(vMapUv, 1.0 - vMapUv);
        float bevel = smoothstep(0.0, 0.08, min(inset.x, inset.y));
        float satin = max(0.0, vMapUv.y - vMapUv.x);
        diffuseColor.rgb *= mix(0.72, 1.0, bevel) * (0.95 + 0.16 * satin);
      `);
    };
    const cardEdge = own(new THREE.MeshBasicMaterial({ color: 0x58413b, transparent: true, depthWrite: false }));
    const shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = 64;
    shadowCanvas.height = 88;
    const shadowContext = shadowCanvas.getContext("2d");
    shadowContext.shadowBlur = 7;
    shadowContext.shadowColor = "rgba(0,0,0,.78)";
    shadowContext.fillStyle = "rgba(0,0,0,.55)";
    shadowContext.beginPath();
    shadowContext.roundRect(6, 6, 52, 76, 5);
    shadowContext.fill();
    const shadowTexture = own(new THREE.CanvasTexture(shadowCanvas));
    const cardShadowMaterial = own(new THREE.MeshBasicMaterial({
      map: shadowTexture, transparent: true, opacity: .60, depthWrite: false, toneMapped: false,
    }));
    const cardShadowGeometry = own(new THREE.PlaneGeometry(1.23, 1.71));
    const cardMaterials = [cardEdge, cardEdge, cardEdge, cardEdge, cardMaterial, cardEdge];
    const stack = CARD_TURNS.map((_, index) => {
      const card = new THREE.Mesh(cardGeometry, cardMaterials);
      card.renderOrder = 10 - index;
      const shadow = new THREE.Mesh(cardShadowGeometry, cardShadowMaterial);
      shadow.position.set(.035, -.05, -.018);
      shadow.renderOrder = card.renderOrder - .25;
      card.add(shadow);
      return card;
    });
    const cardDrift = CARD_TURNS.map(() => (noise() - .5) * .17);
    cards.add(...stack);
    cards.visible = false;
    scene.add(cards);

    const tear = spring(0, 240, 20);
    const cornerLift = spring(0, 138, 16);
    const tiltX = spring(0, 91, 17);
    const tiltY = spring(0, 91, 17);
    const scale = spring(.92, 110, 18);
    const flight = spring(0, 65, 16);
    const rise = spring(0, 118, 20);
    const settle = spring(0, 118, 19);
    scale.target = 1.045;
    let direction = 1;
    let committed = false;
    let cardCount = null;
    let passedCards = false;
    let flashAge = Infinity;
    let hintAge = Infinity;
    let hovering = 0;
    let touched = false;
    let hintSide = 0;
    let gripLift = 0;
    let pixel = 0;
    let cardWidth = 0;
    let last = 0;

    function schedule() {
      if (!frame && !disposed) frame = requestAnimationFrame(render);
    }

    function planHint(delay) {
      if (touched || disposed) return;
      idleTimer = window.setTimeout(() => {
        if (!hovering && !document.hidden) {
          cornerLift.target = 1;
          hintAge = 0;
          schedule();
        }
        planHint(IDLE_REPEAT);
      }, delay);
    }

    function resize() {
      const { width: px, height } = host.getBoundingClientRect();
      if (!px || !height || disposed) return;
      const ratio = px / height;
      camera.left = -VIEW_HEIGHT * ratio / 2;
      camera.right = -camera.left;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(px, height, false);
      pixel = VIEW_HEIGHT / height;
      cardWidth = clamp(host.parentElement?.clientWidth ?? px / 1.6, 174, 380) * pixel;
      schedule();
    }

    function update(time) {
      const dt = last ? Math.min((time - last) / 1000, .04) : 1 / 60;
      last = time;
      let moving = false;
      if (hintSide && !committed) {
        if (direction === hintSide || tear.value < .002) {
          direction = hintSide;
          tear.target = .075;
          hintSide = 0;
        } else {
          tear.target = 0;
          moving = true;
        }
      }
      if (Number.isFinite(hintAge)) {
        hintAge += dt;
        if (hintAge >= .37) {
          hintAge = Infinity;
          cornerLift.target = 0;
        } else {
          moving = true;
        }
      }
      for (const item of [tear, cornerLift, tiltX, tiltY, scale, flight, rise, settle]) {
        moving = stepSpring(item, dt) || moving;
      }
      const amount = clamp(tear.value);
      pack.rotation.set(tiltX.value, tiltY.value, 0);
      pack.scale.setScalar(scale.value);
      uniforms.uTear.value = amount;
      uniforms.uDirection.value = direction;
      uniforms.uCornerLift.value = clamp(cornerLift.value, -.14, 1.12);
      let revealedSegments = 0;
      for (const u of lineFractions) {
        if ((direction > 0 ? u : 1 - u) <= amount) revealedSegments += 2;
      }
      fibers.setDrawRange(direction > 0 ? 0 : line.length / 3 - revealedSegments, revealedSegments);
      if (committed && amount > .93 && flight.target === 0) {
        flight.target = 1;
        flashAge = 0;
        moving = true;
      }
      if (Number.isFinite(flashAge)) {
        flashAge += dt;
        const brightness = Math.max(0, 1 - flashAge / .42);
        flash.intensity = brightness ** 2 * .26;
        flashMaterial.opacity = brightness ** 2 * .07;
        sparkMaterial.opacity = brightness * .56;
        for (let i = 0; i < PARTICLES; i++) {
          const [x, y, z] = sparkDirections[i];
          sparkPositions[i * 3] = (i / (PARTICLES - 1) - .5) * width * .8 + x * flashAge;
          sparkPositions[i * 3 + 1] = .66 + y * flashAge - flashAge ** 2 * 1.4;
          sparkPositions[i * 3 + 2] = .14 + z * flashAge;
        }
        sparks.attributes.position.needsUpdate = true;
        if (brightness > 0) moving = true;
        else flashAge = Infinity;
      }
      const air = clamp(flight.value);
      strip.position.set(direction * air * .87, air * .63, air * .46);
      strip.rotation.set(-air * 1.05, direction * air * 1.35, direction * -air * .64);
      face.opacity = silver.opacity = 1 - air;
      strip.visible = air < .999;

      if (amount > .96 && cardCount !== null && rise.target === 0) {
        rise.target = 1;
        moving = true;
      }
      if (rise.value > .79 && settle.target === 0) {
        settle.target = 1;
        moving = true;
      }
      const up = clamp(rise.value);
      const landing = clamp(settle.value);
      const wrapperOpacity = 1 - clamp((landing - .64) / .34);
      pack.position.y = -1.60 * landing;
      rear.visible = committed && amount > .88 && wrapperOpacity > 0;
      rear.position.y = .032 * air;
      rearMaterial.opacity = wrapperOpacity * .93;
      bodyMaterial.opacity = wrapperOpacity;
      fiberMaterial.opacity = wrapperOpacity * .40;
      stackShade.value = up * (1 - landing) * .81;
      if (cardCount !== null && cardCount > 0 && up > 0) {
        // The torn front masks the cards. At rest the backs match the DOM reveal below.
        cards.visible = true;
        cards.position.set(0, (-.68 + up * 1.10) * (1 - landing), .15);
        const emergingTilt = up * (1 - landing);
        cards.rotation.set(-.42 * emergingTilt, .28 * emergingTilt, 0);
        const emergingWidth = Math.min(width * .70, cardWidth);
        stack.forEach((card, index) => {
          card.visible = index < cardCount;
          card.scale.setScalar(THREE.MathUtils.lerp(emergingWidth, cardWidth, landing));
          card.position.set(index * (8 + 5 * emergingTilt) * pixel, -index * 6 * pixel, index * -.024);
          card.rotation.z = CARD_TURNS[index] + cardDrift[index] * emergingTilt;
        });
      }
      if (settle.value === 1 && !passedCards) {
        passedCards = true;
        callbacks.revealed();
      }
      return moving;
    }

    function render(time) {
      frame = 0;
      try {
        const moving = update(time);
        renderer.render(scene, camera);
        if (moving) schedule();
        else last = 0;
      } catch (error) {
        dispose();
        callbacks.failure(error instanceof Error ? error.message : "The foil renderer stopped.");
      }
    }

    host.appendChild(renderer.domElement);
    observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    // Compile while the static art is still in place, before enabling the tear.
    renderer.render(scene, camera);
    planHint(IDLE_DELAY);

    return {
      dispose,
      begin(side) {
        if (committed) return;
        touched = true;
        window.clearTimeout(idleTimer);
        hovering = hintSide = 0;
        hintAge = Infinity;
        cornerLift.target = 0;
        if (direction !== side) {
          tear.value = 0;
          tear.velocity = 0;
        }
        direction = side;
        gripLift = tear.target = clamp(tear.value);
        schedule();
      },
      hover(side) {
        if (committed || hovering === side) return;
        hovering = side;
        hintSide = side;
        hintAge = Infinity;
        cornerLift.target = 0;
        if (!side) tear.target = 0;
        schedule();
      },
      drag(value) {
        if (!committed) {
          tear.target = THREE.MathUtils.lerp(gripLift, 1, clamp(value));
          schedule();
        }
      },
      release(velocity, accept) {
        if (committed) return;
        tear.velocity = clamp(velocity, -6, 6);
        tear.target = accept ? 1 : 0;
        if (accept) {
          committed = true;
          tiltX.target = tiltY.target = 0;
          callbacks.committed();
        }
        schedule();
      },
      showCards(count) {
        cardCount = count;
        schedule();
      },
      tilt(x, y) {
        if (committed || (Math.abs(x - tiltX.target) < .003 && Math.abs(y - tiltY.target) < .003)) return;
        tiltX.target = x;
        tiltY.target = y;
        schedule();
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
