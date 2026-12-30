import { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  History,
  Image as ImageIcon,
  Pencil,
  Plus,
  Send,
} from 'lucide-react';
import { human } from '../../../services/admin';
import {
  fieldLabel,
  show,
  type Filters,
  type Item,
  type ResponseData,
} from '../../../services/operations';
import { AdminPagination } from '../AdminPagination';
import { FilterToolbar } from '../FilterToolbar';
import { StatusBadge } from '../StatusBadge';
import { formatShortDate } from '../adminUi';
import { AdminButton } from '../ui/AdminButton';
import { AdminCard } from '../ui/AdminCard';
import { AdminDataTable, type AdminColumn } from '../ui/AdminDataTable';
import { AdminDetailGrid, type DetailField } from '../ui/AdminDetailGrid';
import { ADMIN_MONO_TAG_CLASS } from '../ui/tokens';

export interface ContentViewProps {
  data: ResponseData;
  row?: Item;
  path: string;
  filters: Filters;
  filterKeys: string[];
  page: number;
  can: (permission: string) => boolean;
  onFilter: (next: Filters) => void;
  onSelect: (row: Item) => void;
  onOpenAction: (action: string) => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
  onGo: (section: string, id?: string, filters?: Filters, action?: string) => void;
  onError?: (err: Error) => void;
}

type FaqItem = {
  question: string;
  answer: string;
};

function parseFaqItems(text: unknown): FaqItem[] {
  return String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [q, ...rest] = line.split('|');
      return {
        question: q.trim(),
        answer: rest.join('|').trim() || '—',
      };
    });
}

function formatSnippet(row: Item): string {
  if (String(row.name) === 'FAQ') {
    const items = parseFaqItems(row.text);
    if (!items.length) return 'No FAQ items yet';
    const first = items[0]?.question;
    return `${items.length} FAQ ${items.length === 1 ? 'item' : 'items'}${first ? ` · ${first}` : ''}`;
  }
  const text = String(row.text || '').trim().replace(/\s+/g, ' ');
  if (!text) return '—';
  return text.length > 110 ? `${text.slice(0, 107)}…` : text;
}

