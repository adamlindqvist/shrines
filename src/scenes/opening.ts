import type { AppContext, SceneInstance } from '../app/context';
import type { ProgressStore } from '../app/progress';
import type { StoryStore } from '../app/story-progress';
import { storyEndTone } from '../gameplay/cutscene';
import { adventureJourney } from '../levels';
import { storyDefinitions } from '../levels/story';
import type { JourneyDefinition, StoryDefinition } from '../levels/types';

import { createJourneyScene } from './journey';
import type { JourneyStories } from './journey';
import { createStoryScene } from './story';

/**
 * The films the journey plays between areas. Without a store (development previews) every film
 * plays and nothing is recorded as seen.
 */
function betweenAreaFilms(context: AppContext, store?: Pick<StoryStore, 'hasSeen' | 'markSeen'>): JourneyStories {
    return {
        list: Object.values(storyDefinitions).filter((s) => s.trigger.type === 'afterLevel'),
        hasSeen: (id) => store?.hasSeen(id) ?? false,
        markSeen: (id) => store?.markSeen(id),
        play: (film, onDone) => createStoryScene(context, film, onDone)
    };
}

export type OpeningOptions = {
    /** Development: unlock every area in the level menu. */
    allowLockedLevels?: boolean;
    /** Development: play the story even if it has been seen. */
    forceStory?: boolean;
    story?: StoryDefinition;
    journey?: JourneyDefinition;
};

/**
 * Startup flow: a fresh save watches the opening story once and then goes straight into play.
 * Other starts meet the journey's title splash, which can replay the story and return to it.
 * Scene swaps happen after the active update returns.
 */
export function createOpeningScene(
    context: AppContext,
    progress: ProgressStore,
    stories: StoryStore,
    {
        allowLockedLevels = false,
        forceStory = false,
        story = storyDefinitions.intro,
        journey = adventureJourney
    }: OpeningOptions = {}
): SceneInstance {
    type Next = 'story' | 'journey' | 'play';
    let pending: Next | null = null;
    const fresh = progress.checkpoint === journey.levels[0] && !progress.isCompleted(journey.levels[0]);
    /** Where the story returns: straight to play the first time, otherwise back to the title. */
    const create = (next: Next, after: Next = 'journey') =>
        next === 'story'
            ? createStoryScene(context, story, () => {
                  stories.markSeen(story.id);
                  pending ??= after;
              })
            : createJourneyScene(
                  context,
                  progress.checkpoint,
                  next === 'play' ? { ...journey, title: undefined } : journey,
                  progress,
                  allowLockedLevels,
                  {
                      onReplayStory: () => {
                          pending ??= 'story';
                      },
                      // The first film ends in the shrine's light, which the area fades in from.
                      arrival: next === 'play' ? 'light' : undefined,
                      stories: betweenAreaFilms(context, stories)
                  }
              );
    let active = forceStory || (fresh && !stories.hasSeen(story.id)) ? create('story', 'play') : create('journey');
    return {
        update(dt) {
            active.update(dt);
            if (!pending) return;
            const next = pending;
            pending = null;
            active.destroy();
            active = create(next);
            active.resize();
        },
        resize: () => active.resize(),
        destroy() {
            pending = null;
            active.destroy();
        }
    };
}

/**
 * Development shortcut: plays any film without recording it as seen, then continues where the
 * journey would: the area after its trigger level (fading in from the film's last colour), or
 * Meadow after the final film.
 */
export function createStoryPreviewScene(
    context: AppContext,
    progress: ProgressStore,
    story: StoryDefinition,
    journey: JourneyDefinition = adventureJourney
): SceneInstance {
    const trigger = story.trigger;
    const after = trigger.type === 'afterLevel' ? journey.levels[journey.levels.indexOf(trigger.level) + 1] : undefined;
    let pending = false;
    let active = createStoryScene(context, story, () => {
        pending = true;
    });
    return {
        update(dt) {
            active.update(dt);
            if (!pending) return;
            pending = false;
            active.destroy();
            active = createJourneyScene(
                context,
                after ?? journey.levels[0],
                { ...journey, title: undefined },
                progress,
                true,
                // Later films keep playing too, so a preview can run on to the end of the chapter.
                { arrival: storyEndTone(story), stories: betweenAreaFilms(context) }
            );
            active.resize();
        },
        resize: () => active.resize(),
        destroy() {
            pending = false;
            active.destroy();
        }
    };
}
