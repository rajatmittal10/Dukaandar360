import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BUSINESS_TYPES, signupSchema, type AuthResponse, type SignupInput } from '@ims/shared';
import { api } from '@/lib/api';
import { applyServerErrors } from '@/lib/formErrors';
import { useAuth } from '@/features/auth/authStore';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Button, ErrorBanner, Field, SelectField } from '@/components/ui';

export function SignupPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setSession = useAuth((s) => s.setSession);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignupInput>({ resolver: zodResolver(signupSchema) });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const session = await api<AuthResponse>('/auth/signup', { method: 'POST', body: values });
      setSession(session);
      navigate('/', { replace: true });
    } catch (err) {
      applyServerErrors(err, setError);
    }
  });

  return (
    <AuthLayout title={t('auth.signupTitle')} subtitle={t('auth.signupSubtitle')}>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <ErrorBanner message={errors.root?.message} />
        <Field label={t('auth.businessName')} placeholder={t('auth.businessNameHint')} {...register('shopName')} error={errors.shopName?.message} />
        <SelectField label={t('auth.whatSell')} defaultValue="" {...register('businessType')} error={errors.businessType?.message}>
          <option value="" disabled>
            {t('auth.chooseOne')}
          </option>
          {BUSINESS_TYPES.map((b) => (
            <option key={b} value={b}>
              {t(`labels.business.${b}`)}
            </option>
          ))}
        </SelectField>
        <Field label={t('auth.yourName')} autoComplete="name" {...register('name')} error={errors.name?.message} />
        <Field label={t('auth.email')} type="email" autoComplete="email" {...register('email')} error={errors.email?.message} />
        <Field label={t('auth.password')} type="password" autoComplete="new-password" {...register('password')} error={errors.password?.message} />
        <Button type="submit" loading={isSubmitting} className="w-full">
          {t('auth.createButton')}
        </Button>
      </form>
      <p className="mt-6 text-stone-600">
        {t('auth.haveAccount')}{' '}
        <Link to="/login" className="font-medium text-brand-700 hover:underline">
          {t('auth.loginTitle')}
        </Link>
      </p>
    </AuthLayout>
  );
}
