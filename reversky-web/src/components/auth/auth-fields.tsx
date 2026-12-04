import Link from "next/link";
import styles from "./auth-form.module.css";

export function inputError(input: HTMLInputElement): string {
  if (input.validity.valid) return "";

  switch (input.name) {
    case "username":
      return input.validity.valueMissing ? "Enter a username." : "Use 3 to 30 letters, numbers, or underscores.";
    case "email":
      return input.validity.valueMissing ? "Enter your email address." : "Enter a valid email address, such as name@example.com.";
    case "password":
      return input.validity.valueMissing ? "Enter your password." : "Use 8 to 72 characters, including at least one letter and one number.";
    case "confirmPassword":
      return input.validity.valueMissing ? "Confirm your new password." : "Passwords do not match.";
    case "acceptPrivacy":
      return "Confirm that you have read the Privacy Policy.";
    case "acceptTerms":
      return "You must accept the Terms of Service.";
    default:
      return "Check this field and try again.";
  }
}

export function validateAuthInputs(form: HTMLFormElement) {
  const invalid = Array.from(form.elements).filter(
    (input): input is HTMLInputElement => input instanceof HTMLInputElement && input.willValidate && !input.validity.valid,
  );
  return {
    firstInvalid: invalid[0],
    errors: Object.fromEntries(invalid.map((input) => [input.name, inputError(input)])),
  };
}

const consents = [
  { field: "acceptPrivacy", text: "I have read the", title: "Privacy Policy", href: "/privacy", errorId: "privacy-error" },
  { field: "acceptTerms", text: "I agree to the", title: "Terms of Service", href: "/terms", errorId: "terms-error" },
] as const;

export function AuthConsents({ errors }: { errors: Record<string, string> }) {
  return (
    <div className={styles.consents}>
      {consents.map(({ field, text, title, href, errorId }) => (
        <div key={field}>
          <div className={styles.consent}>
            <input
              id={field}
              name={field}
              type="checkbox"
              required
              aria-labelledby={`${field}-label ${field}-document`}
              aria-invalid={Boolean(errors[field])}
              aria-describedby={errors[field] ? errorId : undefined}
            />
            <span className={styles.checkboxMark} aria-hidden="true" />
            <span>
              <label id={`${field}-label`} htmlFor={field}>{text}</label>{" "}
              <Link id={`${field}-document`} className="text-link" href={href} target="_blank" rel="noopener">{title}</Link>.
            </span>
          </div>
          {errors[field] && <span id={errorId} className="input-error">{errors[field]}</span>}
        </div>
      ))}
    </div>
  );
}
