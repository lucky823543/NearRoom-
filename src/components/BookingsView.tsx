import React, {useMemo, useState} from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Download,
  FileText,
  ReceiptText,
  Search,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import {fetchGatewayConfig, processRazorpayPayment} from '../lib/paymentGateway';
import {useLanguage} from '../i18n/LanguageContext';
import {RentReceiptModal} from './RentReceiptModal';
import {
  Booking,
  DocType,
  FIELD_LIMITS,
  LeaseDocument,
  MaintenanceCategory,
  MaintenanceRequest,
  PaymentMethod,
  RentPayment,
  RoomListing,
  UserProfile,
} from '../types';

interface BookingsViewProps {
  userProfile: UserProfile | null;
  rooms?: RoomListing[];
  bookings: Booking[];
  payments: RentPayment[];
  maintenanceRequests: MaintenanceRequest[];
  documents: LeaseDocument[];
  isOnline: boolean;
  onRequireAuth: () => void;
  onPayMonthlyRent: (params: {
    booking: Booking;
    paymentMethod: PaymentMethod;
    monthLabel: string;
    transactionRef?: string;
  }) => Promise<void>;
  onDeletePayment: (paymentId: string) => Promise<void>;
  onRenewLease: (booking: Booking) => Promise<void>;
  onCreateMaintenance: (params: {
    booking: Booking;
    category: MaintenanceCategory;
    priority: 'Normal' | 'Urgent';
    description: string;
  }) => Promise<void>;
  onUploadDocument: (params: {
    booking: Booking;
    title: string;
    docType: DocType;
    fileName: string;
    fileSizeLabel: string;
    contentSummary: string;
    expiryDate: string;
  }) => Promise<void>;
}

