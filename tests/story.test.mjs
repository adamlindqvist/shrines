import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

import { AppBase, AppOptions, Entity, NullGraphicsDevice, RenderComponentSystem } from 'playcanvas';

registerHooks({
    resolve(specifier, context, next) {
        const parent = context.parentURL ?? '';
        // The opening flow is tested against stand-in scenes; construction needs a browser.
        if (parent.endsWith('/src/scenes/opening.ts') && (specifier === './journey' || specifier === './story')) {
            const name = specifier === './journey' ? 'createJourneyScene' : 'createStoryScene';
            return {
                url: `data:text/javascript,export const ${name} = (...args) => globalThis.openingStub('${name}', ...args);`,
                shortCircuit: true
            };
        }
        if (specifier === '../levels') return next('../levels/index.ts', context);
        if (specifier === '../levels/story') return next('../levels/story/index.ts', context);
        return next(specifier.startsWith('.') && !/\.[a-z]+$/.test(specifier) ? `${specifier}.ts` : specifier, context);
    }
});
const { storyDefinitions } = await import('../src/levels/story/index.ts');
const { validateStory } = await import('../src/levels/validate.ts');
const { CutscenePlayer, CUTSCENE } = await import('../src/gameplay/cutscene.ts');
const { StoryStore, STORY_KEY } = await import('../src/app/story-progress.ts');
const { ProgressStore } = await import('../src/app/progress.ts');
const { adventureJourney } = await import('../src/levels/index.ts');
const { createOpeningScene, createStoryPreviewScene } = await import('../src/scenes/opening.ts');
const { createAdventurer } = await import('../src/objects/adventurer.ts');
const { createPrincess } = await import('../src/objects/princess.ts');
const { createWarlord } = await import('../src/objects/warlord.ts');
const { createWarden } = await import('../src/objects/warden.ts');
const { createCrystal, createDarkPortal, createShockwave } = await import('../src/objects/story-effects.ts');
const { createPalette } = await import('../src/rendering/palette.ts');
const { SceneResources } = await import('../src/rendering/resources.ts');

const intro = storyDefinitions.intro;
const clone = (value) => structuredClone(value);

test('the intro validates and authoring mistakes are reported before building', () => {
    assert.doesNotThrow(() => validateStory(intro));
    const broken = (edit, message) => {
        const story = clone(intro);
        edit(story);
        assert.throws(() => validateStory(story), message);
    };
    broken((s) => s.steps.unshift({ type: 'walk', actor: 'hero', to: [{ x: 40, z: 0 }], speed: 2 }), /walkBounds/);
    broken((s) => s.steps.unshift({ type: 'say', speaker: 'warlord', text: 'Hej' }), /not on stage/);
    broken((s) => s.steps.push({ type: 'camera', x: 0, z: 0, zoom: 0.4, seconds: 1 }), /zoom/);
    broken((s) => s.steps.push({ type: 'wait', seconds: -1 }), /negative/);
    broken((s) => s.scene.objects.push({ type: 'slime', id: 'x', x: 0, z: 0 }), /not story scenery/);
    broken((s) => s.steps.unshift({ type: 'appear', actor: 'princess', yaw: 0, seconds: 1 }), /already on stage/);
});

