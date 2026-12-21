'use strict';
const fs = require('fs');
const path = require('path');
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'cliniccare-dev-secret';
const DATA_FILE = process.env.DATA_FILE || (process.env.VERCEL ? '/tmp/data.json' : path.join(__dirname, 'data.json'));

const SLOTS_A = ['10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM', '12:00 PM', '12:30 PM'];
const SLOTS_B = ['4:00 PM', '4:30 PM', '5:00 PM', '5:30 PM', '6:00 PM', '6:30 PM', '7:00 PM'];
const SLOTS_C = ['9:00 AM', '9:40 AM', '10:20 AM', '11:00 AM', '11:40 AM'];

function isoDate(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function seed() {
  const doctors = [
    { id: 1, name: 'Dr. Farhana Rahman', specialty: 'Medicine', chamber: 'ClinicCare Dhanmondi, Room 204', fee: 1000, rating: 4.9, experience: 14, days: [6, 0, 1, 2, 3], slots: SLOTS_B },
    { id: 2, name: 'Dr. Tanvir Ahmed', specialty: 'Cardiology', chamber: 'ClinicCare Dhanmondi, Room 310', fee: 1500, rating: 4.8, experience: 18, days: [6, 1, 3], slots: SLOTS_B },
    { id: 3, name: 'Dr. Nusrat Jahan', specialty: 'Gynecology', chamber: 'ClinicCare Uttara, Room 112', fee: 1200, rating: 5.0, experience: 11, days: [0, 2, 4], slots: SLOTS_A },
    { id: 4, name: 'Dr. Ariful Islam', specialty: 'Orthopedics', chamber: 'ClinicCare Mirpur, Room 305', fee: 1300, rating: 4.7, experience: 16, days: [6, 0, 2], slots: SLOTS_B },
    { id: 5, name: 'Dr. Sharmin Akter', specialty: 'Dermatology', chamber: 'ClinicCare Banani, Room 208', fee: 1100, rating: 4.9, experience: 9, days: [1, 3, 4], slots: SLOTS_C },
    { id: 6, name: 'Dr. Mahmudul Hasan', specialty: 'Pediatrics', chamber: 'ClinicCare Uttara, Room 118', fee: 900, rating: 4.9, experience: 12, days: [6, 0, 1, 2, 3, 4], slots: SLOTS_A },
    { id: 7, name: 'Dr. Rezwana Karim', specialty: 'ENT', chamber: 'ClinicCare Mirpur, Room 201', fee: 1000, rating: 4.6, experience: 10, days: [0, 3], slots: SLOTS_C },
    { id: 8, name: 'Dr. Sajjad Hossain', specialty: 'Neurology', chamber: 'ClinicCare Dhanmondi, Room 402', fee: 1600, rating: 4.8, experience: 20, days: [2, 4], slots: SLOTS_B },
  ];
  const users = [
    { id: 1, name: 'Demo Patient', email: 'patient@cliniccare.app', passwordHash: bcrypt.hashSync('Demo@123', 10), role: 'patient', phone: '01700000000' },
    { id: 2, name: 'Clinic Admin', email: 'admin@cliniccare.app', passwordHash: bcrypt.hashSync('Admin@123', 10), role: 'admin', phone: '01800000000' },
  ];
  const appointments = [
    { id: 1, patientId: 1, doctorId: 1, date: isoDate(-21), time: '5:00 PM', reason: 'Fever and weakness', status: 'completed', serial: 3, createdAt: new Date().toISOString() },
    { id: 2, patientId: 1, doctorId: 5, date: isoDate(-7), time: '10:20 AM', reason: 'Skin allergy follow-up', status: 'completed', serial: 2, createdAt: new Date().toISOString() },
    { id: 3, patientId: 1, doctorId: 1, date: isoDate(0), time: '4:00 PM', reason: 'Regular checkup', status: 'booked', serial: 1, createdAt: new Date().toISOString() },
  ];
  return { doctors, users, appointments, nextUserId: 3, nextDoctorId: 9, nextAppointmentId: 4 };
}

let db;
if (fs.existsSync(DATA_FILE)) {
  db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
} else {
  db = seed();
  save();
}
function save() { fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2)); }

