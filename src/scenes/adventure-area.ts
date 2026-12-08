import { Color, Entity } from 'playcanvas';

import type { AppContext, SceneInstance } from '../app/context';
import { AdventureGame } from '../gameplay/adventure';
import type { AdventureCast, AdventureDeps, AdventureDiagnostics } from '../gameplay/adventure';
import type { LevelDefinition, SceneDefinition } from '../levels/types';
import { validateLevel } from '../levels/validate';
import { BRIDGE } from '../objects/shrine';
import type { NatureModels } from '../rendering/nature-pack';
import { createPalette } from '../rendering/palette';
import type { Palette } from '../rendering/palette';
import { createRandom } from '../rendering/random';
import type { Random } from '../rendering/random';
import { SceneResources } from '../rendering/resources';

import { buildDefinition } from './build-definition';
import { SceneBuilder } from './builder';
import type { SceneLayout } from './builder';
import { CameraRig } from './camera-rig';
import { createNatureScene } from './nature-scene';
import { createRiverIsland } from './river-island';
import { createSky } from './sky';
import { BACKDROP_SIZE, createBackdrop, createIsland } from './terrain';

declare global {
    // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
    interface Window {
        meadow?: AdventureDiagnostics;
    }
}

/** Extra shore gap on each side of a pier along X, in world units. */
const PIER_SHORE_MARGIN = 0.6;

type JourneyHooks = Pick<
    AdventureDeps,
    | 'initialHealth'
    | 'onComplete'
    | 'onLevelCompleted'
    | 'onRestart'
    | 'stage'
    | 'title'
    | 'levelMenu'
    | 'onReplayStory'
    | 'arrival'
>;

/** A constructed scene world: terrain, props, sky, camera rig and the resources it owns. */
export type AreaWorld = {
    root: Entity;
    resources: SceneResources;
    palette: Palette;
    rand: Random;
    builder: SceneBuilder;
    cast: AdventureCast;
    /** Available after `finish()`. */
    layout: SceneLayout;
    rig: CameraRig;
    destroy(): void;
};

/**
 * Builds a scene definition's world in seeded draw order. `extend` places extra props
 * (such as cutscene actors) before the builder is finished.
 */
export function buildArea(
    context: AppContext,
    scene: SceneDefinition,
    nature: NatureModels,
    extend?: (builder: SceneBuilder) => void
): AreaWorld {
    const { app, device } = context;
    const resources = new SceneResources();
    const palette = createPalette(resources);
    const rand = createRandom(scene.seed);
    const root = new Entity(scene.name);
    app.root.addChild(root);
    const terrain = { device, resources, rand };
    const all = [...scene.scenery, ...scene.objects];
    const openings = [
        ...all
            .filter((o) => o.type === 'bridge')
            .map((o) => ({
                minX: o.x - BRIDGE.width / 2,
                maxX: o.x + BRIDGE.width / 2,
                minZ: o.z - o.length / 2,
                maxZ: o.z + o.length / 2
            })),
        // Piers widen their gap so neighbouring shore circles do not crowd the planks.
        ...all
            .filter((o) => o.type === 'pier')
            .map((o) => ({
                minX: o.x - o.width / 2 - PIER_SHORE_MARGIN,
                maxX: o.x + o.width / 2 + PIER_SHORE_MARGIN,
                minZ: o.z - o.depth / 2,
                maxZ: o.z + o.depth / 2
            }))
    ];
    const waterRegions = all.filter((o) => o.type === 'water');
    const river = 'kind' in scene.terrain ? createRiverIsland(terrain, root, { ...scene.terrain, openings }) : null;
    const island = 'kind' in scene.terrain ? river! : createIsland(terrain, root, scene.terrain);
    const builder = new SceneBuilder({ device, palette }, rand, root, nature);
    for (const o of river?.obstacles ?? []) builder.addObstacle(o.x, o.z, o.r);
    const cast = buildDefinition(builder, scene, river?.isWater);
    createBackdrop({ device, resources }, root, island, scene.backdrop);
    // The sky draws from its own stream so it never shifts scenery generation.
    const sky = createSky({ device, resources }, root, island, {
        size: scene.backdrop.size ?? BACKDROP_SIZE,
        seed: scene.seed * 7919 + 17,
        islets: scene.backdrop.islets
    });
    extend?.(builder);
    const built = builder.finish();
    const layout: SceneLayout = {
        ...built,
        ...(river && {
            water: (x: number, z: number) =>
                river.isWater(x, z) &&
                waterRegions.some((w) => x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ)
        }),
        animate(time: number) {
            built.animate(time);
            river?.animate(time);
            sky.animate(time);
        }
    };
    const c = scene.camera;
    const rig = new CameraRig(app, root, {
        ...c,
        ambient: new Color(...c.ambient),
        camera: { ...c.camera, clearColor: new Color(...c.camera.clearColor) },
        sun: { ...c.sun, color: new Color(...c.sun.color) },
        fill: { ...c.fill, color: new Color(...c.fill.color) }
    });
    return {
        root,
        resources,
        palette,
        rand,
        builder,
        cast,
        layout,
        rig,
        destroy() {
            rig.destroy();
            root.destroy();
            resources.destroy();
        }
    };
}

/** Builds a data-authored scene; the level supplies rules, never construction callbacks. */
export function createAdventureArea(
    context: AppContext,
    scene: SceneDefinition,
    level: LevelDefinition,
    hooks: JourneyHooks = {},
    nature?: NatureModels
): SceneInstance {
    validateLevel(level, scene);
    if (!nature)
        return createNatureScene(context, (models) => createAdventureArea(context, scene, level, hooks, models));
    const world = buildArea(context, scene, nature);
    const { root, rand, palette, layout, rig, cast } = world;
    const game = new AdventureGame({ context, root, rand, palette, layout, rig, cast, scene, level, ...hooks });
    Object.defineProperty(window, 'meadow', { configurable: true, get: () => game.diagnostics() });
    return {
        update: (dt) => game.update(dt),
        resize: () => rig.resize(),
        destroy() {
            delete window.meadow;
            game.destroy();
            world.destroy();
        }
    };
}
