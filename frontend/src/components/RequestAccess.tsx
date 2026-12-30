import { useState } from 'react';
import { Check, Copy, KeyRound, MessageCircle, RefreshCw, Trash2 } from 'lucide-react';
import type { Detail } from '../services/admin';
import { AdminButton } from './admin/ui/AdminButton';
import { AdminCard } from './admin/ui/AdminCard';
import { ADMIN_INPUT_CLASS, ADMIN_LABEL_CLASS, ADMIN_TEXTAREA_CLASS } from './admin/ui/tokens';

type Props = { detail: Detail; save: (action: string, extra?: Record<string, unknown>) => void };

export function RequestAccess({ detail, save }: Props) {
  const { listing, editToken, history, hasDocuments } = detail;
  const [feedback, setFeedback] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const ratesOnly = ['approved', 'published', 'inactive'].includes(listing.status);
  const reason = ratesOnly
    ? 'Please review and correct your owner rates.'
    : history.find((entry) => entry.action.endsWith('more_info_required'))?.note;
  const link = location.origin + '/list-vehicle/edit/' + listing.id + '#' + editToken;
  const message = `Hello, Moveon Motors requests an update for ${listing.reference}.\n\n${reason}\n\nPlease update your submission using this private link within seven days. Keep it confidential.\n${link}`;

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback(label + ' copied.');
    } catch {
      setFeedback('Clipboard access unavailable. Select the text and copy manually.');
    }
  }

  if (ratesOnly || listing.status === 'more_info_required') {
    return (
      <AdminCard
        title={ratesOnly ? 'Private rate correction' : 'Private edit link'}
        icon={<KeyRound className="w-4 h-4" />}
        badge={
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[11.5px] font-medium">
            Valid for 7 days
          </span>
        }
        className="mb-5"
      >
        {editToken ? (
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="flex flex-col gap-3">
              <label className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
                <span>Owner link</span>
                <input
                  readOnly
                  data-clean=""
                  value={link}
                  onFocus={(e) => e.target.select()}
                  className={`${ADMIN_INPUT_CLASS} font-mono text-[12px]`}
                />
              </label>
              <p className="text-[12.5px] text-[#64748B]">
                Copy before leaving this screen. Only the owner should receive this link.
              </p>
              <div className="flex items-center gap-3 flex-wrap">
                <AdminButton
                  variant="primary"
                  size="sm"
                  onClick={() => copy(link, 'Link')}
                  icon={<Copy className="w-3.5 h-3.5" />}
                >
                  Copy link
                </AdminButton>
                <span className="text-[12px] text-[#64748B]">
                  Local preview only. This link works on this computer.
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <label className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
                <span>WhatsApp message</span>
                <textarea
                  rows={8}
                  readOnly
                  data-clean=""
                  value={message}
                  onFocus={(e) => e.target.select()}
                  className={ADMIN_TEXTAREA_CLASS}
                />
              </label>
              <div>
                <AdminButton
                  variant="secondary"
                  size="sm"
                  onClick={() => copy(message, 'WhatsApp message')}
                  icon={<MessageCircle className="w-3.5 h-3.5" />}
                >
                  Copy WhatsApp message
                </AdminButton>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-[13px] text-[#334155]">
            {ratesOnly
              ? 'The owner can correct their rates only. Public prices stay unchanged until you save pricing.'
              : 'For privacy the original link cannot be shown again. Create a replacement if needed.'}
          </p>
        )}

        {feedback && (
          <p
            role="status"
            className="mt-3 inline-flex items-center gap-1.5 rounded-[8px] bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-1.5 text-[12.5px] font-medium text-[#047857]"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{feedback}</span>
          </p>
        )}

        <div className="flex flex-wrap justify-between gap-3 mt-4 pt-4 border-t border-[#F1F5F9] items-center">
          <p className="text-[12.5px] text-[#64748B]">
            Nothing is sent automatically. A replacement cancels the previous link.
          </p>
          <AdminButton
            variant="outline"
            size="sm"
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => {
              if (confirm('Cancel the old link and create a new one?')) {
                save(ratesOnly ? 'rate_link' : 'renew_link');
              }
            }}
          >
            {ratesOnly ? 'Create rate correction link' : 'Create replacement link'}
          </AdminButton>
        </div>
      </AdminCard>
    );
  }

  if (!hasDocuments || !['archived', 'rejected'].includes(listing.status)) return null;

  return (
    <AdminCard
      title="Delete private documents"
      subtitle="This permanently removes all documents, including replaced versions. Photos are kept."
      icon={<Trash2 className="w-4 h-4 text-[#BE123C]" />}
      className="mb-5 border-[#FECDD3]"
    >
      <div className="flex gap-4 flex-wrap items-center justify-between">
        <label className="inline-flex items-center gap-2 text-[13px] font-medium text-[#334155] cursor-pointer">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="h-4 w-4 rounded border-[#CBD5E1] text-[#1D4ED8] focus:ring-[#3B82F6]/25"
          />
          <span>No rental deal is open</span>
        </label>
        <AdminButton
          variant="danger"
          size="sm"
          disabled={!confirmed}
          icon={<Trash2 className="w-3.5 h-3.5" />}
          onClick={() => {
            if (confirm('Permanently delete all documents for ' + listing.reference + '?')) {
              save('delete_documents', { confirmed });
            }
          }}
        >
          Delete documents
        </AdminButton>
      </div>
    </AdminCard>
  );
}
