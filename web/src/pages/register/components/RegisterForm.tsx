import GoogleMark from '../../../components/google-mark/GoogleMark';
import { useMutation } from '@tanstack/react-query';
import { useMountedRef } from '../../../hooks/useMountedRef';
import ActionButton from '../../../components/action-button/ActionButton';
import { ErrorState } from '../../../components/request-state/RequestState';
import { routes } from '../../../routes/paths';
import { FirebaseError } from 'firebase/app';
import type { User } from 'firebase/auth';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

import { ApiError, ApiTransportError } from '../../../resources/client/http';
import {
  AuthFlowError,
  completeRegistration,
  logout,
  register,
} from '../../../resources/auth/flow';
import type { RegisterProfileInput } from '../../../resources/api/auth/contract';
import { CURRENT_LEGAL_VERSIONS } from '../../../resources/auth/legal';
import {
  validateEmail,
  validateName,
  validatePassword,
  validatePasswordConfirmation,
  validatePhone,
  validateUsername,
} from '../../../resources/auth/validation';
import EmailAlreadyRegisteredNotice from './EmailAlreadyRegisteredNotice';

type RegisterField =
  | 'username'
  | 'name'
  | 'email'
  | 'phone'
  | 'password'
  | 'passwordConfirmation'
  | 'bio'
  | 'hometown';

type RegisterValues = Record<RegisterField, string>;
type RegisterErrors = Partial<Record<RegisterField, string>>;

const initialValues: RegisterValues = {
  username: '',
  name: '',
  email: '',
  phone: '',
  password: '',
  passwordConfirmation: '',
  bio: '',
  hometown: '',
};

function getFieldError(
  field: RegisterField,
  values: RegisterValues,
): string | undefined {
  switch (field) {
    case 'username':
      return validateUsername(values.username);
    case 'name':
      return validateName(values.name);
    case 'email':
      return validateEmail(values.email);
    case 'phone':
      return validatePhone(values.phone);
    case 'password':
      return validatePassword(values.password);
    case 'passwordConfirmation':
      return validatePasswordConfirmation(
        values.passwordConfirmation,
        values.password,
      );
    case 'bio':
    case 'hometown':
      return undefined;
  }
}

function withFieldError(
  errors: RegisterErrors,
  field: RegisterField,
  error: string | undefined,
): RegisterErrors {
  const nextErrors = { ...errors };

  if (error) {
    nextErrors[field] = error;
  } else {
    delete nextErrors[field];
  }

  return nextErrors;
}

function buildProfileInput(values: RegisterValues): RegisterProfileInput {
  const profile: RegisterProfileInput = {
    username: values.username.trim(),
    name: values.name.trim(),
    ...CURRENT_LEGAL_VERSIONS,
  };

  const phone = values.phone.trim();
  const bio = values.bio.trim();
  const hometown = values.hometown.trim();

  if (phone) {
    profile.phone = phone;
  }

  if (bio) {
    profile.bio = bio;
  }

  if (hometown) {
    profile.hometown = hometown;
  }

  return profile;
}

function getSubmitErrorMessage(error: unknown): string {
  if (error instanceof AuthFlowError) return error.message;
  if (error instanceof ApiError) {
    if (error.status === 400) {
      return 'Dados inválidos. Revise os campos e tente novamente.';
    }

    if (error.status === 401) {
      return 'Não foi possível validar sua autenticação. Tente novamente.';
    }

    if (error.status === 403) {
      return 'Seu perfil está suspenso.';
    }

    if (error.status === 409) {
      return 'Este nome de usuário já está em uso ou esta conta já foi cadastrada.';
    }

    return 'Não foi possível concluir o cadastro. Tente novamente.';
  }

  if (error instanceof FirebaseError) {
    if (error.code === 'auth/invalid-email') {
      return 'Informe um e-mail válido.';
    }

    if (error.code === 'auth/weak-password') {
      return 'A senha é muito fraca. Escolha uma senha mais forte.';
    }

    if (
      error.code === 'auth/email-already-in-use' ||
      error.code === 'auth/invalid-credential' ||
      error.code === 'auth/wrong-password'
    ) {
      return 'Este e-mail já está cadastrado. Faça login ou use outro e-mail.';
    }

    if (error.code === 'auth/network-request-failed') {
      return 'Falha de conexão. Verifique sua internet e tente novamente.';
    }

    return 'Não foi possível criar a conta. Tente novamente.';
  }

  if (error instanceof ApiTransportError) return error.message;

  if (error instanceof TypeError) {
    return 'Falha de conexão. Verifique sua internet e tente novamente.';
  }

  return 'Não foi possível concluir o cadastro. Tente novamente.';
}

