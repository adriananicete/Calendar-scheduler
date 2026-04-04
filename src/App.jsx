/**
 * ═══════════════════════════════════════════════════════════════
 * Angelo's Cove Resort — Client Booking Calendar
 * ═══════════════════════════════════════════════════════════════
 * 
 * CLIENT/USER-facing reservation app.
 * 
 * REMOVED:
 *   - Booking Status (confirmed/pending/cancelled) — removed entirely
 *   - Drag-and-drop — premium plugin, not needed for client-facing
 *   - Check-in/check-out time — replaced by Tour Type
 *   - Old payment options — simplified to Down Payment / Fully Paid
 * 
 * FEATURES:
 *   - Click date to book
 *   - Click booking to view/edit/delete
 *   - Tour Type: Morning Tour, Night Tour, Overnight
 *   - Double-booking validation (same room + overlapping dates)
 *   - Default view = Month Grid
 * ═══════════════════════════════════════════════════════════════
 */

import { useState, useCallback, useRef } from 'react'

/* ── Schedule-X Imports ── */
import { useCalendarApp, ScheduleXCalendar } from '@schedule-x/react'
import {
  createViewDay,
  createViewWeek,
  createViewMonthGrid,
  createViewMonthAgenda,
} from '@schedule-x/calendar'
import { createEventsServicePlugin } from '@schedule-x/events-service'
import { createEventModalPlugin } from '@schedule-x/event-modal'

/* ── Temporal polyfill (required by Schedule-X v3+) ── */
import 'temporal-polyfill/global'

/* ── Styles ── */
import '@schedule-x/theme-default/dist/index.css'
import './App.css'


/* ═══════════════════════════════════════════
   CONSTANTS
   ═══════════════════════════════════════════ */

/** Available room/unit types */
const ROOM_TYPES = [
  'Deluxe Villa',
  'Ocean Suite',
  'Garden Cottage',
  'Pool Cabana',
  'Presidential Suite',
  'Beach Bungalow',
]

/**
 * TOUR TYPES — replaces check-in/check-out time.
 * Each has a label and time description.
 */
const TOUR_TYPES = [
  { value: 'morning', label: 'Morning Tour', desc: '7:00 AM – 5:00 PM' },
  { value: 'night', label: 'Night Tour', desc: '5:00 PM – 12:00 MN' },
  { value: 'overnight', label: 'Overnight', desc: '2:00 PM – 12:00 NN next day' },
]

/**
 * PAYMENT STATUS — 2 options only:
 *   - "Down Payment" = deposit paid
 *   - "Fully Paid"   = complete payment
 */
const PAYMENT_OPTIONS = [
  { value: 'downpayment', label: 'Down Payment' },
  { value: 'paid', label: 'Fully Paid' },
]


/* ═══════════════════════════════════════════
   UTILITY FUNCTIONS
   ═══════════════════════════════════════════ */

/** Generate a unique booking ID */
function generateId() {
  return 'bk-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7)
}

/**
 * DOUBLE-BOOKING VALIDATION
 * 
 * Checks if the same room already has an overlapping booking.
 * 
 * @param {Array}  bookings  - All current bookings
 * @param {string} roomType  - Room being booked
 * @param {string} checkIn   - Start date YYYY-MM-DD
 * @param {string} checkOut  - End date YYYY-MM-DD
 * @param {string} excludeId - Skip this ID (when editing)
 * @returns {Object|null}    - Conflicting booking or null
 */
function findConflict(bookings, roomType, checkIn, checkOut, excludeId = null) {
  const newStart = new Date(checkIn)
  const newEnd = new Date(checkOut)

  return bookings.find((b) => {
    if (b.id === excludeId) return false       // Skip self when editing
    if (b.roomType !== roomType) return false   // Different room = no conflict

    const bStart = new Date(b.checkIn)
    const bEnd = new Date(b.checkOut)

    // Overlap: new starts before existing ends AND new ends after existing starts
    return newStart < bEnd && newEnd > bStart
  }) || null
}


