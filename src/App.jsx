import { useState, useCallback, useRef } from 'react'
import { useCalendarApp, ScheduleXCalendar } from '@schedule-x/react'
import {
  createViewDay,
  createViewWeek,
  createViewMonthGrid,
  createViewMonthAgenda,
} from '@schedule-x/calendar'
import { createEventsServicePlugin } from '@schedule-x/events-service'
import { createDragAndDropPlugin } from '@schedule-x/drag-and-drop'
import { createEventModalPlugin } from '@schedule-x/event-modal'
import 'temporal-polyfill/global'
import '@schedule-x/theme-default/dist/index.css'
import './App.css'

const ROOM_TYPES = [
  'Deluxe Villa',
  'Ocean Suite',
  'Garden Cottage',
  'Pool Cabana',
  'Presidential Suite',
  'Beach Bungalow',
]

const STATUS_OPTIONS = [
  { value: 'confirmed', label: 'Confirmed', color: '#16a34a' },
  { value: 'pending', label: 'Pending', color: '#d97706' },
  { value: 'cancelled', label: 'Cancelled', color: '#dc2626' },
]

const BOOKING_COLORS = {
  confirmed: '#16a34a',
  pending: '#d97706',
  cancelled: '#dc2626',
}

function generateId() {
  return 'bk-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7)
}

/**
 * Double-booking validation.
 * Returns the conflicting booking if the same room is already booked
 * for overlapping dates, or null if no conflict.
 * Cancelled bookings are ignored.
 * `excludeId` lets us skip the booking being edited.
 */
function findConflict(bookings, roomType, checkIn, checkOut, excludeId = null) {
  const newStart = new Date(checkIn)
  const newEnd = new Date(checkOut)

  return bookings.find((b) => {
    if (b.id === excludeId) return false
    if (b.status === 'cancelled') return false
    if (b.roomType !== roomType) return false
    const bStart = new Date(b.checkIn)
    const bEnd = new Date(b.checkOut)
    // Overlap: newStart < bEnd AND newEnd > bStart
    return newStart < bEnd && newEnd > bStart
  }) || null
}

