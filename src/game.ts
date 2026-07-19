import {
	World,
	Entity,
	RayInteractable,
	BoxGeometry,
	Mesh,
	MeshStandardMaterial,
	Color,
	Vector3,
} from '@iwsdk/core';
import { ProceduralAudio } from './audio';

export type GameState =
	| 'menu'
	| 'playing'
	| 'paused'
	| 'results'
	| 'levelselect'
	| 'settings'
	| 'achievements'
	| 'tutorial';
export type GameMode = 'classic' | 'random' | 'speed' | 'zen';

const MODES: GameMode[] = ['classic', 'random', 'speed', 'zen'];
const MODE_NAMES: Record<GameMode, string> = {
	classic: 'Classic',
	random: 'Random',
	speed: 'Speed',
	zen: 'Zen',
};
const GRID_SIZES = [3, 4, 5, 6];

const COLOR_SCHEMES = [
	{ name: 'Cyan', on: '#00ffff', onEmissive: '#00bbcc', off: '#0a1a2a', offEmissive: '#050d15' },
	{ name: 'Green', on: '#00ff88', onEmissive: '#00bb66', off: '#0a1a1a', offEmissive: '#050d0d' },
	{ name: 'Magenta', on: '#ff44ff', onEmissive: '#bb22bb', off: '#1a0a1a', offEmissive: '#0d050d' },
	{ name: 'Gold', on: '#ffcc00', onEmissive: '#bb9900', off: '#1a1a0a', offEmissive: '#0d0d05' },
];

interface GridCell {
	entity: Entity;
	mesh: Mesh;
	row: number;
	col: number;
}

interface Achievement {
	id: string;
	name: string;
	desc: string;
}

const ACHIEVEMENTS: Achievement[] = [
	{ id: 'first_light', name: 'First Light', desc: 'Complete your first puzzle' },
	{ id: 'speed_demon', name: 'Speed Demon', desc: 'Complete a puzzle in under 10s' },
	{ id: 'perfectionist', name: 'Perfectionist', desc: 'Complete in minimum moves' },
	{ id: 'grid3', name: 'Grid Master 3x3', desc: 'Complete all 3x3 classic levels' },
	{ id: 'grid4', name: 'Grid Master 4x4', desc: 'Complete all 4x4 classic levels' },
	{ id: 'grid5', name: 'Grid Master 5x5', desc: 'Complete all 5x5 classic levels' },
	{ id: 'grid6', name: 'Grid Master 6x6', desc: 'Complete all 6x6 classic levels' },
	{ id: 'zen_master', name: 'Zen Master', desc: 'Solve 10 puzzles in Zen mode' },
	{ id: 'speed_runner', name: 'Speed Runner', desc: 'Solve 10 puzzles in Speed mode' },
	{ id: 'century', name: 'Century', desc: 'Make 100 total moves' },
	{ id: 'thousand', name: 'Thousand', desc: 'Make 1000 total moves' },
	{ id: 'puzzle_pro', name: 'Puzzle Pro', desc: 'Solve 25 puzzles total' },
	{ id: 'puzzle_legend', name: 'Puzzle Legend', desc: 'Solve 100 puzzles total' },
	{ id: 'three_stars', name: 'Three Stars', desc: 'Earn 3 stars on any level' },
	{ id: 'star_collector', name: 'Star Collector', desc: 'Earn 30 total stars' },
	{ id: 'efficient', name: 'Efficient', desc: 'Solve with 5 moves or fewer' },
	{ id: 'lightning', name: 'Lightning', desc: 'Speed mode with 30+ seconds left' },
	{ id: 'marathon', name: 'Marathon', desc: 'Play for 30 minutes total' },
	{ id: 'blackout', name: 'Blackout', desc: 'Solve a 6x6 puzzle' },
	{ id: 'illuminated', name: 'Illuminated', desc: 'Unlock all other achievements' },
];

