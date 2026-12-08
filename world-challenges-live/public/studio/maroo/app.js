import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { FilesetResolver, FaceLandmarker, PoseLandmarker, HandLandmarker } from '@mediapipe/tasks-vision';
import { applyNeutral, armSample, bodyArmRotations, bodyLegRotations, calibrateNeutral, clamp, fingerFlexion, landmarkToAvatarPoint, smoothLandmarks, smoothValue } from './tracking-math.js';
import { installSameOriginFetch } from './network-policy.js';
import { buildCameraConstraints, listVideoInputs, switchCameraSource } from './camera-utils.js';
import { createMotionBridge } from './motion-bridge.js';
import { measureAudioFrame } from './audio-metrics.js';
import { readMarooFeatureFlag, writeMarooFeatureFlag } from './feature-flag.js';

const $ = (id) => document.getElementById(id);
const ui = {
  canvas: $('avatarCanvas'), empty: $('emptyState'), modelState: $('modelState'), file: $('vrmFile'), fileStatus: $('fileStatus'),
  startCamera: $('startCamera'), stopCamera: $('stopCamera'), cameraStatus: $('cameraStatus'), video: $('cameraPreview'),
  cameraDevice: $('cameraDevice'), refreshCameras: $('refreshCameras'), cameraDevicesStatus: $('cameraDevicesStatus'),
  outputBackground: $('outputBackground'), enterOutputMode: $('enterOutputMode'), exitOutputMode: $('exitOutputMode'),
  calibrate: $('calibrate'), motionLimit: $('motionLimit'), motionLimitValue: $('motionLimitValue'),
  startMic: $('startMic'), micStatus: $('micStatus'), audioLevel: $('audioLevel'), motionStatus: $('motionStatus'),
  featureToggle: $('marooFeatureToggle'), featureStatus: $('marooFeatureStatus'), presentationButtons: [...document.querySelectorAll('[data-presentation-state]')],
  performance: $('performanceState'), fps: $('fpsState')
};
const MODEL_BASE = '/studio/maroo/models/';
const WASM_BASE = '/studio/maroo/wasm';
const MAX_VRM_BYTES = 80 * 1024 * 1024;
const INFERENCE_INTERVAL = { face: 150, pose: 380, hands: 380 };
installSameOriginFetch(window, window.location.href);
const state = {
  renderer: null, scene: null, camera: null, vrm: null, tasks: null, delegate: '', stream: null, micStream: null,
  audioContext: null, analyser: null, audioBuffer: null, mediaSource: null, animationFrame: 0, stopping: false,
  lastInference: { face: 0, pose: 0, hands: 0 }, lastVideoTime: { face: -1, pose: -1, hands: -1 },
  face: null, pose: null, hands: null, faceSmooth: null, poseSmooth: null, handsSmooth: null,
  neutral: null, faceValues: new Map(), audioLevel: 0, audioMetrics: null, limit: 0.7,
  fpsCount: 0, fpsStart: performance.now(), lastFrame: 0, cameraLost: false,
  cameraGeneration: 0, micGeneration: 0, fallbackPromise: null, expressionSmooth: new Map(), cameraSwitching: false, outputMode: false,
  motionBridge: createMotionBridge({ latencyMs: 50, maxSamples: 8 }), presentationState: 'idle', featureEnabled: readMarooFeatureFlag()
};
const FACE_TO_VRM = {
  eyeBlinkLeft: 'blinkLeft', eyeBlinkRight: 'blinkRight',
  browDownLeft: 'angry', browDownRight: 'angry', browInnerUp: 'sad', mouthSmileLeft: 'happy', mouthSmileRight: 'happy',
  mouthFrownLeft: 'sad', mouthFrownRight: 'sad', cheekSquintLeft: 'happy', cheekSquintRight: 'happy', eyeWideLeft: 'surprised', eyeWideRight: 'surprised'
};

