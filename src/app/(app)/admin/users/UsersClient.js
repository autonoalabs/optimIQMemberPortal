'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/apiClient.js';
import { isStaffRole } from '@/lib/roles.mjs';
import ui from '@/components/ui/ui.module.css';

export default function UsersClient({ roles }) {
  const router = useRouter();
  const [msg, setMsg] = useState({ text: '', err: false });

  const [type, setType] = useState('staff');
  const staffRoles = roles.filter(isStaffRole);

  async function create(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form));
    try {
      const body = { ...f, ...(f.userType === 'staff' ? { roleId: Number(f.roleId) } : {}) };
      await api('/api/admin/users', { method: 'POST', body });
      setMsg({ text: 'User created. They must change the temporary password at first sign-in.', err: false });
      form.reset();
      setType('staff');
      router.refresh();
    } catch (err) { setMsg({ text: err.message, err: true }); }
  }

  return (
    <form className={ui.card} onSubmit={create} style={{ marginTop: 20 }}>
      <h3>Provision a user</h3>
      <div className={ui.formGrid}>
        <label>Full name<input name="fullName" required maxLength={255} /></label>
        <label>Email<input name="email" type="email" required maxLength={255} /></label>
        <label>User type
          <select name="userType" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="staff">OptimIQ staff</option><option value="consultant">Consultant</option>
            <option value="firm">Consulting firm</option><option value="client">Client</option>
          </select>
        </label>
        {type === 'staff' && (
          <label>Access role
            <select name="roleId" defaultValue={staffRoles.find((r) => r.code === 'staff_internal')?.id}>
              {staffRoles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </label>
        )}
        <label>Temporary password<input name="password" type="password" required minLength={12} maxLength={100} autoComplete="new-password" /></label>
      </div>
      <div className={ui.bar}>
        <button className={ui.btn}>Create user</button>
        <span className={`${ui.msg} ${msg.err ? ui.err : ui.ok}`}>{msg.text}</span>
      </div>
    </form>
  );
}
