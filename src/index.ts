import {
	World,
	PanelUI,
	BoxGeometry,
	CylinderGeometry,
	Mesh,
	MeshStandardMaterial,
	MeshBasicMaterial,
	Color,
	Vector3,
	Group,
	AmbientLight,
	PointLight,
	SphereGeometry,
	LineSegments,
	BufferGeometry,
	LineBasicMaterial,
	Float32BufferAttribute,
} from '@iwsdk/core';
import { GameManager } from './game';
import { GameLoopSystem, UISystem } from './systems';

async function main() {
	const container = document.getElementById('scene-container') as HTMLDivElement;

	const world = await World.create(container, {
		xr: { offer: 'once' },
		render: {
			defaultLighting: false,
			near: 0.01,
			far: 200,
			camera: { position: [0, 1.6, 1], lookAt: [0, 1.4, -2] },
		},
		input: { canvasPointerEvents: true },
		features: {
			grabbing: false,
			locomotion: false,
			physics: false,
		},
	});

	// ─── Environment ───
	createEnvironment(world);

	// ─── Game Manager ───
	const game = new GameManager(world);

	// ─── Panel Entities ───
	const panelZ = -1.8;
	const panelY = 1.5;
	const panelConfigs: { key: string; config: string; pos: [number, number, number]; visible: boolean }[] = [
		{ key: 'menu', config: './ui/menu.json', pos: [0, panelY, panelZ], visible: true },
		{ key: 'hud', config: './ui/hud.json', pos: [0, 2.2, -0.8], visible: false },
		{ key: 'results', config: './ui/results.json', pos: [0, panelY, panelZ], visible: false },
		{ key: 'levelSelect', config: './ui/levelselect.json', pos: [0, panelY, panelZ], visible: false },
		{ key: 'settings', config: './ui/settings.json', pos: [0, panelY, panelZ], visible: false },
		{ key: 'pause', config: './ui/pause.json', pos: [0, panelY, panelZ], visible: false },
		{ key: 'achievements', config: './ui/achievements.json', pos: [0, panelY, panelZ], visible: false },
		{ key: 'tutorial', config: './ui/tutorial.json', pos: [0, panelY, panelZ], visible: false },
	];

	const panelEntities: Record<string, import('@iwsdk/core').Entity> = {};
	for (const pc of panelConfigs) {
		const group = new Group();
		// Position hidden panels far below; only menu starts visible
		group.position.set(pc.pos[0], pc.visible ? pc.pos[1] : -50, pc.pos[2]);
		group.scale.set(1.8, 1.8, 1.8);
		const entity = world.createTransformEntity(group);
		entity.addComponent(PanelUI, { config: pc.config });
		panelEntities[pc.key] = entity;
	}
	game.panelEntities = panelEntities;

	// ─── Systems ───
	world.registerSystem(GameLoopSystem);
	world.registerSystem(UISystem);

	const gameLoop = world.getSystem(GameLoopSystem)!;
	gameLoop.setRefs({ game });

	const uiSystem = world.getSystem(UISystem)!;
	uiSystem.setRefs({ game });
	const panelPositions: Record<string, [number, number, number]> = {};
	for (const pc of panelConfigs) {
		panelPositions[pc.key] = pc.pos;
	}
	uiSystem.setPanelEntities(panelEntities, panelPositions);

	// ─── Init ───
	game.init();
}

