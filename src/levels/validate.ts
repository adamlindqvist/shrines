import type { Bounds } from '../gameplay/collision';
import { PLATFORM } from '../gameplay/platforms';
import { GATE } from '../objects/gate';
import { BRIDGE } from '../objects/shrine';

import type { Condition, LevelDefinition, SceneDefinition, SceneObject, StoryDefinition, StoryStep } from './types';

/** Validate references before allocating any GPU resources or installing listeners. */
export function validateLevel(level: LevelDefinition, scene: SceneDefinition) {
    const fail = (path: string, reason: string): never => {
        throw new Error(`Level ${level.id}: ${path}: ${reason}`);
    };
    const finite = (value: number, path: string) => {
        if (!Number.isFinite(value)) fail(path, 'must be finite');
    };
    const positive = (value: number, path: string) => {
        finite(value, path);
        if (value <= 0) fail(path, 'must be positive');
    };
    const bounds = (value: Bounds, path: string) => {
        for (const key of ['minX', 'maxX', 'minZ', 'maxZ'] as const) finite(value[key], `${path}.${key}`);
        if (value.minX >= value.maxX || value.minZ >= value.maxZ) fail(path, 'requires min < max');
    };
    // All authoring data must remain JSON-compatible, including camera/terrain data.
    const data = (value: unknown, path: string) => {
        if (typeof value === 'number') finite(value, path);
        else if (Array.isArray(value)) value.forEach((v, i) => data(v, `${path}[${i}]`));
        else if (value && typeof value === 'object') {
            if (Object.getPrototypeOf(value) !== Object.prototype) fail(path, 'requires plain data');
            for (const [key, v] of Object.entries(value)) data(v, `${path}.${key}`);
        } else if (value !== null && !['string', 'boolean'].includes(typeof value)) fail(path, 'requires JSON data');
    };
    data(scene, 'scene');
    data(level, 'level');
    if (level.scene !== scene.id) fail('scene', `unknown scene ${level.scene}`);
    bounds(scene.walkBounds, 'walkBounds');
    bounds(scene.blockBounds, 'blockBounds');
    finite(scene.spawn.x, 'spawn.x');
    finite(scene.spawn.z, 'spawn.z');
    if (
        scene.spawn.x < scene.walkBounds.minX ||
        scene.spawn.x > scene.walkBounds.maxX ||
        scene.spawn.z < scene.walkBounds.minZ ||
        scene.spawn.z > scene.walkBounds.maxZ
    )
        fail('spawn', 'outside walk bounds');
    positive(level.hud.maxHealth, 'hud.maxHealth');
    positive(scene.camera.camera.orthoHeight, 'camera.orthoHeight');
    positive(scene.camera.camera.minVisibleHalfWidth, 'camera.minVisibleHalfWidth');
    if (scene.camera.camera.orthoHeight < 10 || scene.camera.camera.minVisibleHalfWidth < 12)
        fail('camera', 'adventure framing requires half-height >= 10 and half-width >= 12');
    const terrain = scene.terrain;
    positive(terrain.wallHeight, 'terrain.wallHeight');
    if ('kind' in terrain) {
        positive(terrain.blend, 'terrain.blend');
        if (!terrain.land.length) fail('terrain.land', 'must not be empty');
        for (const [i, shape] of [...terrain.land, ...terrain.water, ...terrain.islets].entries()) {
            if ('r' in shape) positive(shape.r, `terrain.shape[${i}].r`);
            else {
                bounds(shape, `terrain.shape[${i}]`);
                positive(shape.radius, `terrain.shape[${i}].radius`);
            }
        }
    } else {
        positive(terrain.halfWidth, 'terrain.halfWidth');
        positive(terrain.halfDepth, 'terrain.halfDepth');
        positive(terrain.cornerRadius, 'terrain.cornerRadius');
    }
    const objects = new Map<string, SceneObject>();
    for (const [i, object] of [...scene.scenery, ...scene.objects].entries()) {
        const path = `objects[${i}]`;
        if ('id' in object) {
            if (!object.id || objects.has(object.id)) fail(`${path}.id`, 'must be nonempty and unique');
            objects.set(object.id, object);
        }
        if ('x' in object) {
            finite(object.x, `${path}.x`);
            finite(object.z, `${path}.z`);
        }
        if ('scale' in object && object.scale !== undefined) positive(object.scale, `${path}.scale`);
        if (object.type === 'bridge') {
            positive(object.length, `${path}.length`);
            if (object.length <= BRIDGE.pillarInset * 2) fail(`${path}.length`, 'too short for bridge pillars');
        }
        if (object.type === 'plate' && object.mode !== undefined && !['permanent', 'temporary'].includes(object.mode))
            fail(`${path}.mode`, 'must be permanent or temporary');
        if (object.type === 'gate') {
            positive(object.width, `${path}.width`);
            if (object.width < GATE.minWidth) fail(`${path}.width`, `must be at least ${GATE.minWidth} to carry a box`);
            if (object.rotation !== undefined) finite(object.rotation, `${path}.rotation`);
        }
        if (object.type === 'portal' && object.reach !== undefined) positive(object.reach, `${path}.reach`);
        if (object.type === 'bushCluster') {
            if (object.count !== undefined && (!Number.isInteger(object.count) || object.count < 0))
                fail(path, 'invalid count');
            if (object.spread !== undefined) positive(object.spread, `${path}.spread`);
        }
        if (object.type === 'platform') {
            for (const key of ['width', 'depth'] as const) {
                positive(object[key], `${path}.${key}`);
                if (object[key] < PLATFORM.minSize)
                    fail(`${path}.${key}`, `must be at least ${PLATFORM.minSize} to carry a box`);
            }
            finite(object.travel.x, `${path}.travel.x`);
            finite(object.travel.z, `${path}.travel.z`);
            positive(object.duration, `${path}.duration`);
            finite(object.dwell, `${path}.dwell`);
            if (object.dwell < 0) fail(`${path}.dwell`, 'must not be negative');
            finite(object.phase, `${path}.phase`);
        }
        if (object.type === 'pier') {
            positive(object.width, `${path}.width`);
            positive(object.depth, `${path}.depth`);
        }
        if (object.type === 'water') {
            bounds(object, path);
            if (!('kind' in terrain)) fail(path, 'water requires river terrain');
        }
        if (object.type === 'zone') {
            bounds(object, path);
            finite(object.minY, `${path}.minY`);
            finite(object.maxY, `${path}.maxY`);
            if (object.minY > object.maxY) fail(path, 'requires minY <= maxY');
        }
    }
    const reference = (id: string, type: SceneObject['type'], path: string) => {
        if (objects.get(id)?.type !== type) fail(path, `${id} must reference a ${type}`);
    };
    const condition = (c: Condition, path: string) => {
        switch (c.type) {
            case 'all':
            case 'any':
                if (!c.conditions.length) fail(path, 'conditions must not be empty');
                c.conditions.forEach((child, i) => condition(child, `${path}.conditions[${i}]`));
                break;
            case 'plateActive':
                reference(c.target, 'plate', path);
                break;
            case 'enemyDefeated': {
                const type = objects.get(c.target)?.type;
                if (type !== 'slime' && type !== 'warden') fail(path, `${c.target} must reference a slime or warden`);
                break;
            }
            case 'portalReached':
                reference(c.target, 'portal', path);
                break;
            case 'zoneVisited':
                reference(c.target, 'zone', path);
                break;
            default:
                fail(path, 'unknown condition');
        }
    };
    for (const [i, object] of [...scene.scenery, ...scene.objects].entries()) {
        if (object.type === 'gate') condition(object.openWhen, `objects[${i}].openWhen`);
        if (object.type === 'lightPillar') reference(object.plate, 'plate', `objects[${i}].plate`);
    }
    const all = [...scene.scenery, ...scene.objects];
    if (all.filter((o) => o.type === 'warden').length > 1) fail('objects', 'at most one warden per level');
    if (all.some((o) => o.type === 'warden') && !all.some((o) => o.type === 'lightPillar'))
        fail('objects', 'a warden needs at least one lightPillar to break its veil');
    for (const [i, object] of [...scene.scenery, ...scene.objects].entries()) {
        if (object.type !== 'plate') continue;
        if (object.showDependency !== undefined && typeof object.showDependency !== 'boolean')
            fail(`objects[${i}].showDependency`, 'must be a boolean');
        if (object.showDependency && !object.requiresPlate)
            fail(`objects[${i}].showDependency`, 'requires requiresPlate');
        if (object.requiresPlate === undefined) continue;
        const path = `objects[${i}].requiresPlate`;
        reference(object.requiresPlate, 'plate', path);
        const visited = new Set([object.id]);
        let required = object.requiresPlate;
        while (required) {
            if (visited.has(required)) fail(path, 'plate prerequisites must not form a cycle');
            visited.add(required);
            const source = objects.get(required);
            if (source?.type === 'plate') {
                if (source.mode === 'temporary') fail(path, 'requires a permanent plate');
                required = source.requiresPlate ?? '';
            } else fail(path, `${required} must reference a plate`);
        }
    }
    const containsTemporaryPlate = (c: Condition): boolean => {
        if (c.type === 'all' || c.type === 'any') return c.conditions.some(containsTemporaryPlate);
        if (c.type !== 'plateActive') return false;
        const target = objects.get(c.target);
        return target?.type === 'plate' && target.mode === 'temporary';
    };
    const ids = new Set<string>();
    for (const [i, rule] of level.rules.entries()) {
        const path = `rules[${i}]`;
        if (!rule.id || ids.has(rule.id)) fail(`${path}.id`, 'must be nonempty and unique');
        ids.add(rule.id);
        condition(rule.when, `${path}.when`);
        for (const [j, action] of rule.actions.entries()) {
            const targets = { openBridge: 'bridge', openPortal: 'portal', activatePlatform: 'platform' } as const;
            if (!Object.hasOwn(targets, action.type)) fail(path, 'unknown action');
            reference(action.target, targets[action.type], `${path}.actions[${j}]`);
            if (action.type === 'openPortal' && containsTemporaryPlate(rule.when))
                fail(`${path}.when`, 'temporary plates cannot unlock portals; use permanent plates');
        }
    }
    condition(level.completion, 'completion');
}