function setStatus(element, message, kind = '') {
  element.textContent = message;
  if (kind) element.dataset.state = kind;
  else delete element.dataset.state;
}
function setModelStatus(message) { ui.modelState.textContent = message; }
function syncOutputBackground() {
  document.body.dataset.outputBackground = ui.outputBackground.value === 'green' ? 'green' : 'transparent';
}
function setOutputMode(active) {
  state.outputMode = Boolean(active && state.vrm && state.stream);
  syncOutputBackground();
  document.documentElement.classList.toggle('maroo-output-mode', state.outputMode);
  document.body.classList.toggle('maroo-output-mode', state.outputMode);
  ui.enterOutputMode.hidden = state.outputMode;
  ui.exitOutputMode.hidden = !state.outputMode;
}
async function refreshCameraDevices(preferredDeviceId = '') {
  if (!navigator.mediaDevices?.enumerateDevices) {
    ui.cameraDevice.disabled = true;
    setStatus(ui.cameraDevicesStatus, 'قائمة الكاميرات غير متاحة في هذا المتصفح؛ سيُستخدم المصدر الافتراضي.');
    return;
  }
  try {
    const currentId = preferredDeviceId || ui.cameraDevice.value || state.stream?.getVideoTracks?.()[0]?.getSettings?.().deviceId || '';
    const cameras = listVideoInputs(await navigator.mediaDevices.enumerateDevices());
    const defaultOption = document.createElement('option');
    defaultOption.value = '';
    defaultOption.textContent = 'الكاميرا الافتراضية / الأمامية';
    const options = cameras.map(({ deviceId, label }) => {
      const option = document.createElement('option');
      option.value = deviceId;
      option.textContent = label;
      return option;
    });
    ui.cameraDevice.replaceChildren(defaultOption, ...options);
    ui.cameraDevice.disabled = cameras.length === 0;
    ui.cameraDevice.value = cameras.some(({ deviceId }) => deviceId === currentId) ? currentId : '';
    setStatus(ui.cameraDevicesStatus, cameras.length ? `عُثر على ${cameras.length} كاميرا يراها المتصفح. لا يظهر الهاتف هنا إلا إذا عرضه Android كنظام كاميرا.` : 'لم تظهر كاميرات قابلة للاختيار؛ سيُستخدم المصدر الافتراضي عند بدء التتبع.');
  } catch {
    ui.cameraDevice.disabled = true;
    setStatus(ui.cameraDevicesStatus, 'تعذر تحديث قائمة الكاميرات. جرّب التحديث أو استخدم المصدر الافتراضي.', 'error');
  }
}
function getBone(name) { return state.vrm?.humanoid?.getNormalizedBoneNode(name) || null; }
function assignBoneRotation(name, x = 0, y = 0, z = 0) {
  const bone = getBone(name);
  if (!bone) return;
  bone.rotation.set(clamp(x, -1.4, 1.4), clamp(y, -1.4, 1.4), clamp(z, -1.4, 1.4));
}

