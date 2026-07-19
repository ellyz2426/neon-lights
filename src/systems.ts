import {
	createSystem,
	PanelUI,
	PanelDocument,
	UIKitDocument,
	UIKit,
	eq,
	RayInteractable,
	Pressed,
	Hovered,
	ScreenSpace,
	Follower,
	InputComponent,
	Entity,
} from '@iwsdk/core';
import { GameManager } from './game';

// ─── Helpers ───
const getDoc = (e: Entity) =>
	e.getValue(PanelDocument, 'document') as UIKitDocument | undefined;
const setText = (doc: UIKitDocument | undefined, id: string, text: string) =>
	(doc?.getElementById(id) as UIKit.Text | undefined)?.setProperties({ text });
const setColor = (doc: UIKitDocument | undefined, id: string, color: string) =>
	(doc?.getElementById(id) as UIKit.Text | undefined)?.setProperties({ color });
const btnClick = (doc: UIKitDocument | undefined, id: string, fn: () => void) =>
	(doc?.getElementById(id) as UIKit.Text | undefined)?.addEventListener('click', fn);

// ─── Game Loop System ───
export class GameLoopSystem extends createSystem({
	pressedCells: { required: [RayInteractable, Pressed] },
	hoveredCells: { required: [RayInteractable, Hovered] },
}) {
	private game!: GameManager;
	private prevHovered: Set<Entity> = new Set();

	setRefs(refs: { game: GameManager }) {
		this.game = refs.game;
	}

	update(delta: number, _time: number) {
		if (!this.game) return;

		// Timer
		this.game.updateTimer(delta);
		this.game.onHudUpdate?.();

		// VR controller input
		const right = this.input.xr?.gamepads?.right;
		if (right) {
			if (right.getButtonDown(InputComponent.B_Button)) {
				if (this.game.state === 'playing') {
					this.game.setState('paused');
				} else if (this.game.state === 'paused') {
					this.game.setState('playing');
				}
			}
		}

		// Keyboard input
		const kb = this.input.keyboard;
		if (this.game.state === 'playing') {
			if (kb.getKeyDown('ArrowUp') || kb.getKeyDown('KeyW')) this.game.moveCursor(-1, 0);
			if (kb.getKeyDown('ArrowDown') || kb.getKeyDown('KeyS')) this.game.moveCursor(1, 0);
			if (kb.getKeyDown('ArrowLeft') || kb.getKeyDown('KeyA')) this.game.moveCursor(0, -1);
			if (kb.getKeyDown('ArrowRight') || kb.getKeyDown('KeyD')) this.game.moveCursor(0, 1);
			if (kb.getKeyDown('Space') || kb.getKeyDown('Enter')) this.game.toggleCursor();
			if (kb.getKeyDown('Escape')) this.game.setState('paused');
			if (kb.getKeyDown('KeyR')) this.game.restartLevel();
		} else if (this.game.state === 'paused') {
			if (kb.getKeyDown('Escape')) this.game.setState('playing');
		}

		// Pressed cells (VR trigger + mouse click)
		if (this.game.state === 'playing') {
			this.queries.pressedCells.entities.forEach((entity) => {
				const cell = this.game.getCellByEntity(entity);
				if (cell) {
					this.game.toggleCell(cell.row, cell.col);
				}
			});
		}

		// Hover highlight
		const currentHovered = new Set<Entity>();
		this.queries.hoveredCells.entities.forEach((entity) => {
			currentHovered.add(entity);
			if (!this.prevHovered.has(entity)) {
				const cell = this.game.getCellByEntity(entity);
				if (cell) {
					const mat = cell.mesh.material as import('@iwsdk/core').MeshStandardMaterial;
					mat.emissiveIntensity = Math.min(mat.emissiveIntensity + 0.5, 3.0);
				}
			}
		});
		this.prevHovered.forEach((entity) => {
			if (!currentHovered.has(entity)) {
				const cell = this.game.getCellByEntity(entity);
				if (cell) {
					const isOn = this.game.grid[cell.row]?.[cell.col];
					const mat = cell.mesh.material as import('@iwsdk/core').MeshStandardMaterial;
					mat.emissiveIntensity = isOn ? 2.0 : 0.15;
				}
			}
		});
		this.prevHovered = currentHovered;
	}
}

