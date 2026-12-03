"use client";

import { useState } from "react";
import { CheckMark } from "@/components/ui/Checkbox";
import { EyeIcon, EyeOffIcon, LockIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { PASSWORD_RULES, passwordStrength } from "@/lib/domain/auth";
import { TextField } from "./Field";

/** A password that can be shown; `checklist` adds what a new one needs, ticked off as it's typed. */
export function PasswordField({
  label = "Password",
  name = "password",
  isNew = false,
  checklist = false,
}: Readonly<{ label?: string; name?: string; isNew?: boolean; checklist?: boolean }>) {
  const [shown, setShown] = useState(false);
  const [typed, setTyped] = useState("");
  const Eye = shown ? EyeOffIcon : EyeIcon;

  return (
    <div>
      <TextField
        label={label}
        name={name}
        type={shown ? "text" : "password"}
        autoComplete={isNew ? "new-password" : "current-password"}
        icon={<LockIcon className="size-4" />}
        onChange={(event) => setTyped(event.target.value)}
        action={
          <button
            type="button"
            aria-label={`Show ${label.toLowerCase()}`}
            aria-pressed={shown}
            onClick={() => setShown(!shown)}
            className="absolute inset-y-1 right-1 grid w-8 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-fg/6 hover:text-fg"
          >
            <Eye className="size-4" />
          </button>
        }
      />
      {checklist && <Checklist password={typed} />}
    </div>
  );
}

function Checklist({ password }: Readonly<{ password: string }>) {
  const strength = passwordStrength(password);
  return (
    <div className="mt-2.5">
      <div aria-hidden className="h-1 overflow-hidden rounded-full bg-sunken">
        <div
          className={cn(
            "h-full origin-left rounded-full transition-[scale,background-color] duration-500 ease-out-expo",
            strength < 0.45 ? "bg-danger" : strength < 0.75 ? "bg-progress" : "bg-success",
          )}
          style={{ scale: `${strength} 1` }}
        />
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
        {PASSWORD_RULES.map(({ label, met }) => {
          const done = met(password);
          return (
            <li
              key={label}
              className={cn(
                "flex items-center gap-1.5 transition-colors duration-200",
                done ? "text-success" : "text-fg-muted",
              )}
            >
              <span
                className={cn(
                  "grid size-4 place-items-center rounded-full border transition-colors duration-200",
                  done ? "border-success bg-success" : "border-line-strong",
                )}
              >
                <CheckMark checked={done} className="size-2.5" />
              </span>
              {label}
              {done && <span className="sr-only">: done</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
