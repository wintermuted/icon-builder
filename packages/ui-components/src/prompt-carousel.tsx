import { useState } from "react";
import type { Ref } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icon.js";
import { IconActionButton } from "./icon-action-button.js";
import { CodeBlock } from "./code-block.js";

/** Props for {@link PromptCarousel}. */
export interface PromptCarouselProps {
  /** The sample prompts to cycle through. */
  prompts: readonly string[];
  /** The prefix for the ids of the carousel's elements. When left out, they get no ids. */
  idPrefix?: string;
  /** A ref to the Copy Prompt button. */
  copyButtonRef?: Ref<HTMLButtonElement>;
}

/** Shows sample prompts one at a time, with buttons to move between them and copy one. */
export function PromptCarousel({ prompts, idPrefix, copyButtonRef }: PromptCarouselProps) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState("");
  const activeIndex = Math.min(index, Math.max(0, prompts.length - 1));
  const id = (suffix: string) => (idPrefix ? `${idPrefix}-${suffix}` : undefined);
  const move = (offset: number) => {
    setIndex((activeIndex + offset + prompts.length) % prompts.length);
    setStatus("");
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompts[activeIndex]);
      setStatus(t("components.promptCarousel.copied"));
    } catch {
      setStatus(t("components.promptCarousel.copyFailed"));
    }
  };
  return (
    <div id={id("sample-prompts")} className="project-sample-prompts">
      <CodeBlock
        id={id("sample-prompt")}
        className="project-prompt-sample"
        translate={prompts[activeIndex] === undefined ? undefined : "no"}
        dir={prompts[activeIndex] === undefined ? undefined : "auto"}
      >
        {prompts[activeIndex] ?? t("components.promptCarousel.empty")}
      </CodeBlock>
      <div className="project-prompt-controls">
        <div className="project-prompt-navigation">
          <IconActionButton
            id={id("prompt-previous")}
            className="btn btn-sm"
            icon="ArrowLeft"
            label={t("components.promptCarousel.previous")}
            disabled={prompts.length < 2}
            onClick={() => move(-1)}
          />
          <span id={id("prompt-count")} className="project-prompt-count" aria-live="polite">
            {t("components.promptCarousel.position", {
              position: prompts.length ? activeIndex + 1 : 0,
              total: prompts.length,
            })}
          </span>
          <IconActionButton
            id={id("prompt-next")}
            className="btn btn-sm"
            icon="ArrowRight"
            label={t("components.promptCarousel.next")}
            disabled={prompts.length < 2}
            onClick={() => move(1)}
          />
        </div>
        <button
          ref={copyButtonRef}
          id={id("prompt-copy")}
          type="button"
          className="btn btn-sm"
          disabled={!prompts.length}
          onClick={copy}
        >
          <Icon name="Copy" />
          {t("components.promptCarousel.copy")}
        </button>
      </div>
      <p id={id("prompt-copy-status")} className="project-prompt-copy-status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