// ─── UI System ───
export class UISystem extends createSystem({
	menuPanel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/menu.json')] },
	hudPanel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/hud.json')] },
	resultsPanel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/results.json')] },
	levelSelectPanel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/levelselect.json')] },
	settingsPanel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/settings.json')] },
	pausePanel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/pause.json')] },
	achievementsPanel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/achievements.json')] },
	tutorialPanel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/tutorial.json')] },
}) {
	private game!: GameManager;
	private docs: Record<string, UIKitDocument> = {};
	private panelEntities: Record<string, Entity> = {};
	private hudEntity: Entity | null = null;
	private hudVisible = false;

	setRefs(refs: { game: GameManager }) {
		this.game = refs.game;
		this.game.onStateChange = () => this.handleStateChange();
		this.game.onHudUpdate = () => this.updateHud();
	}

	private panelPositions: Record<string, [number, number, number]> = {};

	setPanelEntities(entities: Record<string, Entity>, positions?: Record<string, [number, number, number]>) {
		this.panelEntities = entities;
		this.hudEntity = entities['hud'] || null;
		if (positions) this.panelPositions = positions;
	}

	init() {
		const panels = ['menu', 'hud', 'results', 'levelSelect', 'settings', 'pause', 'achievements', 'tutorial'];
		const queryMap: Record<string, string> = {
			menu: 'menuPanel', hud: 'hudPanel', results: 'resultsPanel',
			levelSelect: 'levelSelectPanel', settings: 'settingsPanel',
			pause: 'pausePanel', achievements: 'achievementsPanel', tutorial: 'tutorialPanel',
		};

		for (const panel of panels) {
			const queryName = queryMap[panel] as keyof typeof this.queries;
			(this.queries[queryName] as any).subscribe('qualify', (entity: Entity) => {
				const doc = getDoc(entity);
				if (!doc) return;
				this.docs[panel] = doc;
				this.bindPanel(panel, doc);
			});
		}
	}

	private bindPanel(name: string, doc: UIKitDocument) {
		const g = this.game;

		switch (name) {
			case 'menu':
				btnClick(doc, 'btn-start', () => { g.startGame(); });
				btnClick(doc, 'btn-mode', () => { g.cycleMode(); this.updateMenu(); });
				btnClick(doc, 'btn-grid', () => { g.cycleGridSize(); this.updateMenu(); });
				btnClick(doc, 'btn-levels', () => { g.setState('levelselect'); });
				btnClick(doc, 'btn-achievements', () => { g.setState('achievements'); });
				btnClick(doc, 'btn-settings', () => { g.setState('settings'); });
				btnClick(doc, 'btn-tutorial', () => { g.setState('tutorial'); });
				this.updateMenu();
				break;

			case 'results':
				btnClick(doc, 'btn-next', () => { g.nextLevel(); });
				btnClick(doc, 'btn-restart', () => { g.restartLevel(); });
				btnClick(doc, 'btn-menu', () => { g.clearGrid(); g.setState('menu'); });
				break;

			case 'levelSelect':
				for (let i = 1; i <= 10; i++) {
					const lv = i;
					btnClick(doc, `lv${i}`, () => { g.selectLevel(lv); });
				}
				btnClick(doc, 'btn-ls-back', () => { g.setState('menu'); });
				break;

			case 'settings':
				btnClick(doc, 'btn-vol-up', () => {
					g.audio.setVolume(g.audio.getVolume() + 0.1);
					this.updateSettings();
					g.save();
				});
				btnClick(doc, 'btn-vol-down', () => {
					g.audio.setVolume(g.audio.getVolume() - 0.1);
					this.updateSettings();
					g.save();
				});
				btnClick(doc, 'btn-color-next', () => { g.cycleColorScheme(1); this.updateSettings(); });
				btnClick(doc, 'btn-color-prev', () => { g.cycleColorScheme(-1); this.updateSettings(); });
				btnClick(doc, 'btn-settings-back', () => { g.setState('menu'); });
				this.updateSettings();
				break;

			case 'pause':
				btnClick(doc, 'btn-resume', () => { g.setState('playing'); });
				btnClick(doc, 'btn-p-restart', () => { g.restartLevel(); });
				btnClick(doc, 'btn-p-menu', () => { g.clearGrid(); g.setState('menu'); });
				break;

			case 'achievements':
				btnClick(doc, 'btn-ach-back', () => { g.setState('menu'); });
				break;

			case 'tutorial':
				btnClick(doc, 'btn-tut-back', () => { g.setState('menu'); });
				break;
		}
	}

	private updateMenu() {
		const doc = this.docs['menu'];
		if (!doc) return;
		setText(doc, 'mode-display', this.game.modeDisplay);
		setText(doc, 'grid-display', this.game.gridDisplay);
	}

	private updateHud() {
		const doc = this.docs['hud'];
		if (!doc) return;
		setText(doc, 'mode-label', this.game.modeDisplay);
		setText(doc, 'grid-label', `${this.game.gridSize}x${this.game.gridSize}`);
		setText(doc, 'level-label', `Lv ${this.game.level}`);
		setText(doc, 'moves-label', `Moves: ${this.game.moves}`);
		setText(doc, 'time-label', this.game.getSpeedTimeDisplay());
	}

	private updateResults() {
		const doc = this.docs['results'];
		if (!doc) return;
		const g = this.game;
		const won = g.score > 0;
		setText(doc, 'result-title', won ? 'PUZZLE COMPLETE!' : 'TIME UP!');
		setText(doc, 'result-level', `${g.modeDisplay} - ${g.gridDisplay} - Lv ${g.level}`);
		setText(doc, 'result-moves', `${g.moves} moves (min: ${g.minMoves})`);
		setText(doc, 'result-time', g.formatTime(g.timeElapsed));
		setText(doc, 'result-score', `${g.score}`);
		setText(doc, 'result-stars', g.starsToString(g.stars));
	}

	private updateLevelSelect() {
		const doc = this.docs['levelSelect'];
		if (!doc) return;
		setText(doc, 'ls-size', `Grid: ${this.game.gridDisplay} -- ${this.game.modeDisplay}`);
		for (let i = 1; i <= 10; i++) {
			const stars = this.game.getLevelStars(this.game.mode, this.game.gridSize, i);
			setText(doc, `lv${i}-stars`, stars > 0 ? this.game.starsToString(stars) : '---');
		}
	}

	private updateSettings() {
		const doc = this.docs['settings'];
		if (!doc) return;
		setText(doc, 'vol-display', `${Math.round(this.game.audio.getVolume() * 100)}%`);
		setText(doc, 'color-display', this.game.colorScheme.name);
	}

	private updateAchievements() {
		const doc = this.docs['achievements'];
		if (!doc) return;
		const achs = this.game.getAchievements();
		const unlocked = this.game.unlockedAchievements.size;
		setText(doc, 'ach-progress', `${unlocked} / ${achs.length} Unlocked`);

		for (let i = 0; i < achs.length; i++) {
			const idx = (i + 1).toString().padStart(2, '0');
			const isUnlocked = this.game.isAchievementUnlocked(achs[i].id);
			setText(doc, `a${idx}-icon`, isUnlocked ? '[*]' : '[ ]');
			setText(doc, `a${idx}-text`, `${achs[i].name} - ${achs[i].desc}`);
			setColor(doc, `a${idx}-icon`, isUnlocked ? '#00ff88' : '#334455');
			setColor(doc, `a${idx}-text`, isUnlocked ? '#aaddcc' : '#557788');
		}
	}

	private showHud() {
		if (this.hudVisible || !this.hudEntity) return;
		this.hudEntity.addComponent(ScreenSpace);
		this.hudEntity.addComponent(Follower, { target: this.world.playerSpaceEntities.head });
		const offset = this.hudEntity.getVectorView(Follower, 'offsetPosition');
		offset[0] = 0;
		offset[1] = 0.22;
		offset[2] = -0.5;
		this.hudVisible = true;
	}

	private hideHud() {
		if (!this.hudVisible || !this.hudEntity) return;
		if (this.hudEntity.hasComponent(ScreenSpace)) {
			this.hudEntity.removeComponent(ScreenSpace);
		}
		if (this.hudEntity.hasComponent(Follower)) {
			this.hudEntity.removeComponent(Follower);
		}
		this.hudVisible = false;
	}

	private showPanel(name: string) {
		const entity = this.panelEntities[name];
		if (entity?.object3D) {
			const pos = this.panelPositions[name];
			if (pos) {
				entity.object3D.position.set(pos[0], pos[1], pos[2]);
			}
			entity.object3D.visible = true;
		}
	}

	private hidePanel(name: string) {
		const entity = this.panelEntities[name];
		if (entity?.object3D) {
			entity.object3D.position.y = -50;
			entity.object3D.visible = false;
		}
	}

	private hideAllPanels() {
		for (const key of Object.keys(this.panelEntities)) {
			if (key === 'hud') continue;
			this.hidePanel(key);
		}
		this.hideHud();
	}

	private handleStateChange() {
		this.hideAllPanels();

		switch (this.game.state) {
			case 'menu':
				this.updateMenu();
				this.showPanel('menu');
				break;
			case 'playing':
				this.showHud();
				this.updateHud();
				break;
			case 'paused':
				this.showPanel('pause');
				break;
			case 'results':
				this.updateResults();
				this.showPanel('results');
				break;
			case 'levelselect':
				this.updateLevelSelect();
				this.showPanel('levelSelect');
				break;
			case 'settings':
				this.updateSettings();
				this.showPanel('settings');
				break;
			case 'achievements':
				this.updateAchievements();
				this.showPanel('achievements');
				break;
			case 'tutorial':
				this.showPanel('tutorial');
				break;
		}
	}

	update(_delta: number, _time: number) {
		// UI updates are event-driven via callbacks
	}
}
