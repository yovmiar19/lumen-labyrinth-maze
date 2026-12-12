/* 3D sunset garden: Three.js low-poly scene built entirely from primitives.
   Bright sky, sun + fog, colourful hedge walls with flowers, trees, lamps,
   spinning gold coins, a glowing EXIT portal with a sky beacon, Pip the
   lantern fox (big in frame) and the patrol owls. */
window.LL = window.LL || {};
LL.CELL = 2; /* world units per maze cell */

LL.worldX = function worldX(state, cellX) { return (cellX - (state.maze.size - 1) / 2) * LL.CELL; };
LL.worldZ = function worldZ(state, cellY) { return (cellY - (state.maze.size - 1) / 2) * LL.CELL; };

function makeTextSprite(text, bg, fg, scale) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  const r = 46;
  ctx.beginPath();
  ctx.moveTo(10 + r, 10); ctx.lineTo(502 - r, 10); ctx.arcTo(502, 10, 502, 150, r);
  ctx.lineTo(502, 150 - r); ctx.arcTo(502, 150, 502 - r, 150, r);
  ctx.lineTo(10 + r, 150); ctx.arcTo(10, 150, 10, 150 - r, r);
  ctx.lineTo(10, 10 + r); ctx.arcTo(10, 10, 10 + r, 10, r);
  ctx.fill();
  ctx.lineWidth = 10; ctx.strokeStyle = '#ffffff'; ctx.stroke();
  ctx.fillStyle = fg;
  ctx.font = '900 84px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 86);
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(scale, scale * 160 / 512, 1);
  sprite.renderOrder = 20;
  return sprite;
}

