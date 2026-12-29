type ArticleHeadingFieldsProps = {
  readonly title: string;
  readonly description: string;
  readonly onTitleChange: (title: string) => void;
  readonly onDescriptionChange: (description: string) => void;
  /** Accessible names; each language tab gives its own so tests and screen readers can tell them apart. */
  readonly titleLabel: string;
  readonly descriptionLabel: string;
  readonly titlePlaceholder?: string;
  readonly lang?: string;
};

/**
 * The title and standfirst at the top of every language tab of the composer.
 *
 * Deliberately not the shared Input/Textarea primitives: those are form
 * controls and bring a border, a focus ring and a min-height. Here the title
 * and standfirst should read as the article itself, so they are plain elements
 * carrying the reading typography.
 */
export default function ArticleHeadingFields({
  title,
  description,
  onTitleChange,
  onDescriptionChange,
  titleLabel,
  descriptionLabel,
  titlePlaceholder = 'Title',
  lang,
}: ArticleHeadingFieldsProps) {
  return (
    <div className="focus-within:bg-surface-hover/30 hover:bg-surface-hover/25 -mx-3 rounded-xl px-3 py-2 transition-colors">
      <input
        value={title}
        onChange={event => onTitleChange(event.target.value)}
        placeholder={titlePlaceholder}
        aria-label={titleLabel}
        lang={lang}
        spellCheck
        className="w-full border-0 bg-transparent p-0 text-[clamp(1.9rem,1.2rem+2.2vw,3.25rem)] font-semibold leading-[1.12] tracking-[-0.024em] text-foreground/95 outline-none placeholder:text-muted-foreground/40 focus:outline-none focus:ring-0"
      />

      <textarea
        value={description}
        onChange={event => onDescriptionChange(event.target.value)}
        placeholder="Add a short standfirst - shown in cards and search results"
        aria-label={descriptionLabel}
        lang={lang}
        spellCheck
        rows={2}
        className="mt-3 w-full resize-none border-0 bg-transparent p-0 text-[1.06rem] leading-8 text-foreground/70 outline-none placeholder:text-muted-foreground/40 focus:outline-none focus:ring-0"
      />
    </div>
  );
}
