'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  ArrowLeft,
  CalendarClock,
  Check,
  CircleAlert,
  Eye,
  Link as LinkIcon,
  Loader2,
  Send,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/alert';
import { CONTENT_PUBLISHED_EVENT } from '@/app/constants/contentEvents';
import type { ContentPublishedEventDetail } from '@/app/constants/contentEvents';
import { slugify } from '@/utils/slugify';
import ComposerSidebar from './ComposerSidebar.client';
import ArticleHeadingFields from './ArticleHeadingFields';
import SearchEngineFields from './SearchEngineFields';
import { ARTICLE_LOCALE_LABELS, resolveArticleSeo } from '@/lib/articles/locales';
import RevisionHistory, { type RestoredRevision } from './RevisionHistory.client';
import ArticleTranslationEditor, {
  type ArticleTranslationEditorHandle,
  type TranslationPanelState,
} from './ArticleTranslationEditor.client';
import {
  isPublishable,
  isSaveable,
  useArticleDraft,
  type ComposerDraft,
  type CreatedArticle,
} from './useArticleDraft';
import { saveArticleLanguages } from '@/lib/articles/saveArticleLanguages';

/** Height of the fixed site navbar (`h-16` in Navbar.tsx). */
const SITE_NAVBAR_HEIGHT = '4rem';

const RichTextEditor = dynamic(() => import('@/app/components/editor/RichTextEditor.client'), {
  ssr: false,
  loading: () => (
    <div className="h-96 w-full animate-pulse rounded-xl border border-border bg-card" />
  ),
});

type ArticleComposerProps = {
  readonly initialDraft: ComposerDraft;
  readonly initialId: number | null;
  readonly initialSlug: string | null;
  /** Private link that reveals this article before it is published. */
  readonly previewPath: string | null;
  readonly canWriteArticles: boolean;
  readonly canWriteReviews: boolean;
};

function SaveIndicator({ state, savedAt }: { state: string; savedAt: number | null }) {
  if (state === 'saving') {
    return (
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Loader2 size={13} className="animate-spin" />
        Saving...
      </span>
    );
  }
  if (state === 'error') {
    return (
      <span className="flex items-center gap-1.5 text-xs text-destructive">
        <CircleAlert size={13} />
        Not saved
      </span>
    );
  }
  if (state === 'saved' && savedAt) {
    return (
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Check size={13} className="text-success" />
        Saved
      </span>
    );
  }
  return null;
}

/**
 * Autosave only covers the English row. While the Greek version has changes,
 * say so next to the save state, so "Saved" is never read as "everything".
 */
function GreekPendingNotice({ englishSaved }: { englishSaved: boolean }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-warning" role="status">
      <CircleAlert size={13} />
      {englishSaved
        ? 'English saved. Ελληνικά not saved yet: autosave covers English only. Press Save draft.'
        : 'Ελληνικά not saved yet: autosave covers English only. Press Save draft.'}
    </span>
  );
}

