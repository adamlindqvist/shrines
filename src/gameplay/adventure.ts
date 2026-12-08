import type { Entity } from 'playcanvas';

import type { AppContext } from '../app/context';
import type { LevelDefinition, SceneDefinition, SceneObject, TitleCard } from '../levels/types';
import { ADVENTURER_SCALE } from '../objects/adventurer';
import type { AdventurerHandles } from '../objects/adventurer';
import type { HeartPickupHandles } from '../objects/heart';
import type { LightPillarHandles } from '../objects/light-pillar';
import type { PlateConnectorHandles } from '../objects/plate-connector';
import type { PortalHandles, PushBlockHandles, SunSwitchHandles } from '../objects/puzzle';
import type { SlimeHandles } from '../objects/slime';
import type { WardenHandles } from '../objects/warden';
import type { Palette } from '../rendering/palette';
import type { Random } from '../rendering/random';
import type { SceneLayout } from '../scenes/builder';
import type { CameraRig } from '../scenes/camera-rig';
import { Hud } from '../ui/hud';
import type { LevelChoice } from '../ui/hud';
import { TouchControls } from '../ui/touch-controls';

import { Collision } from './collision';
import { SHIELD, Shield, Sword } from './combat';
import type { FadeTone } from './cutscene';
import { Effects } from './effects';
import { GateController } from './gates';
import type { GateHandles } from './gates';
import { HeartDrops } from './hearts';
import { Input } from './input';
import { BridgeController, PortalController, ZoneTracker } from './level-objects';
import type { BridgeHandles } from './level-objects';
import { LightPillar } from './light-pillars';
import { MovementTrail } from './movement-trail';
import { PlateConnectorController } from './plate-connectors';
import { PlatformController } from './platforms';
import type { PlatformHandles } from './platforms';
import { PLAYER, PlayerController } from './player';
import { BlockPuzzle } from './puzzle';
import type { Point, PuzzleConfig } from './puzzle';
import { evaluateCondition, LevelRules } from './rules';
import { SLIME, SlimePack } from './slimes';
import type { Slime, SlimeTarget } from './slimes';
import { WARDEN, WardenController } from './warden';
import type { WardenEvent } from './warden';

/**
 * Arriving from a story: the area fades in from portal light over `fade` seconds while the
 * hero pops out of the light between `pop` start and end; control returns after `seconds`.
 */
export const ARRIVAL = { seconds: 1.4, fade: 0.8, pop: { start: 0.25, end: 0.75 } };

export type GameState = 'title' | 'playing' | 'paused' | 'levels' | 'won' | 'over' | 'complete';

/**
 * Stepping into open water: the player drops `fallDepth` below the deck over `sinkTime`
 * gameplay seconds, loses a heart and respawns on the last safe footing.
 */
export const WATER = { sinkTime: 0.7, fallDepth: 2.6, invulnerable: 1.2 };

/** Entities the adventure animates, as returned by the scene builder. */
export type AdventureCast = {
    player: AdventurerHandles;
    slimes: SlimeHandles[];
    /** One hidden heart pickup per slime, in the same order. */
    hearts: HeartPickupHandles[];
    wardens: WardenHandles[];
    /** Hearts a warden drops as it clears phases. */
    wardenHearts: HeartPickupHandles[];
    pillars: LightPillarHandles[];
    blocks: PushBlockHandles[];
    plates: SunSwitchHandles[];
    plateConnectors: { sourceId: string; handles: PlateConnectorHandles }[];
    portals: PortalHandles[];
    bridges: BridgeHandles[];
    gates: GateHandles[];
    platforms: PlatformHandles[];
};

export type AdventureDeps = {
    context: AppContext;
    /** Parent for transient effects. */
    root: Entity;
    rand: Random;
    palette: Palette;
    layout: SceneLayout;
    rig: CameraRig;
    cast: AdventureCast;
    scene: SceneDefinition;
    level: LevelDefinition;
    stage?: number;
    initialHealth?: number;
    /** When set, the area opens frozen behind this title splash until the player starts. */
    title?: TitleCard;
    onComplete?: (health: number) => void;
    /** Records completion for every area, including the final victory. */
    onLevelCompleted?: () => void;
    levelMenu?: {
        choices(): LevelChoice[];
        select(id: string): void;
    };
    /** Opens with the arrival fade-in (see `ARRIVAL`) from this colour, instead of a title splash. */
    arrival?: FadeTone;
    /** Offered on the title splash to watch the opening story again. */
    onReplayStory?: () => void;
    /** Called from the end card; `over` restarts the current area, `won` the whole journey. */
    onRestart?: (after: 'won' | 'over') => void;
};

