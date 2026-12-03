"use client";

import { AnimatePresence, motion } from "motion/react";
import { type ComponentProps, type ReactNode, useId } from "react";
import { cn } from "@/lib/cn";
import { springs } from "@/lib/motion";
import { useFieldError } from "./AuthForm";

/** What a field's control needs to be tied to its label and its error. */
interface ControlProps {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
}

/** A label above a control, and room below it where an error folds open. */
export function Field({
  label,
  name,
  children,
}: Readonly<{
  label: string;
  name: string;
  children: (control: ControlProps, labelId: string) => ReactNode;
}>) {
  const id = useId();
  const error = useFieldError(name);
  const labelId = `${id}-label`;
  const errorId = `${id}-error`;

  return (
    <div data-invalid={error ? name : undefined}>
      <label id={labelId} htmlFor={id} className="mb-1.5 block text-sm font-medium text-fg">
        {label}
      </label>
      {children(
        {
          id,
          "aria-invalid": Boolean(error),
          "aria-describedby": error ? errorId : undefined,
        },
        labelId,
      )}
      <AnimatePresence initial={false}>
        {error && (
          <motion.p
            id={errorId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={springs.dialog}
            className="overflow-hidden text-sm text-danger"
          >
            <span className="block pt-1.5">{error}</span>
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

interface TextFieldProps extends ComponentProps<"input"> {
  label: string;
  name: string;
  icon: ReactNode;
  /** Sits inside the field, at its end. */
  action?: ReactNode;
}

export function TextField({ label, name, icon, action, ...input }: Readonly<TextFieldProps>) {
  return (
    <Field label={label} name={name}>
      {(control) => (
        <div className="group/field relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-fg-muted transition-colors duration-200 group-focus-within/field:text-brand-text">
            {icon}
          </span>
          <input
            name={name}
            className={cn(
              "h-10 w-full field pl-9.5 aria-invalid:border-danger max-md:text-base",
              Boolean(action) && "pr-10",
            )}
            {...control}
            {...input}
          />
          {action}
        </div>
      )}
    </Field>
  );
}