function fixture(t, story = intro) {
    const canvas = { id: 'story-test', width: 64, height: 64 };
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
    const place = (name, at) => {
        const e = new Entity(name);
        root.addChild(e);
        e.setPosition(at.x, 0, at.z);
        if (at.rotation) e.setEulerAngles(0, at.rotation, 0);
        return e;
    };
    const { princess: p, warlord: w, warden: g } = story.actors;
    const princess = p && createPrincess(props, place('princess', p));
    const cast = {
        hero: createAdventurer(props, place('hero', story.scene.spawn), 1),
        princess,
        warlord: w && createWarlord(props, place('warlord', w)),
        warden: g && createWarden(props, place('warden', g)),
        portal: createDarkPortal(props, place('portal', story.portal)),
        crystal: createCrystal(props, princess?.entity ?? root),
        shockwave: createShockwave(props, root),
        shrine: {
            progress: 0,
            opened: false,
            open() {
                this.opened = true;
            },
            update(dt) {
                if (this.opened) this.progress = Math.min(1, this.progress + dt);
            }
        }
    };
    const shots = [];
    const moods = [];
    const fades = [];
    const tones = [];
    const endings = [];
    const lines = [];
    let hidden = 0;
    const camera = { frameShot: (x, z, zoom) => shots.push({ x, z, zoom }), setMood: (m) => moods.push(m) };
    const screen = {
        say: (line) => lines.push({ ...line }),
        hideDialogue: () => hidden++,
        fade: (opacity, tone) => fades.push(opacity) && tones.push(tone),
        ending: (card) => endings.push(card)
    };
    let finished = 0;
    const player = new CutscenePlayer(story, cast, camera, screen, () => finished++);
    t.after(() => {
        root.destroy();
        resources.destroy();
        app.destroy();
    });
    const run = (seconds) => {
        for (let s = 0; s < seconds; s += 1 / 60) player.update(1 / 60);
    };
    return {
        player,
        cast,
        shots,
        moods,
        fades,
        tones,
        endings,
        lines,
        run,
        finished: () => finished,
        hidden: () => hidden
    };
}

test('the film opens on black, fades in, and waits on narration until the player continues', (t) => {
    const { player, fades, lines, run, cast } = fixture(t);
    assert.equal(fades[0], 1, 'stories open on black');
    assert.equal(cast.warlord.entity.enabled, false, 'hidden actors wait offstage');
    run(1.6);
    assert.equal(fades.at(-1), 0);
    const narration = lines.at(-1);
    assert.equal(narration.speaker, null);
    assert.equal(narration.tone, 'narrator');
    const step = player.step;
    run(10);
    assert.equal(player.step, step, 'dialogue never advances on its own');
    assert.ok(lines.at(-1).complete);
    player.advance();
    run(0.1);
    assert.ok(player.step > step);
});

test('a first press completes the typewriter; the second continues', (t) => {
    const { player, lines, run } = fixture(t);
    run(1.5);
    player.update(1 / 60);
    const text = lines.at(-1).text;
    assert.ok(lines.at(-1).shown < text.length);
    const step = player.step;
    player.advance();
    player.update(1 / 60);
    assert.equal(lines.at(-1).shown, text.length);
    assert.equal(player.step, step);
    player.advance();
    player.update(1 / 60);
    assert.ok(player.step > step);
});

test('walks reach their targets with a moving gait, and parallel steps finish together', (t) => {
    const { player, run } = fixture(t);
    run(1.5);
    player.advance(); // reveal narration
    player.advance(); // continue
    // The parallel walk lasts until both actors arrive (about seven and a half units at 2.6/s).
    run(4);
    const princess = player.actor('princess');
    const hero = player.actor('hero');
    assert.ok(Math.hypot(princess.x - 0.6, princess.z + 1.6) < 1e-3, JSON.stringify(princess));
    assert.ok(Math.hypot(hero.x + 1, hero.z + 0.9) < 1e-3, JSON.stringify(hero));
});

test('the whole intro plays through: Morvak leaves, the hero enters the shrine, and it ends in light', (t) => {
    const { player, run, finished, cast, moods, fades, tones } = fixture(t);
    for (let i = 0; i < 4000 && !player.done; i++) {
        player.advance();
        player.advance();
        run(0.05);
    }
    assert.equal(player.done, true);
    assert.equal(finished(), 1);
    assert.equal(player.actor('princess').visible, false);
    assert.equal(player.actor('warlord').visible, false);
    assert.ok(Math.max(...moods) > 0.99, 'dusk falls during the film');
    assert.ok(moods.at(-1) < 0.01, 'daylight returns');
    assert.equal(cast.portal.entity.enabled, false, 'the portal closes');
    assert.equal(cast.shrine.progress, 1, 'the shrine portal woke');
    assert.equal(player.actor('hero').visible, false, 'the hero stepped through the shrine');
    assert.equal(fades.at(-1), 1);
    assert.equal(tones.at(-1), 'light', 'the film ends in the light the area fades in from');
    player.skip();
    assert.equal(finished(), 1);
});