/** Story scenes hold scenery only; gameplay objects belong to levels. */
const STORY_SCENERY = new Set<SceneObject['type']>([
    'lightPillar',
    'tree',
    'rock',
    'bush',
    'bushCluster',
    'log',
    'pot',
    'signpost',
    'shrineDais'
]);
/** Cutscene zoom stays close to the shared adventure framing. */
export const STORY_ZOOM = { min: 0.85, max: 1.05 };

/** Validate a story before building its scene: actors, timings, framing and walk targets. */
export function validateStory(story: StoryDefinition) {
    const fail = (path: string, reason: string): never => {
        throw new Error(`Story ${story.id}: ${path}: ${reason}`);
    };
    const data = (value: unknown, path: string) => {
        if (typeof value === 'number') {
            if (!Number.isFinite(value)) fail(path, 'must be finite');
        } else if (Array.isArray(value)) value.forEach((v, i) => data(v, `${path}[${i}]`));
        else if (value && typeof value === 'object') {
            if (Object.getPrototypeOf(value) !== Object.prototype) fail(path, 'requires plain data');
            for (const [key, v] of Object.entries(value)) data(v, `${path}.${key}`);
        } else if (value !== null && !['string', 'boolean'].includes(typeof value)) fail(path, 'requires JSON data');
    };
    data(story, 'story');
    const { scene } = story;
    const b = scene.walkBounds;
    const inside = (p: { x: number; z: number }, path: string) => {
        if (p.x < b.minX || p.x > b.maxX || p.z < b.minZ || p.z > b.maxZ) fail(path, 'must lie inside walkBounds');
    };
    inside(scene.spawn, 'scene.spawn');
    inside(story.portal, 'portal');
    if (story.shrine) inside(story.shrine, 'shrine');
    for (const [i, object] of [...scene.scenery, ...scene.objects].entries())
        if (!STORY_SCENERY.has(object.type)) fail(`scene object ${i}`, `${object.type} is not story scenery`);
    const visible = new Map<string, boolean>([['hero', true]]);
    for (const [actor, at] of Object.entries(story.actors)) {
        inside(at, `actors.${actor}`);
        visible.set(actor, !at.hidden);
    }
    const seconds = (value: number, path: string) => {
        if (value < 0) fail(path, 'must not be negative');
    };
    const check = (step: StoryStep, path: string) => {
        if ('actor' in step && !visible.has(step.actor)) fail(`${path}.actor`, `unknown actor ${step.actor}`);
        if ('seconds' in step) seconds(step.seconds, `${path}.seconds`);
        switch (step.type) {
            case 'say':
            case 'voice':
                // Only on-stage actors speak aloud; a voice may come from offstage.
                if (step.type === 'say' && !visible.get(step.speaker))
                    fail(`${path}.speaker`, `${step.speaker} is not on stage`);
                if (!story.names[step.speaker]) fail(`names.${step.speaker}`, 'is required for a speaker');
                if (!step.text) fail(`${path}.text`, 'is required');
                break;
            case 'narrate':
                if (!step.text) fail(`${path}.text`, 'is required');
                break;
            case 'walk':
                if (!visible.get(step.actor)) fail(`${path}.actor`, `${step.actor} is not on stage`);
                if (!step.to.length) fail(`${path}.to`, 'requires at least one point');
                if (step.speed <= 0) fail(`${path}.speed`, 'must be positive');
                step.to.forEach((p, i) => inside(p, `${path}.to[${i}]`));
                break;
            case 'camera':
                if (step.zoom < STORY_ZOOM.min || step.zoom > STORY_ZOOM.max)
                    fail(`${path}.zoom`, `must be within ${STORY_ZOOM.min}–${STORY_ZOOM.max}`);
                break;
            case 'appear':
                if (visible.get(step.actor)) fail(`${path}.actor`, `${step.actor} is already on stage`);
                visible.set(step.actor, true);
                break;
            case 'vanish':
                if (!visible.get(step.actor)) fail(`${path}.actor`, `${step.actor} is not on stage`);
                if (step.into === 'shrine' && !story.shrine) fail(`${path}.into`, 'requires story.shrine');
                visible.set(step.actor, false);
                break;
            case 'shrineOpen':
                if (!story.shrine) fail(path, 'requires story.shrine');
                break;
            case 'parallel':
                if (!step.steps.length) fail(`${path}.steps`, 'requires at least one step');
                step.steps.forEach((s, i) => check(s, `${path}.steps[${i}]`));
                break;
        }
    };
    if (!story.steps.length) fail('steps', 'requires at least one step');
    if (story.ending)
        for (const key of ['title', 'copy', 'button'] as const)
            if (!story.ending[key]) fail(`ending.${key}`, 'is required');
    story.steps.forEach((step, i) => check(step, `steps[${i}]`));
}
