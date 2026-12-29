import { Editor, type JSONContent } from '@tiptap/core';
import { articleSchemaExtensions } from '@/lib/articles/schema';
import { safeFigurePosition } from '@/lib/articles/extensions/figure';
import { sanitizeHtmlContent } from '@/utils/security/sanitizeHtml';

const figure = (attrs: Record<string, unknown>): JSONContent => ({
  type: 'doc',
  content: [
    { type: 'figure', attrs: { src: 'https://cdn.example.com/card.png', ...attrs } },
    { type: 'paragraph', content: [{ type: 'text', text: 'Text beside the card.' }] },
  ],
});

/** An editor with the figure selected, as after clicking the image. */
function editorWith(attrs: Record<string, unknown>) {
  const editor = new Editor({ extensions: articleSchemaExtensions, content: figure(attrs) });
  editor.commands.setNodeSelection(0);
  return editor;
}

const figureAttrs = (editor: Editor) => editor.getJSON().content?.[0]?.attrs ?? {};

describe('figure position (text wrapping)', () => {
  let editor: Editor;
  afterEach(() => editor?.destroy());

  it('defaults to the centre, so existing articles look the same', () => {
    editor = editorWith({ align: 'medium' });
    expect(figureAttrs(editor)).toMatchObject({ align: 'medium', position: 'center' });
  });

  it('moves a small figure to the side and keeps its size', () => {
    editor = editorWith({ align: 'small' });
    editor.commands.setFigurePosition('right');
    expect(figureAttrs(editor)).toMatchObject({ align: 'small', position: 'right' });
    expect(editor.getHTML()).toContain('data-position="right"');
  });

  it('shrinks a figure too wide to float to medium', () => {
    editor = editorWith({ align: 'wide' });
    editor.commands.setFigurePosition('left');
    expect(figureAttrs(editor)).toMatchObject({ align: 'medium', position: 'left' });
  });

  it('brings a floated figure back to the centre when it grows past medium', () => {
    editor = editorWith({ align: 'small', position: 'left' });
    editor.commands.setFigureAlign('full');
    expect(figureAttrs(editor)).toMatchObject({ align: 'full', position: 'center' });
  });

  it('keeps the side when resizing between the floatable sizes', () => {
    editor = editorWith({ align: 'small', position: 'left' });
    editor.commands.setFigureAlign('medium');
    expect(figureAttrs(editor)).toMatchObject({ align: 'medium', position: 'left' });
  });

  it('reads the position back from saved HTML', () => {
    editor = new Editor({
      extensions: articleSchemaExtensions,
      content:
        '<figure data-figure="" data-align="small" data-position="left"><img src="https://cdn.example.com/a.png"><figcaption></figcaption></figure>',
    });
    expect(figureAttrs(editor)).toMatchObject({ align: 'small', position: 'left' });
  });
});

describe('figure saved as HTML and loaded again', () => {
  const reload = (html: string) => {
    const editor = new Editor({ extensions: articleSchemaExtensions, content: html });
    const json = editor.getJSON();
    editor.destroy();
    return json.content ?? [];
  };

  it('comes back as one figure, without a second copy of the image', () => {
    const original = new Editor({
      extensions: articleSchemaExtensions,
      content: figure({ align: 'small', position: 'left' }),
    });
    const html = sanitizeHtmlContent(original.getHTML());
    original.destroy();

    const nodes = reload(html);

    expect(nodes.map(node => node.type)).toEqual(['figure', 'paragraph']);
    expect(nodes[0].attrs).toMatchObject({ align: 'small', position: 'left' });
  });

  it('keeps the caption as the figure content', () => {
    const nodes = reload(
      '<figure data-figure="" data-align="medium"><img src="https://cdn.example.com/a.png"><figcaption>Liliana, Heretical Healer</figcaption></figure>',
    );

    expect(nodes).toHaveLength(1);
    expect(nodes[0]).toMatchObject({
      type: 'figure',
      content: [{ type: 'text', text: 'Liliana, Heretical Healer' }],
    });
  });

  it('reads a figure saved without a caption element', () => {
    const nodes = reload(
      '<figure data-figure=""><img src="https://cdn.example.com/a.png"></figure>',
    );
    expect(nodes.map(node => node.type)).toEqual(['figure']);
  });
});

describe('safeFigurePosition', () => {
  it.each([
    ['left', 'small', 'left'],
    ['right', 'medium', 'right'],
    ['left', 'inline', 'center'],
    ['right', 'full', 'center'],
    ['javascript:alert(1)', 'small', 'center'],
    [undefined, 'small', 'center'],
  ])('%s at %s renders as %s', (position, align, expected) => {
    expect(safeFigurePosition(position, align)).toBe(expected);
  });
});
