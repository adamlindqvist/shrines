import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

import { AppBase, AppOptions, Entity, NullGraphicsDevice, RenderComponentSystem } from 'playcanvas';

registerHooks({
    resolve(specifier, context, next) {
        if (specifier === '../levels') return next('../levels/index.ts', context);
        return next(specifier.startsWith('.') && !/\.[a-z]+$/.test(specifier) ? `${specifier}.ts` : specifier, context);
    }
});
const { WARDEN, WardenController } = await import('../src/gameplay/warden.ts');
const { LightPillar, PILLAR } = await import('../src/gameplay/light-pillars.ts');
const { Collision } = await import('../src/gameplay/collision.ts');
const { createWarden } = await import('../src/objects/warden.ts');
const { createLightPillar, LIGHT_PILLAR } = await import('../src/objects/light-pillar.ts');
const { createPalette } = await import('../src/rendering/palette.ts');
const { SceneResources } = await import('../src/rendering/resources.ts');
const { validateLevel } = await import('../src/levels/validate.ts');
const { levelDefinitions, sceneDefinitions } = await import('../src/levels/index.ts');

const DT = 1 / 60;

function arena(t) {
    const canvas = { id: 'warden-test', width: 64, height: 64 };
    const device = new NullGraphicsDevice(canvas);
    const app = new AppBase(canvas);
    const options = new AppOptions();
    options.graphicsDevice = device;
    options.componentSystems = [RenderComponentSystem];
    app.init(options);
    const resources = new SceneResources();
    const props = { device, palette: createPalette(resources) };
    const root = new Entity();
    app.root.addChild(root);
    const place = (x, z) => {
        const e = new Entity();
        root.addChild(e);
        e.setPosition(x, 0, z);
        return e;
    };
    const collision = new Collision([], { minX: -20, maxX: 20, minZ: -20, maxZ: 20 });
    const handles = createWarden(props, place(0, 0));
    const warden = new WardenController('warden', handles, collision);
    const pillar = new LightPillar(
        { type: 'lightPillar', id: 'p', x: 6, z: 0, plate: 'plate' },
        createLightPillar(props, place(6, 0))
    );
    const player = place(0, 6);
    const hits = [];
    let blocking = false;
    const target = {
        entity: player,
        canBeHit: () => true,
        hit: (dx, dz, d) => {
            hits.push({ dx, dz, d, blocked: blocking });
            return blocking;
        }
    };
    t.after(() => {
        root.destroy();
        resources.destroy();
        app.destroy();
    });
    const run = (seconds, plateActive = false) => {
        const events = [];
        for (let s = 0; s < seconds - 1e-9; s += DT) {
            pillar.update(DT, plateActive);
            events.push(...warden.update(DT, s, target, [pillar]));
        }
        return events;
    };
    return { warden, handles, pillar, player, hits, run, block: (on) => (blocking = on) };
}

test('the arena validates with three pillars, a warden and its closing portal', () => {
    const scene = sceneDefinitions['dusk-ring'];
    validateLevel(levelDefinitions['dusk-ring'], scene);
    const all = [...scene.scenery, ...scene.objects];
    assert.equal(all.filter((o) => o.type === 'lightPillar').length, 3);
    assert.equal(all.filter((o) => o.type === 'warden').length, 1);
    const broken = structuredClone(scene);
    broken.objects.push({ type: 'warden', id: 'second', x: 1, z: 1 });
    assert.throws(() => validateLevel(levelDefinitions['dusk-ring'], broken), /at most one warden/);
    const noPlate = structuredClone(scene);
    noPlate.objects.find((o) => o.type === 'lightPillar').plate = 'missing';
    assert.throws(() => validateLevel(levelDefinitions['dusk-ring'], noPlate), /must reference a plate/);
});

test('the veil turns every blow aside until the warden stands in a lit pool', (t) => {
    const { warden, run } = arena(t);
    run(0.1);
    assert.equal(warden.strike(), 'bounce');
    assert.equal(warden.hp, WARDEN.phases * WARDEN.hitsPerPhase);
    run(WARDEN.hitGrace + 0.05);
    assert.equal(warden.strike(), 'bounce');
});