export type AdventureDiagnostics = ReturnType<AdventureGame['diagnostics']>;

/**
 * The single place that decides update order and game state for the
 * adventure: input → movement → combat → slimes → puzzle → ambience → camera.
 */
export class AdventureGame {
    state: GameState = 'playing';
    health: number;
    time = 0;
    kills = 0;
    counters = 0;
    heartsCollected = 0;
    splashes = 0;
    private invincible = 0;
    /** Remaining sink time while the player is under after a splash; 0 when on land. */
    private splash = 0;
    private splashedWater = false;
    /** Remaining arrival seconds; input waits until it reaches 0. */
    private arrival = 0;
    private lastSafe: Point = { x: 0, z: 0 };
    private fps = 60;
    private frameTime = 0;
    private frameCount = 0;
    private menuReturnState: Exclude<GameState, 'levels' | 'complete'> | null = null;

    private readonly input: Input;
    private readonly hud: Hud;
    private readonly effects: Effects;
    private readonly movementTrail: MovementTrail;
    private readonly collision: Collision;
    private readonly player: PlayerController;
    private readonly sword = new Sword();
    private readonly shield = new Shield();
    private readonly touch: TouchControls;
    private readonly slimes: SlimePack;
    private readonly hearts: HeartDrops;
    private readonly wardens: WardenController[];
    private readonly wardenHearts: HeartDrops;
    private readonly pillars: LightPillar[];
    private readonly puzzle: BlockPuzzle;
    private readonly plateConnectors: PlateConnectorController[];
    private readonly slimeTarget: SlimeTarget;
    private readonly rules: LevelRules;
    private readonly portals: PortalController[];
    private readonly bridges: BridgeController[];
    private readonly gates: GateController[];
    private readonly platforms: PlatformController[];
    private readonly zones: ZoneTracker;
    private readonly puzzleConfig: PuzzleConfig;
    private readonly objects: SceneObject[];

    private readonly deps: AdventureDeps;

    constructor(deps: AdventureDeps) {
        this.deps = deps;
        this.objects = [...deps.scene.scenery, ...deps.scene.objects];
        const { context, root, rand, palette, layout, cast, scene, level } = deps;
        this.health = deps.initialHealth ?? level.hud.maxHealth;
        this.collision = new Collision(layout.obstacles, scene.walkBounds, layout.surfaces, layout.water);
        this.effects = new Effects(root, rand, (x, z) => this.collision.heightAt(x, z));
        this.movementTrail = new MovementTrail(context.device, root, (x, z) => this.collision.heightAt(x, z));
        const walkSpeed = PLAYER.walkSpeed * (context.debug ? PLAYER.debugSpeedScale : 1);
        this.player = new PlayerController(cast.player, this.collision, walkSpeed);
        this.slimes = new SlimePack(cast.slimes, this.collision);
        this.hearts = new HeartDrops(cast.hearts, (x, z) => this.collision.heightAt(x, z));
        this.wardens = this.objects
            .filter((o) => o.type === 'warden')
            .map((o, i) => new WardenController(o.id, cast.wardens[i], this.collision));
        this.wardenHearts = new HeartDrops(cast.wardenHearts, (x, z) => this.collision.heightAt(x, z));
        this.pillars = this.objects
            .filter((o) => o.type === 'lightPillar')
            .map((o, i) => new LightPillar(o, cast.pillars[i]));
        this.puzzleConfig = {
            blocks: this.objects.filter((o) => o.type === 'block'),
            plates: this.objects.filter((o) => o.type === 'plate'),
            blockBounds: scene.blockBounds
        };
        this.puzzle = new BlockPuzzle(this.puzzleConfig, cast.blocks, cast.plates, this.collision, {
            idle: palette.gold,
            lit: palette.teal,
            baseIdle: palette.sandstone,
            disabled: palette.stone
        });
        this.plateConnectors = cast.plateConnectors.map(
            ({ sourceId, handles }) =>
                new PlateConnectorController(sourceId, handles, { idle: palette.stone, lit: palette.teal })
        );
        this.rules = new LevelRules(level);
        this.portals = this.objects
            .filter((o) => o.type === 'portal')
            .map((o, i) => new PortalController(o, cast.portals[i]));
        this.bridges = this.objects
            .filter((o) => o.type === 'bridge')
            .map((o, i) => new BridgeController(o, cast.bridges[i]));
        this.gates = this.objects.filter((o) => o.type === 'gate').map((o, i) => new GateController(o, cast.gates[i]));
        this.platforms = this.objects
            .filter((o) => o.type === 'platform')
            .map((o, i) => new PlatformController(o, cast.platforms[i]));
        this.zones = new ZoneTracker(this.objects.filter((o) => o.type === 'zone'));
        this.slimeTarget = {
            entity: cast.player.entity,
            canBeHit: () =>
                this.state === 'playing' && this.invincible === 0 && this.splash === 0 && this.arrival === 0,
            hit: (ex, ez, d) => this.onPlayerHit(ex, ez, d)
        };
        this.hud = new Hud(level.hud, () => this.restart(), deps.levelMenu ? () => this.openLevels() : undefined);
        const touch = (this.touch = new TouchControls(this.hud.root, {
            press: () => this.unpause(),
            attack: () => {
                this.unpause();
                this.attack();
            }
        }));
        this.input = new Input(
            context.canvas,
            {
                keydown: (code) => this.onKeyDown(code),
                blur: () => this.pause(),
                pointerdown: () => {
                    this.unpause();
                    this.attack();
                }
            },
            touch
        );
        this.reset();
        this.health = deps.initialHealth ?? level.hud.maxHealth;
        this.hud.setHealth(this.health);
        if (deps.title) {
            this.state = 'title';
            this.hud.showTitle(deps.title, () => this.begin(), deps.onReplayStory);
        } else if (deps.arrival) {
            this.hud.setArrivalTone(deps.arrival);
            this.arrival = ARRIVAL.seconds;
            this.hud.setArrival(1);
            this.applyArrival();
        }
    }

