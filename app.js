import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { compactEpisode, computeTextureMetrics } from './texture.js';

const $ = selector => document.querySelector(selector);
const canvas = $('#stage'), statusEl = $('#status'), marker = $('#touchMarker');
const ui = {
  contact: $('#contact'), duration: $('#duration'), samples: $('#samples'), episodes: $('#episodes'),
  memoryState: $('#memoryState'), traceEnergy: $('#traceEnergy'), intensity: $('#intensity'),
  intensityValue: $('#intensityValue'), currentIntensity: $('#currentIntensity'), log: $('#eventLog'),
  bridgeUrl: $('#bridgeUrl'), bridgeStatus: $('#bridgeStatus'), motorBox: $('#motorBox'),
  recentEpisodes: $('#recentEpisodes'), blindStatus: $('#blindStatus'), perceptionNote: $('#perceptionNote'),
};
const DBKEY = 'metis_body_memory_v03', BRIDGEKEY = 'metis_bridge_url_v03';
const CALIBRATION_REFS = [
  { intensity: 0.10, observation: 'quasi sotto-soglia ma classificabile' },
  { intensity: 0.40, observation: 'TAT chiaro' },
  { intensity: 0.59, observation: 'molto ricco; candidato zona ottimale' },
  { intensity: 1.00, observation: 'forte; bordo saturazione' },
];
const newCalibration = () => ({ id: crypto.randomUUID?.() || String(Date.now()), startedAt: Date.now(), tests: [], activeTest: null });
const defaultMemory = () => ({
  version: '0.4', createdAt: Date.now(), updatedAt: Date.now(), episodes: [], trace: {},
  session: { id: crypto.randomUUID?.() || String(Date.now()), startedAt: Date.now(), contacts: 0 },
  calibration: newCalibration(),
});
function migrateMemory(value) {
  if (!value || !['0.3', '0.4'].includes(value.version)) return defaultMemory();
  return { ...value, version: '0.4', calibration: value.calibration || newCalibration() };
}
function loadMemory() { try { return migrateMemory(JSON.parse(localStorage.getItem(DBKEY))); } catch { return defaultMemory(); } }
let memory = loadMemory(), bridgeUrl = (localStorage.getItem(BRIDGEKEY) || 'http://localhost:8787').replace(/\/$/, '');
ui.bridgeUrl.value = bridgeUrl;
const traceEnergy = () => Object.values(memory.trace).reduce((sum, value) => sum + value, 0);
function saveMemory() { memory.updatedAt = Date.now(); localStorage.setItem(DBKEY, JSON.stringify(memory)); updateMemoryUI(); }
function recentEpisodes() { return memory.episodes.slice(-10).reverse().map(compactEpisode); }
function updateMemoryUI() {
  ui.intensity.disabled = Boolean(memory.calibration.activeTest && !memory.calibration.activeTest.revealed);
  ui.episodes.textContent = memory.episodes.length;
  ui.memoryState.textContent = memory.episodes.length ? 'persistente' : 'vuota';
  ui.traceEnergy.textContent = traceEnergy().toFixed(3);
  ui.currentIntensity.textContent = memory.calibration.activeTest && !memory.calibration.activeTest.revealed ? 'cieca' : (+ui.intensity.value).toFixed(2);
  ui.recentEpisodes.innerHTML = recentEpisodes().map(episode => {
    const texture = episode.texture;
    return `<li><b>${episode.intensity.toFixed(2)}</b> · ${episode.duration_ms} ms · ${episode.sampleCount} campioni${texture ? `<small>C ${texture.localContinuity.toFixed(3)} · D ${texture.localDiscontinuity.toFixed(3)} · G ${texture.granularity.toFixed(5)} · R ${texture.regularity.toFixed(3)} · P ${texture.periodicity.toFixed(3)}</small>` : '<small>episodio legacy · metriche non disponibili</small>'}</li>`;
  }).join('') || '<li>Nessun episodio.</li>';
  const test = memory.calibration.activeTest;
  ui.blindStatus.textContent = !test ? 'Nessun test cieco attivo.' : test.revealed ? `Reveal: intensità ${test.intensity.toFixed(2)}` : 'Stimolo pronto. L’intensità resta nascosta fino al reveal.';
}
function bodyState() {
  const last = memory.episodes.at(-1) || null;
  return {
    protocol: 'METIS_SOMATIC_STATE_V0.3', schemaVersion: 2, generatedAt: Date.now(), trace: memory.trace,
    recentEpisodes: recentEpisodes(),
    state: {
      traceEnergy: traceEnergy(), episodeCount: memory.episodes.length,
      sessionContacts: memory.session.contacts, sessionStartedAt: memory.session.startedAt,
      lastEpisode: last ? compactEpisode(last) : null,
    },
  };
}
async function bridgeFetch(path, options = {}) {
  if (!bridgeUrl) throw new Error('Bridge URL non configurato');
  return fetch(`${bridgeUrl}${path}`, { ...options, headers: { 'content-type': 'application/json', ...(options.headers || {}) } });
}
async function syncBridge(reason = 'manual') {
  if (!bridgeUrl) return;
  try {
    const response = await bridgeFetch('/api/body-state', { method: 'POST', body: JSON.stringify({ reason, bodyState: bodyState() }) });
    if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
    const output = await response.json();
    ui.bridgeStatus.textContent = `Bridge connesso · rev ${output.revision} · ${new Date().toLocaleTimeString()}`;
  } catch (error) { ui.bridgeStatus.textContent = `Bridge errore: ${error.message}`; }
}
async function pollMotor() {
  if (!bridgeUrl) return;
  try { const response = await bridgeFetch('/api/motor-intent'); if (response.ok) { const value = await response.json(); ui.motorBox.textContent = value.intent ? `INTENZIONE MOTORIA: ${JSON.stringify(value.intent)}` : 'Nessuna intenzione motoria ricevuta.'; } } catch {}
}
$('#saveBridge').onclick = async () => {
  bridgeUrl = ui.bridgeUrl.value.trim().replace(/\/$/, ''); localStorage.setItem(BRIDGEKEY, bridgeUrl);
  try { const response = await bridgeFetch('/health'); if (!response.ok) throw new Error(String(response.status)); const value = await response.json(); ui.bridgeStatus.textContent = `Connesso a ${value.name} ${value.version}`; await syncBridge('bridge-test'); } catch (error) { ui.bridgeStatus.textContent = `Non raggiungibile: ${error.message}`; }
};
$('#syncNow').onclick = () => syncBridge('manual');