function ContentDetail({
  row,
  can,
  onOpenAction,
  onSave,
  onGo,
  onError,
}: {
  row: Item;
  can: (permission: string) => boolean;
  onOpenAction: (action: string) => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
  onGo: (section: string, id?: string, filters?: Filters, action?: string) => void;
  onError?: (err: Error) => void;
}) {
  const [contentPreview, setContentPreview] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [localError, setLocalError] = useState('');

  const status = String(row.status || 'draft');
  const isDraft = status === 'draft';
  const sectionName = String(row.name || row.reference || row.id);
  const isFaq = String(row.name) === 'FAQ';
  const faqItems = isFaq ? parseFaqItems(row.text) : [];
  const effectiveLabel = row.effective ? formatShortDate(row.effective) : 'Today';

  const metadataFields: DetailField[] = Object.entries(row)
    .filter(
      ([k, v]) =>
        v != null &&
        v !== '' &&
        !['files', 'id', 'revision', 'entries', 'history', 'text'].includes(k),
    )
    .map(([k, v]) => ({
      label: fieldLabel(k),
      value:
        k === 'status' ? (
          <StatusBadge status={v} />
        ) : k === 'effective' ? (
          formatShortDate(v)
        ) : (
          show(k, v)
        ),
      mono: ['reference', 'created_at', 'updated_at', 'published_at'].includes(k),
    }));

  async function handlePublish() {
    if (publishing) return;
    setPublishing(true);
    setLocalError('');
    try {
      await onSave({
        key: crypto.randomUUID(),
        id: row.id,
        revision: row.revision,
        name: row.name,
        action: 'publish',
      });
    } catch (err) {
      const e = err instanceof Error ? err : new Error('Failed to publish content preview.');
      setLocalError(e.message);
      onError?.(e);
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="mvm-admin-clean flex flex-col gap-5">
      {localError && (
        <div
          role="alert"
          className="rounded-[10px] border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-[13px] font-medium text-[#BE123C]"
        >
          {localError}
        </div>
      )}

      <AdminCard
        ariaLabel="Website content detail"
        title={sectionName}
        subtitle={`Effective ${effectiveLabel}${row.reference ? ` · ${String(row.reference)}` : ''}`}
        icon={isFaq ? <HelpCircle className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
        badge={<StatusBadge status={status} />}
        actions={
          <>
            <AdminButton
              variant={contentPreview ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setContentPreview((v) => !v)}
              icon={contentPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            >
              {contentPreview ? 'Hide preview' : 'Preview section'}
            </AdminButton>
            {isDraft && (
              <>
                <AdminButton
                  variant="secondary"
                  size="sm"
                  onClick={() => onOpenAction('update')}
                  disabled={publishing}
                  icon={<Pencil className="w-3.5 h-3.5" />}
                >
                  Edit draft
                </AdminButton>
                <AdminButton
                  variant="primary"
                  size="sm"
                  loading={publishing}
                  onClick={handlePublish}
                  icon={<Send className="w-3.5 h-3.5" />}
                >
                  Publish preview
                </AdminButton>
              </>
            )}
            {can('activity') && (
              <AdminButton
                variant="ghost"
                size="sm"
                onClick={() => onGo('activity', undefined, { record: row.id })}
                icon={<History className="w-3.5 h-3.5" />}
              >
                Activity history
              </AdminButton>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-5">
          {isFaq ? (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                  FAQ Items ({faqItems.length})
                </h4>
                <span className="text-[12px] text-[#64748B]">
                  Parsed from <span className="font-mono text-[#0F172A]">question | answer</span> lines
                </span>
              </div>
              {faqItems.length ? (
                <div className="grid gap-2.5">
                  {faqItems.map((item, idx) => (
                    <details
                      key={`${idx}-${item.question}`}
                      open={contentPreview}
                      className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 open:bg-white open:border-blue-300 transition-colors"
                    >
                      <summary className="cursor-pointer font-semibold text-[13.5px] text-[#0F172A] flex items-center gap-2 list-none">
                        <span className={ADMIN_MONO_TAG_CLASS}>Q{idx + 1}</span>
                        <span>{item.question}</span>
                      </summary>
                      <p className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] text-[13px] leading-relaxed text-[#334155] whitespace-pre-wrap">
                        {item.answer}
                      </p>
                    </details>
                  ))}
                </div>
              ) : (
                <p className="rounded-[10px] border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-4 text-[13px] text-[#64748B]">
                  No FAQ entries yet. Edit draft and enter one FAQ per line as{' '}
                  <span className="font-mono text-[#0F172A]">question | answer</span>.
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <h4 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                Section Copy
              </h4>
              <article className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-[13.5px] leading-relaxed text-[#0F172A] whitespace-pre-wrap">
                {row.text ? String(row.text) : 'No content text provided.'}
              </article>
              {row.image ? (
                <div className="rounded-[10px] border border-[#E2E8F0] bg-white p-3 flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-[12px] font-medium text-[#64748B]">
                    <ImageIcon className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                    <span>Section image:</span>
                    <span className="font-mono text-[#0F172A]">{String(row.image)}</span>
                  </div>
                  <img
                    className="max-h-52 w-auto self-start rounded-[8px] border border-[#E2E8F0] object-contain bg-[#F8FAFC]"
                    src={String(row.image)}
                    alt={`${sectionName} asset`}
                  />
                </div>
              ) : null}
            </div>
          )}

          {contentPreview && (
            <div
              className="rounded-[12px] border-2 border-blue-700 bg-blue-50/70 p-4 sm:p-5"
              aria-label="Content preview"
            >
              <div className="flex items-center gap-2 text-[12px] font-semibold text-blue-800 mb-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {isDraft ? 'Draft preview — publish when ready' : 'Published website preview'}
                </span>
              </div>
              <p className="text-[13.5px] font-semibold text-[#0F172A]">
                {String(row.name)} (effective {String(row.effective || 'today')})
              </p>
              {isFaq ? (
                <p className="text-[13px] text-[#334155] mt-1.5">
                  All {faqItems.length} FAQ {faqItems.length === 1 ? 'item is' : 'items are'} expanded
                  above for review.
                </p>
              ) : (
                <div className="mt-2 text-[13.5px] leading-relaxed text-[#334155] whitespace-pre-wrap">
                  {String(row.text || '')}
                </div>
              )}
            </div>
          )}

          {metadataFields.length > 0 && (
            <div className="pt-2 border-t border-[#F1F5F9]">
              <h4 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64748B] mb-3">
                Metadata
              </h4>
              <AdminDetailGrid fields={metadataFields} columns={3} />
            </div>
          )}

          {Array.isArray(row.history) && row.history.length > 0 && (
            <div className="pt-2 border-t border-[#F1F5F9]">
              <h4 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64748B] mb-2.5">
                Revision History
              </h4>
              <div className="divide-y divide-[#F1F5F9] rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC]">
                {row.history.map((entry: Item, i: number) => (
                  <div key={entry.id || i} className="px-3.5 py-2.5 text-[12.5px] text-[#334155]">
                    {show('history', entry)}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </AdminCard>
    </div>
  );
}

export function ContentView({
  data,
  row,
  path,
  filters,
  filterKeys,
  page,
  can,
  onFilter,
  onSelect,
  onOpenAction,
  onSave,
  onGo,
  onError,
}: ContentViewProps) {
  if (row) {
    return (
      <ContentDetail
        key={`${row.id}-${String(row.revision ?? '')}`}
        row={row}
        can={can}
        onOpenAction={onOpenAction}
        onSave={onSave}
        onGo={onGo}
        onError={onError}
      />
    );
  }

  const columns: AdminColumn<Item>[] = [
    {
      key: 'name',
      header: 'Section',
      render: (r) => (
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-[#0F172A]">
                {String(r.name || r.reference || r.id)}
              </span>
              {r.reference ? <span className={ADMIN_MONO_TAG_CLASS}>{String(r.reference)}</span> : null}
              {r.image ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                  <ImageIcon className="w-3 h-3" aria-hidden="true" />
                  Image
                </span>
              ) : null}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'preview',
      header: 'Content Preview',
      render: (r) => (
        <span className="text-[12.5px] text-[#475569] line-clamp-2 max-w-md block">
          {formatSnippet(r)}
        </span>
      ),
    },
    {
      key: 'effective',
      header: 'Effective',
      hideOnMobile: true,
      render: (r) => (
        <span className="text-[12.5px] text-[#334155] tabular-nums whitespace-nowrap">
          {r.effective ? formatShortDate(r.effective) : formatShortDate(r.created_at)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status || 'draft'} />,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <AdminButton
          variant="outline"
          size="xs"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(r);
          }}
        >
          Open
        </AdminButton>
      ),
    },
  ];

  return (
    <div className="mvm-admin-clean flex flex-col gap-5">
      <FilterToolbar
        section="content"
        path={path}
        filters={filters}
        filterKeys={filterKeys}
        report={false}
        choicesMap={data.choices}
        onApply={onFilter}
        onReset={() => onFilter({})}
      />

      <AdminCard
        ariaLabel="Website content sections"
        title="Website Content"
        subtitle="Manage Homepage, How It Works, FAQ, Contact, and legal copy drafts"
        icon={<FileText className="w-4 h-4" />}
        badge={
          <span className="font-mono text-[12px] font-medium text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200 tabular-nums">
            {data.count} {data.count === 1 ? 'entry' : 'entries'}
          </span>
        }
        padding="none"
        footer={
          data.count > 15 ? (
            <AdminPagination
              page={page}
              count={data.count}
              onPageChange={(nextPage) => onFilter({ ...filters, page: String(nextPage) })}
            />
          ) : undefined
        }
      >
        <AdminDataTable
          ariaLabel="Website content table"
          columns={columns}
          rows={data.rows}
          rowKey={(r) => r.id}
          onRowClick={onSelect}
          emptyState={{
            icon: <FileText className="w-5 h-5" />,
            title: 'No website content entries',
            description:
              'Create a new draft for Homepage, How It Works, FAQ, Contact, Terms & Conditions, or Privacy Policy.',
            action: (
              <AdminButton
                variant="primary"
                size="sm"
                onClick={() => onOpenAction('add')}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                New draft
              </AdminButton>
            ),
          }}
          mobileRender={(r) => (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-[14px] text-[#0F172A] truncate">
                    {String(r.name || r.reference || r.id)}
                  </p>
                  <p className="text-[12px] text-[#64748B] mt-0.5">
                    Effective {r.effective ? formatShortDate(r.effective) : formatShortDate(r.created_at)}
                  </p>
                </div>
                <StatusBadge status={r.status || 'draft'} />
              </div>
              <p className="text-[12.5px] text-[#475569] line-clamp-2">{formatSnippet(r)}</p>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11.5px] text-[#64748B]">
                  {r.admin ? `Updated by ${human(String(r.admin))}` : ''}
                </span>
                <AdminButton
                  variant="outline"
                  size="xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(r);
                  }}
                >
                  Open
                </AdminButton>
              </div>
            </div>
          )}
        />
      </AdminCard>
    </div>
  );
}