export default function ArticleComposer({
  initialDraft,
  initialId,
  initialSlug,
  previewPath: initialPreviewPath,
  canWriteArticles,
  canWriteReviews,
}: ArticleComposerProps) {
  const [slug, setSlug] = useState(initialSlug);
  const [previewPath, setPreviewPath] = useState(initialPreviewPath);
  const [language, setLanguage] = useState<'en' | 'el'>('en');
  const translationRef = useRef<ArticleTranslationEditorHandle>(null);
  const [greek, setGreek] = useState<TranslationPanelState>({
    title: '',
    dirty: false,
    exists: false,
  });
  const [languageError, setLanguageError] = useState<string | null>(null);
  const [isSavingAll, setIsSavingAll] = useState(false);
  // Where the Greek tab renders its search engine fields: the sidebar, in the
  // same place as the English ones. State rather than a ref so the Greek panel
  // re-renders once the element exists.
  const [greekSeoSlot, setGreekSeoSlot] = useState<HTMLDivElement | null>(null);

  const handleCreated = useCallback((id: number, created: CreatedArticle) => {
    // The slug is fixed at creation; the previews and links use the stored one.
    if (created.slug) {
      setSlug(created.slug);
    }
    // The private preview link, available right away rather than after a reload.
    if (created.previewPath) {
      setPreviewPath(created.previewPath);
    }
    // Swap the URL so a reload or a shared link lands on the saved draft.
    // replaceState rather than a navigation: /studio/new and /studio/[id] are
    // different routes, and remounting would drop unsaved work in the other
    // language tab.
    window.history.replaceState(null, '', `/studio/${id}`);
  }, []);
  const getOtherLanguageTitle = useCallback(() => translationRef.current?.getTitle() ?? '', []);

  const {
    draft,
    update,
    save,
    articleId,
    saveState,
    savedAt,
    error,
    clearError,
    hasUnsavedChanges,
    getArticleId,
    whenIdle,
  } = useArticleDraft({
    initial: initialDraft,
    initialId,
    onCreated: handleCreated,
    getOtherLanguageTitle,
  });

  // The editor is uncontrolled after mount; feeding it the live value back
  // would fight the cursor position, so the initial HTML is captured once.
  const [editorContent, setEditorContent] = useState(initialDraft.contentHtml);
  const [editorKey, setEditorKey] = useState(0);
  const latestHtmlRef = useRef(initialDraft.contentHtml);
  const [isPublishing, setIsPublishing] = useState(false);
  // The editor toolbars stick just below this composer's header, which itself
  // sticks below the site navbar. The header wraps onto two lines on narrow
  // screens, so its height is measured rather than assumed.
  const headerRef = useRef<HTMLElement>(null);
  const [headerHeight, setHeaderHeight] = useState(0);

  useEffect(() => {
    const header = headerRef.current;
    if (!header || typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver(([entry]) => {
      setHeaderHeight(Math.round(entry.borderBoxSize?.[0]?.blockSize ?? header.offsetHeight));
    });
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  const [copiedPreview, setCopiedPreview] = useState(false);

  const copyPreviewLink = useCallback(async () => {
    if (!previewPath) {
      return;
    }
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${previewPath}`);
      setCopiedPreview(true);
      setTimeout(() => setCopiedPreview(false), 2000);
    } catch {
      // Clipboard access can be denied; the Preview button still works.
    }
  }, [previewPath]);

  useEffect(() => {
    const warnOnLeave = (event: BeforeUnloadEvent) => {
      if (hasUnsavedChanges()) {
        event.preventDefault();
      }
    };
    window.addEventListener('beforeunload', warnOnLeave);
    return () => window.removeEventListener('beforeunload', warnOnLeave);
  }, [hasUnsavedChanges]);

  const basePath = draft.type === 'review' ? '/review' : '/articles';
  // Before the first save, what the slug will be: from the English title, or
  // the Greek one for a draft started in Greek.
  const previewSlug = slug ?? slugify(draft.title.trim() || greek.title);
  const isPublished = draft.status === 'published';

  // A chosen date turns the primary action from "publish" into "schedule".
  // Deliberately not compared against the clock here: reading the time during
  // render is impure and would flip the button label on an unrelated re-render.
  // The API rejects a past date with a clear message instead.
  const scheduledAt = draft.scheduledFor ? new Date(draft.scheduledFor) : null;
  const wantsSchedule = !isPublished && scheduledAt !== null;

  /** An explicit save waits for an autosave in flight instead of being skipped. */
  const saveAfterIdle = async (options?: Parameters<typeof save>[0]) => {
    await whenIdle();
    return save(options);
  };

  /** Save draft: the article row and, when it has changes, the Greek version. */
  const handleSaveDraft = async () => {
    setIsSavingAll(true);
    setLanguageError(null);
    const result = await saveArticleLanguages({
      saveArticle: () => saveAfterIdle(),
      getArticleId,
      translation: translationRef.current,
    });
    setLanguageError(result.error);
    setIsSavingAll(false);
  };

  const handlePublish = async () => {
    setIsPublishing(true);
    setLanguageError(null);
    const translation = translationRef.current;
    // A brand-new article with Greek changes is first saved as a draft, so the
    // Greek version is stored before anything goes live.
    if (getArticleId() === null && translation?.isDirty()) {
      const draftResult = await saveArticleLanguages({
        saveArticle: () => saveAfterIdle(),
        getArticleId,
        translation,
      });
      if (!draftResult.articleSaved || draftResult.error) {
        setLanguageError(draftResult.error);
        setIsPublishing(false);
        return;
      }
    }
    const result = await saveArticleLanguages({
      saveArticle: () => saveAfterIdle({ status: wantsSchedule ? 'scheduled' : 'published' }),
      getArticleId,
      translation,
      publishing: true,
    });
    setLanguageError(result.error);
    setIsPublishing(false);
    const succeeded = result.articleSaved;

    if (!succeeded) {
      // `save` surfaced the reason in the error banner already.
      return;
    }

    setSlug(previewSlug);

    if (wantsSchedule) {
      toast.success(`Scheduled for ${scheduledAt?.toLocaleString() ?? 'later'}`);
      return;
    }

    window.dispatchEvent(
      new CustomEvent<ContentPublishedEventDetail>(CONTENT_PUBLISHED_EVENT, {
        detail: { type: draft.type },
      }),
    );

    // Staying in the composer is deliberate: the first thing anyone does after
    // publishing is fix a typo they just spotted. The toast carries the link
    // out, so nothing forces a round trip through the studio list.
    toast.success(isPublished ? 'Article updated' : 'Published', {
      action: {
        label: 'View',
        onClick: () => window.open(`${basePath}/${previewSlug}`, '_blank'),
      },
    });
  };

  // Unchanged rule: the English title, a category and a body.
  const canPublish = isPublishable(draft);
  // A draft needs a category and a title in at least one language.
  const canSaveDraft = isSaveable(draft, greek.title);

  const handleRestore = useCallback(
    (revision: RestoredRevision) => {
      const html = revision.content_html ?? '';
      latestHtmlRef.current = html;
      setEditorContent(html);
      // Remounting is what actually swaps the document; the editor ignores
      // value changes after mount so it does not fight the cursor.
      setEditorKey(current => current + 1);
      update({
        title: revision.title ?? '',
        description: revision.description ?? '',
        contentHtml: html,
        contentRich: (revision.content_rich ?? null) as ComposerDraft['contentRich'],
      });
    },
    [update],
  );

  return (
    <div
      className="pb-20"
      style={
        {
          '--editor-toolbar-top': `calc(${SITE_NAVBAR_HEIGHT} + ${headerHeight}px)`,
        } as React.CSSProperties
      }
    >
      {/* Below the fixed site navbar; at top-0 it slid behind it on scroll,
          taking Save draft and Publish out of reach. */}
      <header
        ref={headerRef}
        className="sticky top-16 z-30 -mx-4 mb-8 border-b border-border bg-background/85 px-4 py-3 backdrop-blur"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/studio">
                <ArrowLeft size={16} />
                Studio
              </Link>
            </Button>
            <SaveIndicator state={saveState} savedAt={savedAt} />
            {greek.dirty ? (
              <GreekPendingNotice englishSaved={saveState === 'saved' && savedAt !== null} />
            ) : null}
            {draft.status === 'scheduled' && scheduledAt && (
              <span className="flex items-center gap-1.5 text-xs text-primary">
                <CalendarClock size={13} />
                Scheduled for {scheduledAt.toLocaleString()}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isPublished && slug ? (
              <Button variant="ghost" size="sm" asChild>
                <Link href={`${basePath}/${slug}`} target="_blank">
                  <Eye size={16} />
                  View
                </Link>
              </Button>
            ) : (
              previewPath && (
                <>
                  <Button variant="ghost" size="sm" asChild>
                    <Link href={previewPath} target="_blank">
                      <Eye size={16} />
                      Preview
                    </Link>
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => void copyPreviewLink()}>
                    {copiedPreview ? <Check size={16} /> : <LinkIcon size={16} />}
                    {copiedPreview ? 'Copied' : 'Copy link'}
                  </Button>
                </>
              )
            )}
            <Button
              variant="secondary"
              size="sm"
              disabled={!canSaveDraft || saveState === 'saving' || isSavingAll || isPublishing}
              onClick={() => void handleSaveDraft()}
            >
              Save draft
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!canPublish || isPublishing || isSavingAll}
              onClick={() => void handlePublish()}
            >
              {wantsSchedule ? <CalendarClock size={16} /> : <Send size={16} />}
              {isPublished ? 'Update' : wantsSchedule ? 'Schedule' : 'Publish'}
            </Button>
          </div>
        </div>
      </header>

      {error && (
        <div className="mb-6">
          <ErrorAlert message={error} onRetry={clearError} retryLabel="Dismiss" />
        </div>
      )}
      {languageError && (
        <div className="mb-6">
          <ErrorAlert
            message={languageError}
            onRetry={() => setLanguageError(null)}
            retryLabel="Dismiss"
          />
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <div
            role="tablist"
            aria-label="Article language"
            className="inline-flex rounded-xl border border-border bg-card p-1"
          >
            {(
              [
                { id: 'en', label: 'English', unsaved: false },
                { id: 'el', label: 'Ελληνικά', unsaved: greek.dirty },
              ] as const
            ).map(tab => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`composer-tab-${tab.id}`}
                aria-selected={language === tab.id}
                aria-controls={`composer-panel-${tab.id}`}
                onClick={() => setLanguage(tab.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition-colors ${
                  language === tab.id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.label}
                {tab.unsaved ? (
                  <span className="size-1.5 rounded-full bg-warning" aria-label="unsaved changes" />
                ) : null}
              </button>
            ))}
          </div>

          <div
            role="tabpanel"
            id="composer-panel-en"
            aria-labelledby="composer-tab-en"
            hidden={language !== 'en'}
            lang="en"
            className="space-y-4"
          >
            <ArticleHeadingFields
              title={draft.title}
              description={draft.description}
              onTitleChange={title => update({ title })}
              onDescriptionChange={description => update({ description })}
              titleLabel="Article title"
              descriptionLabel="Article description"
              lang="en"
            />

            <RichTextEditor
              key={editorKey}
              value={editorContent}
              placeholder="Tell the story, or press / to insert a block..."
              ariaLabel="English body"
              mediaCategory={draft.category}
              onChange={html => {
                latestHtmlRef.current = html;
              }}
              onChangeJson={json =>
                update({ contentHtml: latestHtmlRef.current, contentRich: json })
              }
            />
          </div>

          <div
            role="tabpanel"
            id="composer-panel-el"
            aria-labelledby="composer-tab-el"
            hidden={language !== 'el'}
          >
            {/* Mounted from the start and only hidden, so switching tabs keeps unsaved work. */}
            <ArticleTranslationEditor
              ref={translationRef}
              articleId={articleId}
              locale="el"
              mediaCategory={draft.category}
              source={{
                title: draft.title,
                description: draft.description,
                meta_title: draft.metaTitle,
                meta_description: draft.metaDescription,
              }}
              slug={previewSlug}
              basePath={basePath}
              active={language === 'el'}
              seoContainer={greekSeoSlot}
              onStateChange={setGreek}
            />
          </div>
        </div>

        <div className="space-y-6">
          <ComposerSidebar
            draft={draft}
            onChange={update}
            canWriteArticles={canWriteArticles}
            canWriteReviews={canWriteReviews}
            searchEnginesLanguage={ARTICLE_LOCALE_LABELS[language]}
            searchEngines={
              <>
                <div hidden={language !== 'en'}>
                  <SearchEngineFields
                    idPrefix="composer-en"
                    metaTitle={draft.metaTitle}
                    metaDescription={draft.metaDescription}
                    onChange={update}
                    titlePlaceholder={draft.title || 'Defaults to the title'}
                    descriptionPlaceholder={draft.description || 'Defaults to the standfirst'}
                    seo={resolveArticleSeo(
                      {
                        title: draft.title,
                        description: draft.description,
                        meta_title: draft.metaTitle,
                        meta_description: draft.metaDescription,
                      },
                      null,
                      'en',
                    )}
                    slug={previewSlug}
                    basePath={basePath}
                    locale="en"
                  />
                </div>
                {/* The Greek panel portals its own fields in here. */}
                <div hidden={language !== 'el'} ref={setGreekSeoSlot} />
              </>
            }
          />
          <RevisionHistory articleId={articleId} onRestore={handleRestore} />
        </div>
      </div>

      <p className="mt-6 text-xs text-muted-foreground">
        {articleId === null ? 'Start in English or Ελληνικά. ' : null}
        Autosave covers the English version only (once it has a title and a category). The Ελληνικά
        version is saved only when you press Save draft or Publish. Publishing needs the English
        version.
      </p>
    </div>
  );
}