function initializeRenderer() {
  if (state.renderer) return;
  state.renderer = new THREE.WebGLRenderer({ canvas: ui.canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
  state.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  state.renderer.outputColorSpace = THREE.SRGBColorSpace;
  state.renderer.setClearColor(0x080b18, 0);
  state.scene = new THREE.Scene();
  state.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  state.camera.position.set(0, 1.38, 3.15);
  state.scene.add(new THREE.HemisphereLight(0xe4f2ff, 0x28304d, 1.8));
  const key = new THREE.DirectionalLight(0xfff2d3, 2.1);
  key.position.set(-2, 4, 3);
  state.scene.add(key);
  const fill = new THREE.DirectionalLight(0x79e7ff, 0.9);
  fill.position.set(2, 2, -2);
  state.scene.add(fill);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1.2, 48), new THREE.MeshBasicMaterial({ color: 0x121c35, transparent: true, opacity: 0.45 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  state.scene.add(ground);
  const resize = () => {
    const rect = ui.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    state.renderer.setSize(rect.width, rect.height, false);
    state.camera.aspect = rect.width / rect.height;
    state.camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(ui.canvas.parentElement);
  resize();
  state.animationFrame = requestAnimationFrame(renderLoop);
}

function disposeModel() {
  if (!state.vrm) return;
  state.scene.remove(state.vrm.scene);
  state.vrm.scene.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
    for (const material of (Array.isArray(node.material) ? node.material : [node.material])) {
      if (!material) continue;
      for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
      material.dispose();
    }
  });
  state.vrm = null;
  state.faceValues.clear();
}

function assertLocalVrmFile(file) {
  if (!file || !file.name.toLowerCase().endsWith('.vrm')) throw new Error('يُقبل ملف بامتداد .vrm فقط.');
  if (!file.size || file.size > MAX_VRM_BYTES) throw new Error('حجم الملف غير صالح أو يتجاوز 80 ميغابايت.');
}

async function loadVrmFile(file) {
  try {
    assertLocalVrmFile(file);
    await stopCamera(false);
    stopMicrophone();
    ui.startCamera.disabled = true;
    ui.startMic.disabled = true;
    ui.calibrate.disabled = true;
    setStatus(ui.fileStatus, 'جارٍ قراءة الملف محليًا…');
    const bytes = await file.arrayBuffer();
    if (new DataView(bytes).getUint32(0, true) !== 0x46546c67) throw new Error('الملف لا يحمل ترويسة GLB متوقعة لملف VRM.');
    disposeModel();
    const manager = new THREE.LoadingManager();
    manager.setURLModifier((url) => {
      if (/^data:/i.test(url)) return url;
      throw new Error('ملفات VRM ذات الموارد الخارجية غير مدعومة؛ اختر ملفًا يحوي موارده داخليًا.');
    });
    const loader = new GLTFLoader(manager);
    loader.register((parser) => new VRMLoaderPlugin(parser));
    const gltf = await new Promise((resolve, reject) => loader.parse(bytes, '', resolve, reject));
    const vrm = gltf.userData.vrm;
    if (!vrm) throw new Error('لم يُعثر على بيانات VRM داخل الملف.');
    VRMUtils.rotateVRM0(vrm);
    const box = new THREE.Box3().setFromObject(vrm.scene);
    if (!Number.isFinite(box.min.y) || !Number.isFinite(box.max.y) || box.getSize(new THREE.Vector3()).y < 0.1) throw new Error('تعذّر تحديد حجم الشخصية.');
    state.vrm = vrm;
    state.scene.add(vrm.scene);
    const height = box.getSize(new THREE.Vector3()).y;
    const center = box.getCenter(new THREE.Vector3());
    vrm.scene.position.x -= center.x;
    vrm.scene.position.z -= center.z;
    vrm.scene.position.y -= box.min.y;
    const cameraDistance = Math.max(2.2, Math.min(4.8, height * 1.85));
    state.camera.position.set(0, Math.max(0.9, height * 0.55), cameraDistance);
    state.camera.lookAt(0, height * 0.5, 0);
    ui.empty.hidden = true;
    setModelStatus('تم تحميل VRM محليًا');
    setStatus(ui.fileStatus, `${file.name} · ${Math.round(file.size / 1024 / 1024 * 10) / 10} MB`, 'success');
    ui.startCamera.disabled = false;
    ui.startMic.disabled = false;
    ui.calibrate.disabled = true;
    applyRestPose();
  } catch (error) {
    await stopCamera(false);
    stopMicrophone();
    disposeModel();
    ui.empty.hidden = false;
    ui.startCamera.disabled = true;
    ui.startMic.disabled = true;
    ui.calibrate.disabled = true;
    setModelStatus('تعذّر تحميل الملف');
    setStatus(ui.fileStatus, error?.message || 'تعذر فتح ملف VRM.', 'error');
  }
}

function applyRestPose() {
  for (const side of ['left', 'right']) {
    for (const part of ['Shoulder', 'UpperArm', 'LowerArm', 'Hand']) assignBoneRotation(`${side}${part}`);
    for (const digit of ['Thumb', 'Index', 'Middle', 'Ring', 'Little']) {
      for (const segment of ['Metacarpal', 'Proximal', 'Intermediate', 'Distal']) assignBoneRotation(`${side}${digit}${segment}`);
    }
  }
  assignBoneRotation('neck');
  assignBoneRotation('head');
  if (state.vrm?.expressionManager) {
    for (const name of new Set(Object.values(FACE_TO_VRM).concat(['happy', 'sad', 'angry', 'surprised', 'blinkLeft', 'blinkRight', 'aa', 'ou']))) {
      if (state.vrm.expressionManager.getExpression(name)) state.vrm.expressionManager.setValue(name, 0);
    }
  }
}

async function createTasks(delegate) {
  const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
  const create = async (Creator, options) => Creator.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_BASE + options.model, delegate }, runningMode: 'VIDEO', ...options.settings
  });
  const tasks = {};
  try {
    tasks.face = await create(FaceLandmarker, { model: 'face_landmarker.task', settings: { numFaces: 1, outputFaceBlendshapes: true, minFaceDetectionConfidence: 0.55, minFacePresenceConfidence: 0.55, minTrackingConfidence: 0.55 } });
    tasks.pose = await create(PoseLandmarker, { model: 'pose_landmarker_lite.task', settings: { numPoses: 1, outputSegmentationMasks: false, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 } });
    tasks.hands = await create(HandLandmarker, { model: 'hand_landmarker.task', settings: { numHands: 2, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 } });
    return tasks;
  } catch (error) {
    closeTasks(tasks);
    throw error;
  }
}
function closeTasks(tasks) {
  if (!tasks) return;
  for (const task of Object.values(tasks)) { try { task.close(); } catch {} }
}

