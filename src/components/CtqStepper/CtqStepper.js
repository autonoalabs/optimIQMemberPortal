'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/apiClient.js';
import { isRequiredQuestion } from '@/lib/ctq/priority.mjs';
import styles from './CtqStepper.module.css';

export default function CtqStepper({ title, formTitle, scored, optional = false, steps, initialAnswers, initialStep, canWrite, submitted = false, segment }) {
  const router = useRouter();
  const [step, setStep] = useState(Math.min(Math.max(initialStep, 1), Math.max(steps.length, 1)));
  const [answers, setAnswers] = useState(initialAnswers);
  const [visitedSteps, setVisitedSteps] = useState(new Set([Math.min(Math.max(initialStep, 1), Math.max(steps.length, 1))]));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [msgType, setMsgType] = useState('err');
  const firstQuestionRef = useRef(null);
  const firstQuestionGroupRef = useRef(null);
  const focusOnStepChange = useRef(false);

  const cur = steps[step - 1];
  const last = step >= steps.length;
  const needed = isRequiredQuestion;
  const stepDone = (s) => s.questions.every((qn) => !needed(qn) || answers[qn.id]);
  const allDone = optional || steps.every(stepDone);
  const totalQuestions = steps.reduce((total, s) => total + s.questions.length, 0);
  const answeredQuestions = steps.reduce((total, s) => total + s.questions.filter((qn) => answers[qn.id]).length, 0);
  const progress = totalQuestions ? Math.round((answeredQuestions / totalQuestions) * 100) : Math.round((step / steps.length) * 100);
  const audience = { consultant: 'Consultant', firm: 'Consulting firm', client: 'Client' }[segment] || 'Application';

  function focusFirstQuestion() {
    const target = firstQuestionRef.current?.matches(':disabled') ? firstQuestionGroupRef.current : firstQuestionRef.current;
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!focusOnStepChange.current) return;
    focusOnStepChange.current = false;
    focusFirstQuestion();
  }, [step]);

  async function save(nextStep) {
    if (!canWrite || submitted || !steps.length) return;
    await api('/api/ctq/draft', { method: 'POST', body: { step: nextStep, answers: Object.fromEntries(Object.entries(answers).filter(([, v]) => v)) } });
  }

  async function run(fn, type = 'err') {
    setBusy(true); setMsg(''); setMsgType(type);
    try { await fn(); } catch (e) { setMsg(e.message); setMsgType('err'); }
    setBusy(false);
  }

  const go = (delta) => run(async () => {
    if (delta > 0) {
      const curStep = steps[step - 1];
      const missing = curStep.questions.filter((qn) => needed(qn) && !answers[qn.id]);
      if (missing.length) {
        setMsg('Please answer all required questions on this step before continuing.');
        setMsgType('err');
        setTimeout(() => focusFirstQuestion(), 0);
        return;
      }
    }
    const n = Math.min(Math.max(step + delta, 1), steps.length);
    await save(n);
    setVisitedSteps((prev) => new Set([...prev, n]));
    focusOnStepChange.current = n !== step;
    setStep(n);
  });

  function selectStep(index) {
    if (index === step) {
      focusFirstQuestion();
      return;
    }
    setVisitedSteps((prev) => new Set([...prev, index]));
    focusOnStepChange.current = true;
    setStep(index);
  }

  const submit = () => run(async () => {
    await save(step);
    await api('/api/ctq/submit', { method: 'POST', body: {} });
    router.replace(`/${segment}/ctq`);
    router.refresh();
  });

  if (!steps.length) {
    return (
      <div className={styles.wrap}>
        <header className={styles.formHeader}>
          <div>
            <p className={styles.eyebrow}>{audience} application</p>
            <h1>{submitted ? 'Your CTQ submission' : 'Complete your CTQ form'}</h1>
            <p className={styles.intro}>{submitted ? 'Your submitted form is read-only.' : 'Complete the questions in each step. You can save a draft and edit your answers until final submission.'}</p>
          </div>
        </header>
        <div className={styles.notice}><span aria-hidden="true">i</span>The {formTitle} question set has not been configured yet.</div>
        {msg && <p className={styles.err}>{msg}</p>}
        {!submitted && <div className={styles.actions}><button className={styles.primary} disabled={busy || !canWrite} onClick={submit}>Continue to workspace</button></div>}
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      <header className={styles.formHeader}>
        <div>
          <p className={styles.eyebrow}>{audience} application</p>
          <h1>{submitted ? 'Your CTQ submission' : 'Complete your CTQ form'}</h1>
                    <p className={styles.intro}>{submitted ? 'Your submitted form is read-only. You can review your answers below.' : optional ? 'This step is optional. Answer what you know or skip it for now.' : 'Complete the questions in each step. You can save a draft and edit your answers until final submission.'}</p>
        </div>
        <span className={submitted ? styles.submitted : styles.draft}><i />{submitted ? 'Submitted' : optional ? 'Optional' : 'Draft in progress'}</span>
      </header>
      <div className={styles.notice}><span aria-hidden="true">i</span>{submitted ? 'Your answers are locked after submission.' : optional ? 'Only answer what you know. Each question is optional. Once submitted, your answers are locked.' : 'Your answers can be changed until final submission. Save a draft whenever you need to pause.'}</div>
      <div className={styles.progress}>
        <div className={styles.progressTrack}><span style={{ width: `${progress}%` }} /></div>
        <div className={styles.progressCaption}><span>CTQ form progress</span><b>Step {step} of {steps.length}</b></div>
      </div>
      {!optional && <div className={styles.indicatorLegend}><b>Question indicators</b><span><i className={styles.requiredDot} />Required</span><span><i className={styles.recommendedDot} />Recommended</span><span><i className={styles.optionalDot} />Optional</span></div>}
      <ol className={styles.steps}>
        {steps.map((s, i) => (
          <li key={s.code} className={i + 1 === step ? styles.on : (visitedSteps.has(i + 1) && stepDone(s)) ? styles.done : ''}>
            <button type="button" onClick={() => selectStep(i + 1)} disabled={busy}>Step {i + 1}</button>
          </li>
        ))}
      </ol>
      <section className={styles.card}>
        <div className={styles.stepHeading}>
          <div><p className={styles.eyebrow}>CTQ form</p><h2>Step {step}</h2></div>
          <span className={styles.questionCount}>{cur.questions.length} question{cur.questions.length === 1 ? '' : 's'}</span>
        </div>
        {cur.about && <p className={styles.intro}>{cur.about}</p>}
      </section>
      <div className={styles.questionGrid}>
        {cur.questions.map((qn, index) => (
          <fieldset key={qn.id} className={styles.q} disabled={!canWrite || submitted}>
            <legend ref={index === 0 ? firstQuestionGroupRef : undefined} tabIndex={index === 0 ? -1 : undefined}>{qn.text}{!optional && (needed(qn) ? <><span className={styles.requiredMark}>*</span><i className={styles.requiredDot} /></> : <i className={qn.tier === 'good_to_have' ? styles.recommendedDot : styles.optionalDot} />)}</legend>
            <select
              ref={index === 0 ? firstQuestionRef : undefined}
              aria-label={qn.text}
              style={{ scrollMarginTop: 80 }}
              value={answers[qn.id] ?? ''}
              onChange={(e) => setAnswers((a) => ({ ...a, [qn.id]: e.target.value ? Number(e.target.value) : '' }))}
            >
              <option value="">Select an answer</option>
              {qn.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </fieldset>
        ))}
      </div>
      {msg && <p className={styles[msgType]} role={msgType === 'err' ? 'alert' : 'status'}>{msg}</p>}
      {!submitted && <div className={styles.actions}>
        {!optional && <button className={styles.ghost} disabled={busy || step === 1} onClick={() => go(-1)}>Back</button>}
        {canWrite && <button className={styles.ghost} disabled={busy} onClick={() => run(async () => { await save(step); setMsg('Draft saved'); setMsgType('ok'); }, 'ok')}>Save draft</button>}
        {optional && <button className={styles.ghost} disabled={busy} onClick={() => { router.replace(`/${segment}`); router.refresh(); }}>Skip for now</button>}
        {!last
          ? <button className={styles.primary} disabled={busy} onClick={() => go(1)}>Save &amp; continue</button>
          : <button className={styles.primary} disabled={busy || !allDone || !canWrite} onClick={submit}>Submit CTQ form</button>}
      </div>}
      {!submitted && !last && <p className={styles.note}>Next: Step {step + 1}</p>}
      {!submitted && last && !allDone && <p className={styles.note}>Answer every required question across all steps to submit.</p>}
    </div>
  );
}