    update(rawDt: number) {
        this.frameTime += rawDt;
        this.frameCount++;
        if (this.frameTime > 0.6) {
            this.fps = this.frameCount / this.frameTime;
            this.frameTime = 0;
            this.frameCount = 0;
            this.hud.setDiagnostics(JSON.stringify(this.diagnostics()));
        }
        const dt = Math.min(rawDt, 0.035);
        const frozen = this.state === 'paused' || this.state === 'levels';
        if (!frozen) {
            this.effects.update(dt);
            this.movementTrail.update(dt);
        }
        if (this.state !== 'playing') {
            if (!frozen) this.updateBlockLift(dt);
            return;
        }
        this.time += dt;
        if (this.arrival > 0) this.updateArrival(dt);
        this.invincible = Math.max(0, this.invincible - dt);
        this.sword.tick(dt);
        this.shield.update(
            dt,
            this.input.guarding() && this.arrival === 0,
            !this.puzzle.grabbed && this.sword.swing === 0 && this.splash === 0
        );
        this.touch.setGuarding(this.shield.raised);

        // Platforms move first so input resolves against where they are this frame.
        this.ridePlatforms(dt);

        // Movement: facing locks while holding a block, and the pair translates rigidly.
        const player = this.player;
        let dx = 0,
            dz = 0;
        if (this.splash > 0) this.updateSplash(dt);
        else {
            const stride = player.stride(
                dt,
                this.arrival > 0 ? { x: 0, z: 0 } : this.input.axis(),
                !this.puzzle.grabbed && !this.shield.raised,
                this.shield.raised ? SHIELD.walkScale : 1
            );
            const solved = this.puzzle.constrain(stride, player.position);
            dx = solved.x - player.position.x;
            dz = solved.z - player.position.z;
            this.movementTrail.sample(player.position.x, player.position.z, dx, dz);
            player.moveTo(solved.x, solved.z);
            this.checkWater();
        }
        this.updateBlockWater(dt);
        player.animate({
            dt,
            time: this.time,
            dx,
            dz,
            carrying: this.puzzle.grabbed,
            swing: this.sword.swing,
            attackHeading: this.sword.attackHeading,
            invincible: this.invincible,
            guarding: this.shield.raised,
            guardRecoil: this.shield.recoil
        });
        if (this.sword.consumeActiveStart()) {
            const p = player.position;
            this.effects.arc(p.x, p.z, this.sword.attackHeading, this.deps.palette.cream);
        }

        // Combat.
        const p = player.position;
        this.sword.applyHits(p.x, p.z, this.slimes.slimes, (slime, countered) => this.onSlimeHit(slime, countered));
        for (const warden of this.wardens)
            if (warden.alive && this.sword.strikes(warden, p.x, p.z, warden.x, warden.z, WARDEN.radius))
                this.onWardenStruck(warden);
        this.slimes.update(dt, this.time, this.slimeTarget);
        this.updateWardens(dt);
        this.collectHearts(dt);

        // A lethal slime strike or splash takes precedence over puzzle completion this frame.
        if (this.state !== 'playing') return;

        const { clicked } = this.puzzle.update(player.position);
        // A box that snapped onto the plate under the player eases them out instead of trapping them.
        const pushed = this.puzzle.pushPlayerOut(player.position, dt);
        if (pushed) player.moveTo(pushed.x, pushed.z);
        if (clicked.length) {
            for (const plate of clicked) this.effects.burst(plate.x, plate.z, this.deps.palette.gold, 20);
        }
        for (const bridge of this.bridges) bridge.update(dt);
        for (const portal of this.portals) {
            // Turquoise sparks mark the gate settling onto its plinth, just as the swirl blooms.
            if (portal.update(dt, player.position, this.collision).landed)
                this.effects.burst(portal.definition.x, portal.definition.z, this.deps.palette.teal, 16);
        }
        this.zones.update(player.position);
        const plates = this.puzzle.plateStates();
        const enemies = this.objects.filter((o) => o.type === 'slime');
        const snapshot = {
            plateActive: new Set(
                this.objects
                    .filter((o) => o.type === 'plate')
                    .filter((_, i) => plates[i])
                    .map((o) => o.id)
            ),
            enemyDefeated: new Set([
                ...enemies.filter((_, i) => this.slimes.slimes[i].hp === 0).map((o) => o.id),
                ...this.wardens.filter((w) => w.defeated).map((w) => w.id)
            ]),
            portalReached: new Set(this.portals.filter((p) => p.reached).map((p) => p.definition.id)),
            zoneVisited: new Set(this.zones.visited)
        };
        for (const connector of this.plateConnectors)
            connector.update(dt, snapshot.plateActive.has(connector.sourceId));
        if (this.gates.length) {
            const bodies = [
                { x: player.position.x, z: player.position.z, r: PLAYER.radius },
                ...this.puzzle.blockingBodies(),
                ...this.slimes.slimes.filter((e) => e.hp > 0).map((e) => ({ x: e.x, z: e.z, r: SLIME.radius })),
                ...this.wardens.filter((w) => w.alive).map((w) => ({ x: w.x, z: w.z, r: WARDEN.radius }))
            ];
            for (const gate of this.gates)
                gate.update(dt, evaluateCondition(gate.definition.openWhen, snapshot), bodies);
        }
        for (const rule of this.rules.update(snapshot)) {
            for (const action of rule.actions) {
                switch (action.type) {
                    case 'openPortal': {
                        const portal = this.portals.find((p) => p.definition.id === action.target)!;
                        // Sand kicks off the plinth as the buried gate starts to push through.
                        if (!portal.unlocked)
                            this.effects.sand(portal.definition.x, portal.definition.z, this.deps.palette.cream, 1.15);
                        portal.open();
                        break;
                    }
                    case 'openBridge':
                        this.bridges.find((b) => b.definition.id === action.target)!.open();
                        break;
                    case 'activatePlatform': {
                        const platform = this.platforms.find((p) => p.definition.id === action.target)!;
                        // Foam marks each stone surfacing from the river.
                        if (platform.state === 'dormant') {
                            const at = platform.position;
                            this.effects.splash(at.x, this.waterLevel, at.z, this.deps.palette.foam, 20);
                        }
                        platform.activate();
                        break;
                    }
                }
            }
        }
        if (this.rules.complete) {
            this.deps.onLevelCompleted?.();
            const reward = this.portals.find((p) => p.reached)?.definition ?? player.position;
            this.effects.burst(reward.x, reward.z, this.deps.palette.gold, 28);
            if (this.deps.onComplete) {
                this.puzzle.release();
                this.input.clear();
                this.shield.raised = false;
                this.player.cancelAttackPose();
                this.state = 'complete';
                this.deps.onComplete(this.health);
                return;
            }
            this.showEnd('won');
        }

        this.updateBlockLift(dt);
        this.puzzle.updateIndicator(player.position, this.state === 'playing');
        this.deps.layout.animate(this.time);
        const pp = player.position;
        this.deps.rig.follow(pp.x, pp.z, dt);
    }