function resetTrackingState() {
  state.face = state.pose = state.hands = null;
  state.faceSmooth = state.poseSmooth = state.handsSmooth = null;
  state.faceValues.clear();
  state.expressionSmooth.clear();
  applyRestPose();
}

async function recoverInferenceFailure(error) {
  if (state.delegate !== 'GPU' || !state.stream) {
    const message = `فشل الاستدلال المحلي: ${error?.message || 'خطأ غير معروف'}`;
    await stopCamera(false);
    setStatus(ui.cameraStatus, message, 'error');
    return;
  }
  if (state.fallbackPromise) return;
  const generation = state.cameraGeneration;
  const pending = (async () => {
    setStatus(ui.cameraStatus, 'تعطّل GPU أثناء الاستدلال؛ جارٍ إعادة التهيئة على CPU المحلي…');
    closeTasks(state.tasks);
    state.tasks = null;
    resetTrackingState();
    try {
      const tasks = await createTasks('CPU');
      if (state.stopping || state.cameraGeneration !== generation || !state.stream) { closeTasks(tasks); return; }
      state.tasks = tasks;
      state.delegate = 'CPU';
      state.lastInference = { face: 0, pose: 0, hands: 0 };
      state.lastVideoTime = { face: -1, pose: -1, hands: -1 };
      setStatus(ui.cameraStatus, 'استؤنف التتبع على CPU المحلي بعد فشل GPU. الأداء قد ينخفض.', 'success');
    } catch (cpuError) {
      if (state.cameraGeneration === generation && state.stream) {
        const message = `فشل GPU وCPU: ${cpuError?.message || error?.message || 'خطأ غير معروف'}`;
        await stopCamera(false);
        setStatus(ui.cameraStatus, message, 'error');
      }
    }
  })();
  state.fallbackPromise = pending;
  try { await pending; }
  finally { if (state.fallbackPromise === pending) state.fallbackPromise = null; }
}

async function startCamera() {
  if (state.stream) return;
  if (!state.vrm) {
    setStatus(ui.cameraStatus, 'حمّل ملف VRM محليًا أولًا؛ لن تُطلب صلاحية الكاميرا قبله.', 'error');
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    setStatus(ui.cameraStatus, 'يلزم متصفح آمن يدعم الكاميرا (HTTPS أو localhost).', 'error');
    return;
  }
  const session = ++state.cameraGeneration;
  state.stopping = false;
  state.cameraLost = false;
  ui.startCamera.disabled = true;
  ui.stopCamera.disabled = false;
  setStatus(ui.cameraStatus, 'بانتظار موافقتك ثم تحميل النماذج محليًا…');
  try {
    const stream = await navigator.mediaDevices.getUserMedia(buildCameraConstraints(ui.cameraDevice.value));
    if (state.stopping || state.cameraGeneration !== session) { stream.getTracks().forEach((track) => track.stop()); return; }
    state.stream = stream;
    ui.video.srcObject = stream;
    await ui.video.play();
    stream.getVideoTracks().forEach((track) => track.addEventListener('ended', onCameraLost, { once: true }));
    initializeRenderer();
    let delegate = 'GPU';
    try {
      state.tasks = await createTasks('GPU');
    } catch (gpuError) {
      closeTasks(state.tasks); state.tasks = null;
      setStatus(ui.cameraStatus, 'تعذّر إنشاء GPU؛ جارٍ استخدام CPU المحلي…');
      state.tasks = await createTasks('CPU');
      delegate = 'CPU';
    }
    if (state.stopping || state.cameraGeneration !== session || !state.stream) { closeTasks(state.tasks); state.tasks = null; return; }
    state.delegate = delegate;
    state.lastInference = { face: 0, pose: 0, hands: 0 };
    state.lastVideoTime = { face: -1, pose: -1, hands: -1 };
    ui.calibrate.disabled = true;
    setStatus(ui.cameraStatus, `التتبع يعمل محليًا عبر ${delegate}. لا تُرسل الصور إلى الشبكة.`, 'success');
    ui.performance.textContent = 'الأداء: معدل مستهدف منخفض · 640×360';
    ui.enterOutputMode.disabled = false;
    void refreshCameraDevices(stream.getVideoTracks()[0]?.getSettings?.().deviceId || '');
    state.fpsStart = performance.now(); state.fpsCount = 0;
  } catch (error) {
    const lost = state.cameraLost;
    await stopCamera(false);
    if (!lost) setStatus(ui.cameraStatus, error?.name === 'NotAllowedError' ? 'لم يُمنح إذن الكاميرا. يمكنك إعادة المحاولة بالضغط مجددًا.' : `تعذر تشغيل الكاميرا أو النماذج: ${error?.message || 'خطأ غير معروف'}`, 'error');
  }
}

