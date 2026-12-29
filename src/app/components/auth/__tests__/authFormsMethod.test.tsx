import { render } from '@testing-library/react';
import LoginForm from '../LoginForm';
import RegisterForm from '../RegisterForm';
import ResendVerificationCard from '../ResendVerificationCard';
import { ResetPasswordCard } from '../reset-password-form/ResetPasswordFormSections';

/**
 * Before hydration (slow first load in `next dev`, a blocked or failed script)
 * the browser submits these forms natively. With the default GET method that
 * put the identifier and password in the URL, so every form carrying
 * credentials or an email address must declare POST.
 */

jest.mock('../login-form/useLoginForm', () => ({
  useLoginForm: () => ({ formData: {}, errors: {}, handleSubmit: jest.fn() }),
}));
jest.mock('../login-form/LoginFormSections', () => {
  const stub = () => null;
  return {
    CaptchaSection: stub,
    IdentifierField: stub,
    LoginStatusAlert: stub,
    LoginSubmitButton: stub,
    PasswordField: stub,
    RememberForgotRow: stub,
    ResetPanel: stub,
    SignUpPrompt: stub,
    UnverifiedEmailNotice: stub,
  };
});
jest.mock('../DemoLoginButton.client', () => () => null);

jest.mock('../register-form/useRegisterForm', () => ({
  useRegisterForm: () => ({ formData: {}, errors: {}, handleSubmit: jest.fn() }),
}));
jest.mock('../register-form/RegisterFormSections', () => {
  const stub = () => null;
  return {
    LoginPrompt: stub,
    RegisterCaptchaSection: stub,
    RegisterHeaderIcon: stub,
    RegisterIdentityFields: stub,
    RegisterPasswordFields: stub,
    RegisterStatusAlert: stub,
    RegisterSubmitButton: stub,
    RegisterTermsRow: stub,
  };
});

const formMethod = (container: HTMLElement) => container.querySelector('form')?.method;

describe('auth forms never submit credentials with GET', () => {
  it('login', () => {
    const { container } = render(<LoginForm />);
    expect(formMethod(container)).toBe('post');
  });

  it('register', () => {
    const { container } = render(<RegisterForm />);
    expect(formMethod(container)).toBe('post');
  });

  it('reset password', () => {
    const { container } = render(
      <ResetPasswordCard
        error={null}
        success={null}
        submitting={false}
        canSubmit={false}
        password=""
        confirmPassword=""
        showPassword={false}
        showConfirmPassword={false}
        passwordRequirements={[]}
        passwordsMatch={false}
        passedRequirementCount={0}
        passwordStrengthProgress={0}
        onPasswordChange={jest.fn()}
        onConfirmPasswordChange={jest.fn()}
        onTogglePassword={jest.fn()}
        onToggleConfirmPassword={jest.fn()}
        onSubmit={jest.fn()}
      />,
    );
    expect(formMethod(container)).toBe('post');
  });

  it('resend verification', () => {
    const { container } = render(<ResendVerificationCard />);
    expect(formMethod(container)).toBe('post');
  });
});
