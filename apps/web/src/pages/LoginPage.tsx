import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { loginSchema, type AuthResponse, type LoginInput } from '@ims/shared';
import { api } from '@/lib/api';
import { applyServerErrors } from '@/lib/formErrors';
import { useAuth } from '@/features/auth/authStore';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Button, ErrorBanner, Field } from '@/components/ui';

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setSession = useAuth((s) => s.setSession);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) }); // same rules as the server

  const onSubmit = handleSubmit(async (values) => {
    try {
      const session = await api<AuthResponse>('/auth/login', { method: 'POST', body: values });
      setSession(session);
      navigate('/', { replace: true });
    } catch (err) {
      applyServerErrors(err, setError);
    }
  });

  return (
    <AuthLayout title={t('auth.loginTitle')} subtitle={t('auth.loginSubtitle')}>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <ErrorBanner message={errors.root?.message} />
        <Field label={t('auth.email')} type="email" autoComplete="email" {...register('email')} error={errors.email?.message} />
        <Field label={t('auth.password')} type="password" autoComplete="current-password" {...register('password')} error={errors.password?.message} />
        <Button type="submit" loading={isSubmitting} className="w-full">
          {t('auth.loginButton')}
        </Button>
      </form>
      <p className="mt-6 text-stone-600">
        {t('auth.newHere')}{' '}
        <Link to="/signup" className="font-medium text-brand-700 hover:underline">
          {t('auth.createAccount')}
        </Link>
      </p>
    </AuthLayout>
  );
}