async function stopCamera(showStatus = true) {
  if (state.outputMode) setOutputMode(false);
  state.cameraGeneration += 1;
  state.stopping = true;
  const stream = state.stream;
  state.stream = null;
  if (stream) stream.getTracks().forEach((track) => track.stop());
  ui.video.pause();
  ui.video.srcObject = null;
  closeTasks(state.tasks);
  state.tasks = null;
  state.delegate = '';
  state.fallbackPromise = null;
  state.face = state.pose = state.hands = null;
  state.faceSmooth = state.poseSmooth = state.handsSmooth = null;
  state.lastInference = { face: 0, pose: 0, hands: 0 };
  state.lastVideoTime = { face: -1, pose: -1, hands: -1 };
  state.faceValues.clear();
  state.expressionSmooth.clear();
  state.neutral = null;
  applyRestPose();
  ui.startCamera.disabled = !state.vrm;
  ui.stopCamera.disabled = true;
  ui.calibrate.disabled = true;
  ui.enterOutputMode.disabled = true;
  ui.fps.textContent = '— fps';
  ui.performance.textContent = 'الأداء: بانتظار التتبع';
  if (showStatus) setStatus(ui.cameraStatus, 'أُوقف التتبع وأُغلقت مسارات الكاميرا محليًا. يمكنك إعادة المحاولة.', 'success');
}

function onCameraLost() {
  if (state.stopping || state.cameraLost) return;
  state.cameraLost = true;
  void stopCamera(false).then(() => setStatus(ui.cameraStatus, 'اختفت الكاميرا أو أُغلقت. صُفّر التتبع وأُغلقت المسارات؛ اضغط إعادة المحاولة.', 'error'));
}