    diagnostics() {
        const { app, canvas } = this.deps.context;
        const player = this.player.position,
            sun = this.deps.rig.sun.forward;
        return Object.freeze({
            area: this.deps.level.id,
            stage: this.deps.stage ?? 1,
            state: this.state,
            health: this.health,
            elapsed: +this.time.toFixed(2),
            fps: Math.round(this.fps),
            player: { x: player.x, y: player.y, z: player.z },
            // Keep the first-pair aliases for existing development tools.
            block: this.puzzle.diagnostics()[0],
            switch: this.puzzleConfig.plates[0],
            blocks: this.puzzle
                .diagnostics()
                .map((b, i) => ({ ...b, id: this.objects.filter((o) => o.type === 'block')[i].id })),
            plates: this.puzzleConfig.plates.map((plate, i) => ({
                ...plate,
                active: this.puzzle.plateStates()[i]
            })),
            matched: this.puzzle.matched,
            camera: { x: this.deps.rig.camera.getPosition().x, z: this.deps.rig.camera.getPosition().z },
            unlocked: this.portals.length > 0 && this.portals.every((p) => p.unlocked),
            grabbed: this.puzzle.grabbed,
            kills: this.kills,
            counters: this.counters,
            heartsCollected: this.heartsCollected,
            hearts: [...this.hearts.waiting, ...this.wardenHearts.waiting],
            wardens: this.wardens.map((w) => w.diagnostics()),
            pillars: this.pillars.map((p) => ({ id: p.definition.id, state: p.state })),
            enemies: this.slimes.slimes.map((e, i) => ({
                id: this.objects.filter((o) => o.type === 'slime')[i].id,
                x: e.x,
                z: e.z,
                hp: e.hp,
                mode: e.mode,
                dazed: e.daze > 0
            })),
            portals: this.portals.map((p) => ({
                id: p.definition.id,
                unlocked: p.unlocked,
                reached: p.reached,
                progress: +p.progress.toFixed(2)
            })),
            bridges: this.bridges.map((b) => ({ id: b.definition.id, state: b.state })),
            gates: this.gates.map((g) => ({
                id: g.definition.id,
                state: g.state,
                progress: +g.progress.toFixed(2),
                desiredOpen: g.desiredOpen
            })),
            platforms: this.platforms.map((p) => ({
                id: p.definition.id,
                state: p.state,
                x: +p.position.x.toFixed(2),
                z: +p.position.z.toFixed(2)
            })),
            splashing: this.splash > 0,
            splashes: this.splashes,
            visitedZones: [...this.zones.visited],
            ...this.rules.diagnostics(),
            attackCooldown: this.sword.cooldown,
            guarding: this.shield.raised,
            blockedAttacks: this.shield.blocks,
            heading: this.player.heading,
            effects: this.effects.count,
            movementSmoke: this.movementTrail.count,
            drawCalls: app.stats.drawCalls.total,
            backbuffer: { width: canvas.width, height: canvas.height },
            sun: { fx: +sun.x.toFixed(3), fy: +sun.y.toFixed(3), fz: +sun.z.toFixed(3) }
        });
    }

