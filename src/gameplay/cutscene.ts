import type { Entity } from 'playcanvas';

import type { StoryActor, StoryDefinition, StoryEnding, StoryMood, StoryPose, StoryStep } from '../levels/types';
import type { AdventurerHandles, RestTransform } from '../objects/adventurer';
import type { PrincessHandles } from '../objects/princess';
import type { DarkPortalHandles } from '../objects/story-effects';
import type { WardenHandles } from '../objects/warden';
import type { WarlordHandles } from '../objects/warlord';

import { PlayerController } from './player';
import type { Point } from './puzzle';

/** Story playback tuning; times are seconds of story time. */
export const CUTSCENE = {
    /** Same frame clamp as gameplay. */
    maxDt: 0.035,
    /** Typewriter speed in characters per second. */
    typeRate: 42,
    /** Exponential turn rate while walking. */
    turnRate: 12,
    /** Distance per full princess/warlord stride cycle, in world units. */
    strideLength: 2.4,
    /** Height a captured actor floats inside the crystal. */
    floatHeight: 0.35,
    /** Hero walk speed that plays a full stride, in world units per second. */
    heroPace: 3,
    /** Slow turn of the portal swirl, in degrees per second. */
    swirlSpeed: 50
};

/** Everything a story directs, as built by the story scene. */
export type StoryCast = {
    hero: AdventurerHandles;
    princess?: PrincessHandles;
    warlord?: WarlordHandles;
    warden?: WardenHandles;
    portal: DarkPortalHandles;
    /** Capture shell parented to the princess root. */
    crystal: Entity;
    shockwave: Entity;
    /** The shrine portal's opening, when the story has one. */
    shrine?: ShrinePortal;
};

/** The parts of a `PortalController` a story drives. */
export type ShrinePortal = {
    readonly progress: number;
    open(): void;
    update(dt: number): void;
};

/** Colour behind a fade: black, or the warm portal light an area's arrival fades in from. */
export type FadeTone = 'black' | 'light';

/** The colour a film ends on, if it ends covered, so the next area can fade in from it. */
export function storyEndTone(story: StoryDefinition): FadeTone | undefined {
    const fades = story.steps.flatMap((step) => (step.type === 'parallel' ? step.steps : [step]));
    const last = fades.filter((step) => step.type === 'fade').at(-1);
    return last && last.type === 'fade' && last.to !== 'clear' ? last.to : undefined;
}

/** One dialogue line as it should currently read. */
export type DialogueLine = {
    /** Null for narration. */
    speaker: string | null;
    tone: StoryActor | 'narrator';
    text: string;
    /** Characters revealed so far. */
    shown: number;
    complete: boolean;
};

/** Presentation the player drives; kept as an interface so tests run without a DOM. */
export type CutsceneScreen = {
    say(line: DialogueLine): void;
    hideDialogue(): void;
    /** 0 is clear, 1 is fully covered by `tone`. */
    fade(opacity: number, tone: FadeTone): void;
    /** Shows the closing card; its button calls the player's `advance`. */
    ending(card: StoryEnding): void;
};

export type CutsceneCamera = {
    frameShot(x: number, z: number, zoom: number): void;
    setMood(t: number): void;
};

/** Pose channels blended between steps; all are offsets from the rest pose. */
type PoseValues = {
    /** Whole-body pitch in degrees; negative leans back. */
    lean: number;
    /** Visual lift in world units; negative sits down. */
    drop: number;
    /** Right arm raise in degrees. */
    arm: number;
    /** Both arms lifted in surprise, in degrees. */
    arms: number;
    /** Feet pushed forward when sitting, 0–1. */
    legs: number;
};

const POSES: Record<Exclude<StoryPose, 'nod' | 'standUp'>, PoseValues> = {
    rest: { lean: 0, drop: 0, arm: 0, arms: 0, legs: 0 },
    gasp: { lean: -6, drop: 0, arm: 0, arms: 28, legs: 0 },
    raiseHand: { lean: -4, drop: 0, arm: 140, arms: 0, legs: 0 },
    fall: { lean: -16, drop: -0.3, arm: 0, arms: 18, legs: 1 }
};

