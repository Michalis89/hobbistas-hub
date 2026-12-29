import { Node, mergeAttributes } from '@tiptap/core';

/**
 * Figure sizes, narrowest first. `small` and `medium` are centred and capped
 * below the reading column (portrait art such as cards or covers would
 * otherwise fill the whole screen); `inline` is the column width; `wide` and
 * `full` break out of it. The attribute keeps its historical name, `align`.
 */
export const FIGURE_ALIGNMENTS = ['small', 'medium', 'inline', 'wide', 'full'] as const;

export type FigureAlignment = (typeof FIGURE_ALIGNMENTS)[number];

export const FIGURE_ALIGNMENT_LABELS: Record<FigureAlignment, string> = {
  small: 'Small',
  medium: 'Medium',
  inline: 'Column',
  wide: 'Wide',
  full: 'Full',
};

/**
 * Where a figure sits, like Word's text wrapping: `center` stands on its own
 * line; `left` and `right` float so the text that follows wraps beside it.
 * Only the narrow sizes can float; a wider figure leaves no room for text.
 */
export const FIGURE_POSITIONS = ['left', 'center', 'right'] as const;

export type FigurePosition = (typeof FIGURE_POSITIONS)[number];

export const FIGURE_POSITION_LABELS: Record<FigurePosition, string> = {
  left: 'Left, text wraps on the right',
  center: 'Centre, no text beside it',
  right: 'Right, text wraps on the left',
};

const FLOATABLE_ALIGNMENTS: readonly FigureAlignment[] = ['small', 'medium'];

/** Whether a figure of this size may sit to the side with text beside it. */
export const canFloatFigure = (align: unknown): boolean =>
  FLOATABLE_ALIGNMENTS.includes(align as FigureAlignment);

/** The stored position, or `center` for anything unknown or not floatable. */
export function safeFigurePosition(position: unknown, align: unknown): FigurePosition {
  return (position === 'left' || position === 'right') && canFloatFigure(align)
    ? position
    : 'center';
}

export type FigureAttributes = {
  src: string;
  alt?: string | null;
  align?: FigureAlignment;
  position?: FigurePosition;
};

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    figure: {
      /** Inserts an image with an editable caption. */
      setFigure: (attributes: FigureAttributes & { caption?: string }) => ReturnType;
      /** Sets the size of the figure at the current selection. */
      setFigureAlign: (align: FigureAlignment) => ReturnType;
      /**
       * Moves the figure at the current selection to the side (text wraps
       * beside it) or back to the centre. A figure too wide to float is made
       * `medium` first.
       */
      setFigurePosition: (position: FigurePosition) => ReturnType;
    };
  }
}

/**
 * An image with a caption.
 *
 * The plain `image` node is kept registered for documents written before this
 * existed; everything inserted from now on is a figure, so authors get alt text
 * and a caption instead of a bare floating image.
 *
 * The node's content is the caption, which is why it is `inline*` rather than
 * an atom: the caption is typed into directly.
 */
export const Figure = Node.create({
  name: 'figure',
  group: 'block',
  content: 'inline*',
  draggable: true,
  isolating: true,

  addAttributes() {
    return {
      src: {
        default: null,
        parseHTML: element => element.querySelector('img')?.getAttribute('src') ?? null,
      },
      alt: {
        default: null,
        parseHTML: element => element.querySelector('img')?.getAttribute('alt') ?? null,
      },
      align: {
        default: 'inline' as FigureAlignment,
        parseHTML: element => {
          const value = element.getAttribute('data-align');
          return (FIGURE_ALIGNMENTS as readonly string[]).includes(value ?? '') ? value : 'inline';
        },
      },
      position: {
        default: 'center' as FigurePosition,
        parseHTML: element => {
          const value = element.getAttribute('data-position');
          return (FIGURE_POSITIONS as readonly string[]).includes(value ?? '') ? value : 'center';
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'figure[data-figure]',
        // Only the caption is the figure's content. Without this the <img>
        // inside was parsed as well, as a separate plain `image` node, so every
        // reload of a saved article added a full-width copy of the picture
        // below the figure (one that has no size or position controls).
        contentElement: (dom: HTMLElement) =>
          dom.querySelector('figcaption') ?? dom.ownerDocument.createElement('figcaption'),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const { src, alt, align, position, ...rest } = HTMLAttributes;

    return [
      'figure',
      mergeAttributes(rest, {
        'data-figure': '',
        'data-align': align ?? 'inline',
        'data-position': safeFigurePosition(position, align ?? 'inline'),
      }),
      ['img', { src, alt: alt ?? '', loading: 'lazy', decoding: 'async' }],
      ['figcaption', {}, 0],
    ];
  },

  addCommands() {
    return {
      setFigure:
        ({ caption, ...attributes }) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: attributes,
            content: caption ? [{ type: 'text', text: caption }] : [],
          }),

      setFigureAlign:
        align =>
        ({ commands, editor }) => {
          const { position } = editor.getAttributes(this.name);
          // Growing past the floatable sizes brings the figure back to the
          // centre, so the stored position never claims a float it cannot have.
          return commands.updateAttributes(this.name, {
            align,
            position: safeFigurePosition(position, align),
          });
        },

      setFigurePosition:
        position =>
        ({ commands, editor }) => {
          const { align } = editor.getAttributes(this.name);
          const nextAlign = position !== 'center' && !canFloatFigure(align) ? 'medium' : align;
          return commands.updateAttributes(this.name, { align: nextAlign, position });
        },
    };
  },
});
