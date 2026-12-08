import type { AppContext, SceneInstance } from '../app/context';
import type { ProgressStore } from '../app/progress';
import type { StoryStore } from '../app/story-progress';
import { adventureJourney } from '../levels';
import { storyDefinitions } from '../levels/story';
import type { JourneyDefinition, StoryDefinition } from '../levels/types';

import { createJourneyScene } from './journey';
import { createStoryScene } from './story';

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
                      arrival: next === 'play'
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
