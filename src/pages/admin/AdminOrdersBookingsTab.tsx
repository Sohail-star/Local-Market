import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Eye,
  MapPin,
  Package,
  Search,
  ShoppingCart,
  Wrench,
  X,
} from 'lucide-react';
import {
  AdminBookingRow,
  AdminOrderRow,
  apiUpdateAdminBookingStatus,
  apiUpdateAdminOrderStatus,
} from '../../services/adminControlApi';

interface AdminOrdersBookingsTabProps {
  mode: 'orders' | 'bookings';
  orders: AdminOrderRow[];
  bookings: AdminBookingRow[];
  canManage: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

const orderBadgeClass = (status: string) => {
  switch (status) {
    case 'DELIVERED':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'DISPATCHED':
      return 'bg-blue-50 text-blue-800 border-blue-200';
    case 'CANCELLED':
      return 'bg-red-50 text-red-800 border-red-200';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
};

const bookingBadgeClass = (status: string) => {
  switch (status) {
    case 'COMPLETED':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'ACCEPTED':
      return 'bg-blue-50 text-blue-800 border-blue-200';
    case 'REJECTED':
    case 'CANCELLED':
      return 'bg-red-50 text-red-800 border-red-200';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
};

export const AdminOrdersBookingsTab: React.FC<AdminOrdersBookingsTabProps> = ({
  mode,
  orders,
  bookings,
  canManage,
  onRefresh,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [selectedOrder, setSelectedOrder] = useState<AdminOrderRow | null>(null);
  const [nextOrderStatus, setNextOrderStatus] =
    useState<AdminOrderRow['status']>('CONFIRMED_PREPARING_DISPATCH');
  const [orderNote, setOrderNote] = useState('');
  const [savingOrder, setSavingOrder] = useState(false);

  const [selectedBooking, setSelectedBooking] = useState<AdminBookingRow | null>(null);
  const [nextBookingStatus, setNextBookingStatus] =
    useState<AdminBookingRow['status']>('PENDING');
  const [bookingNote, setBookingNote] = useState('');
  const [savingBooking, setSavingBooking] = useState(false);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (dateFrom && new Date(o.createdAt) < new Date(dateFrom)) return false;
      if (dateTo && new Date(o.createdAt) > new Date(`${dateTo}T23:59:59.999Z`)) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.recipientName.toLowerCase().includes(q) ||
        o.buyer.fullName.toLowerCase().includes(q) ||
        o.buyer.email.toLowerCase().includes(q) ||
        o.shippingCity.toLowerCase().includes(q)
      );
    });
  }, [orders, search, statusFilter, dateFrom, dateTo]);

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (dateFrom && new Date(b.scheduledDate) < new Date(dateFrom)) return false;
      if (dateTo && new Date(b.scheduledDate) > new Date(`${dateTo}T23:59:59.999Z`)) return false;
      if (!q) return true;
      return (
        b.bookingNumber.toLowerCase().includes(q) ||
        b.serviceTitleSnapshot.toLowerCase().includes(q) ||
        b.customerNameSnapshot.toLowerCase().includes(q) ||
        b.providerNameSnapshot.toLowerCase().includes(q) ||
        b.city.toLowerCase().includes(q)
      );
    });
  }, [bookings, search, statusFilter, dateFrom, dateTo]);

  const handleOrderUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    if (orderNote.trim().length < 3) {
      onNotify('error', 'Please enter a brief administrative intervention note (min 3 characters).');
      return;
    }
    setSavingOrder(true);
    try {
      const msg = await apiUpdateAdminOrderStatus(
        selectedOrder.id,
        nextOrderStatus,
        orderNote.trim()
      );
      onNotify('success', msg);
      setSelectedOrder(null);
      setOrderNote('');
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update order status.');
    } finally {
      setSavingOrder(false);
    }
  };

  const handleBookingUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooking) return;
    if (bookingNote.trim().length < 3) {
      onNotify('error', 'Please enter an administrative decision note (min 3 characters).');
      return;
    }
    setSavingBooking(true);
    try {
      const msg = await apiUpdateAdminBookingStatus(
        selectedBooking.id,
        nextBookingStatus,
        bookingNote.trim()
      );
      onNotify('success', msg);
      setSelectedBooking(null);
      setBookingNote('');
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update booking status.');
    } finally {
      setSavingBooking(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-[#EADBC2] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8C7055] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              mode === 'orders'
                ? 'Search by Order ID, buyer, recipient, or city...'
                : 'Search by Booking ID, service, customer, or provider...'
            }
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#D8C5A5] bg-[#FFFDF8] text-xs text-[#382619]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white font-semibold text-[#382619]"
          >
            <option value="ALL">All Statuses</option>
            {mode === 'orders' ? (
              <>
                <option value="CONFIRMED_PREPARING_DISPATCH">Preparing Dispatch</option>
                <option value="DISPATCHED">Dispatched</option>
                <option value="DELIVERED">Delivered</option>
                <option value="CANCELLED">Cancelled</option>
              </>
            ) : (
              <>
                <option value="PENDING">Pending</option>
                <option value="ACCEPTED">Accepted</option>
                <option value="COMPLETED">Completed</option>
                <option value="REJECTED">Rejected</option>
                <option value="CANCELLED">Cancelled</option>
              </>
            )}
          </select>

          <div className="inline-flex items-center gap-1.5">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-[#D8C5A5] bg-white text-xs font-mono"
              aria-label="Date from"
            />
            <span className="text-[#8C7055]">to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-[#D8C5A5] bg-white text-xs font-mono"
              aria-label="Date to"
            />
          </div>
        </div>
      </div>

      {/* ORDERS TABLE */}
      {mode === 'orders' && (
        <div className="bg-white rounded-xl border border-[#EADBC2] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#F0E3CC] flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#382619] inline-flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-[#593B2A]" />
              <span>Platform Orders ({filteredOrders.length})</span>
            </h3>
            <span className="text-[11px] text-[#6F5643]">
              All administrative interventions are logged in AdminAuditLog.
            </span>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="p-10 text-center space-y-1.5">
              <Package className="w-8 h-8 text-[#C8B290] mx-auto" />
              <p className="text-xs font-bold text-[#382619]">No marketplace orders found</p>
              <p className="text-[11px] text-[#6F5643]">
                Real buyer orders placed through LocalMarket checkout will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FFF9ED] border-b border-[#EADBC2] text-[11px] font-extrabold text-[#593B2A]">
                    <th className="py-2.5 px-4">Order # / Date</th>
                    <th className="py-2.5 px-3">Buyer &amp; Shipping</th>
                    <th className="py-2.5 px-3">Items &amp; Payment</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E3CC]">
                  {filteredOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-[#FFFDF8]">
                      <td className="py-3 px-4">
                        <p className="font-mono font-extrabold text-[#382619]">{o.orderNumber}</p>
                        <p className="text-[10px] font-mono text-[#8C7055]">
                          {new Date(o.createdAt).toLocaleString()}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-bold text-[#382619]">{o.buyer.fullName}</p>
                        <p className="text-[11px] text-[#6F5643] inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {o.shippingCity}, {o.shippingProvince}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-[#382619]">
                          {o.items.length} item(s) · {o.paymentMethod.replace(/_/g, ' ')}
                        </p>
                        <p className="text-[11px] text-[#6F5643] truncate max-w-[220px]">
                          {o.items.map((it) => `${it.quantity}× ${it.productTitleSnapshot}`).join(', ')}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-extrabold text-[#382619] tabular-nums">
                        PKR {o.total.toLocaleString('en-PK')}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${orderBadgeClass(
                            o.status
                          )}`}
                        >
                          {o.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOrder(o);
                            setNextOrderStatus(o.status);
                            setOrderNote('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#EADBC2] hover:bg-[#FFF4D6] text-[#593B2A] font-bold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Inspect</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SERVICE BOOKINGS TABLE */}
      {mode === 'bookings' && (
        <div className="bg-white rounded-xl border border-[#EADBC2] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#F0E3CC] flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-[#382619] inline-flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#593B2A]" />
              <span>Service Bookings ({filteredBookings.length})</span>
            </h3>
            <span className="text-[11px] text-[#6F5643]">
              Monitor scheduled appointments and record administrative resolutions.
            </span>
          </div>

          {filteredBookings.length === 0 ? (
            <div className="p-10 text-center space-y-1.5">
              <Calendar className="w-8 h-8 text-[#C8B290] mx-auto" />
              <p className="text-xs font-bold text-[#382619]">No service bookings found</p>
              <p className="text-[11px] text-[#6F5643]">
                Real customer service bookings submitted on LocalMarket will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FFF9ED] border-b border-[#EADBC2] text-[11px] font-extrabold text-[#593B2A]">
                    <th className="py-2.5 px-4">Booking #</th>
                    <th className="py-2.5 px-3">Service &amp; Provider</th>
                    <th className="py-2.5 px-3">Customer &amp; Area</th>
                    <th className="py-2.5 px-3">Schedule</th>
                    <th className="py-2.5 px-3 text-right">Quoted</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E3CC]">
                  {filteredBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-[#FFFDF8]">
                      <td className="py-3 px-4 font-mono font-extrabold text-[#382619]">
                        {b.bookingNumber}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-bold text-[#382619]">{b.serviceTitleSnapshot}</p>
                        <p className="text-[11px] text-[#6F5643]">Provider: {b.providerNameSnapshot}</p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-[#382619]">{b.customerNameSnapshot}</p>
                        <p className="text-[11px] text-[#6F5643]">
                          {b.neighborhood}, {b.city}
                        </p>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-[#382619]">
                        <p>{new Date(b.scheduledDate).toLocaleDateString()}</p>
                        <p className="text-[#6F5643]">{b.timeSlot}</p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-extrabold text-[#382619] tabular-nums">
                        PKR {b.quotedPrice.toLocaleString('en-PK')}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${bookingBadgeClass(
                            b.status
                          )}`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBooking(b);
                            setNextBookingStatus(b.status);
                            setBookingNote('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#EADBC2] hover:bg-[#FFF4D6] text-[#593B2A] font-bold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Inspect</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Order Detail & Intervention Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EADBC2] w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 bg-[#593B2A] text-white flex items-center justify-between">
              <div>
                <h3 className="font-mono text-sm font-extrabold">{selectedOrder.orderNumber}</h3>
                <p className="text-[11px] text-[#EADBC2]">
                  Placed {new Date(selectedOrder.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[#EADBC2] bg-[#FFFDF8] p-3.5">
                <div>
                  <p className="text-[#6F5643]">Buyer</p>
                  <p className="font-bold text-[#382619]">{selectedOrder.buyer.fullName}</p>
                  <p className="text-[11px] text-[#6F5643]">{selectedOrder.buyer.email}</p>
                </div>
                <div>
                  <p className="text-[#6F5643]">Delivery Address</p>
                  <p className="font-bold text-[#382619]">
                    {selectedOrder.recipientName} ({selectedOrder.recipientPhone})
                  </p>
                  <p className="text-[11px] text-[#6F5643]">
                    {selectedOrder.shippingAddress}, {selectedOrder.shippingCity},{' '}
                    {selectedOrder.shippingProvince}
                  </p>
                </div>
                <div>
                  <p className="text-[#6F5643]">Payment Method</p>
                  <p className="font-bold text-[#382619]">
                    {selectedOrder.paymentMethod.replace(/_/g, ' ')}
                    {selectedOrder.paymentReference ? ` (${selectedOrder.paymentReference})` : ''}
                  </p>
                </div>
                <div>
                  <p className="text-[#6F5643]">Total (Subtotal + Delivery)</p>
                  <p className="font-mono font-extrabold text-[#382619]">
                    PKR {selectedOrder.total.toLocaleString('en-PK')} (
                    {selectedOrder.subtotal.toLocaleString('en-PK')} +{' '}
                    {selectedOrder.deliveryFee.toLocaleString('en-PK')})
                  </p>
                </div>
              </div>

              <div>
                <h4 className="font-extrabold text-[#382619] mb-2">Order Items &amp; Sellers</h4>
                <div className="space-y-1.5">
                  {selectedOrder.items.map((it) => (
                    <div
                      key={it.id}
                      className="rounded-lg border border-[#EADBC2] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-bold text-[#382619]">
                          {it.quantity}× {it.productTitleSnapshot}
                        </p>
                        <p className="text-[11px] text-[#6F5643]">
                          Seller: {it.seller ? `${it.seller.fullName} (${it.seller.email})` : 'Unassigned'}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-[#382619] tabular-nums">
                        PKR {it.lineTotal.toLocaleString('en-PK')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {selectedOrder.notes && (
                <div className="rounded-lg border border-[#EADBC2] bg-[#FFF9ED] p-3 whitespace-pre-wrap">
                  <p className="font-bold text-[#593B2A] mb-1">Order &amp; Intervention Notes</p>
                  <p className="text-[#382619]">{selectedOrder.notes}</p>
                </div>
              )}

              {canManage && (
                <form
                  onSubmit={handleOrderUpdate}
                  className="rounded-xl border border-[#EADBC2] p-3.5 space-y-2.5 bg-[#FFFDF8]"
                >
                  <p className="font-extrabold text-[#382619]">
                    Administrative Status Intervention (Audited)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      value={nextOrderStatus}
                      onChange={(e) =>
                        setNextOrderStatus(e.target.value as AdminOrderRow['status'])
                      }
                      className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white font-semibold"
                    >
                      <option value="CONFIRMED_PREPARING_DISPATCH">
                        CONFIRMED PREPARING DISPATCH
                      </option>
                      <option value="DISPATCHED">DISPATCHED</option>
                      <option value="DELIVERED">DELIVERED</option>
                      <option value="CANCELLED">CANCELLED</option>
                    </select>
                    <input
                      type="text"
                      required
                      value={orderNote}
                      onChange={(e) => setOrderNote(e.target.value)}
                      placeholder="Mandatory admin intervention reason..."
                      className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingOrder}
                      className="px-4 py-2 rounded-lg bg-[#593B2A] text-[#F5B82E] font-extrabold cursor-pointer disabled:opacity-60"
                    >
                      {savingOrder ? 'Updating...' : 'Record Order Update'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Booking Detail & Intervention Modal */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EADBC2] w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 bg-[#593B2A] text-white flex items-center justify-between">
              <div>
                <h3 className="font-mono text-sm font-extrabold">
                  {selectedBooking.bookingNumber}
                </h3>
                <p className="text-[11px] text-[#EADBC2]">
                  {selectedBooking.serviceTitleSnapshot}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[#EADBC2] bg-[#FFFDF8] p-3.5">
                <div>
                  <p className="text-[#6F5643]">Customer</p>
                  <p className="font-bold text-[#382619]">{selectedBooking.customerNameSnapshot}</p>
                  <p className="font-mono text-[11px] text-[#6F5643]">
                    {selectedBooking.customerPhoneSnapshot} · {selectedBooking.customer.email}
                  </p>
                </div>
                <div>
                  <p className="text-[#6F5643]">Service Provider</p>
                  <p className="font-bold text-[#382619]">{selectedBooking.providerNameSnapshot}</p>
                  <p className="text-[11px] text-[#6F5643]">{selectedBooking.provider.email}</p>
                </div>
                <div>
                  <p className="text-[#6F5643]">Scheduled Date &amp; Slot</p>
                  <p className="font-mono font-bold text-[#382619]">
                    {new Date(selectedBooking.scheduledDate).toLocaleDateString()} ·{' '}
                    {selectedBooking.timeSlot}
                  </p>
                </div>
                <div>
                  <p className="text-[#6F5643]">Service Location &amp; Quote</p>
                  <p className="font-bold text-[#382619]">
                    {selectedBooking.neighborhood}, {selectedBooking.city} · PKR{' '}
                    {selectedBooking.quotedPrice.toLocaleString('en-PK')}
                  </p>
                </div>
              </div>

              {(selectedBooking.notes || selectedBooking.providerResponseNote) && (
                <div className="rounded-lg border border-[#EADBC2] bg-[#FFF9ED] p-3 space-y-2 whitespace-pre-wrap">
                  {selectedBooking.notes && (
                    <div>
                      <p className="font-bold text-[#593B2A]">Customer Notes</p>
                      <p className="text-[#382619]">{selectedBooking.notes}</p>
                    </div>
                  )}
                  {selectedBooking.providerResponseNote && (
                    <div>
                      <p className="font-bold text-[#593B2A]">Provider / Admin Notes</p>
                      <p className="text-[#382619]">{selectedBooking.providerResponseNote}</p>
                    </div>
                  )}
                </div>
              )}

              {canManage && (
                <form
                  onSubmit={handleBookingUpdate}
                  className="rounded-xl border border-[#EADBC2] p-3.5 space-y-2.5 bg-[#FFFDF8]"
                >
                  <p className="font-extrabold text-[#382619]">
                    Administrative Decision (Audited)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      value={nextBookingStatus}
                      onChange={(e) =>
                        setNextBookingStatus(e.target.value as AdminBookingRow['status'])
                      }
                      className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white font-semibold"
                    >
                      <option value="PENDING">PENDING</option>
                      <option value="ACCEPTED">ACCEPTED</option>
                      <option value="COMPLETED">COMPLETED</option>
                      <option value="REJECTED">REJECTED</option>
                      <option value="CANCELLED">CANCELLED</option>
                    </select>
                    <input
                      type="text"
                      required
                      value={bookingNote}
                      onChange={(e) => setBookingNote(e.target.value)}
                      placeholder="Mandatory administrative note..."
                      className="px-3 py-2 rounded-lg border border-[#D8C5A5] bg-white"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingBooking}
                      className="px-4 py-2 rounded-lg bg-[#593B2A] text-[#F5B82E] font-extrabold cursor-pointer disabled:opacity-60"
                    >
                      {savingBooking ? 'Updating...' : 'Record Booking Decision'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