export const BookingsView: React.FC<BookingsViewProps> = ({
  userProfile,
  rooms = [],
  bookings,
  payments,
  maintenanceRequests,
  documents,
  isOnline,
  onRequireAuth,
  onPayMonthlyRent,
  onDeletePayment,
  onRenewLease,
  onCreateMaintenance,
  onUploadDocument,
}) => {
  const {t} = useLanguage();
  const [subTab, setSubTab] = useState<'leases' | 'maintenance' | 'vault' | 'history'>('leases');
  const [payingBooking, setPayingBooking] = useState<Booking | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [monthLabel, setMonthLabel] = useState('December 2026');
  const [manualPayRef, setManualPayRef] = useState('');
  const [payError, setPayError] = useState('');
  const [gatewayConfigured, setGatewayConfigured] = useState(false);
  const [processingPay, setProcessingPay] = useState(false);

  React.useEffect(() => {
    if (!payingBooking || !userProfile) return;
    let active = true;
    setPayError('');
    void fetchGatewayConfig().then((cfg) => {
      if (active) setGatewayConfigured(cfg.configured);
    });
    return () => {
      active = false;
    };
  }, [payingBooking?.id, userProfile]);

  // Maintenance form
  const [maintBookingId, setMaintBookingId] = useState('');
  const [maintCategory, setMaintCategory] = useState<MaintenanceCategory>('WiFi/Internet');
  const [maintPriority, setMaintPriority] = useState<'Normal' | 'Urgent'>('Normal');
  const [maintDesc, setMaintDesc] = useState('');
  const [submittingMaint, setSubmittingMaint] = useState(false);

  // Document form
  const [docBookingId, setDocBookingId] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState<DocType>('Lease Agreement');
  const [docExpiry, setDocExpiry] = useState('2027-11-30');
  const [docContent, setDocContent] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [docFileSize, setDocFileSize] = useState('12 KB');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<LeaseDocument | null>(null);
  const [receiptPayment, setReceiptPayment] = useState<RentPayment | null>(null);
  const [confirmDeletePaymentId, setConfirmDeletePaymentId] = useState<string | null>(null);
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | null>(null);

  // Historical rental search
  const [historySearch, setHistorySearch] = useState('');

  const activeBookings = useMemo(
    () => bookings.filter((b) => b.status !== 'cancelled'),
    [bookings]
  );

  const selectedMaintBooking =
    activeBookings.find((b) => b.id === maintBookingId) || activeBookings[0] || null;
  const selectedDocBooking =
    activeBookings.find((b) => b.id === docBookingId) || activeBookings[0] || null;

  const historyItems = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const filteredPayments = payments.filter((p) => {
      if (!q) return true;
      return `${p.roomTitle} ${p.monthLabel} ${p.transactionRef} ${p.paymentMethod}`
        .toLowerCase()
        .includes(q);
    });
    const filteredBookings = bookings.filter((b) => {
      if (!q) return true;
      return `${b.roomTitle} ${b.area} ${b.ownerName} ${b.tenantName} ${b.moveInDate}`
        .toLowerCase()
        .includes(q);
    });
    return {filteredPayments, filteredBookings};
  }, [payments, bookings, historySearch]);

  if (!userProfile && bookings.length === 0 && documents.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
        <CalendarClock className="w-8 h-8 text-teal-600 dark:text-teal-400 mx-auto" />
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Bookings, Rent Ledger &amp; Offline Lease Vault
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Sign in to manage active room bookings across India, pay monthly rent, submit maintenance requests, and keep legal lease agreements synced for offline travel access.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 text-white hover:bg-teal-700"
        >
          {t('signIn')}
        </button>
      </div>
    );
  }

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingBooking) return;
    setProcessingPay(true);
    setPayError('');
    try {
      let transactionRef = manualPayRef.trim();
      if (gatewayConfigured) {
        const verified = await processRazorpayPayment({
          amountInr: payingBooking.monthlyRent,
          paymentType: 'monthly_rent',
          paymentMethod,
          roomId: payingBooking.roomId,
          bookingId: payingBooking.id,
          description: `Monthly Rent (${monthLabel}) — ${payingBooking.roomTitle}`,
          customerName: userProfile?.displayName,
        });
        transactionRef = verified.transactionRef;
      }
      await onPayMonthlyRent({
        booking: payingBooking,
        paymentMethod,
        monthLabel,
        transactionRef: transactionRef || undefined,
      });
      setManualPayRef('');
      setPayingBooking(null);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Unable to complete rent payment.');
    } finally {
      setProcessingPay(false);
    }
  };

  const handleMaintSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMaintBooking || maintDesc.trim().length < 5) return;
    setSubmittingMaint(true);
    try {
      await onCreateMaintenance({
        booking: selectedMaintBooking,
        category: maintCategory,
        priority: maintPriority,
        description: maintDesc.trim().slice(0, FIELD_LIMITS.MAINTENANCE_DESC_MAX),
      });
      setMaintDesc('');
    } finally {
      setSubmittingMaint(false);
    }
  };

  const handleDocFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocFileName(file.name);
    setDocFileSize(`${Math.max(1, Math.round(file.size / 1024))} KB`);
    if (file.type.startsWith('text/') || file.name.endsWith('.txt') || file.name.endsWith('.md')) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setDocContent(reader.result.slice(0, FIELD_LIMITS.DOC_CONTENT_MAX));
        }
      };
      reader.readAsText(file);
    } else if (!docContent) {
      setDocContent(
        `Verified Legal Document (${file.name}, ${Math.max(1, Math.round(file.size / 1024))} KB) uploaded on ${new Date().toLocaleDateString('en-IN')}.`
      );
    }
  };

  const handleDocSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDocBooking || !docTitle.trim()) return;
    setUploadingDoc(true);
    try {
      const resolvedFileName =
        docFileName || `${docTitle.trim().replace(/\s+/g, '_')}.txt`;
      const finalSummary = (
        docContent.trim() ||
        `${docType} for ${selectedDocBooking.roomTitle} (${selectedDocBooking.area}). Valid until ${docExpiry}.`
      ).slice(0, FIELD_LIMITS.DOC_CONTENT_MAX);

      await onUploadDocument({
        booking: selectedDocBooking,
        title: docTitle.trim().slice(0, 140),
        docType,
        fileName: resolvedFileName,
        fileSizeLabel: docFileSize,
        contentSummary: finalSummary,
        expiryDate: docExpiry,
      });
      setDocTitle('');
      setDocContent('');
      setDocFileName('');
    } finally {
      setUploadingDoc(false);
    }
  };

  const downloadDocumentOffline = (docItem: LeaseDocument) => {
    const blob = new Blob(
      [
        `${docItem.title}\nType: ${docItem.docType}\nProperty: ${docItem.roomTitle}\nExpiry: ${docItem.expiryDate}\n\n${docItem.contentSummary}`,
      ],
      {type: 'text/plain;charset=utf-8'}
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = docItem.fileName.endsWith('.txt') ? docItem.fileName : `${docItem.fileName}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const daysUntil = (isoDate: string) => {
    const diff = new Date(isoDate).getTime() - Date.now();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  return (
    <div className="space-y-6">
      {/* Segmented Dashboard Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {[
            {id: 'leases', label: `${t('activeLeases')} (${activeBookings.length})`},
            {id: 'maintenance', label: `${t('maintenance')} (${maintenanceRequests.length})`},
            {id: 'vault', label: `${t('leaseLegalVault')} (${documents.length})`},
            {id: 'history', label: t('rentalHistorySearch')},
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as typeof subTab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subTab === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-slate-500 dark:text-slate-400">
          {isOnline ? 'Cloud synced across devices' : 'Viewing offline local vault'}
        </span>
      </div>

      {/* TAB 1: Active Leases & Rent Status */}
      {subTab === 'leases' && (
        <div className="space-y-4">
          {activeBookings.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                No active bookings yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Book any verified room from Rooms to track monthly rent and generate your digital lease.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {activeBookings.map((booking) => {
                const daysToLeaseEnd = daysUntil(booking.leaseEndDate);
                const renewalUrgent = daysToLeaseEnd <= 30;
                return (
                  <div
                    key={booking.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {booking.area} · Owner: {booking.ownerName}
                        </p>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {booking.roomTitle}
                        </h3>
                      </div>
                      <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-md ${
                          booking.rentStatus === 'paid'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : booking.rentStatus === 'overdue'
                            ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        Rent {booking.rentStatus.toUpperCase()}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-3 border-y border-slate-100 dark:border-slate-800 py-3 text-xs">
                      <div>
                        <p className="text-slate-500 dark:text-slate-400">{t('monthlyRent')}</p>
                        <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          ₹{booking.monthlyRent.toLocaleString('en-IN')}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 dark:text-slate-400">{t('nextDue')}</p>
                        <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {booking.nextRentDueDate}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 dark:text-slate-400">{t('leaseEnds')}</p>
                        <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {booking.leaseEndDate}
                        </p>
                      </div>
                    </div>

                    {renewalUrgent && (
                      <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 p-3 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>
                            Urgent: Lease expires in {Math.max(0, daysToLeaseEnd)} days.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onRenewLease(booking)}
                          className="px-3 py-1.5 rounded-md bg-amber-600 text-white font-semibold hover:bg-amber-700 whitespace-nowrap shrink-0"
                        >
                          Renew +11 Mo
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setPayingBooking(booking)}
                        disabled={!isOnline}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
                      >
                        {t('payMonthlyRent')}
                      </button>
                      {(() => {
                        const latestPay = payments.find((p) => p.bookingId === booking.id);
                        if (!latestPay) return null;
                        const isConfirming = confirmDeletePaymentId === latestPay.id;
                        const isDeleting = deletingPaymentId === latestPay.id;
                        return (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeletePaymentId(null);
                                setReceiptPayment(latestPay);
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#00897B] text-[#00897B] dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                            >
                              <ReceiptText className="w-3.5 h-3.5" />
                              HRA Receipt
                            </button>
                            {isConfirming ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={async () => {
                                    setDeletingPaymentId(latestPay.id);
                                    try {
                                      await onDeletePayment(latestPay.id);
                                      setConfirmDeletePaymentId(null);
                                    } finally {
                                      setDeletingPaymentId(null);
                                    }
                                  }}
                                  className="px-2.5 py-2 text-[11px] font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                                >
                                  {isDeleting ? 'Deleting...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDeletePaymentId(null)}
                                  className="px-2 py-2 text-[11px] font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={!isOnline}
                                onClick={() => setConfirmDeletePaymentId(latestPay.id)}
                                title="Delete latest receipt"
                                aria-label="Delete latest receipt"
                                className="p-2 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() => {
                          setMaintBookingId(booking.id);
                          setSubTab('maintenance');
                        }}
                        className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {t('requestMaintenance')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Automated Maintenance Requests */}
      {subTab === 'maintenance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Wrench className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              Submit Maintenance Request
            </h3>

            {activeBookings.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                An active booking is required to log a property maintenance request.
              </p>
            ) : (
              <form onSubmit={(e) => void handleMaintSubmit(e)} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Property
                  </label>
                  <select
                    value={selectedMaintBooking?.id || ''}
                    onChange={(e) => setMaintBookingId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {activeBookings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.roomTitle} ({b.area})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Category
                    </label>
                    <select
                      value={maintCategory}
                      onChange={(e) => setMaintCategory(e.target.value as MaintenanceCategory)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {['Plumbing', 'Electrical', 'WiFi/Internet', 'Appliance', 'Housekeeping', 'Security'].map(
                        (c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Priority
                    </label>
                    <select
                      value={maintPriority}
                      onChange={(e) => setMaintPriority(e.target.value as 'Normal' | 'Urgent')}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                    >
                      <option value="Normal">Normal</option>
                      <option value="Urgent">Urgent</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Issue Description
                  </label>
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    maxLength={FIELD_LIMITS.MAINTENANCE_DESC_MAX}
                    placeholder="Describe the issue clearly for automatic dispatch to your landlord..."
                    value={maintDesc}
                    onChange={(e) => setMaintDesc(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingMaint || !isOnline}
                  className="w-full py-2.5 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 disabled:opacity-50"
                >
                  {submittingMaint ? 'Dispatching Ticket...' : 'Submit Maintenance Ticket'}
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Ticket Tracker
            </h3>
            {maintenanceRequests.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No maintenance tickets logged yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {maintenanceRequests.map((req) => (
                  <div key={req.id} className="py-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {req.category} · {req.roomTitle}
                      </span>
                      <span
                        className={`font-semibold ${
                          req.status === 'resolved'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : req.status === 'in_progress'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {req.status.replace('_', ' ').toUpperCase()} ({req.priority})
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{req.description}</p>
                    {req.ownerNote && (
                      <p className="text-[11px] text-teal-700 dark:text-teal-400">
                        Owner Update: {req.ownerNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Secure Lease & Legal Document Vault */}
      {subTab === 'vault' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Upload className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              Upload Legal Document to Cloud &amp; Offline Vault
            </h3>

            {activeBookings.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Create or accept a booking first to attach lease agreements and police verification records.
              </p>
            ) : (
              <form onSubmit={(e) => void handleDocSubmit(e)} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Linked Property Lease
                  </label>
                  <select
                    value={selectedDocBooking?.id || ''}
                    onChange={(e) => setDocBookingId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {activeBookings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.roomTitle}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Document Type
                    </label>
                    <select
                      value={docType}
                      onChange={(e) => setDocType(e.target.value as DocType)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                    >
                      <option value="Lease Agreement">Lease Agreement</option>
                      <option value="Police Verification">Police Verification</option>
                      <option value="Society NOC">Society NOC</option>
                      <option value="ID Proof">ID Proof</option>
                      <option value="Rent Receipt">Rent Receipt</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Expiry / Renewal Date
                    </label>
                    <input
                      type="date"
                      value={docExpiry}
                      onChange={(e) => setDocExpiry(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Document Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    placeholder="e.g. Police Verification NOC 2026"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Attach File (Optional) or Paste Terms Summary
                  </label>
                  <input
                    type="file"
                    onChange={handleDocFileInput}
                    className="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 dark:file:bg-slate-800 file:px-3 file:py-1.5 file:text-xs file:font-medium"
                  />
                </div>

                <textarea
                  rows={3}
                  maxLength={FIELD_LIMITS.DOC_CONTENT_MAX}
                  placeholder="Agreement clauses or summary stored securely for offline viewing..."
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />

                <button
                  type="submit"
                  disabled={uploadingDoc || !isOnline}
                  className="w-full py-2.5 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 disabled:opacity-50"
                >
                  {uploadingDoc ? 'Encrypting & Syncing...' : 'Store Document Securely'}
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Stored Lease Agreements &amp; Legal Records
              </h3>
              <span className="text-xs text-teal-700 dark:text-teal-400 font-medium">
                Available Offline
              </span>
            </div>

            {documents.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No legal documents stored yet. Booking a room automatically generates a Leave &amp; License Agreement here.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {documents.map((docItem) => (
                  <div
                    key={docItem.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {docItem.title}
                        </p>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {docItem.docType} · {docItem.roomTitle} · {docItem.fileSizeLabel} · Exp:{' '}
                        <span className="font-mono tabular-nums">{docItem.expiryDate}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(docItem)}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadDocumentOffline(docItem)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-teal-600 text-white hover:opacity-90"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Save
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Comprehensive Historical Rental Search */}
      {subTab === 'history' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Historical Rental &amp; Payment Search
            </h3>
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search month, UPI ref, property, or area..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Transaction Ref</th>
                  <th className="py-2.5 pr-4 font-medium">Property</th>
                  <th className="py-2.5 pr-4 font-medium">Period / Type</th>
                  <th className="py-2.5 pr-4 font-medium">Method</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Amount</th>
                  <th className="py-2.5 text-right font-medium">HRA Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {historyItems.filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      No matching payment records found.
                    </td>
                  </tr>
                ) : (
                  historyItems.filteredPayments.map((pay) => (
                    <tr key={pay.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {pay.transactionRef}
                      </td>
                      <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">
                        {pay.roomTitle}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">
                        {pay.monthLabel} · {pay.paymentType === 'booking_deposit' ? 'Deposit + Rent' : 'Monthly Rent'}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">
                        {pay.paymentMethod}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        ₹{pay.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeletePaymentId(null);
                              setReceiptPayment(pay);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#00897B] text-[11px] font-semibold text-[#00897B] dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30"
                          >
                            <ReceiptText className="w-3 h-3" />
                            Receipt
                          </button>
                          {confirmDeletePaymentId === pay.id ? (
                            <>
                              <button
                                type="button"
                                disabled={deletingPaymentId === pay.id}
                                onClick={async () => {
                                  setDeletingPaymentId(pay.id);
                                  try {
                                    await onDeletePayment(pay.id);
                                    setConfirmDeletePaymentId(null);
                                  } finally {
                                    setDeletingPaymentId(null);
                                  }
                                }}
                                className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 disabled:opacity-50"
                              >
                                {deletingPaymentId === pay.id ? '...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                disabled={deletingPaymentId === pay.id}
                                onClick={() => setConfirmDeletePaymentId(null)}
                                className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={!isOnline}
                              onClick={() => setConfirmDeletePaymentId(pay.id)}
                              title="Delete receipt"
                              aria-label="Delete receipt"
                              className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {historyItems.filteredBookings.length > 0 && (
            <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Lease Records ({historyItems.filteredBookings.length})
              </p>
              <div className="space-y-2 text-xs">
                {historyItems.filteredBookings.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-slate-100 dark:border-slate-800"
                  >
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {b.roomTitle} ({b.area})
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {b.moveInDate} → {b.leaseEndDate} · {b.status.toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Rent Payment Checkout Modal */}
      {payingBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={(e) => void handlePaySubmit(e)}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Verified Monthly Rent Payment
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {payingBooking.roomTitle} · Owner: {payingBooking.ownerName}
            </p>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Billing Month
              </label>
              <input
                type="text"
                required
                value={monthLabel}
                onChange={(e) => setMonthLabel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Payment Method
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['UPI', 'Card', 'NetBanking'] as PaymentMethod[]).map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`py-2 text-xs font-medium rounded-lg border ${
                      paymentMethod === method
                        ? 'border-teal-600 bg-teal-600 text-white'
                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-center justify-between text-sm">
              <span className="text-slate-600 dark:text-slate-300">Total Rent Payable</span>
              <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                ₹{payingBooking.monthlyRent.toLocaleString('en-IN')}
              </span>
            </div>

            {gatewayConfigured ? (
              <p className="text-[11px] text-teal-700 dark:text-teal-400 bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 rounded-lg px-3 py-2">
                Razorpay Secure Checkout enabled for UPI, Cards &amp; NetBanking.
              </p>
            ) : (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  UPI / Bank Reference ID (Optional)
                </label>
                <input
                  type="text"
                  maxLength={64}
                  placeholder="e.g. UPI Ref / Bank Txn ID"
                  value={manualPayRef}
                  onChange={(e) => setManualPayRef(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Online gateway checkout opens automatically once Razorpay server keys are configured.
                </p>
              </div>
            )}

            {payError && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">{payError}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayingBooking(null)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={processingPay}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                {processingPay
                  ? 'Processing...'
                  : gatewayConfigured
                  ? `Pay ₹${payingBooking.monthlyRent.toLocaleString('en-IN')} via Razorpay`
                  : 'Complete Payment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Document Viewer Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">
                  {previewDoc.docType} · Offline Vault Ready
                </p>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {previewDoc.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              >
                Close
              </button>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto">
              {previewDoc.contentSummary}
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Expiry: {previewDoc.expiryDate}</span>
              <button
                type="button"
                onClick={() => downloadDocumentOffline(previewDoc)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 text-white font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                Download Copy
              </button>
            </div>
          </div>
        </div>
      )}

      {receiptPayment && (
        <RentReceiptModal
          key={receiptPayment.id}
          payment={receiptPayment}
          booking={bookings.find((b) => b.id === receiptPayment.bookingId)}
          roomAddress={rooms.find((r) => r.id === receiptPayment.roomId)?.address}
          defaultTenantName={userProfile?.displayName || 'Verified Tenant'}
          onClose={() => setReceiptPayment(null)}
          onDeleteReceipt={async (pay) => {
            await onDeletePayment(pay.id);
            setReceiptPayment(null);
          }}
        />
      )}
    </div>
  );
};