/* ── Booking Form Modal ── */
function BookingForm({ initialDate, booking, onSave, onCancel, onDelete, bookings, excludeId }) {
  const isEditing = !!booking
  const [conflict, setConflict] = useState(null)

  const [form, setForm] = useState(() => {
    if (booking) {
      return {
        guestName: booking.guestName || '',
        contact: booking.contact || '',
        email: booking.email || '',
        roomType: booking.roomType || ROOM_TYPES[0],
        checkIn: booking.checkIn || '',
        checkOut: booking.checkOut || '',
        timeIn: booking.timeIn || '14:00',
        timeOut: booking.timeOut || '12:00',
        status: booking.status || 'confirmed',
        notes: booking.notes || '',
        pax_adults: booking.pax_adults || 1,
        pax_children: booking.pax_children || 0,
        amount: booking.amount || '',
        paymentStatus: booking.paymentStatus || 'unpaid',
      }
    }
    const dateStr = initialDate || new Date().toISOString().split('T')[0]
    const nextDay = new Date(dateStr)
    nextDay.setDate(nextDay.getDate() + 1)
    const checkOutStr = nextDay.toISOString().split('T')[0]
    return {
      guestName: '', contact: '', email: '', roomType: ROOM_TYPES[0],
      checkIn: dateStr, checkOut: checkOutStr, timeIn: '14:00', timeOut: '12:00',
      status: 'confirmed', notes: '', pax_adults: 1, pax_children: 0,
      amount: '', paymentStatus: 'unpaid',
    }
  })

  const set = (field) => (e) => {
    const newForm = { ...form, [field]: e.target.value }
    setForm(newForm)
    // Live conflict check when room or dates change
    if (['roomType', 'checkIn', 'checkOut'].includes(field) && newForm.checkIn && newForm.checkOut) {
      setConflict(findConflict(bookings, newForm.roomType, newForm.checkIn, newForm.checkOut, excludeId))
    }
  }

  const handleSubmit = () => {
    if (!form.guestName.trim() || !form.checkIn || !form.checkOut || !form.contact.trim()) {
      alert('Please fill in all required fields (Guest Name, Contact, Check-in, Check-out)')
      return
    }
    const c = findConflict(bookings, form.roomType, form.checkIn, form.checkOut, excludeId)
    if (c) {
      setConflict(c)
      return
    }
    onSave(form)
  }

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal-container" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header">
          <div>
            <h2 className="modal-title">{isEditing ? 'Edit Reservation' : 'New Reservation'}</h2>
            <p className="modal-subtitle">
              {isEditing ? `Editing: ${booking.guestName}` : `Date: ${form.checkIn}`}
            </p>
          </div>
          <button className="modal-close" onClick={onCancel}>✕</button>
        </div>

        <div className="modal-body">
          {/* Guest Info */}
          <div className="form-section">
            <h3 className="section-label">Guest Information</h3>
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
              <input type="email" value={form.email} onChange={set('email')} placeholder="guest@email.com" />
            </div>
          </div>

          {/* Booking Details */}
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
            <div className="form-grid-3">
              <div className="field">
                <label>Check-in Time</label>
                <input type="time" value={form.timeIn} onChange={set('timeIn')} />
              </div>
              <div className="field">
                <label>Check-out Time</label>
                <input type="time" value={form.timeOut} onChange={set('timeOut')} />
              </div>
              <div className="field">
                <label>Room / Unit</label>
                <select value={form.roomType} onChange={set('roomType')}>
                  {ROOM_TYPES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
            </div>
          </div>

          {/* Conflict Warning */}
          {conflict && (
            <div className="conflict-warning">
              <div className="conflict-icon">⚠️</div>
              <div>
                <strong>Double Booking Detected!</strong>
                <p><span className="conflict-room">{conflict.roomType}</span> is already booked by <strong>{conflict.guestName}</strong> from {conflict.checkIn} to {conflict.checkOut}. Please choose a different room or adjust the dates.</p>
              </div>
            </div>
          )}

          {/* Guests & Payment */}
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
              <div className="field">
                <label>Payment</label>
                <select value={form.paymentStatus} onChange={set('paymentStatus')}>
                  <option value="unpaid">Unpaid</option>
                  <option value="partial">Partial</option>
                  <option value="paid">Fully Paid</option>
                </select>
              </div>
            </div>
          </div>

          {/* Status */}
          <div className="form-section">
            <h3 className="section-label">Booking Status</h3>
            <div className="status-buttons">
              {STATUS_OPTIONS.map((s) => (
                <button
                  key={s.value} type="button"
                  className={`status-btn${form.status === s.value ? ' active' : ''}`}
                  style={{
                    borderColor: form.status === s.value ? s.color : '#e2e8f0',
                    background: form.status === s.value ? s.color + '14' : '#fff',
                    color: form.status === s.value ? s.color : '#64748b',
                  }}
                  onClick={() => setForm((p) => ({ ...p, status: s.value }))}
                >
                  <span className="status-dot" style={{ background: s.color }} />
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Notes */}
          <div className="form-section">
            <div className="field">
              <label>Special Requests / Notes</label>
              <textarea rows={3} value={form.notes} onChange={set('notes')}
                placeholder="Any special requests, dietary needs, celebrations, extra beds, etc." />
            </div>
          </div>
        </div>

        <div className="modal-footer">
          {isEditing && (
            <button className="btn btn-danger" onClick={() => onDelete(booking.id)}>Delete</button>
          )}
          <div className="footer-right">
            <button className="btn btn-ghost" onClick={onCancel}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSubmit}>
              {isEditing ? 'Update Reservation' : 'Save Reservation'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ── Booking Detail Modal ── */
function BookingDetailModal({ booking, onEdit, onClose, onDelete }) {
  const statusOpt = STATUS_OPTIONS.find((s) => s.value === booking.status)
  const nights = (() => {
    try {
      const a = new Date(booking.checkIn), b = new Date(booking.checkOut)
      return Math.max(1, Math.round((b - a) / 86400000))
    } catch { return 1 }
  })()

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container detail-modal" onClick={(e) => e.stopPropagation()}>
        <div className="detail-top">
          <div className="detail-avatar" style={{ background: statusOpt?.color || '#64748b' }}>
            {booking.guestName?.[0]?.toUpperCase() || '?'}
          </div>
          <div className="detail-top-info">
            <h2>{booking.guestName}</h2>
            <span className="badge" style={{ background: statusOpt?.color + '18', color: statusOpt?.color }}>
              {statusOpt?.label}
            </span>
          </div>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="detail-grid">
          <DItem icon="🏨" label="Room / Unit" val={booking.roomType} />
          <DItem icon="🌙" label="Nights" val={`${nights} night${nights > 1 ? 's' : ''}`} />
          <DItem icon="📅" label="Check-in" val={`${booking.checkIn} at ${booking.timeIn || '14:00'}`} />
          <DItem icon="📅" label="Check-out" val={`${booking.checkOut} at ${booking.timeOut || '12:00'}`} />
          <DItem icon="👤" label="Adults" val={booking.pax_adults || 1} />
          <DItem icon="👶" label="Children" val={booking.pax_children || 0} />
          <DItem icon="📞" label="Contact" val={booking.contact} />
          <DItem icon="📧" label="Email" val={booking.email || '—'} />
          <DItem icon="💰" label="Amount" val={booking.amount ? `₱${Number(booking.amount).toLocaleString()}` : '—'} />
          <DItem icon="💳" label="Payment" val={booking.paymentStatus === 'paid' ? 'Fully Paid' : booking.paymentStatus === 'partial' ? 'Partial' : 'Unpaid'} />
        </div>
        {booking.notes && (
          <div className="detail-notes">
            <span className="detail-notes-label">📝 Special Requests</span>
            <p>{booking.notes}</p>
          </div>
        )}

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

/* ── Sample Data ── */
const INITIAL_BOOKINGS = [
  { id:'bk-1', guestName:'Maria Santos', contact:'+63 917 123 4567', email:'maria@email.com', roomType:'Deluxe Villa', pax_adults:2, pax_children:2, checkIn:'2026-04-05', checkOut:'2026-04-08', timeIn:'14:00', timeOut:'12:00', status:'confirmed', notes:'Anniversary celebration — late check-out', amount:'25000', paymentStatus:'paid' },
  { id:'bk-2', guestName:'John Rivera', contact:'+63 918 765 4321', email:'john@email.com', roomType:'Ocean Suite', pax_adults:2, pax_children:0, checkIn:'2026-04-10', checkOut:'2026-04-14', timeIn:'15:00', timeOut:'12:00', status:'pending', notes:'Honeymoon package. Flower arrangement needed.', amount:'40000', paymentStatus:'partial' },
  { id:'bk-3', guestName:'Alex Cruz', contact:'+63 919 555 8888', email:'alex@email.com', roomType:'Pool Cabana', pax_adults:4, pax_children:3, checkIn:'2026-04-15', checkOut:'2026-04-18', timeIn:'13:00', timeOut:'11:00', status:'confirmed', notes:'Family reunion — extra beds for children', amount:'32000', paymentStatus:'unpaid' },
  { id:'bk-4', guestName:'Sofia Reyes', contact:'+63 920 111 2222', email:'sofia@email.com', roomType:'Presidential Suite', pax_adults:2, pax_children:0, checkIn:'2026-04-20', checkOut:'2026-04-23', timeIn:'14:00', timeOut:'12:00', status:'confirmed', notes:'VIP corporate retreat', amount:'75000', paymentStatus:'paid' },
]

function toCalendarEvents(bookings) {
  return bookings.map((b) => ({
    id: b.id,
    title: `${b.guestName} — ${b.roomType}`,
    start: Temporal.PlainDate.from(b.checkIn),
    end: Temporal.PlainDate.from(b.checkOut),
    calendarId: b.status,
  }))
}

/* ── Main App ── */
function App() {
  const [bookings, setBookings] = useState(INITIAL_BOOKINGS)
  const [showForm, setShowForm] = useState(false)
  const [formDate, setFormDate] = useState(null)
  const [editingBooking, setEditingBooking] = useState(null)
  const [viewBooking, setViewBooking] = useState(null)
  const bookingsRef = useRef(bookings)
  bookingsRef.current = bookings

  const [eventsService] = useState(() => createEventsServicePlugin())

  const calendar = useCalendarApp({
    selectedDate: Temporal.PlainDate.from('2026-04-03'),
    defaultView: createViewMonthGrid().name,
    views: [
      createViewDay(),
      createViewWeek(),
      createViewMonthGrid(),
      createViewMonthAgenda(),
    ],
    calendars: {
      confirmed: {
        colorName: 'confirmed',
        lightColors: { main: '#0d9488', container: '#ccfbf1', onContainer: '#134e4a' },
      },
      pending: {
        colorName: 'pending',
        lightColors: { main: '#d97706', container: '#fef3c7', onContainer: '#78350f' },
      },
      cancelled: {
        colorName: 'cancelled',
        lightColors: { main: '#dc2626', container: '#fee2e2', onContainer: '#7f1d1d' },
      },
    },
    events: toCalendarEvents(INITIAL_BOOKINGS),
    plugins: [
      eventsService,
      createDragAndDropPlugin(),
      createEventModalPlugin(),
    ],
    callbacks: {
      onClickDate(date) {
        setFormDate(date.toString())
        setEditingBooking(null)
        setShowForm(true)
      },
      onClickDateTime(dateTime) {
        setFormDate(dateTime.toString().split('T')[0])
        setEditingBooking(null)
        setShowForm(true)
      },
      onEventClick(calendarEvent) {
        const found = bookingsRef.current.find((b) => b.id === calendarEvent.id)
        if (found) setViewBooking(found)
      },
      onEventUpdate(updatedEvent) {
        const startStr = updatedEvent.start.toString().split('T')[0]
        const endStr = updatedEvent.end.toString().split('T')[0]
        setBookings((prev) =>
          prev.map((b) => b.id === updatedEvent.id ? { ...b, checkIn: startStr, checkOut: endStr } : b)
        )
      },
      onBeforeEventUpdate(oldEvent, newEvent) {
        const startStr = newEvent.start.toString().split('T')[0]
        const endStr = newEvent.end.toString().split('T')[0]
        // Find the original booking to get roomType
        const original = bookingsRef.current.find((b) => b.id === oldEvent.id)
        if (!original) return true
        const conflict = findConflict(bookingsRef.current, original.roomType, startStr, endStr, oldEvent.id)
        if (conflict) {
          alert(`Cannot move here — ${original.roomType} is already booked by ${conflict.guestName} (${conflict.checkIn} to ${conflict.checkOut}).`)
          return false
        }
        return true
      },
    },
  })

  const handleSave = useCallback((formData) => {
    const exId = editingBooking ? editingBooking.id : null
    const conflict = findConflict(bookingsRef.current, formData.roomType, formData.checkIn, formData.checkOut, exId)
    if (conflict) {
      alert(`Double booking! ${formData.roomType} is already booked by ${conflict.guestName} (${conflict.checkIn} to ${conflict.checkOut}).`)
      return
    }

    if (editingBooking) {
      setBookings((prev) => prev.map((b) => b.id === editingBooking.id ? { ...b, ...formData } : b))
      eventsService.update({
        id: editingBooking.id,
        title: `${formData.guestName} — ${formData.roomType}`,
        start: Temporal.PlainDate.from(formData.checkIn),
        end: Temporal.PlainDate.from(formData.checkOut),
        calendarId: formData.status,
      })
    } else {
      const id = generateId()
      setBookings((prev) => [...prev, { ...formData, id }])
      eventsService.add({
        id,
        title: `${formData.guestName} — ${formData.roomType}`,
        start: Temporal.PlainDate.from(formData.checkIn),
        end: Temporal.PlainDate.from(formData.checkOut),
        calendarId: formData.status,
      })
    }
    setShowForm(false)
    setEditingBooking(null)
  }, [editingBooking, eventsService])

  const handleDelete = useCallback((id) => {
    setBookings((prev) => prev.filter((b) => b.id !== id))
    eventsService.remove(id)
    setShowForm(false)
    setEditingBooking(null)
    setViewBooking(null)
  }, [eventsService])

  const handleEditFromView = useCallback((booking) => {
    setViewBooking(null)
    setEditingBooking(booking)
    setFormDate(booking.checkIn)
    setShowForm(true)
  }, [])

  const confirmed = bookings.filter((b) => b.status === 'confirmed').length
  const pending = bookings.filter((b) => b.status === 'pending').length

  return (
    <div className="app">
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
          <div className="stats">
            <div className="stat"><span className="stat-n">{bookings.length}</span><span className="stat-l">Total</span></div>
            <div className="stat c-green"><span className="stat-n">{confirmed}</span><span className="stat-l">Confirmed</span></div>
            <div className="stat c-amber"><span className="stat-n">{pending}</span><span className="stat-l">Pending</span></div>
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

      <main className="calendar-main">
        <ScheduleXCalendar calendarApp={calendar} />
      </main>

      <footer className="hint">
        <span>Click any date to add a booking</span>
        <span className="dot">·</span>
        <span>Click a booking for details</span>
        <span className="dot">·</span>
        <span>Drag to reschedule</span>
      </footer>

      {viewBooking && !showForm && (
        <BookingDetailModal
          booking={viewBooking}
          onEdit={handleEditFromView}
          onClose={() => setViewBooking(null)}
          onDelete={handleDelete}
        />
      )}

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
