import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { staffLoginSchema, staffPasswordSchema, type EmployeeDTO, type StaffLoginDTO } from '@ims/shared';
import i18n from '@/i18n';
import { Modal } from '@/components/Modal';
import { Button, ErrorBanner, Field } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useCreateLogin, useResetLoginPassword, useSetLoginActive } from './api';

const messageOf = (err: unknown) =>
  err instanceof ApiError && err.fields
    ? (Object.values(err.fields).flat().filter(Boolean)[0] ?? err.message)
    : err instanceof Error
      ? err.message
      : i18n.t('common.couldNotSave');

/**
 * The owner gives a staff member their own login. Staff can bill, add stock and
 * collect udhaar; profit, Money, Staff and Settings stay with the owner.
 */
export function StaffLoginCard({ employee, login }: { employee: EmployeeDTO; login: StaffLoginDTO | null }) {
  const { t } = useTranslation();
  const [form, setForm] = useState<'create' | 'password' | null>(null);
  const setActive = useSetLoginActive(employee.id);
  const [error, setError] = useState<string>();

  async function toggle(isActive: boolean) {
    if (!isActive && !confirm(t('login.turnOffConfirm', { name: employee.name }))) return;
    setError(undefined);
    try {
      await setActive.mutateAsync(isActive);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  return (
    <section className="card mt-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[17px] font-semibold">
          <KeyRound size={17} className="text-stone-500" /> {t('login.title')}
        </h2>
        {login && (
          <span
            className={
              login.isActive
                ? 'rounded-full bg-green-50 px-2.5 py-0.5 text-[13px] font-medium text-green-700'
                : 'rounded-full bg-stone-100 px-2.5 py-0.5 text-[13px] font-medium text-stone-600'
            }
          >
            {login.isActive ? t('login.on') : t('login.off')}
          </span>
        )}
      </div>

      <div className="mt-2">
        <ErrorBanner message={error} />
      </div>

      {login ? (
        <>
          <p className="mt-1 text-[15px]">
            <span className="font-medium">{login.email}</span>
            <span className="text-stone-500"> · {t('login.since', { date: formatDate(login.createdAt) })}</span>
          </p>
          {!login.isActive && <p className="mt-1 text-[14px] text-stone-600">{t('login.offBody', { name: employee.name })}</p>}
          <p className="mt-2 text-[13px] text-stone-500">{t('login.canDo')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {login.isActive ? (
              <>
                <Button variant="secondary" onClick={() => setForm('password')}>
                  {t('login.changePassword')}
                </Button>
                <Button variant="danger" onClick={() => toggle(false)} loading={setActive.isPending}>
                  {t('login.turnOff')}
                </Button>
              </>
            ) : (
              employee.isActive && (
                <Button variant="secondary" onClick={() => toggle(true)} loading={setActive.isPending}>
                  {t('login.turnOn')}
                </Button>
              )
            )}
          </div>
        </>
      ) : employee.isActive ? (
        <>
          <p className="mt-1 text-[15px] text-stone-700">{t('login.none', { name: employee.name })}</p>
          <p className="mt-1 text-[13px] text-stone-500">{t('login.canDo')}</p>
          <Button className="mt-3" onClick={() => setForm('create')}>
            {t('login.give')}
          </Button>
        </>
      ) : (
        <p className="mt-1 text-[14px] text-stone-500">{t('login.leftNoLogin')}</p>
      )}

      <Modal
        open={form !== null}
        onClose={() => setForm(null)}
        title={form === 'password' ? t('login.changeTitle', { name: employee.name }) : t('login.giveTitle', { name: employee.name })}
      >
        {form && <LoginForm mode={form} employee={employee} onDone={() => setForm(null)} />}
      </Modal>
    </section>
  );
}

function LoginForm({ mode, employee, onDone }: { mode: 'create' | 'password'; employee: EmployeeDTO; onDone: () => void }) {
  const { t } = useTranslation();
  const create = useCreateLogin(employee.id);
  const reset = useResetLoginPassword(employee.id);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string>();
  const [doneEmail, setDoneEmail] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    // Same rules as the server (shared), so mistakes show at once.
    const check = mode === 'create' ? staffLoginSchema.safeParse({ email, password }) : staffPasswordSchema.safeParse({ password });
    if (!check.success) return setError(check.error.issues[0]?.message);
    try {
      if (mode === 'create') {
        const login = await create.mutateAsync({ email, password });
        setDoneEmail(login.email);
      } else {
        await reset.mutateAsync(password);
      }
      setSaved(true);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  if (saved) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-[17px] font-semibold text-green-700">
          <CheckCircle2 size={20} /> {mode === 'create' ? t('login.ready') : t('login.changed')}
        </div>
        {doneEmail && (
          <p className="rounded-[12px] bg-stone-50 px-3.5 py-2.5 text-[15px]">
            {t('auth.email')}: <span className="font-medium">{doneEmail}</span>
          </p>
        )}
        <p className="text-[14px] text-stone-600">
          {mode === 'create' ? t('login.readyBody', { name: employee.name }) : t('login.changedBody', { name: employee.name })}
        </p>
        <div className="flex justify-end">
          <Button onClick={onDone}>{t('login.done')}</Button>
        </div>
      </div>
    );
  }

  return (
    // autoComplete off/new-password: stops the browser filling in the OWNER's saved email and password here.
    <form onSubmit={submit} className="space-y-4" autoComplete="off">
      <ErrorBanner message={error} />
      {mode === 'create' && (
        <Field
          label={t('login.email')}
          type="email"
          name="staff-login-email"
          autoComplete="off"
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      )}
      <div>
        <Field
          label={mode === 'create' ? t('login.password') : t('login.newPassword')}
          type={show ? 'text' : 'password'}
          name="staff-login-password"
          autoComplete="new-password"
          autoFocus={mode === 'password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <label className="mt-2 flex items-center gap-2 text-[13px] text-stone-600">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
          {t('login.showPassword')}
        </label>
      </div>
      <p className="text-[13px] text-stone-500">
        {mode === 'create' && <>{t('login.emailHint')} </>}
        {t('login.passwordHint', { name: employee.name })}
      </p>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" loading={create.isPending || reset.isPending}>
          {mode === 'create' ? t('login.create') : t('login.savePassword')}
        </Button>
      </div>
    </form>
  );
}