const smooth = (t: number) => {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Stage state for one character: position, facing, visibility, pose and stride. */
class Actor {
    x: number;
    z: number;
    lift = 0;
    heading: number;
    scale = 1;
    visible: boolean;
    pose: PoseValues = { ...POSES.rest };
    /** Remaining nod pulse, 0–1 of its duration. */
    nod = 0;
    /** World distance moved this frame, consumed by `animate`. */
    dx = 0;
    dz = 0;
    private stride = 0;
    private gait = 0;
    readonly kind: StoryActor;
    readonly entity: Entity;
    private readonly rest: RestTransform[];
    private readonly hero?: PlayerController;
    private readonly handles: AdventurerHandles | PrincessHandles | WarlordHandles | WardenHandles;

    constructor(
        kind: StoryActor,
        handles: AdventurerHandles | PrincessHandles | WarlordHandles | WardenHandles,
        visible: boolean
    ) {
        this.kind = kind;
        this.handles = handles;
        this.entity = handles.entity;
        this.rest = handles.rest;
        const p = this.entity.getPosition();
        this.x = p.x;
        this.z = p.z;
        this.heading = toRadians(this.entity.getEulerAngles().y);
        this.visible = visible;
        // Story walks are slower than play, so the gait reaches a full stride at story pace.
        if (kind === 'hero')
            this.hero = new PlayerController(handles as AdventurerHandles, undefined, CUTSCENE.heroPace);
    }

    /** Moves toward (x, z) at `speed`; returns true on arrival. */
    walkToward(target: Point, speed: number, dt: number, turn: boolean) {
        const ox = target.x - this.x,
            oz = target.z - this.z;
        const distance = Math.hypot(ox, oz);
        const step = Math.min(distance, speed * dt);
        if (distance > 1e-4) {
            this.dx += (ox / distance) * step;
            this.dz += (oz / distance) * step;
            this.x += (ox / distance) * step;
            this.z += (oz / distance) * step;
            if (turn) {
                const want = Math.atan2(ox, oz);
                this.heading += wrapAngle(want - this.heading) * (1 - Math.exp(-CUTSCENE.turnRate * dt));
            }
        }
        return distance - step <= 1e-4;
    }

    /** Applies stage state and the procedural walk and pose to the entity hierarchy. */
    animate(dt: number, time: number) {
        const e = this.entity;
        e.enabled = this.visible;
        e.setPosition(this.x, this.lift, this.z);
        e.setEulerAngles(0, (this.heading * 180) / Math.PI, 0);
        e.setLocalScale(this.scale, this.scale, this.scale);
        const moved = Math.hypot(this.dx, this.dz);
        const speed = dt > 0 ? moved / dt : 0;
        if (this.hero) {
            this.hero.heading = this.heading;
            this.hero.animate({
                dt,
                time,
                dx: this.dx,
                dz: this.dz,
                carrying: false,
                swing: 0,
                attackHeading: this.heading,
                invincible: 0
            });
        } else {
            this.gait += (Math.min(1, speed / 1.6) - this.gait) * (1 - Math.exp(-14 * dt));
            this.stride = (this.stride + moved * ((Math.PI * 2) / CUTSCENE.strideLength)) % (Math.PI * 2);
            for (const pose of this.rest) {
                pose.entity.setLocalPosition(pose.position);
                pose.entity.setLocalRotation(pose.rotation);
            }
        }
        this.dx = this.dz = 0;
        this.applyPose(time);
    }

    private applyPose(time: number) {
        const { lean, drop, arm, arms, legs } = this.pose;
        const nod = this.nod > 0 ? Math.sin(Math.PI * (1 - this.nod)) * 14 : 0;
        const step = Math.sin(this.stride);
        const breathe = Math.sin(time * 2.1 + (this.kind === 'warlord' ? 1.7 : 0.4)) * 0.012;
        if (this.kind === 'hero') {
            const h = this.handles as AdventurerHandles;
            const v = h.visual.getLocalPosition();
            h.visual.setLocalPosition(v.x, v.y + drop, v.z - legs * 0.05);
            h.visual.setLocalEulerAngles(lean, 0, 0);
            if (nod) h.torso.setLocalEulerAngles(nod, 0, 0);
            if (legs)
                for (const boot of [h.leftBoot, h.rightBoot]) {
                    const b = boot.getLocalPosition();
                    boot.setLocalPosition(b.x, b.y + legs * 0.06, b.z + legs * 0.28);
                    boot.setLocalEulerAngles(-legs * 25, 0, 0);
                }
            if (arms) {
                h.swordPivot.setLocalEulerAngles(-12 - arms, -18, -arms * 0.6);
                h.shieldPivot.setLocalEulerAngles(-arms, 0, arms * 0.6);
            }
            return;
        }
        const restOf = (entity: Entity) => this.rest.find((pose) => pose.entity === entity)!;
        if (this.kind === 'warden') {
            // A heavy, slow rock from side to side and a breathing swell.
            const h = this.handles as WardenHandles;
            const sway = Math.sin(this.stride) * this.gait;
            h.body.setLocalPosition(0, Math.abs(sway) * 0.08 + drop, 0);
            h.body.setLocalScale(1, 1 + breathe * 2, 1);
            h.body.setLocalEulerAngles(lean, 0, sway * 6);
            h.leftArm.setLocalEulerAngles(sway * 12 - arms - arm, 0, 0);
            h.rightArm.setLocalEulerAngles(-sway * 12 - arms - arm, 0, 0);
            return;
        }
        if (this.kind === 'princess') {
            const h = this.handles as PrincessHandles;
            const bob = 0.5 * (1 - Math.cos(2 * this.stride)) * 0.03 * this.gait;
            h.visual.setLocalPosition(0, bob + drop + breathe * 0.5, 0);
            h.visual.setLocalEulerAngles(lean, 0, 0);
            h.skirt.setLocalEulerAngles(0, 0, step * 4 * this.gait);
            h.head.setLocalEulerAngles(nod - lean * 0.4, 0, -step * 2 * this.gait);
            h.leftArm.setLocalEulerAngles(step * 14 * this.gait - arms, 0, -10 - arms * 0.8);
            h.rightArm.setLocalEulerAngles(-step * 14 * this.gait - arms - arm, 0, 10 + arms * 0.8);
            return;
        }
        const h = this.handles as WarlordHandles;
        const bob = 0.5 * (1 - Math.cos(2 * this.stride)) * 0.05 * this.gait;
        h.visual.setLocalPosition(0, bob + drop, 0);
        h.visual.setLocalEulerAngles(lean, 0, 0);
        h.head.setLocalEulerAngles(nod - lean * 0.3, 0, 0);
        const cape = restOf(h.cape);
        h.cape.setLocalPosition(cape.position.x, cape.position.y + breathe, cape.position.z);
        // Positive pitch swings the hem back (-Z), so the mantle trails behind a walk.
        h.cape.setLocalEulerAngles(6 * this.gait + Math.abs(step) * 4 * this.gait, 0, step * 3 * this.gait);
        for (const [boot, side] of [
            [h.leftBoot, -1],
            [h.rightBoot, 1]
        ] as const) {
            const phase = step * -side;
            const b = restOf(boot).position;
            boot.setLocalPosition(b.x, b.y + Math.max(0, phase) * 0.1 * this.gait, b.z + phase * 0.16 * this.gait);
        }
        h.leftArm.setLocalEulerAngles(step * 10 * this.gait - arms, 0, -arms * 0.5);
        h.rightArm.setLocalEulerAngles(-step * 10 * this.gait - arm - arms, 0, arm * 0.12 + arms * 0.5);
    }
}

/** A running step; `update` returns true once it has finished. */
type Action = { update(dt: number): boolean };

/**
 * Plays a `StoryDefinition` one step at a time on the shared frame clock. Dialogue waits for
 * `advance()`; `skip()` ends the film immediately. Never owns timers or listeners.
 */
export class CutscenePlayer {
    /** Story seconds played, excluding pauses. */
    time = 0;
    done = false;
    paused = false;
    private index = 0;
    private current: Action | null = null;
    private readonly lines = new Set<DialogueAction>();
    private readonly actors = new Map<StoryActor, Actor>();
    private shot = { x: 0, z: 0, zoom: 1 };
    private mood = 0;
    private fadeOpacity = 1;
    private fadeTone: FadeTone = 'black';
    private showingEnding = false;
    private portalOpen = 0;
    private crystalSize = 0;
    private shockwave = { t: 0, x: 0, z: 0 };

    private readonly story: StoryDefinition;
    private readonly cast: StoryCast;
    private readonly camera: CutsceneCamera;
    private readonly screen: CutsceneScreen;
    private readonly onDone: () => void;

    constructor(
        story: StoryDefinition,
        cast: StoryCast,
        camera: CutsceneCamera,
        screen: CutsceneScreen,
        onDone: () => void
    ) {
        this.story = story;
        this.cast = cast;
        this.camera = camera;
        this.screen = screen;
        this.onDone = onDone;
        this.actors.set('hero', new Actor('hero', cast.hero, true));
        if (cast.princess)
            this.actors.set('princess', new Actor('princess', cast.princess, !story.actors.princess?.hidden));
        if (cast.warlord) this.actors.set('warlord', new Actor('warlord', cast.warlord, !story.actors.warlord?.hidden));
        if (cast.warden) this.actors.set('warden', new Actor('warden', cast.warden, !story.actors.warden?.hidden));
        cast.crystal.setLocalScale(0, 0, 0);
        cast.shockwave.enabled = false;
        // Stories open on black and fade in with their first `fade` step.
        screen.fade(this.fadeOpacity, this.fadeTone);
        camera.frameShot(0, 0, 1);
        camera.setMood(0);
        this.apply(0);
    }

    /** Where an actor stands, for tests and diagnostics. */
    actor(kind: StoryActor) {
        const a = this.actors.get(kind);
        return a && { x: a.x, z: a.z, heading: a.heading, visible: a.visible, scale: a.scale, lift: a.lift };
    }

    /** Index of the running top-level step. */
    get step() {
        return this.index;
    }

    update(rawDt: number) {
        if (this.done || this.paused) return;
        const dt = Math.min(rawDt, CUTSCENE.maxDt);
        this.time += dt;
        let budget = dt;
        // Instant steps chain within one frame so dialogue never flickers between lines.
        for (let guard = 0; guard < 64 && !this.done; guard++) {
            if (!this.current) {
                if (this.index >= this.story.steps.length) {
                    // A closing card waits for its button; otherwise the film ends here.
                    if (!this.story.ending) {
                        // Show the last step's final frame (e.g. a fully faded screen) before ending.
                        this.apply(dt);
                        this.finish();
                        return;
                    }
                    if (!this.showingEnding) {
                        this.showingEnding = true;
                        this.screen.hideDialogue();
                        this.screen.ending(this.story.ending);
                    }
                    break;
                }
                this.current = this.start(this.story.steps[this.index]);
            }
            if (!this.current.update(budget)) break;
            budget = 0;
            this.current = null;
            this.index++;
        }
        if (!this.lines.size) this.screen.hideDialogue();
        this.apply(dt);
    }

    /** Reveals the current line, or continues once it is fully shown. */
    advance() {
        if (this.done) return;
        if (this.showingEnding) this.finish();
        for (const line of this.lines) line.advance();
    }

    /** Ends the film at once. */
    skip() {
        this.finish();
    }

    private finish() {
        if (this.done) return;
        this.done = true;
        this.current = null;
        this.lines.clear();
        this.screen.hideDialogue();
        this.onDone();
    }

    private get(kind: StoryActor) {
        const actor = this.actors.get(kind);
        if (!actor) throw new Error(`Story ${this.story.id}: actor ${kind} is not cast`);
        return actor;
    }

    private start(step: StoryStep): Action {
        const timed = (seconds: number, tick: (t: number) => void): Action => {
            let elapsed = 0;
            return {
                update: (dt) => {
                    elapsed += dt;
                    const t = seconds > 0 ? Math.min(1, elapsed / seconds) : 1;
                    tick(t);
                    return t >= 1;
                }
            };
        };
        switch (step.type) {
            case 'say':
            case 'voice':
            case 'narrate': {
                const spoken = step.type !== 'narrate';
                const line = new DialogueAction(
                    spoken ? (this.story.names[step.speaker] ?? null) : null,
                    spoken ? step.speaker : 'narrator',
                    step.text,
                    this.screen,
                    () => this.lines.delete(line)
                );
                this.lines.add(line);
                return line;
            }
            case 'walk': {
                const actor = this.get(step.actor);
                let leg = 0;
                return {
                    update: (dt) => {
                        while (
                            leg < step.to.length &&
                            actor.walkToward(step.to[leg], step.speed, dt, !step.backwards)
                        ) {
                            leg++;
                            dt = 0;
                        }
                        return leg >= step.to.length;
                    }
                };
            }
            case 'face': {
                const actor = this.get(step.actor);
                const from = actor.heading;
                const delta = wrapAngle(toRadians(step.yaw) - from);
                return timed(step.seconds, (t) => (actor.heading = from + delta * smooth(t)));
            }
            case 'pose': {
                const actor = this.get(step.actor);
                if (step.pose === 'nod') {
                    return timed(step.seconds, (t) => (actor.nod = 1 - t));
                }
                const from = { ...actor.pose };
                const to = POSES[step.pose === 'standUp' ? 'rest' : step.pose];
                return timed(step.seconds, (t) => {
                    const k = smooth(t);
                    for (const key of Object.keys(to) as (keyof PoseValues)[])
                        actor.pose[key] = mix(from[key], to[key], k);
                });
            }
            case 'wait':
                return timed(step.seconds, () => undefined);
            case 'camera': {
                const from = { ...this.shot };
                return timed(step.seconds, (t) => {
                    const k = smooth(t);
                    this.shot = {
                        x: mix(from.x, step.x, k),
                        z: mix(from.z, step.z, k),
                        zoom: mix(from.zoom, step.zoom, k)
                    };
                });
            }
            case 'mood': {
                const from = this.mood;
                const to = moodValue(step.mood);
                return timed(step.seconds, (t) => (this.mood = mix(from, to, smooth(t))));
            }
            case 'fade': {
                const from = this.fadeOpacity;
                const to = step.to === 'clear' ? 0 : 1;
                if (step.to !== 'clear') this.fadeTone = step.to;
                return timed(step.seconds, (t) => (this.fadeOpacity = mix(from, to, smooth(t))));
            }
            case 'portal': {
                const from = this.portalOpen;
                const to = step.open ? 1 : 0;
                return timed(step.seconds, (t) => (this.portalOpen = mix(from, to, smooth(t))));
            }
            case 'appear': {
                const actor = this.get(step.actor);
                actor.x = this.story.portal.x;
                actor.z = this.story.portal.z;
                actor.heading = toRadians(step.yaw);
                actor.visible = true;
                actor.scale = 0;
                return timed(step.seconds, (t) => (actor.scale = smooth(t)));
            }
            case 'shockwave': {
                const actor = this.get(step.actor);
                this.shockwave = { t: 0, x: actor.x, z: actor.z };
                return timed(step.seconds, (t) => (this.shockwave.t = t));
            }
            case 'capture': {
                const actor = this.get(step.actor);
                return timed(step.seconds, (t) => {
                    this.crystalSize = smooth(t * 1.25);
                    actor.lift = CUTSCENE.floatHeight * smooth((t - 0.4) / 0.6);
                });
            }
            case 'shrineOpen': {
                const shrine = this.cast.shrine;
                if (!shrine) throw new Error(`Story ${this.story.id}: no shrine portal is cast`);
                shrine.open();
                return { update: () => shrine.progress >= 1 };
            }
            case 'vanish': {
                const actor = this.get(step.actor);
                const from = { x: actor.x, z: actor.z, lift: actor.lift };
                const target = step.into === 'shrine' ? this.story.shrine! : { ...this.story.portal, y: from.lift };
                return timed(step.seconds, (t) => {
                    const k = smooth(t);
                    actor.x = mix(from.x, target.x, k);
                    actor.z = mix(from.z, target.z, k);
                    actor.lift = mix(from.lift, target.y, k) + Math.sin(Math.PI * k) * 0.4;
                    actor.scale = 1 - smooth((t - 0.45) / 0.55);
                    if (t >= 1) actor.visible = false;
                });
            }
            case 'parallel': {
                const children = step.steps.map((s) => ({ action: this.start(s), finished: false }));
                return {
                    update: (dt) => {
                        for (const child of children) if (!child.finished) child.finished = child.action.update(dt);
                        return children.every((child) => child.finished);
                    }
                };
            }
        }
    }

    /** Writes the stage state to the scene. */
    private apply(dt: number) {
        const { portal, crystal, shockwave } = this.cast;
        for (const actor of this.actors.values()) actor.animate(dt, this.time);
        this.camera.frameShot(this.shot.x, this.shot.z, this.shot.zoom);
        this.camera.setMood(this.mood);
        this.screen.fade(this.fadeOpacity, this.fadeTone);
        this.cast.shrine?.update(dt);
        const open = this.portalOpen;
        portal.entity.enabled = open > 0;
        portal.door.setLocalScale(open, open, open);
        portal.swirl.setLocalEulerAngles(0, 0, this.time * CUTSCENE.swirlSpeed);
        crystal.setLocalScale(this.crystalSize, this.crystalSize, this.crystalSize);
        crystal.setLocalEulerAngles(0, this.time * 12, 0);
        const wave = this.shockwave;
        shockwave.enabled = wave.t > 0 && wave.t < 1;
        if (shockwave.enabled) {
            const size = 0.4 + smooth(wave.t) * 4.6;
            shockwave.setPosition(wave.x, 0.05, wave.z);
            shockwave.setLocalScale(size, 1 - wave.t * 0.8, size);
        }
    }
}

const moodValue = (mood: StoryMood) => (mood === 'dusk' ? 1 : 0);

/** A line that types itself out, then waits for the player to continue. */
class DialogueAction implements Action {
    private shown = 0;
    private continued = false;
    private readonly speaker: string | null;
    private readonly tone: DialogueLine['tone'];
    private readonly text: string;
    private readonly screen: CutsceneScreen;
    private readonly onEnd: () => void;

    constructor(
        speaker: string | null,
        tone: DialogueLine['tone'],
        text: string,
        screen: CutsceneScreen,
        onEnd: () => void
    ) {
        this.speaker = speaker;
        this.tone = tone;
        this.text = text;
        this.screen = screen;
        this.onEnd = onEnd;
    }

    get complete() {
        return this.shown >= this.text.length;
    }

    advance() {
        if (this.complete) this.continued = true;
        else this.shown = this.text.length;
    }

    update(dt: number) {
        if (this.continued) {
            this.onEnd();
            return true;
        }
        this.shown = Math.min(this.text.length, this.shown + dt * CUTSCENE.typeRate);
        this.screen.say({
            speaker: this.speaker,
            tone: this.tone,
            text: this.text,
            shown: Math.floor(this.shown),
            complete: this.complete
        });
        return false;
    }
}
