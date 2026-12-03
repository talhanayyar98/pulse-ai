"use client";

import { useFormStatus } from "react-dom";
import { Button, type ButtonProps } from "@/components/ui/Button";

/** A full-width submit button, with a spinner while its form is on its way. */
export function SubmitButton({
  children,
  variant = "primary",
  disabled = false,
}: Readonly<Pick<ButtonProps, "children" | "variant" | "disabled">>) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant={variant}
      disabled={pending || disabled}
      aria-busy={pending}
      className="w-full"
    >
      {pending && (
        <span
          aria-hidden
          className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"
        />
      )}
      {children}
    </Button>
  );
}
