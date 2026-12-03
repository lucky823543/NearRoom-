import React, {useState} from 'react';
import {CheckCircle2, Download, Printer, ShieldCheck, Trash2, X} from 'lucide-react';
import {Booking, RentPayment} from '../types';

interface RentReceiptModalProps {
  payment: RentPayment | null;
  booking?: Booking;
  roomAddress?: string;
  defaultTenantName?: string;
  onClose: () => void;
  onDeleteReceipt?: (payment: RentPayment) => Promise<void>;
}

function formatPaidAt(paidAt: unknown): string {
  if (!paidAt) return new Date().toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'});
  if (typeof paidAt === 'object' && paidAt !== null && 'toDate' in paidAt) {
    const fn = (paidAt as {toDate?: () => Date}).toDate;
    if (typeof fn === 'function') {
      return fn().toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'});
    }
  }
  const d = new Date(String(paidAt));
  if (!Number.isNaN(d.getTime())) {
    return d.toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'});
  }
  return new Date().toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'});
}

function twoDigitsToWords(n: number): string {
  const ones = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  if (n < 20) return ones[n];
  return `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ''}`;
}

function amountInIndianWords(amount: number): string {
  const num = Math.max(0, Math.round(amount));
  if (num === 0) return 'Rupees Zero Only';
  const parts: string[] = [];
  const crores = Math.floor(num / 10000000);
  const lakhs = Math.floor((num % 10000000) / 100000);
  const thousands = Math.floor((num % 100000) / 1000);
  const hundreds = Math.floor((num % 1000) / 100);
  const rest = num % 100;

  if (crores) parts.push(`${twoDigitsToWords(crores)} Crore`);
  if (lakhs) parts.push(`${twoDigitsToWords(lakhs)} Lakh`);
  if (thousands) parts.push(`${twoDigitsToWords(thousands)} Thousand`);
  if (hundreds) parts.push(`${twoDigitsToWords(hundreds)} Hundred`);
  if (rest) parts.push(twoDigitsToWords(rest));
  return `Rupees ${parts.join(' ')} Only`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const RentReceiptModal: React.FC<RentReceiptModalProps> = ({
  payment,
  booking,
  roomAddress,
  defaultTenantName = 'Verified Tenant',
  onClose,
  onDeleteReceipt,
}) => {
  const [landlordPan, setLandlordPan] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!payment) return null;

  const handleConfirmDelete = async () => {
    if (!onDeleteReceipt || deleting) return;
    setDeleting(true);
    try {
      await onDeleteReceipt(payment);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  const receiptNo = `NR-REC-${payment.transactionRef}`;
  const paidDate = formatPaidAt(payment.paidAt);
  const tenantName = booking?.tenantName || defaultTenantName;
  const ownerName = booking?.ownerName || 'Property Owner';
  const propertyFull = roomAddress
    ? `${payment.roomTitle}, ${roomAddress}`
    : booking?.area
    ? `${payment.roomTitle}, ${booking.area}`
    : payment.roomTitle;
  const paymentCategory =
    payment.paymentType === 'booking_deposit'
      ? 'Booking Security Deposit + First Month Rent'
      : 'Monthly House Rent';
  const cleanPan = landlordPan.trim().toUpperCase().slice(0, 10);
  const words = amountInIndianWords(payment.amount);

  const handleDownloadHtmlReceipt = () => {
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Rent Receipt - ${escapeHtml(receiptNo)}</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; background: #f8fafc; color: #0f172a; padding: 32px; margin: 0; }
  .sheet { max-width: 720px; margin: 0 auto; background: #ffffff; border: 2px solid #0f766e; border-radius: 12px; padding: 28px; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 20px; }
  .brand { font-size: 20px; font-weight: 700; color: #00897B; }
  .sub { font-size: 12px; color: #475569; margin-top: 4px; }
  .meta { text-align: right; font-size: 12px; color: #334155; line-height: 1.6; }
  .amount-box { background: #f0fdfa; border: 1px solid #99f6e4; border-radius: 8px; padding: 14px 16px; margin: 16px 0; display: flex; justify-content: space-between; align-items: center; }
  .amount-val { font-size: 22px; font-weight: 700; color: #0f766e; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 12px; }
  td { padding: 8px 4px; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
  .lbl { width: 38%; color: #475569; font-weight: 600; }
  .decl { margin-top: 20px; font-size: 13px; line-height: 1.6; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; }
  .foot { margin-top: 28px; display: flex; justify-content: space-between; align-items: flex-end; font-size: 12px; color: #475569; }
  .sig { border-top: 1px solid #94a3b8; padding-top: 6px; min-width: 180px; text-align: center; font-weight: 600; color: #0f172a; }
  @media print { body { background: #fff; padding: 0; } .sheet { border: 1px solid #0f766e; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <div>
        <div class="brand">RENT RECEIPT (HRA — Sec 10(13A))</div>
        <div class="sub">Issued via NearRoom Verified Rent Ledger</div>
      </div>
      <div class="meta">
        <div><strong>Receipt No:</strong> ${escapeHtml(receiptNo)}</div>
        <div><strong>Payment Date:</strong> ${escapeHtml(paidDate)}</div>
        <div><strong>Status:</strong> Verified</div>
      </div>
    </div>

    <div class="amount-box">
      <div>
        <div style="font-size:12px;color:#475569;">Total Amount Paid</div>
        <div style="font-size:12px;color:#0f172a;font-weight:600;margin-top:2px;">${escapeHtml(words)}</div>
      </div>
      <div class="amount-val">&#8377;${escapeHtml(payment.amount.toLocaleString('en-IN'))}</div>
    </div>

    <table>
      <tr><td class="lbl">Received From (Tenant)</td><td>${escapeHtml(tenantName)}</td></tr>
      <tr><td class="lbl">Paid To (Landlord / Owner)</td><td>${escapeHtml(ownerName)}</td></tr>
      ${cleanPan ? `<tr><td class="lbl">Landlord PAN</td><td>${escapeHtml(cleanPan)}</td></tr>` : ''}
      <tr><td class="lbl">Rented Property Address</td><td>${escapeHtml(propertyFull)}</td></tr>
      <tr><td class="lbl">Rental Period</td><td>${escapeHtml(payment.monthLabel)}</td></tr>
      <tr><td class="lbl">Payment Type</td><td>${escapeHtml(paymentCategory)}</td></tr>
      <tr><td class="lbl">Payment Mode &amp; Ref</td><td>${escapeHtml(payment.paymentMethod)} · ${escapeHtml(payment.transactionRef)}</td></tr>
    </table>

    <div class="decl">
      Received with thanks a sum of <strong>&#8377;${escapeHtml(payment.amount.toLocaleString('en-IN'))}</strong> (${escapeHtml(words)}) from <strong>${escapeHtml(tenantName)}</strong> towards rent for the residential property situated at <strong>${escapeHtml(propertyFull)}</strong> for the period <strong>${escapeHtml(payment.monthLabel)}</strong>.
    </div>

    <div class="foot">
      <div>System-verified digital receipt for HRA / tax documentation.</div>
      <div class="sig">${escapeHtml(ownerName)}<br/><span style="font-weight:400;font-size:11px;color:#64748b;">Landlord / Authorised Signatory</span></div>
    </div>
  </div>
</body>
</html>`;

    const blob = new Blob([html], {type: 'text/html;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NearRoom_HRA_Receipt_${payment.transactionRef}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 print:static print:bg-white print:p-0"
      onClick={onClose}
    >
      <div
        id="hra-receipt-sheet"
        className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden print:max-h-none print:shadow-none print:border-teal-700"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 print:hidden">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#00897B]" />
            <h2 className="text-sm sm:text-base font-bold text-[#1E293B] dark:text-slate-100">
              HRA Rent Receipt
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Receipt Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="rounded-xl border-2 border-[#00897B]/40 dark:border-teal-700 bg-white dark:bg-slate-950 p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#00897B] dark:text-teal-400">
                  Rent Receipt · Sec 10(13A) HRA
                </p>
                <p className="text-base font-bold text-[#1E293B] dark:text-slate-100 mt-0.5">
                  NearRoom Verified Payment
                </p>
              </div>
              <div className="text-left sm:text-right text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 space-y-0.5">
                <p>
                  <span className="text-slate-400">Receipt:</span> {receiptNo}
                </p>
                <p>
                  <span className="text-slate-400">Date:</span> {paidDate}
                </p>
                <p className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified
                </p>
              </div>
            </div>

            <div className="rounded-lg bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Amount Received
                </p>
                <p className="text-xs font-semibold text-[#1E293B] dark:text-slate-100 mt-0.5">
                  {words}
                </p>
              </div>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#00897B] dark:text-teal-300">
                ₹{payment.amount.toLocaleString('en-IN')}
              </p>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              <div className="py-2 flex justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Received From (Tenant)</span>
                <span className="font-semibold text-[#1E293B] dark:text-slate-100 text-right">
                  {tenantName}
                </span>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Paid To (Landlord)</span>
                <span className="font-semibold text-[#1E293B] dark:text-slate-100 text-right">
                  {ownerName}
                </span>
              </div>
              {cleanPan && (
                <div className="py-2 flex justify-between gap-4">
                  <span className="text-slate-500 dark:text-slate-400">Landlord PAN</span>
                  <span className="font-mono tabular-nums font-semibold text-[#1E293B] dark:text-slate-100">
                    {cleanPan}
                  </span>
                </div>
              )}
              <div className="py-2 flex justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400 shrink-0">Property Address</span>
                <span className="font-medium text-[#1E293B] dark:text-slate-100 text-right">
                  {propertyFull}
                </span>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Rental Period</span>
                <span className="font-semibold text-[#1E293B] dark:text-slate-100">
                  {payment.monthLabel}
                </span>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Payment Type</span>
                <span className="font-medium text-[#1E293B] dark:text-slate-100 text-right">
                  {paymentCategory}
                </span>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400">Mode &amp; Ref</span>
                <span className="font-mono tabular-nums font-medium text-[#1E293B] dark:text-slate-100">
                  {payment.paymentMethod} · {payment.transactionRef}
                </span>
              </div>
            </div>

            <p className="rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              Received with thanks a sum of{' '}
              <strong className="text-[#1E293B] dark:text-slate-100">
                ₹{payment.amount.toLocaleString('en-IN')}
              </strong>{' '}
              ({words}) from{' '}
              <strong className="text-[#1E293B] dark:text-slate-100">{tenantName}</strong> towards
              rent for the property situated at{' '}
              <strong className="text-[#1E293B] dark:text-slate-100">{propertyFull}</strong> for{' '}
              <strong className="text-[#1E293B] dark:text-slate-100">{payment.monthLabel}</strong>.
            </p>
          </div>

          {/* Optional Landlord PAN input (hidden when printing) */}
          <div className="print:hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-1.5">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Optional Landlord PAN (for annual rent above ₹1,00,000 HRA claim)
            </label>
            <input
              type="text"
              maxLength={10}
              placeholder="e.g. ABCDE1234F (optional)"
              value={landlordPan}
              onChange={(e) => setLandlordPan(e.target.value.toUpperCase())}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-mono uppercase text-[#1E293B] dark:text-slate-100"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0 print:hidden">
          <div>
            {onDeleteReceipt && (
              confirmDelete ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleConfirmDelete()}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {deleting ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setConfirmDelete(false)}
                    className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Receipt
                </button>
              )
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={handleDownloadHtmlReceipt}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00897B] text-white text-xs font-semibold hover:bg-[#00796B]"
            >
              <Download className="w-3.5 h-3.5" />
              Download HRA Receipt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