/* ═══════════════════════════════════════════
   BOOKING FORM MODAL
   ═══════════════════════════════════════════
   Form for creating or editing a reservation.
*/
function BookingForm({ initialDate, booking, onSave, onCancel, onDelete, bookings, excludeId }) {
  const isEditing = !!booking
  const [conflict, setConflict] = useState(null)

  // Initialize form state
  const [form, setForm] = useState(() => {
    if (booking) {
      return {
        guestName: booking.guestName || '',
        contact: booking.contact || '',
        email: booking.email || '',
        roomType: booking.roomType || ROOM_TYPES[0],
        checkIn: booking.checkIn || '',
        checkOut: booking.checkOut || '',
        tourType: booking.tourType || 'morning',
        notes: booking.notes || '',
        pax_adults: booking.pax_adults || 1,
        pax_children: booking.pax_children || 0,
        amount: booking.amount || '',
        paymentStatus: booking.paymentStatus || 'downpayment',
      }
    }
    const dateStr = initialDate || new Date().toISOString().split('T')[0]
    const nextDay = new Date(dateStr)
    nextDay.setDate(nextDay.getDate() + 1)
    const checkOutStr = nextDay.toISOString().split('T')[0]
    return {
      guestName: '', contact: '', email: '', roomType: ROOM_TYPES[0],
      checkIn: dateStr, checkOut: checkOutStr, tourType: 'morning',
      notes: '', pax_adults: 1, pax_children: 0,
      amount: '', paymentStatus: 'downpayment',
    }
  })

  /** Update field + live conflict check on room/date changes */
  const set = (field) => (e) => {
    const newForm = { ...form, [field]: e.target.value }
    setForm(newForm)
    if (['roomType', 'checkIn', 'checkOut'].includes(field) && newForm.checkIn && newForm.checkOut) {
      setConflict(findConflict(bookings, newForm.roomType, newForm.checkIn, newForm.checkOut, excludeId))
    }
  }

  /** Validate and save */
  const handleSubmit = () => {
    if (!form.guestName.trim() || !form.checkIn || !form.checkOut || !form.contact.trim()) {
      alert('Please fill in all required fields (Name, Contact, Check-in, Check-out)')
      return
    }
    const c = findConflict(bookings, form.roomType, form.checkIn, form.checkOut, excludeId)
    if (c) { setConflict(c); return }
    onSave(form)
  }

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal-container" onClick={(e) => e.stopPropagation()}>

        {/* ── Header ── */}
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              {isEditing ? 'Edit Reservation' : 'Book Your Stay'}
            </h2>
            <p className="modal-subtitle">
              {isEditing ? `Editing: ${booking.guestName}` : `Selected date: ${form.checkIn}`}
            </p>
          </div>
          <button className="modal-close" onClick={onCancel}>✕</button>
        </div>

        {/* ── Body ── */}
        <div className="modal-body">

          {/* ─── Your Information ─── */}
          <div className="form-section">
            <h3 className="section-label">Your Information</h3>
            <div className="form-grid-2">
              <div className="field">
                <label>Full Name <span className="req">*</span></label>
                <input value={form.guestName} onChange={set('guestName')} placeholder="Juan Dela Cruz" />
              </div>
              <div className="field">
                <label>Contact Number <span className="req">*</span></label>
                <input value={form.contact} onChange={set('contact')} placeholder="+63 9XX XXX XXXX" />
              </div>
            </div>
            <div className="field">
              <label>Email Address</label>
              <input type="email" value={form.email} onChange={set('email')} placeholder="your@email.com" />
            </div>
          </div>

          {/* ─── Booking Details ─── */}
          <div className="form-section">
            <h3 className="section-label">Booking Details</h3>
            <div className="form-grid-2">
              <div className="field">
                <label>Check-in Date <span className="req">*</span></label>
                <input type="date" value={form.checkIn} onChange={set('checkIn')} />
              </div>
              <div className="field">
                <label>Check-out Date <span className="req">*</span></label>
                <input type="date" value={form.checkOut} onChange={set('checkOut')} />
              </div>
            </div>
            {/* Tour Type + Room */}
            <div className="form-grid-2">
              <div className="field">
                <label>Tour Type</label>
                <select value={form.tourType} onChange={set('tourType')}>
                  {TOUR_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label} ({t.desc})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Room / Unit</label>
                <select value={form.roomType} onChange={set('roomType')}>
                  {ROOM_TYPES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
            </div>
          </div>

          {/* ─── Double Booking Warning ─── */}
          {conflict && (
            <div className="conflict-warning">
              <div className="conflict-icon">⚠️</div>
              <div>
                <strong>This room is not available!</strong>
                <p>
                  <span className="conflict-room">{conflict.roomType}</span> is
                  already booked by <strong>{conflict.guestName}</strong> from{' '}
                  {conflict.checkIn} to {conflict.checkOut}. Please choose a
                  different room or adjust your dates.
                </p>
              </div>
            </div>
          )}

          {/* ─── Guests & Payment ─── */}
          <div className="form-section">
            <h3 className="section-label">Guests & Payment</h3>
            <div className="form-grid-4">
              <div className="field">
                <label>Adults</label>
                <input type="number" min="1" max="50" value={form.pax_adults} onChange={set('pax_adults')} />
              </div>
              <div className="field">
                <label>Children</label>
                <input type="number" min="0" max="50" value={form.pax_children} onChange={set('pax_children')} />
              </div>
              <div className="field">
                <label>Amount (₱)</label>
                <input type="number" min="0" value={form.amount} onChange={set('amount')} placeholder="0.00" />
              </div>
              {/* Payment: Down Payment or Fully Paid only */}
              <div className="field">
                <label>Payment</label>
                <select value={form.paymentStatus} onChange={set('paymentStatus')}>
                  {PAYMENT_OPTIONS.map((p) => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* ─── Notes ─── */}
          <div className="form-section">
            <div className="field">
              <label>Special Requests / Notes</label>
              <textarea rows={3} value={form.notes} onChange={set('notes')}
                placeholder="Any special requests, celebrations, dietary needs, extra beds, etc." />
            </div>
          </div>
        </div>

        {/* ── Footer ── */}
        <div className="modal-footer">
          {isEditing && (
            <button className="btn btn-danger" onClick={() => onDelete(booking.id)}>Delete</button>
          )}
          <div className="footer-right">
            <button className="btn btn-ghost" onClick={onCancel}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSubmit}>
              {isEditing ? 'Update Reservation' : 'Confirm Booking'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}


/* ═══════════════════════════════════════════
   BOOKING DETAIL MODAL
   ═══════════════════════════════════════════
   Read-only view when clicking an existing booking.
*/
function BookingDetailModal({ booking, onEdit, onClose, onDelete }) {
  const tourInfo = TOUR_TYPES.find((t) => t.value === booking.tourType)

  // Calculate nights
  const nights = (() => {
    try {
      const a = new Date(booking.checkIn), b = new Date(booking.checkOut)
      return Math.max(1, Math.round((b - a) / 86400000))
    } catch { return 1 }
  })()

  const paymentLabel = booking.paymentStatus === 'paid' ? 'Fully Paid' : 'Down Payment'

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container detail-modal" onClick={(e) => e.stopPropagation()}>

        {/* ── Guest name ── */}
        <div className="detail-top">
          <div className="detail-avatar">
            {booking.guestName?.[0]?.toUpperCase() || '?'}
          </div>
          <div className="detail-top-info">
            <h2>{booking.guestName}</h2>
            <span className="badge-room">{booking.roomType}</span>
          </div>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        {/* ── Details grid ── */}
        <div className="detail-grid">
          <DItem icon="🏨" label="Room / Unit" val={booking.roomType} />
          <DItem icon="🌙" label="Duration" val={`${nights} night${nights > 1 ? 's' : ''}`} />
          <DItem icon="📅" label="Check-in" val={booking.checkIn} />
          <DItem icon="📅" label="Check-out" val={booking.checkOut} />
          <DItem icon="🕐" label="Tour Type"
            val={tourInfo ? `${tourInfo.label} (${tourInfo.desc})` : booking.tourType || '—'} />
          <DItem icon="👤" label="Adults" val={booking.pax_adults || 1} />
          <DItem icon="👶" label="Children" val={booking.pax_children || 0} />
          <DItem icon="📞" label="Contact" val={booking.contact} />
          <DItem icon="📧" label="Email" val={booking.email || '—'} />
          <DItem icon="💰" label="Amount"
            val={booking.amount ? `₱${Number(booking.amount).toLocaleString()}` : '—'} />
          <DItem icon="💳" label="Payment" val={paymentLabel} />
        </div>

        {/* ── Notes ── */}
        {booking.notes && (
          <div className="detail-notes">
            <span className="detail-notes-label">📝 Special Requests</span>
            <p>{booking.notes}</p>
          </div>
        )}

        {/* ── Actions ── */}
        <div className="modal-footer">
          <button className="btn btn-danger" onClick={() => onDelete(booking.id)}>Delete</button>
          <div className="footer-right">
            <button className="btn btn-ghost" onClick={onClose}>Close</button>
            <button className="btn btn-primary" onClick={() => onEdit(booking)}>Edit</button>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Reusable detail row */
function DItem({ icon, label, val }) {
  return (
    <div className="d-item">
      <span className="d-icon">{icon}</span>
      <div>
        <span className="d-label">{label}</span>
        <span className="d-value">{val}</span>
      </div>
    </div>
  )
}


/* ═══════════════════════════════════════════
   SAMPLE DATA
   ═══════════════════════════════════════════
   No more status field. Uses tourType and
   simplified paymentStatus.
*/
const INITIAL_BOOKINGS = [
  {
    id: 'bk-1',
    guestName: 'Maria Santos',
    contact: '+63 917 123 4567',
    email: 'maria@email.com',
    roomType: 'Deluxe Villa',
    pax_adults: 2, pax_children: 2,
    checkIn: '2026-04-05', checkOut: '2026-04-08',
    tourType: 'overnight',
    notes: 'Anniversary celebration — requesting late check-out',
    amount: '25000',
    paymentStatus: 'paid',
  },
  {
    id: 'bk-2',
    guestName: 'John Rivera',
    contact: '+63 918 765 4321',
    email: 'john@email.com',
    roomType: 'Ocean Suite',
    pax_adults: 2, pax_children: 0,
    checkIn: '2026-04-10', checkOut: '2026-04-14',
    tourType: 'overnight',
    notes: 'Honeymoon package. Flower arrangement needed.',
    amount: '40000',
    paymentStatus: 'downpayment',
  },
  {
    id: 'bk-3',
    guestName: 'Alex Cruz',
    contact: '+63 919 555 8888',
    email: 'alex@email.com',
    roomType: 'Pool Cabana',
    pax_adults: 4, pax_children: 3,
    checkIn: '2026-04-15', checkOut: '2026-04-16',
    tourType: 'morning',
    notes: 'Family reunion — extra chairs needed',
    amount: '12000',
    paymentStatus: 'paid',
  },
  {
    id: 'bk-4',
    guestName: 'Sofia Reyes',
    contact: '+63 920 111 2222',
    email: 'sofia@email.com',
    roomType: 'Presidential Suite',
    pax_adults: 2, pax_children: 0,
    checkIn: '2026-04-20', checkOut: '2026-04-23',
    tourType: 'overnight',
    notes: 'VIP guest — corporate retreat',
    amount: '75000',
    paymentStatus: 'paid',
  },
]

/**
 * Convert bookings → Schedule-X calendar events.
 * No more calendarId since we removed status colors.
 * All events use the default teal color.
 */
function toCalendarEvents(bookings) {
  return bookings.map((b) => ({
    id: b.id,
    title: `${b.guestName} — ${b.roomType}`,
    start: Temporal.PlainDate.from(b.checkIn),
    end: Temporal.PlainDate.from(b.checkOut),
  }))
}


/* ═══════════════════════════════════════════
   MAIN APP
   ═══════════════════════════════════════════
*/
function App() {
  const [bookings, setBookings] = useState(INITIAL_BOOKINGS)
  const [showForm, setShowForm] = useState(false)
  const [formDate, setFormDate] = useState(null)
  const [editingBooking, setEditingBooking] = useState(null)
  const [viewBooking, setViewBooking] = useState(null)

  // Ref for latest bookings inside callbacks
  const bookingsRef = useRef(bookings)
  bookingsRef.current = bookings

  /* ── Events Service Plugin ── */
  const [eventsService] = useState(() => createEventsServicePlugin())

  /* ── Calendar Instance ── */
  const calendar = useCalendarApp({
    selectedDate: Temporal.PlainDate.from('2026-04-03'),

    /** Default view = Month Grid for both desktop and mobile */
    defaultView: createViewMonthGrid().name,

    views: [
      createViewDay(),
      createViewWeek(),
      createViewMonthGrid(),
      createViewMonthAgenda(),
    ],

    // No more status-based calendar colors — using default theme
    events: toCalendarEvents(INITIAL_BOOKINGS),

    /** Plugins — no drag-and-drop (premium), just event modal + events service */
    plugins: [
      eventsService,
      createEventModalPlugin(),
    ],

    callbacks: {
      /** Click date in month view → open booking form */
      onClickDate(date) {
        setFormDate(date.toString())
        setEditingBooking(null)
        setShowForm(true)
      },

      /** Click time slot in week/day view → open booking form */
      onClickDateTime(dateTime) {
        setFormDate(dateTime.toString().split('T')[0])
        setEditingBooking(null)
        setShowForm(true)
      },

      /** Click existing booking → open detail modal */
      onEventClick(calendarEvent) {
        const found = bookingsRef.current.find((b) => b.id === calendarEvent.id)
        if (found) setViewBooking(found)
      },
    },
  })

  /** SAVE — create or update booking with double-booking check */
  const handleSave = useCallback((formData) => {
    const exId = editingBooking ? editingBooking.id : null

    // Double-booking check
    const conflict = findConflict(bookingsRef.current, formData.roomType, formData.checkIn, formData.checkOut, exId)
    if (conflict) {
      alert(`This room is not available! ${formData.roomType} is already booked by ${conflict.guestName} (${conflict.checkIn} to ${conflict.checkOut}).`)
      return
    }

    if (editingBooking) {
      // ── UPDATE ──
      setBookings((prev) => prev.map((b) => b.id === editingBooking.id ? { ...b, ...formData } : b))
      eventsService.update({
        id: editingBooking.id,
        title: `${formData.guestName} — ${formData.roomType}`,
        start: Temporal.PlainDate.from(formData.checkIn),
        end: Temporal.PlainDate.from(formData.checkOut),
      })
    } else {
      // ── CREATE ──
      const id = generateId()
      setBookings((prev) => [...prev, { ...formData, id }])
      eventsService.add({
        id,
        title: `${formData.guestName} — ${formData.roomType}`,
        start: Temporal.PlainDate.from(formData.checkIn),
        end: Temporal.PlainDate.from(formData.checkOut),
      })
    }

    setShowForm(false)
    setEditingBooking(null)
  }, [editingBooking, eventsService])

  /** DELETE booking */
  const handleDelete = useCallback((id) => {
    setBookings((prev) => prev.filter((b) => b.id !== id))
    eventsService.remove(id)
    setShowForm(false)
    setEditingBooking(null)
    setViewBooking(null)
  }, [eventsService])

  /** Open edit form from detail modal */
  const handleEditFromView = useCallback((booking) => {
    setViewBooking(null)
    setEditingBooking(booking)
    setFormDate(booking.checkIn)
    setShowForm(true)
  }, [])

  return (
    <div className="app">

      {/* ── Header ── */}
      <header className="header">
        <div className="header-left">
          <div className="logo-icon">
            <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
              <rect width="32" height="32" rx="8" fill="#0d9488"/>
              <path d="M8 22c2-4 4-8 8-8s6 4 8 8" stroke="#fff" strokeWidth="2.5" strokeLinecap="round"/>
              <circle cx="16" cy="10" r="3" fill="#fbbf24"/>
            </svg>
          </div>
          <div>
            <h1 className="logo-title">Angelo's Cove Resort</h1>
            <p className="logo-sub">Reservation Calendar</p>
          </div>
        </div>

        <div className="header-right">
          {/* Total bookings count */}
          <div className="stats">
            <div className="stat">
              <span className="stat-n">{bookings.length}</span>
              <span className="stat-l">Bookings</span>
            </div>
          </div>

          <button className="btn btn-primary add-btn" onClick={() => {
            setFormDate(new Date().toISOString().split('T')[0])
            setEditingBooking(null)
            setShowForm(true)
          }}>
            + New Booking
          </button>
        </div>
      </header>

      {/* ── Calendar ── */}
      <main className="calendar-main">
        <ScheduleXCalendar calendarApp={calendar} />
      </main>

      {/* ── Hints ── */}
      <footer className="hint">
        <span>Click any date to book</span>
        <span className="dot">·</span>
        <span>Click a booking for details</span>
      </footer>

      {/* ── Detail Modal ── */}
      {viewBooking && !showForm && (
        <BookingDetailModal
          booking={viewBooking}
          onEdit={handleEditFromView}
          onClose={() => setViewBooking(null)}
          onDelete={handleDelete}
        />
      )}

      {/* ── Booking Form ── */}
      {showForm && (
        <BookingForm
          initialDate={formDate}
          booking={editingBooking}
          bookings={bookings}
          excludeId={editingBooking?.id || null}
          onSave={handleSave}
          onCancel={() => { setShowForm(false); setEditingBooking(null) }}
          onDelete={handleDelete}
        />
      )}
    </div>
  )
}

export default App
