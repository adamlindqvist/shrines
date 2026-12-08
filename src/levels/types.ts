import type { Bounds } from '../gameplay/collision';
import type { Point, PuzzlePlate } from '../gameplay/puzzle';
import type { PuzzleSymbol } from '../objects/puzzle';
import type { BushClusterOptions, Placement, RockOptions, ScaledPlacement } from '../scenes/builder';
import type { RiverIslandOptions } from '../scenes/river-island';
import type { BackdropOptions, IslandOptions } from '../scenes/terrain';
import type { HudOptions } from '../ui/hud';

export type RGB = [number, number, number];
type Vector = [number, number, number];
export type CameraDefinition = {
    ambient: RGB;
    camera: { position: Vector; target: Vector; orthoHeight: number; minVisibleHalfWidth: number; clearColor: RGB };
    sun: { position: Vector; color: RGB; intensity: number; shadowDistance: number };
    fill: { position: Vector; color: RGB; intensity: number };
    follow?: { x: number; z: number; anchorZ: number; rate: number };
};
export type BlockDefinition = Point & { type: 'block'; id: string; symbol: PuzzleSymbol };
export type PlateDefinition = PuzzlePlate & {
    type: 'plate';
    id: string;
    /** Show a directional ground inlay from requiresPlate; omitted means hidden. */
    showDependency?: boolean;
};
/** Reversible dry-land passage; width is the clear opening in world units. */
export type GateDefinition = Placement & { type: 'gate'; id: string; width: number; openWhen: Condition };
export type PortalDefinition = Placement & { type: 'portal'; id: string; y?: number; locked: boolean; reach?: number };
export type EnemyDefinition = Point & { type: 'slime'; id: string };
/** The miniboss; at most one per level. */
export type WardenDefinition = Point & { type: 'warden'; id: string };
/** Stone pillar that pours a pool of light while `plate` is active; light breaks a warden's veil. */
export type LightPillarDefinition = Point & { type: 'lightPillar'; id: string; plate: string };
export type BridgeDefinition = Point & { type: 'bridge'; id: string; length: number; state: 'closed' | 'open' };
export type ZoneDefinition = Bounds & { type: 'zone'; id: string; minY: number; maxY: number };
/**
 * A floating stone `width` (X) by `depth` (Z) that drifts between its (x, z) and (x, z) + `travel`.
 * Each one-way trip takes `duration` seconds, it rests `dwell` seconds at each end, and its clock
 * starts `phase` seconds into that cycle. Dormant platforms rest sunk until activated.
 */
export type PlatformDefinition = Point & {
    type: 'platform';
    id: string;
    width: number;
    depth: number;
    travel: Point;
    duration: number;
    dwell: number;
    phase: number;
    state: 'dormant' | 'active';
};
/** Static wooden walk surface over water; its footprint also opens the river shore. */
export type PierDefinition = Point & { type: 'pier'; width: number; depth: number };
/** Region where the river's open water splashes walkers who are not on a pier or platform. */
export type WaterDefinition = Bounds & { type: 'water' };
export type SceneObject =
    | (ScaledPlacement & { type: 'tree' | 'bush' | 'log' | 'pot' })
    | (RockOptions & { type: 'rock' })
    | (BushClusterOptions & { type: 'bushCluster' })
    | (Placement & { type: 'signpost' | 'shrineDais' })
    | BlockDefinition
    | PlateDefinition
    | PortalDefinition
    | EnemyDefinition
    | WardenDefinition
    | LightPillarDefinition
    | BridgeDefinition
    | GateDefinition
    | ZoneDefinition
    | PlatformDefinition
    | PierDefinition
    | WaterDefinition;

/** Serializable authoring data; array order is also procedural generation order. */
export type SceneDefinition = {
    id: string;
    name: string;
    seed: number;
    terrain: IslandOptions | Omit<RiverIslandOptions, 'openings'>;
    backdrop: BackdropOptions;
    spawn: Point;
    walkBounds: Bounds;
    blockBounds: Bounds;
    camera: CameraDefinition;
    scenery: SceneObject[];
    objects: SceneObject[];
};
export type Condition =
    | { type: 'plateActive' | 'enemyDefeated' | 'portalReached' | 'zoneVisited'; target: string }
    | { type: 'all' | 'any'; conditions: Condition[] };