function mediaPoints(list) {
  return Array.isArray(list) && list.length ? list[0].map((point) => ({ x: point.x, y: point.y, z: point.z || 0, visibility: point.visibility })) : null;
}
function readBlendshapes(result) {
  const resultMap = new Map();
  const categories = result?.faceBlendshapes?.[0]?.categories || [];
  for (const item of categories) {
    const key = FACE_TO_VRM[item.categoryName];
    if (!key) continue;
    const score = clamp(item.score, 0, 1);
    resultMap.set(key, Math.max(resultMap.get(key) || 0, score));
  }
  return resultMap;
}
function updateFacePose() {
  const lm = state.faceSmooth;
  if (!lm || lm.length < 455) return null;
  const leftEye = lm[33], rightEye = lm[263], nose = lm[1];
  const midX = (leftEye.x + rightEye.x) / 2;
  const eyeY = (leftEye.y + rightEye.y) / 2;
  return {
    headYaw: clamp((nose.x - midX) * 2.6, -0.9, 0.9),
    headPitch: clamp((nose.y - eyeY - 0.075) * 4.5, -0.7, 0.7),
    leftArm: 0,
    rightArm: 0
  };
}
function trackBody() {
  const targets = bodyArmRotations(state.poseSmooth, state.neutral, state.limit);
  const legs = bodyLegRotations(state.poseSmooth, state.neutral, state.limit);
  for (const side of ['left', 'right']) {
    assignBoneRotation(`${side}UpperArm`, 0, 0, targets[side].upper);
    assignBoneRotation(`${side}LowerArm`, 0, 0, targets[side].forearm);
    assignBoneRotation(`${side}UpperLeg`, 0, 0, legs[side].upper);
    assignBoneRotation(`${side}LowerLeg`, 0, 0, legs[side].lower);
    assignBoneRotation(`${side}Foot`, 0, 0, legs[side].foot);
  }
}
const DIGITS = [
  { name: 'Thumb', points: [1, 2, 3, 4], bones: ['Metacarpal', 'Proximal', 'Distal'] },
  { name: 'Index', points: [5, 6, 7, 8], bones: ['Proximal', 'Intermediate', 'Distal'] },
  { name: 'Middle', points: [9, 10, 11, 12], bones: ['Proximal', 'Intermediate', 'Distal'] },
  { name: 'Ring', points: [13, 14, 15, 16], bones: ['Proximal', 'Intermediate', 'Distal'] },
  { name: 'Little', points: [17, 18, 19, 20], bones: ['Proximal', 'Intermediate', 'Distal'] }
];
function trackHands() {
  const landmarks = state.handsSmooth || [];
  const handedness = state.hands?.handedness || [];
  const seen = new Set();
  for (let handIndex = 0; handIndex < landmarks.length; handIndex += 1) {
    const list = landmarks[handIndex];
    const sideName = handedness[handIndex]?.[0]?.categoryName?.toLowerCase() === 'left' ? 'left' : 'right';
    seen.add(sideName);
    for (const digit of DIGITS) {
      const selected = digit.points.map((i) => list?.[i]).filter(Boolean);
      const curl = fingerFlexion(selected);
      digit.bones.forEach((segment, index) => {
        const boneIndex = Math.min(index + 1, selected.length - 1);
        assignBoneRotation(`${sideName}${digit.name}${segment}`, -clamp(curl * (boneIndex === 1 ? 0.45 : 0.3) * state.limit, 0, 0.85));
      });
    }
  }
  for (const side of ['left', 'right']) if (!seen.has(side)) {
    for (const digit of DIGITS) for (const segment of digit.bones) assignBoneRotation(`${side}${digit.name}${segment}`);
  }
}
const PRESENTATION_STATES = new Set(['idle', 'welcome', 'win', 'loss', 'dance']);
function setPresentationState(next) {
  if (!PRESENTATION_STATES.has(next)) return;
  state.presentationState = next;
  ui.presentationButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.presentationState === next)));
  if (ui.motionStatus) ui.motionStatus.textContent = state.featureEnabled ? `حالة العرض: ${next}` : 'حالات العرض متوقفة؛ فعّل مفتاح التجربة أولًا.';
}
function applyPresentationState(now) {
  if (!state.featureEnabled || state.presentationState === 'idle') return;
  const wave = Math.sin(now / 260);
  const pulse = Math.sin(now / 180) * 0.12;
  const pose = {
    welcome: { left: -0.55 + pulse, right: 0.82 + pulse, expression: 'happy' },
    win: { left: -0.9 + pulse, right: 0.9 - pulse, expression: 'happy' },
    loss: { left: 0.22, right: -0.22, expression: 'sad' },
    dance: { left: -0.48 + wave * 0.35, right: 0.48 - wave * 0.35, expression: 'happy' }
  }[state.presentationState];
  if (!pose) return;
  assignBoneRotation('leftUpperArm', 0, 0, pose.left);
  assignBoneRotation('rightUpperArm', 0, 0, pose.right);
  if (state.presentationState === 'dance') {
    assignBoneRotation('leftUpperLeg', wave * 0.18, 0, 0);
    assignBoneRotation('rightUpperLeg', -wave * 0.18, 0, 0);
  }
  if (state.vrm?.expressionManager?.getExpression(pose.expression)) state.vrm.expressionManager.setValue(pose.expression, 0.72);
}
function calibrate() {
  const sample = updateFacePose() || { headYaw: 0, headPitch: 0 };
  const left = armSample(state.poseSmooth, 'left'), right = armSample(state.poseSmooth, 'right');
  state.neutral = {
    ...calibrateNeutral(sample),
    leftUpperArm: left?.upper || 0, leftLowerArm: left?.forearm || 0,
    rightUpperArm: right?.upper || 0, rightLowerArm: right?.forearm || 0
  };
  setStatus(ui.cameraStatus, 'تم حفظ الوضع الظاهر بوصفه الوضع الطبيعي. قف باعتدال أمام الكاميرا.', 'success');
}

