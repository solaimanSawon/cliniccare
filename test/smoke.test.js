'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 3199;
const BASE = `http://localhost:${PORT}`;
const dataFile = path.join(os.tmpdir(), `cliniccare-test-${Date.now()}.json`);
let passed = 0; let failed = 0;
function check(name, ok) {
  if (ok) { passed += 1; console.log(`PASS  ${name}`); }
  else { failed += 1; console.log(`FAIL  ${name}`); }
}
async function call(method, url, body, token) {
  const res = await fetch(BASE + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const server = spawn('node', ['server/index.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT), DATA_FILE: dataFile },
    stdio: 'ignore',
  });
  try {
    for (let i = 0; i < 40; i += 1) {
      try { const r = await fetch(`${BASE}/health`); if (r.ok) break; } catch { /* retry */ }
      await sleep(250);
    }
    const health = await call('GET', '/health');
    check('health endpoint', health.data.ok === true);

    const doctors = await call('GET', '/api/doctors');
    check('8 seeded doctors', doctors.data.length === 8);
    const cardio = await call('GET', '/api/doctors?specialty=Cardiology');
    check('specialty filter', cardio.data.length === 1 && cardio.data[0].specialty === 'Cardiology');

    const login = await call('POST', '/api/auth/login',
      { email: 'patient@cliniccare.app', password: 'Demo@123' });
    check('demo patient login', Boolean(login.data.token));
    const token = login.data.token;

    // Find a doctor available tomorrow and book the first free slot.
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const date = tomorrow.toISOString().slice(0, 10);
    const doctor = doctors.data.find((d) => d.days.includes(tomorrow.getDay()));
    check('doctor available tomorrow', Boolean(doctor));

    const slots = await call('GET', `/api/doctors/${doctor.id}/slots?date=${date}`);
    check('slots listed', slots.data.available && slots.data.slots.length > 0);
    const time = slots.data.slots.find((s) => !s.booked).time;

    const booked = await call('POST', '/api/appointments',
      { doctorId: doctor.id, date, time, reason: 'Smoke test' }, token);
    check('appointment booked with serial', booked.status === 201 && booked.data.serial >= 1);

    const clash = await call('POST', '/api/appointments',
      { doctorId: doctor.id, date, time, reason: 'Double book' }, token);
    check('double booking rejected', clash.status === 409);

    const mine = await call('GET', '/api/appointments/mine', null, token);
    check('my appointments include booking and history',
      mine.data.some((a) => a.id === booked.data.id)
      && mine.data.some((a) => a.status === 'completed'));

    const cancelled = await call('PATCH', `/api/appointments/${booked.data.id}/cancel`, null, token);
    check('appointment cancelled', cancelled.data.status === 'cancelled');

    const rebook = await call('POST', '/api/appointments',
      { doctorId: doctor.id, date, time, reason: 'Rebook after cancel' }, token);
    check('slot free again after cancel', rebook.status === 201);

    const admin = await call('POST', '/api/auth/login',
      { email: 'admin@cliniccare.app', password: 'Admin@123' });
    check('admin login', admin.data.user.role === 'admin');
    const stats = await call('GET', '/api/admin/stats', null, admin.data.token);
    check('admin stats', stats.data.doctors === 8 && stats.data.totalAppointments >= 4);
    const completed = await call('PATCH',
      `/api/admin/appointments/${rebook.data.id}/status`, { status: 'completed' }, admin.data.token);
    check('admin marks completed', completed.data.status === 'completed');
    const denied = await call('GET', '/api/admin/stats', null, token);
    check('patient blocked from admin', denied.status === 403);
  } finally {
    server.kill();
    fs.rmSync(dataFile, { force: true });
  }
  console.log(failed ? `\n${failed} test(s) failed.` : '\nAll tests passed.');
  process.exit(failed ? 1 : 0);
}
main().catch((err) => { console.error(err); process.exit(1); });