export type Action = { type: 'openBridge' | 'openPortal' | 'activatePlatform'; target: string };
export type RuleDefinition = { id: string; when: Condition; actions: Action[] };
export type LevelText = {
    paused: string;
    won: { title: string; copy: string };
    over: { title: string; copy: string };
};
export type LevelDefinition = {
    id: string;
    scene: string;
    hud: HudOptions;
    text: LevelText;
    rules: RuleDefinition[];
    completion: Condition;
};
/** Title splash shown once when a journey begins; `hint` and `touchHint` describe the controls. */
export type TitleCard = {
    eyebrow: string;
    title: string;
    copy: string;
    start: string;
    hint: string;
    touchHint: string;
};
export type JourneyDefinition = { levels: string[]; restart: string; title?: TitleCard };

/** Characters a story can direct; the hero always stands at the story scene's spawn. */
export type StoryActor = 'hero' | 'princess' | 'warlord' | 'warden';
/** Lighting presets a story eases between. */
export type StoryMood = 'day' | 'dusk';
/** Procedural poses, eased in over the step's `seconds` from the actor's rest pose. */
export type StoryPose = 'rest' | 'nod' | 'gasp' | 'raiseHand' | 'fall' | 'standUp';
/**
 * One scripted beat. Positions are world X/Z, `yaw` is degrees (0 faces the camera, +Z),
 * speeds are world units per second and durations are seconds of story time.
 */
export type StoryStep =
    | { type: 'say'; speaker: StoryActor; text: string }
    /** A line from a speaker who is not on stage, such as a voice through a portal. */
    | { type: 'voice'; speaker: StoryActor; text: string }
    | { type: 'narrate'; text: string }
    /** `backwards` keeps the current facing, e.g. when pushed. */
    | { type: 'walk'; actor: StoryActor; to: Point[]; speed: number; backwards?: boolean }
    | { type: 'face'; actor: StoryActor; yaw: number; seconds: number }
    | { type: 'pose'; actor: StoryActor; pose: StoryPose; seconds: number }
    | { type: 'wait'; seconds: number }
    /** Offsets the authored camera by (x, z) and scales its view by `zoom`; 0 seconds snaps. */
    | { type: 'camera'; x: number; z: number; zoom: number; seconds: number }
    | { type: 'mood'; mood: StoryMood; seconds: number }
    /** `light` fades to warm portal light, matching an area's arrival fade-in. */
    | { type: 'fade'; to: 'black' | 'light' | 'clear'; seconds: number }
    /** Opens or closes the dark doorway at `story.portal`. */
    | { type: 'portal'; open: boolean; seconds: number }
    /** Shows a hidden actor at the portal, facing `yaw`. */
    | { type: 'appear'; actor: StoryActor; yaw: number; seconds: number }
    /** A soft ring of force expanding from `actor`. */
    | { type: 'shockwave'; actor: StoryActor; seconds: number }
    /** Seals `actor` in a crystal that then floats with it. */
    | { type: 'capture'; actor: StoryActor; seconds: number }
    /** Wakes the turquoise portal on `story.shrine`; ends once it has fully risen. */
    | { type: 'shrineOpen' }
    /** Drifts `actor` into the dark portal (default) or the shrine portal and hides it. */
    | { type: 'vanish'; actor: StoryActor; seconds: number; into?: 'portal' | 'shrine' }
    | { type: 'parallel'; steps: StoryStep[] };
export type StoryTrigger = { type: 'newGame' } | { type: 'afterLevel'; level: string };
/** A short in-engine film, authored as plain data and played by `CutscenePlayer`. */
export type StoryDefinition = {
    id: string;
    trigger: StoryTrigger;
    /** Scenery-only scene; `spawn` places the hero. */
    scene: SceneDefinition;
    /** Starting placements; `hidden` actors wait for an `appear` step. */
    actors: Partial<Record<Exclude<StoryActor, 'hero'>, Point & { rotation?: number; hidden?: boolean }>>;
    /** Speaker labels in the dialogue box, for every actor that speaks. */
    names: Partial<Record<StoryActor, string>>;
    /** The dark doorway Morvak uses. */
    portal: Point;
    /** A sleeping shrine portal; `y` is its plinth height, e.g. `SHRINE_TOP` on a dais. */
    shrine?: Point & { y: number; rotation?: number };
    steps: StoryStep[];
    /** Optional closing card; its button ends the film. */
    ending?: StoryEnding;
};
/** Closing card shown after a film's last step, in the end-card style. */
export type StoryEnding = { title: string; copy: string; button: string };