function createEnvironment(world: World) {
	const scene = world.scene;

	// Ambient light
	const ambient = new AmbientLight(new Color('#112233'), 0.4);
	scene.add(ambient);

	// Key lights
	const keyLight1 = new PointLight(new Color('#00ccff'), 8, 20);
	keyLight1.position.set(-3, 3, -1);
	scene.add(keyLight1);

	const keyLight2 = new PointLight(new Color('#0088ff'), 6, 20);
	keyLight2.position.set(3, 3, -3);
	scene.add(keyLight2);

	const keyLight3 = new PointLight(new Color('#00ffcc'), 4, 15);
	keyLight3.position.set(0, 0.5, -2);
	scene.add(keyLight3);

	// ─── Floor ───
	const floorGeo = new BoxGeometry(12, 0.02, 12);
	const floorMat = new MeshStandardMaterial({
		color: new Color('#060a12'),
		metalness: 0.9,
		roughness: 0.2,
	});
	const floor = new Mesh(floorGeo, floorMat);
	floor.position.set(0, -0.01, -2);
	scene.add(floor);

	// Floor grid lines
	const gridLines = createGridLines(12, 12, 24, '#0a2a3a');
	gridLines.position.set(0, 0.005, -2);
	gridLines.rotation.x = -Math.PI / 2;
	scene.add(gridLines);

	// ─── Ceiling ───
	const ceilGeo = new BoxGeometry(12, 0.02, 12);
	const ceilMat = new MeshStandardMaterial({
		color: new Color('#040810'),
		metalness: 0.9,
		roughness: 0.3,
	});
	const ceil = new Mesh(ceilGeo, ceilMat);
	ceil.position.set(0, 4, -2);
	scene.add(ceil);

	// Ceiling grid
	const ceilGrid = createGridLines(12, 12, 24, '#081828');
	ceilGrid.position.set(0, 3.99, -2);
	ceilGrid.rotation.x = -Math.PI / 2;
	scene.add(ceilGrid);

	// ─── Walls ───
	const wallMat = new MeshStandardMaterial({
		color: new Color('#050a14'),
		metalness: 0.8,
		roughness: 0.3,
	});

	// Back wall
	const backWall = new Mesh(new BoxGeometry(12, 4, 0.05), wallMat);
	backWall.position.set(0, 2, -8);
	scene.add(backWall);

	// Side walls
	const leftWall = new Mesh(new BoxGeometry(0.05, 4, 12), wallMat.clone());
	leftWall.position.set(-6, 2, -2);
	scene.add(leftWall);

	const rightWall = new Mesh(new BoxGeometry(0.05, 4, 12), wallMat.clone());
	rightWall.position.set(6, 2, -2);
	scene.add(rightWall);

	// ─── Pillars ───
	const pillarMat = new MeshStandardMaterial({
		color: new Color('#0a1520'),
		emissive: new Color('#001a2a'),
		emissiveIntensity: 0.3,
		metalness: 0.9,
		roughness: 0.2,
	});

	const pillarPositions: [number, number][] = [
		[-5, -6], [5, -6], [-5, 2], [5, 2],
	];

	for (const [px, pz] of pillarPositions) {
		const pillar = new Mesh(
			new CylinderGeometry(0.12, 0.12, 4, 8),
			pillarMat,
		);
		pillar.position.set(px, 2, pz);
		scene.add(pillar);

		// Pillar accent ring
		const ring = new Mesh(
			new CylinderGeometry(0.16, 0.16, 0.06, 8),
			new MeshStandardMaterial({
				color: new Color('#00ccff'),
				emissive: new Color('#00aadd'),
				emissiveIntensity: 1.5,
			}),
		);
		ring.position.set(px, 0.5, pz);
		scene.add(ring);
	}

	// ─── Ambient orbs ───
	const orbMat = new MeshStandardMaterial({
		color: new Color('#00ccff'),
		emissive: new Color('#0088bb'),
		emissiveIntensity: 3,
		transparent: true,
		opacity: 0.6,
	});

	const orbPositions: [number, number, number][] = [
		[-4, 3.2, -5], [4, 3.2, -5], [0, 3.5, -7],
		[-3, 0.3, -1], [3, 0.3, -1],
	];

	for (const [ox, oy, oz] of orbPositions) {
		const orb = new Mesh(new SphereGeometry(0.06, 12, 12), orbMat);
		orb.position.set(ox, oy, oz);
		scene.add(orb);
	}

	// ─── Wall accent strips ───
	const stripMat = new MeshStandardMaterial({
		color: new Color('#00aacc'),
		emissive: new Color('#006688'),
		emissiveIntensity: 1.0,
	});

	const strip1 = new Mesh(new BoxGeometry(12, 0.03, 0.03), stripMat);
	strip1.position.set(0, 0.5, -7.97);
	scene.add(strip1);

	const strip2 = new Mesh(new BoxGeometry(12, 0.03, 0.03), stripMat);
	strip2.position.set(0, 3.5, -7.97);
	scene.add(strip2);
}

function createGridLines(width: number, height: number, divisions: number, color: string): LineSegments {
	const positions: number[] = [];
	const step = width / divisions;
	const halfW = width / 2;
	const halfH = height / 2;

	for (let i = 0; i <= divisions; i++) {
		const x = -halfW + i * step;
		positions.push(x, -halfH, 0, x, halfH, 0);
	}
	const stepsH = Math.floor(height / step);
	for (let i = 0; i <= stepsH; i++) {
		const y = -halfH + i * step;
		positions.push(-halfW, y, 0, halfW, y, 0);
	}

	const geo = new BufferGeometry();
	geo.setAttribute('position', new Float32BufferAttribute(positions, 3));

	return new LineSegments(geo, new LineBasicMaterial({ color: new Color(color) }));
}

main().catch(console.error);
;
