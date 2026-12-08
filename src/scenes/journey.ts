import type { AppContext, SceneInstance } from '../app/context';
import type { ProgressStore } from '../app/progress';
import { storyEndTone } from '../gameplay/cutscene';
import type { FadeTone } from '../gameplay/cutscene';
import { adventureJourney, levelDefinitions, sceneDefinitions } from '../levels';
import type { JourneyDefinition, StoryDefinition, TitleCard } from '../levels/types';
import { validateLevel } from '../levels/validate';

import { createAdventureArea } from './adventure-area';

/** How the journey's first area opens, when started from the opening flow. */
export type JourneyOpening = {
    /** Offered on the title splash to replay the opening story. */
    onReplayStory?: () => void;
    /** Fade in from this colour (without a title), continuing a story's ending. */
    arrival?: FadeTone;
    /** Films that play between areas; without them areas follow each other directly. */
    stories?: JourneyStories;
};

/** Story films the journey plays after an area, and where it records that they were seen. */
export type JourneyStories = {
    list: readonly StoryDefinition[];
    hasSeen(id: string): boolean;
    markSeen(id: string): void;
    /** Builds the film's scene; `onDone` runs once when it ends or is skipped. */
    play(story: StoryDefinition, onDone: () => void): SceneInstance;
};

/** Scene changes happen after update returns, never inside a running game's callback. */
export function createJourneyScene(
    context: AppContext,
    startAt = 'meadow',
    journey: JourneyDefinition = adventureJourney,
    progress?: ProgressStore,
    allowLockedLevels = false,
    opening: JourneyOpening = {}
): SceneInstance {
    if (new Set(journey.levels).size !== journey.levels.length) throw new Error('Journey level IDs must be unique');
    if (!journey.levels.includes(startAt) || !journey.levels.includes(journey.restart))
        throw new Error('Journey start/restart must be registered in its levels');
    for (const id of journey.levels) {
        const level = levelDefinitions[id];
        const scene = level && sceneDefinitions[level.scene];
        if (!level || !scene) throw new Error(`Unknown level or scene: ${id}`);
        validateLevel(level, scene);
    }
    type Area = { id: string; health: number; arrival?: FadeTone };
    let pending: Area | { story: StoryDefinition; then: Area } | null = null;
    const stories = opening.stories;
    /** An unseen film that follows area `id`, if any. */
    const storyAfter = (id: string) =>
        stories?.list.find(
            (story) => story.trigger.type === 'afterLevel' && story.trigger.level === id && !stories.hasSeen(story.id)
        );
    const maxHealth = levelDefinitions[journey.restart].hud.maxHealth;
    const create = (id: string, health: number, title?: TitleCard, first: JourneyOpening = {}) => {
        const index = journey.levels.indexOf(id);
        const level = levelDefinitions[id];
        return createAdventureArea(context, sceneDefinitions[level.scene], level, {
            initialHealth: health,
            stage: index + 1,
            title,
            onReplayStory: title && first.onReplayStory,
            arrival: title ? undefined : first.arrival,
            onLevelCompleted: progress ? () => progress.complete(id) : undefined,
            levelMenu: progress
                ? {
                      choices: () =>
                          journey.levels.map((levelId) => ({
                              id: levelId,
                              name: sceneDefinitions[levelDefinitions[levelId].scene].name,
                              unlocked: allowLockedLevels || progress.isUnlocked(levelId),
                              completed: progress.isCompleted(levelId),
                              current: levelId === id,
                              checkpoint: levelId === progress.checkpoint
                          })),
                      select: (levelId) => {
                          if (
                              !journey.levels.includes(levelId) ||
                              (!allowLockedLevels && !progress.isUnlocked(levelId)) ||
                              pending
                          )
                              return;
                          pending = { id: levelId, health: levelDefinitions[levelId].hud.maxHealth };
                      }
                  }
                : undefined,
            // The last area completes into its film, if it has one; after the film the journey starts over.
            onComplete:
                index < journey.levels.length - 1 || storyAfter(id)
                    ? (remaining) => {
                          const story = storyAfter(id);
                          const then =
                              index < journey.levels.length - 1
                                  ? { id: journey.levels[index + 1], health: remaining }
                                  : { id: journey.restart, health: maxHealth };
                          pending = story ? { story, then } : then;
                      }
                    : undefined,
            // Defeat retries the current area with full hearts; after victory the journey starts over.
            onRestart: (after) => {
                pending =
                    after === 'over' ? { id, health: level.hud.maxHealth } : { id: journey.restart, health: maxHealth };
            }
        });
    };
    // Only the opening area shows the title splash; area changes and restarts go straight to play.
    const title = journey.title && {
        ...journey.title,
        ...(progress && (progress.checkpoint !== journey.levels[0] || progress.isCompleted(startAt))
            ? {
                  start: 'Fortsätt äventyret',
                  copy: `Fortsätt i ${sceneDefinitions[levelDefinitions[startAt].scene].name}. Dina områden väntar på dig.`
              }
            : {})
    };
    // Only the first area opens with the story replay offer or the arrival from a story.
    let active = create(startAt, levelDefinitions[startAt].hud.maxHealth, title, opening);
    return {
        update(dt) {
            active.update(dt);
            if (!pending) return;
            const next = pending;
            pending = null;
            active.destroy();
            if ('story' in next) {
                const { story, then } = next;
                active = stories!.play(story, () => {
                    stories!.markSeen(story.id);
                    pending ??= { ...then, arrival: storyEndTone(story) };
                });
            } else active = create(next.id, next.health, undefined, { arrival: next.arrival });
            active.resize();
        },
        resize: () => active.resize(),
        destroy() {
            pending = null;
            active.destroy();
        }
    };
}