LL.renderer3d = {
  renderer: null, scene: null, camera: null, levelGroup: null,
  fox: null, foxParts: null, owlMeshes: [], coinMeshes: [], keyMeshes: [],
  gateMeshes: [], powerMeshes: [], portal: null, beacon: null, exitLabel: null,
  trailPoints: null, trailDrawn: -1, ghostPoints: null, ghostDrawn: '', prevHeading: 0,
  clouds: [], pollen: null, confetti: null, sunLight: null,

  init(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if ('outputColorSpace' in this.renderer) this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xffc98f, 55, 150);
    this.camera = new THREE.PerspectiveCamera(54, 1, 0.1, 400);
    this.buildSkyAndLights();
    this.resize();
  },

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  },

  buildSkyAndLights() {
    /* Gradient sunset dome: peach horizon up to violet-blue zenith. */
    const skyGeo = new THREE.SphereGeometry(220, 24, 14);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: [
        'varying vec3 vP;',
        'void main(){',
        '  float t = clamp(normalize(vP).y * 1.6 + 0.22, 0.0, 1.0);',
        '  vec3 horizon = vec3(1.0, 0.62, 0.36);',
        '  vec3 mid     = vec3(1.0, 0.78, 0.55);',
        '  vec3 zenith  = vec3(0.45, 0.55, 0.95);',
        '  vec3 c = mix(horizon, mid, smoothstep(0.0, 0.35, t));',
        '  c = mix(c, zenith, smoothstep(0.35, 1.0, t));',
        '  gl_FragColor = vec4(c, 1.0);',
        '}',
      ].join('\n'),
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    const hemi = new THREE.HemisphereLight(0xfff2d9, 0x5d8a4a, 0.95);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffe3b3, 1.9);
    sun.position.set(-38, 46, -24);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -46; sun.shadow.camera.right = 46;
    sun.shadow.camera.top = 46; sun.shadow.camera.bottom = -46;
    sun.shadow.camera.far = 160;
    sun.shadow.bias = -0.0006;
    this.scene.add(sun);
    this.sunLight = sun;
    const fill = new THREE.DirectionalLight(0xffb6c9, 0.35);
    fill.position.set(30, 20, 34);
    this.scene.add(fill);

    /* Big low sun disc with a halo, low over the hedge tops. */
    const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(9, 40),
      new THREE.MeshBasicMaterial({ color: 0xfff3b0, fog: false }));
    sunDisc.position.set(-95, 34, -130);
    sunDisc.lookAt(0, 6, 0);
    this.scene.add(sunDisc);
    const halo = new THREE.Mesh(new THREE.CircleGeometry(17, 40),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.35, fog: false }));
    halo.position.copy(sunDisc.position).add(new THREE.Vector3(0, 0, -1));
    halo.lookAt(0, 6, 0);
    this.scene.add(halo);

    /* Puffy pink-white clouds drifting slowly. */
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xfff1e6, transparent: true, opacity: 0.92 });
    const cloudMatPink = new THREE.MeshLambertMaterial({ color: 0xffc9d6, transparent: true, opacity: 0.9 });
    const rng = LL.makeRng(4242);
    for (let i = 0; i < 16; i++) {
      const cloud = new THREE.Group();
      const puffs = 3 + Math.floor(rng() * 3);
      for (let p = 0; p < puffs; p++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(2.4 + rng() * 2.6, 12, 10),
          rng() < 0.5 ? cloudMat : cloudMatPink);
        s.position.set(p * 3 - puffs * 1.4, rng() * 1.2, rng() * 2 - 1);
        s.scale.y = 0.55;
        cloud.add(s);
      }
      const angle = rng() * Math.PI * 2, dist = 85 + rng() * 60;
      cloud.position.set(Math.cos(angle) * dist, 30 + rng() * 22, Math.sin(angle) * dist);
      this.scene.add(cloud);
      this.clouds.push(cloud);
    }

    /* Violet mountain ring on the horizon. */
    const mountMat = new THREE.MeshLambertMaterial({ color: 0x8a6bbf });
    const mountMat2 = new THREE.MeshLambertMaterial({ color: 0x6f55a8 });
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2 + 0.2;
      const h = 16 + ((i * 37) % 13);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(15 + (i % 4) * 4, h, 6),
        i % 2 ? mountMat : mountMat2);
      cone.position.set(Math.cos(angle) * 145, h / 2 - 1, Math.sin(angle) * 145);
      this.scene.add(cone);
    }
  },

  /* ---------- one level's worth of geometry ---------- */
  buildLevel(state) {
    if (this.levelGroup) {
      this.scene.remove(this.levelGroup);
      this.levelGroup.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material && obj.material.map) obj.material.map.dispose();
      });
    }
    const maze = state.maze;
    const level = LL.LEVELS[state.levelIndex];
    const rng = LL.makeRng(level.seed * 7 + 13);
    const group = new THREE.Group();
    this.levelGroup = group;
    this.owlMeshes = []; this.coinMeshes = []; this.keyMeshes = [];
    this.gateMeshes = []; this.powerMeshes = [];
    const half = (maze.size * LL.CELL) / 2;

    /* Meadow the maze sits on, plus a warm apron around the hedges. */
    const meadow = new THREE.Mesh(new THREE.CircleGeometry(half + 46, 48),
      new THREE.MeshLambertMaterial({ color: 0x69b84f }));
    meadow.rotation.x = -Math.PI / 2; meadow.position.y = -0.14;
    meadow.receiveShadow = true;
    group.add(meadow);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(maze.size * LL.CELL + 3.4, 0.16, maze.size * LL.CELL + 3.4),
      new THREE.MeshLambertMaterial({ color: 0xf2c078 }));
    apron.position.y = -0.09; apron.receiveShadow = true;
    group.add(apron);

    /* Checker path tiles on every open cell. */
    const openCells = [];
    const wallCells = [];
    for (let y = 0; y < maze.size; y++)
      for (let x = 0; x < maze.size; x++)
        (maze.grid[y][x] === 1 ? wallCells : openCells).push([x, y]);

    const tileMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(LL.CELL, 0.14, LL.CELL),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), openCells.length);
    const dummy = new THREE.Object3D();
    const tileA = new THREE.Color(0xffe0a8), tileB = new THREE.Color(0xf7c873);
    const tileGrass = new THREE.Color(0xa8dd7e);
    openCells.forEach(([x, y], i) => {
      dummy.position.set(LL.worldX(state, x), -0.02, LL.worldZ(state, y));
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tileMesh.setMatrixAt(i, dummy.matrix);
      tileMesh.setColorAt(i, rng() < 0.16 ? tileGrass : ((x + y) % 2 ? tileA : tileB));
    });
    tileMesh.receiveShadow = true;
    group.add(tileMesh);

    /* Hedge walls: green blocks with lighter caps, some warm stone, flowers on top. */
    const wallMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(LL.CELL, 1.75, LL.CELL),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), wallCells.length);
    const capMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(LL.CELL * 1.04, 0.38, LL.CELL * 1.04),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), wallCells.length);
    const hedgePalette = [0x1f7a38, 0x35a355, 0x27803f, 0x46bd5e, 0x2f9e5f, 0x67b93a].map((c) => new THREE.Color(c));
    const stonePalette = [0xd9a066, 0xc98d54, 0xe3b078].map((c) => new THREE.Color(c));
    const capPalette = [0x7ede8c, 0x9be86e, 0x5fd67a, 0xb5e048].map((c) => new THREE.Color(c));
    const flowerSpots = [];
    wallCells.forEach(([x, y], i) => {
      const wx = LL.worldX(state, x), wz = LL.worldZ(state, y);
      const h = 1.62 + rng() * 0.34;
      dummy.position.set(wx, h / 2, wz);
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, h / 1.75, 1);
      dummy.updateMatrix();
      wallMesh.setMatrixAt(i, dummy.matrix);
      wallMesh.setColorAt(i, rng() < 0.13
        ? stonePalette[Math.floor(rng() * stonePalette.length)]
        : hedgePalette[Math.floor(rng() * hedgePalette.length)]);
      dummy.position.set(wx, h + 0.16, wz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      capMesh.setMatrixAt(i, dummy.matrix);
      capMesh.setColorAt(i, capPalette[Math.floor(rng() * capPalette.length)]);
      if (rng() < 0.55) {
        const n = 1 + Math.floor(rng() * 3);
        for (let f = 0; f < n; f++) {
          flowerSpots.push([wx + (rng() - 0.5) * 1.5, h + 0.42, wz + (rng() - 0.5) * 1.5]);
        }
      }
    });
    wallMesh.castShadow = true; wallMesh.receiveShadow = true;
    capMesh.castShadow = true;
    group.add(wallMesh, capMesh);

    const flowerMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.19, 8, 7),
      new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x332211 }), flowerSpots.length);
    const flowerPalette = [0xff5d8f, 0xffd166, 0xc77dff, 0xffffff, 0xff8c42].map((c) => new THREE.Color(c));
    flowerSpots.forEach(([x, y, z], i) => {
      dummy.position.set(x, y, z); dummy.rotation.set(0, 0, 0);
      const s = 0.8 + rng() * 0.7; dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      flowerMesh.setMatrixAt(i, dummy.matrix);
      flowerMesh.setColorAt(i, flowerPalette[Math.floor(rng() * flowerPalette.length)]);
    });
    group.add(flowerMesh);

    this.buildTreesAndLamps(state, group, rng, half);
    this.buildItems(state, group, rng);
    this.buildExitPortal(state, group);
    this.buildStartFlag(state, group);

    this.fox = this.buildFox();
    group.add(this.fox.group);
    /* Breadcrumb dots: orange = where Pip has walked, cyan = the ghost
       of your best clear, racing ahead of you through the hedges. */
    const dotCanvas = document.createElement('canvas');
    dotCanvas.width = dotCanvas.height = 64;
    const dctx = dotCanvas.getContext('2d');
    const grad = dctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.9)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    dctx.fillStyle = grad;
    dctx.fillRect(0, 0, 64, 64);
    const dotTexture = new THREE.CanvasTexture(dotCanvas);
    const makeDots = (color, size, opacity) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(900 * 3), 3));
      geo.setDrawRange(0, 0);
      const dots = new THREE.Points(geo, new THREE.PointsMaterial({
        color, size, map: dotTexture, transparent: true, opacity, depthWrite: false }));
      dots.frustumCulled = false;
      dots.renderOrder = 6;
      group.add(dots);
      return dots;
    };
    this.trailPoints = makeDots(0xff7b1c, 1.05, 0.95);
    this.ghostPoints = makeDots(0x4dc9ff, 0.85, 0.85);
    this.trailDrawn = -1;
    this.ghostDrawn = '';
    this.foxParts = this.fox.parts;
    for (let i = 0; i < state.guards.length; i++) {
      const owl = this.buildOwl();
      group.add(owl.group);
      this.owlMeshes.push(owl);
    }

    /* Floating golden pollen over the whole garden. */
    const pollenCount = 420;
    const positions = new Float32Array(pollenCount * 3);
    for (let i = 0; i < pollenCount; i++) {
      positions[i * 3] = (rng() - 0.5) * maze.size * LL.CELL * 1.25;
      positions[i * 3 + 1] = 0.6 + rng() * 5.5;
      positions[i * 3 + 2] = (rng() - 0.5) * maze.size * LL.CELL * 1.25;
    }
    const pollenGeo = new THREE.BufferGeometry();
    pollenGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.pollen = new THREE.Points(pollenGeo, new THREE.PointsMaterial({
      color: 0xffe9a8, size: 0.16, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    group.add(this.pollen);

    this.scene.add(group);
    this.sync(state, 0);
  },

  buildTreesAndLamps(state, group, rng, half) {
    const maze = state.maze;
    /* Round sunset trees ringing the maze and sprinkled on the meadow. */
    const treeSpots = [];
    for (let i = 0; i < 64; i++) {
      const angle = rng() * Math.PI * 2;
      const dist = half + 7 + rng() * 28;
      treeSpots.push([Math.cos(angle) * dist, Math.sin(angle) * dist, 0.62 + rng() * 0.62]);
    }
    const dummy = new THREE.Object3D();
    const trunkMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.22, 0.34, 1.7, 7),
      new THREE.MeshLambertMaterial({ color: 0x8a5a33 }), treeSpots.length);
    const canopyMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1.55, 12, 10),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), treeSpots.length * 2);
    const canopyPalette = [0x3fae5a, 0x57c96e, 0x2e8b47, 0x6fd67f, 0xff9e57, 0x3fae5a, 0xff7b9c].map((c) => new THREE.Color(c));
    treeSpots.forEach(([x, z, s], i) => {
      dummy.position.set(x, 0.85 * s, z); dummy.rotation.set(0, rng() * 3, 0);
      dummy.scale.set(s, s, s); dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, (1.7 + 1.15) * s, z); dummy.updateMatrix();
      canopyMesh.setMatrixAt(i * 2, dummy.matrix);
      canopyMesh.setColorAt(i * 2, canopyPalette[Math.floor(rng() * canopyPalette.length)]);
      dummy.position.set(x + 0.8 * s, (1.7 + 0.55) * s, z + 0.4 * s);
      dummy.scale.set(s * 0.66, s * 0.66, s * 0.66); dummy.updateMatrix();
      canopyMesh.setMatrixAt(i * 2 + 1, dummy.matrix);
      canopyMesh.setColorAt(i * 2 + 1, canopyPalette[Math.floor(rng() * canopyPalette.length)]);
    });
    trunkMesh.castShadow = true; canopyMesh.castShadow = true;
    group.add(trunkMesh, canopyMesh);

    /* Glowing lanterns at maze junctions — waypoints you can see over hedges. */
    const lampSpots = [];
    for (let y = 1; y < maze.size - 1; y++) {
      for (let x = 1; x < maze.size - 1; x++) {
        if (maze.grid[y][x] !== 0) continue;
        if (LL.openNeighbours(maze.grid, maze.size, x, y) >= 3 && rng() < 0.5) {
          lampSpots.push([x, y]);
        }
      }
    }
    if (lampSpots.length) {
      const postMesh = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.07, 0.09, 2.5, 6),
        new THREE.MeshLambertMaterial({ color: 0x5b3a6e }), lampSpots.length);
      const bulbMesh = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.3, 12, 10),
        new THREE.MeshLambertMaterial({ color: 0xffd166, emissive: 0xffa726, emissiveIntensity: 0.9 }),
        lampSpots.length);
      lampSpots.forEach(([x, y], i) => {
        const wx = LL.worldX(state, x) + 0.72, wz = LL.worldZ(state, y) + 0.72;
        dummy.position.set(wx, 1.25, wz); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
        dummy.updateMatrix(); postMesh.setMatrixAt(i, dummy.matrix);
        dummy.position.set(wx, 2.68, wz); dummy.updateMatrix();
        bulbMesh.setMatrixAt(i, dummy.matrix);
      });
      group.add(postMesh, bulbMesh);
    }
  },

  buildItems(state, group, rng) {
    const maze = state.maze;
    /* Spinning gold coins with a star stamp. */
    const coinGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.12, 22);
    const coinMat = new THREE.MeshLambertMaterial({ color: 0xffc61a, emissive: 0x8a5a00, emissiveIntensity: 0.55 });
    const coinCoreGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.15, 6);
    const coinCoreMat = new THREE.MeshLambertMaterial({ color: 0xffe27a, emissive: 0xa87400, emissiveIntensity: 0.6 });
    for (const coin of maze.coins) {
      const holder = new THREE.Group();
      const disc = new THREE.Mesh(coinGeo, coinMat);
      disc.rotation.x = Math.PI / 2;
      const core = new THREE.Mesh(coinCoreGeo, coinCoreMat);
      core.rotation.x = Math.PI / 2;
      holder.add(disc, core);
      holder.position.set(LL.worldX(state, coin.x), 0.85, LL.worldZ(state, coin.y));
      holder.userData.phase = rng() * Math.PI * 2;
      group.add(holder);
      this.coinMeshes.push(holder);
    }

    /* Big floating golden keys. */
    const keyMat = new THREE.MeshLambertMaterial({ color: 0xffd700, emissive: 0x9a7200, emissiveIntensity: 0.7 });
    for (const keyItem of maze.keys) {
      const holder = new THREE.Group();
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.11, 10, 22), keyMat);
      bow.position.y = 0.42;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.85, 8), keyMat);
      shaft.position.y = -0.25;
      const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.13, 0.13), keyMat);
      tooth1.position.set(0.16, -0.5, 0);
      const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.13), keyMat);
      tooth2.position.set(0.13, -0.78, 0);
      const label = makeTextSprite('KEY', '#b8860b', '#ffffff', 2.5);
      label.position.y = 1.55;
      holder.add(bow, shaft, tooth1, tooth2, label);
      holder.position.set(LL.worldX(state, keyItem.x), 1.15, LL.worldZ(state, keyItem.y));
      group.add(holder);
      this.keyMeshes.push(holder);
    }

    /* Locked gates: red bars between gold posts, with a padlock label. */
    for (const gate of maze.gates) {
      const holder = new THREE.Group();
      const postMat = new THREE.MeshLambertMaterial({ color: 0xb8860b, emissive: 0x553d00 });
      const barMat = new THREE.MeshLambertMaterial({ color: 0xe63946, emissive: 0x5c0a12 });
      for (const sx of [-0.92, 0.92]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 2.5, 8), postMat);
        post.position.set(sx, 1.25, 0); post.castShadow = true;
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), postMat);
        ball.position.set(sx, 2.62, 0);
        holder.add(post, ball);
      }
      const bars = new THREE.Group();
      for (let i = -3; i <= 3; i++) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 2.15, 7), barMat);
        bar.position.set(i * 0.27, 1.12, 0); bar.castShadow = true;
        bars.add(bar);
      }
      const cross = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.18, 0.12), barMat);
      cross.position.y = 1.95; bars.add(cross);
      const cross2 = cross.clone(); cross2.position.y = 0.35; bars.add(cross2);
      const label = makeTextSprite('🔒 GATE', '#c1121f', '#ffffff', 3.1);
      label.position.y = 3.35;
      holder.add(bars, label);
      /* Face the gate across the corridor it blocks. */
      const vertical = maze.grid[gate.y][gate.x - 1] === 1 && maze.grid[gate.y][gate.x + 1] === 1;
      holder.rotation.y = vertical ? Math.PI / 2 : 0;
      holder.position.set(LL.worldX(state, gate.x), 0, LL.worldZ(state, gate.y));
      holder.userData = { bars, label, sink: 0 };
      group.add(holder);
      this.gateMeshes.push(holder);
    }

    /* Power-up charms: glowing crystal in a spinning ring. */
    for (const power of maze.powers) {
      const def = LL.POWERUPS[power.kind];
      const holder = new THREE.Group();
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.46),
        new THREE.MeshLambertMaterial({ color: def.color, emissive: def.color, emissiveIntensity: 0.65 }));
      crystal.position.y = 1.05;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.07, 8, 26),
        new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: def.color, emissiveIntensity: 0.5 }));
      ring.rotation.x = Math.PI / 2.4; ring.position.y = 1.05;
      const label = makeTextSprite(def.icon + ' ' + def.name.split(' ')[1].toUpperCase(),
        '#2e1a3d', '#ffd166', 2.9);
      label.position.y = 2.25;
      holder.add(crystal, ring, label);
      holder.position.set(LL.worldX(state, power.x), 0, LL.worldZ(state, power.y));
      holder.userData = { crystal, ring, phase: rng() * 6 };
      group.add(holder);
      this.powerMeshes.push(holder);
    }
  },

  buildExitPortal(state, group) {
    const maze = state.maze;
    const holder = new THREE.Group();
    const ringMat = new THREE.MeshLambertMaterial({ color: 0x2ee66b, emissive: 0x0d8a3e, emissiveIntensity: 0.95 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.17, 12, 36), ringMat);
    ring.position.y = 1.45;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.05, 32),
      new THREE.MeshBasicMaterial({ color: 0xa7ffd0, transparent: true, opacity: 0.5,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    disc.position.y = 1.45;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.3, 0.3, 24),
      new THREE.MeshLambertMaterial({ color: 0x12a150, emissive: 0x064d24 }));
    base.position.y = 0.15;
    /* The sky beacon: visible from anywhere, it IS the way out marker. */
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.35, 38, 18, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x51ff96, transparent: true, opacity: 0.38,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beacon.position.y = 19;
    const beaconCore = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.58, 38, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xd6ffe4, transparent: true, opacity: 0.62,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beaconCore.position.y = 19;
    const label = makeTextSprite('🚪 EXIT ➜', '#0d8a3e', '#ffffff', 5.6);
    label.position.y = 4.0;
    /* Expanding pulse ring on the ground: the portal breathes. */
    const pulse = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.42, 36),
      new THREE.MeshBasicMaterial({ color: 0x2ee66b, transparent: true, opacity: 0.7,
        side: THREE.DoubleSide, depthWrite: false }));
    pulse.rotation.x = -Math.PI / 2;
    pulse.position.y = 0.07;
    const glow = new THREE.PointLight(0x51ff96, 2.2, 13);
    glow.position.y = 1.8;
    holder.add(ring, disc, base, beacon, beaconCore, label, glow, pulse);
    holder.position.set(LL.worldX(state, maze.exit.x), 0, LL.worldZ(state, maze.exit.y));
    group.add(holder);
    this.portal = holder;
    this.portalParts = { ring, disc, beacon, beaconCore, label, pulse };
  },

  buildStartFlag(state, group) {
    const holder = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.1, 8),
      new THREE.MeshLambertMaterial({ color: 0xffffff }));
    pole.position.y = 1.55;
    const flagGeo = new THREE.BufferGeometry();
    flagGeo.setAttribute('position', new THREE.BufferAttribute(
      new Float32Array([0, 0, 0, 1.35, -0.34, 0, 0, -0.68, 0]), 3));
    flagGeo.computeVertexNormals();
    const flag = new THREE.Mesh(flagGeo, new THREE.MeshLambertMaterial({
      color: 0xff8c42, emissive: 0x6e3200, side: THREE.DoubleSide }));
    flag.position.y = 3.05;
    const label = makeTextSprite('START', '#e85447', '#ffffff', 3.0);
    label.position.y = 3.85;
    holder.add(pole, flag, label);
    holder.position.set(LL.worldX(state, state.maze.start.x), 0, LL.worldZ(state, state.maze.start.y));
    group.add(holder);
    this.startFlag = flag;
  },

  /* Pip: big orange fox with cream belly, white-tipped tail and a lantern. */
  buildFox() {
    const group = new THREE.Group();
    const orange = new THREE.MeshLambertMaterial({ color: 0xf2792f });
    const cream = new THREE.MeshLambertMaterial({ color: 0xfff3e0 });
    const dark = new THREE.MeshLambertMaterial({ color: 0x3a2415 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.52, 18, 14), orange);
    body.scale.set(0.92, 0.85, 1.18); body.position.y = 0.72; body.castShadow = true;
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), cream);
    belly.scale.set(0.78, 0.72, 1.0); belly.position.set(0, 0.58, 0.14);
    const head = new THREE.Group();
    head.position.set(0, 1.22, 0.52);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.44, 18, 14), orange);
    skull.castShadow = true;
    const cheeks = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), cream);
    cheeks.scale.set(0.95, 0.72, 0.8); cheeks.position.set(0, -0.14, 0.14);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.48, 12), cream);
    snout.rotation.x = Math.PI / 2; snout.position.set(0, -0.1, 0.52);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), dark);
    nose.position.set(0, -0.06, 0.76);
    head.add(skull, cheeks, snout, nose);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.52, 8), orange);
      ear.position.set(sx * 0.27, 0.48, -0.05);
      ear.rotation.z = sx * -0.22;
      const earTip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 8), dark);
      earTip.position.set(sx * 0.33, 0.66, -0.05);
      earTip.rotation.z = sx * -0.22;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), dark);
      eye.position.set(sx * 0.19, 0.1, 0.38);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffffff }));
      glint.position.set(sx * 0.21, 0.15, 0.45);
      head.add(ear, earTip, eye, glint);
    }
    /* Leaf-green scarf so Pip pops against the orange sunset. */
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.13, 10, 20),
      new THREE.MeshLambertMaterial({ color: 0x12a150 }));
    scarf.rotation.x = Math.PI / 2.2; scarf.position.set(0, 0.98, 0.42);
    const legs = [];
    for (const [lx, lz] of [[-0.28, 0.36], [0.28, 0.36], [-0.28, -0.38], [0.28, -0.38]]) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 0.52, lz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.52, 8), orange);
      leg.position.y = -0.26;
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), dark);
      paw.position.set(0, -0.5, 0.05);
      pivot.add(leg, paw);
      legs.push(pivot);
      group.add(pivot);
    }
    const tail = new THREE.Group();
    tail.position.set(0, 0.82, -0.58);
    const tailMain = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.05, 12), orange);
    tailMain.rotation.x = -Math.PI / 2.6; tailMain.position.set(0, 0.18, -0.34);
    const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.5, 12), cream);
    tailTip.rotation.x = -Math.PI / 2.6; tailTip.position.set(0, 0.42, -0.72);
    tail.add(tailMain, tailTip);
    /* Swinging lantern on a stick over Pip's shoulder. */
    const lanternArm = new THREE.Group();
    lanternArm.position.set(0.42, 1.05, 0.3);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 6), dark);
    stick.rotation.z = 0.7; stick.position.set(0.24, 0.3, 0);
    const lantern = new THREE.Group();
    lantern.position.set(0.55, 0.28, 0);
    const lampGlass = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12),
      new THREE.MeshLambertMaterial({ color: 0xffd166, emissive: 0xffa726, emissiveIntensity: 1.2 }));
    const lampCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.2, 10), dark);
    lampCap.position.y = 0.24;
    const lampLight = new THREE.PointLight(0xffb84d, 1.5, 8);
    lantern.add(lampGlass, lampCap, lampLight);
    lanternArm.add(stick, lantern);
    /* Compass arrow floating over Pip while the Sun Compass runs. */
    const compassArrow = new THREE.Group();
    const arrowShaft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.85),
      new THREE.MeshBasicMaterial({ color: 0x2ee66b }));
    const arrowHead = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.55, 4),
      new THREE.MeshBasicMaterial({ color: 0x2ee66b }));
    arrowHead.rotation.x = Math.PI / 2; arrowHead.position.z = 0.68;
    compassArrow.add(arrowShaft, arrowHead);
    compassArrow.position.y = 2.35;
    compassArrow.visible = false;
    /* Hero ring under Pip: a pulsing orange halo (drawn through hedges)
       so the fox is never lost behind a wall in a busy frame. */
    const heroRing = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.86, 36),
      new THREE.MeshBasicMaterial({ color: 0xff8c42, transparent: true, opacity: 0.9,
        side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
    heroRing.rotation.x = -Math.PI / 2;
    heroRing.position.y = 0.06;
    heroRing.renderOrder = 15;
    const heroDisc = new THREE.Mesh(new THREE.CircleGeometry(0.66, 36),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.22,
        side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
    heroDisc.rotation.x = -Math.PI / 2;
    heroDisc.position.y = 0.05;
    heroDisc.renderOrder = 14;
    group.add(body, belly, head, scarf, tail, lanternArm, compassArrow, heroRing, heroDisc);
    group.scale.setScalar(1.74);
    return { group, parts: { head, legs, tail, lantern, compassArrow, body, heroRing, heroDisc } };
  },

  /* Patrol owl: round violet body, huge eyes, flapping wings, gold badge. */
  buildOwl() {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x7b4bb5 });
    const bellyMat = new THREE.MeshLambertMaterial({ color: 0xe9defc });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 13), bodyMat);
    body.scale.set(0.95, 1.08, 0.9); body.position.y = 0.95; body.castShadow = true;
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 11), bellyMat);
    belly.scale.set(0.8, 0.95, 0.62); belly.position.set(0, 0.82, 0.24);
    group.add(body, belly);
    for (const sx of [-1, 1]) {
      const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xffffff }));
      eyeWhite.position.set(sx * 0.19, 1.28, 0.38);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0x241232 }));
      pupil.position.set(sx * 0.19, 1.28, 0.52);
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.34, 7), bodyMat);
      tuft.position.set(sx * 0.3, 1.62, 0);
      tuft.rotation.z = sx * -0.3;
      group.add(eyeWhite, pupil, tuft);
    }
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 8),
      new THREE.MeshLambertMaterial({ color: 0xffb703 }));
    beak.rotation.x = Math.PI / 2; beak.position.set(0, 1.08, 0.5);
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 6),
      new THREE.MeshLambertMaterial({ color: 0xffd700, emissive: 0x8a6400 }));
    badge.rotation.x = Math.PI / 2; badge.position.set(0, 0.78, 0.52);
    const wings = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 0.44, 1.18, 0);
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 9), bodyMat);
      wing.scale.set(0.32, 0.95, 0.62);
      wing.position.set(sx * 0.16, -0.34, 0);
      pivot.add(wing);
      wings.push(pivot);
      group.add(pivot);
    }
    for (const sx of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.3),
        new THREE.MeshLambertMaterial({ color: 0xffb703 }));
      foot.position.set(sx * 0.2, 0.28, 0.08);
      group.add(foot);
    }
    group.add(beak, badge);
    group.scale.setScalar(1.54);
    return { group, wings, bodyMat };
  },

  burstConfetti(state) {
    const count = 260;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [0xff5d8f, 0xffd166, 0x2ee66b, 0x4dc9ff, 0xc77dff].map((c) => new THREE.Color(c));
    const velocities = [];
    const rng = LL.makeRng(Date.now() % 100000);
    const ex = LL.worldX(state, state.maze.exit.x), ez = LL.worldZ(state, state.maze.exit.y);
    for (let i = 0; i < count; i++) {
      positions.set([ex, 2, ez], i * 3);
      const c = palette[i % palette.length];
      colors.set([c.r, c.g, c.b], i * 3);
      const a = rng() * Math.PI * 2, sp = 2 + rng() * 5;
      velocities.push([Math.cos(a) * sp, 5 + rng() * 6, Math.sin(a) * sp]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.confetti = {
      points: new THREE.Points(geo, new THREE.PointsMaterial({
        size: 0.24, vertexColors: true, transparent: true, opacity: 1 })),
      velocities, life: 3.2,
    };
    this.scene.add(this.confetti.points);
  },

  /* ---------- per-frame sync from game state ---------- */
  sync(state, dt) {
    const t = state.clock;
    const p = state.player;
    if (this.fox) {
      const g = this.fox.group;
      g.position.set(LL.worldX(state, p.x), 0, LL.worldZ(state, p.y));
      g.rotation.y = p.heading;
      const parts = this.foxParts;
      const trot = p.moving ? Math.sin(p.trotPhase) : 0;
      parts.legs[0].rotation.x = trot * 0.75;
      parts.legs[3].rotation.x = trot * 0.75;
      parts.legs[1].rotation.x = -trot * 0.75;
      parts.legs[2].rotation.x = -trot * 0.75;
      g.position.y = p.moving ? Math.abs(Math.sin(p.trotPhase)) * 0.09 : Math.sin(t * 2.2) * 0.03;
      parts.tail.rotation.y = Math.sin(t * (p.moving ? 9 : 3)) * 0.35;
      parts.head.rotation.y = Math.sin(t * 1.4) * 0.12;
      parts.lantern.rotation.z = Math.sin(t * (p.moving ? 7 : 2.4)) * 0.3;
      parts.lantern.rotation.x = Math.cos(t * (p.moving ? 7 : 2.4)) * 0.2;
      /* Blink while invulnerable after an owl hit. */
      g.visible = !(p.invulnerableIn > 0 && Math.floor(t * 12) % 2 === 0);
      const ringPulse = 1 + Math.sin(t * 5) * 0.09;
      parts.heroRing.scale.set(ringPulse, ringPulse, 1);
      parts.heroRing.material.opacity = 0.72 + Math.sin(t * 5) * 0.2;
      /* Lean into turns, like a fox actually cornering. */
      let turn = p.heading - this.prevHeading;
      if (turn > Math.PI) turn -= Math.PI * 2;
      if (turn < -Math.PI) turn += Math.PI * 2;
      this.prevHeading = p.heading;
      g.rotation.z += (Math.max(-0.22, Math.min(0.22, -turn * 2.4)) - g.rotation.z) * 0.18;
      const compassOn = LL.powerActive(state, 'compass');
      parts.compassArrow.visible = compassOn;
      if (compassOn) {
        const toExit = Math.atan2(state.maze.exit.x - p.x, state.maze.exit.y - p.y);
        parts.compassArrow.rotation.y = toExit - p.heading;
        parts.compassArrow.position.y = 2.35 + Math.sin(t * 4) * 0.1;
      }
    }

    const frozen = LL.powerActive(state, 'freeze');
    state.guards.forEach((guard, i) => {
      const owl = this.owlMeshes[i];
      if (!owl) return;
      owl.group.position.set(LL.worldX(state, guard.x),
        0.42 + Math.abs(Math.sin(guard.bobPhase)) * 0.3, LL.worldZ(state, guard.y));
      owl.group.rotation.y = guard.heading;
      const flap = frozen ? 0.15 : Math.sin(guard.bobPhase * 2.2) * 0.85;
      owl.wings[0].rotation.z = 0.5 + flap;
      owl.wings[1].rotation.z = -0.5 - flap;
      owl.bodyMat.color.setHex(frozen ? 0x7ec8e3 : 0x7b4bb5);
    });

    state.maze.coins.forEach((coin, i) => {
      const mesh = this.coinMeshes[i];
      if (!mesh) return;
      mesh.visible = !coin.taken;
      mesh.rotation.y = t * 3.2 + mesh.userData.phase;
      mesh.position.y = 0.85 + Math.sin(t * 2.6 + mesh.userData.phase) * 0.13;
    });
    state.maze.keys.forEach((keyItem, i) => {
      const mesh = this.keyMeshes[i];
      if (!mesh) return;
      mesh.visible = !keyItem.taken;
      mesh.rotation.y = t * 2.2;
      mesh.position.y = 1.15 + Math.sin(t * 3) * 0.14;
    });
    state.maze.gates.forEach((gate, i) => {
      const mesh = this.gateMeshes[i];
      if (!mesh) return;
      if (gate.open && mesh.userData.sink < 1) {
        mesh.userData.sink = Math.min(1, mesh.userData.sink + dt * 1.6);
        mesh.userData.bars.position.y = -2.2 * mesh.userData.sink;
        mesh.userData.label.visible = mesh.userData.sink < 0.4;
      }
    });
    state.maze.powers.forEach((power, i) => {
      const mesh = this.powerMeshes[i];
      if (!mesh) return;
      mesh.visible = !power.taken;
      mesh.userData.crystal.rotation.y = t * 2.8 + mesh.userData.phase;
      mesh.userData.crystal.position.y = 1.05 + Math.sin(t * 3 + mesh.userData.phase) * 0.16;
      mesh.userData.ring.rotation.z = t * 1.8;
    });

    if (this.portalParts) {
      const pp = this.portalParts;
      pp.ring.rotation.z = t * 0.9;
      pp.disc.material.opacity = 0.38 + Math.sin(t * 3.4) * 0.16;
      pp.beacon.material.opacity = 0.32 + Math.sin(t * 2.2) * 0.1;
      pp.label.position.y = 4.0 + Math.sin(t * 2) * 0.16;
      const pulseT = (t * 0.55) % 1;
      pp.pulse.scale.setScalar(1 + pulseT * 1.7);
      pp.pulse.material.opacity = 0.75 * (1 - pulseT);
      this.portal.rotation.y = Math.sin(t * 0.7) * 0.35;
    }
    if (this.startFlag) this.startFlag.rotation.y = Math.sin(t * 3.2) * 0.3;
    if (this.pollen) this.pollen.rotation.y = t * 0.012;
    for (const cloud of this.clouds) {
      cloud.position.x += dt * 0.55;
      if (cloud.position.x > 175) cloud.position.x = -175;
    }
    if (this.confetti) {
      const c = this.confetti;
      c.life -= dt;
      const pos = c.points.geometry.attributes.position;
      for (let i = 0; i < c.velocities.length; i++) {
        const v = c.velocities[i];
        v[1] -= 7.5 * dt;
        pos.array[i * 3] += v[0] * dt;
        pos.array[i * 3 + 1] = Math.max(0.15, pos.array[i * 3 + 1] + v[1] * dt);
        pos.array[i * 3 + 2] += v[2] * dt;
      }
      pos.needsUpdate = true;
      c.points.material.opacity = Math.max(0, Math.min(1, c.life));
      if (c.life <= 0) { this.scene.remove(c.points); this.confetti = null; }
    }

    /* Breadcrumb + ghost dots follow the exploration state. */
    const fillDots = (points, path, y) => {
      const pos = points.geometry.attributes.position;
      const n = Math.min(900, path.length);
      for (let i = 0; i < n; i++) {
        pos.array[i * 3] = LL.worldX(state, path[i].x);
        pos.array[i * 3 + 1] = y;
        pos.array[i * 3 + 2] = LL.worldZ(state, path[i].y);
      }
      points.geometry.setDrawRange(0, n);
      pos.needsUpdate = true;
    };
    if (this.trailPoints && state.explore.trail.length !== this.trailDrawn) {
      this.trailDrawn = state.explore.trail.length;
      fillDots(this.trailPoints, state.explore.trail, 0.38);
    }
    const ghost = state.explore.ghost;
    const ghostKey = ghost ? ghost.length + ':' + ghost[0].x + ',' + ghost[0].y : '';
    if (this.ghostPoints && ghostKey !== this.ghostDrawn) {
      this.ghostDrawn = ghostKey;
      fillDots(this.ghostPoints, ghost || [], 0.72);
    }

    /* Dash FOV kick: speed you can feel at the edges of the frame. */
    const targetFov = state.dashing ? 61 : 54;
    if (Math.abs(this.camera.fov - targetFov) > 0.02) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 7 + 0.001);
      this.camera.updateProjectionMatrix();
    }

    /* Angled chase camera: wide enough to read the maze, close enough
       that Pip is a hero, not a dot. Drag orbits, wheel zooms. */
    const targetX = LL.worldX(state, p.x), targetZ = LL.worldZ(state, p.y);
    const dist = state.cameraDist;
    const pitch = state.cameraPitch;
    const camX = targetX - Math.sin(state.cameraYaw) * Math.cos(pitch) * dist;
    const camZ = targetZ - Math.cos(state.cameraYaw) * Math.cos(pitch) * dist;
    const camY = Math.sin(pitch) * dist + 1.2;
    const lerp = dt > 0 ? Math.min(1, dt * 6) : 1;
    this.camera.position.x += (camX - this.camera.position.x) * lerp;
    this.camera.position.y += (camY - this.camera.position.y) * lerp;
    this.camera.position.z += (camZ - this.camera.position.z) * lerp;
    this.camera.lookAt(targetX + Math.sin(state.cameraYaw) * 2.2, 0.9,
      targetZ + Math.cos(state.cameraYaw) * 2.2);

    this.renderer.render(this.scene, this.camera);
  },
};
