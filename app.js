/* ============================================================================
 * 冬夜拾光 · WINTER MEMORIES (v2 电影级自然光影与真实丝绒礼带重制版)
 * ----------------------------------------------------------------------------
 * 核心画质升级：
 * 1. 程序化暖金/松林摄影棚环境贴图（PMREMGenerator），赋予金属与丝绸真实环境反光
 * 2. 自定义 GLSL 各向异性丝绒/缎面布料着色器（织物纤维高光 + 丝绒菲涅耳边缘 +
 *    金线包边 + 柔羽化丝带尾端 + 自然空气翻折扭转），彻底告别塑料条质感
 * 3. 亚光特种纸纹 + 盒盖折痕环境光遮蔽（AO）+ 金属拉丝丝带的写实礼盒材质
 * 4. 柔和冰面水波倒影与金粉光雾地面（取代生硬细线圆环）
 * 5. 深沉复古松针与暖金内发光圣诞树 + 外围星芒铃铛微挂饰点缀
 * ============================================================================ */

(() => {
  'use strict';

  /* ==================== 1. 可自定义照片配置（当前为素雅空白占位图） ==================== */
  const PHOTO_ITEMS = [
    { id: 1,  src: null, caption: '冬夜拾光 · 01' },
    { id: 2,  src: null, caption: '冬夜拾光 · 02' },
    { id: 3,  src: null, caption: '冬夜拾光 · 03' },
    { id: 4,  src: null, caption: '冬夜拾光 · 04' },
    { id: 5,  src: null, caption: '冬夜拾光 · 05' },
    { id: 6,  src: null, caption: '冬夜拾光 · 06' },
    { id: 7,  src: null, caption: '冬夜拾光 · 07' },
    { id: 8,  src: null, caption: '冬夜拾光 · 08' },
    { id: 9,  src: null, caption: '冬夜拾光 · 09' },
    { id: 10, src: null, caption: '冬夜拾光 · 10' },
    { id: 11, src: null, caption: '冬夜拾光 · 11' },
    { id: 12, src: null, caption: '冬夜拾光 · 12' }
  ];

  /* ==================== 2. 全局状态与物理参数 ==================== */
  const APP_MODE = {
    NORMAL: 'normal',
    PHOTO: 'photo',
    SLOGAN: 'slogan',
    GIFT: 'gift'
  };

  const state = {
    mode: APP_MODE.NORMAL,
    // 旋转角速度（弧度/秒）：负值 = 树前侧向左转（滚轮向上）；正值 = 向右转（滚轮向下）
    angularVel: 0.12,
    lastSpinDir: 1,
    treeAngle: 0,
    // 展开程度：初始从树形态（0.08）自然绽放至环绕态（0.94），伴随开场金色光球展开动画
    baseExpand: 0.94,
    expandVal: 0.06,
    expandVel: 0,
    lastWheelTime: 0,
    mouseNdc: new THREE.Vector2(0, 0),
    camParallaxX: 0,
    camParallaxY: 0,
    hoveredType: null,
    hoveredIndex: -1,
    activePhotoIndex: -1,
    pendingClickTimer: null,
    lastClickTime: 0,
    pointerDownPos: { x: 0, y: 0 },
    isDragging: false,
    dragLastX: 0,
    keys: { left: false, right: false },
    musicPlaying: false
  };

  /* ==================== 3. DOM 引用 ==================== */
  const dom = {
    sceneWrapper: document.getElementById('scene-wrapper'),
    treeCanvas: document.getElementById('tree-canvas'),
    cometCanvas: document.getElementById('comet-canvas'),
    giftStage: document.getElementById('gift-stage'),
    giftCanvas: document.getElementById('gift-canvas'),
    photoModal: document.getElementById('photo-modal'),
    photoCardShell: document.getElementById('photo-card-shell'),
    polaroidFrame: document.getElementById('polaroid-frame'),
    polaroidWrap: document.getElementById('polaroid-image-wrap'),
    polaroidImg: document.getElementById('polaroid-img'),
    blankIndex: document.getElementById('blank-index'),
    polaroidCaption: document.getElementById('polaroid-caption'),
    sloganOverlay: document.getElementById('slogan-overlay'),
    sloganLeft: document.getElementById('slogan-photos-left'),
    sloganRight: document.getElementById('slogan-photos-right'),
    btnToggleExpand: document.getElementById('btn-toggle-expand'),
    btnExpandLabel: document.getElementById('btn-expand-label'),
    btnOpenGift: document.getElementById('btn-open-gift'),
    btnMusic: document.getElementById('btn-music'),
    musicLabel: document.getElementById('music-label'),
    btnHelp: document.getElementById('btn-help'),
    helpPopover: document.getElementById('help-popover'),
    btnSpinLeft: document.getElementById('btn-spin-left'),
    btnSpinRight: document.getElementById('btn-spin-right'),
    btnPillMode: document.getElementById('btn-pill-mode'),
    pillModeText: document.getElementById('pill-mode-text'),
    hoverPill: document.getElementById('hover-pill')
  };

  /* ==================== 4. 数学、程序化材质与摄影棚环境贴图工具 ==================== */
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  // 构建暖金 + 森林墨绿电影柔光箱环境贴图（给所有 PBR 材质提供真实自然的高光反射）
  function buildStudioEnvMap(targetRenderer) {
    const pmrem = new THREE.PMREMGenerator(targetRenderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0c241d);

    // 柔和深松绿穹顶底色
    const domeGeo = new THREE.SphereGeometry(28, 32, 20);
    const domeMat = new THREE.MeshBasicMaterial({ color: 0x12332a, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    // 多盏模拟暖金圣诞树与柔光箱的反光面板
    const panels = [
      { pos: [10, 11, 10],  scale: [12, 8, 1],  color: 0xffe4b3 }, // 主暖香槟柔光箱
      { pos: [-11, 7, 8],   scale: [10, 9, 1],  color: 0xffd292 }, // 左侧暖金补光
      { pos: [0, 16, 0],    scale: [14, 14, 1], color: 0xfff0cf }, // 顶部星光漫反射
      { pos: [0, -10, 4],   scale: [18, 12, 1], color: 0x265442 }, // 底部冰面松绿反光
      { pos: [-8, 3, -12],  scale: [14, 8, 1],  color: 0x4ca183 }, // 背后柔和翡翠轮廓反光
      { pos: [9, 2, -10],   scale: [10, 7, 1],  color: 0xf4bd6e }  // 右后方暖琥珀轮廓反光
    ];
    const panelGeo = new THREE.PlaneGeometry(1, 1);
    panels.forEach((p) => {
      const m = new THREE.Mesh(
        panelGeo,
        new THREE.MeshBasicMaterial({ color: p.color, side: THREE.DoubleSide })
      );
      m.position.set(...p.pos);
      m.scale.set(...p.scale);
      m.lookAt(0, 0, 0);
      envScene.add(m);
    });

    const envRT = pmrem.fromScene(envScene, 0.045);
    pmrem.dispose();
    return envRT.texture;
  }

  function createRadialGlowTexture(innerColor, midColor, outerColor = 'rgba(0,0,0,0)', size = 256) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const c = size / 2;
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.36, midColor);
    grad.addColorStop(1, outerColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function createSnowflakeTexture(size = 128) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const c = size / 2;
    ctx.translate(c, c);
    ctx.strokeStyle = 'rgba(240, 246, 242, 0.86)';
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255, 250, 236, 0.55)';
    ctx.shadowBlur = 7;

    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -c * 0.72);
      ctx.stroke();

      ctx.lineWidth = 1.6;
      for (const frac of [0.38, 0.62]) {
        const y = -c * 0.72 * frac;
        const len = c * (0.24 - frac * 0.1);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(-len * 0.72, y - len * 0.68);
        ctx.moveTo(0, y);
        ctx.lineTo(len * 0.72, y - len * 0.68);
        ctx.stroke();
      }
      ctx.restore();
    }

    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, c * 0.22);
    grad.addColorStop(0, 'rgba(255,255,255,0.92)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, c * 0.22, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  // 真实亚光特种包装纸纹理（带细微布纹纤维、顶部盒盖阴影 AO、边角柔暗过渡，彻底去塑料感）
  function createPaperWrapTexture(baseHex, darkHex, hasTopAO = true) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, baseHex);
    grad.addColorStop(0.75, baseHex);
    grad.addColorStop(1, darkHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // 细腻纸张纤维与哑光微噪点
    for (let y = 0; y < size; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,248,236,0.032)' : 'rgba(0,0,0,0.028)';
      ctx.fillRect(0, y, size, 1);
    }
    for (let x = 0; x < size; x += 3) {
      ctx.fillStyle = 'rgba(255,250,240,0.02)';
      ctx.fillRect(x, 0, 1, size);
    }
    for (let i = 0; i < 1600; i++) {
      const a = Math.random() > 0.5 ? 'rgba(255,252,244,0.045)' : 'rgba(15,8,6,0.05)';
      ctx.fillStyle = a;
      ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }

    // 盒盖下方真实的接触暗影 AO
    if (hasTopAO) {
      const topShadow = ctx.createLinearGradient(0, 0, 0, 48);
      topShadow.addColorStop(0, 'rgba(8, 3, 2, 0.42)');
      topShadow.addColorStop(0.5, 'rgba(8, 3, 2, 0.14)');
      topShadow.addColorStop(1, 'rgba(8, 3, 2, 0)');
      ctx.fillStyle = topShadow;
      ctx.fillRect(0, 0, size, 48);
    }

    // 左右垂直棱边微弱暗角，增强立体光影体积感
    const leftEdge = ctx.createLinearGradient(0, 0, 26, 0);
    leftEdge.addColorStop(0, 'rgba(10, 4, 3, 0.24)');
    leftEdge.addColorStop(1, 'rgba(10, 4, 3, 0)');
    ctx.fillStyle = leftEdge;
    ctx.fillRect(0, 0, 26, size);

    const rightEdge = ctx.createLinearGradient(size - 26, 0, size, 0);
    rightEdge.addColorStop(0, 'rgba(10, 4, 3, 0)');
    rightEdge.addColorStop(1, 'rgba(10, 4, 3, 0.24)');
    ctx.fillStyle = rightEdge;
    ctx.fillRect(size - 26, 0, 26, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  // 真实罗纹丝绸礼带纹理（带细密织纹与两侧金线锁边）
  function createBrushedRibbonTexture(baseHex, highlightHex) {
    const w = 128;
    const h = 128;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, baseHex);
    grad.addColorStop(0.28, highlightHex);
    grad.addColorStop(0.5, baseHex);
    grad.addColorStop(0.76, highlightHex);
    grad.addColorStop(1, baseHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 细腻横向丝绸织纹
    for (let y = 0; y < h; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,250,235,0.09)' : 'rgba(40,22,8,0.07)';
      ctx.fillRect(0, y, w, 1);
    }
    // 两侧微弱锁边暗线与亮线
    ctx.fillStyle = 'rgba(255, 245, 215, 0.35)';
    ctx.fillRect(4, 0, 3, h);
    ctx.fillRect(w - 7, 0, 3, h);

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  function createPolaroidTexture(item, imageObj = null) {
    const w = 512;
    const h = 436;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // 温润相纸底色
    const paperGrad = ctx.createLinearGradient(0, 0, w, h);
    paperGrad.addColorStop(0, '#f9f5ec');
    paperGrad.addColorStop(0.55, '#f0e9db');
    paperGrad.addColorStop(1, '#e5dccb');
    ctx.fillStyle = paperGrad;
    ctx.fillRect(0, 0, w, h);

    // 极细相纸微噪点
    ctx.fillStyle = 'rgba(120, 106, 86, 0.03)';
    for (let i = 0; i < 650; i++) {
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }

    ctx.strokeStyle = 'rgba(170, 155, 130, 0.32)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);

    const padX = 26;
    const padTop = 26;
    const imgW = w - padX * 2;
    const imgH = 332;

    if (imageObj && imageObj.complete && imageObj.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(padX, padTop, imgW, imgH);
      ctx.clip();
      const imgAspect = imageObj.naturalWidth / imageObj.naturalHeight;
      const boxAspect = imgW / imgH;
      let dw, dh, dx, dy;
      if (imgAspect > boxAspect) {
        dh = imgH;
        dw = dh * imgAspect;
        dx = padX - (dw - imgW) / 2;
        dy = padTop;
      } else {
        dw = imgW;
        dh = dw / imgAspect;
        dx = padX;
        dy = padTop - (dh - imgH) / 2;
      }
      ctx.drawImage(imageObj, dx, dy, dw, dh);
      ctx.restore();
    } else {
      // 精致柔雾留白占位画面（与温润白相纸形成自然层次）
      const blankGrad = ctx.createLinearGradient(padX, padTop, padX + imgW, padTop + imgH);
      blankGrad.addColorStop(0, '#d8d2c4');
      blankGrad.addColorStop(0.5, '#cbc4b4');
      blankGrad.addColorStop(1, '#bdb5a4');
      ctx.fillStyle = blankGrad;
      ctx.fillRect(padX, padTop, imgW, imgH);

      const sheen = ctx.createRadialGradient(
        padX + imgW * 0.26, padTop + imgH * 0.24, 10,
        padX + imgW * 0.26, padTop + imgH * 0.24, imgW * 0.65
      );
      sheen.addColorStop(0, 'rgba(255, 250, 240, 0.38)');
      sheen.addColorStop(1, 'rgba(255, 250, 240, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(padX, padTop, imgW, imgH);

      ctx.strokeStyle = 'rgba(98, 88, 74, 0.44)';
      ctx.lineWidth = 2;
      const m = 24;
      const len = 22;
      ctx.beginPath();
      ctx.moveTo(padX + m, padTop + m + len);
      ctx.lineTo(padX + m, padTop + m);
      ctx.lineTo(padX + m + len, padTop + m);
      ctx.moveTo(padX + imgW - m - len, padTop + m);
      ctx.lineTo(padX + imgW - m, padTop + m);
      ctx.lineTo(padX + imgW - m, padTop + m + len);
      ctx.moveTo(padX + m, padTop + imgH - m - len);
      ctx.lineTo(padX + m, padTop + imgH - m);
      ctx.lineTo(padX + m + len, padTop + imgH - m);
      ctx.moveTo(padX + imgW - m - len, padTop + imgH - m);
      ctx.lineTo(padX + imgW - m, padTop + imgH - m);
      ctx.lineTo(padX + imgW - m, padTop + imgH - m - len);
      ctx.stroke();

      const idxText = `No. ${String(item.id).padStart(2, '0')}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(94, 84, 70, 0.68)';
      ctx.font = '14px "Georgia", serif';
      ctx.fillText('WINTER MEMORY', padX + imgW / 2, padTop + imgH / 2 - 22);
      ctx.fillStyle = 'rgba(78, 69, 56, 0.86)';
      ctx.font = '36px "Songti SC", "STSong", Georgia, serif';
      ctx.fillText(idxText, padX + imgW / 2, padTop + imgH / 2 + 16);
    }

    // 内框自然压痕投影
    ctx.strokeStyle = 'rgba(65, 56, 44, 0.22)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(padX, padTop, imgW, imgH);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(112, 101, 86, 0.62)';
    ctx.font = '15px "Songti SC", "STSong", serif';
    ctx.fillText(item.caption || '', w / 2, padTop + imgH + (h - padTop - imgH) / 2 + 1);

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  function createPolaroidBackTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 220;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#e7dfd0';
    ctx.fillRect(0, 0, 256, 220);
    ctx.strokeStyle = 'rgba(140, 128, 108, 0.24)';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, 236, 200);
    ctx.fillStyle = 'rgba(130, 118, 98, 0.45)';
    ctx.font = '11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WINTER MEMORIES', 128, 110);
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  /* ==================== 5. 主 3D 场景与电影感灯光初始化 ==================== */
  const renderer = new THREE.WebGLRenderer({
    canvas: dom.treeCanvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.outputEncoding = THREE.sRGBEncoding;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0d2922, 0.022);
  // 注入暖金松林摄影棚环境反射贴图
  const mainEnvMap = buildStudioEnvMap(renderer);
  scene.environment = mainEnvMap;

  const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 140);
  const BASE_CAM_Y = 0.92;
  const BASE_CAM_Z = 14.6;
  camera.position.set(0, BASE_CAM_Y, BASE_CAM_Z);
  camera.lookAt(0, 0.35, 0);

  // 柔和自然的三点电影布光（避免生硬塑料直射光）
  const hemiLight = new THREE.HemisphereLight(0xffe9c2, 0x0d2c23, 0.68);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffe6bc, 0.92);
  keyLight.position.set(5.5, 8.5, 9.5);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0x4ca88c, 0.42);
  fillLight.position.set(-8.5, 4.5, 4.0);
  scene.add(fillLight);

  const rimBackLight = new THREE.DirectionalLight(0xffcf82, 0.58);
  rimBackLight.position.set(-3.0, 6.0, -9.5);
  scene.add(rimBackLight);

  // 圣诞树中心向四周散发的温暖烛金点光源
  const treeCoreLight = new THREE.PointLight(0xffc970, 2.1, 18, 1.45);
  treeCoreLight.position.set(0, 0.4, 0.6);
  scene.add(treeCoreLight);

  // 树后方温润大气体积光晕（暖香槟 + 松林雾）
  const backGlowTex = createRadialGlowTexture(
    'rgba(255, 224, 156, 0.34)',
    'rgba(104, 166, 134, 0.13)',
    'rgba(0, 0, 0, 0)',
    512
  );
  const backGlowSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: backGlowTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  backGlowSprite.position.set(0, 0.5, -4.8);
  backGlowSprite.scale.set(15.2, 14.8, 1);
  scene.add(backGlowSprite);

  /* ==================== 6. 写实冰面水波倒影与金粉光雾地面 ==================== */
  const FLOOR_Y = -3.32;

  const floorUniforms = {
    uTime: { value: 0 },
    uExpand: { value: 0.94 }
  };

  const floorMat = new THREE.ShaderMaterial({
    uniforms: floorUniforms,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform float uExpand;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float dist = length(p);
        if (dist > 10.5) discard;

        // 冰面自然微霜波纹扰动
        float n1 = noise(p * 1.15 + vec2(uTime * 0.06, -uTime * 0.05));
        float n2 = noise(p * 3.4 - vec2(uTime * 0.09, uTime * 0.07));
        float frost = n1 * 0.65 + n2 * 0.35;

        // 树底中央柔暖金色漫反射光池（带真实冰面拉长水光倒影质感）
        float centerPool = exp(-dist * dist * 0.14) * (0.72 + 0.28 * frost);
        // 柔和的同心流光雾环（绝非生硬细线圆环）
        float r1 = exp(-pow((dist - (2.75 + uExpand * 0.32)), 2.0) * 3.2) * (0.28 + 0.2 * uExpand);
        float r2 = exp(-pow((dist - (4.25 + uExpand * 0.55)), 2.0) * 1.6) * (0.14 + 0.18 * uExpand);
        float shimmerWave = 0.78 + 0.22 * sin(dist * 3.2 - uTime * 1.35 + frost * 3.0);

        // 细碎冰面星光微闪
        float sparkle = pow(noise(p * 8.5 + vec2(uTime * 0.22, 0.0)), 6.0) * exp(-dist * 0.25) * 0.85;

        // 倒影色彩：树底温暖香槟金 + 外围冷翠冰面微反光
        vec3 warmGold = vec3(1.0, 0.86, 0.58);
        vec3 pineIce = vec3(0.32, 0.62, 0.52);
        vec3 redHint = vec3(0.82, 0.28, 0.22);

        float redPatch = smoothstep(0.62, 0.92, noise(p * 1.4 + vec2(2.3, 4.1))) * exp(-dist * dist * 0.22) * 0.22;
        vec3 col = mix(pineIce, warmGold, clamp(centerPool * 1.25 + (r1 + r2) * 0.9, 0.0, 1.0));
        col += redHint * redPatch;
        col += warmGold * sparkle * 1.4;

        float edgeFade = smoothstep(10.2, 2.2, dist);
        float alpha = (centerPool * 0.48 + (r1 + r2) * shimmerWave * 0.42 + sparkle * 0.55) * edgeFade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.82));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  const floorPlane = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), floorMat);
  floorPlane.rotation.x = -Math.PI / 2;
  floorPlane.position.y = FLOOR_Y;
  scene.add(floorPlane);

  // 冰面漂浮的 340 颗金色流沙微尘（还原参考图底部的梦幻金粉光圈）
  const floorDustCount = 340;
  const floorDustPos = new Float32Array(floorDustCount * 3);
  const floorDustSize = new Float32Array(floorDustCount);
  const floorDustPhase = new Float32Array(floorDustCount);
  const floorDustMeta = [];
  for (let i = 0; i < floorDustCount; i++) {
    const r = 1.4 + Math.pow(Math.random(), 0.72) * 5.6;
    const ang = Math.random() * Math.PI * 2;
    floorDustMeta.push({ r, ang, speed: 0.04 + Math.random() * 0.08, yOff: 0.04 + Math.random() * 0.36 });
    floorDustPos[i * 3] = Math.cos(ang) * r;
    floorDustPos[i * 3 + 1] = FLOOR_Y + 0.1;
    floorDustPos[i * 3 + 2] = Math.sin(ang) * r;
    floorDustSize[i] = lerp(4, 15, Math.random());
    floorDustPhase[i] = Math.random() * Math.PI * 2;
  }
  const floorDustGeo = new THREE.BufferGeometry();
  floorDustGeo.setAttribute('position', new THREE.BufferAttribute(floorDustPos, 3));
  floorDustGeo.setAttribute('aSize', new THREE.BufferAttribute(floorDustSize, 1));
  floorDustGeo.setAttribute('aPhase', new THREE.BufferAttribute(floorDustPhase, 1));

  const floorDustUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: renderer.getPixelRatio() }
  };
  const floorDustMat = new THREE.ShaderMaterial({
    uniforms: floorDustUniforms,
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      varying float vAlpha;
      uniform float uTime;
      uniform float uPixelRatio;
      void main() {
        vAlpha = 0.32 + 0.68 * sin(uTime * 2.1 + aPhase * 3.0);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * uPixelRatio * (13.0 / max(1.0, -mvPosition.z));
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float g = exp(-d * d * 20.0);
        gl_FragColor = vec4(1.0, 0.90, 0.65, g * vAlpha * 0.78);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const floorDustPoints = new THREE.Points(floorDustGeo, floorDustMat);
  scene.add(floorDustPoints);

  /* ==================== 7. 深沉复古松针与暖金内发光 3D 圣诞树 ==================== */
  const TREE_BOTTOM_Y = -3.12;
  const TREE_TOP_Y = 3.85;
  const TREE_HEIGHT = TREE_TOP_Y - TREE_BOTTOM_Y;
  const TREE_BASE_RADIUS = 2.62;

  function getTreeRadius(t) {
    const baseCone = Math.pow(1 - t, 0.94) * TREE_BASE_RADIUS;
    const tierWave = 1 + 0.13 * Math.sin(t * Math.PI * 16) * (1 - t * 0.5);
    return Math.max(0.05, baseCone * tierWave);
  }

  const worldPivot = new THREE.Group();
  scene.add(worldPivot);

  const treeGroup = new THREE.Group();
  worldPivot.add(treeGroup);

  // 7.1 内部柔和烛金暖雾核（由内向外温暖照亮松枝，绝无僵硬圆锥边缘）
  const innerWarmTex = createRadialGlowTexture(
    'rgba(255, 212, 128, 0.34)',
    'rgba(180, 140, 72, 0.12)',
    'rgba(12, 42, 30, 0)',
    256
  );
  for (let i = 0; i < 6; i++) {
    const t = 0.12 + (i / 5) * 0.7;
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: innerWarmTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    sp.position.set(0, TREE_BOTTOM_Y + t * TREE_HEIGHT, 0);
    const sz = getTreeRadius(t) * 2.15;
    sp.scale.set(sz, sz * 0.88, 1);
    treeGroup.add(sp);
  }

  // 7.2 10,400 颗深邃复古松针粒子（去除粉嫩薄荷绿，回归参考图油画般深松绿与暖霜金）
  const foliageCount = 10400;
  const foliagePos = new Float32Array(foliageCount * 3);
  const foliageColor = new Float32Array(foliageCount * 3);
  const foliageSize = new Float32Array(foliageCount);
  const foliagePhase = new Float32Array(foliageCount);

  const pineAbyss = new THREE.Color(0x071f16);
  const pineDeep = new THREE.Color(0x103827);
  const pineSpruce = new THREE.Color(0x215239);
  const pineOlive = new THREE.Color(0x3f6e4b);
  const pineWarmTip = new THREE.Color(0xb8aa7a);
  const pineGoldDust = new THREE.Color(0xe6c782);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < foliageCount; i++) {
    const u = Math.random();
    const t = 1 - Math.pow(u, 0.64);
    const yBase = TREE_BOTTOM_Y + t * TREE_HEIGHT;
    const maxR = getTreeRadius(t);
    const angle = Math.random() * Math.PI * 2;

    // 真实松树多层舒展树枝瓣感
    const branchLobe = 0.84 + 0.24 * Math.sin(angle * 7.0 + t * 25.0) * (1 - t * 0.42);
    const isCoreFill = i < 2800;
    const radialMix = isCoreFill
      ? Math.pow(Math.random(), 0.72) * 0.68
      : 0.24 + 0.84 * Math.pow(Math.random(), 0.46);
    const r = maxR * radialMix * branchLobe;

    const droop = -0.26 * Math.pow(radialMix, 1.3) * (1 - t * 0.52);
    const jitter = (Math.random() - 0.5) * 0.17;

    foliagePos[i * 3] = Math.cos(angle) * r;
    foliagePos[i * 3 + 1] = yBase + droop + jitter;
    foliagePos[i * 3 + 2] = Math.sin(angle) * r;

    if (radialMix < 0.34) {
      tmpColor.copy(pineAbyss).lerp(pineDeep, radialMix / 0.34);
    } else if (radialMix < 0.68) {
      tmpColor.copy(pineDeep).lerp(pineSpruce, (radialMix - 0.34) / 0.34);
    } else if (radialMix < 0.9) {
      tmpColor.copy(pineSpruce).lerp(pineOlive, (radialMix - 0.68) / 0.22);
    } else {
      tmpColor.copy(pineOlive).lerp(
        Math.random() > 0.35 ? pineWarmTip : pineGoldDust,
        clamp((radialMix - 0.9) / 0.18, 0, 1)
      );
    }
    // 顶部微暖、底部沉稳
    tmpColor.offsetHSL(0, -0.02, t * 0.03 + (Math.random() - 0.5) * 0.03);

    foliageColor[i * 3] = tmpColor.r;
    foliageColor[i * 3 + 1] = tmpColor.g;
    foliageColor[i * 3 + 2] = tmpColor.b;

    foliageSize[i] = (isCoreFill ? lerp(32, 54, Math.random()) : lerp(17, 36, Math.random())) * (1.14 - t * 0.42);
    foliagePhase[i] = Math.random() * Math.PI * 2;
  }

  const foliageGeo = new THREE.BufferGeometry();
  foliageGeo.setAttribute('position', new THREE.BufferAttribute(foliagePos, 3));
  foliageGeo.setAttribute('aColor', new THREE.BufferAttribute(foliageColor, 3));
  foliageGeo.setAttribute('aSize', new THREE.BufferAttribute(foliageSize, 1));
  foliageGeo.setAttribute('aPhase', new THREE.BufferAttribute(foliagePhase, 1));

  const foliageUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: renderer.getPixelRatio() }
  };

  const foliageMat = new THREE.ShaderMaterial({
    uniforms: foliageUniforms,
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;
      varying vec3 vColor;
      varying float vPhase;
      varying float vRadialGlow;
      uniform float uTime;
      uniform float uPixelRatio;

      void main() {
        vColor = aColor;
        vPhase = aPhase;
        vec3 pos = position;
        float sway = sin(uTime * 1.0 + aPhase + pos.y * 0.65) * 0.016;
        pos.x += sway;
        pos.z += cos(uTime * 0.85 + aPhase) * 0.016;
        // 模拟内部暖灯向外透射的柔暖环境光
        vRadialGlow = exp(-length(pos.xz) * 0.55) * 0.24;
        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * uPixelRatio * (13.2 / max(1.0, -mvPosition.z));
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vPhase;
      varying float vRadialGlow;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float ang = atan(uv.y, uv.x) + vPhase;
        float tuft = 0.78 + 0.22 * sin(ang * 6.0);
        float alpha = smoothstep(0.5 * tuft, 0.07, d) * 0.78;
        vec3 warmBounce = vec3(0.95, 0.78, 0.45) * vRadialGlow;
        vec3 col = vColor * (0.88 + 0.22 * (1.0 - d * 2.0)) + warmBounce;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false
  });
  treeGroup.add(new THREE.Points(foliageGeo, foliageMat));

  // 7.3 1,850 颗温润暖金圣诞小灯串（克制光晕 + 细碎星点散景）
  const lightCount = 1850;
  const lightPos = new Float32Array(lightCount * 3);
  const lightColor = new Float32Array(lightCount * 3);
  const lightSize = new Float32Array(lightCount);
  const lightPhase = new Float32Array(lightCount);

  const fairyPalette = [
    new THREE.Color(0xfff0c2), // 烛光暖白
    new THREE.Color(0xffcc6b), // 琥珀金
    new THREE.Color(0xf6a948), // 深暖金
    new THREE.Color(0xfff8e6), // 细星白
    new THREE.Color(0xe65245)  // 复古暖红点缀
  ];

  for (let i = 0; i < lightCount; i++) {
    const u = Math.random();
    const t = 1 - Math.pow(u, 0.74);
    const y = TREE_BOTTOM_Y + t * TREE_HEIGHT;
    const maxR = getTreeRadius(t);
    const isGarland = i < 640;

    if (isGarland) {
      const gt = i / 640;
      const gy = TREE_BOTTOM_Y + gt * TREE_HEIGHT * 0.95;
      const gMaxR = getTreeRadius(gt);
      const angle = gt * Math.PI * 14.0;
      const r = gMaxR * 0.99;
      lightPos[i * 3] = Math.cos(angle) * r;
      lightPos[i * 3 + 1] = gy + (Math.random() - 0.5) * 0.09;
      lightPos[i * 3 + 2] = Math.sin(angle) * r;
    } else {
      const r = maxR * (0.58 + Math.random() * 0.45);
      const angle = Math.random() * Math.PI * 2;
      lightPos[i * 3] = Math.cos(angle) * r;
      lightPos[i * 3 + 1] = y + (Math.random() - 0.5) * 0.14;
      lightPos[i * 3 + 2] = Math.sin(angle) * r;
    }

    const pick = Math.random();
    const c =
      pick < 0.42 ? fairyPalette[0] :
      pick < 0.74 ? fairyPalette[1] :
      pick < 0.89 ? fairyPalette[2] :
      pick < 0.95 ? fairyPalette[3] : fairyPalette[4];

    lightColor[i * 3] = c.r;
    lightColor[i * 3 + 1] = c.g;
    lightColor[i * 3 + 2] = c.b;

    lightSize[i] = isGarland ? lerp(7, 15, Math.random()) : lerp(5, 19, Math.random());
    lightPhase[i] = Math.random() * Math.PI * 2;
  }

  const lightsGeo = new THREE.BufferGeometry();
  lightsGeo.setAttribute('position', new THREE.BufferAttribute(lightPos, 3));
  lightsGeo.setAttribute('aColor', new THREE.BufferAttribute(lightColor, 3));
  lightsGeo.setAttribute('aSize', new THREE.BufferAttribute(lightSize, 1));
  lightsGeo.setAttribute('aPhase', new THREE.BufferAttribute(lightPhase, 1));

  const lightsUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: renderer.getPixelRatio() }
  };

  const lightsMat = new THREE.ShaderMaterial({
    uniforms: lightsUniforms,
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uTime;
      uniform float uPixelRatio;
      void main() {
        vColor = aColor;
        vTwinkle = 0.48 + 0.52 * sin(uTime * (1.7 + mod(aPhase, 2.4)) + aPhase * 3.1);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * (0.76 + 0.34 * vTwinkle) * uPixelRatio * (13.2 / max(1.0, -mvPosition.z));
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float core = exp(-d * d * 36.0);
        float halo = smoothstep(0.5, 0.0, d) * 0.34;
        float intensity = (core * 0.9 + halo) * vTwinkle * 0.72;
        gl_FragColor = vec4(vColor * (0.95 + core * 0.4), intensity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  treeGroup.add(new THREE.Points(lightsGeo, lightsMat));

  // 7.4 树上复古金属反光圣诞挂球（享摄影棚 PMREM 真实高光）
  const ornamentGroup = new THREE.Group();
  const baubleGeo = new THREE.SphereGeometry(0.085, 18, 16);
  const baubleMats = [
    new THREE.MeshStandardMaterial({ color: 0x9e1a20, roughness: 0.16, metalness: 0.78, envMapIntensity: 1.35 }),
    new THREE.MeshStandardMaterial({ color: 0xdca74c, roughness: 0.18, metalness: 0.92, envMapIntensity: 1.45 }),
    new THREE.MeshStandardMaterial({ color: 0xeedbbd, roughness: 0.24, metalness: 0.65, envMapIntensity: 1.2 })
  ];
  for (let i = 0; i < 66; i++) {
    const t = 0.08 + (i / 66) * 0.84;
    const angle = i * 2.399963 + (Math.random() - 0.5) * 0.32;
    const r = getTreeRadius(t) * (0.9 + Math.random() * 0.13);
    const mesh = new THREE.Mesh(baubleGeo, baubleMats[i % baubleMats.length]);
    mesh.position.set(Math.cos(angle) * r, TREE_BOTTOM_Y + t * TREE_HEIGHT, Math.sin(angle) * r);
    mesh.scale.setScalar(lerp(0.75, 1.25, Math.random()));
    ornamentGroup.add(mesh);
  }
  treeGroup.add(ornamentGroup);

  // 7.5 树顶恒定暖光五角星（纯均匀暖金自发光，无反光/无视角明暗/光晕严格置于星体后方绝不穿插）
  const starGroup = new THREE.Group();
  starGroup.position.set(0, TREE_TOP_Y + 0.28, 0);

  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.40 : 0.195;
    const a = (i * Math.PI) / 5 + Math.PI / 2;
    if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  starShape.closePath();

  const starGeo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.024,
    bevelSegments: 3
  });
  starGeo.center();

  // 纯恒定自发光暖金着色器：完全不依赖法线/反光/视角，任意旋转角度下都呈现干净柔和的实心暖光源
  const starGlowUniforms = {
    uTime: { value: 0 }
  };
  const starMat = new THREE.ShaderMaterial({
    uniforms: starGlowUniforms,
    vertexShader: `
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vLocalPos;
      uniform float uTime;

      void main() {
        // 仅依据星心到星尖的柔和径向过渡，完全无反光、无侧面明暗割裂
        float radial = clamp(length(vLocalPos.xy) / 0.42, 0.0, 1.0);
        vec3 centerWarm = vec3(1.0, 0.93, 0.68);
        vec3 midGold    = vec3(0.99, 0.82, 0.44);
        vec3 tipGold    = vec3(0.95, 0.74, 0.34);

        vec3 col = mix(centerWarm, midGold, smoothstep(0.0, 0.68, radial));
        col = mix(col, tipGold, smoothstep(0.65, 1.0, radial));

        float steady = 1.0 + 0.02 * sin(uTime * 1.8);
        gl_FragColor = vec4(col * steady, 1.0);
      }
    `,
    transparent: false,
    depthWrite: true
  });

  const starMesh = new THREE.Mesh(starGeo, starMat);
  starGroup.add(starMesh);
  treeGroup.add(starGroup);

  // 独立放置于世界空间中的无缝光学星光晕（浮点 GLSL 指数衰减 + 微抖动去色带，彻底消除圆形贴纸边界割裂感）
  const starBloomUniforms = {
    uTime: { value: 0 }
  };
  const starBloomGeo = new THREE.PlaneGeometry(1.0, 1.0);
  const starBloomMat = new THREE.ShaderMaterial({
    uniforms: starBloomUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;

      float dither(vec2 p) {
        return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      }

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        // 多尺度物理指数光学泛光（紧贴星体的暖金内辉 + 极柔和自然消散的远距暖雾，绝无圆盘边缘）
        float tightCorona = exp(-r * r * 42.0) * 0.56;
        float midBloom    = exp(-r * r * 14.0) * 0.22;
        float wideScatter = exp(-r * r * 4.8)  * 0.065;

        // 极细腻自然的镜头十字暖星芒（打破死板正圆轮廓，与视频真实光学晕染一致）
        float flareH = exp(-abs(p.y) * 28.0) * exp(-abs(p.x) * 4.8);
        float flareV = exp(-abs(p.x) * 28.0) * exp(-abs(p.y) * 4.8);
        float softFlare = (flareH + flareV) * 0.095;

        // 边缘在衰减至几乎不可见处提前平滑归零，绝不形成圆圈截断线
        float boundaryGuard = smoothstep(1.0, 0.52, r);
        float pulse = 0.97 + 0.03 * sin(uTime * 1.8);

        float intensity = (tightCorona + midBloom + wideScatter + softFlare) * boundaryGuard * pulse;

        // 与星体完全统一的纯暖金色彩过渡（不发灰、不发绿）
        vec3 innerGold = vec3(1.0, 0.90, 0.55);
        vec3 outerAmber = vec3(0.95, 0.72, 0.28);
        vec3 col = mix(outerAmber, innerGold, clamp(tightCorona * 1.8 + midBloom, 0.0, 1.0));

        // 极微弱浮点抖动，彻底消除暗色背景上的 8-bit 圆形色带
        float alpha = clamp(intensity + dither(gl_FragCoord.xy) * (1.2 / 255.0), 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });

  const starBloomMesh = new THREE.Mesh(starBloomGeo, starBloomMat);
  starBloomMesh.scale.setScalar(5.2);
  scene.add(starBloomMesh);

  const _starWorldPos = new THREE.Vector3();
  const _awayFromCam = new THREE.Vector3();
  function syncStarHalosBehindStar(time) {
    starBloomUniforms.uTime.value = time;
    starGroup.getWorldPosition(_starWorldPos);
    _awayFromCam.subVectors(_starWorldPos, camera.position).normalize();
    // 严格置于五角星正后方并始终正对镜头，既绝不穿插星体，又与星体自然融为一体
    starBloomMesh.position.copy(_starWorldPos).addScaledVector(_awayFromCam, 0.58);
    starBloomMesh.quaternion.copy(camera.quaternion);
    const s = 5.15 + 0.14 * Math.sin(time * 1.8);
    starBloomMesh.scale.setScalar(s);
  }

  /* ==================== 7.6 圣诞树展开环绕时的清透淡金圆形光环动画（还原视频 00:02） ==================== */
  // 纯净通透的暖金光环（中心完全透明无雾气，仅一圈自然柔光圆环轻快向外扩散消散）
  const expandRingGroup = new THREE.Group();
  expandRingGroup.position.set(0, 0.35, 0.2);
  scene.add(expandRingGroup);

  const expandRingUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 }
  };

  // 使用正对镜头的透明柔光圆环平面，高斯分布柔和发光：环内 100% 清澈无雾、环带轻盈自然无硬边
  const expandRingGeo = new THREE.PlaneGeometry(2.0, 2.0);
  const expandRingMat = new THREE.ShaderMaterial({
    uniforms: expandRingUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uOpacity;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        // 中心完全通透（r < 0.62 为 0），只在圆周附近形成细腻自然的光环
        // 主细柔光环 + 极淡宽羽化外晕（绝不刺眼发白、绝不充雾）
        float mainRing = exp(-pow((r - 0.80) / 0.048, 2.0));
        float softAura = exp(-pow((r - 0.80) / 0.125, 2.0)) * 0.36;

        // 沿圆环一周极柔和的细微明暗流动（像真实光学镜头暖金光晕，不呆板）
        float ang = atan(p.y, p.x);
        float organic = 0.84 + 0.16 * sin(ang * 3.0 - uTime * 2.2) * cos(ang * 2.0 + uTime * 1.4);
        // 底部与树底光池微微呼应，顶部与星光柔和呼应
        float poleGlow = 1.0 + 0.22 * smoothstep(0.3, -0.95, p.y);

        vec3 warmGold = vec3(0.96, 0.85, 0.58);
        vec3 creamCore = vec3(1.0, 0.94, 0.78);
        vec3 col = mix(warmGold, creamCore, mainRing * 0.45);

        // 外边界严格平滑归零，确保无正方形裁剪痕迹
        float edgeGuard = smoothstep(1.0, 0.92, r);
        float alpha = (mainRing * 0.44 + softAura * 0.32) * organic * poleGlow * edgeGuard * uOpacity;

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.48));
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });

  const expandRingMesh = new THREE.Mesh(expandRingGeo, expandRingMat);
  expandRingMesh.renderOrder = 3;
  expandRingGroup.add(expandRingMesh);

  // 附着在光环圆周上的 72 颗极细腻淡金微星尘（仅沿圆周分布，内部干干净净）
  const orbSparkCount = 72;
  const orbSparkPos = new Float32Array(orbSparkCount * 3);
  const orbSparkSize = new Float32Array(orbSparkCount);
  const orbSparkPhase = new Float32Array(orbSparkCount);
  for (let i = 0; i < orbSparkCount; i++) {
    const theta = (i / orbSparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
    const rad = 0.77 + Math.random() * 0.07;
    orbSparkPos[i * 3] = Math.cos(theta) * rad;
    orbSparkPos[i * 3 + 1] = Math.sin(theta) * rad;
    orbSparkPos[i * 3 + 2] = (Math.random() - 0.5) * 0.04;
    orbSparkSize[i] = lerp(3.5, 9.5, Math.random());
    orbSparkPhase[i] = Math.random() * Math.PI * 2;
  }
  const orbSparkGeo = new THREE.BufferGeometry();
  orbSparkGeo.setAttribute('position', new THREE.BufferAttribute(orbSparkPos, 3));
  orbSparkGeo.setAttribute('aSize', new THREE.BufferAttribute(orbSparkSize, 1));
  orbSparkGeo.setAttribute('aPhase', new THREE.BufferAttribute(orbSparkPhase, 1));

  const orbSparkUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uPixelRatio: { value: renderer.getPixelRatio() }
  };
  const orbSparkMat = new THREE.ShaderMaterial({
    uniforms: orbSparkUniforms,
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      varying float vTwinkle;
      uniform float uTime;
      uniform float uPixelRatio;
      void main() {
        vTwinkle = 0.45 + 0.55 * sin(uTime * 5.2 + aPhase * 3.0);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * uPixelRatio * (13.0 / max(1.0, -mvPosition.z));
      }
    `,
    fragmentShader: `
      varying float vTwinkle;
      uniform float uOpacity;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float glow = exp(-d * d * 24.0);
        gl_FragColor = vec4(1.0, 0.92, 0.72, glow * vTwinkle * uOpacity * 0.52);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending
  });
  const orbSparkPoints = new THREE.Points(orbSparkGeo, orbSparkMat);
  orbSparkPoints.renderOrder = 4;
  expandRingGroup.add(orbSparkPoints);

  // 光环展开动画（轻快利落，约 0.95 秒从树心顺滑扩张掠过整棵树后自然消融）
  const sphereWave = {
    active: false,
    progress: 0,
    duration: 0.95,
    direction: 1,
    lastTriggerTime: -10
  };

  function triggerExpandSphereWave(direction = 1, force = false) {
    const now = performance.now() * 0.001;
    if (!force && now - sphereWave.lastTriggerTime < 0.6) return;
    sphereWave.lastTriggerTime = now;
    sphereWave.active = true;
    sphereWave.progress = 0;
    sphereWave.direction = direction;
    sphereWave.duration = direction > 0 ? 0.95 : 0.68;
    expandRingGroup.visible = true;
  }

  function updateExpandSphereWave(dt, time) {
    if (!sphereWave.active) {
      expandRingGroup.visible = false;
      return;
    }

    sphereWave.progress += dt / sphereWave.duration;
    if (sphereWave.progress >= 1) {
      sphereWave.active = false;
      sphereWave.progress = 1;
      expandRingGroup.visible = false;
      return;
    }

    const p = clamp(sphereWave.progress, 0, 1);
    expandRingUniforms.uTime.value = time;
    orbSparkUniforms.uTime.value = time;

    let radius, opacity;
    if (sphereWave.direction > 0) {
      const easeOut = 1 - Math.pow(1 - p, 2.8);
      radius = lerp(1.9, 6.9, easeOut);
      const fadeIn = smoothstep(0.0, 0.16, p);
      const fadeOut = 1 - smoothstep(0.45, 1.0, p);
      opacity = fadeIn * fadeOut * 0.92;
    } else {
      const easeInOut = p * p * (3 - 2 * p);
      radius = lerp(5.8, 1.6, easeInOut);
      const fadeIn = smoothstep(0.0, 0.2, p);
      const fadeOut = 1 - smoothstep(0.55, 1.0, p);
      opacity = fadeIn * fadeOut * 0.55;
    }

    // 始终正对相机，呈现自然流畅的光学圆形光环
    expandRingGroup.quaternion.copy(camera.quaternion);
    expandRingGroup.scale.setScalar(radius);
    expandRingUniforms.uOpacity.value = opacity;
    orbSparkUniforms.uOpacity.value = opacity;
  }

  setTimeout(() => {
    if (state.mode === APP_MODE.NORMAL && state.baseExpand > 0.5) {
      triggerExpandSphereWave(1, true);
    }
  }, 140);

  /* ==================== 8. 电影级真实丝绒/绸缎礼带系统（自定义 GLSL 织物着色器） ==================== */
  const RIBBON_SEGMENTS = 210;
  const RIBBON_CROSS = 5; // 横截面 5 顶点，形成微微拱起的真实布料弧面

  // 自定义各向异性丝绸/丝绒礼带着色器（呈现丝绒暗褶、缎面流光高光、金线锁边、柔羽化丝带尾端）
  function createSilkRibbonMaterial(opts) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBaseColor: { value: new THREE.Color(opts.baseColor) },
        uShadowColor: { value: new THREE.Color(opts.shadowColor) },
        uSheenColor: { value: new THREE.Color(opts.sheenColor) },
        uTrimColor: { value: new THREE.Color(opts.trimColor) },
        uFogColor: { value: new THREE.Color(0x0d2922) },
        uKeyLightDir: { value: new THREE.Vector3(0.45, 0.65, 0.62).normalize() },
        uRimLightDir: { value: new THREE.Vector3(-0.55, 0.38, -0.74).normalize() },
        uOpacity: { value: opts.opacity ?? 0.96 }
      },
      vertexShader: `
        attribute vec3 aTangent;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec3 vWorldTangent;

        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vWorldTangent = normalize(mat3(modelMatrix) * aTangent);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec3 vWorldTangent;

        uniform float uTime;
        uniform vec3 uBaseColor;
        uniform vec3 uShadowColor;
        uniform vec3 uSheenColor;
        uniform vec3 uTrimColor;
        uniform vec3 uFogColor;
        uniform vec3 uKeyLightDir;
        uniform vec3 uRimLightDir;
        uniform float uOpacity;

        void main() {
          vec3 N = normalize(vWorldNormal);
          if (!gl_FrontFacing) N = -N;
          vec3 T = normalize(vWorldTangent);
          vec3 V = normalize(cameraPosition - vWorldPos);

          // 1. 柔和双面漫反射（来自主光源与圣诞树中心暖光源）
          vec3 treeLightVec = vec3(0.0, 0.4, 0.0) - vWorldPos;
          float treeDist = length(treeLightVec);
          vec3 Ltree = treeLightVec / max(0.001, treeDist);
          float treeAtten = 1.0 / (1.0 + 0.055 * treeDist * treeDist);

          float ndlKey = dot(N, uKeyLightDir) * 0.5 + 0.5;
          float ndlTree = max(dot(N, Ltree), 0.0) * 0.65 + 0.35;
          float wrapDiffuse = clamp(ndlKey * 0.72 + ndlTree * treeAtten * 1.15, 0.0, 1.0);

          // 2. Kajiya-Kay 各向异性丝绸纤维缎面高光（丝带随曲线弯曲时自然流淌柔光）
          vec3 Hkey = normalize(uKeyLightDir + V);
          float tdH1 = dot(T, Hkey);
          float sinTH1 = sqrt(max(0.0, 1.0 - tdH1 * tdH1));
          float anisoKey = pow(sinTH1, 14.0) * (0.45 + 0.55 * max(dot(N, uKeyLightDir), 0.0));

          vec3 Htree = normalize(Ltree + V);
          float tdH2 = dot(T, Htree);
          float sinTH2 = sqrt(max(0.0, 1.0 - tdH2 * tdH2));
          float anisoTree = pow(sinTH2, 10.0) * treeAtten * 1.15;

          // 3. 丝绒菲涅耳边缘柔光（丝绒折转处呈现丝滑的绒面光泽）
          float ndv = abs(dot(N, V));
          float velvetFresnel = pow(1.0 - ndv, 2.15);

          // 4. 细腻织物微纹理与布料轻微明暗褶皱
          float weave = sin(vUv.y * 108.0) * 0.025 + sin(vUv.x * 340.0 + vUv.y * 6.0) * 0.018;
          float foldWave = 0.92 + 0.08 * sin(vUv.x * 26.0 - uTime * 0.8 + vUv.y * 3.14);

          // 5. 礼带两侧精致金丝锁边（像真实高级圣诞礼带一样有细金边！）
          float edgeDist = min(vUv.y, 1.0 - vUv.y);
          float trimMask = smoothstep(0.115, 0.068, edgeDist) * smoothstep(0.015, 0.048, edgeDist);
          float outerSoft = smoothstep(0.0, 0.045, edgeDist);

          // 合成真实丝绒/绸缎色彩（暗褶深沉、受光面温润、转折处流光）
          vec3 fabricCol = mix(uShadowColor, uBaseColor, smoothstep(0.12, 0.88, wrapDiffuse));
          fabricCol *= foldWave;
          fabricCol += weave;
          fabricCol += uSheenColor * (anisoKey * 0.46 + anisoTree * 0.52);
          fabricCol += mix(uSheenColor, vec3(1.0, 0.88, 0.65), 0.45) * velvetFresnel * 0.34;
          // 叠加精致金线织边
          fabricCol = mix(fabricCol, uTrimColor * (0.78 + 0.55 * anisoKey + 0.4 * velvetFresnel), trimMask * 0.82);

          // 6. 空间深度空气感：绕到圣诞树后方的礼带柔和融入深绿冬雾，强化前景层次
          float depthFog = smoothstep(10.5, 22.0, length(cameraPosition - vWorldPos));
          fabricCol = mix(fabricCol, uFogColor * 1.15, depthFog * 0.42);

          // 7. 丝带首尾自然渐隐羽化，绝不生硬截断
          float endFade = smoothstep(0.0, 0.065, vUv.x) * smoothstep(1.0, 0.925, vUv.x);
          float finalAlpha = uOpacity * endFade * outerSoft * (1.0 - depthFog * 0.16);

          gl_FragColor = vec4(fabricCol, finalAlpha);
        }
      `,
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide
    });
  }

  // 4 条主环绕丝绒/香槟绸缎礼带（舒展优雅、带真实空气扭转波纹，复刻参考图）
  const silkRibbonSpecs = [
    {
      // 主酒红丝绒礼带（暗褶深酒红 → 受光面复古圣诞红 → 暖金锁边）
      baseColor: 0xa61f26,
      shadowColor: 0x3b070a,
      sheenColor: 0xf48d7e,
      trimColor: 0xe8be6a,
      widthGathered: 0.145,
      widthExpanded: 0.25,
      turns: 3.1,
      phase: 0.15,
      expandScale: 2.75,
      ellipX: 1.18,
      ellipZ: 0.86,
      yOffset: 0.08,
      waveAmp: 0.36,
      twistFreq: 5.5,
      twistAmp: 0.72,
      tiltX: 0.12,
      tiltZ: -0.07
    },
    {
      // 温润香槟米金缎带（暗褶暖古铜 → 受光面丝滑香槟 → 鎏金边）
      baseColor: 0xdcc398,
      shadowColor: 0x6b5133,
      sheenColor: 0xfff5dc,
      trimColor: 0xf6d88b,
      widthGathered: 0.135,
      widthExpanded: 0.23,
      turns: 2.85,
      phase: Math.PI * 0.78,
      expandScale: 3.05,
      ellipX: 1.22,
      ellipZ: 0.88,
      yOffset: 0.14,
      waveAmp: 0.42,
      twistFreq: 4.8,
      twistAmp: 0.68,
      tiltX: -0.1,
      tiltZ: 0.08
    },
    {
      // 柔金细缎带
      baseColor: 0xd8aa58,
      shadowColor: 0x5c3f14,
      sheenColor: 0xfff2c4,
      trimColor: 0xffe4a0,
      widthGathered: 0.082,
      widthExpanded: 0.13,
      turns: 3.4,
      phase: Math.PI * 1.38,
      expandScale: 2.45,
      ellipX: 1.12,
      ellipZ: 0.92,
      yOffset: -0.12,
      waveAmp: 0.3,
      twistFreq: 6.2,
      twistAmp: 0.85,
      tiltX: 0.07,
      tiltZ: 0.11
    },
    {
      // 外圈飘逸红丝绒长飘带
      baseColor: 0x941a22,
      shadowColor: 0x330508,
      sheenColor: 0xed8276,
      trimColor: 0xdfb15a,
      widthGathered: 0.095,
      widthExpanded: 0.175,
      turns: 2.45,
      phase: Math.PI * 1.85,
      expandScale: 3.35,
      ellipX: 1.26,
      ellipZ: 0.84,
      yOffset: -0.22,
      waveAmp: 0.46,
      twistFreq: 4.4,
      twistAmp: 0.78,
      tiltX: -0.13,
      tiltZ: -0.09
    }
  ];

  function evalSilkRibbonPoint(spec, t, expand, time, outVec) {
    const treeR = getTreeRadius(t) + 0.16;
    const env = Math.sin(t * Math.PI * 0.92 + 0.1);
    const organicWave = 0.34 * Math.sin(t * 7.8 + time * 0.65 + spec.phase);
    const orbitR = (2.05 + env * 1.65) * (spec.expandScale / 2.75) + organicWave;
    const r = lerp(treeR, orbitR, expand);

    const turns = lerp(spec.turns, spec.turns * 0.74, expand);
    const angle = spec.phase + t * Math.PI * 2 * turns;

    let y = lerp(
      TREE_BOTTOM_Y + 0.25 + t * (TREE_HEIGHT - 0.55),
      -2.25 + t * 5.25 + spec.yOffset + Math.sin(t * Math.PI * 3.6 + time * 0.75 + spec.phase) * spec.waveAmp,
      expand
    );

    // 展开态带舒展宽屏椭圆比例（左右更飘逸舒展，复刻参考图横向视觉张力）
    const ex = lerp(1.0, spec.ellipX, expand);
    const ez = lerp(1.0, spec.ellipZ, expand);
    let x = Math.cos(angle) * r * ex;
    let z = Math.sin(angle) * r * ez;

    const tx = spec.tiltX * expand;
    const tz = spec.tiltZ * expand;
    const y1 = y * Math.cos(tx) - z * Math.sin(tx);
    const z1 = y * Math.sin(tx) + z * Math.cos(tx);
    const x2 = x * Math.cos(tz) - y1 * Math.sin(tz);
    const y2 = x * Math.sin(tz) + y1 * Math.cos(tz);

    outVec.set(x2, y2, z1);
    return outVec;
  }

  function createDynamicRibbonMesh(spec, material, parentGroup) {
    const vertCount = (RIBBON_SEGMENTS + 1) * RIBBON_CROSS;
    const positions = new Float32Array(vertCount * 3);
    const normals = new Float32Array(vertCount * 3);
    const tangents = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices = [];

    for (let i = 0; i <= RIBBON_SEGMENTS; i++) {
      const u = i / RIBBON_SEGMENTS;
      for (let j = 0; j < RIBBON_CROSS; j++) {
        const idx = i * RIBBON_CROSS + j;
        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = j / (RIBBON_CROSS - 1);
      }
    }

    for (let i = 0; i < RIBBON_SEGMENTS; i++) {
      for (let j = 0; j < RIBBON_CROSS - 1; j++) {
        const a = i * RIBBON_CROSS + j;
        const b = a + 1;
        const c = (i + 1) * RIBBON_CROSS + j;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('aTangent', new THREE.BufferAttribute(tangents, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);

    const mesh = new THREE.Mesh(geo, material);
    parentGroup.add(mesh);
    return { spec, geo, mat: material, mesh };
  }

  const silkRibbons = silkRibbonSpecs.map((spec) =>
    createDynamicRibbonMesh(spec, createSilkRibbonMaterial(spec), worldPivot)
  );

  // 2 条极细腻的发光金纱流光带（伴随丝绒礼带在树身周围轻柔流淌，还原参考图里的金色光丝）
  const glowStreamSpecs = [
    { turns: 3.3, phase: 0.9, expandScale: 2.55, ellipX: 1.15, ellipZ: 0.9, yOffset: 0.2, waveAmp: 0.34, width: 0.085, color: 0xffe29c },
    { turns: 2.7, phase: 3.9, expandScale: 2.95, ellipX: 1.2, ellipZ: 0.85, yOffset: -0.15, waveAmp: 0.4, width: 0.075, color: 0xffd178 }
  ];

  function createGlowStreamMaterial(hexColor) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(hexColor) }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform vec3 uColor;
        void main() {
          float center = 1.0 - abs(vUv.y - 0.5) * 2.0;
          float core = pow(max(0.0, center), 2.4);
          float pulse = 0.65 + 0.35 * sin(vUv.x * 18.0 - uTime * 2.4);
          float ends = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          gl_FragColor = vec4(uColor * (1.05 + core * 0.45), core * pulse * ends * 0.52);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
  }

  const glowStreams = glowStreamSpecs.map((spec) =>
    createDynamicRibbonMesh(
      { ...spec, widthGathered: spec.width * 0.7, widthExpanded: spec.width * 1.25, twistFreq: 3.0, twistAmp: 0.35, tiltX: 0.08, tiltZ: -0.05 },
      createGlowStreamMaterial(spec.color),
      worldPivot
    )
  );

  // 画面前景四角飘逸丝带点缀（还原参考图左上角红绒带、右上角香槟带、右下角红绒飘带）
  const cornerRibbonConfigs = [
    {
      // 左上角斜向飘逸红丝绒礼带
      baseColor: 0xa41e25, shadowColor: 0x3b070a, sheenColor: 0xf48c7d, trimColor: 0xe6bb66,
      p0: new THREE.Vector3(-9.2, 4.9, 2.2),
      p1: new THREE.Vector3(-6.2, 3.6, 2.8),
      p2: new THREE.Vector3(-4.2, 4.7, 1.8),
      p3: new THREE.Vector3(-2.6, 5.4, 1.2),
      width: 0.25, phase: 0.4
    },
    {
      // 右上角飘逸香槟丝缎礼带
      baseColor: 0xdcc49a, shadowColor: 0x694f32, sheenColor: 0xfff5dc, trimColor: 0xf5d68a,
      p0: new THREE.Vector3(3.6, 5.5, 1.4),
      p1: new THREE.Vector3(6.0, 4.1, 2.2),
      p2: new THREE.Vector3(7.4, 2.7, 2.7),
      p3: new THREE.Vector3(9.4, 1.4, 2.2),
      width: 0.22, phase: 2.1
    },
    {
      // 右下角前景舒展红丝绒礼带
      baseColor: 0x9e1b22, shadowColor: 0x360609, sheenColor: 0xf08578, trimColor: 0xe2b660,
      p0: new THREE.Vector3(2.8, -4.6, 3.2),
      p1: new THREE.Vector3(4.9, -3.1, 3.8),
      p2: new THREE.Vector3(6.9, -2.5, 3.4),
      p3: new THREE.Vector3(9.6, -2.3, 2.4),
      width: 0.26, phase: 4.2
    }
  ];

  const cornerRibbons = cornerRibbonConfigs.map((cfg) => {
    const mat = createSilkRibbonMaterial({ ...cfg, opacity: 0.9 });
    return createDynamicRibbonMesh(cfg, mat, scene);
  });

  const _pCurr = new THREE.Vector3();
  const _pNext = new THREE.Vector3();
  const _tan = new THREE.Vector3();
  const _rad = new THREE.Vector3();
  const _side = new THREE.Vector3();
  const _norm = new THREE.Vector3();
  const _sideTw = new THREE.Vector3();
  const _normTw = new THREE.Vector3();

  function updateRibbonGeometryFromEvaluator(ribbonObj, evalFn, halfWidth, twistFreq, twistAmp, time) {
    const { geo } = ribbonObj;
    const posAttr = geo.attributes.position;
    const normAttr = geo.attributes.normal;
    const tanAttr = geo.attributes.aTangent;

    for (let i = 0; i <= RIBBON_SEGMENTS; i++) {
      const t = i / RIBBON_SEGMENTS;
      evalFn(t, _pCurr);
      if (i < RIBBON_SEGMENTS) {
        evalFn(Math.min(1, t + 0.004), _pNext);
        _tan.subVectors(_pNext, _pCurr).normalize();
      } else {
        evalFn(Math.max(0, t - 0.004), _pNext);
        _tan.subVectors(_pCurr, _pNext).normalize();
      }

      // 两端柔滑收尖如飘逸书法丝尾
      const taper = Math.sin(t * Math.PI);
      const w = halfWidth * (0.08 + 0.92 * Math.pow(taper, 0.58));

      _rad.set(_pCurr.x, 0.42, _pCurr.z).normalize();
      _side.crossVectors(_tan, _rad).normalize();
      if (_side.lengthSq() < 0.001) _side.set(0, 1, 0);
      _norm.crossVectors(_side, _tan).normalize();

      // 真实空气浮力下的丝带自然翻折扭转（告别死板硬塑料扁条）
      const twistAng = Math.sin(t * twistFreq * Math.PI + time * 0.55 + (ribbonObj.spec.phase || 0)) * twistAmp;
      const cs = Math.cos(twistAng);
      const sn = Math.sin(twistAng);
      _sideTw.copy(_side).multiplyScalar(cs).addScaledVector(_norm, sn);
      _normTw.copy(_norm).multiplyScalar(cs).addScaledVector(_side, -sn);

      // 横截面 5 顶点微弧拱起，使织物高光自然流动
      for (let j = 0; j < RIBBON_CROSS; j++) {
        const s = (j / (RIBBON_CROSS - 1)) * 2 - 1; // -1 ~ 1
        const cup = (1 - s * s) * w * 0.16;
        const vIdx = i * RIBBON_CROSS + j;

        const px = _pCurr.x + _sideTw.x * (s * w) + _normTw.x * cup;
        const py = _pCurr.y + _sideTw.y * (s * w) + _normTw.y * cup;
        const pz = _pCurr.z + _sideTw.z * (s * w) + _normTw.z * cup;
        posAttr.setXYZ(vIdx, px, py, pz);

        // 微弧法线偏移，呈现柔和丝绸卷边光影
        const nx = _normTw.x - _sideTw.x * (s * 0.28);
        const ny = _normTw.y - _sideTw.y * (s * 0.28);
        const nz = _normTw.z - _sideTw.z * (s * 0.28);
        const nl = Math.hypot(nx, ny, nz) || 1;
        normAttr.setXYZ(vIdx, nx / nl, ny / nl, nz / nl);
        tanAttr.setXYZ(vIdx, _tan.x, _tan.y, _tan.z);
      }
    }

    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
    tanAttr.needsUpdate = true;
  }

  function updateAllRibbons(expand, time) {
    const expClamped = clamp(expand, 0, 1.2);

    // 更新 4 条主丝绒/香槟丝带
    for (let i = 0; i < silkRibbons.length; i++) {
      const rObj = silkRibbons[i];
      const spec = rObj.spec;
      rObj.mat.uniforms.uTime.value = time;
      const halfW = lerp(spec.widthGathered, spec.widthExpanded, expClamped) * 0.5;
      const twAmp = lerp(0.18, spec.twistAmp, clamp(expand, 0, 1));
      updateRibbonGeometryFromEvaluator(
        rObj,
        (t, out) => evalSilkRibbonPoint(spec, t, expand, time, out),
        halfW,
        spec.twistFreq,
        twAmp,
        time
      );
    }

    // 更新 2 条发光金纱流光丝带
    for (let i = 0; i < glowStreams.length; i++) {
      const gObj = glowStreams[i];
      const spec = gObj.spec;
      gObj.mat.uniforms.uTime.value = time;
      const halfW = lerp(spec.widthGathered, spec.widthExpanded, expClamped) * 0.5;
      updateRibbonGeometryFromEvaluator(
        gObj,
        (t, out) => evalSilkRibbonPoint(spec, t, expand, time, out),
        halfW,
        spec.twistFreq,
        0.35,
        time
      );
    }

    // 更新前景四角装饰飘带（仅在展开态柔美浮现，收拢归位时淡隐退场）
    const cornerAlpha = smoothstep(0.18, 0.85, expand) * 0.9;
    for (let i = 0; i < cornerRibbons.length; i++) {
      const cObj = cornerRibbons[i];
      const cfg = cObj.spec;
      cObj.mat.uniforms.uTime.value = time;
      cObj.mat.uniforms.uOpacity.value = cornerAlpha;
      cObj.mesh.visible = cornerAlpha > 0.02;
      if (!cObj.mesh.visible) continue;

      const sway = Math.sin(time * 0.8 + cfg.phase) * 0.22;
      updateRibbonGeometryFromEvaluator(
        cObj,
        (t, out) => {
          const inv = 1 - t;
          const b0 = inv * inv * inv;
          const b1 = 3 * inv * inv * t;
          const b2 = 3 * inv * t * t;
          const b3 = t * t * t;
          out.set(
            b0 * cfg.p0.x + b1 * cfg.p1.x + b2 * cfg.p2.x + b3 * cfg.p3.x,
            b0 * cfg.p0.y + b1 * (cfg.p1.y + sway) + b2 * (cfg.p2.y - sway * 0.7) + b3 * cfg.p3.y,
            b0 * cfg.p0.z + b1 * cfg.p1.z + b2 * cfg.p2.z + b3 * cfg.p3.z
          );
          return out;
        },
        cfg.width * 0.5,
        2.6,
        0.58,
        time
      );
    }
  }

  // 伴随丝带的 540 颗闪烁流光金粉
  const trailCount = 540;
  const trailPositions = new Float32Array(trailCount * 3);
  const trailSizes = new Float32Array(trailCount);
  const trailPhases = new Float32Array(trailCount);
  const trailMeta = [];
  for (let i = 0; i < trailCount; i++) {
    trailMeta.push({
      ribbonIdx: i % silkRibbonSpecs.length,
      baseT: Math.random(),
      speed: 0.014 + Math.random() * 0.024,
      offsetR: (Math.random() - 0.5) * 0.36,
      offsetY: (Math.random() - 0.5) * 0.32
    });
    trailSizes[i] = lerp(5, 16, Math.random());
    trailPhases[i] = Math.random() * Math.PI * 2;
  }

  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  trailGeo.setAttribute('aSize', new THREE.BufferAttribute(trailSizes, 1));
  trailGeo.setAttribute('aPhase', new THREE.BufferAttribute(trailPhases, 1));

  const trailUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: renderer.getPixelRatio() }
  };

  const trailMat = new THREE.ShaderMaterial({
    uniforms: trailUniforms,
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      varying float vAlpha;
      uniform float uTime;
      uniform float uPixelRatio;
      void main() {
        vAlpha = 0.42 + 0.58 * sin(uTime * 2.6 + aPhase * 4.0);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * uPixelRatio * (13.0 / max(1.0, -mvPosition.z));
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float glow = exp(-d * d * 20.0);
        gl_FragColor = vec4(1.0, 0.90, 0.64, glow * vAlpha * 0.85);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  worldPivot.add(new THREE.Points(trailGeo, trailMat));

  const _tmpTrailVec = new THREE.Vector3();
  function updateRibbonTrails(expand, time) {
    const pos = trailGeo.attributes.position;
    for (let i = 0; i < trailCount; i++) {
      const m = trailMeta[i];
      const t = (m.baseT + time * m.speed) % 1;
      evalSilkRibbonPoint(silkRibbonSpecs[m.ribbonIdx], t, expand, time, _tmpTrailVec);
      pos.setXYZ(
        i,
        _tmpTrailVec.x + Math.cos(m.baseT * 20 + time) * m.offsetR,
        _tmpTrailVec.y + m.offsetY,
        _tmpTrailVec.z + Math.sin(m.baseT * 20 + time) * m.offsetR
      );
    }
    pos.needsUpdate = true;
  }

  /* ==================== 9. 12 张 3D 拍立得照片卡片（自然纸质光影） ==================== */
  const photoGroup = new THREE.Group();
  worldPivot.add(photoGroup);

  const polaroidBackTex = createPolaroidBackTexture();
  const cardGeo = new THREE.PlaneGeometry(1.42, 1.21);
  const hoverHaloGeo = new THREE.PlaneGeometry(1.66, 1.44);
  const hoverHaloTex = createRadialGlowTexture(
    'rgba(255, 224, 145, 0.72)',
    'rgba(255, 206, 110, 0.24)',
    'rgba(255, 195, 90, 0)',
    128
  );

  const photoCards = PHOTO_ITEMS.map((item, idx) => {
    const holder = new THREE.Group();
    const frontTex = createPolaroidTexture(item, null);

    const frontMat = new THREE.MeshStandardMaterial({
      map: frontTex,
      roughness: 0.76,
      metalness: 0.02,
      envMapIntensity: 0.55,
      emissive: 0x241e15,
      emissiveIntensity: 0.14
    });
    const backMat = new THREE.MeshStandardMaterial({
      map: polaroidBackTex,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.35
    });

    const frontMesh = new THREE.Mesh(cardGeo, frontMat);
    frontMesh.position.z = 0.008;
    frontMesh.userData = { interactType: 'photo', index: idx };

    const backMesh = new THREE.Mesh(cardGeo, backMat);
    backMesh.rotation.y = Math.PI;
    backMesh.position.z = -0.008;
    backMesh.userData = { interactType: 'photo', index: idx };

    const haloMat = new THREE.MeshBasicMaterial({
      map: hoverHaloTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    const haloMesh = new THREE.Mesh(hoverHaloGeo, haloMat);
    haloMesh.position.z = -0.015;

    holder.add(frontMesh, backMesh, haloMesh);
    photoGroup.add(holder);

    // 分布参数：展开态优雅舒展在圣诞树左右两翼的丝带群中（复刻参考图横向构图）
    const t = 0.14 + (idx / (PHOTO_ITEMS.length - 1)) * 0.74;
    const baseAngle = idx * 2.18 + 0.35;
    const treeR = getTreeRadius(t) + 0.32;
    const orbitR = 3.55 + (idx % 3) * 0.98 + Math.sin(idx * 1.5) * 0.36;
    const orbitY = lerp(-1.95, 2.45, t) + Math.cos(idx * 2.2) * 0.32;

    const cardObj = {
      item,
      index: idx,
      holder,
      frontMesh,
      backMesh,
      frontMat,
      haloMat,
      t,
      baseAngle,
      treePos: new THREE.Vector3(Math.cos(baseAngle) * treeR, TREE_BOTTOM_Y + t * TREE_HEIGHT, Math.sin(baseAngle) * treeR),
      orbitR,
      orbitY,
      tiltZ: (idx % 2 === 0 ? 1 : -1) * (0.055 + (idx % 3) * 0.045),
      bobPhase: idx * 0.85,
      hoverMix: 0,
      currentScale: 1
    };

    if (item.src) loadPhotoIntoCard(cardObj, item.src);
    return cardObj;
  });

  function loadPhotoIntoCard(cardObj, src) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const tex = createPolaroidTexture(cardObj.item, img);
      if (cardObj.frontMat.map) cardObj.frontMat.map.dispose();
      cardObj.frontMat.map = tex;
      cardObj.frontMat.needsUpdate = true;
      cardObj.item._loadedImg = img;
    };
    img.src = src;
  }

  function updatePhotoCards(expand, time, dt) {
    const targetQuat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const exp = clamp(expand, 0, 1.15);

    for (let i = 0; i < photoCards.length; i++) {
      const card = photoCards[i];
      const isHovered = state.hoveredType === 'photo' && state.hoveredIndex === i && state.mode === APP_MODE.NORMAL;
      const isFocused = state.mode === APP_MODE.PHOTO && state.activePhotoIndex === i;

      card.hoverMix = lerp(card.hoverMix, isHovered ? 1 : 0, Math.min(1, dt * 10));

      const expAngle = card.baseAngle + Math.sin(time * 0.3 + card.bobPhase) * 0.04;
      const expR = card.orbitR * (0.88 + 0.14 * expand);
      const bobY = Math.sin(time * 1.1 + card.bobPhase) * 0.12 * expand;

      // 展开态采用略宽的椭圆环绕轨道，左右两翼构图更有呼吸感
      const ox = Math.cos(expAngle) * expR * 1.18;
      const oy = card.orbitY + bobY;
      const oz = Math.sin(expAngle) * expR * 0.86;

      const px = lerp(card.treePos.x, ox, exp);
      const py = lerp(card.treePos.y, oy, exp);
      const pz = lerp(card.treePos.z, oz, exp);
      card.holder.position.set(px, py, pz);

      const outwardYaw = Math.atan2(px, pz);
      const slopeTiltX = lerp(-0.22, -0.03, clamp(expand, 0, 1));
      const gentleRollZ = card.tiltZ + Math.sin(time * 0.85 + card.bobPhase) * 0.025 * expand;
      euler.set(slopeTiltX, outwardYaw, gentleRollZ, 'YXZ');
      targetQuat.setFromEuler(euler);

      if (expand > 0.2) {
        const faceCamQuat = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(0, -state.treeAngle, gentleRollZ, 'YXZ')
        );
        targetQuat.slerp(faceCamQuat, 0.48 * smoothstep(0.2, 1.0, expand));
      }
      card.holder.quaternion.copy(targetQuat);

      const baseScale = lerp(0.56, 0.96, clamp(expand, 0, 1));
      const targetScale = isFocused ? 0.001 : baseScale * (1 + 0.15 * card.hoverMix);
      card.currentScale = lerp(card.currentScale, targetScale, Math.min(1, dt * 11));
      card.holder.scale.setScalar(card.currentScale);

      card.haloMat.opacity = card.hoverMix * 0.85;
      card.frontMat.emissiveIntensity = 0.14 + card.hoverMix * 0.24;
    }
  }

  /* ==================== 10. 10 个写实亚光纸纹 + 金属丝缎礼盒 & 外围微挂饰 ==================== */
  const giftGroup = new THREE.Group();
  worldPivot.add(giftGroup);

  const goldRibbonTex = createBrushedRibbonTexture('#c9953e', '#f7df9d');
  const redRibbonTex = createBrushedRibbonTexture('#8c1820', '#d6444a');
  const champagneRibbonTex = createBrushedRibbonTexture('#cbb288', '#faecd0');

  const giftPalettes = [
    { body: '#8f1b22', dark: '#4d0a0f', lid: '#a32128', lidDark: '#691218', ribTex: goldRibbonTex, ribTint: 0xf4d282 },
    { body: '#144433', dark: '#09241a', lid: '#1c5641', lidDark: '#0f3326', ribTex: champagneRibbonTex, ribTint: 0xf2dfc0 },
    { body: '#751820', dark: '#3e090e', lid: '#8c2029', lidDark: '#571117', ribTex: goldRibbonTex, ribTint: 0xebc26b },
    { body: '#ddd2be', dark: '#aba08b', lid: '#ebe2d0', lidDark: '#c4b9a4', ribTex: redRibbonTex, ribTint: 0xc22b31 },
    { body: '#194d39', dark: '#0b291d', lid: '#216149', lidDark: '#123a2b', ribTex: goldRibbonTex, ribTint: 0xefc976 },
    { body: '#9e2128', dark: '#540d11', lid: '#b32830', lidDark: '#75161b', ribTex: champagneRibbonTex, ribTint: 0xf7e6c4 }
  ];

  // 为每个色系缓存纹理，既高质量又省内存
  const cachedPaletteMats = giftPalettes.map((p) => {
    const bodyTex = createPaperWrapTexture(p.body, p.dark, true);
    const lidTex = createPaperWrapTexture(p.lid, p.lidDark, false);
    return {
      bodyMat: new THREE.MeshStandardMaterial({
        map: bodyTex,
        roughness: 0.78,
        metalness: 0.04,
        envMapIntensity: 0.72
      }),
      lidMat: new THREE.MeshStandardMaterial({
        map: lidTex,
        roughness: 0.72,
        metalness: 0.06,
        envMapIntensity: 0.82
      }),
      ribMat: new THREE.MeshStandardMaterial({
        map: p.ribTex,
        color: p.ribTint,
        roughness: 0.28,
        metalness: 0.72,
        envMapIntensity: 1.45
      })
    };
  });

  function createRefinedGiftBoxMesh(paletteIdx, w, h, d, index) {
    const group = new THREE.Group();
    const baseMats = cachedPaletteMats[paletteIdx];
    const bodyMat = baseMats.bodyMat.clone();
    const lidMat = baseMats.lidMat.clone();
    const ribMat = baseMats.ribMat;

    const bodyH = h * 0.76;
    const lidH = h * 0.25;

    // 盒身
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, d), bodyMat);
    body.position.y = bodyH / 2 - h / 2;
    group.add(body);

    // 微微外凸的盒盖（下沿形成真实立体阴影缝隙）
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 1.065, lidH, d * 1.065), lidMat);
    lid.position.y = bodyH - h / 2 + lidH * 0.44;
    group.add(lid);

    // 精致贴合十字拉丝丝带
    const rW = Math.min(w, d) * 0.16;
    const rib1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.08, h * 1.015, rW), ribMat);
    rib1.position.y = 0.01;
    const rib2 = new THREE.Mesh(new THREE.BoxGeometry(rW, h * 1.015, d * 1.08), ribMat);
    rib2.position.y = 0.01;
    group.add(rib1, rib2);

    // 柔和飘逸的双耳丝绸蝴蝶结 + 两条斜切丝带尾（彻底摆脱塑料甜甜圈感）
    const bowGroup = new THREE.Group();
    bowGroup.position.y = h / 2 + 0.02;

    const loopGeo = new THREE.TorusGeometry(rW * 0.92, rW * 0.18, 12, 24);
    const loop1 = new THREE.Mesh(loopGeo, ribMat);
    loop1.scale.set(1.25, 0.72, 0.42);
    loop1.position.set(-rW * 0.85, rW * 0.46, 0);
    loop1.rotation.set(0.22, 0.35, 0.52);

    const loop2 = new THREE.Mesh(loopGeo, ribMat);
    loop2.scale.set(1.25, 0.72, 0.42);
    loop2.position.set(rW * 0.85, rW * 0.46, 0);
    loop2.rotation.set(-0.22, -0.35, -0.52);

    // 两条垂落的小丝带飘尾
    const tailGeo = new THREE.PlaneGeometry(rW * 0.72, rW * 1.65);
    const tailMat = ribMat.clone();
    tailMat.side = THREE.DoubleSide;
    const tail1 = new THREE.Mesh(tailGeo, tailMat);
    tail1.position.set(-rW * 0.55, rW * 0.05, rW * 0.48);
    tail1.rotation.set(-0.68, 0.25, 0.38);
    const tail2 = new THREE.Mesh(tailGeo, tailMat);
    tail2.position.set(rW * 0.55, rW * 0.05, rW * 0.48);
    tail2.rotation.set(-0.68, -0.25, -0.38);

    const knot = new THREE.Mesh(new THREE.SphereGeometry(rW * 0.34, 12, 10), ribMat);
    knot.scale.set(1.0, 0.78, 0.88);
    knot.position.y = rW * 0.2;

    bowGroup.add(loop1, loop2, tail1, tail2, knot);
    group.add(bowGroup);

    // 悬停柔光
    const glowSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: hoverHaloTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    glowSprite.scale.set(w * 2.5, h * 2.5, 1);
    group.add(glowSprite);

    group.traverse((child) => {
      if (child.isMesh) {
        child.userData = { interactType: 'gift', index };
      }
    });

    return { group, bodyMat, lidMat, glowSprite, height: h };
  }

  // 10 个精致礼盒：展开时优雅分布在画面外围边角与上下缘（绝不挡住圣诞树中心！）
  const giftCount = 10;
  const giftBoxes = [];
  const floatGiftSlots = [
    { angle: 0.42,  r: 6.45, y: 2.85 },  // 右上外侧
    { angle: 1.08,  r: 6.10, y: -2.15 }, // 右下前景（复刻参考图右下红金礼盒）
    { angle: 1.82,  r: 6.30, y: 2.75 },  // 左上外侧
    { angle: 2.38,  r: 6.05, y: -1.95 }, // 左下前景
    { angle: 3.02,  r: 6.65, y: 1.15 },  // 左侧外缘
    { angle: 3.68,  r: 6.35, y: 3.25 },  // 顶偏左
    { angle: 4.35,  r: 6.55, y: -1.45 }, // 背后低处
    { angle: 4.95,  r: 6.35, y: 3.15 },  // 顶偏右
    { angle: 5.55,  r: 6.70, y: 0.95 },  // 右侧外缘
    { angle: 6.05,  r: 5.95, y: -2.25 }  // 底部外缘
  ];

  for (let i = 0; i < giftCount; i++) {
    const pIdx = i % cachedPaletteMats.length;
    // 比例更克制精巧（与参考图礼盒视觉大小一致，避免巨大积木感）
    const w = lerp(0.50, 0.72, ((i * 37) % 10) / 10);
    const h = lerp(0.46, 0.72, ((i * 53 + 3) % 10) / 10);
    const d = lerp(0.48, 0.70, ((i * 29 + 7) % 10) / 10);
    const built = createRefinedGiftBoxMesh(pIdx, w, h, d, i);
    giftGroup.add(built.group);

    const baseAngle = (i / giftCount) * Math.PI * 2 + 0.25;
    const baseR = 1.98 + (i % 2) * 0.54;
    const basePos = new THREE.Vector3(
      Math.cos(baseAngle) * baseR,
      FLOOR_Y + h / 2 + 0.02,
      Math.sin(baseAngle) * baseR
    );

    const slot = floatGiftSlots[i];
    const floatPos = new THREE.Vector3(
      Math.cos(slot.angle) * slot.r * 1.16,
      slot.y,
      Math.sin(slot.angle) * slot.r * 0.82
    );

    giftBoxes.push({
      index: i,
      ...built,
      basePos,
      floatPos,
      baseYaw: baseAngle + (i % 2 === 0 ? 0.38 : -0.32),
      bobPhase: i * 1.17,
      rotSpeedX: (i % 2 === 0 ? 1 : -1) * (0.18 + (i % 3) * 0.07),
      rotSpeedZ: (i % 2 === 0 ? -1 : 1) * (0.14 + (i % 2) * 0.09),
      hoverMix: 0,
      scale: 1
    });
  }

  function updateGiftBoxes(expand, time, dt) {
    const exp = clamp(expand, 0, 1.15);
    for (let i = 0; i < giftBoxes.length; i++) {
      const g = giftBoxes[i];
      const isHovered = state.hoveredType === 'gift' && state.hoveredIndex === i && state.mode === APP_MODE.NORMAL;
      g.hoverMix = lerp(g.hoverMix, isHovered ? 1 : 0, Math.min(1, dt * 10));

      const bobY = Math.sin(time * 1.0 + g.bobPhase) * 0.2 * exp;
      const px = lerp(g.basePos.x, g.floatPos.x, exp);
      const py = lerp(g.basePos.y, g.floatPos.y + bobY, exp) + g.hoverMix * 0.14;
      const pz = lerp(g.basePos.z, g.floatPos.z, exp);
      g.group.position.set(px, py, pz);

      g.group.rotation.x = lerp(0, Math.sin(time * g.rotSpeedX + g.bobPhase) * 0.24, exp);
      g.group.rotation.y = g.baseYaw + time * 0.2 * exp;
      g.group.rotation.z = lerp(0, Math.cos(time * g.rotSpeedZ + g.bobPhase) * 0.2, exp);

      const targetScale = 1 + g.hoverMix * 0.18;
      g.scale = lerp(g.scale, targetScale, Math.min(1, dt * 11));
      g.group.scale.setScalar(g.scale);

      g.glowSprite.material.opacity = g.hoverMix * 0.85;
      g.bodyMat.emissive.setHex(g.hoverMix > 0.02 ? 0x3b220c : 0x000000);
      g.bodyMat.emissiveIntensity = g.hoverMix * 0.45;
      g.lidMat.emissive.setHex(g.hoverMix > 0.02 ? 0x3b220c : 0x000000);
      g.lidMat.emissiveIntensity = g.hoverMix * 0.5;
    }
  }

  // 10.2 外围悬浮的精致鎏金五角星与复古金属圣诞圆球（还原参考图边缘灵动氛围）
  const charmGroup = new THREE.Group();
  worldPivot.add(charmGroup);

  const miniBallGeo = new THREE.SphereGeometry(0.085, 16, 14);
  const charmGoldMat = new THREE.MeshStandardMaterial({
    color: 0xe6b550,
    roughness: 0.2,
    metalness: 0.92,
    envMapIntensity: 1.55,
    emissive: 0x452b05,
    emissiveIntensity: 0.26
  });
  const charmRedMat = new THREE.MeshStandardMaterial({
    color: 0xa61920,
    roughness: 0.16,
    metalness: 0.8,
    envMapIntensity: 1.45
  });
  const charmPearlMat = new THREE.MeshStandardMaterial({
    color: 0xf0dfc0,
    roughness: 0.22,
    metalness: 0.65,
    envMapIntensity: 1.3
  });

  const floatingCharms = [];
  for (let i = 0; i < 28; i++) {
    const kind = i % 3;
    const isStar = kind === 0;
    const mesh = new THREE.Mesh(
      isStar ? starGeo : miniBallGeo,
      kind === 0 ? charmGoldMat : kind === 1 ? charmRedMat : charmPearlMat
    );
    const angle = (i / 28) * Math.PI * 2 + (i % 2) * 0.2;
    const t = 0.15 + ((i * 19) % 28) / 36;
    const treeR = getTreeRadius(t) + 0.18;
    const orbitR = 4.6 + (i % 4) * 0.78;
    const orbitY = lerp(-2.2, 3.3, (i % 7) / 6);
    charmGroup.add(mesh);
    floatingCharms.push({
      mesh,
      isStar,
      treePos: new THREE.Vector3(Math.cos(angle) * treeR, TREE_BOTTOM_Y + t * TREE_HEIGHT, Math.sin(angle) * treeR),
      orbitPos: new THREE.Vector3(Math.cos(angle) * orbitR * 1.18, orbitY, Math.sin(angle) * orbitR * 0.86),
      phase: i * 0.9,
      spin: 0.4 + (i % 4) * 0.2
    });
  }

  function updateFloatingCharms(expand, time) {
    const exp = clamp(expand, 0, 1.12);
    for (let i = 0; i < floatingCharms.length; i++) {
      const c = floatingCharms[i];
      const bob = Math.sin(time * 1.3 + c.phase) * 0.16 * exp;
      c.mesh.position.set(
        lerp(c.treePos.x, c.orbitPos.x, exp),
        lerp(c.treePos.y, c.orbitPos.y + bob, exp),
        lerp(c.treePos.z, c.orbitPos.z, exp)
      );
      c.mesh.rotation.y = time * c.spin + c.phase;
      c.mesh.rotation.z = Math.sin(time * 0.9 + c.phase) * 0.3;
      const baseMul = c.isStar ? 0.32 : 1.0;
      c.mesh.scale.setScalar(lerp(0.6, 1.05, exp) * baseMul);
    }
  }

  /* ==================== 11. 漫天柔和雪花与六角冰晶 ==================== */
  const snowCount = 760;
  const snowPos = new Float32Array(snowCount * 3);
  const snowSpeeds = new Float32Array(snowCount);
  const snowPhases = new Float32Array(snowCount);
  const snowSizes = new Float32Array(snowCount);

  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 28;
    snowPos[i * 3 + 1] = (Math.random() - 0.5) * 16;
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * 20;
    snowSpeeds[i] = 0.2 + Math.random() * 0.42;
    snowPhases[i] = Math.random() * Math.PI * 2;
    snowSizes[i] = lerp(3.5, 13.5, Math.random());
  }

  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSizes, 1));
  snowGeo.setAttribute('aPhase', new THREE.BufferAttribute(snowPhases, 1));

  const snowUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: renderer.getPixelRatio() }
  };

  const snowMat = new THREE.ShaderMaterial({
    uniforms: snowUniforms,
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      varying float vAlpha;
      uniform float uTime;
      uniform float uPixelRatio;
      void main() {
        vAlpha = 0.32 + 0.36 * sin(uTime * 1.3 + aPhase);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * uPixelRatio * (13.0 / max(1.0, -mvPosition.z));
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.06, d);
        gl_FragColor = vec4(0.95, 0.94, 0.89, soft * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false
  });
  scene.add(new THREE.Points(snowGeo, snowMat));

  const crystalTex = createSnowflakeTexture(128);
  const crystalFlakes = [];
  for (let i = 0; i < 40; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: crystalTex,
        transparent: true,
        opacity: lerp(0.16, 0.48, Math.random()),
        depthWrite: false
      })
    );
    sp.position.set(
      (Math.random() - 0.5) * 24,
      (Math.random() - 0.5) * 14,
      lerp(-7, 5, Math.random())
    );
    const sz = lerp(0.24, 0.62, Math.random());
    sp.scale.set(sz, sz, 1);
    sp.userData = {
      speed: 0.15 + Math.random() * 0.22,
      phase: Math.random() * Math.PI * 2,
      sway: 0.24 + Math.random() * 0.42
    };
    scene.add(sp);
    crystalFlakes.push(sp);
  }

  function updateSnowAndFloorDust(dt, time) {
    const pos = snowGeo.attributes.position;
    for (let i = 0; i < snowCount; i++) {
      let y = pos.getY(i) - snowSpeeds[i] * dt;
      let x = pos.getX(i) + Math.sin(time * 0.5 + snowPhases[i]) * 0.14 * dt;
      if (y < -8) {
        y = 8;
        x = (Math.random() - 0.5) * 28;
      }
      pos.setXY(i, x, y);
    }
    pos.needsUpdate = true;

    for (let i = 0; i < crystalFlakes.length; i++) {
      const f = crystalFlakes[i];
      f.position.y -= f.userData.speed * dt;
      f.position.x += Math.sin(time * 0.42 + f.userData.phase) * f.userData.sway * dt;
      f.material.rotation += 0.16 * dt;
      if (f.position.y < -7.5) {
        f.position.y = 7.5;
        f.position.x = (Math.random() - 0.5) * 24;
      }
    }

    const dPos = floorDustGeo.attributes.position;
    for (let i = 0; i < floorDustCount; i++) {
      const m = floorDustMeta[i];
      const ang = m.ang + time * m.speed + state.treeAngle * 0.22;
      const rad = m.r * (0.86 + 0.18 * clamp(state.expandVal, 0, 1));
      dPos.setXYZ(
        i,
        Math.cos(ang) * rad,
        FLOOR_Y + m.yOff + Math.sin(time * 1.4 + i) * 0.05,
        Math.sin(ang) * rad
      );
    }
    dPos.needsUpdate = true;
  }

  /* ==================== 12. 升级版 3D 礼物拆信前景舞台（写实丝绒纸纹 + 环境反射，1:1 还原图三） ==================== */
  const giftRenderer = new THREE.WebGLRenderer({
    canvas: dom.giftCanvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  giftRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  giftRenderer.setSize(window.innerWidth, window.innerHeight);
  giftRenderer.toneMapping = THREE.ACESFilmicToneMapping;
  giftRenderer.toneMappingExposure = 1.04;
  giftRenderer.outputEncoding = THREE.sRGBEncoding;

  const giftScene = new THREE.Scene();
  giftScene.environment = buildStudioEnvMap(giftRenderer);

  const giftCamera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 60);
  giftCamera.position.set(0, 0.25, 10.6);
  giftCamera.lookAt(0, -0.1, 0);

  giftScene.add(new THREE.HemisphereLight(0xfff0d4, 0x16382d, 0.72));
  const gDirLight = new THREE.DirectionalLight(0xfff1d6, 0.92);
  gDirLight.position.set(4.5, 7.5, 8.5);
  giftScene.add(gDirLight);
  const gRimLight = new THREE.DirectionalLight(0xffcb80, 0.55);
  gRimLight.position.set(-5.5, 3, -5);
  giftScene.add(gRimLight);

  const giftHeroRoot = new THREE.Group();
  giftScene.add(giftHeroRoot);

  const heroBoxGroup = new THREE.Group();
  giftHeroRoot.add(heroBoxGroup);

  const BW = 2.62;
  const BH = 1.46;
  const BD = 1.94;
  const wallT = 0.08;

  const heroPaperTex = createPaperWrapTexture('#941a22', '#520b10', true);
  const heroLidTex = createPaperWrapTexture('#a62028', '#681117', false);
  const heroGoldRibTex = createBrushedRibbonTexture('#c9953e', '#fae2a2');

  const heroRedMat = new THREE.MeshStandardMaterial({
    map: heroPaperTex,
    roughness: 0.72,
    metalness: 0.06,
    envMapIntensity: 0.85
  });
  const heroLidMat = new THREE.MeshStandardMaterial({
    map: heroLidTex,
    roughness: 0.66,
    metalness: 0.08,
    envMapIntensity: 0.92
  });
  const heroInnerMat = new THREE.MeshStandardMaterial({
    color: 0xd64a46,
    roughness: 0.6,
    emissive: 0xff8266,
    emissiveIntensity: 0.48
  });
  const heroGoldMat = new THREE.MeshStandardMaterial({
    map: heroGoldRibTex,
    color: 0xf4cf7c,
    roughness: 0.24,
    metalness: 0.78,
    envMapIntensity: 1.5
  });

  // 空心盒身四壁与底板
  const bBottom = new THREE.Mesh(new THREE.BoxGeometry(BW, wallT, BD), heroRedMat);
  bBottom.position.y = -BH / 2 + wallT / 2;
  const bFront = new THREE.Mesh(new THREE.BoxGeometry(BW, BH, wallT), heroRedMat);
  bFront.position.z = BD / 2 - wallT / 2;
  const bBack = new THREE.Mesh(new THREE.BoxGeometry(BW, BH, wallT), heroRedMat);
  bBack.position.z = -BD / 2 + wallT / 2;
  const bLeft = new THREE.Mesh(new THREE.BoxGeometry(wallT, BH, BD - wallT * 2), heroRedMat);
  bLeft.position.x = -BW / 2 + wallT / 2;
  const bRight = new THREE.Mesh(new THREE.BoxGeometry(wallT, BH, BD - wallT * 2), heroRedMat);
  bRight.position.x = BW / 2 - wallT / 2;
  heroBoxGroup.add(bBottom, bFront, bBack, bLeft, bRight);

  const innerGlowPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(BW - wallT * 2.2, BD - wallT * 2.2),
    heroInnerMat
  );
  innerGlowPanel.rotation.x = -Math.PI / 2;
  innerGlowPanel.position.y = -BH / 2 + wallT + 0.04;
  heroBoxGroup.add(innerGlowPanel);

  // 拉丝鎏金缎带与金边镶条
  const frontRib = new THREE.Mesh(new THREE.BoxGeometry(0.34, BH + 0.02, 0.03), heroGoldMat);
  frontRib.position.set(0, 0, BD / 2 + 0.01);
  const backRib = new THREE.Mesh(new THREE.BoxGeometry(0.34, BH + 0.02, 0.03), heroGoldMat);
  backRib.position.set(0, 0, -BD / 2 - 0.01);
  const leftRib = new THREE.Mesh(new THREE.BoxGeometry(0.03, BH + 0.02, 0.34), heroGoldMat);
  leftRib.position.set(-BW / 2 - 0.01, 0, 0);
  const rightRib = new THREE.Mesh(new THREE.BoxGeometry(0.03, BH + 0.02, 0.34), heroGoldMat);
  rightRib.position.set(BW / 2 + 0.01, 0, 0);

  const rimT = 0.04;
  const topTrimF = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.03, rimT, rimT), heroGoldMat);
  topTrimF.position.set(0, BH / 2, BD / 2);
  const topTrimB = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.03, rimT, rimT), heroGoldMat);
  topTrimB.position.set(0, BH / 2, -BD / 2);
  const topTrimL = new THREE.Mesh(new THREE.BoxGeometry(rimT, rimT, BD + 0.03), heroGoldMat);
  topTrimL.position.set(-BW / 2, BH / 2, 0);
  const topTrimR = new THREE.Mesh(new THREE.BoxGeometry(rimT, rimT, BD + 0.03), heroGoldMat);
  topTrimR.position.set(BW / 2, BH / 2, 0);
  const botTrimF = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.03, 0.028, 0.028), heroGoldMat);
  botTrimF.position.set(0, -BH / 2 + 0.02, BD / 2 + 0.005);
  heroBoxGroup.add(frontRib, backRib, leftRib, rightRib, topTrimF, topTrimB, topTrimL, topTrimR, botTrimF);

  const boxInnerLight = new THREE.PointLight(0xffb580, 2.0, 7.5);
  boxInnerLight.position.set(0, 0.25, 0.2);
  heroBoxGroup.add(boxInnerLight);

  const boxAuraSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createRadialGlowTexture(
        'rgba(255, 224, 178, 0.58)',
        'rgba(255, 152, 118, 0.22)',
        'rgba(255, 130, 96, 0)',
        256
      ),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  boxAuraSprite.position.set(0, 0.85, 0);
  boxAuraSprite.scale.set(3.2, 2.3, 1);
  heroBoxGroup.add(boxAuraSprite);

  const boxShadowSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createRadialGlowTexture(
        'rgba(3, 10, 8, 0.65)',
        'rgba(3, 10, 8, 0.24)',
        'rgba(3, 10, 8, 0)',
        128
      ),
      transparent: true,
      depthWrite: false
    })
  );
  boxShadowSprite.position.set(0, -BH / 2 - 0.28, -0.1);
  boxShadowSprite.scale.set(3.25, 0.95, 1);
  heroBoxGroup.add(boxShadowSprite);

  // 独立飘起至左上方的礼盒盖 + 丝绸垂尾蝴蝶结
  const heroLidGroup = new THREE.Group();
  giftHeroRoot.add(heroLidGroup);

  const lidW = BW * 1.07;
  const lidH = 0.27;
  const lidD = BD * 1.07;
  heroLidGroup.add(new THREE.Mesh(new THREE.BoxGeometry(lidW, lidH, lidD), heroLidMat));

  const lidRib1 = new THREE.Mesh(new THREE.BoxGeometry(0.36, lidH + 0.03, lidD + 0.03), heroGoldMat);
  const lidRib2 = new THREE.Mesh(new THREE.BoxGeometry(lidW + 0.03, lidH + 0.03, 0.36), heroGoldMat);
  const lidGoldEdge = new THREE.Mesh(new THREE.BoxGeometry(lidW + 0.03, 0.032, lidD + 0.03), heroGoldMat);
  lidGoldEdge.position.y = -lidH / 2 + 0.02;
  heroLidGroup.add(lidRib1, lidRib2, lidGoldEdge);

  const heroBow = new THREE.Group();
  heroBow.position.y = lidH / 2 + 0.03;
  const bowLoopGeo = new THREE.TorusGeometry(0.42, 0.056, 14, 32);
  const bLoopL = new THREE.Mesh(bowLoopGeo, heroGoldMat);
  bLoopL.scale.set(1.28, 0.78, 0.44);
  bLoopL.position.set(-0.42, 0.34, 0);
  bLoopL.rotation.set(0.15, 0.25, 0.56);
  const bLoopR = new THREE.Mesh(bowLoopGeo, heroGoldMat);
  bLoopR.scale.set(1.28, 0.78, 0.44);
  bLoopR.position.set(0.42, 0.34, 0);
  bLoopR.rotation.set(-0.15, -0.25, -0.56);

  const heroTailGeo = new THREE.PlaneGeometry(0.24, 0.72);
  const heroTailMat = heroGoldMat.clone();
  heroTailMat.side = THREE.DoubleSide;
  const bTailL = new THREE.Mesh(heroTailGeo, heroTailMat);
  bTailL.position.set(-0.28, 0.08, 0.26);
  bTailL.rotation.set(-0.65, 0.2, 0.42);
  const bTailR = new THREE.Mesh(heroTailGeo, heroTailMat);
  bTailR.position.set(0.28, 0.08, 0.26);
  bTailR.rotation.set(-0.65, -0.2, -0.42);

  const bKnot = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 14), heroGoldMat);
  bKnot.scale.set(1.0, 0.78, 0.88);
  bKnot.position.y = 0.13;
  heroBow.add(bLoopL, bLoopR, bTailL, bTailR, bKnot);
  heroLidGroup.add(heroBow);

  // 微弧复古羊皮米白信纸（你过得好吗 / 你幸福吗 + 雪花红印章）
  function createLetterTexture() {
    const w = 1600;
    const h = 1040;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#f3ecdf');
    bg.addColorStop(0.5, '#ece2d0');
    bg.addColorStop(1, '#e2d5be');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w * 0.48, h * 0.46, 60, w * 0.5, h * 0.5, w * 0.58);
    glow.addColorStop(0, 'rgba(255, 252, 244, 0.45)');
    glow.addColorStop(1, 'rgba(186, 165, 134, 0.14)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(128, 108, 80, 0.028)';
    for (let i = 0; i < 1400; i++) {
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }

    ctx.strokeStyle = 'rgba(162, 140, 108, 0.30)';
    ctx.lineWidth = 2;
    ctx.strokeRect(42, 42, w - 84, h - 84);
    ctx.strokeStyle = 'rgba(162, 140, 108, 0.15)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(56, 56, w - 112, h - 112);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(144, 124, 98, 0.58)';
    ctx.font = '24px "Songti SC", "STSong", Georgia, serif';
    ctx.fillText('· · ·   冬 夜 来 信   · · ·', w / 2, 132);

    ctx.save();
    ctx.fillStyle = '#7a2514';
    ctx.shadowColor = 'rgba(122, 37, 20, 0.16)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.font = 'italic 600 132px "STKaiti", "KaiTi", "Kaiti SC", "DFKai-SB", "Songti SC", serif';
    ctx.fillText('你过得好吗', w / 2 - 10, h * 0.44);
    ctx.fillText('你幸福吗', w / 2 - 16, h * 0.65);
    ctx.restore();

    // 右下角红色雪花火漆印章
    const sx = w - 210;
    const sy = h - 185;
    const sr = 66;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = '#b12b25';
    ctx.beginPath();
    ctx.arc(0, 0, sr, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#f3ecdf';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, sr - 12, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#f3ecdf';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(0, -32);
      ctx.stroke();
      ctx.fillStyle = '#f3ecdf';
      ctx.beginPath();
      ctx.arc(0, -36, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#f3ecdf';
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  const letterW = 5.35;
  const letterH = 3.45;
  const letterGeo = new THREE.PlaneGeometry(letterW, letterH, 30, 14);
  const lPos = letterGeo.attributes.position;
  for (let i = 0; i < lPos.count; i++) {
    const x = lPos.getX(i);
    const y = lPos.getY(i);
    const nx = x / (letterW * 0.5);
    const ny = y / (letterH * 0.5);
    const curveZ = -0.18 * (nx * nx) + 0.08 * Math.sin(nx * 1.4) + 0.05 * (ny * ny);
    const archY = 0.07 * (1 - nx * nx) * (ny > 0 ? 1 : 0.4);
    lPos.setY(i, y + archY);
    lPos.setZ(i, curveZ);
  }
  letterGeo.computeVertexNormals();

  const letterMesh = new THREE.Mesh(
    letterGeo,
    new THREE.MeshStandardMaterial({
      map: createLetterTexture(),
      roughness: 0.8,
      metalness: 0.02,
      envMapIntensity: 0.48,
      emissive: 0x2a2117,
      emissiveIntensity: 0.2,
      side: THREE.DoubleSide
    })
  );
  giftHeroRoot.add(letterMesh);

  // 礼盒内涌出的金色星尘粒子弧流
  const gPartCount = 340;
  const gPartPos = new Float32Array(gPartCount * 3);
  const gPartSize = new Float32Array(gPartCount);
  const gPartAlpha = new Float32Array(gPartCount);
  const gPartData = [];

  for (let i = 0; i < gPartCount; i++) {
    gPartData.push({
      branch: i % 3,
      progress: Math.random(),
      speed: 0.14 + Math.random() * 0.22,
      spreadX: (Math.random() - 0.5) * 0.75,
      spreadY: (Math.random() - 0.5) * 0.55,
      spreadZ: (Math.random() - 0.5) * 0.9,
      phase: Math.random() * Math.PI * 2
    });
    gPartSize[i] = lerp(6, 22, Math.random());
    gPartAlpha[i] = 1;
  }

  const gPartGeo = new THREE.BufferGeometry();
  gPartGeo.setAttribute('position', new THREE.BufferAttribute(gPartPos, 3));
  gPartGeo.setAttribute('aSize', new THREE.BufferAttribute(gPartSize, 1));
  gPartGeo.setAttribute('aAlpha', new THREE.BufferAttribute(gPartAlpha, 1));

  const gPartMat = new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: { value: giftRenderer.getPixelRatio() },
      uMasterAlpha: { value: 0 }
    },
    vertexShader: `
      attribute float aSize;
      attribute float aAlpha;
      varying float vAlpha;
      uniform float uPixelRatio;
      uniform float uMasterAlpha;
      void main() {
        vAlpha = aAlpha * uMasterAlpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * uPixelRatio * (10.5 / max(1.0, -mvPosition.z));
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float core = exp(-d * d * 24.0);
        float halo = smoothstep(0.5, 0.0, d) * 0.5;
        gl_FragColor = vec4(1.0, 0.91, 0.66, (core + halo) * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  giftHeroRoot.add(new THREE.Points(gPartGeo, gPartMat));

  const giftAnim = { openTarget: 0, openProgress: 0, openVel: 0, active: false };

  function updateGiftStage(dt, time) {
    if (!giftAnim.active && giftAnim.openProgress < 0.002) return;

    const stiffness = giftAnim.openTarget > 0.5 ? 11.5 : 15.0;
    const damping = giftAnim.openTarget > 0.5 ? 5.2 : 6.8;
    const force = (giftAnim.openTarget - giftAnim.openProgress) * stiffness;
    giftAnim.openVel = (giftAnim.openVel + force * dt) * Math.exp(-damping * dt);
    giftAnim.openProgress = clamp(giftAnim.openProgress + giftAnim.openVel * dt, 0, 1.12);

    const p = clamp(giftAnim.openProgress, 0, 1);
    const pBox = smoothstep(0.0, 0.36, p);
    const pLid = smoothstep(0.22, 0.88, p);
    const pLetter = smoothstep(0.32, 1.0, p);
    const pSpark = smoothstep(0.3, 0.85, p);

    const stageFit = clamp(giftCamera.aspect / 1.48, 0.72, 1.02);
    giftHeroRoot.scale.setScalar(stageFit);

    const boxScale = lerp(0.25, 0.82, pBox);
    heroBoxGroup.scale.setScalar(boxScale);
    heroBoxGroup.position.set(0.18, lerp(-3.6, -1.86, pBox) + Math.sin(time * 1.4) * 0.04 * pBox, 0.2);
    heroBoxGroup.rotation.set(
      lerp(0.08, 0.25, pBox) + state.camParallaxY * 0.16,
      lerp(-0.4, -0.05, pBox) + state.camParallaxX * 0.22,
      0
    );
    boxAuraSprite.material.opacity = pSpark * (0.55 + 0.14 * Math.sin(time * 2.5));
    boxInnerLight.intensity = pSpark * 2.1;

    heroLidGroup.scale.setScalar(boxScale);
    const closedLidY = heroBoxGroup.position.y + (BH / 2 + lidH / 2 - 0.03) * boxScale;
    const lidX = lerp(0.18, -2.42, pLid) + Math.sin(time * 1.15) * 0.07 * pLid;
    const lidY = lerp(closedLidY, -1.24, pLid) + Math.sin(pLid * Math.PI) * 0.78 + Math.cos(time * 1.35) * 0.08 * pLid;
    const lidZ = lerp(0.2, 0.55, pLid);
    heroLidGroup.position.set(lidX, lidY, lidZ);
    heroLidGroup.rotation.set(
      lerp(heroBoxGroup.rotation.x, 0.3, pLid),
      lerp(heroBoxGroup.rotation.y, 0.22, pLid),
      lerp(0, 0.62, pLid) + Math.sin(time * 1.0) * 0.03 * pLid
    );

    const letterScale = lerp(0.18, 0.84, pLetter);
    letterMesh.scale.setScalar(letterScale);
    letterMesh.position.set(
      0.1 + state.camParallaxX * 0.15,
      lerp(heroBoxGroup.position.y + 0.15, 0.88, pLetter) + Math.sin(time * 1.3) * 0.05 * pLetter,
      lerp(0.1, 0.55, pLetter)
    );
    letterMesh.rotation.set(
      lerp(-0.35, 0.02, pLetter) + state.camParallaxY * 0.12,
      lerp(0.2, -0.03, pLetter) + state.camParallaxX * 0.18,
      lerp(-0.08, 0.015, pLetter)
    );
    letterMesh.visible = pLetter > 0.02;

    gPartMat.uniforms.uMasterAlpha.value = pSpark;
    const pos = gPartGeo.attributes.position;
    const alpha = gPartGeo.attributes.aAlpha;
    for (let i = 0; i < gPartCount; i++) {
      const d = gPartData[i];
      d.progress = (d.progress + dt * d.speed) % 1;
      const t = d.progress;
      let px, py, pz;
      if (d.branch === 0) {
        px = -Math.pow(t, 0.85) * 4.45 + Math.sin(t * 5.2 + d.phase) * 0.45 + d.spreadX * t;
        py = -1.45 + Math.pow(t, 0.72) * 4.85 + d.spreadY * t;
        pz = -0.35 + d.spreadZ * t;
      } else if (d.branch === 1) {
        px = Math.pow(t, 0.85) * 4.15 + Math.cos(t * 5.0 + d.phase) * 0.45 + d.spreadX * t;
        py = -1.45 + Math.pow(t, 0.76) * 4.55 + d.spreadY * t;
        pz = -0.4 + d.spreadZ * t;
      } else {
        px = d.spreadX * (0.7 + t * 2.2) + Math.sin(time * 1.2 + d.phase) * 0.35;
        py = -1.35 + t * 3.85;
        pz = 0.05 + d.spreadZ * 0.8;
      }
      pos.setXYZ(i, px, py, pz);
      const fadeIn = smoothstep(0.0, 0.16, t);
      const fadeOut = 1 - smoothstep(0.68, 1.0, t);
      const twinkle = 0.65 + 0.35 * Math.sin(time * 4.2 + d.phase);
      alpha.setX(i, fadeIn * fadeOut * twinkle);
    }
    pos.needsUpdate = true;
    alpha.needsUpdate = true;

    giftRenderer.render(giftScene, giftCamera);

    if (giftAnim.openTarget === 0 && giftAnim.openProgress < 0.015) {
      giftAnim.active = false;
      giftAnim.openProgress = 0;
      giftAnim.openVel = 0;
      giftRenderer.clear();
    }
  }

  /* ==================== 13. 金色星轨流星（双击归位过渡） ==================== */
  const cometCtx = dom.cometCanvas.getContext('2d');
  const cometState = { active: false, progress: 0, particles: [] };

  function resizeCometCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    dom.cometCanvas.width = Math.floor(window.innerWidth * dpr);
    dom.cometCanvas.height = Math.floor(window.innerHeight * dpr);
    cometCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCometCanvas();

  function triggerGoldenComet() {
    cometState.active = true;
    cometState.progress = 0;
    cometState.particles = [];
  }

  function updateComet(dt) {
    if (!cometState.active && cometState.particles.length === 0) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    cometCtx.clearRect(0, 0, w, h);

    if (cometState.active) {
      cometState.progress += dt * 1.15;
      const t = clamp(cometState.progress, 0, 1);

      const p0x = w * 0.32, p0y = h * 0.64;
      const p1x = w * 0.56, p1y = h * 0.32;
      const p2x = w * 0.84, p2y = h * 0.56;
      const inv = 1 - t;
      const cx = inv * inv * p0x + 2 * inv * t * p1x + t * t * p2x;
      const cy = inv * inv * p0y + 2 * inv * t * p1y + t * t * p2y;

      for (let i = 0; i < 11; i++) {
        cometState.particles.push({
          x: cx + (Math.random() - 0.5) * 18,
          y: cy + (Math.random() - 0.5) * 18,
          vx: (Math.random() - 0.5) * 32,
          vy: (Math.random() - 0.35) * 28,
          r: 1.5 + Math.random() * 4.2,
          life: 1.0,
          decay: 0.72 + Math.random() * 0.75
        });
      }
      if (cometState.progress >= 1) cometState.active = false;
    }

    cometCtx.save();
    cometCtx.globalCompositeOperation = 'lighter';
    for (let i = cometState.particles.length - 1; i >= 0; i--) {
      const p = cometState.particles[i];
      p.life -= p.decay * dt;
      if (p.life <= 0) {
        cometState.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const grad = cometCtx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3.2);
      grad.addColorStop(0, `rgba(255, 248, 215, ${p.life * 0.92})`);
      grad.addColorStop(0.4, `rgba(255, 212, 118, ${p.life * 0.45})`);
      grad.addColorStop(1, 'rgba(255, 190, 90, 0)');
      cometCtx.fillStyle = grad;
      cometCtx.beginPath();
      cometCtx.arc(p.x, p.y, p.r * 3.2, 0, Math.PI * 2);
      cometCtx.fill();
    }
    cometCtx.restore();
  }

  /* ==================== 14. 标语模式左右 8 张拍立得构建 ==================== */
  const sloganLeftLayout = [
    { left: '10%', top: '7%',  rot: '8deg',  sx: '32vw', sy: '24vh', delay: '0.16s' },
    { left: '6%',  top: '23%', rot: '10deg', sx: '36vw', sy: '14vh', delay: '0.24s' },
    { left: '13%', top: '44%', rot: '-2deg', sx: '30vw', sy: '2vh',  delay: '0.32s' },
    { left: '12%', top: '64%', rot: '-10deg', sx: '32vw', sy: '-14vh', delay: '0.40s' }
  ];
  const sloganRightLayout = [
    { right: '9%',  top: '6%',  rot: '-12deg', sx: '-32vw', sy: '24vh', delay: '0.18s' },
    { right: '6%',  top: '29%', rot: '-3deg',  sx: '-36vw', sy: '10vh', delay: '0.26s' },
    { right: '11%', top: '53%', rot: '8deg',   sx: '-30vw', sy: '-4vh', delay: '0.34s' },
    { right: '10%', top: '73%', rot: '11deg',  sx: '-32vw', sy: '-18vh', delay: '0.42s' }
  ];

  function buildSloganPolaroids() {
    dom.sloganLeft.innerHTML = '';
    dom.sloganRight.innerHTML = '';

    const createCard = (item, layout, isLeft) => {
      const el = document.createElement('div');
      el.className = 'slogan-polaroid';
      if (isLeft) el.style.left = layout.left;
      else el.style.right = layout.right;
      el.style.top = layout.top;
      el.style.setProperty('--rot', layout.rot);
      el.style.setProperty('--start-x', layout.sx);
      el.style.setProperty('--start-y', layout.sy);
      el.style.setProperty('--start-rot', '0deg');
      el.style.setProperty('--card-delay', layout.delay);

      const inner = document.createElement('div');
      inner.className = 'slogan-polaroid-inner';
      if (item.src) {
        const img = document.createElement('img');
        img.src = item.src;
        img.alt = item.caption || '冬夜回忆';
        inner.appendChild(img);
      } else {
        const mark = document.createElement('span');
        mark.className = 'slogan-polaroid-blank-mark';
        mark.textContent = `No. ${String(item.id).padStart(2, '0')}`;
        inner.appendChild(mark);
      }
      el.appendChild(inner);
      return el;
    };

    sloganLeftLayout.forEach((layout, i) => dom.sloganLeft.appendChild(createCard(PHOTO_ITEMS[i], layout, true)));
    sloganRightLayout.forEach((layout, i) => dom.sloganRight.appendChild(createCard(PHOTO_ITEMS[i + 4], layout, false)));
  }
  buildSloganPolaroids();

  /* ==================== 15. 模式切换、射线拾取与键鼠物理交互 ==================== */
  function syncChromeState() {
    const immersive = state.mode !== APP_MODE.NORMAL;
    document.body.classList.toggle('mode-immersive', immersive);
    if (immersive) {
      dom.helpPopover.classList.remove('open');
      hideHoverPill();
    }
    const isExpanded = state.baseExpand > 0.5;
    dom.btnExpandLabel.textContent = isExpanded ? '收拢成树' : '展开环绕';
    dom.pillModeText.textContent = isExpanded ? '环绕拾光' : '圣诞树形态';
  }

  function getPhotoScreenOffset(cardIndex) {
    const card = photoCards[cardIndex];
    if (!card) return { dx: 0, dy: 0 };
    const worldPos = new THREE.Vector3();
    card.holder.getWorldPosition(worldPos);
    worldPos.project(camera);
    const sx = (worldPos.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-worldPos.y * 0.5 + 0.5) * window.innerHeight;
    return { dx: sx - window.innerWidth / 2, dy: sy - window.innerHeight / 2 };
  }

  function openPhotoModal(index) {
    const item = PHOTO_ITEMS[index];
    if (!item) return;

    state.mode = APP_MODE.PHOTO;
    state.activePhotoIndex = index;
    syncChromeState();

    if (item.src) {
      dom.polaroidImg.src = item.src;
      dom.polaroidWrap.classList.add('has-image');
    } else {
      dom.polaroidWrap.classList.remove('has-image');
      dom.blankIndex.textContent = `No. ${String(item.id).padStart(2, '0')}`;
    }
    dom.polaroidCaption.textContent = item.caption || '';

    const { dx, dy } = getPhotoScreenOffset(index);
    dom.photoCardShell.style.transition = 'none';
    dom.photoCardShell.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(0.22) rotate(${dx > 0 ? 9 : -9}deg)`;
    dom.photoCardShell.style.opacity = '0.2';

    dom.sceneWrapper.classList.remove('blur-deep');
    dom.sceneWrapper.classList.add('blur-soft');
    dom.photoModal.classList.add('active');
    dom.photoModal.setAttribute('aria-hidden', 'false');

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        dom.photoCardShell.style.transition = 'transform 0.68s cubic-bezier(0.19, 1, 0.22, 1), opacity 0.45s ease';
        dom.photoCardShell.style.transform = 'translate3d(0, 0, 0) scale(1) rotate(0deg)';
        dom.photoCardShell.style.opacity = '1';
      });
    });
  }

  function closePhotoModal() {
    if (state.mode !== APP_MODE.PHOTO) return;
    const { dx, dy } = getPhotoScreenOffset(state.activePhotoIndex);

    dom.polaroidFrame.style.transform = 'rotateX(0deg) rotateY(0deg)';
    dom.photoCardShell.style.transition = 'transform 0.52s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.38s ease';
    dom.photoCardShell.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(0.2) rotate(${dx > 0 ? 7 : -7}deg)`;
    dom.photoCardShell.style.opacity = '0';
    dom.photoModal.classList.remove('active');
    dom.photoModal.setAttribute('aria-hidden', 'true');
    dom.sceneWrapper.classList.remove('blur-soft', 'blur-deep');

    state.mode = APP_MODE.NORMAL;
    state.activePhotoIndex = -1;
    syncChromeState();
  }

  function enterSloganMode() {
    if (state.mode === APP_MODE.PHOTO) closePhotoModal();
    if (state.mode === APP_MODE.GIFT) closeGiftLetter();

    state.mode = APP_MODE.SLOGAN;
    state.baseExpand = 0;
    state.angularVel = clamp(state.angularVel * 0.25, -0.35, 0.35);
    syncChromeState();

    triggerGoldenComet();
    dom.sceneWrapper.classList.remove('blur-deep');
    dom.sceneWrapper.classList.add('blur-soft');

    setTimeout(() => {
      if (state.mode !== APP_MODE.SLOGAN) return;
      dom.sloganOverlay.classList.add('active');
      dom.sloganOverlay.setAttribute('aria-hidden', 'false');
    }, 180);
  }

  function exitSloganMode() {
    if (state.mode !== APP_MODE.SLOGAN) return;
    dom.sloganOverlay.classList.remove('active');
    dom.sloganOverlay.setAttribute('aria-hidden', 'true');
    dom.sceneWrapper.classList.remove('blur-soft', 'blur-deep');
    state.mode = APP_MODE.NORMAL;
    syncChromeState();
  }

  function openGiftLetter() {
    if (state.mode === APP_MODE.PHOTO) closePhotoModal();
    if (state.mode === APP_MODE.SLOGAN) exitSloganMode();

    state.mode = APP_MODE.GIFT;
    syncChromeState();

    giftAnim.active = true;
    giftAnim.openTarget = 1;

    dom.sceneWrapper.classList.remove('blur-soft');
    dom.sceneWrapper.classList.add('blur-deep');
    dom.giftStage.classList.add('active');
    dom.giftStage.setAttribute('aria-hidden', 'false');
  }

  function closeGiftLetter() {
    if (state.mode !== APP_MODE.GIFT) return;

    giftAnim.openTarget = 0;
    dom.giftStage.classList.remove('active');
    dom.giftStage.setAttribute('aria-hidden', 'true');
    dom.sceneWrapper.classList.remove('blur-soft', 'blur-deep');

    state.mode = APP_MODE.NORMAL;
    syncChromeState();
  }

  function toggleExpandMode() {
    if (state.mode === APP_MODE.SLOGAN) {
      exitSloganMode();
      state.baseExpand = 1;
      triggerExpandSphereWave(1, true);
    } else {
      const willExpand = state.baseExpand <= 0.5;
      state.baseExpand = willExpand ? 1 : 0;
      if (willExpand) {
        triggerExpandSphereWave(1, true);
      }
    }
    syncChromeState();
  }

  // 射线拾取
  const raycaster = new THREE.Raycaster();
  const interactTargets = [];
  photoCards.forEach((c) => interactTargets.push(c.frontMesh, c.backMesh));
  giftBoxes.forEach((g) => {
    g.group.traverse((child) => {
      if (child.isMesh) interactTargets.push(child);
    });
  });

  function pickInteractiveObject(clientX, clientY) {
    const rect = dom.treeCanvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera({ x: nx, y: ny }, camera);
    const hits = raycaster.intersectObjects(interactTargets, false);
    if (hits.length > 0 && hits[0].object.userData?.interactType) {
      return { type: hits[0].object.userData.interactType, index: hits[0].object.userData.index };
    }
    return null;
  }

  function showHoverPill(text, x, y) {
    dom.hoverPill.textContent = text;
    dom.hoverPill.style.left = `${x}px`;
    dom.hoverPill.style.top = `${y}px`;
    dom.hoverPill.classList.add('visible');
  }

  function hideHoverPill() {
    dom.hoverPill.classList.remove('visible');
  }

  // 鼠标滚轮物理：瞬时速度越快 → 角加速度越大；向上左转 / 向下右转
  window.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      let normDelta = e.deltaY;
      if (e.deltaMode === 1) normDelta *= 32;
      else if (e.deltaMode === 2) normDelta *= 360;
      if (Math.abs(normDelta) < 0.5) return;

      const now = performance.now();
      const dtMs = state.lastWheelTime > 0 ? clamp(now - state.lastWheelTime, 8, 220) : 80;
      state.lastWheelTime = now;

      const absDelta = Math.min(Math.abs(normDelta), 320);
      const instSpeed = absDelta / dtMs;
      const dir = normDelta < 0 ? -1 : 1; // UP => -1 (向左转), DOWN => +1 (向右转)
      state.lastSpinDir = dir;

      const baseImpulse = 0.22 * (absDelta / 100);
      const speedAmplifier = 1 + 1.15 * Math.pow(instSpeed, 1.32);
      state.angularVel = clamp(state.angularVel + dir * baseImpulse * speedAmplifier, -7.8, 7.8);
    },
    { passive: false }
  );

  window.addEventListener('pointermove', (e) => {
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = (e.clientY / window.innerHeight) * 2 - 1;
    state.mouseNdc.set(nx, ny);

    if (state.mode === APP_MODE.PHOTO) {
      dom.polaroidFrame.style.transform = `rotateX(${clamp(-ny * 6.5, -8, 8)}deg) rotateY(${clamp(nx * 7.5, -9, 9)}deg)`;
      return;
    }

    if (state.isDragging && state.mode === APP_MODE.NORMAL) {
      const dx = e.clientX - state.dragLastX;
      state.dragLastX = e.clientX;
      state.angularVel = clamp(state.angularVel + dx * 0.012, -6.5, 6.5);
      if (Math.abs(dx) > 0.5) state.lastSpinDir = dx > 0 ? 1 : -1;
      hideHoverPill();
      return;
    }

    if (state.mode === APP_MODE.NORMAL && e.target === dom.treeCanvas) {
      const hit = pickInteractiveObject(e.clientX, e.clientY);
      if (hit) {
        state.hoveredType = hit.type;
        state.hoveredIndex = hit.index;
        dom.treeCanvas.classList.add('is-hovering');
        showHoverPill(
          hit.type === 'photo' ? `单击查看 · ${PHOTO_ITEMS[hit.index].caption}` : '单击拆开圣诞礼盒',
          e.clientX,
          e.clientY
        );
      } else {
        state.hoveredType = null;
        state.hoveredIndex = -1;
        dom.treeCanvas.classList.remove('is-hovering');
        hideHoverPill();
      }
    } else {
      state.hoveredType = null;
      state.hoveredIndex = -1;
      dom.treeCanvas.classList.remove('is-hovering');
      hideHoverPill();
    }
  });

  dom.treeCanvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    state.pointerDownPos = { x: e.clientX, y: e.clientY };
    state.dragLastX = e.clientX;
    state.isDragging = true;
  });

  window.addEventListener('pointerup', (e) => {
    if (e.button !== 0) return;
    const wasDragging = state.isDragging;
    state.isDragging = false;
    if (!wasDragging) return;

    const moveDist = Math.hypot(e.clientX - state.pointerDownPos.x, e.clientY - state.pointerDownPos.y);
    if (moveDist > 7 || e.target !== dom.treeCanvas) return;

    if (state.mode === APP_MODE.NORMAL) {
      const now = performance.now();
      const sinceLast = now - state.lastClickTime;
      state.lastClickTime = now;

      if (sinceLast < 250) {
        if (state.pendingClickTimer) {
          clearTimeout(state.pendingClickTimer);
          state.pendingClickTimer = null;
        }
        enterSloganMode();
        return;
      }

      const hit = pickInteractiveObject(e.clientX, e.clientY);
      if (hit) {
        if (state.pendingClickTimer) clearTimeout(state.pendingClickTimer);
        state.pendingClickTimer = setTimeout(() => {
          state.pendingClickTimer = null;
          if (state.mode !== APP_MODE.NORMAL) return;
          if (hit.type === 'photo') openPhotoModal(hit.index);
          else if (hit.type === 'gift') openGiftLetter();
        }, 230);
      }
    }
  });

  dom.photoModal.addEventListener('click', (e) => {
    if (e.button === 0) closePhotoModal();
  });

  dom.giftStage.addEventListener('click', (e) => {
    if (e.button === 0) closeGiftLetter();
  });

  dom.sloganOverlay.addEventListener('dblclick', (e) => {
    e.preventDefault();
    exitSloganMode();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      state.keys.left = true;
      state.lastSpinDir = -1;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      state.keys.right = true;
      state.lastSpinDir = 1;
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (state.mode === APP_MODE.NORMAL || state.mode === APP_MODE.SLOGAN) toggleExpandMode();
    } else if (e.code === 'KeyG' || e.code === 'Enter') {
      if (state.mode === APP_MODE.NORMAL) openGiftLetter();
      else if (state.mode === APP_MODE.GIFT) closeGiftLetter();
    } else if (e.code === 'KeyM') {
      toggleMusic();
    } else if (e.code === 'Escape') {
      if (state.mode === APP_MODE.PHOTO) closePhotoModal();
      else if (state.mode === APP_MODE.GIFT) closeGiftLetter();
      else if (state.mode === APP_MODE.SLOGAN) exitSloganMode();
      dom.helpPopover.classList.remove('open');
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') state.keys.left = false;
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') state.keys.right = false;
  });

  // UI 按钮
  dom.btnToggleExpand.addEventListener('click', (e) => { e.stopPropagation(); toggleExpandMode(); });
  dom.btnPillMode.addEventListener('click', (e) => { e.stopPropagation(); toggleExpandMode(); });
  dom.btnOpenGift.addEventListener('click', (e) => { e.stopPropagation(); openGiftLetter(); });
  dom.btnSpinLeft.addEventListener('click', (e) => {
    e.stopPropagation();
    state.lastSpinDir = -1;
    state.angularVel = clamp(state.angularVel - 1.35, -7.2, 7.2);
  });
  dom.btnSpinRight.addEventListener('click', (e) => {
    e.stopPropagation();
    state.lastSpinDir = 1;
    state.angularVel = clamp(state.angularVel + 1.35, -7.2, 7.2);
  });
  dom.btnHelp.addEventListener('click', (e) => {
    e.stopPropagation();
    dom.helpPopover.classList.toggle('open');
  });
  document.addEventListener('click', (e) => {
    if (!dom.helpPopover.contains(e.target) && e.target !== dom.btnHelp) {
      dom.helpPopover.classList.remove('open');
    }
  });

  /* ==================== 16. 可选冬夜八音盒伴奏 ==================== */
  let audioCtx = null;
  let musicTimer = null;
  let noteStep = 0;
  const melodyNotes = [
    587.33, 739.99, 880.0, 1174.66, 987.77, 880.0,
    659.25, 783.99, 987.77, 1318.51, 1174.66, 987.77,
    587.33, 739.99, 880.0, 1108.73, 987.77, 739.99,
    493.88, 659.25, 783.99, 987.77, 880.0, 659.25
  ];

  function playMusicBoxNote(freq) {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const overtone = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const overGain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2.0, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.065, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.35);
    overGain.gain.setValueAtTime(0.0001, now);
    overGain.gain.exponentialRampToValueAtTime(0.015, now + 0.018);
    overGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    overtone.start(now);
    osc.stop(now + 2.4);
    overtone.stop(now + 0.9);
  }

  function toggleMusic() {
    if (state.musicPlaying) {
      state.musicPlaying = false;
      if (musicTimer) clearInterval(musicTimer);
      musicTimer = null;
      dom.btnMusic.classList.remove('active');
      dom.musicLabel.textContent = '音乐';
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    state.musicPlaying = true;
    dom.btnMusic.classList.add('active');
    dom.musicLabel.textContent = '播放中';
    playMusicBoxNote(melodyNotes[noteStep % melodyNotes.length]);
    noteStep++;
    musicTimer = setInterval(() => {
      if (!state.musicPlaying) return;
      playMusicBoxNote(melodyNotes[noteStep % melodyNotes.length]);
      noteStep++;
    }, 640);
  }

  dom.btnMusic.addEventListener('click', (e) => { e.stopPropagation(); toggleMusic(); });

  /* ==================== 17. 窗口自适应 ==================== */
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);

    foliageUniforms.uPixelRatio.value = dpr;
    lightsUniforms.uPixelRatio.value = dpr;
    trailUniforms.uPixelRatio.value = dpr;
    snowUniforms.uPixelRatio.value = dpr;
    floorDustUniforms.uPixelRatio.value = dpr;
    orbSparkUniforms.uPixelRatio.value = dpr;

    giftCamera.aspect = w / h;
    giftCamera.updateProjectionMatrix();
    giftRenderer.setPixelRatio(dpr);
    giftRenderer.setSize(w, h);
    gPartMat.uniforms.uPixelRatio.value = dpr;

    resizeCometCanvas();
  });

  /* ==================== 18. 主物理与渲染动画循环 ==================== */
  syncChromeState();

  const clock = new THREE.Clock();
  let elapsed = 0;

  function animate() {
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;

    if (state.keys.left) state.angularVel = clamp(state.angularVel - 3.6 * dt, -7.2, 7.2);
    if (state.keys.right) state.angularVel = clamp(state.angularVel + 3.6 * dt, -7.2, 7.2);

    const isHoveringTarget = state.hoveredType !== null && state.mode === APP_MODE.NORMAL;
    const idleSpeed =
      state.mode === APP_MODE.SLOGAN ? 0.07 * state.lastSpinDir :
      isHoveringTarget ? 0.025 * state.lastSpinDir :
      0.11 * state.lastSpinDir;

    const speedExcess = Math.abs(state.angularVel - idleSpeed);
    const dampingRate = isHoveringTarget ? 3.8 : lerp(0.9, 1.85, clamp(speedExcess / 4.0, 0, 1));
    state.angularVel = lerp(idleSpeed, state.angularVel, Math.exp(-dampingRate * dt));

    state.treeAngle += state.angularVel * dt;
    worldPivot.rotation.y = state.treeAngle;

    const spinMag = Math.abs(state.angularVel);
    const centrifugalBoost =
      state.mode === APP_MODE.SLOGAN
        ? 0
        : clamp((spinMag - 0.35) * 0.24, 0, state.baseExpand > 0.5 ? 0.22 : 0.72);
    const targetExpand = clamp(state.baseExpand + centrifugalBoost, 0, 1.18);

    const expandAccel = (targetExpand - state.expandVal) * 14.5;
    state.expandVel = (state.expandVel + expandAccel * dt) * Math.exp(-5.8 * dt);
    state.expandVal = clamp(state.expandVal + state.expandVel * dt, -0.02, 1.24);

    state.camParallaxX = lerp(state.camParallaxX, state.mouseNdc.x, Math.min(1, dt * 4.2));
    state.camParallaxY = lerp(state.camParallaxY, state.mouseNdc.y, Math.min(1, dt * 4.2));

    const targetCamZ = lerp(13.0, BASE_CAM_Z, clamp(state.expandVal, 0, 1)) + Math.min(spinMag * 0.14, 0.75);
    camera.position.x = lerp(camera.position.x, state.camParallaxX * 0.72, Math.min(1, dt * 4.5));
    camera.position.y = lerp(camera.position.y, BASE_CAM_Y - state.camParallaxY * 0.4, Math.min(1, dt * 4.5));
    camera.position.z = lerp(camera.position.z, targetCamZ, Math.min(1, dt * 3.5));
    camera.lookAt(0, 0.35, 0);

    foliageUniforms.uTime.value = elapsed;
    lightsUniforms.uTime.value = elapsed;
    trailUniforms.uTime.value = elapsed;
    snowUniforms.uTime.value = elapsed;
    floorDustUniforms.uTime.value = elapsed;
    floorUniforms.uTime.value = elapsed;
    floorUniforms.uExpand.value = clamp(state.expandVal, 0, 1);

    starGlowUniforms.uTime.value = elapsed;
    starMesh.rotation.y = elapsed * 0.45;
    syncStarHalosBehindStar(elapsed);

    updateExpandSphereWave(dt, elapsed);
    updateAllRibbons(state.expandVal, elapsed);
    updateRibbonTrails(state.expandVal, elapsed);
    updatePhotoCards(state.expandVal, elapsed, dt);
    updateGiftBoxes(state.expandVal, elapsed, dt);
    updateFloatingCharms(state.expandVal, elapsed);
    updateSnowAndFloorDust(dt, elapsed);

    renderer.render(scene, camera);

    updateComet(dt);
    updateGiftStage(dt, elapsed);
  }

  animate();
})();