test('skip ends at once, hides dialogue and ignores further updates', (t) => {
    const { player, run, finished, hidden } = fixture(t);
    run(2);
    const before = hidden();
    player.skip();
    assert.equal(player.done, true);
    assert.equal(finished(), 1);
    assert.ok(hidden() > before);
    const time = player.time;
    run(1);
    assert.equal(player.time, time);
});

test('pausing stops the story clock', (t) => {
    const { player, run } = fixture(t);
    run(0.5);
    player.paused = true;
    const time = player.time;
    run(1);
    assert.equal(player.time, time);
    player.paused = false;
    run(0.1);
    assert.ok(player.time > time);
    assert.ok(CUTSCENE.maxDt <= 0.035);
});

test('story progress persists, ignores corrupt saves and survives denied storage', () => {
    let saved = null;
    const storage = { getItem: () => saved, setItem: (_, value) => (saved = value) };
    const store = new StoryStore(() => storage);
    assert.equal(store.hasSeen('intro'), false);
    store.markSeen('intro');
    assert.deepEqual(JSON.parse(saved), { version: 1, seen: ['intro'] });
    assert.equal(new StoryStore(() => storage).hasSeen('intro'), true);
    saved = '{not json';
    assert.equal(new StoryStore(() => storage).hasSeen('intro'), false);
    const denied = {
        getItem: () => {
            throw new Error('denied');
        },
        setItem: () => {
            throw new Error('denied');
        }
    };
    const fallback = new StoryStore(() => denied);
    fallback.markSeen('intro');
    assert.equal(fallback.hasSeen('intro'), true);
    assert.equal(STORY_KEY, 'shrines.story.v1');
});

function opening(t, { completed = [], seen = false, forceStory = false } = {}) {
    let progressSave = null;
    const progress = new ProgressStore(adventureJourney.levels, () => ({
        getItem: () => progressSave,
        setItem: (_, value) => (progressSave = value)
    }));
    completed.forEach((id) => progress.complete(id));
    let storySave = null;
    const stories = new StoryStore(() => ({ getItem: () => storySave, setItem: (_, v) => (storySave = v) }));
    if (seen) stories.markSeen('intro');
    const scenes = [];
    globalThis.openingStub = (name, ...args) => {
        const scene = { name, args, events: [] };
        scenes.push(scene);
        return {
            update: () => scene.onUpdate?.(),
            resize: () => scene.events.push('resize'),
            destroy: () => scene.events.push('destroy')
        };
    };
    const instance = createOpeningScene({}, progress, stories, { forceStory });
    t.after(() => {
        instance.destroy();
        delete globalThis.openingStub;
    });
    return { instance, scenes, stories, progress };
}

test('a fresh save watches the intro once, then goes straight into play', (t) => {
    const { instance, scenes, stories } = opening(t);
    assert.equal(scenes[0].name, 'createStoryScene');
    const onDone = scenes[0].args[2];
    scenes[0].onUpdate = () => {
        onDone();
        onDone();
        assert.equal(scenes.length, 1, 'no scene swap inside the active update');
    };
    instance.update(1 / 60);
    assert.equal(stories.hasSeen('intro'), true);
    assert.deepEqual(scenes[0].events, ['destroy']);
    assert.equal(scenes[1].name, 'createJourneyScene');
    assert.equal(scenes[1].args[1], 'meadow');
    assert.equal(scenes[1].args[2].title, undefined, 'no title splash after the first film');
    assert.equal(scenes[1].args[5].arrival, 'light', 'the area fades in from the shrine light');
    assert.deepEqual(scenes[1].args[2].levels, adventureJourney.levels);
    assert.deepEqual(scenes[1].events, ['resize']);
});

test('replaying from the title splash returns to the title splash', (t) => {
    const { instance, scenes } = opening(t, { seen: true });
    assert.equal(scenes[0].name, 'createJourneyScene');
    assert.equal(scenes[0].args[2].title, adventureJourney.title);
    // The title's replay button swaps to the story after the journey's update.
    const replay = scenes[0].args[5].onReplayStory;
    scenes[0].onUpdate = () => replay();
    instance.update(1 / 60);
    assert.equal(scenes[1].name, 'createStoryScene');
    const onDone = scenes[1].args[2];
    scenes[1].onUpdate = () => onDone();
    instance.update(1 / 60);
    assert.equal(scenes[2].name, 'createJourneyScene');
    assert.equal(scenes[2].args[2].title, adventureJourney.title);
    assert.equal(scenes[2].args[5].arrival, undefined);
});

