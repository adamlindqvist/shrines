import type { AppContext, SceneInstance } from '../app/context';
import { Collision } from '../gameplay/collision';
import { CutscenePlayer } from '../gameplay/cutscene';
import type { StoryCast } from '../gameplay/cutscene';
import { Input } from '../gameplay/input';
import { PortalController } from '../gameplay/level-objects';
import type { StoryDefinition } from '../levels/types';
import { validateStory } from '../levels/validate';
import type { PrincessHandles } from '../objects/princess';
import type { PortalHandles } from '../objects/puzzle';
import { createCrystal, createShockwave } from '../objects/story-effects';
import type { DarkPortalHandles } from '../objects/story-effects';
import type { WardenHandles } from '../objects/warden';
import type { WarlordHandles } from '../objects/warlord';
import type { NatureModels } from '../rendering/nature-pack';
import { StoryOverlay } from '../ui/dialogue';

import { buildArea } from './adventure-area';
import { createNatureScene } from './nature-scene';

/** Portal yaw in degrees: turned toward the overlook while staying readable from the camera. */
const PORTAL_YAW = -50;

declare global {
    // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
    interface Window {
        story?: { step: number; time: number; done: boolean; paused: boolean };
    }
}

/**
 * Plays a story film in its own small scene. `onDone` runs once, when the film ends or is
 * skipped; the caller swaps scenes after the current update returns.
 */
export function createStoryScene(
    context: AppContext,
    story: StoryDefinition,
    onDone: () => void,
    nature?: NatureModels
): SceneInstance {
    validateStory(story);
    if (!nature) return createNatureScene(context, (models) => createStoryScene(context, story, onDone, models));
    let princess: PrincessHandles | undefined;
    let warlord: WarlordHandles | undefined;
    let warden: WardenHandles | undefined;
    let portal: DarkPortalHandles;
    let shrineHandles: PortalHandles | undefined;
    const world = buildArea(context, story.scene, nature, (builder) => {
        portal = builder.addDarkPortal({ ...story.portal, rotation: PORTAL_YAW });
        if (story.shrine) shrineHandles = builder.addPortal(story.shrine);
        const { princess: p, warlord: w } = story.actors;
        if (p) princess = builder.addPrincess(p);
        if (w) warlord = builder.addWarlord(w);
        if (story.actors.warden) warden = builder.addWarden(story.actors.warden);
    });
    const props = world.builder.props;
    // The shrine portal reuses the gameplay opening, on flat story ground with no reach checks.
    const shrine =
        story.shrine &&
        new PortalController({ type: 'portal', id: 'story-shrine', ...story.shrine, locked: true }, shrineHandles!);
    const ground = new Collision([], story.scene.walkBounds);
    const hero = world.cast.player.entity;
    const cast: StoryCast = {
        hero: world.cast.player,
        princess,
        warlord,
        warden,
        portal: portal!,
        crystal: createCrystal(props, princess?.entity ?? world.root),
        shockwave: createShockwave(props, world.root),
        shrine: shrine && {
            get progress() {
                return shrine.progress;
            },
            open: () => shrine.open(),
            update: (dt) => {
                const p = hero.getPosition();
                shrine.update(dt, { x: p.x, z: p.z }, ground);
            }
        }
    };
    const overlay = new StoryOverlay(
        () => player.advance(),
        () => player.skip()
    );
    // The overlay's callbacks only run on later input, after the player exists.
    const player: CutscenePlayer = new CutscenePlayer(story, cast, world.rig, overlay, onDone);
    // Any key or tap resumes after focus loss without also advancing the dialogue.
    const resume = () => {
        if (!player.paused) return false;
        player.paused = false;
        return true;
    };
    const tap = () => {
        if (!resume()) player.advance();
    };
    const input = new Input(context.canvas, {
        keydown: (code) => {
            if (resume()) return;
            if (code === 'Escape') player.skip();
            else if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') player.advance();
        },
        blur: () => (player.paused = true),
        pointerdown: tap
    });
    // Input leaves touches to the joystick; a story has none, so a tap anywhere continues.
    const onTouch = (event: PointerEvent) => {
        if (event.pointerType === 'touch') tap();
    };
    context.canvas.addEventListener('pointerdown', onTouch);
    Object.defineProperty(window, 'story', {
        configurable: true,
        get: () => ({ step: player.step, time: player.time, done: player.done, paused: player.paused })
    });
    return {
        update(dt) {
            player.update(dt);
            world.layout.animate(player.time);
        },
        resize: () => world.rig.resize(),
        destroy() {
            delete window.story;
            context.canvas.removeEventListener('pointerdown', onTouch);
            input.destroy();
            overlay.destroy();
            world.destroy();
        }
    };
}
