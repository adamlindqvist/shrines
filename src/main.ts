import './style.css';
import { createApp } from './app/create-app';
import { ProgressStore } from './app/progress';
import { registerGameUpdates } from './app/pwa-updates';
import { SceneHost } from './app/scene-host';
import { StoryStore } from './app/story-progress';
import { adventureJourney } from './levels';
import { storyDefinitions } from './levels/story';
import { scenes } from './scenes';
import type { SceneName } from './scenes';
import { createOpeningScene, createStoryPreviewScene } from './scenes/opening';

/** Default adventure startup resumes saved progress; other IDs override it for inspection. */
const SCENE: SceneName = 'meadow';

if (import.meta.env.PROD) registerGameUpdates();

const canvas = document.getElementById('application-canvas') as HTMLCanvasElement;
const context = await createApp(canvas);
const host = new SceneHost(context);
const sceneNames = Object.keys(scenes) as SceneName[];
const requestedLevel = import.meta.env.DEV ? new URLSearchParams(location.search).get('level') : null;
const requestedScene = requestedLevel ? sceneNames[Number(requestedLevel) - 1] : undefined;
const progress = new ProgressStore(adventureJourney.levels);
const stories = new StoryStore();
const opening = (forceStory = false) =>
    host.load((appContext) =>
        createOpeningScene(appContext, progress, stories, { allowLockedLevels: import.meta.env.DEV, forceStory })
    );
/** Development: plays any film by id (`intro` replays the opening), then continues the journey. */
const playStory = (id = 'intro') => {
    const story = storyDefinitions[id];
    if (!story) throw new Error(`Unknown story: ${id}. Try: ${Object.keys(storyDefinitions).join(', ')}`);
    if (story.trigger.type === 'newGame') opening(true);
    else host.load((appContext) => createStoryPreviewScene(appContext, progress, story));
};
const requestedStory = import.meta.env.DEV ? new URLSearchParams(location.search).get('story') : null;
if (requestedScene) {
    // Development inspections are isolated from the player's save and unlocks.
    host.load(scenes[requestedScene]);
} else if (requestedStory !== null) {
    // Development: `?story` replays the opening film; `?story=morvak-warning` plays another film.
    playStory(requestedStory || undefined);
} else if (SCENE === adventureJourney.restart) {
    opening();
} else {
    host.load(scenes[SCENE]);
}
context.app.start();

if (import.meta.env.DEV) {
    // Console hook for checking teardown: `shrines.load('sun-moon')`, `shrines.load('meadow')`.
    Object.assign(window, {
        shrines: {
            load: (name: SceneName) => {
                if (!Object.hasOwn(scenes, name)) throw new Error(`Unknown scene: ${name}`);
                host.load(scenes[name]);
            },
            /** Plays a film by id (default: the opening), then continues into the journey. */
            story: playStory,
            unload: () => host.unload()
        }
    });
}