    pause() {
        if (this.state === 'playing') {
            this.state = 'paused';
            this.input.clear();
            this.hud.notify(this.deps.level.text.paused);
        }
    }

    unpause() {
        if (this.state === 'paused') {
            this.state = 'playing';
            this.hud.hideToast();
        }
    }

    /** Leaves the title splash and starts play. */
    begin() {
        if (this.state !== 'title') return;
        this.state = 'playing';
        this.input.clear();
        this.hud.hideTitle();
        this.deps.context.canvas.focus();
    }

    /** Freezes every animation and keeps the previous screen ready to restore on cancel. */
    openLevels() {
        if (!this.deps.levelMenu || this.state === 'levels' || this.state === 'complete') return;
        this.menuReturnState = this.state;
        this.state = 'levels';
        this.input.clear();
        this.hud.showLevels(
            this.deps.levelMenu.choices(),
            (id) => this.deps.levelMenu?.select(id),
            () => this.closeLevels()
        );
    }

    closeLevels() {
        if (this.state !== 'levels' || !this.menuReturnState) return;
        this.state = this.menuReturnState;
        this.menuReturnState = null;
        this.hud.hideLevels();
        this.input.clear();
        if (this.state === 'playing' || this.state === 'paused') this.deps.context.canvas.focus();
    }

    /** Puts every piece of play state back to the start without rebuilding the scene. */
    reset() {
        const { scene, level, rig } = this.deps;
        this.health = level.hud.maxHealth;
        this.time = 0;
        this.invincible = 0;
        this.kills = 0;
        this.counters = 0;
        this.heartsCollected = 0;
        this.splashes = 0;
        this.splash = 0;
        this.splashedWater = false;
        this.arrival = 0;
        this.applyArrival();
        this.lastSafe = { x: scene.spawn.x, z: scene.spawn.z };
        this.sword.reset();
        this.shield.reset();
        this.player.reset(scene.spawn.x, scene.spawn.z);
        rig.reset();
        this.puzzle.reset();
        this.plateConnectors.forEach((connector) => connector.reset());
        this.rules.reset();
        this.portals.forEach((p) => p.reset());
        this.bridges.forEach((b) => b.reset());
        this.gates.forEach((g) => g.reset());
        this.platforms.forEach((p) => p.reset());
        this.zones.reset();
        this.slimes.reset();
        this.hearts.reset();
        this.wardens.forEach((w) => w.reset());
        this.wardenHearts.reset();
        this.pillars.forEach((p) => p.reset());
        this.effects.clear();
        this.movementTrail.reset();
        this.input.clear();
        this.menuReturnState = null;
        this.hud.hideLevels();
        this.state = 'playing';
        this.hud.hideEnd();
        this.hud.hideTitle();
        this.hud.setHealth(this.health);
        this.hud.hideToast();
    }

