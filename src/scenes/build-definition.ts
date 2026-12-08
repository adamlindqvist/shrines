import type { AdventureCast } from '../gameplay/adventure';
import { WARDEN } from '../gameplay/warden';
import type { SceneDefinition, SceneObject } from '../levels/types';

import type { SceneBuilder } from './builder';

/**
 * Shared data interpreter. Preserve list order: factories consume the seeded random stream.
 * `isWater` limits closed-bridge blockers to the water they span.
 */
export function buildDefinition(
    builder: SceneBuilder,
    definition: SceneDefinition,
    isWater?: (x: number, z: number) => boolean
): AdventureCast {
    const cast: AdventureCast = {
        player: null!,
        blocks: [],
        plates: [],
        plateConnectors: [],
        portals: [],
        slimes: [],
        hearts: [],
        wardens: [],
        wardenHearts: [],
        pillars: [],
        bridges: [],
        gates: [],
        platforms: []
    };
    const add = (object: SceneObject) => {
        switch (object.type) {
            case 'tree':
                builder.addTree(object);
                break;
            case 'rock':
                builder.addRock(object);
                break;
            case 'bush':
                builder.addBush(object);
                break;
            case 'bushCluster':
                builder.addBushCluster(object);
                break;
            case 'pot':
                builder.addPot(object);
                break;
            case 'log':
                builder.addLog(object);
                break;
            case 'signpost':
                builder.addSignpost(object);
                break;
            case 'shrineDais':
                builder.addShrineDais(object);
                break;
            case 'bridge':
                cast.bridges.push(builder.addBridge({ ...object, dynamic: object.state === 'closed', isWater }));
                break;
            case 'gate':
                cast.gates.push(builder.addGate(object));
                break;
            case 'block':
                cast.blocks.push(builder.addPushBlock(object, object.symbol));
                break;
            case 'plate':
                cast.plates.push(builder.addSunSwitch({ ...object, rotation: 0 }, object.symbol));
                break;
            case 'portal':
                cast.portals.push(builder.addPortal(object));
                break;
            case 'slime':
                cast.slimes.push(builder.addSlime(object));
                cast.hearts.push(builder.addHeartPickup(object));
                break;
            case 'warden':
                cast.wardens.push(builder.addWarden(object));
                // One heart for each cleared phase but the last.
                for (let i = 1; i < WARDEN.phases; i++) cast.wardenHearts.push(builder.addHeartPickup(object));
                break;
            case 'lightPillar':
                cast.pillars.push(builder.addLightPillar(object));
                break;
            case 'pier':
                builder.addPier(object);
                break;
            case 'platform':
                cast.platforms.push(builder.addPlatform(object));
                break;
            case 'zone':
            case 'water':
                break;
        }
    };
    definition.scenery.forEach(add);
    cast.player = builder.addAdventurer(definition.spawn);
    definition.objects.forEach(add);
    const plates = [...definition.scenery, ...definition.objects].filter((o) => o.type === 'plate');
    for (const plate of plates) {
        if (!plate.showDependency) continue;
        const source = plates.find((p) => p.id === plate.requiresPlate)!;
        cast.plateConnectors.push({ sourceId: source.id, handles: builder.addPlateConnector(source, plate) });
    }
    return cast;
}