app.use(express.json());
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone });
const sign = (u) => jwt.sign({ id: u.id, role: u.role }, JWT_SECRET, { expiresIn: '7d' });

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  try {
    const payload = jwt.verify(header.replace('Bearer ', ''), JWT_SECRET);
    req.user = db.users.find((u) => u.id === payload.id);
    if (!req.user) return bad(res, 'User not found', 401);
    next();
  } catch { return bad(res, 'Login required', 401); }
}
const adminOnly = (req, res, next) =>
  req.user.role === 'admin' ? next() : bad(res, 'Admin access required', 403);

const doctorById = (id) => db.doctors.find((d) => d.id === Number(id));
const enrich = (a) => {
  const doctor = doctorById(a.doctorId);
  const patient = db.users.find((u) => u.id === a.patientId);
  return {
    ...a,
    doctorName: doctor ? doctor.name : 'Unknown',
    specialty: doctor ? doctor.specialty : '',
    chamber: doctor ? doctor.chamber : '',
    fee: doctor ? doctor.fee : 0,
    patientName: patient ? patient.name : 'Unknown',
    patientPhone: patient ? patient.phone : '',
  };
};
const isActive = (a) => a.status === 'booked';

app.get('/health', (req, res) => res.json({ ok: true, service: 'cliniccare' }));

// ------------------------------------------------------------- doctors
app.get('/api/doctors', (req, res) => {
  const { specialty, q } = req.query;
  let list = db.doctors;
  if (specialty && specialty !== 'All') list = list.filter((d) => d.specialty === specialty);
  if (q) {
    const needle = q.toLowerCase();
    list = list.filter((d) =>
      d.name.toLowerCase().includes(needle) || d.specialty.toLowerCase().includes(needle));
  }
  res.json(list);
});

app.get('/api/doctors/:id/slots', (req, res) => {
  const doctor = doctorById(req.params.id);
  if (!doctor) return bad(res, 'Doctor not found', 404);
  const date = req.query.date;
  if (!date) return bad(res, 'date query is required');
  const weekday = new Date(`${date}T00:00:00`).getDay();
  const available = doctor.days.includes(weekday);
  const booked = new Set(db.appointments
    .filter((a) => a.doctorId === doctor.id && a.date === date && isActive(a))
    .map((a) => a.time));
  res.json({
    date, available,
    slots: doctor.slots.map((time) => ({ time, booked: booked.has(time) })),
  });
});

// ---------------------------------------------------------------- auth
app.post('/api/auth/register', (req, res) => {
  const { name, email, password, phone } = req.body || {};
  if (!name || !email || !password) return bad(res, 'Name, email and password are required');
  if (password.length < 6) return bad(res, 'Password must be at least 6 characters');
  if (db.users.some((u) => u.email === email.toLowerCase())) {
    return bad(res, 'An account with this email already exists', 409);
  }
  const user = {
    id: db.nextUserId++, name, email: email.toLowerCase(),
    passwordHash: bcrypt.hashSync(password, 10), role: 'patient', phone: phone || '',
  };
  db.users.push(user); save();
  res.status(201).json({ token: sign(user), user: publicUser(user) });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = db.users.find((u) => u.email === (email || '').toLowerCase());
  if (!user || !bcrypt.compareSync(password || '', user.passwordHash)) {
    return bad(res, 'Invalid email or password', 401);
  }
  res.json({ token: sign(user), user: publicUser(user) });
});

app.get('/api/auth/me', auth, (req, res) => res.json(publicUser(req.user)));

