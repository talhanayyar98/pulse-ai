"use client";

import { unstable_rethrow } from "next/navigation";
import {
  createContext,
  type ReactNode,
  use,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import type { z } from "zod";
import { AlertIcon } from "@/components/ui/icons";
import { type FormErrors, formErrors } from "@/lib/domain/auth";
import { prefersReducedMotion } from "@/lib/motion";

/** Like FormErrors, but a message can carry a link. */
type Messages = Readonly<Record<string, ReactNode>>;

const NONE: Messages = {};
const MessagesContext = createContext<Messages>(NONE);

/** What's wrong with one field of the form around it, if anything. */
export function useFieldError(name: string): ReactNode {
  return use(MessagesContext)[name];
}

export interface AuthFormState {
  errors: Messages;
  /** Goes up with each `setErrors`, which draws attention to them. */
  round: number;
  setErrors: (errors: Messages) => void;
  /** Drops a field's error: the person is seeing to it. */
  clearError: (name: string) => void;
  submit: (data: FormData) => void;
}

/** A form that checks its fields against `schema`, then hands them to `onValid` for the rest. */
export function useAuthForm<T>(
  schema: z.ZodType<T>,
  onValid: (values: T) => Promise<FormErrors> | void,
): AuthFormState {
  const [{ errors, round }, setState] = useState({ errors: NONE, round: 0 });
  const [, startTransition] = useTransition();

  const setErrors = (next: Messages) =>
    setState((last) => ({ errors: next, round: last.round + 1 }));
  const clearError = (name: string) =>
    setState((last) => ({ ...last, errors: { ...last.errors, [name]: undefined } }));

  function submit(data: FormData) {
    const { data: values, error } = schema.safeParse(Object.fromEntries(data));
    if (error) {
      setErrors(formErrors(error));
      return;
    }
    startTransition(async () => {
      try {
        setErrors((await onValid(values)) ?? NONE);
      } catch (failure) {
        // Moving on to the board arrives as an error too; that one is Next's to handle.
        unstable_rethrow(failure);
        setErrors({ form: "Couldn't reach Pulse. Check your connection and try again." });
      }
    });
  }

  return { errors, round, setErrors, clearError, submit };
}

const SHAKE = [0, -6, 5, -3, 2, 0].map((x) => ({ transform: `translateX(${x}px)` }));

export function AuthForm({
  form: { errors, round, clearError, submit },
  children,
}: Readonly<{ form: AuthFormState; children: ReactNode }>) {
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const invalid = form.current?.querySelectorAll("[data-invalid]") ?? [];
    invalid[0]?.querySelector<HTMLElement>("input:not([type=hidden]), select")?.focus();
    if (prefersReducedMotion()) return;
    for (const field of invalid) field.animate(SHAKE, { duration: 320, easing: "ease-out" });
  }, [round]);

  return (
    <form
      ref={form}
      noValidate
      // React keeps a submit that comes before the page is ready and runs it here afterwards.
      // Without this the browser would send it itself, password in the address and all.
      action={submit}
      // Once it's ready, submit by hand: after an `action`, React empties the fields.
      onSubmit={(event) => {
        event.preventDefault();
        submit(new FormData(event.currentTarget));
      }}
      onChange={(event) => {
        const field = (event.target as Element).closest<HTMLElement>("[data-invalid]");
        if (field?.dataset.invalid) clearError(field.dataset.invalid);
      }}
      className="flex flex-col gap-4"
    >
      <MessagesContext value={errors}>
        {errors.form && (
          <p
            role="alert"
            className="flex gap-2 rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm text-danger"
          >
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            {errors.form}
          </p>
        )}
        {children}
      </MessagesContext>
    </form>
  );
}