    destroy() {
        this.input.destroy();
        this.effects.clear();
        this.movementTrail.destroy();
        this.hud.destroy();
    }

    private onKeyDown(code: string) {
        if (this.state === 'levels') {
            this.input.clear();
            if (code === 'Escape') this.closeLevels();
            return;
        }
        if (this.state === 'title') {
            // Keep navigation keys for title buttons; starting never swings or leaves held input.
            if (!['Escape', 'Tab', 'ShiftLeft', 'ShiftRight'].includes(code)) {
                this.begin();
            }
            return;
        }
        if (code === 'KeyR' && this.state !== 'playing') {
            this.restart();
            return;
        }
        if (code !== 'Escape') this.unpause();
        if (code === 'Space') this.attack();
        if (code === 'Escape') {
            if (this.state === 'playing') this.pause();
            else this.unpause();
        } else this.unpause();
    }

    /** Sparkles greet the hero on the first arrival frame; the light then clears and the hero pops in. */
    private updateArrival(dt: number) {
        if (this.arrival === ARRIVAL.seconds) {
            const { x, z } = this.deps.scene.spawn;
            this.effects.burst(x, z, this.deps.palette.teal, 18);
            this.effects.burst(x, z, this.deps.palette.cream, 10);
        }
        this.arrival = Math.max(0, this.arrival - dt);
        this.applyArrival();
    }

    private applyArrival() {
        const t = 1 - this.arrival / ARRIVAL.seconds;
        const smooth = (v: number) => {
            const c = Math.max(0, Math.min(1, v));
            return c * c * (3 - 2 * c);
        };
        this.hud.setArrival(this.arrival > 0 ? 1 - smooth((t * ARRIVAL.seconds) / ARRIVAL.fade) : 0);
        // A soft overshoot reads as stepping out of the doorway without moving the gameplay root.
        const { start, end } = ARRIVAL.pop;
        const p = this.arrival > 0 ? Math.max(0, Math.min(1, (t - start) / (end - start))) : 1;
        const scale = ADVENTURER_SCALE * (p >= 1 ? 1 : 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2);
        this.deps.cast.player.visual.setLocalScale(scale, scale, scale);
    }

    private attack() {
        if (
            this.state !== 'playing' ||
            this.arrival > 0 ||
            this.splash > 0 ||
            (this.input.guarding() && !this.puzzle.grabbed)
        )
            return;
        if (this.puzzle.interact(this.player.position)) {
            if (this.puzzle.grabbed) {
                const block = this.puzzle.heldPosition!;
                const p = this.player.position;
                this.player.face(Math.atan2(block.x - p.x, block.z - p.z));
                this.effects.sand(block.x, block.z, this.deps.palette.cream);
            }
            this.puzzle.updateIndicator(this.player.position);
            this.sword.reset();
            this.player.cancelAttackPose();
            return;
        }
        if (!this.sword.ready) return;
        const heading = this.player.heading;
        this.sword.start(heading);
    }

    private updateBlockLift(dt: number) {
        for (const block of this.puzzle.updateLift(dt)) {
            this.effects.sand(block.x, block.z, this.deps.palette.cream);
        }
    }

    private onSlimeHit(slime: Slime, countered: boolean) {
        const { palette } = this.deps;
        this.effects.burst(slime.x, slime.z, palette.cream);
        if (countered) {
            this.counters++;
            this.effects.burst(slime.x, slime.z, palette.gold, 14);
        }
        if (slime.hp === 0) {
            this.kills++;
            slime.death = SLIME.deathTime;
            this.effects.burst(slime.x, slime.z, palette.pink, 12);
            // A defeated slime leaves a heart only when the player is missing one.
            if (this.health < this.deps.level.hud.maxHealth)
                this.hearts.drop(this.slimes.slimes.indexOf(slime), slime.x, slime.z);
        }
    }

    /** A sword blow on the warden: it hurts only while exposed; the veil turns it aside otherwise. */
    private onWardenStruck(warden: WardenController) {
        const { palette } = this.deps;
        const result = warden.strike();
        if (result === 'hit') this.effects.burst(warden.x, warden.z, palette.cream, 12);
        else if (result === 'bounce') this.effects.burst(warden.x, warden.z, palette.duskGlow, 6);
    }