function infer(now) {
  const tasks = state.tasks;
  if (!tasks || state.fallbackPromise || !state.stream || ui.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
  let didWork = false;
  for (const [key, task] of [['face', tasks.face], ['pose', tasks.pose], ['hands', tasks.hands]]) {
    const interval = INFERENCE_INTERVAL[key];
    if (now - state.lastInference[key] < interval || state.lastVideoTime[key] === ui.video.currentTime) continue;
    state.lastInference[key] = now;
    state.lastVideoTime[key] = ui.video.currentTime;
    let result;
    try { result = task.detectForVideo(ui.video, Math.round(now)); }
    catch (error) { void recoverInferenceFailure(error); return; }
    if (key === 'face') {
      const facePoints = mediaPoints(result.faceLandmarks);
      state.faceSmooth = facePoints ? smoothLandmarks(state.faceSmooth, facePoints, 0.42) : null;
      state.faceValues = readBlendshapes(result);
    } else if (key === 'pose') {
      const points = mediaPoints(result.landmarks);
      state.poseSmooth = points ? smoothLandmarks(state.poseSmooth, points, 0.38) : null;
      state.pose = result;
    } else {
      const hands = result.landmarks || [];
      state.handsSmooth = hands.map((hand, index) => smoothLandmarks(state.handsSmooth?.[index], hand, 0.45));
      state.hands = result;
    }
    didWork = true;
  }
  ui.calibrate.disabled = !(state.faceSmooth || state.poseSmooth);
  if (didWork) {
    trackBody();
    trackHands();
    state.motionBridge.push({ head: updateFacePose(), body: bodyArmRotations(state.poseSmooth, state.neutral, state.limit), legs: bodyLegRotations(state.poseSmooth, state.neutral, state.limit) }, now);
    const sample = state.motionBridge.sample(now);
    if (sample && ui.motionStatus && state.featureEnabled) ui.motionStatus.textContent = `Motion Bridge محلي · عمر العينة ${Math.round(sample.ageMs)}ms`;
    state.fpsCount += 1;
    if (now - state.fpsStart >= 1500) {
      const fps = state.fpsCount * 1000 / (now - state.fpsStart);
      ui.fps.textContent = `${fps.toFixed(1)} fps inference`;
      state.fpsStart = now;
      state.fpsCount = 0;
    }
  }
}

function updateExpressions(delta) {
  const manager = state.vrm?.expressionManager;
  if (!manager) return;
  const targets = new Map(state.faceValues);
  if (state.audioLevel > 0) targets.set('aa', Math.max(targets.get('aa') || 0, state.audioLevel));
  const names = new Set([...state.faceValues.keys(), ...targets.keys(), 'happy', 'sad', 'angry', 'surprised', 'blinkLeft', 'blinkRight', 'aa', 'ou']);
  const alpha = clamp(delta * 8, 0.04, 0.55);
  for (const name of names) {
    const previous = state.expressionSmooth?.get(name) || 0;
    const next = smoothValue(previous, targets.get(name) || 0, alpha);
    state.expressionSmooth ||= new Map();
    state.expressionSmooth.set(name, next);
    if (manager.getExpression(name)) manager.setValue(name, next);
  }
}
function sampleMicrophone() {
  if (!state.analyser || !state.audioBuffer) return;
  state.analyser.getByteTimeDomainData(state.audioBuffer);
  state.audioMetrics = measureAudioFrame(state.audioBuffer, state.audioLevel, { gain: 10, alpha: 0.24 });
  state.audioLevel = state.audioMetrics.level;
  if (ui.audioLevel) ui.audioLevel.textContent = `الصوت: ${Math.round(state.audioLevel * 100)}% · RMS ${state.audioMetrics.rms.toFixed(3)}`;
}
function updateHead() {
  const raw = updateFacePose();
  if (!raw) { assignBoneRotation('neck'); assignBoneRotation('head'); return; }
  const delta = state.neutral ? applyNeutral(raw, state.neutral, { head: 0.65 * state.limit, arm: 1.25 * state.limit }) : raw;
  assignBoneRotation('head', clamp(delta.headPitch, -0.48, 0.48), clamp(-delta.headYaw, -0.55, 0.55), 0);
}
function renderLoop(now) {
  state.animationFrame = requestAnimationFrame(renderLoop);
  if (!state.renderer) return;
  const delta = Math.min(0.05, state.lastFrame ? (now - state.lastFrame) / 1000 : 1 / 60);
  state.lastFrame = now;
  if (state.vrm) {
    infer(now);
    updateHead();
    applyPresentationState(now);
    sampleMicrophone();
    updateExpressions(delta);
    state.vrm.update(delta);
  }
  state.renderer.render(state.scene, state.camera);
}

async function startMicrophone() {
  if (state.micStream) { stopMicrophone(); return; }
  if (!state.vrm) { setStatus(ui.micStatus, 'حمّل ملف VRM محليًا أولًا؛ لن يُطلب إذن الميكروفون قبله.', 'error'); return; }
  if (!navigator.mediaDevices?.getUserMedia) { setStatus(ui.micStatus, 'الميكروفون غير مدعوم في هذا المتصفح.', 'error'); return; }
  const session = ++state.micGeneration;
  ui.startMic.disabled = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
    if (session !== state.micGeneration || !state.vrm) { stream.getTracks().forEach((track) => track.stop()); return; }
    state.micStream = stream;
    state.audioContext = new AudioContext();
    await state.audioContext.resume();
    state.analyser = state.audioContext.createAnalyser();
    state.analyser.fftSize = 256;
    state.audioBuffer = new Uint8Array(state.analyser.fftSize);
    state.mediaSource = state.audioContext.createMediaStreamSource(stream);
    state.mediaSource.connect(state.analyser);
    ui.startMic.textContent = 'إيقاف الميكروفون';
    setStatus(ui.micStatus, 'المستوى الصوتي محلي فقط؛ لا يُسجّل ولا يُرسل.', 'success');
  } catch (error) {
    if (session === state.micGeneration) {
      stopMicrophone();
      setStatus(ui.micStatus, error?.message || 'لم يُمنح إذن الميكروفون أو تعذّر تشغيله.', 'error');
    }
  } finally { ui.startMic.disabled = !state.vrm; }
}
function stopMicrophone() {
  state.micGeneration += 1;
  state.micStream?.getTracks().forEach((track) => track.stop());
  state.micStream = null;
  try { state.mediaSource?.disconnect(); } catch {}
  state.mediaSource = null;
  state.analyser = null;
  state.audioBuffer = null;
  state.audioLevel = 0;
  if (state.audioContext) void state.audioContext.close();
  state.audioContext = null;
  ui.startMic.textContent = 'السماح بالميكروفون';
  setStatus(ui.micStatus, 'الميكروفون متوقف. إذنه منفصل واختياري.');
}

