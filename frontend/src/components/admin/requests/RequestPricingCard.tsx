import { PartnerPriceRequests } from '../../PartnerPriceRequests';
import { useState } from 'react';
import { AlertTriangle, Check, IndianRupee } from 'lucide-react';
import { calculatePrice } from '../../../../../shared/pricing';
import { admin, human, money, type Detail } from '../../../services/admin';
import { AdminSelect } from '../AdminSelect';
import { AdminButton } from '../ui/AdminButton';
import { AdminCard } from '../ui/AdminCard';
import { ADMIN_INPUT_CLASS, ADMIN_LABEL_CLASS } from '../ui/tokens';

type Save = (action: string, extra?: Record<string, unknown>) => void;

export function RequestPricingCard({ detail, save, onUpdated }: { detail: Detail; save: Save; onUpdated?: (detail: Detail) => void }) {
  const [rates, setRates] = useState(() =>
    detail.rates.map((r) => {
      const type = r.commission_type || detail.defaults?.[r.period + 'Rule'] || 'percent';
      const commission =
        r.commission_value == null
          ? detail.defaults?.[r.period] || ''
          : String(Number(r.commission_value) / (type === 'fixed' ? 100 : 1));
      const price = calculatePrice(Number(r.owner_paise), type, commission);
      return {
        period: r.period,
        type,
        commission,
        quote: r.needs_recheck ? r.owner_paise == null : r.quote_required,
        override:
          !r.needs_recheck && r.customer_paise != null && Number(r.customer_paise) !== price?.calculated
            ? String(Number(r.customer_paise) / 100)
            : '',
      };
    }),
  );

  const allowed = ['approved', 'inactive', 'published'].includes(detail.listing.status);

  return (
    <AdminCard
      title="Rental pricing"
      subtitle="Commission is added to the owner rate. Enter an override only to change the final customer price."
      icon={<IndianRupee className="w-4 h-4" />}
    >
      <PartnerPriceRequests id={detail.listing.id} review onChanged={async () => { const next = await admin<Detail>('requests/' + detail.listing.id); onUpdated?.(next); }} />
      <div className="divide-y divide-[#F1F5F9]">
        {rates.map((r, i) => {
          const orig = detail.rates[i];
          const update = (change: Partial<typeof r>) =>
            setRates(rates.map((v, j) => (i === j ? { ...v, ...change } : v)));
          const price = calculatePrice(Number(orig.owner_paise), r.type, r.commission, r.override);

          return (
            <div
              key={r.period}
              className="py-4 first:pt-0 last:pb-0 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start"
            >
              <div>
                <span className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                  {human(r.period)} · Owner rate
                </span>
                <p className="text-[18px] font-semibold text-[#0F172A] tabular-nums mt-1">
                  {money(orig.owner_paise)}
                </p>
                {orig.needs_recheck && (
                  <p className="mt-1 inline-flex items-center gap-1 text-[11.5px] font-medium text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] px-2 py-0.5 rounded-[6px]">
                    <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>
                      Recheck required
                      {orig.customer_paise != null
                        ? ` · Current ₹${Number(orig.customer_paise) / 100}`
                        : ''}
                    </span>
                  </p>
                )}
              </div>

              <div>
                <span className={`block mb-1.5 ${ADMIN_LABEL_CLASS}`}>Commission</span>
                <div className="flex items-center gap-2">
                  <label className="w-20 shrink-0 block">
                    <span className="sr-only">{r.period} commission type</span>
                    <AdminSelect
                      value={r.type}
                      disabled={r.quote}
                      onChange={(nextType) => update({ type: nextType })}
                      options={[
                        { id: 'percent', label: '%' },
                        { id: 'fixed', label: '₹' },
                      ]}
                    />
                  </label>
                  <input
                    aria-label={r.period + ' commission'}
                    data-clean=""
                    disabled={r.quote}
                    inputMode="decimal"
                    value={r.commission}
                    onChange={(e) => update({ commission: e.target.value })}
                    className={`${ADMIN_INPUT_CLASS} tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <span className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                  Customer price
                </span>
                <p className="text-[18px] font-semibold text-[#1D4ED8] tabular-nums mt-1">
                  {r.quote ? 'Quote' : price ? money(price.final) : '—'}
                </p>
                {!r.quote && price && r.override && (
                  <p className="text-[11.5px] text-[#64748B] tabular-nums mt-0.5">
                    Calculated {money(price.calculated)}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <label className={`flex flex-col gap-1.5 ${ADMIN_LABEL_CLASS}`}>
                  <span>Override (₹)</span>
                  <input
                    data-clean=""
                    disabled={r.quote}
                    placeholder="Optional"
                    inputMode="decimal"
                    value={r.override}
                    onChange={(e) => update({ override: e.target.value })}
                    className={`${ADMIN_INPUT_CLASS} tabular-nums`}
                  />
                </label>
                {r.period === 'event' && (
                  <label className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={r.quote}
                      disabled={orig.owner_paise == null}
                      onChange={(e) => update({ quote: e.target.checked })}
                      className="h-4 w-4 rounded border-[#CBD5E1] text-[#1D4ED8] focus:ring-[#3B82F6]/25"
                    />
                    <span>Quote required</span>
                  </label>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-5 pt-4 border-t border-[#E2E8F0]">
        {allowed ? (
          <div className="flex justify-end">
            <AdminButton
              variant="primary"
              icon={<Check className="w-4 h-4" />}
              onClick={() => save('price', { rates, reason: 'Updated rental pricing' })}
            >
              Save pricing
            </AdminButton>
          </div>
        ) : (
          <p className="text-[13px] text-[#64748B]">Pricing is available after approval.</p>
        )}
      </div>
    </AdminCard>
  );
}