interface SaveData {
	unlockedAchievements: string[];
	levelStars: Record<string, number>;
	totalMoves: number;
	totalSolved: number;
	totalPlayTime: number;
	zenSolved: number;
	speedSolved: number;
	volume: number;
	colorScheme: number;
}

export class GameManager {
	world: World;
	audio: ProceduralAudio;

	state: GameState = 'menu';
	mode: GameMode = 'classic';
	gridSize = 5;
	level = 1;
	maxLevel = 10;

	grid: boolean[][] = [];
	cells: GridCell[] = [];
	cursorRow = 0;
	cursorCol = 0;
	showCursor = false;
	cursorMesh: Mesh | null = null;
	cursorEntity: Entity | null = null;

	backboardEntity: Entity | null = null;

	moves = 0;
	timeElapsed = 0;
	speedTimeLimit = 60;
	score = 0;
	stars = 0;
	minMoves = 0;

	totalMoves = 0;
	totalSolved = 0;
	totalPlayTime = 0;
	zenSolved = 0;
	speedSolved = 0;

	unlockedAchievements: Set<string> = new Set();
	levelStars: Record<string, number> = {};
	colorSchemeIdx = 0;

	panelEntities: Record<string, Entity> = {};

	onStateChange: (() => void) | null = null;
	onHudUpdate: (() => void) | null = null;

	constructor(world: World) {
		this.world = world;
		this.audio = new ProceduralAudio();
	}

	init() {
		this.load();
		this.audio.setVolume(this.audio.getVolume());
		this.audio.startAmbient();
	}

	get colorScheme() {
		return COLOR_SCHEMES[this.colorSchemeIdx];
	}

	get modeDisplay(): string {
		return MODE_NAMES[this.mode];
	}

	get gridDisplay(): string {
		return `${this.gridSize} x ${this.gridSize}`;
	}

	getAchievements(): Achievement[] {
		return ACHIEVEMENTS;
	}

	isAchievementUnlocked(id: string): boolean {
		return this.unlockedAchievements.has(id);
	}

	getLevelStars(mode: GameMode, size: number, lv: number): number {
		return this.levelStars[`${mode}-${size}-${lv}`] || 0;
	}

	setState(newState: GameState) {
		this.state = newState;
		this.onStateChange?.();
	}

	cycleMode() {
		const idx = MODES.indexOf(this.mode);
		this.mode = MODES[(idx + 1) % MODES.length];
		this.audio.playClick();
	}

	cycleGridSize() {
		const idx = GRID_SIZES.indexOf(this.gridSize);
		this.gridSize = GRID_SIZES[(idx + 1) % GRID_SIZES.length];
		this.audio.playClick();
	}

	cycleColorScheme(dir: number) {
		this.colorSchemeIdx = (this.colorSchemeIdx + dir + COLOR_SCHEMES.length) % COLOR_SCHEMES.length;
		this.audio.playClick();
		if (this.cells.length > 0) this.updateAllCellVisuals();
		this.save();
	}

	startGame() {
		this.moves = 0;
		this.timeElapsed = 0;
		this.score = 0;
		this.stars = 0;
		this.generatePuzzle();
		this.createGridCells();
		this.cursorRow = 0;
		this.cursorCol = 0;
		this.setState('playing');
	}

	selectLevel(lv: number) {
		this.level = lv;
		this.startGame();
	}