ui.file.addEventListener('change', (event) => { const file = event.target.files?.[0]; if (file) void loadVrmFile(file); event.target.value = ''; });
ui.startCamera.addEventListener('click', () => void startCamera());
ui.stopCamera.addEventListener('click', () => void stopCamera());
ui.refreshCameras.addEventListener('click', () => void refreshCameraDevices());
ui.cameraDevice.addEventListener('change', () => {
  if (!state.stream || state.cameraSwitching) return;
  const selectedDeviceId = ui.cameraDevice.value;
  state.cameraSwitching = true;
  void (async () => {
    try {
      await switchCameraSource(selectedDeviceId, {
        stopCamera,
        selectDevice: (deviceId) => { ui.cameraDevice.value = deviceId; },
        startCamera
      });
    } finally {
      state.cameraSwitching = false;
      void refreshCameraDevices();
    }
  })();
});
ui.outputBackground.addEventListener('change', syncOutputBackground);
ui.enterOutputMode.addEventListener('click', () => setOutputMode(true));
ui.exitOutputMode.addEventListener('click', () => setOutputMode(false));
window.addEventListener('keydown', (event) => { if (event.key === 'Escape' && state.outputMode) setOutputMode(false); });
syncOutputBackground();
navigator.mediaDevices?.addEventListener?.('devicechange', () => void refreshCameraDevices());
ui.calibrate.addEventListener('click', calibrate);
ui.startMic.addEventListener('click', () => void startMicrophone());
ui.motionLimit.addEventListener('input', () => { state.limit = Number(ui.motionLimit.value) / 100; ui.motionLimitValue.value = `${ui.motionLimit.value}%`; });
ui.featureToggle?.addEventListener('change', () => {
  state.featureEnabled = writeMarooFeatureFlag(ui.featureToggle.checked);
  document.body.dataset.marooFeature = state.featureEnabled ? 'enabled' : 'disabled';
  if (ui.featureStatus) ui.featureStatus.textContent = state.featureEnabled ? 'مفعّل محليًا للمختبر فقط؛ لا يغيّر مخرج البرنامج.' : 'متوقف افتراضيًا لحماية مخرج البث.';
  setPresentationState(state.presentationState);
});
ui.presentationButtons.forEach((button) => button.addEventListener('click', () => setPresentationState(button.dataset.presentationState)));
if (ui.featureToggle) ui.featureToggle.checked = state.featureEnabled;
if (ui.featureStatus) ui.featureStatus.textContent = state.featureEnabled ? 'مفعّل محليًا للمختبر فقط؛ لا يغيّر مخرج البرنامج.' : 'متوقف افتراضيًا لحماية مخرج البث.';
document.body.dataset.marooFeature = state.featureEnabled ? 'enabled' : 'disabled';
setPresentationState('idle');
window.addEventListener('pagehide', () => { void stopCamera(false); stopMicrophone(); closeTasks(state.tasks); cancelAnimationFrame(state.animationFrame); state.renderer?.dispose(); disposeModel(); }, { once: true });
initializeRenderer();