    /** Lights pillars from their plates, then runs the warden and its effects and drops. */
    private updateWardens(dt: number) {
        if (!this.wardens.length && !this.pillars.length) return;
        const { palette } = this.deps;
        const plates = this.puzzle.plateStates();
        const plateIds = this.puzzleConfig.plates.map((plate) => plate.id);
        for (const pillar of this.pillars)
            pillar.update(dt, plates[plateIds.indexOf(pillar.definition.plate)] ?? false);
        for (const warden of this.wardens) {
            const events: WardenEvent[] = warden.update(dt, this.time, this.slimeTarget, this.pillars);
            const { x, z } = warden;
            for (const event of events) {
                switch (event) {
                    case 'slam':
                        this.effects.sand(x, z, palette.cream, WARDEN.slam.radius);
                        this.effects.burst(x, z, palette.duskGlow, 14);
                        break;
                    case 'chargeLanded':
                        // It skids to a stop: a ring of dust and a puff of shadow where it lands.
                        this.effects.sand(x, z, palette.cream, WARDEN.radius * 1.7);
                        this.effects.burst(x, z, palette.duskGlow, 14);
                        break;
                    case 'wall':
                        this.effects.sand(x, z, palette.cream);
                        break;
                    case 'exposed':
                        // The veil shatters into violet shards over a ring of golden sparks.
                        this.effects.burst(x, z, palette.duskGlow, 26);
                        this.effects.burst(x, z, palette.gold, 22);
                        this.effects.sand(x, z, palette.pillarLit, WARDEN.radius * 1.6);
                        break;
                    case 'veiled':
                        this.effects.burst(x, z, palette.duskGlow, 12);
                        break;
                    case 'phaseCleared':
                        this.effects.burst(x, z, palette.gold, 18);
                        if (this.health < this.deps.level.hud.maxHealth) this.wardenHearts.drop(warden.phase - 1, x, z);
                        break;
                    case 'defeated':
                        this.kills++;
                        this.effects.burst(x, z, palette.gold, 30);
                        this.effects.burst(x, z, palette.duskGlow, 20);
                        break;
                }
            }
            // The warden's bulk is solid: the player is eased out rather than walking through it.
            if (!warden.alive || this.splash > 0) continue;
            const p = this.player.position;
            const dx = p.x - x,
                dz = p.z - z,
                d = Math.hypot(dx, dz),
                min = WARDEN.radius + PLAYER.radius;
            if (d >= min) continue;
            const nx = d > 1e-4 ? dx / d : 0,
                nz = d > 1e-4 ? dz / d : 1;
            const out = this.puzzle.resolvePlayer({ x: x + nx * min, z: z + nz * min }, p, true);
            this.player.moveTo(out.x, out.z);
            // Against a rock, tree or box edge the hero cannot move: the warden yields instead.
            const overlap = min - Math.hypot(out.x - x, out.z - z);
            if (overlap > 0.02) warden.giveWay(-nx, -nz, overlap);
        }
    }

    /** Animates dropped hearts and restores one heart per pickup, never above the maximum. */
    private collectHearts(dt: number) {
        const max = this.deps.level.hud.maxHealth;
        const canCollect = this.state === 'playing' && this.splash === 0 && this.health < max;
        const fromSlimes = this.hearts.update(dt, this.time, this.player.position, canCollect);
        // One heart per frame: the warden's wait while a slime heart was just taken.
        const collected = [
            ...fromSlimes,
            ...this.wardenHearts.update(dt, this.time, this.player.position, canCollect && !fromSlimes.length)
        ];
        for (const at of collected) {
            this.health = Math.min(max, this.health + 1);
            this.heartsCollected++;
            this.hud.setHealth(this.health);
            this.effects.burst(at.x, at.z, this.deps.palette.pink, 14);
        }
    }

    /** Returns true when the shield blocked the strike. */
    private onPlayerHit(ex: number, ez: number, d: number) {
        if (this.shield.block(-ex, -ez, this.player.heading)) {
            const p = this.player.position;
            const shove = this.puzzle.resolvePlayer(
                { x: p.x + (ex / d) * SHIELD.shove, z: p.z + (ez / d) * SHIELD.shove },
                p,
                true
            );
            this.player.moveTo(shove.x, shove.z);
            const impact = this.player.handles.shield.getPosition();
            this.effects.block(
                impact.x + Math.sin(this.player.heading) * 0.1,
                impact.y,
                impact.z + Math.cos(this.player.heading) * 0.1,
                this.player.heading,
                this.deps.palette.shieldRim,
                this.deps.palette.grabSelected
            );
            return true;
        }
        this.health--;
        this.invincible = 1.2;
        this.hud.setHealth(this.health);
        const p = this.player.position;
        this.effects.burst(p.x, p.z, this.deps.palette.gold, 7);
        // Shoves never knock the player into open water.
        const shove = this.puzzle.resolvePlayer(
            { x: p.x + (ex / (d || 1)) * 0.5, z: p.z + (ez / (d || 1)) * 0.5 },
            p,
            true
        );
        // Suppress shoves while holding to preserve the grab distance.
        if (!this.puzzle.grabbed) this.player.moveTo(shove.x, shove.z);
        if (this.health <= 0) this.showEnd('over');
        return false;
    }