	generatePuzzle() {
		const n = this.gridSize;
		this.grid = Array.from({ length: n }, () => Array(n).fill(false));

		let presses: number;
		if (this.mode === 'classic') {
			presses = Math.min(this.level + 1, Math.floor(n * n * 0.6));
		} else if (this.mode === 'speed') {
			presses = Math.min(this.level + 2, Math.floor(n * n * 0.5));
		} else {
			presses = Math.floor(Math.random() * Math.floor(n * n * 0.4)) + 2;
		}

		this.minMoves = 0;
		const pressMap: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));
		const usedCells = new Set<string>();

		for (let i = 0; i < presses; i++) {
			let r: number, c: number, key: string;
			let attempts = 0;
			do {
				r = Math.floor(Math.random() * n);
				c = Math.floor(Math.random() * n);
				key = `${r},${c}`;
				attempts++;
			} while (usedCells.has(key) && attempts < 100);

			if (!usedCells.has(key)) {
				usedCells.add(key);
				pressMap[r][c] = !pressMap[r][c];
				this.applyToggle(r, c);
			}
		}

		for (let r = 0; r < n; r++) {
			for (let c = 0; c < n; c++) {
				if (pressMap[r][c]) this.minMoves++;
			}
		}

		if (this.minMoves === 0) {
			const cr = Math.floor(n / 2);
			this.applyToggle(cr, cr);
			this.minMoves = 1;
		}
	}

	private applyToggle(r: number, c: number) {
		const n = this.gridSize;
		this.grid[r][c] = !this.grid[r][c];
		if (r > 0) this.grid[r - 1][c] = !this.grid[r - 1][c];
		if (r < n - 1) this.grid[r + 1][c] = !this.grid[r + 1][c];
		if (c > 0) this.grid[r][c - 1] = !this.grid[r][c - 1];
		if (c < n - 1) this.grid[r][c + 1] = !this.grid[r][c + 1];
	}

	toggleCell(row: number, col: number) {
		if (this.state !== 'playing') return;
		this.applyToggle(row, col);
		this.moves++;
		this.totalMoves++;

		const lightsOn = this.grid.flat().filter((v) => v).length;
		if (lightsOn > 0) {
			this.audio.playToggleOn();
		} else {
			this.audio.playToggleOff();
		}

		this.updateAllCellVisuals();
		this.onHudUpdate?.();

		if (this.checkWin()) {
			this.handleWin();
		}
	}

	checkWin(): boolean {
		return this.grid.every((row) => row.every((cell) => !cell));
	}

	handleWin() {
		this.audio.playWin();
		this.totalSolved++;
		this.calculateScore();
		this.checkAchievements();
		this.save();
		this.setState('results');
	}

	calculateScore() {
		const base = this.gridSize * this.gridSize * 100;
		const movePenalty = Math.max(0, this.moves - this.minMoves) * 20;
		const timePenalty = Math.floor(this.timeElapsed) * 2;
		this.score = Math.max(0, base - movePenalty - timePenalty);

		if (this.moves <= this.minMoves) {
			this.stars = 3;
		} else if (this.moves <= this.minMoves * 1.5) {
			this.stars = 2;
		} else {
			this.stars = 1;
		}

		const key = `${this.mode}-${this.gridSize}-${this.level}`;
		const prev = this.levelStars[key] || 0;
		if (this.stars > prev) this.levelStars[key] = this.stars;
	}

	checkAchievements() {
		const unlock = (id: string) => this.unlockedAchievements.add(id);

		if (this.totalSolved >= 1) unlock('first_light');
		if (this.timeElapsed < 10) unlock('speed_demon');
		if (this.moves <= this.minMoves) unlock('perfectionist');
		if (this.totalMoves >= 100) unlock('century');
		if (this.totalMoves >= 1000) unlock('thousand');
		if (this.totalSolved >= 25) unlock('puzzle_pro');
		if (this.totalSolved >= 100) unlock('puzzle_legend');
		if (this.stars >= 3) unlock('three_stars');
		if (this.moves <= 5) unlock('efficient');
		if (this.gridSize === 6 && this.totalSolved > 0) unlock('blackout');

		if (this.mode === 'zen') {
			this.zenSolved++;
			if (this.zenSolved >= 10) unlock('zen_master');
		}
		if (this.mode === 'speed') {
			this.speedSolved++;
			if (this.speedSolved >= 10) unlock('speed_runner');
			if (this.speedTimeLimit - this.timeElapsed >= 30) unlock('lightning');
		}
		if (this.totalPlayTime >= 1800) unlock('marathon');

		let totalStars = 0;
		for (const s of Object.values(this.levelStars)) totalStars += s;
		if (totalStars >= 30) unlock('star_collector');

		for (const sz of GRID_SIZES) {
			let allDone = true;
			for (let lv = 1; lv <= this.maxLevel; lv++) {
				if (!this.levelStars[`classic-${sz}-${lv}`]) { allDone = false; break; }
			}
			if (allDone) unlock(`grid${sz}`);
		}

		const nonIlluminated = ACHIEVEMENTS.filter((a) => a.id !== 'illuminated');
		if (nonIlluminated.every((a) => this.unlockedAchievements.has(a.id))) {
			unlock('illuminated');
		}
	}

	restartLevel() {
		this.audio.playClick();
		this.startGame();
	}

	nextLevel() {
		this.audio.playClick();
		if (this.level < this.maxLevel) {
			this.level++;
		} else {
			this.level = 1;
		}
		this.startGame();
	}

	moveCursor(dr: number, dc: number) {
		this.showCursor = true;
		this.cursorRow = Math.max(0, Math.min(this.gridSize - 1, this.cursorRow + dr));
		this.cursorCol = Math.max(0, Math.min(this.gridSize - 1, this.cursorCol + dc));
		this.updateCursorPosition();
		this.audio.playClick();
	}

	toggleCursor() {
		if (this.state === 'playing' && this.showCursor) {
			this.toggleCell(this.cursorRow, this.cursorCol);
		}
	}

	updateTimer(delta: number) {
		if (this.state !== 'playing') return;
		this.timeElapsed += delta;
		this.totalPlayTime += delta;

		if (this.mode === 'speed' && this.timeElapsed >= this.speedTimeLimit) {
			this.audio.playError();
			this.score = 0;
			this.stars = 0;
			this.setState('results');
		}
	}

	getCellByEntity(entity: Entity): GridCell | undefined {
		return this.cells.find((c) => c.entity === entity);
	}

	createGridCells() {
		this.clearGrid();
		const n = this.gridSize;
		const maxGridExtent = 1.4;
		const cellSize = maxGridExtent / n * 0.85;
		const gap = cellSize * 0.15;
		const totalSize = n * cellSize + (n - 1) * gap;
		const startX = -totalSize / 2 + cellSize / 2;
		const startY = 1.5 + totalSize / 2 - cellSize / 2;
		const gridZ = -1.3;

		const scheme = this.colorScheme;

		// Backboard
		const bbGeo = new BoxGeometry(totalSize + 0.15, totalSize + 0.15, 0.04);
		const bbMat = new MeshStandardMaterial({
			color: new Color('#080c14'),
			metalness: 0.8,
			roughness: 0.3,
		});
		const bbMesh = new Mesh(bbGeo, bbMat);
		bbMesh.position.set(0, 1.5, gridZ - 0.04);
		this.backboardEntity = this.world.createTransformEntity(bbMesh);

		// Grid cells
		for (let r = 0; r < n; r++) {
			for (let c = 0; c < n; c++) {
				const geo = new BoxGeometry(cellSize, cellSize, 0.06);
				const isOn = this.grid[r][c];
				const mat = new MeshStandardMaterial({
					color: new Color(isOn ? scheme.on : scheme.off),
					emissive: new Color(isOn ? scheme.onEmissive : scheme.offEmissive),
					emissiveIntensity: isOn ? 2.0 : 0.15,
					metalness: 0.3,
					roughness: 0.4,
				});
				const mesh = new Mesh(geo, mat);
				mesh.position.set(
					startX + c * (cellSize + gap),
					startY - r * (cellSize + gap),
					gridZ,
				);
				const entity = this.world.createTransformEntity(mesh);
				entity.addComponent(RayInteractable);
				this.cells.push({ entity, mesh, row: r, col: c });
			}
		}

		// Cursor
		const cursorGeo = new BoxGeometry(cellSize + 0.02, cellSize + 0.02, 0.005);
		const cursorMat = new MeshStandardMaterial({
			color: new Color('#ffffff'),
			emissive: new Color('#ffffff'),
			emissiveIntensity: 1.5,
			transparent: true,
			opacity: 0.4,
		});
		this.cursorMesh = new Mesh(cursorGeo, cursorMat);
		this.cursorMesh.position.set(startX, startY, gridZ + 0.035);
		this.cursorMesh.visible = this.showCursor;
		this.cursorEntity = this.world.createTransformEntity(this.cursorMesh);
		this.updateCursorPosition();
	}

	updateCursorPosition() {
		if (!this.cursorMesh || this.cells.length === 0) return;
		const n = this.gridSize;
		const maxGridExtent = 1.4;
		const cellSize = maxGridExtent / n * 0.85;
		const gap = cellSize * 0.15;
		const totalSize = n * cellSize + (n - 1) * gap;
		const startX = -totalSize / 2 + cellSize / 2;
		const startY = 1.5 + totalSize / 2 - cellSize / 2;

		this.cursorMesh.position.set(
			startX + this.cursorCol * (cellSize + gap),
			startY - this.cursorRow * (cellSize + gap),
			-1.3 + 0.035,
		);
		this.cursorMesh.visible = this.showCursor;
	}

	updateAllCellVisuals() {
		const scheme = this.colorScheme;
		for (const cell of this.cells) {
			const isOn = this.grid[cell.row][cell.col];
			const mat = cell.mesh.material as MeshStandardMaterial;
			mat.color.set(isOn ? scheme.on : scheme.off);
			mat.emissive.set(isOn ? scheme.onEmissive : scheme.offEmissive);
			mat.emissiveIntensity = isOn ? 2.0 : 0.15;
		}
	}

	clearGrid() {
		for (const cell of this.cells) {
			cell.entity.object3D?.removeFromParent();
		}
		this.cells = [];
		if (this.cursorEntity) {
			this.cursorEntity.object3D?.removeFromParent();
			this.cursorMesh = null;
			this.cursorEntity = null;
		}
		if (this.backboardEntity) {
			this.backboardEntity.object3D?.removeFromParent();
			this.backboardEntity = null;
		}
	}

	formatTime(t: number): string {
		const m = Math.floor(t / 60);
		const s = Math.floor(t % 60);
		return `${m}:${s.toString().padStart(2, '0')}`;
	}

	getSpeedTimeDisplay(): string {
		if (this.mode !== 'speed') return this.formatTime(this.timeElapsed);
		const remaining = Math.max(0, this.speedTimeLimit - this.timeElapsed);
		return this.formatTime(remaining);
	}

	starsToString(count: number): string {
		return '*'.repeat(count) + '-'.repeat(3 - count);
	}

	save() {
		const data: SaveData = {
			unlockedAchievements: [...this.unlockedAchievements],
			levelStars: { ...this.levelStars },
			totalMoves: this.totalMoves,
			totalSolved: this.totalSolved,
			totalPlayTime: this.totalPlayTime,
			zenSolved: this.zenSolved,
			speedSolved: this.speedSolved,
			volume: this.audio.getVolume(),
			colorScheme: this.colorSchemeIdx,
		};
		try {
			localStorage.setItem('neon-lights-save', JSON.stringify(data));
		} catch (_) { /* */ }
	}

	load() {
		try {
			const raw = localStorage.getItem('neon-lights-save');
			if (!raw) return;
			const data: SaveData = JSON.parse(raw);
			this.unlockedAchievements = new Set(data.unlockedAchievements || []);
			this.levelStars = data.levelStars || {};
			this.totalMoves = data.totalMoves || 0;
			this.totalSolved = data.totalSolved || 0;
			this.totalPlayTime = data.totalPlayTime || 0;
			this.zenSolved = data.zenSolved || 0;
			this.speedSolved = data.speedSolved || 0;
			this.audio.setVolume(data.volume ?? 0.7);
			this.colorSchemeIdx = data.colorScheme || 0;
		} catch (_) { /* */ }
	}
}
