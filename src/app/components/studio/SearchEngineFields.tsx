import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { ArticleLocale, ResolvedArticleSeo } from '@/lib/articles/locales';
import SeoPreview from './SeoPreview';

const FIELD_LABEL_CLASS = 'text-xs font-medium text-foreground';

type SearchEngineFieldsProps = {
  /** Prefix for the field ids, unique per language so labels stay attached. */
  readonly idPrefix: string;
  readonly metaTitle: string;
  readonly metaDescription: string;
  readonly onChange: (patch: { metaTitle?: string; metaDescription?: string }) => void;
  /** Shown while a field is empty: what it falls back to. */
  readonly titlePlaceholder: string;
  readonly descriptionPlaceholder: string;
  /** The values the page will publish, from `resolveArticleSeo`. */
  readonly seo: ResolvedArticleSeo;
  readonly slug: string;
  readonly basePath: string;
  readonly locale: ArticleLocale;
};

/**
 * Meta title, meta description and the search result preview for one language
 * of an article. Every language tab of the composer shows this same block in
 * the sidebar, so English and Ελληνικά look and behave alike.
 */
export default function SearchEngineFields({
  idPrefix,
  metaTitle,
  metaDescription,
  onChange,
  titlePlaceholder,
  descriptionPlaceholder,
  seo,
  slug,
  basePath,
  locale,
}: SearchEngineFieldsProps) {
  return (
    <div className="space-y-3" lang={locale}>
      <div className="space-y-1">
        <label className={FIELD_LABEL_CLASS} htmlFor={`${idPrefix}-meta-title`}>
          Meta title
        </label>
        <Input
          id={`${idPrefix}-meta-title`}
          value={metaTitle}
          onChange={event => onChange({ metaTitle: event.target.value })}
          placeholder={titlePlaceholder}
        />
      </div>

      <div className="space-y-1">
        <label className={FIELD_LABEL_CLASS} htmlFor={`${idPrefix}-meta-description`}>
          Meta description
        </label>
        <Textarea
          id={`${idPrefix}-meta-description`}
          rows={3}
          value={metaDescription}
          onChange={event => onChange({ metaDescription: event.target.value })}
          placeholder={descriptionPlaceholder}
        />
      </div>

      <SeoPreview seo={seo} slug={slug} basePath={basePath} locale={locale} />
    </div>
  );
}
