import { useCallback, useEffect, useState } from 'react';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SPECIALTIES = ['All', 'Medicine', 'Cardiology', 'Gynecology', 'Orthopedics', 'Dermatology', 'Pediatrics', 'ENT', 'Neurology'];

async function api(path, options = {}) {
  const token = localStorage.getItem('cliniccare-token');
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function nextDays(count) {
  const days = [];
  for (let i = 0; i <= count; i += 1) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    days.push({
      iso: d.toISOString().slice(0, 10),
      weekday: d.getDay(),
      label: DAY_NAMES[d.getDay()],
      dayNum: d.getDate(),
      month: d.toLocaleString('en', { month: 'short' }),
    });
  }
  return days;
}

const statusClass = (s) => `status st-${s.replace(' ', '-')}`;

export default function App() {
  const [view, setView] = useState('home');
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('cliniccare-user')); } catch { return null; }
  });
  const [doctors, setDoctors] = useState([]);
  const [specialty, setSpecialty] = useState('All');
  const [query, setQuery] = useState('');
  const [bookingDoctor, setBookingDoctor] = useState(null);
  const [toast, setToast] = useState('');

  const notify = (msg) => { setToast(msg); setTimeout(() => setToast(''), 4200); };

  const loadDoctors = useCallback(async () => {
    const params = new URLSearchParams();
    if (specialty !== 'All') params.set('specialty', specialty);
    if (query) params.set('q', query);
    setDoctors(await api(`/api/doctors?${params}`));
  }, [specialty, query]);

  useEffect(() => { loadDoctors().catch((e) => notify(e.message)); }, [loadDoctors]);

  const logout = () => {
    localStorage.removeItem('cliniccare-token');
    localStorage.removeItem('cliniccare-user');
    setUser(null); setView('home');
  };

  const goBook = (doctor) => {
    if (!user) { setView('login'); notify('Please login first to book an appointment'); return; }
    if (user.role === 'admin') { notify('Admin accounts cannot book appointments'); return; }
    setBookingDoctor(doctor);
  };

  return (
    <div>
      <header className="nav">
        <a className="logo" href="#" onClick={(e) => { e.preventDefault(); setView('home'); }}>
          clinic<span>care</span>
        </a>
        <nav>
          <button onClick={() => setView('home')}>Home</button>
          <button onClick={() => setView('doctors')}>Doctors</button>
          {user && user.role === 'patient' && (
            <>
              <button onClick={() => setView('mine')}>My Appointments</button>
              <button onClick={() => setView('profile')}>Profile</button>
            </>
          )}
          {user && user.role === 'admin' && (
            <button onClick={() => setView('admin')}>Dashboard</button>
          )}
        </nav>
        {user ? (
          <div className="nav-user">
            <span>{user.name}</span>
            <button className="btn ghost small" onClick={logout}>Logout</button>
          </div>
        ) : (
          <div className="nav-user">
            <button className="btn ghost small" onClick={() => setView('login')}>Login</button>
            <button className="btn small" onClick={() => setView('register')}>Register</button>
          </div>
        )}
      </header>

      {view === 'home' && (
        <Home doctors={doctors} goBook={goBook}
          onSpecialty={(s) => { setSpecialty(s); setView('doctors'); }}
          onDoctors={() => setView('doctors')} />
      )}
      {view === 'doctors' && (
        <section className="section">
          <p className="kicker">DOCTOR DIRECTORY</p>
          <h1 className="page-title">Find your doctor</h1>
          <div className="filters">
            <input placeholder="Search by name or specialty…" value={query}
              onChange={(e) => setQuery(e.target.value)} />
            <div className="chips">
              {SPECIALTIES.map((s) => (
                <button key={s} className={specialty === s ? 'chip active' : 'chip'}
                  onClick={() => setSpecialty(s)}>{s}</button>
              ))}
            </div>
          </div>
          <DoctorGrid doctors={doctors} goBook={goBook} />
          {doctors.length === 0 && <p className="empty">No doctors found for this filter.</p>}
        </section>
      )}
      {(view === 'login' || view === 'register') && (
        <Auth mode={view} setView={setView} notify={notify}
          onDone={(u) => { setUser(u); setView(u.role === 'admin' ? 'admin' : 'doctors'); }} />
      )}
      {view === 'mine' && user && <MyAppointments notify={notify} onDoctors={() => setView('doctors')} />}
      {view === 'profile' && user && <Profile user={user} />}
      {view === 'admin' && user && user.role === 'admin' && <Admin notify={notify} />}

      <footer>
        <div className="logo">clinic<span>care</span></div>
        <p>Clinic appointment system — demo project with sample doctors.</p>
        <p className="mono">DHAKA · CHAMBERS OPEN SAT–THU</p>
      </footer>

      {bookingDoctor && (
        <BookingModal doctor={bookingDoctor} notify={notify}
          close={() => setBookingDoctor(null)}
          onBooked={() => { setBookingDoctor(null); setView('mine'); }} />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function DoctorGrid({ doctors, goBook }) {
  return (
    <div className="doctor-grid">
      {doctors.map((d) => (
        <article key={d.id} className="doctor-card">
          <div className="doctor-head">
            <span className="avatar">{d.name.replace('Dr. ', '')[0]}</span>
            <div>
              <h3>{d.name}</h3>
              <p className="specialty">{d.specialty}</p>
            </div>
            <span className="rating">★ {d.rating.toFixed(1)}</span>
          </div>
          <ul className="doctor-meta">
            <li><span>CHAMBER</span>{d.chamber}</li>
            <li><span>EXPERIENCE</span>{d.experience} years</li>
            <li><span>DAYS</span>{d.days.map((day) => DAY_NAMES[day]).join(' · ')}</li>
            <li><span>TIME</span>{d.slots[0]} – {d.slots[d.slots.length - 1]}</li>
          </ul>
          <div className="doctor-foot">
            <div className="fee">৳{d.fee.toLocaleString()}<small> / visit</small></div>
            <button className="btn" onClick={() => goBook(d)}>Book Appointment</button>
          </div>
        </article>
      ))}
    </div>
  );
}

function Home({ doctors, goBook, onSpecialty, onDoctors }) {
  const specialties = [
    ['Medicine', 'Fever, diabetes, general health'],
    ['Cardiology', 'Heart, blood pressure, ECG'],
    ['Gynecology', 'Pregnancy and women’s health'],
    ['Orthopedics', 'Bone, joint and back pain'],
    ['Dermatology', 'Skin, hair and allergy'],
    ['Pediatrics', 'Child health and vaccination'],
    ['ENT', 'Ear, nose and throat'],
    ['Neurology', 'Brain, nerve and migraine'],
  ];
  return (
    <main>
      <section className="hero">
        <p className="kicker">CLINIC APPOINTMENTS · DHAKA</p>
        <h1>See a doctor,<br />without the <em>waiting room</em>.</h1>
        <p className="hero-sub">
          Choose a specialist, pick a date and time slot, and get your serial
          number instantly. No phone calls, no queues.
        </p>
        <div className="hero-cta">
          <button className="btn big" onClick={onDoctors}>Find a Doctor</button>
          <a className="btn ghost big" href="#how">How it works</a>
        </div>
        <div className="hero-stats">
          <div><b>{doctors.length || 8}</b><span>SPECIALISTS</span></div>
          <div><b>4</b><span>CHAMBERS</span></div>
          <div><b>14 days</b><span>ADVANCE BOOKING</span></div>
          <div><b>Instant</b><span>SERIAL NUMBER</span></div>
        </div>
      </section>

      <section className="section">
        <p className="kicker">SPECIALTIES</p>
        <h2>What do you need help with?</h2>
        <div className="specialty-grid">
          {specialties.map(([name, desc]) => (
            <button key={name} className="specialty-card" onClick={() => onSpecialty(name)}>
              <h3>{name}</h3>
              <p>{desc}</p>
              <span className="mono">VIEW DOCTORS →</span>
            </button>
          ))}
        </div>
      </section>

      <section className="section alt" id="how">
        <p className="kicker">HOW IT WORKS</p>
        <h2>Booked in three steps</h2>
        <div className="steps">
          {[
            ['01', 'Choose a doctor', 'Browse specialists by department, chamber, fee and rating.'],
            ['02', 'Pick a slot', 'See the next 14 days. Booked slots are marked — pick a free one.'],
            ['03', 'Get your serial', 'Your serial number confirms the visit. Show it at the chamber desk.'],
          ].map(([num, title, body]) => (
            <div key={num} className="step">
              <span className="step-num">{num}</span>
              <h3>{title}</h3>
              <p>{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <p className="kicker">OUR DOCTORS</p>
        <h2>Meet the specialists</h2>
        <DoctorGrid doctors={doctors.slice(0, 4)} goBook={goBook} />
        <div className="center">
          <button className="btn ghost" onClick={onDoctors}>View all doctors</button>
        </div>
      </section>
    </main>
  );
}

function BookingModal({ doctor, close, notify, onBooked }) {
  const days = nextDays(14);
  const [date, setDate] = useState(() => {
    const first = days.find((d) => doctor.days.includes(d.weekday));
    return first ? first.iso : days[0].iso;
  });
  const [slots, setSlots] = useState([]);
  const [time, setTime] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTime('');
    api(`/api/doctors/${doctor.id}/slots?date=${date}`)
      .then((data) => setSlots(data.slots))
      .catch((e) => notify(e.message));
  }, [doctor.id, date]);

  const confirm = async () => {
    if (!time) { notify('Please select a time slot'); return; }
    setBusy(true);
    try {
      const appt = await api('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({ doctorId: doctor.id, date, time, reason }),
      });
      notify(`Booked! Your serial number is ${appt.serial} for ${appt.date} at ${appt.time}.`);
      onBooked();
    } catch (e) {
      notify(e.message);
      const data = await api(`/api/doctors/${doctor.id}/slots?date=${date}`).catch(() => null);
      if (data) setSlots(data.slots);
    } finally { setBusy(false); }
  };

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={close}>✕</button>
        <p className="kicker">BOOK APPOINTMENT</p>
        <h2>{doctor.name}</h2>
        <p className="muted">{doctor.specialty} · {doctor.chamber} · ৳{doctor.fee.toLocaleString()}</p>

        <label>Select date</label>
        <div className="date-strip">
          {days.map((d) => {
            const available = doctor.days.includes(d.weekday);
            return (
              <button key={d.iso} disabled={!available}
                className={date === d.iso ? 'date-cell active' : 'date-cell'}
                onClick={() => setDate(d.iso)}>
                <small>{d.label}</small>
                <b>{d.dayNum}</b>
                <small>{d.month}</small>
              </button>
            );
          })}
        </div>

        <label>Select time slot</label>
        <div className="slot-grid">
          {slots.map((s) => (
            <button key={s.time} disabled={s.booked}
              className={time === s.time ? 'slot active' : 'slot'}
              onClick={() => setTime(s.time)}>
              {s.time}{s.booked ? ' · booked' : ''}
            </button>
          ))}
        </div>

        <label>Reason for visit (optional)</label>
        <input value={reason} onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Fever for 3 days" />
        <button className="btn big full" disabled={busy} onClick={confirm}>
          {busy ? 'Booking…' : 'Confirm Appointment'}
        </button>
      </div>
    </div>
  );
}

function Auth({ mode, setView, onDone, notify }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' });
  const submit = async () => {
    try {
      const data = await api(`/api/auth/${mode}`, { method: 'POST', body: JSON.stringify(form) });
      localStorage.setItem('cliniccare-token', data.token);
      localStorage.setItem('cliniccare-user', JSON.stringify(data.user));
      notify(`Welcome, ${data.user.name}`);
      onDone(data.user);
    } catch (e) { notify(e.message); }
  };
  return (
    <section className="section narrow">
      <div className="card auth-card">
        <p className="kicker">{mode === 'login' ? 'WELCOME BACK' : 'NEW PATIENT'}</p>
        <h1>{mode === 'login' ? 'Login' : 'Create account'}</h1>
        {mode === 'register' && (
          <>
            <label>Full name</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" />
            <label>Phone</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="01XXXXXXXXX" />
          </>
        )}
        <label>Email</label>
        <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" />
        <label>Password</label>
        <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" />
        <button className="btn big full" onClick={submit}>
          {mode === 'login' ? 'Login' : 'Register'}
        </button>
        <p className="muted center">
          {mode === 'login' ? 'No account yet? ' : 'Already registered? '}
          <button className="link" onClick={() => setView(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? 'Register' : 'Login'}
          </button>
        </p>
        <div className="demo-box mono">
          DEMO PATIENT — patient@cliniccare.app / Demo@123<br />
          DEMO ADMIN — admin@cliniccare.app / Admin@123
        </div>
      </div>
    </section>
  );
}

function AppointmentTable({ items, actions }) {
  if (!items.length) return <p className="empty">No appointments here yet.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr><th>Serial</th><th>Doctor</th><th>Date</th><th>Time</th><th>Reason</th><th>Status</th><th /></tr>
        </thead>
        <tbody>
          {items.map((a) => (
            <tr key={a.id}>
              <td className="mono">#{a.serial}</td>
              <td><b>{a.doctorName}</b><small>{a.specialty} · {a.chamber}</small></td>
              <td>{a.date}</td>
              <td>{a.time}</td>
              <td>{a.reason || '—'}</td>
              <td><span className={statusClass(a.status)}>{a.status}</span></td>
              <td className="row-actions">{actions(a)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MyAppointments({ notify, onDoctors }) {
  const [items, setItems] = useState([]);
  const load = useCallback(() => {
    api('/api/appointments/mine').then(setItems).catch((e) => notify(e.message));
  }, []);
  useEffect(load, [load]);
  const cancel = async (id) => {
    try {
      await api(`/api/appointments/${id}/cancel`, { method: 'PATCH' });
      notify('Appointment cancelled');
      load();
    } catch (e) { notify(e.message); }
  };
  const upcoming = items.filter((a) => a.status === 'booked');
  const past = items.filter((a) => a.status !== 'booked');
  return (
    <section className="section">
      <p className="kicker">MY APPOINTMENTS</p>
      <h1 className="page-title">Upcoming visits</h1>
      <AppointmentTable items={upcoming} actions={(a) => (
        <button className="btn ghost small danger" onClick={() => cancel(a.id)}>Cancel</button>
      )} />
      <h2 className="sub-title">Past &amp; cancelled</h2>
      <AppointmentTable items={past} actions={() => null} />
      <div className="center">
        <button className="btn" onClick={onDoctors}>Book another appointment</button>
      </div>
    </section>
  );
}

function Profile({ user }) {
  const [items, setItems] = useState([]);
  useEffect(() => { api('/api/appointments/mine').then(setItems).catch(() => {}); }, []);
  const history = items.filter((a) => a.status === 'completed');
  return (
    <section className="section">
      <p className="kicker">PATIENT PROFILE</p>
      <h1 className="page-title">{user.name}</h1>
      <div className="profile-grid">
        <div className="card">
          <h3>Account</h3>
          <ul className="doctor-meta">
            <li><span>EMAIL</span>{user.email}</li>
            <li><span>PHONE</span>{user.phone || '—'}</li>
            <li><span>ROLE</span>{user.role}</li>
            <li><span>TOTAL VISITS</span>{history.length}</li>
          </ul>
        </div>
        <div className="card">
          <h3>Visit history</h3>
          {history.length === 0 && <p className="empty">No completed visits yet.</p>}
          {history.map((a) => (
            <div key={a.id} className="history-row">
              <div>
                <b>{a.doctorName}</b>
                <small>{a.specialty} · {a.reason || 'General visit'}</small>
              </div>
              <span className="mono">{a.date}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Admin({ notify }) {
  const [stats, setStats] = useState(null);
  const [items, setItems] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [filter, setFilter] = useState({ doctorId: '', date: '', status: 'all' });
  const [todayOnly, setTodayOnly] = useState(true);
  const [form, setForm] = useState({ name: '', specialty: 'Medicine', chamber: '', fee: '' });

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (filter.doctorId) params.set('doctorId', filter.doctorId);
    const date = todayOnly ? new Date().toISOString().slice(0, 10) : filter.date;
    if (date) params.set('date', date);
    if (filter.status !== 'all') params.set('status', filter.status);
    const [s, list, docs] = await Promise.all([
      api('/api/admin/stats'),
      api(`/api/admin/appointments?${params}`),
      api('/api/doctors'),
    ]);
    setStats(s); setItems(list); setDoctors(docs);
  }, [filter, todayOnly]);

  useEffect(() => { load().catch((e) => notify(e.message)); }, [load]);

  const setStatus = async (id, status) => {
    try {
      await api(`/api/admin/appointments/${id}/status`, {
        method: 'PATCH', body: JSON.stringify({ status }),
      });
      notify(`Marked as ${status}`);
      load();
    } catch (e) { notify(e.message); }
  };

  const addDoctor = async () => {
    try {
      await api('/api/admin/doctors', { method: 'POST', body: JSON.stringify(form) });
      notify('Doctor added to the directory');
      setForm({ name: '', specialty: 'Medicine', chamber: '', fee: '' });
      load();
    } catch (e) { notify(e.message); }
  };

  return (
    <section className="section">
      <p className="kicker">ADMIN DASHBOARD</p>
      <h1 className="page-title">Clinic overview</h1>
      {stats && (
        <div className="stat-grid">
          {[['Doctors', stats.doctors], ['Patients', stats.patients],
            ['Today’s appointments', stats.todayAppointments],
            ['Upcoming', stats.upcoming], ['Completed', stats.completed],
            ['Total bookings', stats.totalAppointments]]
            .map(([label, value]) => (
              <div key={label} className="stat-card">
                <b>{value}</b><span>{label.toUpperCase()}</span>
              </div>
            ))}
        </div>
      )}

      <div className="admin-filters">
        <button className={todayOnly ? 'chip active' : 'chip'}
          onClick={() => setTodayOnly(true)}>Today</button>
        <button className={!todayOnly ? 'chip active' : 'chip'}
          onClick={() => setTodayOnly(false)}>All dates</button>
        <select value={filter.doctorId}
          onChange={(e) => setFilter({ ...filter, doctorId: e.target.value })}>
          <option value="">All doctors</option>
          {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <input type="date" value={filter.date} disabled={todayOnly}
          onChange={(e) => setFilter({ ...filter, date: e.target.value })} />
        <select value={filter.status}
          onChange={(e) => setFilter({ ...filter, status: e.target.value })}>
          <option value="all">All statuses</option>
          <option value="booked">Booked</option>
          <option value="completed">Completed</option>
          <option value="no-show">No-show</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Serial</th><th>Patient</th><th>Doctor</th><th>Date</th><th>Time</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id}>
                <td className="mono">#{a.serial}</td>
                <td><b>{a.patientName}</b><small>{a.patientPhone}</small></td>
                <td>{a.doctorName}<small>{a.specialty}</small></td>
                <td>{a.date}</td>
                <td>{a.time}</td>
                <td><span className={statusClass(a.status)}>{a.status}</span></td>
                <td className="row-actions">
                  {a.status === 'booked' && (
                    <>
                      <button className="btn small" onClick={() => setStatus(a.id, 'completed')}>Complete</button>
                      <button className="btn ghost small" onClick={() => setStatus(a.id, 'no-show')}>No-show</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 && <p className="empty">No appointments match this filter.</p>}
      </div>

      <div className="card add-doctor">
        <h3>Add a doctor</h3>
        <div className="form-grid">
          <input placeholder="Dr. Full Name" value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <select value={form.specialty}
            onChange={(e) => setForm({ ...form, specialty: e.target.value })}>
            {SPECIALTIES.slice(1).map((s) => <option key={s}>{s}</option>)}
          </select>
          <input placeholder="Chamber (e.g. ClinicCare Dhanmondi, Room 210)" value={form.chamber}
            onChange={(e) => setForm({ ...form, chamber: e.target.value })} />
          <input type="number" placeholder="Fee (৳)" value={form.fee}
            onChange={(e) => setForm({ ...form, fee: e.target.value })} />
        </div>
        <button className="btn" onClick={addDoctor}>Add Doctor</button>
        <p className="muted">New doctors sit Saturday–Wednesday, evening slots by default.</p>
      </div>
    </section>
  );
}