export default function RegisterForm({
  user: initialUser = null,
}: {
  user?: User | null;
}) {
  const [registrationUser] = useState(initialUser);
  const user = initialUser ? registrationUser : null;
  const [values, setValues] = useState(() => ({
    ...initialValues,
    email: user?.email ?? '',
    name: user?.displayName ?? '',
  }));
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [acceptedLegalDocuments, setAcceptedLegalDocuments] = useState(false);
  const [showLegalError, setShowLegalError] = useState(false);
  const [emailAlreadyRegistered, setEmailAlreadyRegistered] = useState(false);
  const legalAcceptance = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const mounted = useMountedRef();
  const registration = useMutation({
    mutationFn: () =>
      user
        ? completeRegistration(user.uid, buildProfileInput(values))
        : register(
            values.email.trim(),
            values.password,
            buildProfileInput(values),
          ),
  });
  const exit = useMutation({ mutationFn: logout });
  const isSubmitting = registration.isPending || exit.isPending;
  const submitError = exit.error
    ? 'Não foi possível sair. Tente novamente.'
    : registration.error && getSubmitErrorMessage(registration.error);

  function validateField(field: RegisterField, nextValues: RegisterValues) {
    if (user && ['email', 'password', 'passwordConfirmation'].includes(field))
      return undefined;
    return getFieldError(field, nextValues);
  }

  function handleChange(field: RegisterField, value: string) {
    if (field === 'email') {
      setEmailAlreadyRegistered(false);
    }
    const nextValues = { ...values, [field]: value };
    setValues(nextValues);

    setErrors((currentErrors) => {
      const fieldsToValidate: RegisterField[] = [];

      if (currentErrors[field]) {
        fieldsToValidate.push(field);
      }

      if (field === 'password' && currentErrors.passwordConfirmation) {
        fieldsToValidate.push('passwordConfirmation');
      }

      if (fieldsToValidate.length === 0) {
        return currentErrors;
      }

      return fieldsToValidate.reduce(
        (nextErrors, fieldToValidate) =>
          withFieldError(
            nextErrors,
            fieldToValidate,
            validateField(fieldToValidate, nextValues),
          ),
        currentErrors,
      );
    });
  }

  function handleBlur(field: RegisterField) {
    setErrors((currentErrors) =>
      withFieldError(currentErrors, field, validateField(field, values)),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    const nextErrors = (Object.keys(values) as RegisterField[]).reduce(
      (currentErrors, field) =>
        withFieldError(currentErrors, field, validateField(field, values)),
      {} as RegisterErrors,
    );

    setErrors(nextErrors);
    setShowLegalError(!acceptedLegalDocuments);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    if (!acceptedLegalDocuments) {
      legalAcceptance.current?.focus();
      return;
    }

    exit.reset();
    try {
      await registration.mutateAsync();
      if (!mounted.current) return;
      toast.success('Cadastro realizado com sucesso!', { duration: 5000 });
      navigate(routes.trips, { replace: true });
    } catch {
      // O formulário preserva os campos e exibe o erro da mutação.
    }
  }

  async function handleSwitchAccount() {
    if (isSubmitting) return;
    registration.reset();
    try {
      await exit.mutateAsync();
      if (mounted.current) navigate(routes.login, { replace: true });
    } catch {
      // O formulário exibe o erro da mutação.
    }
  }

  return (
    <>
      <header className="auth-heading">
        <h1 className="register-form__title" id="register-title">
          {user
            ? 'Complete seu cadastro no TripShare'
            : 'Crie sua conta no TripShare'}
        </h1>
        <p className="register-form__subtitle">
          {user
            ? 'Sua conta já está conectada. Complete seu perfil para continuar.'
            : 'Preencha seus dados para começar'}
        </p>
      </header>

      {!user && (
        <div className="register-social">
          <button
            className="form-button button-secondary"
            type="button"
            disabled
          >
            <GoogleMark />
            Continuar com o Google
          </button>

          <div className="auth-divider">ou preencha com e-mail</div>
        </div>
      )}

      <form
        className="register-form"
        noValidate
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
      >
        <fieldset className="register-form__fields" disabled={isSubmitting}>
          <fieldset className="register-group">
            <legend>Dados pessoais</legend>
            <div className="register-group__fields">
              <div className="register-field">
                <label className="register-field__label" htmlFor="username">
                  Nome de usuário
                </label>
                <input
                  className="form-control register-field__input"
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  placeholder="Escolha um nome de usuário"
                  maxLength={50}
                  required
                  aria-invalid={Boolean(errors.username)}
                  aria-describedby={
                    errors.username ? 'username-error' : undefined
                  }
                  value={values.username}
                  onChange={(event) =>
                    handleChange('username', event.target.value)
                  }
                  onBlur={() => handleBlur('username')}
                />
                {errors.username && (
                  <p
                    className="register-field__error"
                    id="username-error"
                    role="alert"
                  >
                    {errors.username}
                  </p>
                )}
              </div>

              <div className="register-field">
                <label className="register-field__label" htmlFor="name">
                  Nome completo
                </label>
                <input
                  className="form-control register-field__input"
                  id="name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Seu nome completo"
                  maxLength={120}
                  required
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'name-error' : undefined}
                  value={values.name}
                  onChange={(event) => handleChange('name', event.target.value)}
                  onBlur={() => handleBlur('name')}
                />
                {errors.name && (
                  <p
                    className="register-field__error"
                    id="name-error"
                    role="alert"
                  >
                    {errors.name}
                  </p>
                )}
              </div>

              <div className="register-field">
                <label className="register-field__label" htmlFor="email">
                  E-mail
                </label>
                <input
                  className="form-control register-field__input"
                  id="email"
                  name="email"
                  type="email"
                  readOnly={Boolean(user)}
                  autoComplete="email"
                  placeholder="seu@email.com"
                  required
                  aria-invalid={Boolean(errors.email) || emailAlreadyRegistered}
                  aria-describedby={
                    errors.email || emailAlreadyRegistered
                      ? 'email-error'
                      : undefined
                  }
                  value={values.email}
                  onChange={(event) =>
                    handleChange('email', event.target.value)
                  }
                  onBlur={() => handleBlur('email')}
                />
                {errors.email && (
                  <p
                    className="register-field__error"
                    id="email-error"
                    role="alert"
                  >
                    {errors.email}
                  </p>
                )}
                {emailAlreadyRegistered && !errors.email && (
                  <EmailAlreadyRegisteredNotice />
                )}
              </div>

              <div className="register-field">
                <label className="register-field__label" htmlFor="phone">
                  Telefone (opcional)
                </label>
                <input
                  className="form-control register-field__input"
                  id="phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="(00) 00000-0000"
                  maxLength={32}
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={errors.phone ? 'phone-error' : undefined}
                  value={values.phone}
                  onChange={(event) =>
                    handleChange('phone', event.target.value)
                  }
                  onBlur={() => handleBlur('phone')}
                />
                {errors.phone && (
                  <p
                    className="register-field__error"
                    id="phone-error"
                    role="alert"
                  >
                    {errors.phone}
                  </p>
                )}
              </div>
            </div>
          </fieldset>
          {!user && (
            <fieldset className="register-group">
              <legend>Senha de acesso</legend>
              <div className="register-group__fields">
                {!user && (
                  <div className="register-field">
                    <label className="register-field__label" htmlFor="password">
                      Senha
                    </label>
                    <input
                      className="form-control register-field__input"
                      id="password"
                      name="password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="Escolha uma senha"
                      required
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={
                        errors.password ? 'password-error' : undefined
                      }
                      value={values.password}
                      onChange={(event) =>
                        handleChange('password', event.target.value)
                      }
                      onBlur={() => handleBlur('password')}
                    />
                    {errors.password && (
                      <p
                        className="register-field__error"
                        id="password-error"
                        role="alert"
                      >
                        {errors.password}
                      </p>
                    )}
                  </div>
                )}

                {!user && (
                  <div className="register-field">
                    <label
                      className="register-field__label"
                      htmlFor="password-confirmation"
                    >
                      Confirmação de senha
                    </label>
                    <input
                      className="form-control register-field__input"
                      id="password-confirmation"
                      name="passwordConfirmation"
                      type="password"
                      autoComplete="new-password"
                      placeholder="Repita sua senha"
                      required
                      aria-invalid={Boolean(errors.passwordConfirmation)}
                      aria-describedby={
                        errors.passwordConfirmation
                          ? 'password-confirmation-error'
                          : undefined
                      }
                      value={values.passwordConfirmation}
                      onChange={(event) =>
                        handleChange('passwordConfirmation', event.target.value)
                      }
                      onBlur={() => handleBlur('passwordConfirmation')}
                    />
                    {errors.passwordConfirmation && (
                      <p
                        className="register-field__error"
                        id="password-confirmation-error"
                        role="alert"
                      >
                        {errors.passwordConfirmation}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </fieldset>
          )}
          <fieldset className="register-group">
            <legend>Perfil opcional</legend>
            <div className="register-group__fields">
              <div className="register-field">
                <label className="register-field__label" htmlFor="bio">
                  Bio (opcional)
                </label>
                <textarea
                  className="form-control register-field__input register-field__textarea"
                  id="bio"
                  name="bio"
                  rows={3}
                  autoComplete="off"
                  placeholder="Conte um pouco sobre você"
                  aria-invalid={Boolean(errors.bio)}
                  aria-describedby={errors.bio ? 'bio-error' : undefined}
                  value={values.bio}
                  onChange={(event) => handleChange('bio', event.target.value)}
                />
                {errors.bio && (
                  <p
                    className="register-field__error"
                    id="bio-error"
                    role="alert"
                  >
                    {errors.bio}
                  </p>
                )}
              </div>

              <div className="register-field">
                <label className="register-field__label" htmlFor="hometown">
                  Cidade natal (opcional)
                </label>
                <input
                  className="form-control register-field__input"
                  id="hometown"
                  name="hometown"
                  type="text"
                  autoComplete="off"
                  placeholder="Ex.: Campina Grande, PB"
                  aria-invalid={Boolean(errors.hometown)}
                  aria-describedby={
                    errors.hometown ? 'hometown-error' : undefined
                  }
                  value={values.hometown}
                  onChange={(event) =>
                    handleChange('hometown', event.target.value)
                  }
                />
                {errors.hometown && (
                  <p
                    className="register-field__error"
                    id="hometown-error"
                    role="alert"
                  >
                    {errors.hometown}
                  </p>
                )}
              </div>
            </div>
          </fieldset>
          <div className="register-legal">
            <label className="register-legal__label" htmlFor="legal-acceptance">
              <input
                ref={legalAcceptance}
                id="legal-acceptance"
                name="legalAcceptance"
                type="checkbox"
                required
                checked={acceptedLegalDocuments}
                aria-invalid={showLegalError}
                aria-describedby={showLegalError ? 'legal-error' : undefined}
                onChange={(event) => {
                  setAcceptedLegalDocuments(event.target.checked);
                  setShowLegalError(false);
                }}
              />
              Li e aceito os Termos de Uso e a Política de Privacidade
            </label>
            {showLegalError && (
              <p className="register-field__error" id="legal-error" role="alert">
                Aceite os Termos de Uso e a Política de Privacidade para continuar.
              </p>
            )}
            <div className="register-legal__links">
              <a
                href={`${import.meta.env.BASE_URL}legal/terms-of-use-${CURRENT_LEGAL_VERSIONS.termsOfUseVersion}.html`}
                target="_blank"
                rel="noopener"
                aria-describedby="legal-document-note"
              >
                Termos de Uso
              </a>
              <a
                href={`${import.meta.env.BASE_URL}legal/privacy-policy-${CURRENT_LEGAL_VERSIONS.privacyPolicyVersion}.html`}
                target="_blank"
                rel="noopener"
                aria-describedby="legal-document-note"
              >
                Política de Privacidade
              </a>
            </div>
            <p id="legal-document-note" className="register-legal__note">
              Documentos de demonstração (MOCK). Os links abrem em nova aba.
            </p>
          </div>
        </fieldset>

        {submitError && <ErrorState>{submitError}</ErrorState>}

        <ActionButton
          className="form-button button-primary"
          type="submit"
          pending={registration.isPending}
          pendingLabel="Cadastrando..."
          disabled={exit.isPending}
        >
          Cadastrar
        </ActionButton>
      </form>
      {user ? (
        <button
          className="form-button button-secondary"
          type="button"
          disabled={isSubmitting}
          onClick={() => void handleSwitchAccount()}
        >
          Usar outra conta
        </button>
      ) : (
        <p>
          Já tem uma conta? <Link to={routes.login}>Entrar</Link>
        </p>
      )}
    </>
  );
}
