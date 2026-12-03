import { forwardRef, useId } from "react";

const Input = forwardRef(function Input(
  { label, error, hint, icon: Icon, right, className = "", id, ...props },
  ref
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error ? `${inputId}-err` : hint ? `${inputId}-hint` : undefined;

  return (
    <div className="w-full min-w-0">
      {label && (
        <label
          htmlFor={inputId}
          className="mb-1.5 block text-sm font-medium text-ink-700"
        >
          {label}
        </label>
      )}

      <div className="relative">
        {Icon && (
          <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
        )}

        <input
          ref={ref}
          id={inputId}
          aria-invalid={!!error}
          aria-describedby={describedBy}
          className={`h-11 w-full min-w-0 rounded-field border bg-surface text-sm text-ink-900 placeholder:text-ink-400
            transition-[border-color,box-shadow] focus:outline-none focus:ring-4
            disabled:bg-ink-50 disabled:text-ink-500
            ${Icon ? "pl-10" : "pl-3.5"} ${right ? "pr-11" : "pr-3.5"}
            ${
              error
                ? "border-danger-600 focus:border-danger-600 focus:ring-danger-100"
                : "border-line-strong hover:border-ink-600 focus:border-brand-500 focus:ring-brand-100"
            }
            ${className}`}
          {...props}
        />

        {right && (
          <div className="absolute right-2 top-1/2 -translate-y-1/2">{right}</div>
        )}
      </div>

      {error ? (
        <p id={`${inputId}-err`} className="mt-1.5 text-xs font-medium text-danger-700">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="mt-1.5 text-xs text-ink-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
});

export default Input;
