'use client';
import { useState } from 'react';
import { api } from '@/lib/apiClient.js';
import ui from '@/components/ui/ui.module.css';
import s from './ratings.module.css';

const TIERS = [['must_have', 'Must-have'], ['good_to_have', 'Good-to-have'], ['luxury', 'Luxury']];
const IND = { must_have: 'Required', good_to_have: 'Recommended', luxury: 'Optional' };
const tierLabel = (t) => TIERS.find((x) => x[0] === t)?.[1] || t;
const blank = (scored = true) => ({ label: '', rating: scored ? '' : 0 });

export default function RatingsClient({ initial, canWrite, formCode = 'consultant_ctq' }) {
  const scored = formCode === 'consultant_ctq';
  const showTier = formCode !== 'client_ctq';
  const [data, setData] = useState(initial);
  const [open, setOpen] = useState({});
  const [catForm, setCatForm] = useState(null);
  const [fieldForm, setFieldForm] = useState(null);
  const [msg, setMsg] = useState({ text: '', err: false });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const { categories, fields } = data;

  async function call(body) {
    setSaving(true);
    setError('');
    try {
      const r = await api('/api/admin/rating-master', { method: 'POST', body: { ...body, form: formCode } });
      setData({ categories: r.categories, fields: r.fields });
      setMsg({ text: r.note || 'Saved - applies to new submissions', err: false });
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  const suggestCode = () => {
    for (let i = 0; i < 26; i++) {
      const c = String.fromCharCode(65 + i);
      if (!categories.some((x) => x.code === c)) return c;
    }
    return '';
  };

  async function saveCategory(e) {
    e.preventDefault();
    const ok = await call({ action: catForm.mode === 'add' ? 'category.add' : 'category.edit', code: catForm.code, name: catForm.name });
    if (ok) { setOpen((o) => ({ ...o, [catForm.code]: true })); setCatForm(null); }
  }

  async function deleteCategory(c) {
    const n = fields.filter((f) => f.category === c.code).length;
    if (window.confirm(`Delete category "${c.name}" and its ${n} question(s)?`)) await call({ action: 'category.delete', code: c.code });
  }

  function openField(category, f) {
    setError('');
    setFieldForm(f
      ? { id: f.id, category, name: f.name, tier: f.tier, options: f.options.map((o) => ({ ...o })) }
      : { category, name: '', tier: 'good_to_have', options: [blank(scored), blank(scored), blank(scored), blank(scored)] });
  }

  const setOpt = (i, k, v) => setFieldForm((f) => ({ ...f, options: f.options.map((o, j) => (j === i ? { ...o, [k]: v } : o)) }));
  const moveOpt = (i, d) => setFieldForm((f) => { const o = [...f.options]; [o[i], o[i + d]] = [o[i + d], o[i]]; return { ...f, options: o }; });

  async function saveField(e) {
    e.preventDefault();
    const ok = await call({
      action: 'field.save', id: fieldForm.id, category: fieldForm.category, name: fieldForm.name, tier: fieldForm.tier,
      options: fieldForm.options.map((o) => ({ id: o.id, label: o.label, rating: Number(o.rating) })),
    });
    if (ok) setFieldForm(null);
  }

  async function deleteField(f) {
    if (window.confirm(`Delete question ${f.code} "${f.name}"?`)) await call({ action: 'field.delete', id: f.id });
  }

  const totalOptions = fields.reduce((n, f) => n + f.options.length, 0);

  return (
    <>
      <div className={ui.grid}>
        <div className={ui.stat}><span>Categories</span><b>{categories.length}</b></div>
        <div className={ui.stat}><span>Questions</span><b>{fields.length}</b></div>
        <div className={ui.stat}><span>Dropdown options</span><b>{totalOptions}</b></div>
      </div>

      {canWrite && (
        <div className={ui.bar}>
          <button className={ui.btn} onClick={() => { setError(''); setCatForm({ mode: 'add', code: suggestCode(), name: '' }); }}>+ Add Category</button>
          <span className={`${ui.msg} ${msg.err ? ui.err : ui.ok}`}>{msg.text}</span>
        </div>
      )}
      <p className={ui.msg}>New questions start with 0% weight for every role — set their weights in the Weightage Manager.</p>

      {categories.map((c) => {
        const list = fields.filter((f) => f.category === c.code);
        const isOpen = open[c.code];
        return (
          <div className={ui.card} key={c.code}>
            <div className={s.head} onClick={() => setOpen({ ...open, [c.code]: !isOpen })}>
              <span className={s.badge}>{c.code}</span>
              <div className={s.grow}><b>{c.name}</b><div className={ui.msg}>{list.length} question(s)</div></div>
              {canWrite && (
                <div className={s.row} onClick={(e) => e.stopPropagation()}>
                  <button className={`${ui.btnGhost} ${s.small}`} onClick={() => openField(c.code)}>+ Question</button>
                  <button className={`${ui.btnGhost} ${s.small}`} onClick={() => { setError(''); setCatForm({ mode: 'edit', code: c.code, name: c.name }); }}>Edit</button>
                  <button className={`${s.danger} ${s.small}`} onClick={() => deleteCategory(c)}>Delete</button>
                </div>
              )}
              <span>{isOpen ? '▴' : '▾'}</span>
            </div>
            {isOpen && (
              <div>
                {list.length === 0 && <p className={ui.msg}>No questions yet.</p>}
                {list.map((f) => (
                  <div className={s.field} key={f.id}>
                    <div className={s.head}>
                      <span className={ui.mono}>{f.code}</span>
                      <b className={s.grow}>{f.name}{!f.active && ' (inactive)'}</b>
                      {showTier && <span className={ui.pill}>{scored ? tierLabel(f.tier) : IND[f.tier]}</span>}
                      {canWrite && (<>
                        <button className={`${ui.btnGhost} ${s.small}`} onClick={() => openField(c.code, f)}>Edit</button>
                        <button className={`${s.danger} ${s.small}`} onClick={() => deleteField(f)}>Delete</button>
                      </>)}
                    </div>
                    <div className={s.opts}>
                      {f.options.map((o, i) => (
                        <div className={s.opt} key={o.id}><span>{i + 1}. {o.label}</span>{scored && <b className={ui.mono}>{o.rating.toFixed(2)}</b>}</div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {catForm && (
        <div className={s.bg} onClick={() => setCatForm(null)}>
          <form className={s.modal} onClick={(e) => e.stopPropagation()} onSubmit={saveCategory}>
            <button type="button" className={s.close} onClick={() => setCatForm(null)} aria-label="Close">×</button>
            <h2>{catForm.mode === 'add' ? 'Add Category' : 'Edit Category'}</h2>
            <div className={s.stack}>
              <label>Code (1-3 letters)
                <input value={catForm.code} maxLength={3} required disabled={catForm.mode === 'edit'}
                  onChange={(e) => setCatForm({ ...catForm, code: e.target.value.toUpperCase().replace(/[^A-Z]/g, '') })} />
              </label>
              <label>Category Name
                <input value={catForm.name} required autoFocus onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} />
              </label>
            </div>
            {error && <p className={`${ui.msg} ${ui.err}`}>{error}</p>}
            <div className={s.actions}>
              <button type="button" className={ui.btnGhost} onClick={() => setCatForm(null)}>Cancel</button>
              <button className={ui.btn} disabled={saving} aria-busy={saving}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}

      {fieldForm && (
        <div className={s.bg} onClick={() => setFieldForm(null)}>
          <form className={`${s.modal} ${s.wide}`} onClick={(e) => e.stopPropagation()} onSubmit={saveField}>
            <button type="button" className={s.close} onClick={() => setFieldForm(null)} aria-label="Close">×</button>
            <h2>{fieldForm.id ? 'Edit Question' : 'Add Question'}</h2>
            <p className={ui.msg}>Category: <b>{fieldForm.category} · {categories.find((c) => c.code === fieldForm.category)?.name}</b></p>
            <div className={s.two}>
              <label>Question / Field Name
                <input value={fieldForm.name} required autoFocus onChange={(e) => setFieldForm({ ...fieldForm, name: e.target.value })} />
              </label>
              <label hidden={!showTier}>{scored ? 'Priority Tier' : 'Question indicator'}
                <select value={fieldForm.tier} onChange={(e) => setFieldForm({ ...fieldForm, tier: e.target.value })}>
                  {TIERS.map(([v, l]) => <option key={v} value={v}>{scored ? l : IND[v]}</option>)}
                </select>
              </label>
            </div>
            <h3>Dropdown Options &amp; Ratings (0–1)</h3>
            {fieldForm.options.map((o, i) => (
              <div className={s.optRow} style={scored ? undefined : { gridTemplateColumns: '24px 1fr auto' }} key={o.id || `n${i}`}>
                <span>{i + 1}</span>
                <input value={o.label} required placeholder="Option text" onChange={(e) => setOpt(i, 'label', e.target.value)} />
                {scored && <input type="number" min="0" max="1" step="0.01" required aria-label={`Rating for ${fieldForm.name}, option ${o.label || i + 1}`} value={o.rating} onChange={(e) => setOpt(i, 'rating', e.target.value)} />}
                <div className={s.row}>
                  <button type="button" className={`${ui.btnGhost} ${s.small}`} disabled={i === 0} onClick={() => moveOpt(i, -1)}>↑</button>
                  <button type="button" className={`${ui.btnGhost} ${s.small}`} disabled={i === fieldForm.options.length - 1} onClick={() => moveOpt(i, 1)}>↓</button>
                  <button type="button" className={`${s.danger} ${s.small}`} disabled={fieldForm.options.length <= 2}
                    onClick={() => setFieldForm({ ...fieldForm, options: fieldForm.options.filter((_, j) => j !== i) })}>✕</button>
                </div>
              </div>
            ))}
            <button type="button" className={`${ui.btnGhost} ${s.small}`} onClick={() => setFieldForm({ ...fieldForm, options: [...fieldForm.options, blank(scored)] })}>+ Add Option</button>
            {error && <p className={`${ui.msg} ${ui.err}`}>{error}</p>}
            <div className={s.actions}>
              <button type="button" className={ui.btnGhost} onClick={() => setFieldForm(null)}>Cancel</button>
              <button className={ui.btn} disabled={saving} aria-busy={saving}>{saving ? 'Saving…' : 'Save Question'}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
