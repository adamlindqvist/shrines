import type { CutsceneScreen, DialogueLine, FadeTone } from '../gameplay/cutscene';
import type { StoryEnding } from '../levels/types';

/**
 * Story overlay: a fade curtain, a skip button and the dialogue panel at the bottom.
 * Only the panel and the button take pointer input; other taps reach the canvas.
 */
export class StoryOverlay implements CutsceneScreen {
    readonly root: HTMLDivElement;
    private readonly curtain: HTMLElement;
    private readonly panel: HTMLElement;
    private readonly name: HTMLElement;
    private readonly said: HTMLElement;
    private readonly pending: HTMLElement;
    private readonly endingEl: HTMLElement;
    private lastText = '';
    private lastShown = -1;
    private opacity = -1;

    constructor(onAdvance: () => void, onSkip: () => void) {
        const root = document.createElement('div');
        root.id = 'story';
        root.innerHTML = `<div class="story-curtain"></div><button class="story-skip" type="button">Hoppa över <span aria-hidden="true">⏭</span></button><section class="dialogue" hidden aria-live="polite"><div class="dialogue-name"></div><p class="dialogue-text"><span class="said"></span><span class="pending" aria-hidden="true"></span></p><span class="dialogue-next" aria-hidden="true">▸</span></section><div class="story-ending" hidden><div class="end-card"><span class="end-icon">✨</span><h1></h1><p></p><button type="button"></button></div></div>`;
        const find = (selector: string) => root.querySelector<HTMLElement>(selector)!;
        this.curtain = find('.story-curtain');
        this.panel = find('.dialogue');
        this.name = find('.dialogue-name');
        this.said = find('.said');
        this.pending = find('.pending');
        const skip = find('.story-skip');
        skip.onclick = onSkip;
        // Pressing the button must not also count as a dialogue advance on the canvas.
        skip.onpointerdown = (event) => event.stopPropagation();
        this.panel.onpointerdown = (event) => {
            event.stopPropagation();
            onAdvance();
        };
        this.endingEl = find('.story-ending');
        const endButton = this.endingEl.querySelector<HTMLButtonElement>('button')!;
        endButton.onclick = onAdvance;
        endButton.onpointerdown = (event) => event.stopPropagation();
        this.root = root;
        document.body.appendChild(root);
    }

    /** Shows the closing card over the final frame; its button continues. */
    ending(card: StoryEnding) {
        const el = this.endingEl;
        el.querySelector('h1')!.textContent = card.title;
        el.querySelector('p')!.textContent = card.copy;
        const button = el.querySelector<HTMLButtonElement>('button')!;
        button.textContent = card.button;
        el.hidden = false;
        // The skip button would only repeat the card's action.
        this.root.querySelector<HTMLElement>('.story-skip')!.hidden = true;
        button.focus();
    }

    say(line: DialogueLine) {
        this.panel.hidden = false;
        this.panel.dataset.tone = line.tone;
        this.panel.classList.toggle('complete', line.complete);
        if (line.text !== this.lastText) {
            this.lastText = line.text;
            this.lastShown = -1;
            this.name.textContent = line.speaker ?? '';
            this.name.hidden = !line.speaker;
            // The full line is announced once; the typewriter is visual only.
            this.panel.setAttribute('aria-label', line.speaker ? `${line.speaker}: ${line.text}` : line.text);
        }
        if (line.shown !== this.lastShown) {
            this.lastShown = line.shown;
            // The unrevealed rest keeps its space so the panel never reflows while typing.
            this.said.textContent = line.text.slice(0, line.shown);
            this.pending.textContent = line.text.slice(line.shown);
        }
    }

    hideDialogue() {
        if (this.panel.hidden) return;
        this.panel.hidden = true;
        this.lastText = '';
    }

    fade(opacity: number, tone: FadeTone) {
        this.curtain.dataset.tone = tone;
        if (opacity === this.opacity) return;
        this.opacity = opacity;
        this.curtain.style.opacity = String(opacity);
    }

    destroy() {
        this.root.remove();
    }
}