test('a slam warns for its whole wind-up, then lands only inside its ring; the shield blocks it', (t) => {
    const { warden, player, hits, run, block } = arena(t);
    player.setPosition(0, 0, 1.6);
    run(WARDEN.wakeDelay + 0.05);
    assert.equal(warden.mode, 'slamWindup');
    run(WARDEN.slam.windup - 0.1);
    assert.equal(hits.length, 0, 'no damage during the warning');
    const events = run(0.15);
    assert.ok(events.includes('slam'));
    assert.equal(hits.length, 1);
    assert.ok(events.includes('struckPlayer'));
    // Next slam: step out of the ring during the warning and nothing lands.
    for (let i = 0; i < 400 && warden.mode !== 'slamWindup'; i++) run(DT);
    assert.equal(warden.mode, 'slamWindup');
    player.setPosition(0, 0, 4);
    run(WARDEN.slam.windup + 0.05);
    assert.equal(hits.length, 1);
    // A guarded slam is reported as blocked.
    player.setPosition(0, 0, 1.6);
    block(true);
    run(WARDEN.slam.recover + WARDEN.slam.cooldown + WARDEN.slam.windup + 0.2);
    assert.equal(hits.at(-1).blocked, true);
});

test('lured into light it is exposed, takes three blows a phase, spends the pillar and drops a heart', (t) => {
    const { warden, pillar, player, run } = arena(t);
    player.setPosition(6, 0, 0);
    run(0.5, true);
    assert.equal(pillar.state, 'lit');
    // It chases into the pool by itself.
    const seen = [];
    for (let i = 0; i < 600 && warden.mode !== 'exposed'; i++) seen.push(...run(DT, true));
    assert.equal(warden.mode, 'exposed');
    assert.ok(seen.includes('exposed'));
    for (let i = 0; i < WARDEN.hitsPerPhase; i++) {
        assert.equal(warden.strike(), 'hit');
        seen.push(...run(WARDEN.hitGrace + 0.02, true));
    }
    assert.ok(seen.includes('phaseCleared'));
    assert.equal(warden.phase, 1);
    assert.equal(pillar.state, 'spent');
    assert.equal(warden.hp, (WARDEN.phases - 1) * WARDEN.hitsPerPhase);
    assert.notEqual(warden.mode, 'exposed', 'the veil returns');
});

test('if the exposure runs out the pillar rests and relights, so the fight can never stall', (t) => {
    const { warden, pillar, player, run } = arena(t);
    player.setPosition(6, 0, 0);
    for (let i = 0; i < 900 && warden.mode !== 'exposed'; i++) run(DT, true);
    assert.equal(warden.mode, 'exposed');
    warden.strike();
    run(WARDEN.exposed + 0.1, true);
    assert.notEqual(warden.mode, 'exposed');
    assert.equal(warden.phaseHits, 0);
    assert.equal(pillar.state, 'cooling');
    player.setPosition(-10, 0, 0);
    run(PILLAR.cooldown + 0.1, true);
    assert.equal(pillar.state, 'lit');
});

test('charges unlock after the first phase, warn along a locked line, and a block dazes it', (t) => {
    const { warden, player, hits, run, block } = arena(t);
    warden.phase = 1;
    player.setPosition(0, 0, 9);
    for (let i = 0; i < 400 && warden.mode !== 'chargeWindup'; i++) run(DT);
    assert.equal(warden.mode, 'chargeWindup');
    assert.equal(hits.length, 0);
    // Stepping aside during the warning makes the charge miss.
    player.setPosition(4, 0, warden.z + 6);
    run(WARDEN.charge.windup + WARDEN.charge.duration + 0.1);
    assert.equal(hits.length, 0);
    // A blocked charge leaves it dazed.
    warden.reset();
    warden.phase = 1;
    player.setPosition(0, 0, 9);
    block(true);
    for (let i = 0; i < 600 && warden.mode !== 'dazed'; i++) run(DT);
    assert.equal(hits.at(-1)?.blocked, true);
    assert.equal(warden.mode, 'dazed');
});