// --------------------------------------------------------- appointments
app.post('/api/appointments', auth, (req, res) => {
  const { doctorId, date, time, reason } = req.body || {};
  const doctor = doctorById(doctorId);
  if (!doctor) return bad(res, 'Doctor not found', 404);
  if (!date || !time) return bad(res, 'Date and time are required');
  const today = isoDate(0);
  const maxDate = isoDate(14);
  if (date < today || date > maxDate) return bad(res, 'Date must be within the next 14 days');
  const weekday = new Date(`${date}T00:00:00`).getDay();
  if (!doctor.days.includes(weekday)) return bad(res, 'Doctor is not available on that day');
  if (!doctor.slots.includes(time)) return bad(res, 'Invalid time slot for this doctor');
  const clash = db.appointments.some((a) =>
    a.doctorId === doctor.id && a.date === date && a.time === time && isActive(a));
  if (clash) return bad(res, 'This slot is already booked. Please choose another time.', 409);
  const sameDay = db.appointments.filter((a) => a.doctorId === doctor.id && a.date === date);
  const serial = sameDay.reduce((max, a) => Math.max(max, a.serial), 0) + 1;
  const appointment = {
    id: db.nextAppointmentId++, patientId: req.user.id, doctorId: doctor.id,
    date, time, reason: reason || '', status: 'booked', serial,
    createdAt: new Date().toISOString(),
  };
  db.appointments.push(appointment); save();
  res.status(201).json(enrich(appointment));
});

app.get('/api/appointments/mine', auth, (req, res) => {
  const list = db.appointments
    .filter((a) => a.patientId === req.user.id)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .map(enrich);
  res.json(list);
});

app.patch('/api/appointments/:id/cancel', auth, (req, res) => {
  const appointment = db.appointments.find((a) => a.id === Number(req.params.id));
  if (!appointment) return bad(res, 'Appointment not found', 404);
  if (appointment.patientId !== req.user.id && req.user.role !== 'admin') {
    return bad(res, 'Not your appointment', 403);
  }
  if (appointment.status !== 'booked') return bad(res, 'Only booked appointments can be cancelled');
  appointment.status = 'cancelled'; save();
  res.json(enrich(appointment));
});

// ---------------------------------------------------------------- admin
app.get('/api/admin/stats', auth, adminOnly, (req, res) => {
  const today = isoDate(0);
  res.json({
    doctors: db.doctors.length,
    patients: db.users.filter((u) => u.role === 'patient').length,
    todayAppointments: db.appointments.filter((a) => a.date === today && a.status !== 'cancelled').length,
    totalAppointments: db.appointments.length,
    completed: db.appointments.filter((a) => a.status === 'completed').length,
    upcoming: db.appointments.filter((a) => a.date >= today && a.status === 'booked').length,
  });
});

app.get('/api/admin/appointments', auth, adminOnly, (req, res) => {
  const { doctorId, date, status } = req.query;
  let list = db.appointments;
  if (doctorId) list = list.filter((a) => a.doctorId === Number(doctorId));
  if (date) list = list.filter((a) => a.date === date);
  if (status && status !== 'all') list = list.filter((a) => a.status === status);
  list = [...list]
    .sort((a, b) => (a.date + String(a.serial).padStart(3, '0')).localeCompare(b.date + String(b.serial).padStart(3, '0')))
    .map(enrich);
  res.json(list);
});

app.patch('/api/admin/appointments/:id/status', auth, adminOnly, (req, res) => {
  const { status } = req.body || {};
  if (!['booked', 'completed', 'no-show', 'cancelled'].includes(status)) {
    return bad(res, 'Invalid status');
  }
  const appointment = db.appointments.find((a) => a.id === Number(req.params.id));
  if (!appointment) return bad(res, 'Appointment not found', 404);
  appointment.status = status; save();
  res.json(enrich(appointment));
});

app.post('/api/admin/doctors', auth, adminOnly, (req, res) => {
  const { name, specialty, chamber, fee, days, slots } = req.body || {};
  if (!name || !specialty || !chamber || !fee) {
    return bad(res, 'Name, specialty, chamber and fee are required');
  }
  const doctor = {
    id: db.nextDoctorId++, name, specialty, chamber, fee: Number(fee),
    rating: 5.0, experience: 1,
    days: Array.isArray(days) && days.length ? days.map(Number) : [6, 0, 1, 2, 3],
    slots: Array.isArray(slots) && slots.length ? slots : SLOTS_B,
  };
  db.doctors.push(doctor); save();
  res.status(201).json(doctor);
});

const dist = path.join(__dirname, '..', 'dist');
app.use(express.static(dist));
app.use((req, res) => {
  if (req.path.startsWith('/api/')) return bad(res, 'Not found', 404);
  res.sendFile(path.join(dist, 'index.html'));
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`ClinicCare চলছে: http://localhost:${PORT}`));
}
module.exports = app;