const scene = new THREE.Scene(); scene.background = new THREE.Color(0x09080d);
const camera = new THREE.PerspectiveCamera(32, 1, .01, 100); camera.position.set(0, .1, 3.8);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
scene.add(new THREE.HemisphereLight(0xffffff, 0x241d2c, 2.1));
const key = new THREE.DirectionalLight(0xffffff, 3); key.position.set(2.5, 3.5, 4); scene.add(key);
const rim = new THREE.DirectionalLight(0xa783c4, 1.8); rim.position.set(-3, 1, -2); scene.add(rim);
const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true;
let hand = null, meshes = [], mode = 'view', active = null, handBounds = null;
const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
function fit(object) { const box = new THREE.Box3().setFromObject(object), size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3()); object.position.sub(center); handBounds = new THREE.Box3().setFromObject(object); const dimension = Math.max(size.x, size.y, size.z), angle = camera.fov * Math.PI / 180, distance = (dimension / 2) / Math.tan(angle / 2) * 1.35; camera.position.set(0, 0, distance); camera.near = Math.max(.001, distance / 100); camera.far = distance * 100; camera.updateProjectionMatrix(); controls.target.set(0, 0, 0); controls.update(); }
new GLTFLoader().load('./metis_hand.glb', gltf => { hand = gltf.scene; scene.add(hand); hand.traverse(object => { if (object.isMesh) { meshes.push(object); object.frustumCulled = false; if (object.material?.map) object.material.map.colorSpace = THREE.SRGBColorSpace; } }); fit(hand); statusEl.textContent = `mano pronta · ${memory.episodes.length} episodi`; updateMemoryUI(); }, undefined, error => { statusEl.textContent = 'errore GLB'; ui.log.textContent = String(error); });
function setMode(next) { mode = next; controls.enabled = next === 'view'; $('#viewMode').classList.toggle('active', next === 'view'); $('#touchMode').classList.toggle('active', next === 'touch'); statusEl.textContent = next === 'touch' ? 'modalità tatto · bridge attivo' : 'modalità vista'; if (next === 'view') marker.hidden = true; }
$('#viewMode').onclick = () => setMode('view'); $('#touchMode').onclick = () => setMode('touch'); $('#resetView').onclick = () => hand && fit(hand);
ui.intensity.oninput = () => { ui.intensityValue.textContent = (+ui.intensity.value).toFixed(2); if (active) active.intensity = +ui.intensity.value; updateMemoryUI(); };
function hit(event) { const rect = canvas.getBoundingClientRect(); pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1; pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1; raycaster.setFromCamera(pointer, camera); const intersection = raycaster.intersectObjects(meshes, false)[0]; if (!intersection) return null; const local = intersection.object.worldToLocal(intersection.point.clone()); return { mesh: intersection.object.name || 'mesh', face: intersection.faceIndex ?? null, uv: intersection.uv ? [intersection.uv.x, intersection.uv.y] : null, local: [local.x, local.y, local.z] }; }
function normPoint(local) { if (!handBounds) return [0, 0, 0]; const min = handBounds.min, max = handBounds.max; return local.map((value, index) => { const low = [min.x, min.y, min.z][index], high = [max.x, max.y, max.z][index]; return Math.max(0, Math.min(1, (value - low) / (high - low || 1))); }); }
function binKey(normalized) { return normalized.map(value => Math.max(0, Math.min(11, Math.floor(value * 12)))).join(':'); }
function reinforce(sample, amount) { const keyName = binKey(normPoint(sample.local)); memory.trace[keyName] = (memory.trace[keyName] || 0) + amount; for (const traceKey in memory.trace) { if (traceKey !== keyName) memory.trace[traceKey] *= .9995; if (memory.trace[traceKey] < .0001) delete memory.trace[traceKey]; } }
function markerAt(event, on = true) { if (!on) { marker.hidden = true; return; } const rect = canvas.parentElement.getBoundingClientRect(); marker.hidden = false; marker.style.left = `${event.clientX - rect.left}px`; marker.style.top = `${event.clientY - rect.top}px`; }
function begin(event, intersection) { const test = memory.calibration.activeTest; active = { id: crypto.randomUUID?.() || String(Date.now()), startedAt: Date.now(), startPerf: performance.now(), intensity: test && !test.revealed ? test.intensity : +ui.intensity.value, calibrationTestId: test && !test.revealed ? test.id : null, samples: [] }; sample(event, intersection); }
function sample(event, intersection) { if (!active || !intersection) return; const value = { t_ms: Math.round(performance.now() - active.startPerf), mesh: intersection.mesh, face: intersection.face, uv: intersection.uv, local: intersection.local, intensity: active.intensity }; active.samples.push(value); reinforce(value, Math.max(.001, active.intensity * .01)); }
async function end() {
  if (!active) return; active.endedAt = Date.now(); active.duration_ms = Math.round(performance.now() - active.startPerf);
  const texture = computeTextureMetrics(active.samples, value => normPoint(value.local));
  const episode = { id: active.id, startedAt: active.startedAt, endedAt: active.endedAt, duration_ms: active.duration_ms, intensity: active.intensity, sampleCount: active.samples.length, calibrationTestId: active.calibrationTestId, rawSamples: active.samples.map(value => ({ ...value, norm: normPoint(value.local) })), path: active.samples.filter((_, index) => index % Math.max(1, Math.floor(active.samples.length / 40)) === 0).map(value => ({ t_ms: value.t_ms, norm: normPoint(value.local), intensity: value.intensity })), texture };
  memory.episodes.push(episode); if (memory.episodes.length > 500) memory.episodes.shift(); memory.session.contacts += 1;
  if (episode.calibrationTestId) { const test = memory.calibration.activeTest; test.episodeId = episode.id; test.completedAt = Date.now(); memory.calibration.tests.push({ ...test }); }
  active = null; markerAt(null, false); saveMemory(); ui.log.textContent = `Episodio salvato · ${episode.duration_ms} ms · ${episode.sampleCount} campioni\nMetriche primitive calcolate. Sincronizzazione Bridge…`; await syncBridge('touch-ended');
}
function update() { ui.contact.textContent = active ? '1' : '0'; if (active) { ui.duration.textContent = `${Math.round(performance.now() - active.startPerf)} ms`; ui.samples.textContent = active.samples.length; } }
canvas.addEventListener('pointerdown', event => { if (mode !== 'touch') return; event.preventDefault(); const intersection = hit(event); if (!intersection) return; canvas.setPointerCapture?.(event.pointerId); markerAt(event); begin(event, intersection); });
canvas.addEventListener('pointermove', event => { if (mode !== 'touch' || !active) return; event.preventDefault(); const intersection = hit(event); if (intersection) { markerAt(event); sample(event, intersection); } });
canvas.addEventListener('pointerup', event => { if (mode === 'touch') { event.preventDefault(); end(); } }); canvas.addEventListener('pointercancel', end);
function download(name, value) { const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }), anchor = document.createElement('a'); anchor.href = URL.createObjectURL(blob); anchor.download = name; anchor.click(); URL.revokeObjectURL(anchor.href); }
$('#exportMemory').onclick = () => download(`metis-body-memory-${Date.now()}.json`, memory);
$('#blindRecall').onclick = () => download(`metis-body-state-${Date.now()}.json`, bodyState());
$('#newBlindTest').onclick = () => { const reference = CALIBRATION_REFS[Math.floor(Math.random() * CALIBRATION_REFS.length)]; memory.calibration.activeTest = { id: crypto.randomUUID?.() || String(Date.now()), createdAt: Date.now(), intensity: reference.intensity, referenceObservation: reference.observation, revealed: false }; ui.intensity.disabled = true; saveMemory(); };
$('#revealBlind').onclick = () => { const test = memory.calibration.activeTest; if (!test) return; test.revealed = true; test.revealedAt = Date.now(); test.perceptionNote = ui.perceptionNote.value.trim(); const saved = memory.calibration.tests.find(value => value.id === test.id); if (saved) Object.assign(saved, test); ui.intensity.disabled = false; saveMemory(); };
$('#exportCalibration').onclick = () => download(`metis-calibration-session-${Date.now()}.json`, { schema: 'METIS_CALIBRATION_SESSION_V1', exportedAt: Date.now(), referenceObservations: CALIBRATION_REFS, session: memory.calibration, episodes: memory.episodes.filter(episode => episode.calibrationTestId) });
$('#resetCalibration').onclick = () => { if (confirm('Azzerare solo la sessione di calibrazione? La memoria somatica persistente resterà intatta.')) { memory.calibration = newCalibration(); ui.intensity.disabled = false; ui.perceptionNote.value = ''; saveMemory(); ui.log.textContent = 'Sessione di calibrazione azzerata. Memoria somatica conservata.'; } };
$('#clearSession').onclick = () => { memory.session = { id: crypto.randomUUID?.() || String(Date.now()), startedAt: Date.now(), contacts: 0 }; saveMemory(); syncBridge('session-closed'); ui.log.textContent = 'Sessione di contatto chiusa. Memoria storica conservata.'; };
$('#wipeMemory').onclick = () => { if (confirm('Cancellare davvero tutta la memoria sensoriale locale?')) { memory = defaultMemory(); saveMemory(); syncBridge('memory-wiped'); ui.log.textContent = 'Memoria sensoriale locale cancellata.'; } };
function resize() { const rect = canvas.getBoundingClientRect(), width = Math.max(1, rect.width | 0), height = Math.max(1, rect.height | 0); if (canvas.width !== width || canvas.height !== height) { renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix(); } }
let lastPoll = 0; function loop(time) { resize(); controls.update(); update(); renderer.render(scene, camera); if (time - lastPoll > 1500) { lastPoll = time; pollMotor(); } requestAnimationFrame(loop); } requestAnimationFrame(loop); updateMemoryUI();