test('the last blow defeats it; reset restores health, phase, pose and visibility', (t) => {
    const { warden, pillar, player, run } = arena(t);
    player.setPosition(6, 0, 0);
    for (let phase = 0; phase < WARDEN.phases; phase++) {
        pillar.reset();
        for (let i = 0; i < 900 && warden.mode !== 'exposed'; i++) run(DT, true);
        for (let i = 0; i < WARDEN.hitsPerPhase; i++) {
            warden.strike();
            run(WARDEN.hitGrace + 0.02, true);
        }
    }
    assert.equal(warden.defeated, true);
    run(WARDEN.deathTime + 0.1);
    assert.equal(warden.mode, 'defeated');
    warden.reset();
    assert.equal(warden.hp, WARDEN.phases * WARDEN.hitsPerPhase);
    assert.equal(warden.phase, 0);
    assert.equal(warden.mode, 'chase');
    assert.equal(LIGHT_PILLAR.poolRadius > WARDEN.radius, true);
});

test('every arena box and plate stands in the open, clear of rocks, trees, pillars and the rim', () => {
    const scene = sceneDefinitions['dusk-ring'];
    const all = [...scene.scenery, ...scene.objects];
    // Rough footprints: rock `scale` is its width; trees and pillars are narrow at the base.
    const solids = all.flatMap((o) =>
        o.type === 'rock'
            ? [{ ...o, r: o.scale / 2 }]
            : o.type === 'tree'
              ? [{ ...o, r: 0.6 }]
              : o.type === 'lightPillar'
                ? [{ ...o, r: LIGHT_PILLAR.radius }]
                : []
    );
    const b = scene.walkBounds;
    for (const item of all.filter((o) => o.type === 'block' || o.type === 'plate')) {
        // Room for a box plus the hero on any side.
        for (const solid of solids)
            assert.ok(
                Math.hypot(item.x - solid.x, item.z - solid.z) >= solid.r + 1.6,
                `${item.id} is too close to the ${solid.type} at (${solid.x}, ${solid.z})`
            );
        const rim = Math.min(item.x - b.minX, b.maxX - item.x, item.z - b.minZ, b.maxZ - item.z);
        assert.ok(rim >= 1.4, `${item.id} is too close to the rim`);
    }
});

test('a warden pressing the hero against a wall gives way', (t) => {
    const { warden } = arena(t);
    const before = { x: warden.x, z: warden.z };
    warden.giveWay(0, -1, 0.3);
    assert.ok(Math.abs(warden.z - (before.z - 0.3)) < 1e-6);
    assert.equal(warden.x, before.x);
});

test('light bursts the veil outward and away, stars circle while exposed, and the veil regrows', (t) => {
    const { warden, handles, player, run } = arena(t);
    assert.equal(handles.veil.enabled, true);
    assert.equal(handles.stars.enabled, false);
    player.setPosition(6, 0, 0);
    for (let i = 0; i < 900 && warden.mode !== 'exposed'; i++) run(DT, true);
    run(WARDEN.veilBurst / 2, true);
    assert.equal(handles.veil.enabled, true, 'the burst is still visible');
    assert.ok(handles.veil.getLocalScale().x > 1.05, 'it swells outward');
    assert.equal(handles.stars.enabled, true);
    run(WARDEN.veilBurst, true);
    assert.equal(handles.veil.enabled, false);
    run(WARDEN.exposed, true);
    assert.notEqual(warden.mode, 'exposed');
    assert.equal(handles.stars.enabled, false);
    assert.equal(handles.veil.enabled, true);
    run(WARDEN.veilRegrow + 0.05);
    assert.ok(Math.abs(handles.veil.getLocalScale().x - 1) < 1e-3, 'fully regrown');
    warden.reset();
    assert.equal(handles.veil.getLocalScale().x, 1);
});

test('every charge ends with exactly one landing, missed or blocked', (t) => {
    const { warden, player, run, block } = arena(t);
    warden.phase = 1;
    player.setPosition(0, 0, 9);
    const events = [];
    for (let i = 0; i < 400 && warden.mode !== 'chargeWindup'; i++) events.push(...run(DT));
    player.setPosition(4, 0, warden.z + 6);
    events.push(...run(WARDEN.charge.windup + WARDEN.charge.duration + 0.1));
    assert.equal(events.filter((e) => e === 'chargeLanded').length, 1, 'a missed charge lands once');
    warden.reset();
    warden.phase = 1;
    player.setPosition(0, 0, 9);
    block(true);
    const blocked = [];
    for (let i = 0; i < 600 && warden.mode !== 'dazed'; i++) blocked.push(...run(DT));
    assert.ok(blocked.includes('blocked'));
    assert.equal(blocked.filter((e) => e === 'chargeLanded').length, 1, 'a blocked charge lands once');
});