    /** Water surface height for splash effects; plain islands have no water. */
    private get waterLevel() {
        const terrain = this.deps.scene.terrain;
        return 'kind' in terrain ? terrain.waterLevel : 0;
    }

    /**
     * Moves each platform and carries what rested on it beforehand: the player (with any held
     * block, which always follows the player), resting blocks and living slimes.
     */
    private ridePlatforms(dt: number) {
        for (const platform of this.platforms) {
            const on = (x: number, z: number) => platform.contains(x, z);
            const p = this.player.position;
            const px = p.x,
                pz = p.z;
            const riding = this.splash === 0 && on(px, pz);
            const blocks = this.puzzle.restingWhere(on);
            const slimes = this.slimes.slimes.filter((e) => e.hp > 0 && on(e.x, e.z));
            const { dx, dz } = platform.update(dt);
            if (!dx && !dz) continue;
            if (riding) this.player.moveTo(px + dx, pz + dz);
            this.puzzle.shift(blocks, dx, dz, riding);
            for (const e of slimes) {
                e.x += dx;
                e.z += dz;
            }
            // Hearts were on the platform before it moved, so test their previous position.
            this.hearts.shift((x, z) => on(x + dx, z + dz), dx, dz);
        }
    }

    private onPlatform(x: number, z: number) {
        return this.platforms.some((platform) => platform.contains(x, z));
    }

    /** Sinks blocks left over open water and brings them back up on safe footing. */
    private updateBlockWater(dt: number) {
        const { palette } = this.deps;
        const { splashed, surfaced } = this.puzzle.updateWater(dt, this.player.position, this.waterLevel, (x, z) =>
            this.onPlatform(x, z)
        );
        for (const at of splashed) this.effects.splash(at.x, this.waterLevel, at.z, palette.foam, 18);
        for (const at of surfaced) this.effects.sand(at.x, at.z, palette.cream);
    }

    /** Splashes the player if they stepped off into open water. */
    private checkWater() {
        const p = this.player.position;
        if (this.collision.isWater(p.x, p.z)) {
            this.splash = WATER.sinkTime;
            this.splashedWater = false;
            this.splashes++;
            this.health--;
            this.hud.setHealth(this.health);
            this.puzzle.release();
            this.player.moveX = this.player.moveZ = 0;
            this.input.clear();
            this.shield.raised = false;
            this.shield.recoil = 0;
            this.touch.setGuarding(false);
        } else if (!this.onPlatform(p.x, p.z)) this.lastSafe = { x: p.x, z: p.z };
    }

    /** Drops the player into the river, then respawns them, or ends the run on the last heart. */
    private updateSplash(dt: number) {
        const { palette } = this.deps;
        this.splash = Math.max(0, this.splash - dt);
        const p = this.player.position;
        const t = 1 - this.splash / WATER.sinkTime;
        const y = -WATER.fallDepth * t * t;
        this.player.handles.entity.setPosition(p.x, y, p.z);
        if (!this.splashedWater && y <= this.waterLevel) {
            this.splashedWater = true;
            this.effects.splash(p.x, this.waterLevel, p.z, palette.foam);
        }
        if (this.splash > 0) return;
        if (this.health <= 0) {
            this.showEnd('over');
            return;
        }
        this.player.moveTo(this.lastSafe.x, this.lastSafe.z);
        this.invincible = WATER.invulnerable;
        this.effects.sand(this.lastSafe.x, this.lastSafe.z, palette.cream, 0.5);
    }

    private restart() {
        if (this.deps.onRestart) this.deps.onRestart(this.state === 'won' ? 'won' : 'over');
        else this.reset();
    }

    private showEnd(next: 'won' | 'over') {
        this.puzzle.release();
        this.puzzle.updateIndicator(this.player.position, false);
        this.input.clear();
        this.shield.raised = false;
        this.shield.recoil = 0;
        this.player.cancelAttackPose();
        this.state = next;
        console.info(`${`[${this.deps.level.id}]`} state`, next, this.diagnostics());
        const card = this.deps.level.text[next];
        this.hud.showEnd(card.title, card.copy);
    }
}