test('returning players and seen stories go straight to the journey; dev can force the film', (t) => {
    assert.equal(opening(t, { seen: true }).scenes[0].name, 'createJourneyScene');
    const returning = opening(t, { completed: ['meadow'] });
    assert.equal(returning.scenes[0].name, 'createJourneyScene');
    assert.equal(returning.scenes[0].args[1], 'sun-moon');
    assert.equal(opening(t, { seen: true, forceStory: true }).scenes[0].name, 'createStoryScene');
});

test('every registered film validates', () => {
    for (const story of Object.values(storyDefinitions)) validateStory(story);
    assert.deepEqual(
        Object.values(storyDefinitions)
            .filter((s) => s.trigger.type === 'afterLevel')
            .map((s) => [s.id, s.trigger.level]),
        [
            ['morvak-warning', 'returning-glade'],
            ['light-returns', 'dusk-ring']
        ]
    );
    const offstage = clone(storyDefinitions['light-returns']);
    offstage.steps.unshift({ type: 'say', speaker: 'princess', text: 'Hej' });
    assert.throws(() => validateStory(offstage), /not on stage/);
    const unnamed = clone(storyDefinitions['light-returns']);
    unnamed.steps.unshift({ type: 'voice', speaker: 'warlord', text: 'Hej' });
    assert.throws(() => validateStory(unnamed), /required for a speaker/);
});

test('Morvak summons the warden, leaves, and the film ends on black where the warden stands', (t) => {
    const { player, run, finished, tones, fades } = fixture(t, storyDefinitions['morvak-warning']);
    assert.equal(player.actor('warden').visible, false);
    for (let i = 0; i < 4000 && !player.done; i++) {
        player.advance();
        player.advance();
        run(0.05);
    }
    assert.equal(finished(), 1);
    const warden = player.actor('warden');
    assert.equal(warden.visible, true);
    assert.ok(Math.hypot(warden.x, warden.z + 2.4) < 1e-3, 'it stands where the arena fight begins');
    assert.equal(player.actor('warlord').visible, false);
    assert.equal(fades.at(-1), 1);
    assert.equal(tones.at(-1), 'black');
});

test('the closing film waits on its ending card, and only its button ends the film', (t) => {
    const { player, run, finished, endings, lines } = fixture(t, storyDefinitions['light-returns']);
    for (let i = 0; i < 4000 && !endings.length; i++) {
        player.advance();
        player.advance();
        run(0.05);
    }
    assert.ok(lines.some((line) => line.speaker === 'Prinsessan Liora' && line.tone === 'princess'));
    assert.equal(endings.length, 1);
    assert.equal(endings[0].button, 'Spela igen');
    run(5);
    assert.equal(finished(), 0, 'the card waits');
    player.advance();
    assert.equal(finished(), 1);
});

test('the development shortcut plays any film, then continues where the journey would', (t) => {
    const { scenes, progress } = opening(t);
    const preview = createStoryPreviewScene({}, progress, storyDefinitions['morvak-warning']);
    t.after(() => preview.destroy());
    const film = scenes.at(-1);
    assert.equal(film.name, 'createStoryScene');
    assert.equal(film.args[1].id, 'morvak-warning');
    film.onUpdate = () => film.args[2]();
    preview.update(1 / 60);
    const next = scenes.at(-1);
    assert.equal(next.name, 'createJourneyScene');
    assert.equal(next.args[1], 'dusk-ring');
    assert.equal(next.args[2].title, undefined);
    assert.equal(next.args[5].arrival, 'black');
    // The arena still closes with its film, even if that film was seen in normal play.
    const films = next.args[5].stories;
    assert.ok(films.list.some((s) => s.id === 'light-returns'));
    assert.equal(films.hasSeen('light-returns'), false);
});
